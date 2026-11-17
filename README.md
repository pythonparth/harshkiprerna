# Wedding Album

A simple, animated wedding website where guests can add photos and videos straight
into a folder in **your Google Drive** — no sign-in, no app — and everyone can view
and download them.

- `index.html`, `styles.css`, `app.js` — the website (plain files, no build step)
- `config.js` — **your names, date and Drive link** (the only file you edit)
- `apps-script/Code.gs` — small Google Apps Script that saves uploads into your Drive

Until `scriptUrl` is filled in, the site runs in **preview mode** with sample pictures
and pretend uploads, so you can look at it safely.

## 1. Connect your Google Drive (about 5 minutes)

1. Go to <https://script.google.com> (signed in to the Google account whose Drive you
   want to use) → **New project**.
2. Delete the sample code, paste in everything from `apps-script/Code.gs`, and save.
   - Optional: set `PASSCODE = 'something'` so only people with your link can upload.
   - Optional: set `FOLDER_ID` to an existing folder's ID. Otherwise a folder named
     **“Wedding Photos & Videos”** is created for you.
3. In the left sidebar click **Services ＋ → Drive API → Add**.
4. Choose the function **`setup`** in the toolbar and press **Run**. Approve the
   permission prompt (“Advanced → Go to project” if Google shows a warning — it is
   your own script).
5. **Deploy → New deployment → type: Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Press **Deploy** and copy the **Web app URL** (ends in `/exec`).
6. Paste that URL into `scriptUrl` in `config.js`, and fill in your names and date.

If you later change `Code.gs`, use **Deploy → Manage deployments → Edit → New version**
so the URL stays the same.

## 2. Put the website online

Any static host works. With GitHub Pages: put these files at the root of a repository,
then **Settings → Pages → Deploy from a branch → main / root**. Your link will be
`https://<username>.github.io/<repository>/`.

If you set a passcode, share the link as `…/?code=YOURCODE` (or put it in `guestCode`
in `config.js`). Printing that link as a QR code on table cards works well.

## Good to know

- The Drive folder is shared as “anyone with the link can view” so the site can show
  thumbnails and downloads. Guests cannot delete or change anything.
- To remove a photo, delete it from the Drive folder; it disappears from the site.
- Uploads count against your Google Drive storage. Videos are sent in pieces and
  resume after short connection drops; guests should keep the page open until “Done”.
- Preview locally: `python3 -m http.server` in this folder, then open
  <http://localhost:8000>.
