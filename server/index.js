// Jarvis always-on server. Serves the web app, keeps API keys off devices,
// streams replies, and runs the phone line.
import express from 'express';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { converse, MODEL } from './brain.js';
import { facts, forget, recent } from './memory.js';
import { available } from './providers.js';
import { mountIntegrations } from './integrations/routes.js';
import { mountBookings } from './bookings/index.js';
import { mountDevice } from './bookings/device.js';
import { mountPhone, phoneReady, callMe, scheduleBriefing, wireNumber } from './phone.js';
import { mountAgents, agentTools } from './agents.js';
// Register agent tools with the brain when the shared tool registry exists.
try { const t = await import('./tools.js'); t.registerTools?.(agentTools) } catch {}

const app = express();
app.set('trust proxy', true);
// Phone screenshots from the device bridge are bigger than chat messages.
const bigJSON = express.json({ limit: '8mb' }), smallJSON = express.json({ limit: '100kb' });
app.use((req, res, next) => (req.path.startsWith('/api/device/') ? auth(req, res, () => bigJSON(req, res, next)) : smallJSON(req, res, next)));
app.use(express.urlencoded({ extended: false }));

// Your devices sign in with JARVIS_TOKEN so strangers can't spend your credits.
const TOKEN = process.env.JARVIS_TOKEN || '';
function auth(req, res, next) {
  const got = (req.get('authorization') || '').replace(/^Bearer /, '');
  const ok = TOKEN && got.length === TOKEN.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(TOKEN));
  return ok ? next() : res.status(401).json({ error: 'unauthorized' });
}

app.get('/api/health', (req, res) => res.json({ ok: true, brain: !!process.env.ANTHROPIC_API_KEY, model: MODEL, ais: available(), phone: phoneReady(), needsToken: true }));

// Streams Server-Sent Events: {type:'say', text} per sentence, {type:'show', tool, input} for panels.
app.post('/api/chat', auth, async (req, res) => {
  const { text, sessionId, name } = req.body || {};
  if (!text || typeof text !== 'string') return res.status(400).json({ error: 'text required' });
  res.set({ 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
  res.flushHeaders();
  const send = obj => res.write(`data: ${JSON.stringify(obj)}\n\n`);
  try {
    await converse({
      sessionId: 'web:' + String(sessionId || 'default').slice(0, 64), text: text.slice(0, 4000), channel: 'web', name,
      onSentence: t => send({ type: 'say', text: t }),
      onDisplay: (tool, input) => send({ type: 'show', tool, input }),
    });
  } catch (e) {
    console.error(e);
    send({ type: 'say', text: 'My brain link failed. ' + (e.status === 401 ? 'The server key was rejected.' : 'Please try again.') });
  }
  send({ type: 'done' });
  res.end();
});

app.get('/api/memory', auth, (req, res) => res.json({ facts: facts(), recent: recent(30) }));
app.delete('/api/memory', auth, (req, res) => res.json({ removed: forget(String(req.query.match || '')) }));
app.post('/api/call-me', auth, async (req, res) => {
  try { res.json({ callSid: await callMe(String(req.body?.message || 'Just checking in, sir.').slice(0, 1000)) }) }
  catch (e) { res.status(400).json({ error: e.message }) }
});

mountPhone(app);
mountIntegrations(app, auth);
mountBookings(app, auth);
mountDevice(app, auth);
mountAgents(app, auth);

// Serve the web app itself, so one URL works on every device.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
app.use((req, res, next) => (/^\/(server|node_modules|data|\.)/.test(req.path) ? res.status(404).end() : next()));
app.use(express.static(root, { index: 'index.html', dotfiles: 'ignore', setHeaders: r => r.set('x-content-type-options', 'nosniff') }));

if (process.env.NODE_ENV !== 'test') {
  const port = Number(process.env.PORT) || 8080;
  app.listen(port, () => {
    console.log(`Jarvis online on :${port} | brain:${!!process.env.ANTHROPIC_API_KEY} ais:${available().join(',') || '-'} phone:${phoneReady()}`);
    if (!TOKEN) console.warn('JARVIS_TOKEN is not set: the web app cannot use the server brain until it is.');
  });
  scheduleBriefing();
  wireNumber();
}
export default app;
