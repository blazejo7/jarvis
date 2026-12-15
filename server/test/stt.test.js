import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { transcribeAudio } from '../stt.js';

test('no key means no transcription (null, not an error)', async () => {
  delete process.env.GROQ_API_KEY; delete process.env.OPENAI_API_KEY;
  assert.equal(await transcribeAudio(Buffer.alloc(2000)), null);
});

test('sends the audio to Groq Whisper', async () => {
  process.env.GROQ_API_KEY = 'gsk_test';
  let seen;
  const fake = async (url, opts) => { seen = { url, opts }; return { ok: true, json: async () => ({ text: ' stop, Jarvis ' }) } };
  assert.equal(await transcribeAudio(Buffer.alloc(2000), 'audio/wav', fake), 'stop, Jarvis');
  assert.match(seen.url, /api\.groq\.com/);
  assert.equal(seen.opts.headers.authorization, 'Bearer gsk_test');
  assert.equal(seen.opts.body.get('model'), 'whisper-large-v3-turbo');
  delete process.env.GROQ_API_KEY;
});
