import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { mountPair, spoken } from '../pair.js';

const TOKEN = 'secret-token-123';
const app = express(); app.use(express.json());
const auth = (req, res, next) => req.get('authorization') === 'Bearer ' + TOKEN ? next() : res.status(401).end();
const told = [];
mountPair(app, auth, { token: () => TOKEN, announce: c => told.push(c) });
const srv = app.listen(0); const base = `http://127.0.0.1:${srv.address().port}`;
const post = (p, body, tok) => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(body || {}) });
test.after(() => srv.close());

test('a linked device makes a code that a new device swaps for the token, once', async () => {
  assert.equal((await post('/api/pair/start', {})).status, 401);
  const { code, say } = await (await post('/api/pair/start', {}, TOKEN)).json();
  assert.match(code, /^\d{8}$/);
  assert.ok(say.includes(spoken(code)));
  const r = await post('/api/pair/claim', { code: spoken(code) }); // spoken with spaces still works
  assert.deepEqual(await r.json(), { token: TOKEN });
  assert.equal((await post('/api/pair/claim', { code })).status, 400); // used up
});

test('a new device can ask; the code goes to linked screens, and wrong guesses burn it', async () => {
  assert.deepEqual(await (await post('/api/pair/request')).json(), { ok: true });
  const code = told.at(-1);
  const wrong = code === '00000000' ? '11111111' : '00000000';
  for (let i = 0; i < 3; i++) assert.equal((await post('/api/pair/claim', { code: wrong })).status, 400);
  assert.equal((await post('/api/pair/claim', { code })).status, 400); // expired after 3 wrong tries
});
