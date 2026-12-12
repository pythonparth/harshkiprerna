# Prerna & Harsh — Wedding Album

A wedding website where guests can:

- **Find the photos they are in.** Faces are grouped like Google Photos: tap your face to see every
  photo you're in, or take a selfie and the site finds you. The selfie is matched on the guest's own
  phone and never uploaded.
- **Browse by event.** Each folder in the photographer's Drive folder becomes an event album
  (Ring ceremony, Haldi, Sangeet…), plus an album of the photos guests uploaded.
- **Save any photo** at full quality, or download a whole event from Google Drive.
- **Add their own photos and videos** straight into your Drive. No sign-in, no app.

Big buttons, plain words and a "Bigger text" switch make it easy for older guests.
The phone's Back button closes a photo and returns to the album.

## How it fits together

| Part | What it does |
| --- | --- |
| `index.html`, `styles.css`, `app.js` | The website (hosted free on GitHub Pages) |
| `config.js` | Names, date, and the Apps Script link — **the only file you edit** |
| `apps-script/Code.gs` | Runs in your Google account: lists the photos, saves guest uploads |
| `tools/indexer/` + `.github/workflows/sort-photos.yml` | Every 3 hours, GitHub finds and groups the faces and saves the result in `data/` |
| `data/names.json` | Optional: give people names, or hide someone (see below) |

## Setup

### 1. Google Apps Script (about 5 minutes)

1. Open <https://script.google.com> signed in as the owner of the Drive folders → **New project**.
2. Select everything in the editor and delete it. Open `apps-script/Code.gs` on GitHub, press
   **Copy raw file**, paste once, and save. The last line must be the `}` that closes `status_`.
3. Check the two folder IDs near the top:
   - `FOLDER_ID` — where guest uploads go (`Wedding_pics`)
   - `GALLERY_FOLDER_ID` — the photographer's folder (`Harsh&prerna wedding pics`)
4. Sidebar: **Services ＋ → Drive API → Add**.
5. Pick **`setup`** in the toolbar and press **Run**. Approve access
   ("Advanced → Go to project" if Google warns — it's your own script).
   This also shares both folders as *anyone with the link can view*, which the website needs.
6. **Deploy → New deployment → Web app**, Execute as **Me**, Who has access **Anyone** → **Deploy**.
7. Copy the **Web app URL** (ends in `/exec`) into `scriptUrl` in `config.js`.

After changing `Code.gs` later, use **Deploy → Manage deployments → ✏️ Edit → Version: New version**
so the URL stays the same.

### 2. Face sorting

Nothing to set up: once `scriptUrl` is filled in, the **Sort wedding photos by face** job on the
repository's **Actions** tab runs every 3 hours. To run it right away: Actions → Sort wedding photos
by face → **Run workflow**. The first run over a full wedding can take an hour or two; it saves its
progress and only looks at new photos after that.

Until the first run finishes, the site already shows all events and photos — just without faces.

### 3. Naming people (optional)

Each person has an ID like `p3f9a1c2e` (shown in the address bar after tapping their face, e.g.
`#person/p3f9a1c2e`). Put names in `data/names.json`:

```json
{ "p3f9a1c2e": "Dr. Prerna", "p7b2d4e10": "Dr. Harsh", "p0c1d2e3f": "hide" }
```

`"hide"` removes that person from the faces row. If one person was split into two groups,
give both IDs the same name and they are joined into one. Names appear after the next sorting run.

## Good to know

- Photos are shown from Google Drive, so the folders must stay shared as "anyone with the link can view".
  Guests can't change or delete anything.
- `data/faces.json` holds face "fingerprints" (lists of numbers, not pictures) so selfie search works
  without a server. It is public along with the rest of this repository.
- To remove a photo, delete it from Drive; it disappears from the site after the next sorting run.
- If two people get merged or one person is split in two, the grouping strictness can be tuned with
  `CLUSTER_DIST` in the workflow (default 0.5; lower is stricter).
- Preview locally: `python3 -m http.server` in this folder, then open <http://localhost:8000>.
