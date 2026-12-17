import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { mountVoice, liveProvider, openaiSession, saveTurns, liveInstructions, ASK_JARVIS } from '../voice.js';
import { headsUp } from '../initiative.js';
import { kv } from '../memory.js';

const TOKEN = 'voice-token';
const app = express(); app.use(express.json());
const auth = (req, res, next) => req.get('authorization') === 'Bearer ' + TOKEN ? next() : res.status(401).end();
mountVoice(app, auth);
const srv = app.listen(0); const base = `http://127.0.0.1:${srv.address().port}`;
const post = (p, body) => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + TOKEN }, body: JSON.stringify(body || {}) });
test.after(() => srv.close());

// Fake the providers: record what Jarvis sends them.
const realFetch = globalThis.fetch, sent = [];
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.startsWith('https://api.openai.com/v1/live/sessions')) { sent.push({ u, body: JSON.parse(opts.body), auth: opts.headers.authorization }); return new Response(JSON.stringify({ session: { id: 'live_1' }, transport: { type: 'webrtc', sdp: 'v=0 answer' } }), { status: 201 }) }
  if (u.startsWith('https://generativelanguage.googleapis.com/v1beta/interactions')) {
    sent.push({ u, body: JSON.parse(opts.body), key: opts.headers['x-goog-api-key'] });
    return new Response(JSON.stringify(u.endsWith(':webrtc') ? { answer_sdp: 'v=0 g-answer' } : { id: 'int_1' }), { status: 200 });
  }
  if (/open-meteo|nominatim/.test(u)) return new Response('{}', { status: 500 });
  return realFetch(url, opts);
};

test('provider follows the keys, OpenAI first, LIVE_PROVIDER wins', () => {
  delete process.env.OPENAI_API_KEY; delete process.env.GEMINI_API_KEY; delete process.env.LIVE_PROVIDER;
  assert.equal(liveProvider(), null);
  process.env.GEMINI_API_KEY = 'g'; assert.equal(liveProvider(), 'gemini');
  process.env.OPENAI_API_KEY = 'o'; assert.equal(liveProvider(), 'openai');
  process.env.LIVE_PROVIDER = 'gemini'; assert.equal(liveProvider(), 'gemini');
  process.env.LIVE_PROVIDER = 'off'; assert.equal(liveProvider(), null);
  delete process.env.LIVE_PROVIDER;
});

test('GPT-Live session: client delegation, British voice, delegation policy, opener last', () => {
  kv.set('voiceTurns', []);
  saveTurns([{ role: 'user', text: 'find me sushi' }, { role: 'assistant', text: 'Sushi Tetsu is close by.' }, { role: 'robot', text: 'x' }]);
  const s = openaiSession({ name: 'Szymon', day: 'Local time: Thursday', opener: { heard: "what's on today" } });
  assert.equal(s.model, 'gpt-live-1.1');
  assert.equal(s.audio.output.voice, 'vesper');
  assert.deepEqual(s.delegation, { type: 'client', acknowledgement_delay_ms: 350 });
  assert.match(s.instructions, /Delegation policy:/);
  assert.match(s.instructions, /Interruption policy:/);
  assert.match(s.instructions, /Local time: Thursday/);
  assert.equal(s.input.length, 3); // two saved turns + the opener
  assert.deepEqual(s.input[0].content[0], { type: 'input_text', text: 'find me sushi' });
  assert.equal(s.input[1].content[0].type, 'output_text');
  assert.equal(s.input.at(-1).role, 'developer');
  assert.match(s.input.at(-1).content[0].text, /what's on today/);
  assert.match(openaiSession({ name: 'S', day: '', opener: { say: 'Your 3pm moved.' } }).input.at(-1).content[0].text, /Start speaking now.*Your 3pm moved/);
  assert.ok(liveInstructions('S', 'x').length < 16000 * 3);
});

test('/api/voice/session swaps the offer for the GPT-Live answer, key stays on the server', async () => {
  process.env.OPENAI_API_KEY = 'sk-test'; delete process.env.LIVE_PROVIDER;
  assert.equal((await post('/api/voice/session', { sdp: 'nope' })).status, 400);
  const r = await post('/api/voice/session', { sdp: 'v=0 offer', name: 'Szymon', where: { tz: 'Europe/London' }, heard: 'hello' });
  const j = await r.json();
  assert.equal(r.status, 200);
  assert.deepEqual(j, { provider: 'openai', id: 'live_1', sdp: 'v=0 answer' });
  const call = sent.at(-1);
  assert.equal(call.auth, 'Bearer sk-test');
  assert.deepEqual(call.body.transport, { type: 'webrtc', sdp: 'v=0 offer' });
  assert.equal(call.body.session.delegation.type, 'client');
  assert.ok(!JSON.stringify(j).includes('sk-test'));
});

test('Gemini fallback creates the interaction, then exchanges the offer, with one ask_jarvis tool', async () => {
  process.env.LIVE_PROVIDER = 'gemini'; process.env.GEMINI_API_KEY = 'g-key';
  const j = await (await post('/api/voice/session', { sdp: 'v=0 offer', say: 'Your parcel arrived.' })).json();
  assert.equal(j.provider, 'gemini'); assert.equal(j.sdp, 'v=0 g-answer'); assert.match(j.kick, /Your parcel arrived/);
  const [create, rtc] = sent.slice(-2);
  assert.equal(create.body.model, 'gemini-live-1'); assert.equal(create.body.store, false);
  assert.deepEqual(create.body.tools, [ASK_JARVIS]);
  assert.match(create.body.system_instruction, /call ask_jarvis/);
  assert.ok(rtc.u.endsWith('/interactions/int_1:webrtc')); assert.deepEqual(rtc.body, { offer_sdp: 'v=0 offer' });
  delete process.env.LIVE_PROVIDER;
});

test('no key: a clear 503 so the app keeps its standard voice', async () => {
  delete process.env.OPENAI_API_KEY; delete process.env.GEMINI_API_KEY;
  const r = await post('/api/voice/session', { sdp: 'v=0' });
  assert.equal(r.status, 503);
  assert.equal((await (await fetch(base + '/api/voice', { headers: { authorization: 'Bearer ' + TOKEN } })).json()).provider, null);
});

test('only one screen claims an unprompted message', async () => {
  assert.deepEqual(await (await post('/api/voice/claim', { key: 'k1' })).json(), { ok: true });
  assert.deepEqual(await (await post('/api/voice/claim', { key: 'k1' })).json(), { ok: false });
});

test('heads-up fires once, shortly before a calendar event', async () => {
  kv.set('initiative', { on: true, quietFrom: '00:00', quietTo: '00:00' }); kv.set('headsUp', {});
  const now = Date.now();
  const day = { items: [{ kind: 'event', title: 'Call with the accountant', start: now + 12 * 60000, allDay: false, location: '' }, { kind: 'event', title: 'Later', start: now + 3 * 3600e3, allDay: false }] };
  const first = await headsUp(now, day);
  assert.match(first.text, /Call with the accountant starts in 12 minutes/);
  assert.equal(await headsUp(now + 60000, day), null); // already told
  assert.equal(kv.get('lastProactive').text, first.text);
});

test('voice can be changed by speech, and a bare wake word gets no reply', async () => {
  const { getTool } = await import('../tools.js');
  process.env.OPENAI_API_KEY ||= 'sk-test';
  const events = [];
  const r = await getTool('set_voice').run({ voice: 'halo' }, { emit: e => events.push(e) });
  assert.equal(r.ok, true);
  assert.equal(events[0].type, 'voice_changed');
  assert.equal(openaiSession({ name: 'S', day: '' }).audio.output.voice, 'halo');
  assert.match((await getTool('set_voice').run({ voice: 'list' })).say, /vesper/);
  assert.match(openaiSession({ name: 'S', day: '' }).input.at(-1).content[0].text, /stay silent/);
  kv.set('liveVoice', { id: 'voice_1', prompt: 'A calm voice.', label: 'Jarvis' });
  const s = openaiSession({ name: 'S', day: '' });
  assert.deepEqual(s.audio.output.voice, { id: 'voice_1' });
  assert.match(s.instructions, /How your voice sounds: A calm voice/);
  kv.set('liveVoice', null);
});
