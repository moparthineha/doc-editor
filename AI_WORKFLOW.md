# AI workflow note

## Tools used

- **Claude (Anthropic), in the Claude app with a cloud workspace.** It wrote code, ran the tests and a headless browser (Playwright), and looked up hosting documentation.
- Everything was run and checked in that workspace. I reviewed the output and made the scope and product decisions.

## Where AI materially sped things up

- **Scaffolding a dependency-free stack:** the server, SQLite schema, session handling and single-page UI came together quickly. Choosing Node's built-ins (`http`, `node:sqlite`) over a framework was a deliberate prompt, to keep setup trivial for reviewers.
- **Writing tests:** the restart-the-server persistence test, the role-by-role sharing tests and the importer tests.
- **Browser checks:** a Playwright script that signs in as Alice, Bob and Carol, formats a doc, waits for autosave, reloads, shares, imports and checks access. It also produced the screenshots in `docs/screenshots/`.
- **Deployment research:** checking which free hosts keep a SQLite file across restarts.

## What I changed or rejected

- **A real formatting bug caught by the browser test.** Clicking "List" inside a paragraph made the editor nest `<ul>` inside `<p>` (invalid HTML). After a reload the browser split it into stray empty paragraphs. The first version stored whatever the editor produced. I added a normalization step to the HTML cleaning so the saved and reloaded documents match.
- **Rejected Render's free tier** after checking its docs: it wipes local files on restart and spin-down, so reviewers' docs would disappear. I switched to Railway with a persistent volume.
- **Rejected storing raw editor HTML without cleaning it.** That's fine for one user, but once sharing exists, one user's saved HTML runs in another user's browser. I added allowlist cleaning on load and save, plus escaping in the importer, and tested both with script and event-handler payloads.
- **Rejected adding Tiptap or React for this timebox.** I kept `contenteditable` with `execCommand` and documented the trade-off. Content is stored as HTML, so the editor can be swapped later without migrating data.
- **Fixed a broken test command:** the first `npm test` script pointed the runner at a folder and failed, and I corrected it.
- **Cut scope** that would have been easy to generate but expensive to make correct: real-time co-editing, `.docx` import, sign-up.

## How I verified correctness, UX quality and reliability

1. **Automated tests (`npm test`, 9 tests):** persistence across a real process restart, every sharing rule (owner, editor, no access, revoke), validation errors, and import safety.
2. **Checking that the tests can fail:** I temporarily removed the server's access check and confirmed the sharing test failed, then restored it.
3. **End-to-end browser run with three users:** a wrong password shows an error; formatting survives a reload; autosave works without pressing save; sharing with an unknown email shows an error; Bob sees the doc under "Shared with me", has a read-only title and can edit; Alice sees Bob's edit; Carol gets "You don't have access" from a direct link; a `.pdf` import is rejected and a `.md` import converts correctly. No browser console errors.
4. **Visual check** of the owner and shared-user screenshots for layout and clarity.
5. **Manual testing** of the deployed app with all three demo accounts. *(Add anything you found here.)*
