import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';

const seen = [];
const mock = http.createServer((req, res) => { let b = ''; req.on('data', c => b += c); req.on('end', () => { seen.push({ url: req.url, auth: req.headers.authorization, body: JSON.parse(b || '{}') }); res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ status: 'success', call_id: 'c1' })) }) });
await new Promise(r => mock.listen(0, r));
Object.assign(process.env, { BLAND_API_URL: `http://localhost:${mock.address().port}/v1`, BLAND_API_KEY: 'bk', MY_PHONE_NUMBER: '+447700900123', PUBLIC_URL: 'https://jarvis.example', JARVIS_TOKEN: 'tok', JARVIS_PHONE_PIN: '4321' });
const { callMe, canCallMe } = await import('../phone.js');
const { default: app } = await import('../index.js');
const k = crypto.createHash('sha256').update('bland:tok').digest('hex').slice(0, 32);

test('callMe goes through Bland with the brain tool', async () => {
  assert.equal(canCallMe(), true);
  assert.equal(await callMe('Your 7:00 alarm. Time to get up.'), 'c1');
  const c = seen.at(-1);
  assert.equal(c.url, '/v1/calls'); assert.equal(c.auth, 'bk');
  assert.equal(c.body.phone_number, '+447700900123');
  assert.match(c.body.first_sentence, /alarm/);
  assert.equal(c.body.tools[0].name, 'ask_jarvis');
  assert.ok(c.body.tools[0].url.startsWith('https://jarvis.example/bland/ask?k=' + k));
  assert.equal(c.body.webhook, 'https://jarvis.example/bland/done?k=' + k);
});

test('bland endpoints check the secret and the inbound passcode', async () => {
  const srv = app.listen(0); const u = `http://localhost:${srv.address().port}`;
  const post = (p, b) => fetch(u + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
  assert.equal((await post('/bland/ask?k=wrong&c=x', { request: 'hi' })).status, 403);
  assert.match((await (await post(`/bland/ask?k=${k}&c=in`, { request: 'read my email', pin: '1111' })).json()).answer, /passcode/);
  const ok = await (await post(`/bland/ask?k=${k}&c=in`, { request: 'hello', pin: '4321' })).json();
  assert.equal(typeof ok.answer, 'string'); assert.doesNotMatch(ok.answer, /passcode/);
  assert.equal((await post('/bland/done?k=nope', {})).status, 403);
  assert.equal((await post(`/bland/done?k=${k}`, { summary: 'Talked about the gym', call_length: 1.5 })).status, 200);
  srv.close(); mock.close();
});
