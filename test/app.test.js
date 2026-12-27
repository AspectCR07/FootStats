import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { openDb } from '../src/db.js';

const db = openDb(':memory:');
let server, base;
before(async () => {
  server = createApp({ db }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${server.address().port}`;
});
after(() => { server.close(); server.closeAllConnections(); });

const call = (method, path, body, cookie = '') => fetch(base + path, {
  method, redirect: 'manual', headers: { 'content-type': 'application/json', cookie }, body: body && JSON.stringify(body) });
const user = { name: 'Asha', email: 'asha@example.com', password: 'correct horse' };

test('sign up, stay signed in, sign out', async () => {
  const res = await call('POST', '/api/signup', user);
  assert.equal(res.status, 201);
  assert.deepEqual((await res.json()).user, { name: 'Asha', email: 'asha@example.com', teams: [] });
  const set = res.headers.get('set-cookie');
  assert.match(set, /HttpOnly/);
  assert.match(set, /SameSite=Lax/);
  const cookie = set.split(';')[0];
  assert.equal((await (await call('GET', '/api/me', null, cookie)).json()).user.name, 'Asha');
  assert.equal((await call('POST', '/api/signout', {}, cookie)).status, 204);
  assert.equal((await (await call('GET', '/api/me', null, cookie)).json()).user, null);
});

test('passwords are hashed and wrong details are refused the same way', async () => {
  assert.doesNotMatch(db.prepare('SELECT password FROM users').get().password, /correct/);
  assert.equal((await call('POST', '/api/signin', user)).status, 200);
  const wrong = await call('POST', '/api/signin', { ...user, password: 'nope nope' });
  const unknown = await call('POST', '/api/signin', { ...user, email: 'x@example.com' });
  assert.deepEqual([wrong.status, unknown.status], [401, 401]);
  assert.deepEqual(await wrong.json(), await unknown.json());
});

test('bad sign ups are explained', async () => {
  assert.equal((await call('POST', '/api/signup', { ...user, email: 'ASHA@example.com' })).status, 409);
  assert.equal((await call('POST', '/api/signup', { ...user, email: 'b@example.com', password: 'short' })).status, 400);
  assert.equal((await call('POST', '/api/signup', { email: { a: 1 } })).status, 400);
});

test('following needs an account', async () => {
  assert.equal((await call('PUT', '/api/me/teams/359')).status, 401);
});

test('bad input never reaches the data provider', async () => {
  for (const p of ['/api/competitions/nope/table', '/api/matches/abc', '/api/unknown']) assert.equal((await call('GET', p)).status, 404);
  assert.equal((await call('GET', '/api/matches?from=2026-01-01&to=2026-03-01')).status, 400);
  assert.equal((await call('GET', '/api/competitions/eng.1/matches?month=202613')).status, 400);
});

test('server files are private, old links move, and pages load the app', async () => {
  for (const p of ['/server.js', '/package.json', '/src/db.js', '/data/footstats.db']) {
    assert.doesNotMatch(await (await call('GET', p)).text(), /express|SQLite|sqlite/, p);
  }
  const old = await call('GET', '/players.html');
  assert.deepEqual([old.status, old.headers.get('location')], [301, '/players']);
  const page = await call('GET', '/match/123');
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-security-policy'), /default-src 'self'/);
});
