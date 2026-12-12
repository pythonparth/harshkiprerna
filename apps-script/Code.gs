/**
 * Wedding photo backend — Google Apps Script
 *
 * Runs as YOU, so guests can add photos/videos to a folder in YOUR Google Drive
 * without signing in. Setup steps are in README.md.
 */

// Optional: a guest code. Leave '' to let anyone with the website link upload.
var PASSCODE = '';

// Optional: ID of an existing Drive folder to use. Leave '' and setup() will
// create a folder called "Wedding Photos & Videos" for you.
var FOLDER_ID = '1y1eRcxRMzHzBAywOQJxGhNCyHNk1QVBf';

// The photographer's folder. Each folder inside it becomes an event album on
// the website (e.g. "Haldi", "Sangeet", "Wedding"). Leave '' to show only guest uploads.
var GALLERY_FOLDER_ID = '1Vqh8EZb6v3_uYhkDU_qGtrM5Uzlx5vyn';

// Biggest single file a guest may upload (bytes). Default 5 GB.
var MAX_FILE_BYTES = 5 * 1024 * 1024 * 1024;

var UPLOAD_PREFIX = 'https://www.googleapis.com/upload/drive/v3/files?';

/** Run this ONCE from the Apps Script editor (Run ▶ setup) and approve access. */
function setup() {
  var props = PropertiesService.getScriptProperties();
  var id = FOLDER_ID || props.getProperty('FOLDER_ID');
  var folder = id ? DriveApp.getFolderById(id) : DriveApp.createFolder('Wedding Photos & Videos');
  props.setProperty('FOLDER_ID', folder.getId());
  // Lets the website show thumbnails and download links to guests.
  folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  if (GALLERY_FOLDER_ID) {
    DriveApp.getFolderById(GALLERY_FOLDER_ID)
      .setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  }
  Logger.log('Ready! Guest photos will be saved in: ' + folder.getUrl());
}

function folderId_() {
  var id = FOLDER_ID || PropertiesService.getScriptProperties().getProperty('FOLDER_ID');
  if (!id) throw new Error('Run setup() in the Apps Script editor first.');
  return id;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function checkCode_(code) {
  if (PASSCODE && String(code || '') !== PASSCODE) throw new Error('BAD_CODE');
}

function doGet(e) {
  try {
    var p = e.parameter || {};
    checkCode_(p.code);
    if (p.action === 'list') return json_(list_(p.pageToken));
    if (p.action === 'gallery') return json_(gallery_());
    return json_({ ok: true, message: 'Wedding photo backend is running.' });
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  }
}

function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents);
    checkCode_(body.code);
    if (body.action === 'init') return json_(init_(body));
    if (body.action === 'chunk') return json_(chunk_(body));
    if (body.action === 'status') return json_(status_(body));
    throw new Error('Unknown action');
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  }
}

/** Newest-first list of photos and videos in the folder. */
function list_(pageToken) {
  var q = "'" + folderId_() + "' in parents and trashed = false and " +
          "(mimeType contains 'image/' or mimeType contains 'video/')";
  var url = 'https://www.googleapis.com/drive/v3/files' +
    '?q=' + encodeURIComponent(q) +
    '&orderBy=' + encodeURIComponent('createdTime desc') +
    '&pageSize=48' +
    '&fields=' + encodeURIComponent('nextPageToken,files(id,name,mimeType,createdTime,description)') +
    (pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : '');
  var res = UrlFetchApp.fetch(url, {
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    muteHttpExceptions: true
  });
  if (res.getResponseCode() !== 200) throw new Error('Could not read the folder: ' + res.getContentText());
  var data = JSON.parse(res.getContentText());
  return {
    ok: true,
    nextPageToken: data.nextPageToken || null,
    files: (data.files || []).map(function (f) {
      return {
        id: f.id, name: f.name, type: f.mimeType,
        created: f.createdTime, by: f.description || ''
      };
    })
  };
}

/** Every page of a Drive search, using the Drive REST API. */
function driveList_(q, fields) {
  var out = [], token = null;
  do {
    var url = 'https://www.googleapis.com/drive/v3/files' +
      '?q=' + encodeURIComponent(q) +
      '&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true' +
      '&fields=' + encodeURIComponent('nextPageToken,files(' + fields + ')') +
      (token ? '&pageToken=' + encodeURIComponent(token) : '');
    var res = UrlFetchApp.fetch(url, {
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
      muteHttpExceptions: true
    });
    if (res.getResponseCode() !== 200) throw new Error('Could not read a folder: ' + res.getContentText());
    var data = JSON.parse(res.getContentText());
    out = out.concat(data.files || []);
    token = data.nextPageToken;
  } while (token);
  return out;
}

/** "2026:11:19 06:16:02" (camera time) -> "2026-11-19T06:16:02" */
function takenAt_(f) {
  var t = f.imageMediaMetadata && f.imageMediaMetadata.time;
  var m = t && /^(\d{4}):(\d\d):(\d\d) (\d\d:\d\d:\d\d)/.exec(t);
  return m ? m[1] + '-' + m[2] + '-' + m[3] + 'T' + m[4] : String(f.createdTime || '').slice(0, 19);
}

/**
 * All albums and photos for the website: one album per folder that holds photos
 * (inside the photographer's folder), plus the guests' upload folder.
 */
function gallery_() {
  var FIELDS = 'id,name,mimeType,createdTime,imageMediaMetadata(time,width,height,rotation),videoMediaMetadata(width,height)';
  var albums = [], photos = [];
  function addFolder(id, name) {
    var items = driveList_("'" + id + "' in parents and trashed = false", FIELDS);
    var media = items.filter(function (f) { return /^(image|video)\//.test(f.mimeType); });
    var subs = items.filter(function (f) { return f.mimeType === 'application/vnd.google-apps.folder'; });
    if (media.length) {
      var list = media.map(function (f) {
        var md = f.imageMediaMetadata || f.videoMediaMetadata || {};
        var turned = md.rotation === 1 || md.rotation === 3;
        return { id: f.id, n: f.name, t: /^video/.test(f.mimeType) ? 'v' : 'i', a: albums.length,
                 ts: takenAt_(f), w: (turned ? md.height : md.width) || 0, h: (turned ? md.width : md.height) || 0 };
      }).sort(function (x, y) { return x.ts < y.ts ? -1 : x.ts > y.ts ? 1 : 0; });
      albums.push({ id: id, name: name, count: list.length, cover: list[0].id, first: list[0].ts });
      photos = photos.concat(list);
    }
    return subs.sort(function (x, y) { return x.name < y.name ? -1 : 1; });
  }
  function walk(id, name, depth) {
    var subs = addFolder(id, name);
    if (depth < 4) subs.forEach(function (s) { walk(s.id, depth === 0 ? s.name : name + ' - ' + s.name, depth + 1); });
  }
  if (GALLERY_FOLDER_ID) walk(GALLERY_FOLDER_ID, 'More photos', 0);
  var guestFolder = FOLDER_ID || PropertiesService.getScriptProperties().getProperty('FOLDER_ID');
  var guestAlbum = null;
  if (guestFolder && guestFolder !== GALLERY_FOLDER_ID) {
    var before = albums.length;
    addFolder(guestFolder, 'Photos from guests');
    if (albums.length > before) guestAlbum = guestFolder;
  }
  return { ok: true, generated: new Date().toISOString(), guestAlbum: guestAlbum || guestFolder || null,
           albums: albums, photos: photos, people: [] };
}

/** Start a resumable upload and hand the one-file upload address to the browser. */
function init_(b) {
  var mime = String(b.mimeType || '');
  var size = Number(b.size);
  if (!/^(image|video)\//.test(mime)) throw new Error('Only photos and videos can be uploaded.');
  if (!(size > 0) || size > MAX_FILE_BYTES) throw new Error('This file is too large.');

  var who = String(b.uploader || '').replace(/[\r\n]/g, ' ').slice(0, 60).trim();
  var name = String(b.name || 'photo').replace(/[\\\/\r\n]/g, '_').slice(0, 150);
  var meta = {
    name: (who ? who + ' - ' : '') + name,
    parents: [folderId_()],
    description: who
  };
  var headers = {
    Authorization: 'Bearer ' + ScriptApp.getOAuthToken(),
    'X-Upload-Content-Type': mime,
    'X-Upload-Content-Length': String(size)
  };
  var opts = {
    method: 'post',
    contentType: 'application/json; charset=UTF-8',
    payload: JSON.stringify(meta),
    muteHttpExceptions: true
  };
  var res;
  var origin = String(b.origin || '');
  try {
    // Passing the website's origin lets the browser send the file straight to Drive.
    if (/^https?:\/\/[\w.\-:]+$/.test(origin)) headers.Origin = origin;
    opts.headers = headers;
    res = UrlFetchApp.fetch(UPLOAD_PREFIX + 'uploadType=resumable', opts);
  } catch (err) {
    delete headers.Origin;
    opts.headers = headers;
    res = UrlFetchApp.fetch(UPLOAD_PREFIX + 'uploadType=resumable', opts);
  }
  if (res.getResponseCode() !== 200) throw new Error('Could not start upload: ' + res.getContentText());
  var h = res.getHeaders();
  return { ok: true, uploadUrl: h.Location || h.location };
}

function checkUploadUrl_(u) {
  if (String(u).indexOf(UPLOAD_PREFIX) !== 0) throw new Error('Bad upload address');
}

function progress_(res) {
  var code = res.getResponseCode();
  if (code === 200 || code === 201) return { ok: true, done: true };
  if (code === 308) {
    var h = res.getHeaders();
    var range = h.Range || h.range;
    var m = range && /-(\d+)$/.exec(range);
    return { ok: true, done: false, offset: m ? Number(m[1]) + 1 : 0 };
  }
  throw new Error('Upload failed (' + code + '): ' + res.getContentText().slice(0, 300));
}

/** Fallback path: the browser sends a piece of the file here and we pass it to Drive. */
function chunk_(b) {
  checkUploadUrl_(b.uploadUrl);
  var bytes = Utilities.base64Decode(b.data);
  var start = Number(b.offset), total = Number(b.total);
  var res = UrlFetchApp.fetch(b.uploadUrl, {
    method: 'put',
    payload: bytes,
    headers: { 'Content-Range': 'bytes ' + start + '-' + (start + bytes.length - 1) + '/' + total },
    muteHttpExceptions: true
  });
  return progress_(res);
}

/** Ask Drive how much of the file it already has (used to resume after a hiccup). */
function status_(b) {
  checkUploadUrl_(b.uploadUrl);
  var res = UrlFetchApp.fetch(b.uploadUrl, {
    method: 'put',
    headers: { 'Content-Range': 'bytes */' + Number(b.total) },
    muteHttpExceptions: true
  });
  return progress_(res);
}
