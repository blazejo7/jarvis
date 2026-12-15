// Speech-to-text for the web app (barge-in, and any skill that records audio): Whisper on Groq.
// POST /api/stt with the audio as the raw body (audio/wav, webm, ogg, mp4...). Needs GROQ_API_KEY;
// OPENAI_API_KEY works as a fallback (whisper-1).
import express from 'express';

const EXT = { 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3' };

export async function transcribeAudio(buf, type = 'audio/wav', fetchImpl = fetch) {
  const groq = process.env.GROQ_API_KEY, openai = process.env.OPENAI_API_KEY;
  if (!groq && !openai) return null;
  const form = new FormData();
  form.append('file', new Blob([buf], { type }), 'speech.' + (EXT[type.split(';')[0]] || 'wav'));
  form.append('model', groq ? (process.env.GROQ_STT_MODEL || 'whisper-large-v3-turbo') : 'whisper-1');
  if (process.env.STT_LANGUAGE) form.append('language', process.env.STT_LANGUAGE);
  const url = groq ? 'https://api.groq.com/openai/v1/audio/transcriptions' : 'https://api.openai.com/v1/audio/transcriptions';
  const r = await fetchImpl(url, { method: 'POST', headers: { authorization: `Bearer ${groq || openai}` }, body: form, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('speech-to-text HTTP ' + r.status);
  return ((await r.json()).text || '').trim();
}

export function mountStt(app, auth) {
  app.post('/api/stt', auth, express.raw({ type: ['audio/*', 'application/octet-stream'], limit: '15mb' }), async (req, res) => {
    if (!Buffer.isBuffer(req.body) || req.body.length < 1000) return res.status(400).json({ error: 'send the audio as the request body' });
    try {
      const text = await transcribeAudio(req.body, req.get('content-type') || 'audio/wav');
      if (text === null) return res.status(503).json({ error: 'No speech-to-text key on the server (GROQ_API_KEY).' });
      res.json({ text });
    } catch (e) { res.status(502).json({ error: String(e.message || e) }) }
  });
}
