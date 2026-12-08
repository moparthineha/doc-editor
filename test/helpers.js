// Starts the app on a random port with a fresh temp DB and gives a tiny cookie-aware client.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../server');

const tempDbPath = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'docs-')), 'test.db');

async function startApp(dbPath = tempDbPath()) {
  const server = createApp(dbPath);
  await new Promise((r) => server.listen(0, r));
  const base = `http://localhost:${server.address().port}`;
  return { server, base, dbPath, close: () => new Promise((r) => server.close(r)) };
}

// One client per user; keeps the session cookie between calls.
function client(base) {
  let cookie = '';
  const call = async (method, url, body) => {
    const res = await fetch(base + url, {
      method,
      headers: { 'Content-Type': 'application/json', cookie },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, body: await res.json() };
  };
  call.login = (email) => call('POST', '/api/login', { email, password: 'demo1234' });
  return call;
}

module.exports = { startApp, client, tempDbPath };
