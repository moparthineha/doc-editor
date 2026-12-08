# Submission

## Links

- **Live app:** `<LIVE_URL>`
- **Walkthrough video:** `<VIDEO_URL>` (also in `VIDEO_URL.txt`)
- **Test accounts:** `alice@demo.com`, `bob@demo.com`, `carol@demo.com`, all with password `demo1234`. The sign-in page has one-click buttons.

## What's included

| Path | Contents |
|---|---|
| `server.js`, `db.js`, `importer.js` | Backend: API, auth, sharing, SQLite, file import |
| `public/index.html` | Frontend: sign-in, sidebar, rich-text editor, sharing, import |
| `test/` | 9 automated tests (persistence, sharing and access, import) |
| `Dockerfile`, `railway.json` | Deployment config |
| `README.md` | Setup, run, test and deploy instructions; demo accounts; supported file types |
| `ARCHITECTURE.md` | Architecture note: priorities, data model, access control, cuts, next steps |
| `AI_WORKFLOW.md` | AI workflow note |
| `SUBMISSION.md` | This file |
| `VIDEO_URL.txt` | Walkthrough video link |
| `docs/screenshots/` | Owner view and shared-user view |

## Quick review path (about 3 minutes)

1. Open the live app and click **Alice**. Open "Welcome (shared with Bob)" and create a new doc. Use H1, bold and a list, wait for "Saved", then refresh.
2. Click **Share**, add `bob@demo.com`, then **Import file…** with any `.md` or `.txt` file.
3. Log out and click **Bob**. The doc is under **Shared with me**. Edit it; the title is read-only.
4. Log out and click **Carol**, then paste the doc's URL: "You don't have access".

## Status

**Working end to end**
- Create, rename, edit and autosave; reopen after refresh (doc id in the URL)
- Bold, italic, underline, H1/H2, bulleted and numbered lists, persisted as HTML in SQLite
- `.txt` / `.md` import as a new document (max 1 MB; other types rejected with a message)
- Owner, share by email, remove access, separate "My documents" and "Shared with me" sections, server-enforced access rules
- Sessions with hashed passwords; validation and errors shown in the UI
- 9 automated tests

**Incomplete or intentionally cut**
- No real-time co-editing; concurrent edits are last save wins
- No `.docx` import, no sign-up, no view-only share role
- Formatting uses the browser's built-in editing commands, not an editor library

**Next 2–4 hours**
1. Replace the toolbar with Tiptap (more reliable formatting, paste and undo)
2. A view-only or edit role per share
3. Save-conflict detection using `updated_at`
4. Version history and Markdown/PDF export
