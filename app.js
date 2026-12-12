(function () {
  "use strict";

  var cfg = window.WEDDING_CONFIG || {};
  var DEMO = !cfg.scriptUrl;
  var CODE = new URLSearchParams(location.search).get("code") || cfg.guestCode || "";
  var REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $ = function (id) { return document.getElementById(id); };

  function store(key, val) {
    try {
      if (val === undefined) return localStorage.getItem(key);
      localStorage.setItem(key, val);
    } catch (e) { return null; }
  }

  // ───────────────────────── Header ─────────────────────────
  $("name1").textContent = cfg.partner1 || "";
  $("name2").textContent = cfg.partner2 || "";
  $("tagline").textContent = cfg.tagline || "";
  document.title = (cfg.partner1 || "") + " & " + (cfg.partner2 || "") + " — Wedding Album";
  $("demoBanner").hidden = !DEMO;

  if (cfg.date) {
    var parts = cfg.date.split("-").map(Number);
    var day = new Date(parts[0], parts[1] - 1, parts[2]);
    if (!isNaN(day)) {
      $("date").textContent = day.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
      $("date").hidden = false;
      var today = new Date(); today.setHours(0, 0, 0, 0);
      var diff = Math.round((day - today) / 86400000);
      var cd = $("countdown");
      if (diff > 1) cd.textContent = diff + " days to go";
      else if (diff === 1) cd.textContent = "Tomorrow is the big day!";
      else if (diff === 0) cd.textContent = "Today is the big day!";
      else cd.textContent = "Happily married ♥";
      cd.hidden = false;
    }
  }

  // Bigger-text toggle
  var textBtn = $("textSize");
  function setBig(on) {
    document.documentElement.classList.toggle("big-text", on);
    textBtn.setAttribute("aria-pressed", String(on));
    textBtn.lastChild.textContent = on ? " Normal text" : " Bigger text";
  }
  setBig(store("bigText") === "1");
  textBtn.addEventListener("click", function () {
    var on = !document.documentElement.classList.contains("big-text");
    setBig(on); store("bigText", on ? "1" : "0");
  });

  // Reveal sections as they scroll into view
  var reveals = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); } });
    }, { threshold: 0.08 });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add("is-in"); });
  }

  // ───────────────────────── Petals & confetti ─────────────────────────
  var canvas = $("petals"), ctx = canvas.getContext("2d");
  var W = 0, H = 0, bits = [], running = false;
  var PETAL_COLORS = ["#f4b6c2", "#f7cfd6", "#e99aab", "#f3d9a4", "#fbe3e6"];
  var CONFETTI_COLORS = ["#b8375a", "#b38a3c", "#f4b6c2", "#f3d9a4", "#7fb8a4"];

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function petal(anywhere) {
    return {
      kind: "petal", x: Math.random() * W, y: anywhere ? Math.random() * H : -20,
      r: 6 + Math.random() * 8, vy: 0.5 + Math.random() * 1.1, vx: -0.3 + Math.random() * 0.6,
      rot: Math.random() * 6.3, vr: -0.02 + Math.random() * 0.04, sway: Math.random() * 6.3,
      color: PETAL_COLORS[(Math.random() * PETAL_COLORS.length) | 0], alpha: 0.55 + Math.random() * 0.35
    };
  }
  function tick() {
    ctx.clearRect(0, 0, W, H);
    for (var i = bits.length - 1; i >= 0; i--) {
      var b = bits[i];
      b.rot += b.vr;
      if (b.kind === "petal") {
        b.sway += 0.015; b.x += b.vx + Math.sin(b.sway) * 0.6; b.y += b.vy;
        if (b.y > H + 20) bits[i] = petal(false);
      } else {
        b.vy += 0.12; b.x += b.vx; b.y += b.vy; b.life--;
        if (b.life <= 0 || b.y > H + 20) { bits.splice(i, 1); continue; }
      }
      ctx.save();
      ctx.translate(b.x, b.y); ctx.rotate(b.rot);
      ctx.globalAlpha = b.kind === "petal" ? b.alpha : Math.min(1, b.life / 30);
      ctx.fillStyle = b.color;
      if (b.kind === "petal") {
        ctx.beginPath();
        ctx.moveTo(0, -b.r);
        ctx.bezierCurveTo(b.r, -b.r, b.r, b.r * 0.6, 0, b.r);
        ctx.bezierCurveTo(-b.r, b.r * 0.6, -b.r, -b.r, 0, -b.r);
        ctx.fill();
      } else {
        ctx.fillRect(-b.r, -b.r / 2, b.r * 2, b.r);
      }
      ctx.restore();
    }
    if (document.hidden) { running = false; return; }
    requestAnimationFrame(tick);
  }
  function start() { if (!running && !REDUCED) { running = true; requestAnimationFrame(tick); } }
  function confetti() {
    if (REDUCED) return;
    for (var i = 0; i < 140; i++) {
      var a = Math.random() * Math.PI * 2, s = 4 + Math.random() * 9;
      bits.push({
        kind: "confetti", x: W / 2, y: H * 0.4, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 5,
        r: 4 + Math.random() * 4, rot: Math.random() * 6.3, vr: -0.2 + Math.random() * 0.4,
        color: CONFETTI_COLORS[(Math.random() * CONFETTI_COLORS.length) | 0], life: 110 + Math.random() * 50
      });
    }
  }
  if (!REDUCED) {
    resize();
    var count = W < 600 ? 16 : 34;
    for (var p = 0; p < count; p++) bits.push(petal(true));
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", start);
    start();
  }

  // ───────────────────────── Talking to Google Drive ─────────────────────────
  function friendly(err) {
    var m = String((err && err.message) || err);
    if (m === "BAD_CODE") return "This link is missing the guest code. Please ask the couple for the full link.";
    if (/Failed to fetch|NetworkError|network/i.test(m)) return "Internet problem. Please check your connection and try again.";
    return m;
  }
  function post(payload) {
    payload.code = CODE;
    return fetch(cfg.scriptUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" }, // avoids a CORS preflight
      body: JSON.stringify(payload)
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j.ok) throw new Error(j.error || "Something went wrong");
      return j;
    });
  }
  function wait(ms) { return new Promise(function (res) { setTimeout(res, ms); }); }

  var DIRECT_CHUNK = 8 * 1024 * 1024;  // multiples of 256 KB, as Drive requires
  var PROXY_CHUNK = 5 * 1024 * 1024;
  var directWorks = null;              // null = not tried yet

  function putDirect(url, blob, start, total, onBytes) {
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      xhr.open("PUT", url);
      xhr.setRequestHeader("Content-Range", "bytes " + start + "-" + (start + blob.size - 1) + "/" + total);
      xhr.upload.onprogress = function (e) { onBytes(start + e.loaded); };
      xhr.onload = function () {
        if (xhr.status === 200 || xhr.status === 201) return resolve({ done: true });
        if (xhr.status === 308) {
          var range = null;
          try { range = xhr.getResponseHeader("Range"); } catch (e) { /* header not exposed */ }
          var m = range && /-(\d+)$/.exec(range);
          return resolve({ done: false, offset: m ? Number(m[1]) + 1 : start + blob.size });
        }
        reject(new Error("Upload failed (" + xhr.status + ")"));
      };
      xhr.onerror = function () { var e = new Error("network"); e.network = true; reject(e); };
      xhr.send(blob);
    });
  }
  function toBase64(blob) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(String(fr.result).split(",")[1] || ""); };
      fr.onerror = function () { reject(fr.error); };
      fr.readAsDataURL(blob);
    });
  }
  function guessType(file) {
    if (file.type) return file.type;
    var ext = (file.name.split(".").pop() || "").toLowerCase();
    var map = { heic: "image/heic", heif: "image/heif", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png",
      gif: "image/gif", webp: "image/webp", mov: "video/quicktime", mp4: "video/mp4", m4v: "video/x-m4v",
      "3gp": "video/3gpp", mkv: "video/x-matroska", avi: "video/x-msvideo", webm: "video/webm" };
    return map[ext] || "";
  }

  function uploadFile(file, uploader, onProgress) {
    var total = file.size, type = guessType(file);
    if (!/^(image|video)\//.test(type)) return Promise.reject(new Error("Only photos and videos can be added."));
    if (!total) return Promise.reject(new Error("This file is empty."));

    if (DEMO) {
      return new Promise(function (resolve) {
        var done = 0;
        var t = setInterval(function () {
          done += 0.08 + Math.random() * 0.12;
          onProgress(Math.min(done, 1));
          if (done >= 1) { clearInterval(t); resolve(); }
        }, 140);
      });
    }

    var url, offset = 0, failures = 0;
    function step() {
      if (offset >= total) return Promise.resolve();
      var useDirect = directWorks !== false;
      var size = Math.min(useDirect ? DIRECT_CHUNK : PROXY_CHUNK, total - offset);
      var blob = file.slice(offset, offset + size);
      var attempt = useDirect
        ? putDirect(url, blob, offset, total, function (n) { onProgress(n / total); })
            .then(function (r) { directWorks = true; return r; })
        : toBase64(blob).then(function (data) {
            return post({ action: "chunk", uploadUrl: url, offset: offset, total: total, data: data });
          });
      return attempt.then(function (r) {
        failures = 0;
        if (r.done) { onProgress(1); return; }
        offset = r.offset; onProgress(offset / total);
        return step();
      }, function (err) {
        // First direct attempt blocked by the browser? Quietly switch to the relay path.
        if (useDirect && err.network && directWorks === null) directWorks = false;
        else if (++failures > 4) throw err;
        return wait(failures * 1500)
          .then(function () { return post({ action: "status", uploadUrl: url, total: total }); })
          .then(function (s) {
            if (s.done) { onProgress(1); return; }
            offset = s.offset; return step();
          }, function (e2) {
            if (failures > 4) throw e2;
            return step();
          });
      });
    }
    return post({ action: "init", name: file.name, mimeType: type, size: total, uploader: uploader, origin: location.origin })
      .then(function (r) { url = r.uploadUrl; return step(); });
  }

  // ───────────────────────── Upload UI ─────────────────────────
  var nameInput = $("guestName"), fileInput = $("fileInput"), pickBtn = $("pickBtn");
  var listEl = $("uploadList"), summary = $("uploadSummary");
  var queue = [], busy = false, stats = { total: 0, done: 0, failed: 0 };

  nameInput.value = store("guestName") || "";
  nameInput.addEventListener("change", function () { store("guestName", nameInput.value.trim()); });
  pickBtn.addEventListener("click", function () { fileInput.click(); });
  fileInput.addEventListener("change", function () { addFiles(fileInput.files); fileInput.value = ""; });

  // Drag & drop for computers
  var dropZone = $("upload");
  ["dragover", "drop"].forEach(function (ev) {
    dropZone.addEventListener(ev, function (e) {
      e.preventDefault();
      if (ev === "drop" && e.dataTransfer) addFiles(e.dataTransfer.files);
    });
  });

  window.addEventListener("beforeunload", function (e) {
    if (busy) { e.preventDefault(); e.returnValue = ""; }
  });

  function showSummary() {
    summary.hidden = false;
    summary.className = "summary";
    var left = stats.total - stats.done - stats.failed;
    if (left > 0) {
      summary.textContent = "Sending… " + stats.done + " of " + stats.total + " finished. Please keep this page open.";
    } else if (stats.failed) {
      summary.classList.add("is-error");
      summary.textContent = stats.done + " sent, " + stats.failed + " did not go through. Press “Try again” below.";
    } else {
      summary.classList.add("is-done");
      summary.textContent = "✓ Done! Thank you — " + stats.done + (stats.done === 1 ? " file was" : " files were") + " added to the album.";
    }
  }

  function addFiles(files) {
    if (!files || !files.length) return;
    if (!busy) { stats = { total: 0, done: 0, failed: 0 }; listEl.textContent = ""; }
    Array.prototype.forEach.call(files, function (file) {
      var li = document.createElement("li");
      var nm = document.createElement("span"); nm.className = "u-name"; nm.textContent = file.name;
      var st = document.createElement("span"); st.className = "u-state"; st.textContent = "Waiting";
      var bar = document.createElement("div"); bar.className = "u-bar";
      var fill = document.createElement("i"); bar.appendChild(fill);
      li.appendChild(nm); li.appendChild(st); li.appendChild(bar);
      listEl.appendChild(li);
      queue.push({ file: file, li: li, st: st, fill: fill });
      stats.total++;
    });
    showSummary();
    summary.scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "center" });
    pump();
  }

  function pump() {
    if (busy) return;
    var job = queue.shift();
    if (!job) {
      if (stats.done && !stats.failed) confetti();
      if (stats.done) refreshGuests();
      return;
    }
    busy = true;
    job.li.className = ""; job.st.textContent = "0%";
    var retry = job.li.querySelector(".u-retry"); if (retry) retry.remove();

    uploadFile(job.file, nameInput.value.trim(), function (frac) {
      var pct = Math.round(frac * 100);
      job.fill.style.width = pct + "%";
      job.st.textContent = pct + "%";
    }).then(function () {
      job.li.className = "is-done"; job.st.textContent = "✓ Sent"; job.fill.style.width = "100%";
      stats.done++;
      if (DEMO) demoAdd(job.file, nameInput.value.trim());
    }, function (err) {
      job.li.className = "is-error"; job.st.textContent = "Not sent";
      stats.failed++;
      var btn = document.createElement("button");
      btn.type = "button"; btn.className = "u-retry";
      btn.textContent = "Try again — " + friendly(err);
      btn.addEventListener("click", function () {
        stats.failed--; queue.push(job); job.st.textContent = "Waiting"; showSummary(); pump();
      });
      job.li.appendChild(btn);
    }).then(function () {
      busy = false; showSummary(); pump();
    });
  }

  // ───────────────────────── Photo data ─────────────────────────
  // data/gallery.json is made by the face indexer (tools/indexer). Until it exists,
  // the albums come straight from the Apps Script; in preview mode, from samples.
  var G = { albums: [], photos: [], people: [], guestAlbum: null };
  var byId = {};
  var homeView = $("homeView"), listView = $("listView");
  var statusEl = $("galleryStatus");
  var ready = false;

  function thumb(p, w) { return p.src || "https://drive.google.com/thumbnail?id=" + p.id + "&sz=w" + w; }
  function fallbackSrc(img, p, w) {
    if (p.src) return;
    img.addEventListener("error", function once() {
      img.removeEventListener("error", once);
      img.src = "https://lh3.googleusercontent.com/d/" + p.id + "=w" + w;
    });
  }
  function photoImg(p, w, cls) {
    var img = document.createElement("img");
    img.loading = "lazy"; img.decoding = "async"; img.alt = ""; img.referrerPolicy = "no-referrer";
    if (cls) img.className = cls;
    fallbackSrc(img, p, w);
    img.src = thumb(p, w);
    return img;
  }
  function downloadUrl(p) { return p.src || "https://drive.google.com/uc?export=download&id=" + p.id; }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }
  /** "udaipur_functions" -> "Udaipur Functions", "WEDDING  01" -> "Wedding 01" */
  function albumName(a) {
    return String(a.name || "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim()
      .replace(/[A-Za-z]+/g, function (w) {
        if (w.length > 2 && w === w.toUpperCase()) w = w.toLowerCase();
        return w === w.toLowerCase() ? w.charAt(0).toUpperCase() + w.slice(1) : w;
      });
  }
  function isGuestAlbum(a) { return a && G.guestAlbum && a.id === G.guestAlbum; }

  function indexPhotos() {
    byId = {};
    G.photos.forEach(function (p, i) { byId[p.id] = i; });
  }

  function getJSON(url) {
    return fetch(url, { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
  }

  function loadData() {
    statusEl.textContent = "Loading photos…";
    return getJSON("data/gallery.json").then(function (j) { j.fromIndex = true; return j; }).catch(function () {
      if (DEMO) return demoGallery();
      return getJSON(cfg.scriptUrl + "?action=gallery&code=" + encodeURIComponent(CODE)).then(function (j) {
        if (!j.ok) throw new Error(j.error || "Could not load photos");
        return j;
      });
    }).then(function (data) {
      G = data;
      G.people = G.people || [];
      indexPhotos();
      ready = true;
      statusEl.textContent = G.indexing || "";
      route();
      refreshGuests();
    }, function (err) {
      statusEl.textContent = "Could not load the photos. " + friendly(err);
    });
  }

  /** Adds the newest guest uploads (not yet in gallery.json) to the guests' album. */
  function refreshGuests() {
    if (DEMO) { if (ready && $("lightbox").hidden) route(true); return; }
    if (!cfg.scriptUrl) return;
    getJSON(cfg.scriptUrl + "?action=list&code=" + encodeURIComponent(CODE)).then(function (j) {
      if (!j.ok || !j.files || !j.files.length) return;
      var ai = -1;
      G.albums.forEach(function (a, i) { if (isGuestAlbum(a)) ai = i; });
      if (ai === -1) {
        G.guestAlbum = G.guestAlbum || "guests";
        G.albums.push({ id: G.guestAlbum, name: "Photos from guests", count: 0, cover: j.files[0].id, first: "9999" });
        ai = G.albums.length - 1;
      }
      var added = 0;
      j.files.forEach(function (f) {
        if (byId[f.id] !== undefined) return;
        G.photos.push({ id: f.id, n: f.name, t: /^video\//.test(f.type) ? "v" : "i", a: ai,
                        ts: String(f.created || "").slice(0, 19), by: f.by || "" });
        added++;
      });
      if (!added) return;
      G.albums[ai].count += added;
      G.albums[ai].cover = j.files[0].id;
      indexPhotos();
      if ($("lightbox").hidden) route(true);
    }, function () { /* guests' album just stays as it was */ });
  }

  // ───────────────────────── Preview-mode samples ─────────────────────────
  function demoPic(i, label) {
    var hues = [[350, 30], [20, 45], [330, 10], [40, 350], [300, 340], [10, 50], [200, 260]];
    var h = hues[i % hues.length];
    var svg = "<svg xmlns='http://www.w3.org/2000/svg' width='600' height='450'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'>" +
      "<stop offset='0' stop-color='hsl(" + h[0] + ",70%,82%)'/><stop offset='1' stop-color='hsl(" + h[1] + ",65%,66%)'/></linearGradient></defs>" +
      "<rect width='600' height='450' fill='url(#g)'/><text x='300' y='250' font-size='" + (label ? 64 : 130) + "' font-family='Georgia' text-anchor='middle' fill='white' opacity='.9'>" +
      (label || "♥") + "</text></svg>";
    return "data:image/svg+xml," + encodeURIComponent(svg);
  }
  function demoFace(i) {
    var c = ["#e9a1b0", "#c9a36a", "#9cc3b5", "#b7a3d6", "#f0b98a", "#8fb3d9", "#d98f8f", "#a7c98f"][i % 8];
    var svg = "<svg xmlns='http://www.w3.org/2000/svg' width='200' height='200'><rect width='200' height='200' fill='" + c + "'/>" +
      "<circle cx='100' cy='82' r='38' fill='white' opacity='.85'/><ellipse cx='100' cy='190' rx='68' ry='62' fill='white' opacity='.85'/></svg>";
    return "data:image/svg+xml," + encodeURIComponent(svg);
  }
  function demoGallery() {
    var names = ["Haldi", "Mehendi", "Sangeet", "Wedding", "Reception", "Photos from guests"];
    var g = { demo: true, guestAlbum: "guests", albums: [], photos: [], people: [] };
    names.forEach(function (n, a) {
      var count = a === 5 ? 3 : 7 + a;
      for (var k = 0; k < count; k++) {
        g.photos.push({ id: "d" + a + "_" + k, n: n + " " + (k + 1) + ".jpg", t: k === 3 ? "v" : "i", a: a,
                        ts: "2026-11-" + (10 + a) + "T1" + (k % 10) + ":00:00", src: demoPic(a * 3 + k, k ? "" : n) });
      }
      g.albums.push({ id: a === 5 ? "guests" : "album" + a, name: n, count: count, cover: "d" + a + "_0", first: "2026-11-" + (10 + a) });
    });
    var who = ["Sample person", "Sample person", "Sample person", "Sample person", "Sample person", "Sample person", "Sample person", "Sample person"];
    who.forEach(function (n, i) {
      var list = [];
      g.photos.forEach(function (p, pi) { if ((pi * 7 + i * 3) % (i + 3) === 0) list.push(pi); });
      g.people.push({ id: "demo" + i, name: "", count: list.length, photos: list, face: demoFace(i) });
    });
    return g;
  }
  function demoAdd(file, who) {
    var ai = -1;
    G.albums.forEach(function (a, i) { if (isGuestAlbum(a)) ai = i; });
    if (ai === -1) return;
    var isImg = /^image\//.test(guessType(file));
    G.photos.push({ id: "u" + Date.now() + Math.random(), n: file.name, t: isImg ? "i" : "v", a: ai,
                    ts: new Date().toISOString().slice(0, 19), by: who,
                    src: isImg ? URL.createObjectURL(file) : demoPic(G.photos.length) });
    G.albums[ai].count++;
    indexPhotos();
  }

  // ───────────────────────── Home: people & events ─────────────────────────
  var peopleEl = $("people"), morePeople = $("morePeople"), albumsEl = $("albums");
  var showAllPeople = false;
  var PEOPLE_FIRST = 12;

  function faceSrc(person) { return person.face || "data/faces/" + person.id + ".jpg"; }

  function orderedAlbums() {
    return G.albums.map(function (a, i) { return { a: a, i: i }; }).sort(function (x, y) {
      var gx = isGuestAlbum(x.a) ? 1 : 0, gy = isGuestAlbum(y.a) ? 1 : 0;
      if (gx !== gy) return gx - gy;
      return String(x.a.first || "") < String(y.a.first || "") ? -1 : 1;
    });
  }

  function renderHome() {
    // People
    peopleEl.textContent = "";
    var people = G.people || [];
    $("findMe").hidden = !G.demo && !G.fromIndex;
    var list = showAllPeople ? people : people.slice(0, PEOPLE_FIRST);
    list.forEach(function (p, i) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "person";
      b.style.animationDelay = Math.min(i, 16) * 35 + "ms";
      b.setAttribute("aria-label", (p.name || "Person") + ", " + plural(p.count, "photo", "photos"));
      var img = document.createElement("img");
      img.alt = ""; img.loading = "lazy"; img.src = faceSrc(p);
      var nm = document.createElement("span");
      nm.textContent = p.name || plural(p.count, "photo", "photos");
      b.appendChild(img); b.appendChild(nm);
      b.addEventListener("click", function () { go("#person/" + p.id); });
      peopleEl.appendChild(b);
    });
    if (!people.length) {
      var msg = document.createElement("p");
      msg.className = "hint";
      msg.textContent = "Faces are still being sorted. You can already use a selfie below, or look through the events.";
      peopleEl.appendChild(msg);
    }
    morePeople.hidden = people.length <= PEOPLE_FIRST;
    morePeople.textContent = showAllPeople ? "Show fewer people" : "Show everyone (" + people.length + " people)";

    // Events
    albumsEl.textContent = "";
    var total = G.photos.length;
    // Only the photographer's event folders are shown as cards. Photos loose in the main
    // folder ("More photos") and guest uploads still show up in face and selfie results.
    orderedAlbums().filter(function (x) {
      return !isGuestAlbum(x.a) && x.a.name !== "More photos";
    }).forEach(function (x, k) {
      albumsEl.appendChild(albumCard(x.a, "#album/" + encodeURIComponent(x.a.id), k));
    });
    if (!total) statusEl.textContent = "No photos here yet.";
  }
  function albumCard(a, hash, i, isAll) {
    var b = document.createElement("button");
    b.type = "button"; b.className = "album" + (isAll ? " is-all" : "");
    b.style.animationDelay = Math.min(i, 12) * 50 + "ms";
    var cover = byId[a.cover] !== undefined ? G.photos[byId[a.cover]] : null;
    if (cover) b.appendChild(photoImg(cover, 600));
    else { var ph = document.createElement("img"); ph.alt = ""; ph.src = demoPic(i); b.appendChild(ph); }
    var t = document.createElement("b"); t.textContent = albumName(a);
    var c = document.createElement("small"); c.textContent = plural(a.count, "photo", "photos");
    b.appendChild(t); b.appendChild(c);
    b.addEventListener("click", function () { go(hash); });
    return b;
  }
  morePeople.addEventListener("click", function () {
    showAllPeople = !showAllPeople; renderHome();
    if (!showAllPeople) $("findMe").scrollIntoView({ block: "start" });
  });

  // ───────────────────────── List: one event / person / selfie ─────────────────────────
  var listBody = $("listBody"), listMore = $("listMore");
  var current = [];       // photo indexes in the open list, in display order
  var shown = 0, groupsShown = null;
  var PAGE = 60;
  var selfieResult = null; // { photos: [...], person: id|null }

  function sortByTime(idxs, newestFirst) {
    return idxs.slice().sort(function (x, y) {
      var a = G.photos[x].ts || "", b = G.photos[y].ts || "";
      return (a < b ? -1 : a > b ? 1 : 0) * (newestFirst ? -1 : 1);
    });
  }
  /** Orders photos event by event, so lists read like the day itself. */
  function byEvent(idxs) {
    var groups = {};
    idxs.forEach(function (i) { (groups[G.photos[i].a] = groups[G.photos[i].a] || []).push(i); });
    var out = [];
    orderedAlbums().forEach(function (x) {
      if (groups[x.i]) out = out.concat(sortByTime(groups[x.i], isGuestAlbum(x.a)));
    });
    return out;
  }

  function showList(opts) {
    homeView.hidden = true; listView.hidden = false;
    $("listTitle").textContent = opts.title;
    $("listSub").textContent = opts.sub || "";
    var face = $("listFace");
    if (opts.face) { face.src = opts.face; face.hidden = false; } else { face.hidden = true; face.removeAttribute("src"); }
    var dl = $("driveLink");
    if (opts.folder && !G.demo && !/^A\d/.test(opts.folder)) { dl.href = "https://drive.google.com/drive/folders/" + opts.folder; dl.hidden = false; }
    else dl.hidden = true;
    current = opts.photos;
    listBody.textContent = "";
    shown = 0; groupsShown = opts.grouped ? {} : null;
    renderMore();
  }
  function renderMore() {
    var end = Math.min(current.length, shown + PAGE);
    var grid = listBody.lastElementChild && listBody.lastElementChild.classList.contains("grid") ? listBody.lastElementChild : null;
    for (var k = shown; k < end; k++) {
      var p = G.photos[current[k]];
      if (groupsShown && !groupsShown[p.a]) {
        groupsShown[p.a] = true;
        var album = G.albums[p.a];
        var n = 0;
        for (var j = 0; j < current.length; j++) if (G.photos[current[j]].a === p.a) n++;
        var h = document.createElement("h3");
        h.className = "group-title";
        h.textContent = album ? albumName(album) + " " : "";
        var sm = document.createElement("small"); sm.textContent = "· " + plural(n, "photo", "photos");
        h.appendChild(sm);
        listBody.appendChild(h);
        grid = null;
      }
      if (!grid) { grid = document.createElement("div"); grid.className = "grid"; listBody.appendChild(grid); }
      grid.appendChild(tile(p, k));
    }
    shown = end;
    listMore.hidden = shown >= current.length;
    listMore.textContent = "Show more photos (" + (current.length - shown) + " more)";
  }
  function tile(p, k) {
    var b = document.createElement("button");
    b.type = "button"; b.className = "tile";
    b.style.animationDelay = Math.min(k % PAGE, 12) * 35 + "ms";
    b.setAttribute("aria-label", (p.t === "v" ? "Play video" : "Open photo") + (p.by ? " from " + p.by : ""));
    b.appendChild(photoImg(p, 480));
    if (p.t === "v") { var pl = document.createElement("span"); pl.className = "play"; pl.textContent = "▶"; b.appendChild(pl); }
    b.addEventListener("click", function () { openLightbox(k); });
    return b;
  }
  listMore.addEventListener("click", renderMore);
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      if (entries[0].isIntersecting && !listView.hidden && shown < current.length) renderMore();
    }, { rootMargin: "600px" }).observe(listMore);
  }

  // ───────────────────────── Navigation (works with the phone's Back button) ─────────────────────────
  var navDepth = 0, homeScroll = 0;
  function go(hash) {
    if (location.hash === hash) return route();
    if (listView.hidden) homeScroll = window.scrollY;
    navDepth++;
    location.hash = hash;
  }
  $("backBtn").addEventListener("click", function () {
    if (navDepth > 0) history.back();
    else location.hash = "#photos";
  });
  window.addEventListener("hashchange", function () { route(); });

  function route(soft) {
    if (!ready) return;
    var h = decodeURIComponent(location.hash.slice(1));
    var m;
    if (h === "all") {
      showList({ title: "All photos", sub: plural(G.photos.length, "photo", "photos"), photos: byEvent(G.photos.map(function (_, i) { return i; })), grouped: true });
    } else if ((m = /^album\/(.+)$/.exec(h))) {
      var ai = -1;
      G.albums.forEach(function (a, i) { if (a.id === m[1]) ai = i; });
      if (ai === -1) return backHome();
      var a = G.albums[ai], idxs = [];
      G.photos.forEach(function (p, i) { if (p.a === ai) idxs.push(i); });
      showList({ title: albumName(a), sub: plural(idxs.length, "photo", "photos"), photos: sortByTime(idxs, isGuestAlbum(a)), folder: a.id });
    } else if ((m = /^person\/(.+)$/.exec(h))) {
      var person = null;
      G.people.forEach(function (p) { if (p.id === m[1]) person = p; });
      if (!person) return backHome();
      showList({ title: person.name || "Photos of this person", sub: plural(person.photos.length, "photo", "photos") + " — tap any photo to save it",
                 photos: byEvent(person.photos), face: faceSrc(person), grouped: true });
    } else if (h === "me") {
      if (!selfieResult) return backHome();
      showList({ title: "Photos of you", face: selfieResult.face,
                 sub: "We found " + plural(selfieResult.photos.length, "photo", "photos") + " that look like you. A few may be of someone who looks alike.",
                 photos: byEvent(selfieResult.photos), grouped: true });
    } else {
      return backHome(soft);
    }
    if (!soft) $("photos").scrollIntoView({ block: "start" });
  }
  function backHome(soft) {
    var wasList = !listView.hidden;
    listView.hidden = true; homeView.hidden = false;
    renderHome();
    if (wasList && !soft) window.scrollTo(0, homeScroll);
    if (navDepth > 0 && wasList) navDepth--;
  }

  // ───────────────────────── Find me with a selfie ─────────────────────────
  var selfieStatus = $("selfieStatus");
  var faceTools = null, faceData = null;
  var MATCH = 0.5, VOTE = 0.55;

  function say(html, isError) {
    selfieStatus.hidden = false;
    selfieStatus.className = "selfie-status" + (isError ? " is-error" : "");
    selfieStatus.innerHTML = html;
  }
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = src; s.onload = resolve; s.onerror = function () { reject(new Error("Could not load " + src)); };
      document.head.appendChild(s);
    });
  }
  function loadFaceTools() {
    if (!faceTools) {
      faceTools = loadScript("vendor/face-api.js").then(function () {
        var fa = window.faceapi;
        return Promise.all([
          fa.nets.tinyFaceDetector.loadFromUri("models"),
          fa.nets.faceLandmark68Net.loadFromUri("models"),
          fa.nets.faceRecognitionNet.loadFromUri("models"),
          getJSON("data/faces.json").then(function (j) { faceData = j; })
        ]);
      });
      faceTools.catch(function () { faceTools = null; });
    }
    return faceTools;
  }
  function decode(b64, scale) {
    var bin = atob(b64), out = new Float32Array(bin.length);
    for (var i = 0; i < bin.length; i++) { var v = bin.charCodeAt(i); out[i] = (v > 127 ? v - 256 : v) / scale; }
    return out;
  }
  function fileToImage(file) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error("That picture could not be opened. Please try a different one.")); };
      img.src = URL.createObjectURL(file);
    });
  }

  function findMe(file) {
    if (!file) return;
    if (G.demo) { say("This works once the real wedding photos are added.", true); return; }
    say('<span class="spinner"></span>Getting ready… the first time can take up to a minute.');
    var selfieUrl;
    loadFaceTools().then(function () {
      say('<span class="spinner"></span>Looking for you in the photos…');
      return fileToImage(file);
    }).then(function (img) {
      selfieUrl = img.src;
      var fa = window.faceapi;
      return fa.detectAllFaces(img, new fa.TinyFaceDetectorOptions({ inputSize: 512, scoreThreshold: 0.4 }))
        .withFaceLandmarks().withFaceDescriptors();
    }).then(function (found) {
      if (!found.length) {
        say("We could not see a face in that picture. Please try again in good light, looking straight at the camera.", true);
        return;
      }
      found.sort(function (a, b) { return b.detection.box.area - a.detection.box.area; });
      var me = found[0].descriptor;
      var best = {}, votes = {}, sizes = {};
      faceData.faces.forEach(function (f) {
        var pi = f[0], pid = f[2];
        if (pid) sizes[pid] = (sizes[pid] || 0) + 1;
        if (pi === null || pi === undefined || pi >= G.photos.length) return;
        var d = decode(f[1], faceData.scale || 254), s = 0;
        for (var k = 0; k < d.length; k++) { var x = d[k] - me[k]; s += x * x; }
        var dist = Math.sqrt(s);
        if (best[pi] === undefined || dist < best[pi]) best[pi] = dist;
        if (pid && dist < VOTE) votes[pid] = (votes[pid] || 0) + 1;
      });
      var set = {};
      Object.keys(best).forEach(function (pi) { if (best[pi] < MATCH) set[pi] = true; });
      // If the selfie clearly matches one of the sorted people, include all of their photos too.
      var person = null, bestShare = 0;
      Object.keys(votes).forEach(function (pid) {
        var share = votes[pid] / sizes[pid];
        if (votes[pid] >= 2 && share > bestShare) { bestShare = share; person = pid; }
      });
      if (person && bestShare >= 0.3) {
        G.people.forEach(function (p) { if (p.id === person) p.photos.forEach(function (pi) { set[pi] = true; }); });
      }
      var photos = Object.keys(set).map(Number);
      if (!photos.length) {
        say("Sorry, we could not find you in the photos yet. Try another selfie, or look through the events below.", true);
        return;
      }
      selfieStatus.hidden = true;
      selfieResult = { photos: photos, face: selfieUrl, person: person };
      go("#me");
    }).catch(function (err) {
      say("Something went wrong: " + friendly(err) + " Please try again.", true);
    });
  }
  $("selfieCamBtn").addEventListener("click", function () { $("selfieCam").click(); });
  $("selfiePickBtn").addEventListener("click", function () { $("selfiePick").click(); });
  ["selfieCam", "selfiePick"].forEach(function (id) {
    $(id).addEventListener("change", function () { var f = this.files[0]; this.value = ""; findMe(f); });
  });

  // ───────────────────────── Photo viewer ─────────────────────────
  var lb = $("lightbox"), stage = $("lbStage"), caption = $("lbCaption"), dl = $("lbDownload");
  var lbIndex = 0, lastFocus = null, lbHistory = false;

  function show(i) {
    if (!current.length) return closeLightbox();
    lbIndex = (i + current.length) % current.length;
    var p = G.photos[current[lbIndex]];
    stage.textContent = "";
    if (p.t === "v" && !p.src) {
      var fr = document.createElement("iframe");
      fr.src = "https://drive.google.com/file/d/" + p.id + "/preview";
      fr.allow = "autoplay; fullscreen"; fr.title = "Video";
      stage.appendChild(fr);
    } else {
      var img = photoImg(p, 2000);
      img.loading = "eager"; img.alt = p.n || "Wedding photo";
      stage.appendChild(img);
    }
    var album = G.albums[p.a];
    caption.textContent = (album ? albumName(album) + " · " : "") + (p.by ? "From " + p.by + " · " : "") + (lbIndex + 1) + " of " + current.length;
    dl.textContent = p.t === "v" ? "⬇ Save video" : "⬇ Save photo";
    dl.href = downloadUrl(p);
    if (p.src) dl.setAttribute("download", p.n || "photo"); else dl.removeAttribute("download");
  }
  function openLightbox(i) {
    lastFocus = document.activeElement;
    lb.hidden = false; document.body.style.overflow = "hidden";
    show(i); $("lbClose").focus();
    // So the phone's Back button closes the photo instead of leaving the page
    history.pushState({ lightbox: true }, "", location.href);
    lbHistory = true;
  }
  function closeLightbox() {
    lb.hidden = true; stage.textContent = ""; document.body.style.overflow = "";
    if (lastFocus) lastFocus.focus();
  }
  window.addEventListener("popstate", function () {
    if (!lb.hidden) { lbHistory = false; closeLightbox(); }
  });
  function requestClose() {
    if (lbHistory) { lbHistory = false; history.back(); }
    else closeLightbox();
  }
  $("lbClose").addEventListener("click", requestClose);
  $("lbPrev").addEventListener("click", function () { show(lbIndex - 1); });
  $("lbNext").addEventListener("click", function () { show(lbIndex + 1); });
  document.addEventListener("keydown", function (e) {
    if (lb.hidden) return;
    if (e.key === "Escape") requestClose();
    else if (e.key === "ArrowLeft") show(lbIndex - 1);
    else if (e.key === "ArrowRight") show(lbIndex + 1);
  });
  var touchX = null;
  stage.addEventListener("touchstart", function (e) { touchX = e.touches[0].clientX; }, { passive: true });
  stage.addEventListener("touchend", function (e) {
    if (touchX === null) return;
    var dx = e.changedTouches[0].clientX - touchX; touchX = null;
    if (Math.abs(dx) > 60) show(lbIndex + (dx < 0 ? 1 : -1));
  });

  loadData();
})();
