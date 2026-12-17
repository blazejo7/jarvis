import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { WebSocketServer } from 'ws';
process.env.OPENAI_API_KEY = 'sk-test';
process.env.PUBLIC_URL = 'https://jarvis.example';
const { bridge, streamTwiml, phoneLiveReady } = await import('../phone-live.js');

test('a phone call streams μ-law both ways through GPT-Live, with a one-time ticket', async () => {
  assert.equal(phoneLiveReady(), true);
  const xml = streamTwiml({ say: 'Your 3pm moved.' });
  assert.match(xml, /<Stream url="wss:\/\/jarvis\.example\/voice\/stream">/);
  const t = xml.match(/value="([a-f0-9]+)"/)[1];

  const got = [];
  const wss = new WebSocketServer({ port: 0 });
  await new Promise(r => wss.on('listening', r));
  wss.on('connection', (ws, req) => {
    assert.equal(req.headers.authorization, 'Bearer sk-test');
    ws.on('message', raw => {
      const ev = JSON.parse(raw.toString()); got.push(ev);
      if (ev.type === 'session.start') ws.send(JSON.stringify({ type: 'session.started', session: { id: 'live_1' } }));
      if (ev.type === 'session.input_audio.append') ws.send(JSON.stringify({ type: 'session.output_audio.delta', delta: Buffer.from('hello').toString('base64') }));
    });
  });
  const tw = Object.assign(new EventEmitter(), { readyState: 1, sent: [], send(s) { this.sent.push(JSON.parse(s)) }, close() { this.readyState = 3; this.emit('close') } });
  bridge(tw, { openaiUrl: `ws://127.0.0.1:${wss.address().port}`, log: {} });
  tw.emit('message', JSON.stringify({ event: 'start', start: { streamSid: 'MZ1', customParameters: { t } } }));
  for (let i = 0; i < 40 && !got.length; i++) await new Promise(r => setTimeout(r, 50));
  const start = got[0];
  assert.equal(start.type, 'session.start');
  assert.deepEqual(start.session.audio.format, { type: 'audio/pcmu', rate: 8000 });
  assert.match(start.session.input.at(-1).content[0].text, /Your 3pm moved/);
  await new Promise(r => setTimeout(r, 100));
  tw.emit('message', JSON.stringify({ event: 'media', media: { payload: Buffer.from('caller').toString('base64') } }));
  for (let i = 0; i < 40 && !tw.sent.some(m => m.event === 'media'); i++) await new Promise(r => setTimeout(r, 50));
  assert.equal(got.find(e => e.type === 'session.input_audio.append').audio, Buffer.from('caller').toString('base64'));
  const out = tw.sent.find(m => m.event === 'media');
  assert.equal(out.streamSid, 'MZ1');
  assert.equal(Buffer.from(out.media.payload, 'base64').toString(), 'hello');
  tw.emit('message', JSON.stringify({ event: 'stop' }));
  // the ticket can't be reused
  const tw2 = Object.assign(new EventEmitter(), { readyState: 1, send() {}, close() { this.closed = true } });
  bridge(tw2, { openaiUrl: `ws://127.0.0.1:${wss.address().port}`, log: {} });
  tw2.emit('message', JSON.stringify({ event: 'start', start: { streamSid: 'MZ2', customParameters: { t } } }));
  await new Promise(r => setTimeout(r, 50));
  assert.equal(tw2.closed, true);
  wss.close();
});
