# Architecture note

## What I prioritized

The brief rewards depth in a few areas over shallow coverage. I put most of the time into the four things a reviewer will actually try:

1. **A formatted document that reliably survives a refresh,** covered by a test that restarts the server process.
2. **Sharing with real server-side enforcement,** not just hidden buttons, covered by tests for each role.
3. **An import path that's safe:** uploaded text is escaped, so a file can't inject markup.
4. **A deploy setup that keeps data:** a persistent volume and seeded demo data.

## Stack

| Layer | Choice | Why |
|---|---|---|
| Server | Node.js `http`, no framework | Six endpoints don't need Express. Zero dependencies means nothing to install or break for reviewers. |
| Database | SQLite via Node's built-in `node:sqlite` | Real SQL with foreign keys in a single file, no extra service to host. |
| Frontend | One HTML page, plain JS, `contenteditable` | No build step. The UI is small enough that a framework would add more code than it saves. |
| Deploy | Dockerfile on Railway with a volume at `/data` | Render's free tier wipes local files on restart. Railway's free plan includes a small persistent volume and no card is needed. |

## Data model

```
users(id, email, name, password_hash)        -- scrypt + per-user salt
sessions(token, user_id, created_at)         -- random 256-bit token, HttpOnly cookie, 7-day expiry
documents(id, owner_id, title, content_html, created_at, updated_at)
document_shares(document_id, user_id)        -- composite PK, cascades on delete
```

**Formatted content is stored as HTML** in `documents.content_html`. HTML is what the browser editor produces and reads, every editor library can import and export it, and it keeps the structure the brief asks for (headings, lists, emphasis). If the editor is replaced later, the stored data doesn't need to change.

## Access control

All checks are on the server, in one function (`loadDoc` in `server.js`). It returns `owner` or `editor`, or throws 404 (doc doesn't exist) or 403 (no access).

| Action | Owner | Shared user | Anyone else |
|---|---|---|---|
| View or edit content | ✓ | ✓ | 403 |
| Rename | ✓ | 403 | 403 |
| Share or remove access | ✓ | 403 | 403 |

The UI mirrors these rules: a read-only title and no Share button for people it's shared with. That's only for usability; the server enforces them.

## Security decisions

- **Stored HTML is cleaned against an allowlist** (formatting tags only, all attributes removed) every time it's loaded into the editor and before it's saved. Cleaning at load time matters: even if someone stores hostile HTML by calling the API directly, the person opening the doc never renders it. Tested with `<script>`, `onerror` and `onclick` payloads.
- **Imported files are escaped** before Markdown conversion, so the only tags in the output are ones the converter generates.
- **CSRF:** cookies are `SameSite=Lax`, and every write must be `Content-Type: application/json`, which a cross-site HTML form can't send.
- **Limits:** 2 MB request body, 1 MB import, 200-character titles.

## Deliberate cuts

| Cut | Why |
|---|---|
| Real-time co-editing (CRDT/OT, websockets) | The biggest single cost. Last save wins is acceptable for a demo of sharing. |
| `.docx` import | Needs a parsing library and has messy edge cases. `.txt`/`.md` covers the product flow. |
| Sign-up, password reset | Seeded accounts are enough to demonstrate sharing, as the brief allows. |
| Editor library (Tiptap/ProseMirror) | `document.execCommand` is deprecated but works in all major browsers and needs no build step. Because content is stored as HTML, switching later doesn't require a data migration. |
| Viewer-only (read-only) sharing role | One "can edit" role covers the brief. A `role` column on `document_shares` is the natural extension. |

## What I'd build next (2–4 hours)

1. Swap the toolbar to Tiptap for reliable formatting, undo history and paste handling.
2. Add a "can view / can edit" role per share.
3. Detect save conflicts with an `updated_at` check, plus a "someone else edited this" banner.
4. Version history: snapshot `content_html` on each save and allow restoring.
5. Export to Markdown or PDF.
