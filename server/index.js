// Jarvis always-on server. Serves the web app, keeps API keys off devices,
// streams replies, and runs the phone line.
import express from 'express';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { converse, brains } from './brain.js';
import { facts, forget, recent } from './memory.js';
import { mountSwarm } from './swarm/index.js';
import { discover } from './providers.js';
import { mountIntegrations } from './integrations/routes.js';
import { mountBookings } from './bookings/index.js';
import { mountDevice } from './bookings/device.js';
import { mountPhone, phoneReady, canCallMe, callMe, scheduleBriefing, wireNumber, firstCallTest, phoneStatus } from './phone.js';
import { attachPhoneStream } from './phone-live.js';
import { selfTest, runSelfTest } from './selftest.js';
import { whereMiddleware } from './ipwhere.js';
import { mountBland, blandReady, wireBlandNumber } from './bland.js';
import { stats } from './router.js';
import { addKnowledge, addUrl, listKnowledge, deleteKnowledge, searchKnowledge } from './knowledge.js';
import { mountDesktop, desktopInfo } from './desktop.js';
import { setNotifier, startReminders } from './tools.js';
import { startTelegram, telegramReady, telegramPaired, sendTelegram } from './telegram.js';
import { mountAgents, agentTools } from './agents.js';
import { registerTools, getTool } from './tools.js';
import { wireUnslop } from './unslop.js';
import { mountInitiative, startInitiative, broadcast } from './initiative.js';
import { mountPeople, peopleTools } from './people-routes.js';
import { onLearned } from './people.js';
import { mountMcp } from './mcp/index.js';
import { mountLab } from './lab.js';
import { mountStt } from './stt.js';
import { mountExperts } from './experts.js';
import { mountHome } from './home.js';
import { mountBrief, buildBrief } from './brief.js';
import { mountBusiness } from './business.js';
import { mountPair, spoken } from './pair.js';
import { mountLife } from './life.js';
import { mountEveryday } from './everyday/index.js';
import { mountVoice, liveProvider, voiceStatus } from './voice.js';
import * as accounts from './integrations/accounts.js';
import { mountImprove, startImprove } from './improve.js';
// Which kinds of accounts are connected (counts only, no names or secrets), so setup can be checked from outside.
const connectedSummary = () => { try { const c = {}; for (const a of accounts.all()) c[a.type] = (c[a.type] || 0) + 1; return c } catch { return {} } };
registerTools(agentTools);
registerTools(peopleTools); // long-term memory of people, suppliers, customers and preferences

const app = express();
app.set('trust proxy', true);
// Phone screenshots from the device bridge: token checked before the large body is read.
app.use('/api/device', (req, res, next) => auth(req, res, next), express.json({ limit: '8mb' }));
app.use(express.json({ limit: '6mb' })); // room for knowledge dumps
app.use('/api', whereMiddleware); // fill in where the asker is (real time zone, rough position) from their IP
app.use(express.urlencoded({ extended: false }));

// Your devices sign in with JARVIS_TOKEN so strangers can't spend your credits.
const TOKEN = process.env.JARVIS_TOKEN || '';
function auth(req, res, next) {
  const got = (req.get('authorization') || '').replace(/^Bearer /, '');
  const ok = TOKEN && got.length === TOKEN.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(TOKEN));
  return ok ? next() : res.status(401).json({ error: 'unauthorized' });
}

// Re-run the everyday-asks self-test on demand (at most every 10 minutes: each run costs a few model calls).
let lastSelfTestRun = 0;
app.post('/api/selftest/run', (req, res) => {
  if (selfTest.running) return res.json({ ok: false, running: true });
  if (Date.now() - lastSelfTestRun < 10 * 60e3) return res.status(429).json({ ok: false, retryInSec: Math.ceil((lastSelfTestRun + 10 * 60e3 - Date.now()) / 1000) });
  lastSelfTestRun = Date.now();
  runSelfTest({ force: true }).catch(e => console.error('selftest failed', e.message));
  res.json({ ok: true, started: true });
});
app.get('/api/selftest', (req, res) => res.json({ ...selfTest, results: selfTest.results.map(r => r.ok ? { ...r, said: undefined } : r) })); // public: no reply text for passes
app.get('/api/health', (req, res) => {
  const b = brains();
  res.json({ ok: true, brain: !!(b.claude || b.free.length), claude: b.claude, free: b.free, ais: b.ais, phone: canCallMe() ? (blandReady() ? 'bland' : 'twilio') : phoneReady(), phoneLast: phoneStatus.last ? { note: phoneStatus.last, minutesAgo: Math.round((Date.now() - phoneStatus.at) / 60000), webhook: !!phoneStatus.webhook, lastCall: phoneStatus.call || null } : (phoneStatus.call ? { lastCall: phoneStatus.call } : null), telegram: telegramReady() ? (telegramPaired() ? 'paired' : 'unpaired') : false, desktop: !!desktopInfo(), voice: liveProvider(), voiceLast: voiceStatus.lastError ? { error: voiceStatus.lastError, minutesAgo: Math.round((Date.now() - voiceStatus.at) / 60000), okSince: voiceStatus.lastOk > voiceStatus.at } : null, connected: connectedSummary(), selfTest: selfTest.at ? { at: new Date(selfTest.at).toISOString(), commit: selfTest.commit, failed: selfTest.results.filter(r => !r.ok), passed: selfTest.results.filter(r => r.ok).map(r => r.name + ' ' + Math.round(r.ms / 100) / 10 + 's' + (r.shown.length ? ' [' + r.shown.join(',') + ']' : '')) } : (selfTest.running ? 'running' : null), needsToken: true });
});

// Streams Server-Sent Events: {type:'say', text} per sentence, {type:'show', tool, input} for panels.
app.post('/api/chat', auth, async (req, res) => {
  const { text, sessionId, name, context, where } = req.body || {};
  if (!text || typeof text !== 'string') return res.status(400).json({ error: 'text required' });
  res.set({ 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
  res.flushHeaders();
  const send = obj => res.write(`data: ${JSON.stringify(obj)}\n\n`);
  try {
    await converse({
      sessionId: 'web:' + String(sessionId || 'default').slice(0, 64), text: text.slice(0, 4000), channel: 'web', name,
      context: typeof context === 'string' ? context.slice(-1500) : '', where: where && typeof where === 'object' ? where : {},
      onSentence: t => send({ type: 'say', text: t }),
      onTier: t => send({ type: 'tier', ...t }),
      onEvent: e => send(e),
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

// Model hierarchy stats, the action log and approvals.
app.get('/api/brain', auth, (req, res) => res.json({ ...brains(), ...stats() }));
// /api/approvals and /api/actions are mounted in integrations/routes.js.

// Knowledge dump: paste text, send a link, or upload a file's text (the web app extracts PDFs).
app.get('/api/knowledge', auth, (req, res) => res.json({ items: listKnowledge(), results: req.query.q ? searchKnowledge(String(req.query.q), 8) : undefined }));
app.post('/api/knowledge', auth, async (req, res) => {
  const { text, url, title, source } = req.body || {};
  try {
    if (url) return res.json(await addUrl(String(url), title));
    res.json(addKnowledge({ title, text: String(text || ''), source: source || 'pasted' }));
  } catch (e) { res.status(400).json({ error: e.message }) }
});
app.delete('/api/knowledge/:id', auth, (req, res) => res.json({ removed: deleteKnowledge(req.params.id) }));

mountDesktop(app, auth);
mountExperts(app, auth); // expert AI skills (/api/expert) and skills made by the forge (/api/skills)
mountPhone(app);
mountBland(app); // Bland AI voice calls: /bland/ask (brain tool), /bland/done (call summaries)
mountIntegrations(app, auth);
mountBookings(app, auth);
mountDevice(app, auth);
mountAgents(app, auth);
mountSwarm(app, auth); // agent swarm + AI council: /api/swarm
wireUnslop({ getTool, registerTools }); // de-AI emails and messages Jarvis writes for you
mountInitiative(app, auth); // alarms, check-ins, push: /api/live, /api/alarms, /api/initiative, /api/push
mountMcp(app, auth, registerTools); // plug-in MCP tool servers: /api/mcp
mountLab(app, auth); // camera vision + diagram/python/plot/translate helpers: /api/lab
mountStt(app, auth); // Whisper speech-to-text for the web app: /api/stt
mountHome(app, auth); // smart home: Home Assistant (HA_URL + HA_TOKEN) or the demo house: /api/home
mountPeople(app, auth); // long-term memory hologram data: /api/people
onLearned(items => broadcast({ type: 'learned', items })); // memory spark on open screens
mountBrief(app, auth); // morning brief data for the animated panel: /api/brief (+ brain tool morning_brief)
mountBusiness(app, auth); // live business dashboard: /api/business + brain tool business_dashboard
mountVoice(app, auth); // live speech-to-speech voice (GPT-Live / Gemini Live) handing work to the brain: /api/voice
mountLife(app, auth); // everyday picks: food, drinks, things to do, plans, takeaway: /api/life + brain tool find_places
mountImprove(app, auth); // nightly self-improvement: turn log review -> ranked fixes: /api/improve, /api/turns
await mountEveryday(app, auth); // everyday asks: news, markets, lists, spending, timers, visa, parcels, prices, visual answers, Thai, money (server/everyday)
mountPair(app, auth, { token: () => TOKEN, announce: code => { const say = `A device is asking to link to me. The code is ${spoken(code)}.`; broadcast({ type: 'pair', say }); if (telegramPaired()) sendTelegram(say).catch?.(() => {}) } }); // link a device by voice: /api/pair

// Serve the web app itself, so one URL works on every device.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
app.use((req, res, next) => (/^\/(server|node_modules|data|\.)/.test(req.path) ? res.status(404).end() : next()));
app.use(express.static(root, { index: 'index.html', dotfiles: 'ignore', setHeaders: r => r.set('x-content-type-options', 'nosniff') }));

if (process.env.NODE_ENV !== 'test') {
  const port = Number(process.env.PORT) || 8080;
  const server = app.listen(port, () => {
    discover().then(free => console.log(`Jarvis online on :${port} | claude:${!!process.env.ANTHROPIC_API_KEY} free:${JSON.stringify(free)} phone:${phoneReady()} telegram:${telegramReady()}`));
    if (!TOKEN) console.warn('JARVIS_TOKEN is not set: the web app cannot use the server brain until it is.');
  });
  attachPhoneStream(server); // Twilio media streams for live-voice phone calls (/voice/stream)
  scheduleBriefing(() => buildBrief({ fresh: true }).then(b => b.say));
  wireNumber();
  firstCallTest();
  setTimeout(() => runSelfTest().catch(e => console.error('selftest failed', e.message)), 20e3);
  wireBlandNumber();
  startTelegram();
  // Reminders and alerts go through Jarvis's initiative: open screens, phone push, Telegram, then a call.
  startInitiative();
  startReminders();
  startImprove(); // reviews yesterday's conversations at 3 am where Szymon is
}
export default app;
