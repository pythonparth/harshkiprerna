/**
 * Wedding face indexer
 *
 * 1. Gets the list of albums and photos (from the Apps Script, or a local folder for testing)
 * 2. Finds every face in every new photo and remembers a "fingerprint" for it
 * 3. Groups the same person's faces together, like Google Photos does
 * 4. Writes, into the website's data/ folder:
 *      gallery.json  albums, photos and people (what the site shows)
 *      faces.json    face fingerprints, used by "Find me with a selfie" (runs on the guest's phone)
 *      faces/*.jpg   one round face picture per person
 *      index-state.json  what has been processed already, so the next run only does new photos
 *
 * Usage:
 *   SCRIPT_URL=https://script.google.com/macros/s/…/exec node index.js
 *   LOCAL_DIR=./some-photos node index.js           (test with photos on disk: one sub-folder per album)
 *
 * Options (environment variables):
 *   OUT_DIR       where data/ goes             (default: ../../data)
 *   GUEST_CODE    the Apps Script PASSCODE, if one is set
 *   MAX_MINUTES   stop early and save progress (default: 300)
 *   CLUSTER_DIST  how alike two faces must be to count as the same person (default: 0.5; lower = stricter)
 *   MIN_PHOTOS    hide people seen in fewer photos than this (default: 2)
 *   LISTING_FILE  re-group faces using a saved gallery.json instead of asking Drive (no downloads)
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const sharp = require('sharp');

const OUT = path.resolve(process.env.OUT_DIR || path.join(__dirname, '..', '..', 'data'));
const STATE_FILE = path.join(OUT, 'index-state.json');
const FACE_DIR = path.join(OUT, 'faces');
const SCRIPT_URL = process.env.SCRIPT_URL || '';
const GUEST_CODE = process.env.GUEST_CODE || '';
const LOCAL_DIR = process.env.LOCAL_DIR ? path.resolve(process.env.LOCAL_DIR) : '';
const MAX_MS = Number(process.env.MAX_MINUTES || 300) * 60000;
const CLUSTER_DIST = Number(process.env.CLUSTER_DIST || 0.5);
const MIN_PHOTOS = Number(process.env.MIN_PHOTOS || 2);
const IMAGE_PX = 2000;          // photos are analysed at this size (longest side)
const MIN_FACE_PX = 40;         // smaller faces are too blurry to recognise reliably
const MIN_SCORE = 0.6;          // detector confidence needed to keep a face
const Q = 254;                  // fingerprint values are stored as whole numbers: round(value * Q)
const STATE_VERSION = 1;

const started = Date.now();
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

// ───────────────────────── Face models ─────────────────────────
let tf, faceapi;
async function loadModels() {
  try {
    tf = require('@tensorflow/tfjs-node');
    faceapi = require('@vladmandic/face-api/dist/face-api.node.js');
  } catch (e) {
    tf = require('@tensorflow/tfjs');
    require('@tensorflow/tfjs-backend-wasm');
    faceapi = require('@vladmandic/face-api/dist/face-api.node-wasm.js');
    await tf.setBackend('wasm');
  }
  await tf.ready();
  const dir = path.join(path.dirname(require.resolve('@vladmandic/face-api/package.json')), 'model');
  await faceapi.nets.ssdMobilenetv1.loadFromDisk(dir);
  await faceapi.nets.faceLandmark68Net.loadFromDisk(dir);
  await faceapi.nets.faceRecognitionNet.loadFromDisk(dir);
  log('Face models ready, engine:', faceapi.tf.getBackend());
}

function iou(a, b) {
  const x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w), y2 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  return inter / (a.w * a.h + b.w * b.h - inter);
}

/** Detects faces in raw RGB pixels. Big group photos are also checked in 4 overlapping
 *  pieces, because the detector works on a small copy and would miss far-away faces. */
async function detect(raw, W, H) {
  const opts = new faceapi.SsdMobilenetv1Options({ minConfidence: MIN_SCORE, maxResults: 100 });
  const regions = [[0, 0, W, H]];
  const found = [];

  async function run([x0, y0, w, h]) {
    const t = tf.tidy(() => {
      const full = tf.tensor3d(raw, [H, W, 3], 'int32');
      return x0 || y0 || w !== W || h !== H ? full.slice([y0, x0, 0], [h, w, 3]) : full.clone();
    });
    let res = [];
    try {
      res = await faceapi.detectAllFaces(t, opts).withFaceLandmarks().withFaceDescriptors();
    } finally { t.dispose(); }
    for (const r of res) {
      const bx = r.detection.box;
      const box = { x: bx.x + x0, y: bx.y + y0, w: bx.width, h: bx.height, s: r.detection.score, d: r.descriptor };
      // Ignore faces cut off by a piece's edge; another piece (or the full photo) sees them whole.
      const edge = 3;
      const cut = (bx.x < edge && x0 > 0) || (bx.y < edge && y0 > 0) ||
                  (bx.x + bx.width > w - edge && x0 + w < W) || (bx.y + bx.height > h - edge && y0 + h < H);
      if (cut) continue;
      const dup = found.findIndex((f) => iou(f, box) > 0.35);
      if (dup === -1) found.push(box);
      else if (box.w > found[dup].w) found[dup] = box; // keep the sharper (bigger) view
    }
  }

  await run(regions[0]);
  const allBig = found.length > 0 && found.length <= 2 && found.every((f) => f.w > W * 0.08);
  if (!allBig && Math.max(W, H) >= 1000) {
    const tw = Math.round(W * 0.6), th = Math.round(H * 0.6);
    for (const [x, y] of [[0, 0], [W - tw, 0], [0, H - th], [W - tw, H - th]]) await run([x, y, tw, th]);
  }
  return found.filter((f) => f.w >= MIN_FACE_PX && f.h >= MIN_FACE_PX);
}

// ───────────────────────── Getting photos ─────────────────────────
async function fetchRetry(url, tries = 4) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { redirect: 'follow' });
      if (res.ok) return res;
      last = new Error('HTTP ' + res.status + ' for ' + url.split('?')[0]);
      if (res.status === 404 || res.status === 403) break;
    } catch (e) { last = e; }
    await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
  }
  throw last;
}

async function getListing() {
  if (process.env.LISTING_FILE) return JSON.parse(fs.readFileSync(process.env.LISTING_FILE, 'utf8'));
  if (LOCAL_DIR) {
    const albums = [], photos = [];
    const dirs = fs.readdirSync(LOCAL_DIR, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
    for (const name of dirs) {
      const files = fs.readdirSync(path.join(LOCAL_DIR, name)).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort();
      if (!files.length) continue;
      const list = [];
      for (const f of files) {
        const p = path.join(LOCAL_DIR, name, f);
        const m = await sharp(p).metadata();
        const id = 'L' + crypto.createHash('md5').update(name + '/' + f).digest('hex').slice(0, 12);
        list.push({ id, n: f, t: 'i', a: albums.length, ts: fs.statSync(p).mtime.toISOString().slice(0, 19),
                    w: m.width, h: m.height, src: path.relative(path.dirname(OUT), p).split(path.sep).join('/') });
      }
      albums.push({ id: 'A' + albums.length, name, count: list.length, cover: list[0].id, first: list[0].ts });
      photos.push(...list);
    }
    return { ok: true, generated: new Date().toISOString(), guestAlbum: null, albums, photos, people: [] };
  }
  if (!SCRIPT_URL) throw new Error('Set SCRIPT_URL (the Apps Script web app URL) or LOCAL_DIR.');
  const url = SCRIPT_URL + '?action=gallery' + (GUEST_CODE ? '&code=' + encodeURIComponent(GUEST_CODE) : '');
  const res = await fetchRetry(url);
  const text = await res.text();
  let j;
  try { j = JSON.parse(text); } catch (e) { throw new Error('The Apps Script did not answer with data. Is it deployed with access "Anyone"? Got: ' + text.slice(0, 200)); }
  if (!j.ok) throw new Error('Apps Script said: ' + j.error);
  return j;
}

/** Returns raw RGB pixels of the photo, at most IMAGE_PX on its longest side. */
async function loadPixels(photo, listing) {
  let buf;
  if (photo.src) buf = fs.readFileSync(path.join(path.dirname(OUT), photo.src));
  else {
    const urls = [
      `https://drive.google.com/thumbnail?id=${photo.id}&sz=w${IMAGE_PX}`,
      `https://lh3.googleusercontent.com/d/${photo.id}=w${IMAGE_PX}`,
    ];
    let err;
    for (const u of urls) {
      try {
        const res = await fetchRetry(u, 3);
        if (!/^image\//.test(res.headers.get('content-type') || '')) throw new Error('not an image (is the folder shared "Anyone with the link"?)');
        buf = Buffer.from(await res.arrayBuffer());
        break;
      } catch (e) { err = e; }
    }
    if (!buf) throw err;
  }
  const { data, info } = await sharp(buf).rotate()
    .resize({ width: IMAGE_PX, height: IMAGE_PX, fit: 'inside', withoutEnlargement: true })
    .removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, W: info.width, H: info.height, buf };
}

// ───────────────────────── Fingerprints ─────────────────────────
function pack(desc) {
  const b = Buffer.alloc(desc.length);
  for (let i = 0; i < desc.length; i++) b.writeInt8(Math.max(-127, Math.min(127, Math.round(desc[i] * Q))), i);
  return b.toString('base64');
}
function unpack(s) {
  const b = Buffer.from(s, 'base64'), out = new Float32Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.readInt8(i) / Q;
  return out;
}

/** Chinese-whispers clustering: each face repeatedly takes the most common
 *  "person label" among the faces that look like it, until the groups settle. */
function cluster(vecs, maxDist = CLUSTER_DIST) {
  const n = vecs.length, dim = n ? vecs[0].length : 0;
  const nbrs = Array.from({ length: n }, () => []);
  const lim = maxDist * maxDist;
  for (let i = 0; i < n; i++) {
    const a = vecs[i];
    for (let j = i + 1; j < n; j++) {
      const b = vecs[j];
      let s = 0;
      for (let k = 0; k < dim && s < lim; k++) { const d = a[k] - b[k]; s += d * d; }
      if (s < lim) { const w = 1 - Math.sqrt(s) / maxDist + 0.05; nbrs[i].push([j, w]); nbrs[j].push([i, w]); }
    }
  }
  const label = Array.from({ length: n }, (_, i) => i);
  const order = label.slice();
  let seed = 42;
  const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let it = 0; it < 30; it++) {
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    let changed = 0;
    for (const i of order) {
      if (!nbrs[i].length) continue;
      const score = new Map();
      for (const [j, w] of nbrs[i]) score.set(label[j], (score.get(label[j]) || 0) + w);
      let best = label[i], bestScore = -1;
      for (const [l, s] of score) if (s > bestScore || (s === bestScore && l < best)) { best = l; bestScore = s; }
      if (best !== label[i]) { label[i] = best; changed++; }
    }
    if (!changed) break;
  }
  return label;
}

const GOOD_SCORE = Number(process.env.GOOD_SCORE || 0.92); // only clear faces start a person's group
const GOOD_PX = 60;
const ATTACH_DIST = 0.45;  // blurrier faces join a person only if this close to them
const SPLIT_DIST = 0.42;   // stricter second pass for groups that look mixed

function dist2(a, b) { let s = 0; for (let k = 0; k < a.length; k++) { const d = a[k] - b[k]; s += d * d; } return s; }
function centroid(idxs, vecs) {
  const c = new Float32Array(vecs[idxs[0]].length);
  for (const i of idxs) for (let k = 0; k < c.length; k++) c[k] += vecs[i][k] / idxs.length;
  return c;
}

/** Returns a person label per face (-1 = nobody). Labels are face indexes. */
function groupFaces(faces, vecs) {
  const n = faces.length, label = new Array(n).fill(-1);
  const good = [];
  faces.forEach((f, i) => { if (f.s >= GOOD_SCORE && f.px >= GOOD_PX) good.push(i); });
  const run = (idxs, maxDist) => {
    const l = cluster(idxs.map((i) => vecs[i]), maxDist);
    idxs.forEach((fi, k) => { label[fi] = idxs[l[k]]; });
  };
  run(good, CLUSTER_DIST);

  const members = () => {
    const m = new Map();
    label.forEach((l, i) => { if (l !== -1) { if (!m.has(l)) m.set(l, []); m.get(l).push(i); } });
    return m;
  };
  // A real person appears once per photo. Groups with many "same photo" faces are several
  // people chained together: group them again, more strictly.
  for (const idxs of members().values()) {
    const photos = new Set(idxs.map((i) => faces[i].f)).size;
    if (idxs.length >= 8 && idxs.length / photos > 1.15) run(idxs, SPLIT_DIST);
  }
  // Keep only the closest face per photo in each group
  for (const idxs of members().values()) {
    const c = centroid(idxs, vecs), best = new Map();
    for (const i of idxs) {
      const d = dist2(vecs[i], c), b = best.get(faces[i].f);
      if (!b || d < b.d) { if (b) label[b.i] = -1; best.set(faces[i].f, { i, d }); } else label[i] = -1;
    }
  }
  // Attach the remaining faces to the closest person, if close enough and not already in that photo
  const groups = [...members().entries()].filter(([, idxs]) => new Set(idxs.map((i) => faces[i].f)).size >= MIN_PHOTOS)
    .map(([l, idxs]) => ({ l, c: centroid(idxs, vecs), photos: new Set(idxs.map((i) => faces[i].f)) }));
  const lim = ATTACH_DIST * ATTACH_DIST;
  for (let i = 0; i < n; i++) {
    if (label[i] !== -1 && groups.some((g) => g.l === label[i])) continue;
    let best = null, bd = lim;
    for (const g of groups) {
      if (g.photos.has(faces[i].f)) continue;
      const d = dist2(vecs[i], g.c);
      if (d < bd) { bd = d; best = g; }
    }
    if (label[i] !== -1 && !best) continue; // a small group of its own; keep it
    label[i] = best ? best.l : -1;
    if (best) best.photos.add(faces[i].f);
  }
  return label;
}

async function faceCrop(photo, f, file) {
  const { buf } = await loadPixels(photo);
  const img = sharp(buf).rotate().resize({ width: IMAGE_PX, height: IMAGE_PX, fit: 'inside', withoutEnlargement: true });
  const { data, info } = await img.jpeg().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  const size = Math.round(Math.max(f.b[2] * W, f.b[3] * H) * 1.7);
  const cx = (f.b[0] + f.b[2] / 2) * W, cy = (f.b[1] + f.b[3] / 2) * H;
  const left = Math.max(0, Math.min(W - size, Math.round(cx - size / 2)));
  const top = Math.max(0, Math.min(H - size, Math.round(cy - size / 2)));
  const side = Math.min(size, W, H);
  await sharp(data).extract({ left, top, width: side, height: side }).resize(200, 200).jpeg({ quality: 82 }).toFile(file);
}

// ───────────────────────── Main ─────────────────────────
async function main() {
  fs.mkdirSync(FACE_DIR, { recursive: true });
  const listing = await getListing();
  log(`Found ${listing.albums.length} albums and ${listing.photos.length} photos`);

  let state = { version: STATE_VERSION, done: {}, faces: [], people: {} };
  try {
    const old = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    if (old.version === STATE_VERSION) state = old;
  } catch (e) { /* first run */ }

  // Forget photos that were removed from Drive
  const byId = new Map(listing.photos.map((p) => [p.id, p]));
  state.faces = state.faces.filter((f) => byId.has(f.f));
  for (const id of Object.keys(state.done)) if (!byId.has(id)) delete state.done[id];

  const todo = listing.photos.filter((p) => p.t === 'i' && !(p.id in state.done));
  log(`${todo.length} new photos to look at`);
  const save = () => fs.writeFileSync(STATE_FILE, JSON.stringify(state));
  let finishedAll = true;
  if (todo.length) {
    await loadModels();
    for (let i = 0; i < todo.length; i++) {
      if (Date.now() - started > MAX_MS) { finishedAll = false; log('Time is up; saving progress for the next run.'); break; }
      const p = todo[i];
      try {
        const { data, W, H } = await loadPixels(p);
        const faces = await detect(data, W, H);
        faces.forEach((f, k) => state.faces.push({
          f: p.id, k, s: Math.round(f.s * 100) / 100,
          b: [f.x / W, f.y / H, f.w / W, f.h / H].map((v) => Math.round(v * 10000) / 10000),
          px: Math.round(f.w), d: pack(f.d),
        }));
        state.done[p.id] = faces.length;
        log(`[${i + 1}/${todo.length}] ${p.n}: ${faces.length} faces`);
      } catch (e) {
        log(`[${i + 1}/${todo.length}] ${p.n}: skipped (${e.message})`);
      }
      if (i % 20 === 19) save();
    }
    save();
  }

  // ── Group faces into people ──
  const vecs = state.faces.map((f) => unpack(f.d));
  const labels = groupFaces(state.faces, vecs);
  const groups = new Map();
  labels.forEach((l, i) => { if (l === -1) return; if (!groups.has(l)) groups.set(l, []); groups.get(l).push(i); });

  const prevRep = new Map(Object.entries(state.people || {}).map(([pid, rep]) => [rep, pid]));
  const photoIdx = new Map(listing.photos.map((p, i) => [p.id, i]));
  const people = [], newPeople = {};
  const faceKey = (f) => f.f + ':' + f.k;
  const median = (a) => { const b = a.slice().sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
  for (const members of groups.values()) {
    const photoSet = new Set(members.map((i) => state.faces[i].f));
    if (photoSet.size < MIN_PHOTOS) continue;
    // Mostly blurry, low-confidence faces: many different people pooled together, not one person.
    if (median(members.map((i) => state.faces[i].s)) < 0.9) continue;
    // Keep the person's ID from earlier runs (so links keep working) ...
    let pid = null;
    for (const i of members) {
      const key = faceKey(state.faces[i]);
      if (prevRep.has(key) && !newPeople[prevRep.get(key)]) { pid = prevRep.get(key); break; }
    }
    // ... but show their most typical clear face: sharp, big, not cut off by the photo's edge,
    // and closest to the middle of everyone else in the group.
    const c = centroid(members, vecs);
    const clear = (min) => members.filter((i) => {
      const f = state.faces[i];
      return f.s >= min.s && f.px >= min.px && f.b[0] > 0.01 && f.b[1] > 0.01 && f.b[0] + f.b[2] < 0.99 && f.b[1] + f.b[3] < 0.99;
    });
    let pool = clear({ s: 0.95, px: 110 });
    if (pool.length < 3) pool = clear({ s: 0.9, px: 80 });
    if (pool.length < 2) pool = members;
    const rep = pool.reduce((best, i) => (dist2(vecs[i], c) < dist2(vecs[best], c) ? i : best), pool[0]);
    if (!pid) pid = 'p' + crypto.createHash('md5').update(faceKey(state.faces[rep])).digest('hex').slice(0, 8);
    newPeople[pid] = faceKey(state.faces[rep]);
    const idxs = [...photoSet].map((id) => photoIdx.get(id)).filter((x) => x !== undefined)
      .sort((a, b) => (listing.photos[a].ts < listing.photos[b].ts ? -1 : 1));
    people.push({ id: pid, rep, count: idxs.length, photos: idxs });
  }
  people.sort((a, b) => b.count - a.count);
  state.people = newPeople;
  save();

  // Optional names / hiding, edited by hand: data/names.json  {"p1a2b3c4": "Dadi ji", "p9f8e7d6": "hide"}
  let names = {};
  try { names = JSON.parse(fs.readFileSync(path.join(OUT, 'names.json'), 'utf8')); } catch (e) { /* none */ }

  // People given the same name are one person split into two groups: join them.
  const mergedInto = {};
  const byName = new Map();
  for (const p of people) {
    const nm = String(names[p.id] || '').trim().toLowerCase();
    if (!nm || nm === 'hide') continue;
    const keep = byName.get(nm);
    if (!keep) { byName.set(nm, p); continue; }
    keep.photos = [...new Set(keep.photos.concat(p.photos))]
      .sort((a, b) => (listing.photos[a].ts < listing.photos[b].ts ? -1 : 1));
    keep.count = keep.photos.length;
    mergedInto[p.id] = keep.id;
    p.merged = true;
  }
  people.sort((a, b) => b.count - a.count);

  // ── Face pictures ──
  const keep = new Set();
  for (const p of people) {
    const file = path.join(FACE_DIR, p.id + '.jpg');
    keep.add(p.id + '.jpg');
    const f = state.faces[p.rep];
    const want = faceKey(f);
    state.pictures = state.pictures || {};
    if ((fs.existsSync(file) && state.pictures[p.id] === want) || process.env.SKIP_FACE_PICTURES) continue;
    try { await faceCrop(byId.get(f.f), f, file); state.pictures[p.id] = want; }
    catch (e) { log('Could not make face picture for', p.id, e.message); }
  }
  save();
  if (!process.env.SKIP_FACE_PICTURES) {
    for (const f of fs.readdirSync(FACE_DIR)) if (!keep.has(f)) fs.unlinkSync(path.join(FACE_DIR, f));
  }

  const gen = new Date().toISOString();
  const gallery = {
    generated: gen,
    guestAlbum: listing.guestAlbum || null,
    albums: listing.albums,
    photos: listing.photos,
    people: people
      .filter((p) => !p.merged && String(names[p.id] || '').trim().toLowerCase() !== 'hide')
      .map((p) => ({ id: p.id, name: String(names[p.id] || '').trim(), count: p.count, photos: p.photos })),
    indexing: finishedAll ? null : 'Still finding faces in some photos; more people will appear soon.',
  };
  fs.writeFileSync(path.join(OUT, 'gallery.json'), JSON.stringify(gallery));

  const personOfFace = new Map();
  people.forEach((p) => { for (const i of groups.get(labels[p.rep])) personOfFace.set(i, mergedInto[p.id] || p.id); });
  const faces = {
    generated: gen, scale: Q,
    faces: state.faces.map((f, i) => [photoIdx.get(f.f), f.d, personOfFace.get(i) || '']),
  };
  fs.writeFileSync(path.join(OUT, 'faces.json'), JSON.stringify(faces));
  log(`Done: ${state.faces.length} faces, ${people.length} people, ${listing.photos.length} photos.`);
}

main().catch((e) => { console.error('Indexer failed:', e.message); process.exit(1); });
