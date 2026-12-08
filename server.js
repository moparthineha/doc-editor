// HTTP server and JSON API. Node built-ins only (http + node:sqlite).
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { openDb, verifyPassword } = require('./db');
const { importFile } = require('./importer');

const MAX_BODY_BYTES = 2 * 1024 * 1024;
const MAX_TITLE = 200;
const MAX_CONTENT = 1_000_000;
const SESSION_DAYS = 7;

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function createApp(dbPath) {
  const db = openDb(dbPath);
  const q = {
    userByEmail: db.prepare('SELECT * FROM users WHERE email = ?'),
    userBySession: db.prepare(`
      SELECT u.id, u.email, u.name FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token = ? AND s.created_at > datetime('now', '-${SESSION_DAYS} days')`),
    createSession: db.prepare('INSERT INTO sessions (token, user_id) VALUES (?, ?)'),
    deleteSession: db.prepare('DELETE FROM sessions WHERE token = ?'),
    users: db.prepare('SELECT id, email, name FROM users ORDER BY name'),

    owned: db.prepare(`
      SELECT d.id, d.title, d.updated_at,
             (SELECT COUNT(*) FROM document_shares s WHERE s.document_id = d.id) AS share_count
      FROM documents d WHERE d.owner_id = ? ORDER BY d.updated_at DESC, d.id DESC`),
    sharedWithMe: db.prepare(`
      SELECT d.id, d.title, d.updated_at, u.name AS owner_name
      FROM document_shares s JOIN documents d ON d.id = s.document_id JOIN users u ON u.id = d.owner_id
      WHERE s.user_id = ? ORDER BY d.updated_at DESC, d.id DESC`),
    doc: db.prepare(`
      SELECT d.*, u.name AS owner_name, u.email AS owner_email
      FROM documents d JOIN users u ON u.id = d.owner_id WHERE d.id = ?`),
    isSharedWith: db.prepare('SELECT 1 FROM document_shares WHERE document_id = ? AND user_id = ?'),
    shares: db.prepare(`
      SELECT u.id, u.email, u.name FROM document_shares s JOIN users u ON u.id = s.user_id
      WHERE s.document_id = ? ORDER BY u.name`),
    createDoc: db.prepare('INSERT INTO documents (owner_id, title, content_html) VALUES (?, ?, ?)'),
    updateDoc: db.prepare(
      "UPDATE documents SET title = ?, content_html = ?, updated_at = datetime('now') WHERE id = ?"),
    addShare: db.prepare('INSERT OR IGNORE INTO document_shares (document_id, user_id) VALUES (?, ?)'),
    removeShare: db.prepare('DELETE FROM document_shares WHERE document_id = ? AND user_id = ?'),
  };

  // --- helpers ---
  const send = (res, status, body, headers = {}) => {
    res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
    res.end(JSON.stringify(body));
  };

  const readJson = (req) => new Promise((resolve, reject) => {
    // Requiring JSON also blocks cross-site form posts (they can't send this content type).
    if (!(req.headers['content-type'] || '').includes('application/json')) {
      return reject(new HttpError(415, 'Content-Type must be application/json'));
    }
    let size = 0; const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY_BYTES) { reject(new HttpError(413, 'Request body too large')); req.destroy(); }
      else chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); }
      catch { reject(new HttpError(400, 'Invalid JSON')); }
    });
  });

  const cookie = (req, name) =>
    (req.headers.cookie || '').split(';').map((c) => c.trim().split('='))
      .find(([k]) => k === name)?.[1];

  const currentUser = (req) => {
    const token = cookie(req, 'sid');
    return token ? q.userBySession.get(token) : undefined;
  };

  const cleanTitle = (title) => {
    if (typeof title !== 'string' || !title.trim()) throw new HttpError(400, 'Title cannot be empty');
    if (title.trim().length > MAX_TITLE) throw new HttpError(400, `Title must be ${MAX_TITLE} characters or fewer`);
    return title.trim();
  };

  // Loads a doc and the caller's role on it; 404 if missing, 403 if no access.
  const loadDoc = (id, user) => {
    const doc = q.doc.get(id);
    if (!doc) throw new HttpError(404, 'Document not found');
    if (doc.owner_id === user.id) return { doc, role: 'owner' };
    if (q.isSharedWith.get(id, user.id)) return { doc, role: 'editor' };
    throw new HttpError(403, "You don't have access to this document");
  };

  const docResponse = (doc, role) => ({
    id: doc.id, title: doc.title, content_html: doc.content_html,
    created_at: doc.created_at, updated_at: doc.updated_at,
    owner: { name: doc.owner_name, email: doc.owner_email },
    role,
    shares: role === 'owner' ? q.shares.all(doc.id) : undefined,
  });

  // --- routes ---
  async function handleApi(req, res, pathname) {
    if (pathname === '/api/login' && req.method === 'POST') {
      const { email, password } = await readJson(req);
      const user = typeof email === 'string' && q.userByEmail.get(email.trim().toLowerCase());
      if (!user || typeof password !== 'string' || !verifyPassword(password, user.password_hash)) {
        throw new HttpError(401, 'Wrong email or password');
      }
      const token = crypto.randomBytes(32).toString('hex');
      q.createSession.run(token, user.id);
      const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
      return send(res, 200, { id: user.id, email: user.email, name: user.name }, {
        'Set-Cookie': `sid=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}${secure}`,
      });
    }

    const user = currentUser(req);
    if (!user) throw new HttpError(401, 'Please log in');

    if (pathname === '/api/logout' && req.method === 'POST') {
      q.deleteSession.run(cookie(req, 'sid'));
      return send(res, 200, { ok: true }, { 'Set-Cookie': 'sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0' });
    }
    if (pathname === '/api/me' && req.method === 'GET') return send(res, 200, user);
    if (pathname === '/api/users' && req.method === 'GET') return send(res, 200, q.users.all());

    if (pathname === '/api/documents') {
      if (req.method === 'GET') return send(res, 200, { owned: q.owned.all(user.id), shared: q.sharedWithMe.all(user.id) });
      if (req.method === 'POST') {
        const body = await readJson(req);
        const title = body.title === undefined ? 'Untitled document' : cleanTitle(body.title);
        const { lastInsertRowid } = q.createDoc.run(user.id, title, '');
        return send(res, 201, docResponse(q.doc.get(lastInsertRowid), 'owner'));
      }
    }

    if (pathname === '/api/documents/import' && req.method === 'POST') {
      const { filename, text } = await readJson(req);
      let imported;
      try { imported = importFile(filename, text); } catch (err) { throw new HttpError(400, err.message); }
      const { lastInsertRowid } = q.createDoc.run(user.id, imported.title, imported.html);
      return send(res, 201, docResponse(q.doc.get(lastInsertRowid), 'owner'));
    }

    let m;
    if ((m = pathname.match(/^\/api\/documents\/(\d+)$/))) {
      const { doc, role } = loadDoc(Number(m[1]), user);
      if (req.method === 'GET') return send(res, 200, docResponse(doc, role));
      if (req.method === 'PUT') {
        const body = await readJson(req);
        let title = doc.title;
        if (body.title !== undefined && body.title !== doc.title) {
          if (role !== 'owner') throw new HttpError(403, 'Only the owner can rename this document');
          title = cleanTitle(body.title);
        }
        let html = doc.content_html;
        if (body.content_html !== undefined) {
          if (typeof body.content_html !== 'string') throw new HttpError(400, 'content_html must be a string');
          if (body.content_html.length > MAX_CONTENT) throw new HttpError(413, 'Document is too large');
          html = body.content_html;
        }
        q.updateDoc.run(title, html, doc.id);
        return send(res, 200, docResponse(q.doc.get(doc.id), role));
      }
    }

    if ((m = pathname.match(/^\/api\/documents\/(\d+)\/shares(?:\/(\d+))?$/))) {
      const { doc, role } = loadDoc(Number(m[1]), user);
      if (role !== 'owner') throw new HttpError(403, 'Only the owner can manage sharing');
      if (req.method === 'POST' && !m[2]) {
        const { email } = await readJson(req);
        const target = typeof email === 'string' && q.userByEmail.get(email.trim().toLowerCase());
        if (!target) throw new HttpError(404, `No user with email "${email}"`);
        if (target.id === user.id) throw new HttpError(400, 'You already own this document');
        q.addShare.run(doc.id, target.id);
        return send(res, 200, { shares: q.shares.all(doc.id) });
      }
      if (req.method === 'DELETE' && m[2]) {
        q.removeShare.run(doc.id, Number(m[2]));
        return send(res, 200, { shares: q.shares.all(doc.id) });
      }
    }

    throw new HttpError(404, 'Not found');
  }

  const indexHtml = path.join(__dirname, 'public', 'index.html');
  return http.createServer(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    try {
      if (pathname.startsWith('/api/')) return await handleApi(req, res, pathname);
      if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(fs.readFileSync(indexHtml));
      }
      if (pathname === '/healthz') return send(res, 200, { ok: true });
      send(res, 404, { error: 'Not found' });
    } catch (err) {
      if (!(err instanceof HttpError)) console.error(err);
      send(res, err.status || 500, { error: err instanceof HttpError ? err.message : 'Internal server error' });
    }
  });
}

if (require.main === module) {
  const PORT = Number(process.env.PORT) || 3000;
  const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'data', 'docs.db');
  createApp(DB_PATH).listen(PORT, () => console.log(`Doc editor on http://localhost:${PORT}  (db: ${DB_PATH})`));
}

module.exports = { createApp };
