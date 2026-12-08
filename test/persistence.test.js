// Create → rename → save formatted content → restart server → reopen.
// The restart is a brand-new Node process, so the data must come from the SQLite file.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const { client, tempDbPath } = require('./helpers');

const PORT = 3999;
const BASE = `http://localhost:${PORT}`;

function startProcess(dbPath) {
  const proc = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT: String(PORT), DB_PATH: dbPath },
  });
  return new Promise((resolve, reject) => {
    proc.stdout.on('data', (d) => { if (d.toString().includes('Doc editor on')) resolve(proc); });
    proc.on('exit', (code) => reject(new Error(`server exited early (${code})`)));
  });
}
const stopProcess = (proc) => new Promise((r) => { proc.removeAllListeners('exit'); proc.on('exit', r); proc.kill(); });

test('a renamed, formatted document survives a server restart', async () => {
  const dbPath = tempDbPath();
  const html = '<h1>Plan</h1><p><b>bold</b> <i>italic</i> <u>under</u></p><ul><li>one</li></ul><ol><li>first</li></ol>';

  let proc = await startProcess(dbPath);
  let alice = client(BASE);
  assert.equal((await alice.login('alice@demo.com')).status, 200);
  const created = await alice('POST', '/api/documents', { title: 'Untitled document' });
  assert.equal(created.status, 201);
  const id = created.body.id;
  assert.equal((await alice('PUT', `/api/documents/${id}`, { title: 'Q1 plan', content_html: html })).status, 200);
  await stopProcess(proc);

  proc = await startProcess(dbPath);
  try {
    alice = client(BASE);   // fresh login too: sessions also persist, but don't rely on it
    await alice.login('alice@demo.com');
    const reopened = await alice('GET', `/api/documents/${id}`);
    assert.equal(reopened.status, 200);
    assert.equal(reopened.body.title, 'Q1 plan');
    assert.equal(reopened.body.content_html, html);
    assert.ok((await alice('GET', '/api/documents')).body.owned.some((d) => d.title === 'Q1 plan'));
  } finally {
    await stopProcess(proc);
  }
});
