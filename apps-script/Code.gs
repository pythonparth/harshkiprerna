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
  Logger.log('Ready! Photos will be saved in: ' + folder.getUrl());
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
