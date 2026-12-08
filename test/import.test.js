const { test } = require('node:test');
const assert = require('node:assert/strict');
const { importFile, markdownToHtml } = require('../importer');
const { startApp, client } = require('./helpers');

test('markdown converts headings, emphasis and lists', () => {
  const md = '# Title\n\nSome **bold** and *italic* text.\n\n- one\n- two\n\n1. first\n2. second\n\n## Sub';
  assert.equal(
    markdownToHtml(md),
    '<h1>Title</h1><p>Some <b>bold</b> and <i>italic</i> text.</p>' +
      '<ul><li>one</li><li>two</li></ul><ol><li>first</li><li>second</li></ol><h2>Sub</h2>',
  );
});

test('imported text is escaped, so files cannot inject HTML', () => {
  const { html } = importFile('evil.md', '<script>alert(1)</script> **hi**');
  assert.equal(html, '<p>&lt;script&gt;alert(1)&lt;/script&gt; <b>hi</b></p>');
  assert.equal(importFile('notes.txt', 'a <b>\nline two\n\npara 2').html, '<p>a &lt;b&gt;<br>line two</p><p>para 2</p>');
});

test('unsupported, empty and oversized files are rejected', () => {
  assert.throws(() => importFile('report.docx', 'x'), /Unsupported file type/);
  assert.throws(() => importFile('empty.txt', '   '), /empty/);
  assert.throws(() => importFile('big.txt', 'a'.repeat(1024 * 1024 + 1)), /larger than 1 MB/);
});

test('POST /api/documents/import creates an owned document titled after the file', async () => {
  const app = await startApp();
  try {
    const alice = client(app.base);
    await alice.login('alice@demo.com');
    const res = await alice('POST', '/api/documents/import', { filename: 'Meeting notes.md', text: '# Agenda\n- item' });
    assert.equal(res.status, 201);
    assert.equal(res.body.title, 'Meeting notes');
    assert.equal(res.body.content_html, '<h1>Agenda</h1><ul><li>item</li></ul>');
    assert.equal((await alice('POST', '/api/documents/import', { filename: 'x.pdf', text: 'x' })).status, 400);
  } finally {
    await app.close();
  }
});
