const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startApp, client } = require('./helpers');

let app, alice, bob, carol;
before(async () => {
  app = await startApp();
  alice = client(app.base); bob = client(app.base); carol = client(app.base);
  await alice.login('alice@demo.com'); await bob.login('bob@demo.com'); await carol.login('carol@demo.com');
});
after(() => app.close());

test('requests without a session are rejected', async () => {
  const anon = client(app.base);
  assert.equal((await anon('GET', '/api/documents')).status, 401);
  assert.equal((await anon('POST', '/api/login', { email: 'alice@demo.com', password: 'wrong' })).status, 401);
});

test('owner shares a document; the recipient can edit; others cannot see it', async () => {
  const { body: doc } = await alice('POST', '/api/documents', { title: 'Roadmap' });

  // Before sharing, Bob has no access.
  assert.equal((await bob('GET', `/api/documents/${doc.id}`)).status, 403);

  const shared = await alice('POST', `/api/documents/${doc.id}/shares`, { email: 'bob@demo.com' });
  assert.equal(shared.status, 200);
  assert.deepEqual(shared.body.shares.map((u) => u.email), ['bob@demo.com']);

  // Bob sees it under "shared", not "owned", and can edit content.
  const bobList = (await bob('GET', '/api/documents')).body;
  assert.ok(bobList.shared.some((d) => d.id === doc.id && d.owner_name === 'Alice'));
  assert.ok(!bobList.owned.some((d) => d.id === doc.id));
  const edit = await bob('PUT', `/api/documents/${doc.id}`, { content_html: '<p>Bob was here</p>' });
  assert.equal(edit.status, 200);
  assert.equal(edit.body.role, 'editor');
  assert.equal((await alice('GET', `/api/documents/${doc.id}`)).body.content_html, '<p>Bob was here</p>');

  // Bob can't rename or reshare; Carol can't read or write.
  assert.equal((await bob('PUT', `/api/documents/${doc.id}`, { title: 'Mine now' })).status, 403);
  assert.equal((await bob('POST', `/api/documents/${doc.id}/shares`, { email: 'carol@demo.com' })).status, 403);
  assert.equal((await carol('GET', `/api/documents/${doc.id}`)).status, 403);
  assert.equal((await carol('PUT', `/api/documents/${doc.id}`, { content_html: 'x' })).status, 403);

  // Revoking removes Bob's access.
  const bobId = shared.body.shares[0].id;
  assert.equal((await alice('DELETE', `/api/documents/${doc.id}/shares/${bobId}`)).status, 200);
  assert.equal((await bob('GET', `/api/documents/${doc.id}`)).status, 403);
});

test('sharing and saving validate input', async () => {
  const { body: doc } = await alice('POST', '/api/documents', { title: 'Validation' });
  assert.equal((await alice('POST', `/api/documents/${doc.id}/shares`, { email: 'nobody@demo.com' })).status, 404);
  assert.equal((await alice('POST', `/api/documents/${doc.id}/shares`, { email: 'alice@demo.com' })).status, 400);
  assert.equal((await alice('PUT', `/api/documents/${doc.id}`, { title: '   ' })).status, 400);
  assert.equal((await alice('PUT', `/api/documents/${doc.id}`, { title: 'x'.repeat(201) })).status, 400);
  assert.equal((await alice('GET', '/api/documents/999999')).status, 404);
});

test('the seeded welcome doc demonstrates sharing out of the box', async () => {
  const bobShared = (await bob('GET', '/api/documents')).body.shared;
  assert.ok(bobShared.some((d) => d.title.startsWith('Welcome')));
  assert.equal((await carol('GET', '/api/documents')).body.shared.length, 0);
});
