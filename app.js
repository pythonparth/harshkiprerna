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
      if (stats.done) loadGallery(true);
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
      if (DEMO) demoAdd(job.file);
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

  // ───────────────────────── Gallery ─────────────────────────
  var grid = $("grid"), statusEl = $("galleryStatus"), moreBtn = $("moreBtn");
  var items = [], nextToken = null, filter = "all", loading = false, loadId = 0;

  function thumb(it, w) { return it.src || "https://drive.google.com/thumbnail?id=" + it.id + "&sz=w" + w; }
  function isVideo(it) { return /^video\//.test(it.type); }
  function visible() {
    return items.filter(function (it) { return filter === "all" || it.type.indexOf(filter + "/") === 0; });
  }

  // Demo content so the page can be previewed before Drive is connected
  var demoItems = [];
  function demoPic(i) {
    var hues = [[350, 30], [20, 45], [330, 10], [40, 350], [300, 340], [10, 50]];
    var h = hues[i % hues.length];
    var svg = "<svg xmlns='http://www.w3.org/2000/svg' width='600' height='600'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'>" +
      "<stop offset='0' stop-color='hsl(" + h[0] + ",70%,82%)'/><stop offset='1' stop-color='hsl(" + h[1] + ",65%,68%)'/></linearGradient></defs>" +
      "<rect width='600' height='600' fill='url(#g)'/><text x='300' y='340' font-size='150' text-anchor='middle' fill='white' opacity='.85'>♥</text></svg>";
    return "data:image/svg+xml," + encodeURIComponent(svg);
  }
  function demoAdd(file) {
    demoItems.unshift({ id: "d" + Date.now() + Math.random(), name: file.name, type: guessType(file),
      by: nameInput.value.trim(), src: /^image\//.test(guessType(file)) ? URL.createObjectURL(file) : demoPic(demoItems.length) });
  }
  if (DEMO) for (var d = 0; d < 8; d++) demoItems.push({ id: "d" + d, name: "Sample " + (d + 1) + ".jpg", type: d === 2 ? "video/mp4" : "image/jpeg", by: "Sample", src: demoPic(d) });

  function fetchPage(token) {
    if (DEMO) return Promise.resolve({ files: demoItems.slice(), nextPageToken: null });
    var u = cfg.scriptUrl + "?action=list&code=" + encodeURIComponent(CODE) + (token ? "&pageToken=" + encodeURIComponent(token) : "");
    return fetch(u).then(function (r) { return r.json(); }).then(function (j) {
      if (!j.ok) throw new Error(j.error || "Could not load photos");
      return j;
    });
  }

  function loadGallery(reset) {
    if (loading && !reset) return;
    var myId = ++loadId;
    loading = true; moreBtn.disabled = true;
    if (reset) nextToken = null;
    if (!items.length) statusEl.textContent = "Loading photos…";
    fetchPage(nextToken).then(function (j) {
      if (myId !== loadId) return;
      items = reset ? j.files : items.concat(j.files);
      nextToken = j.nextPageToken;
      render();
    }, function (err) {
      if (myId !== loadId) return;
      statusEl.textContent = "Could not load the photos. " + friendly(err);
    }).then(function () {
      if (myId !== loadId) return;
      loading = false; moreBtn.disabled = false;
    });
  }

  function render() {
    var list = visible();
    grid.textContent = "";
    list.forEach(function (it, i) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "tile";
      b.style.animationDelay = Math.min(i, 12) * 40 + "ms";
      b.setAttribute("aria-label", (isVideo(it) ? "Play video" : "Open photo") + (it.by ? " from " + it.by : ""));
      var img = document.createElement("img");
      img.loading = "lazy"; img.alt = ""; img.referrerPolicy = "no-referrer";
      img.src = thumb(it, 480);
      b.appendChild(img);
      if (isVideo(it)) { var pl = document.createElement("span"); pl.className = "play"; pl.textContent = "▶"; b.appendChild(pl); }
      b.addEventListener("click", function () { openLightbox(i); });
      grid.appendChild(b);
    });
    moreBtn.hidden = !nextToken;
    if (!list.length) statusEl.textContent = nextToken ? "Press “Show more” to look further." : "No photos here yet — be the first to add one!";
    else statusEl.textContent = list.length + (nextToken ? "+" : "") + (list.length === 1 ? " item" : " items");
  }

  document.querySelectorAll(".chip[data-filter]").forEach(function (chip) {
    chip.addEventListener("click", function () {
      filter = chip.dataset.filter;
      document.querySelectorAll(".chip[data-filter]").forEach(function (c) { c.classList.toggle("is-on", c === chip); });
      render();
    });
  });
  $("refreshBtn").addEventListener("click", function () { loadGallery(true); });
  moreBtn.addEventListener("click", function () { loadGallery(false); });

  // ───────────────────────── Photo viewer ─────────────────────────
  var lb = $("lightbox"), stage = $("lbStage"), caption = $("lbCaption"), dl = $("lbDownload");
  var lbIndex = 0, lastFocus = null;

  function show(i) {
    var list = visible();
    if (!list.length) return closeLightbox();
    lbIndex = (i + list.length) % list.length;
    var it = list[lbIndex];
    stage.textContent = "";
    if (isVideo(it) && !it.src) {
      var fr = document.createElement("iframe");
      fr.src = "https://drive.google.com/file/d/" + it.id + "/preview";
      fr.allow = "autoplay; fullscreen"; fr.title = "Video";
      stage.appendChild(fr);
    } else {
      var img = document.createElement("img");
      img.alt = it.name || "Wedding photo"; img.referrerPolicy = "no-referrer";
      img.src = thumb(it, 2000);
      stage.appendChild(img);
    }
    caption.textContent = (it.by ? "From " + it.by + " · " : "") + (lbIndex + 1) + " of " + list.length;
    dl.textContent = isVideo(it) ? "⬇ Save video" : "⬇ Save photo";
    if (it.src) { dl.href = it.src; dl.setAttribute("download", it.name || "photo"); }
    else { dl.href = "https://drive.google.com/uc?export=download&id=" + it.id; dl.removeAttribute("download"); }
  }
  function openLightbox(i) {
    lastFocus = document.activeElement;
    lb.hidden = false; document.body.style.overflow = "hidden";
    show(i); $("lbClose").focus();
  }
  function closeLightbox() {
    lb.hidden = true; stage.textContent = ""; document.body.style.overflow = "";
    if (lastFocus) lastFocus.focus();
  }
  $("lbClose").addEventListener("click", closeLightbox);
  $("lbPrev").addEventListener("click", function () { show(lbIndex - 1); });
  $("lbNext").addEventListener("click", function () { show(lbIndex + 1); });
  document.addEventListener("keydown", function (e) {
    if (lb.hidden) return;
    if (e.key === "Escape") closeLightbox();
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

  loadGallery(true);
})();
