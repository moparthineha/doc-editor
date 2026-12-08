# Docs: a lightweight collaborative document editor

A small full-stack document editor inspired by Google Docs. Users sign in, create and format documents, import `.txt`/`.md` files, and share documents with other users.

**Live app:** `<LIVE_URL>`  ·  **Walkthrough video:** see `VIDEO_URL.txt`

## Demo accounts

All three use the password **`demo1234`**. The sign-in page also has one-click buttons for each.

| Account | What it shows |
|---|---|
| `alice@demo.com` | Owns the seeded "Welcome" doc, which is already shared with Bob |
| `bob@demo.com` | Sees Alice's doc under **Shared with me** and can edit it |
| `carol@demo.com` | Has no access: opening Alice's doc link shows "You don't have access" |

## Features

- **Documents:** create, rename (owner only), edit, autosave about 1 s after typing stops (Ctrl/Cmd+S saves immediately), and reopen after refresh. The open doc's id is in the URL (`?doc=12`).
- **Rich text:** bold, italic, underline, Heading 1, Heading 2, normal text, bulleted and numbered lists.
- **File import:** **`.txt` and `.md` only, max 1 MB.** Each file becomes a new document titled after the file. Markdown headings (`#`, `##`, `###`), `**bold**`, `*italic*` and `-`/`1.` lists are converted to formatting. Other file types are rejected with a message.
- **Sharing:** every document has an owner. The owner shares by email and can remove access. People it's shared with can view and edit content, but can't rename it or change sharing. The sidebar separates **My documents** from **Shared with me**.
- **Validation and errors:** empty or long titles, unknown share emails, wrong file types, oversized files and requests, missing documents (404), no access (403), and an expired session (back to sign-in). Errors are shown in the UI next to the action that failed.

## Run locally

Requires **Node.js 22.13 or newer** (`node -v`). There are no npm dependencies, so there's nothing to install.

```bash
npm start      # http://localhost:3000
npm test       # 9 automated tests
```

The database is created at `data/docs.db` on first start and seeded with the demo accounts. To start fresh, stop the server and delete `data/`.

| Env var | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | HTTP port |
| `DB_PATH` | `./data/docs.db` | SQLite file location; point it at a persistent volume in production |

## Tests

`npm test` runs Node's built-in test runner:

- **persistence.test.js:** creates, renames and saves formatted HTML, then restarts the server as a new process and checks everything comes back unchanged.
- **sharing.test.js:** owner/editor/no-access rules, revoking access, sign-in required, input validation, and the seeded demo data.
- **import.test.js:** Markdown and text conversion, HTML escaping (an uploaded file can't inject markup), rejecting bad types and sizes, and the import endpoint.

## Deploy (Railway)

1. Push this folder to a GitHub repo.
2. In Railway: **New Project → Deploy from GitHub repo**, then pick the repo. Railway builds the `Dockerfile` (see `railway.json`).
3. Add a **Volume** to the service with mount path **`/data`**. The image already sets `DB_PATH=/data/docs.db`. Without a volume, the database resets on every restart.
4. In service **Settings → Networking**, click **Generate Domain** to get the public URL.

Health check: `GET /healthz`.

## Project structure

```
server.js        HTTP server, JSON API, sessions, access checks
db.js            SQLite schema, seed data, password hashing
importer.js      .txt / .md → HTML (escaped)
public/index.html  Single-page UI: sign-in, sidebar, editor, sharing, import
test/            Automated tests
docs/screenshots Owner and shared-user views
```

## Known limitations

- No live co-editing: if two people edit the same doc at once, the last save wins.
- No sign-up page; accounts are seeded.
- `.docx` import isn't supported.
- See `ARCHITECTURE.md` for the reasoning and what's next.
