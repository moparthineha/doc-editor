// SQLite schema, seed data and password hashing.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const DEMO_PASSWORD = 'demo1234';
const SEED_USERS = [
  { email: 'alice@demo.com', name: 'Alice' },
  { email: 'bob@demo.com', name: 'Bob' },
  { email: 'carol@demo.com', name: 'Carol' },
];

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  return `${salt}:${crypto.scryptSync(password, salt, 32).toString('hex')}`;
}

function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  const candidate = crypto.scryptSync(password, salt, 32);
  return crypto.timingSafeEqual(candidate, Buffer.from(hash, 'hex'));
}

function openDb(dbPath) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  const cols = db.prepare("SELECT name FROM pragma_table_info('documents')").all().map((c) => c.name);
  if (cols.length && !cols.includes('owner_id')) {
    throw new Error(`${dbPath} uses the old single-user schema. Delete it and restart to recreate it.`);
  }
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      email         TEXT NOT NULL UNIQUE,
      name          TEXT NOT NULL,
      password_hash TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token      TEXT PRIMARY KEY,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS documents (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title        TEXT NOT NULL DEFAULT 'Untitled document',
      content_html TEXT NOT NULL DEFAULT '',
      created_at   TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS document_shares (
      document_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (document_id, user_id)
    );
  `);
  seed(db);
  return db;
}

// Seed demo accounts and one shared doc on first boot, so reviewers can test
// sharing immediately, even on a host whose disk was reset.
function seed(db) {
  if (db.prepare('SELECT COUNT(*) AS n FROM users').get().n > 0) return;
  const insertUser = db.prepare('INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?)');
  for (const u of SEED_USERS) insertUser.run(u.email, u.name, hashPassword(DEMO_PASSWORD));

  const alice = db.prepare('SELECT id FROM users WHERE email = ?').get('alice@demo.com').id;
  const bob = db.prepare('SELECT id FROM users WHERE email = ?').get('bob@demo.com').id;
  const { lastInsertRowid: docId } = db
    .prepare('INSERT INTO documents (owner_id, title, content_html) VALUES (?, ?, ?)')
    .run(alice, 'Welcome (shared with Bob)',
      '<h1>Welcome</h1><p>This document is owned by <b>Alice</b> and shared with <i>Bob</i>.</p>' +
      '<ul><li>Log in as Bob to see it under <u>Shared with me</u>.</li><li>Carol has no access.</li></ul>');
  db.prepare('INSERT INTO document_shares (document_id, user_id) VALUES (?, ?)').run(docId, bob);
}

module.exports = { openDb, hashPassword, verifyPassword, DEMO_PASSWORD, SEED_USERS };
