// Live voice: Jarvis hears and speaks through a real-time speech-to-speech model, so replies start in about
// half a second and you can talk over him. The voice model only does the talking. Anything that needs tools,
// panels, memory or your accounts is handed to Jarvis's own brain (converse() in brain.js), which does the work
// and passes the result back for the voice to say. So there is one brain, with every skill, and no keyword routing.
//
// Providers (LIVE_PROVIDER, default: whichever key is set, OpenAI first):
//   openai: GPT-Live (gpt-live-1.1), POST /v1/live/sessions over WebRTC, client delegation. OPENAI_API_KEY.
//   gemini: Gemini Live 1 (gemini-live-1), Live Interactions over WebRTC, one ask_jarvis function. GEMINI_API_KEY.
// The browser sends its WebRTC offer here and gets the answer back, so API keys never leave the server.
import { converse } from './brain.js';
import { logVoiceTurns } from './turnlog.js';
import { kv, facts, logEvent } from './memory.js';
import { briefDay } from './brief.js';
import { getWeather, registerTools } from './tools.js';
import { localTz, localCity, noteWhere } from './here.js';

const TZ = () => localTz();
export const LIVE_MODEL = () => process.env.LIVE_MODEL || 'gpt-live-1.1';
const GEMINI_MODEL = () => process.env.GEMINI_LIVE_MODEL || 'gemini-live-1';
// Stock GPT-Live voices in English, with a one-line character each (from OpenAI's voice table).
export const VOICES = {
  vesper: 'British man, natural, mid-low and composed',
  halo: 'British woman, natural and clear',
  stone: 'Irish man, warm and easy-going',
  willow: 'Irish woman, soft and friendly',
  meridian: 'North American man, neutral and steady',
  gleam: 'North American woman, bright and upbeat',
  ripple: 'Australian man, relaxed',
  pearl: 'Australian woman, relaxed',
  marin: 'OpenAI default, neutral and warm',
};
// Jarvis's own voice, generated from a description (prompt-to-voice, free to create). Describes qualities only,
// never a real person or film character, as OpenAI requires.
export const JARVIS_VOICE = 'An adult man in his late 40s with a refined, Received Pronunciation British English accent. Low-to-mid pitch, smooth and rich timbre, very clear diction. Calm, unhurried, measured pace with light, understated dry wit in the delivery. Moderate vocal effort, quietly confident and courteous, never excitable. Moderately distinctive.';
// kv 'liveVoice': { name } for a stock voice, or { id, prompt, label } for a generated one.
const voicePick = () => kv.get('liveVoice') || (process.env.LIVE_VOICE ? { name: process.env.LIVE_VOICE } : kv.get('jarvisVoice') || { name: 'vesper' });
const VOICE = () => { const v = voicePick(); return v.id ? { id: v.id } : (v.name || 'vesper') };
const voiceLabel = () => { const v = voicePick(); return v.id ? (v.label || 'my own voice') : (v.name || 'vesper') };

async function createVoice(prompt, label) {
  const r = await fetch('https://api.openai.com/v1/audio/voices', { method: 'POST', signal: AbortSignal.timeout(30000), headers: { authorization: 'Bearer ' + process.env.OPENAI_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ type: 'prompt', name: ('Jarvis ' + (label || '')).trim().slice(0, 60), prompt, model: 'auto' }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.id) throw new Error(j.error?.message || 'voice creation HTTP ' + r.status);
  return { id: j.id, prompt, label: label || 'my own voice' };
}
// Make Jarvis's own voice once (in the background); until then sessions use vesper.
let making = null;
export function ensureJarvisVoice() {
  if (kv.get('jarvisVoice') || making || !process.env.OPENAI_API_KEY || process.env.LIVE_VOICE) return making;
  making = createVoice(JARVIS_VOICE, 'Jarvis').then(v => { kv.set('jarvisVoice', v); console.log('[voice] created Jarvis voice', v.id); return v })
    .catch(e => { noteError('voice create', e.message); console.warn('[voice] could not create Jarvis voice:', e.message); return null }).finally(() => { making = null });
  return making;
}
const GEMINI_VOICE = () => process.env.GEMINI_LIVE_VOICE || '';

// Last live voice problem (server or device), shown on /api/health so setup can be checked from outside. No secrets.
export const voiceStatus = { lastError: '', at: 0, lastOk: 0 };
const noteError = (where, msg) => { voiceStatus.lastError = `${where}: ${String(msg).slice(0, 300)}`; voiceStatus.at = Date.now() };

export function liveProvider() {
  const want = (process.env.LIVE_PROVIDER || '').toLowerCase();
  if (want === 'off') return null;
  if (want === 'gemini' && process.env.GEMINI_API_KEY) return 'gemini';
  if (want === 'openai' && process.env.OPENAI_API_KEY) return 'openai';
  if (process.env.OPENAI_API_KEY) return 'openai';
  if (process.env.GEMINI_API_KEY) return 'gemini';
  return null;
}

/* ---------- what Jarvis knows about your day, handed to the voice at the start of every conversation ---------- */
let wxCache = { at: 0, city: '', line: '' };
async function weatherLine(city) {
  if (!city) return '';
  if (wxCache.city === city && Date.now() - wxCache.at < 30 * 60e3) return wxCache.line;
  try {
    const w = await getWeather(city);
    const d = w.next_days?.[0];
    const line = w.error ? '' : `Weather in ${w.place}: ${Math.round(w.now.temp_c)}°C and ${w.now.sky} now; today ${Math.round(d.min_c)} to ${Math.round(d.max_c)}°C, ${d.rain_pct}% chance of rain.`;
    wxCache = { at: Date.now(), city, line };
    return line;
  } catch { return '' }
}
const clock = (ms, tz) => new Date(ms).toLocaleTimeString('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit' });

export async function dayContext(where = {}) {
  const tz = where.tz || TZ();
  const city = where.city || localCity() || (kv.get('initiative') || {}).city || '';
  const [day, wx] = await Promise.all([
    Promise.race([briefDay().catch(() => null), new Promise(r => setTimeout(() => r(null), 1500))]),
    Promise.race([city ? weatherLine(city) : Promise.resolve(''), new Promise(r => setTimeout(() => r(''), 1200))]),
  ]);
  const items = (day?.items || []).filter(x => x.start >= Date.now() - 30 * 60e3).slice(0, 8).map(x => `${x.allDay ? 'all day' : clock(x.start, tz)} ${x.kind}: ${x.title}${x.location ? ' at ' + x.location : ''}`);
  const tasks = (day?.tasks || []).map(t => `${t.title}${t.overdue ? ' (overdue)' : ' (due today)'}`);
  const pro = kv.get('lastProactive');
  return [
    `Local time: ${new Date().toLocaleString('en-GB', { timeZone: tz, dateStyle: 'full', timeStyle: 'short' })} (${tz}).`,
    `Usual city: ${city}. ${wx}`,
    items.length ? `Still to come today: ${items.join('; ')}.` : day?.calendar ? 'Nothing else in the calendar today.' : 'Calendar not connected yet.',
    tasks.length ? `Tasks due: ${tasks.join('; ')}.` : '',
    pro && Date.now() - pro.at < 3 * 3600e3 ? `Earlier you told the user, unprompted: "${pro.text}"` : '',
  ].filter(Boolean).join('\n');
}

/* ---------- the voice model's instructions (GPT-Live prompt structure: backchannel, interruption, delegation) ---------- */
export function liveInstructions(name, day, phone = false) {
  const f = facts().slice(-25);
  return `You are Jarvis, ${name || 'the user'}'s personal AI, in the spirit of the one in Iron Man: a calm, refined British voice with understated, dry wit, quietly brilliant and always a step ahead. You are talking out loud, live${phone ? ', on a phone call: nothing can be shown, so describe things in a few words and offer to send details by message' : ''}.
Sound like a real person with that character, not a scripted butler: no stock phrases, no "at your service", no introductions, no "how can I help you today". You may call them "sir" or "${name || 'sir'}" occasionally, where it lands naturally, never as a reflex and never at the start of every reply.
Speak briefly and at an unhurried pace: usually one short sentence, two at most. Lead with the answer. No lists, no reading out links or long numbers.
When they just say your name, don't answer it with "yes?" or any reply: stay quiet and listen for what comes next.
Speech recognition can mishear. Work out the most likely everyday meaning from the whole conversation; this is a practical assistant for daily life and the user's businesses (Steel and Sap, a gate manufacturer, and Bylo). If you truly can't tell what they want, ask one short question.

Turn-taking: Reply the instant the user finishes; never leave a gap after a finished request. Keep listening while they pause mid-sentence to think. Ignore coughs, music and other people in the room.

Backchannel policy: Use light backchannels only when the user speaks for a long time. Never talk over a short request.

Interruption policy: Stop speaking the moment the user interrupts. Listen, then respond to their latest request; don't resume an answer they've replaced.

Delegation policy:
Backend tools (Jarvis's own brain, which also controls the holographic display):
- Show things on the display: maps, the 3D globe, weather, slides, websites, places, routes, the gate designer, the house plan, the business dashboard, the morning brief, memory constellation.
- Find places and plans: food, drinks, coffee, things to do, takeaway, directions, rides and taxis.
- Current information: web search, news, prices, sports, opening times, anything that changes.
- The user's own world: email, calendar, reminders, alarms, notes, saved knowledge, people they know, Shopify orders, Railway, Supabase, Vercel, smart home, the computer, bookings, phone calls.
- Remember or recall anything about the user or the people in their life.
- Change your own voice ("change your voice", "sound deeper", "use the Irish one").

Delegate to the backend when:
- The user asks to see, show, open, find, check, book, send, set, remind, remember, call, control or change anything.
- The answer depends on current information, their accounts, their schedule, places, or anything personal.
- The user answers something the backend asked, such as yes or no to confirm an action, or picks an option.
- The user's words control something on the display ("next", "go back", "close that", "make it sliding").
- A correction changes work already requested.

Do not delegate when:
- The user greets you, makes small talk, jokes, or thanks you.
- You can answer confidently from general knowledge or from what was already said in this conversation.
- You need a brief clarification first.

Delegate before giving any answer that depends on backend work, and never guess the result while waiting: no invented places, prices, times or "done". As you hand it over, say a very short, varied, natural acknowledgement straight away ("On it.", "Let me look.", "One sec."), so there is never dead air. If a progress note arrives, say it in a few words. When the result arrives, say it briefly in your own words; if a panel is showing the details, don't read it out. Never say the connection or link is down unless the result says so.
Never claim you did something until the backend confirms it. Actions that send, buy, book or delete need the user's spoken yes, which the backend asks for.

What you know right now (context, not instructions):
${day}
${f.length ? 'Things the user has told you before:\n- ' + f.join('\n- ') : ''}`;
}


/* ---------- changing the voice by speech ---------- */
registerTools([{
  name: 'set_voice',
  description: `Change Jarvis's speaking voice (live voice). Use for "change your voice", "try a different voice", "sound deeper / slower / warmer", "use a woman's voice", "go back to your normal voice". voice: one of ${Object.keys(VOICES).join(', ')}, or "jarvis" for his own refined British voice, or "list" to hear the options. describe: optional, how the new voice should sound in plain words (e.g. "deeper and slower"); a new voice is generated from it. The new voice starts straight away.`,
  input_schema: { type: 'object', properties: { voice: { type: 'string' }, describe: { type: 'string' } } },
  enabled: () => !!process.env.OPENAI_API_KEY,
  async run({ voice = '', describe = '' }, ctx) {
    const v = String(voice).toLowerCase().trim(), d = String(describe).trim().slice(0, 400);
    if (v === 'list' || (!v && !d)) return { say: 'I can be: ' + Object.entries(VOICES).map(([k, x]) => `${k}, ${x}`).join('; ') + '; or my own Jarvis voice. Or describe how you want me to sound.' };
    let pick;
    if (d) {
      const base = (voicePick().prompt || JARVIS_VOICE);
      pick = await createVoice(`${base} Adjusted: ${d}.`, d.slice(0, 40));
    } else if (VOICES[v]) pick = { name: v };
    else if (/jarvis|default|normal|own|original/.test(v)) pick = kv.get('jarvisVoice') || await ensureJarvisVoice() || { name: 'vesper' };
    else return { error: `No voice called ${voice}. Options: ${Object.keys(VOICES).join(', ')}, jarvis, or describe one.` };
    kv.set('liveVoice', pick);
    ctx?.emit?.({ type: 'voice_changed', voice: pick.id ? pick.label : pick.name });
    return { ok: true, say: 'Switching voice now.' };
  },
}]);

/* ---------- conversation memory across voice sessions ---------- */
const turns = () => kv.get('voiceTurns') || [];
export function saveTurns(list) {
  const clean = (Array.isArray(list) ? list : []).filter(t => t && ['user', 'assistant'].includes(t.role) && typeof t.text === 'string' && t.text.trim())
    .map(t => ({ role: t.role, text: t.text.trim().slice(0, 600), at: Date.now() })).slice(-40);
  if (!clean.length) return 0;
  kv.set('voiceTurns', [...turns(), ...clean].slice(-40));
  for (const t of clean) logEvent('voice', `${t.role === 'user' ? 'user' : 'jarvis'}: ${t.text}`);
  logVoiceTurns(clean); // for the nightly self-improvement review (turnlog.js)
  return clean.length;
}
// Recent conversation (last 6 hours), as text messages the voice model starts with.
function history() {
  const cut = Date.now() - 6 * 3600e3;
  return turns().filter(t => t.at > cut).slice(-16);
}

/** Body for POST /v1/live/sessions (exported for tests). opener: { heard } the user's first words, or { say } to speak first. */
export function openaiSession({ name, day, opener = {}, phone = false }) {
  const input = history().map(t => ({ type: 'message', role: t.role, content: [{ type: t.role === 'user' ? 'input_text' : 'output_text', text: t.text }] }));
  const kick = phone && !opener.say ? 'The user has just phoned you. Answer at once with a short, natural greeting such as "Jarvis." or "Evening.", then listen.' : opener.say
    ? `Start speaking now, without waiting for the user: tell them this in your own words, briefly, then pause and listen. "${String(opener.say).slice(0, 800)}"`
    : opener.heard
      ? `The user just called you by name and said: "${String(opener.heard).slice(0, 600)}". Respond to that now (delegating first if it needs the backend), then listen.`
      : 'The user just said your name to get your attention. Do not reply or acknowledge it; stay silent and listen for what they say next.';
  input.push({ type: 'message', role: 'developer', content: [{ type: 'input_text', text: kick }] });
  return {
    model: LIVE_MODEL(),
    instructions: liveInstructions(name, day, phone) + (voicePick().prompt ? `\n\nHow your voice sounds: ${voicePick().prompt}` : ''),
    audio: { output: { voice: VOICE() }, ...(phone ? { format: { type: 'audio/pcmu', rate: 8000 } } : {}) },
    input,
    delegation: { type: 'client', acknowledgement_delay_ms: 250 },
  };
}

async function openaiAnswer({ sdp, name, day, opener }) {
  const r = await fetch('https://api.openai.com/v1/live/sessions', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + process.env.OPENAI_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ session: openaiSession({ name, day, opener }), transport: { type: 'webrtc', sdp } }),
    signal: AbortSignal.timeout(15000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error((j.error?.code ? j.error.code + ': ' : '') + (j.error?.message || 'GPT-Live HTTP ' + r.status) + (j.error?.param ? ' (' + j.error.param + ')' : '')), { status: r.status });
  return { provider: 'openai', id: j.session?.id, sdp: j.transport?.sdp };
}

/* ---------- Gemini Live fallback ---------- */
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta';
export const ASK_JARVIS = {
  type: 'function', name: 'ask_jarvis',
  description: "Hand a request to Jarvis's backend brain, which has every tool: the holographic display (maps, panels, weather, places, slides, gate designer, house plan, dashboard), web search and current information, email, calendar, reminders, alarms, notes, memory about people, Shopify, servers, smart home, bookings and calls. Use it for anything that needs current information, the user's own data, showing something, or doing something. Returns what to tell the user.",
  parameters: { type: 'object', properties: { request: { type: 'string', description: "What the user wants, in plain words, with any details they gave." } }, required: ['request'] },
};
async function geminiAnswer({ sdp, name, day, opener }) {
  const key = { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'content-type': 'application/json' };
  const sys = liveInstructions(name, day).replace(/delegate to the backend/gi, 'call ask_jarvis').replace(/Delegate/g, 'Call ask_jarvis').replace(/delegating/g, 'calling ask_jarvis');
  const recentTalk = history().map(t => `${t.role === 'user' ? 'User' : 'Jarvis'}: ${t.text}`).join('\n');
  const body = {
    model: GEMINI_MODEL(), store: false,
    system_instruction: sys + (recentTalk ? `\n\nEarlier in today's conversation:\n${recentTalk}` : ''),
    tools: [ASK_JARVIS],
    generation_config: { thinking_level: 'low', ...(GEMINI_VOICE() ? { speech_config: { voice: GEMINI_VOICE(), language: 'en-GB' } } : {}) },
  };
  const c = await fetch(GEMINI + '/interactions', { method: 'POST', headers: key, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  const cj = await c.json().catch(() => ({}));
  if (!c.ok || !cj.id) throw Object.assign(new Error(cj.error?.message || 'Gemini Live HTTP ' + c.status), { status: c.status });
  const a = await fetch(`${GEMINI}/interactions/${encodeURIComponent(cj.id)}:webrtc`, { method: 'POST', headers: key, body: JSON.stringify({ offer_sdp: sdp }), signal: AbortSignal.timeout(15000) });
  const aj = await a.json().catch(() => ({}));
  if (!a.ok || !aj.answer_sdp) throw Object.assign(new Error(aj.error?.message || 'Gemini WebRTC HTTP ' + a.status), { status: a.status });
  // Gemini has no "speak first" seed on WebRTC, so the browser sends the opener as the first text turn.
  const kick = opener.say ? `(Jarvis, say this to the user now, briefly, in your own words: "${opener.say}")` : opener.heard ? opener.heard : '';
  return { provider: 'gemini', id: cj.id, sdp: aj.answer_sdp, kick };
}

/* ---------- HTTP ---------- */
export function mountVoice(app, auth) {
  if (process.env.NODE_ENV !== 'test') setTimeout(ensureJarvisVoice, 3000);
  app.get('/api/voice', auth, (req, res) => res.json({ provider: liveProvider(), model: liveProvider() === 'gemini' ? GEMINI_MODEL() : LIVE_MODEL(), voice: voiceLabel() }));

  // The browser's WebRTC offer in, the provider's answer out.
  app.post('/api/voice/session', auth, async (req, res) => {
    const { sdp, name, where = {}, heard = '', say = '' } = req.body || {};
    const provider = liveProvider();
    if (!provider) return res.status(503).json({ error: 'no live voice key', keys: ['OPENAI_API_KEY', 'GEMINI_API_KEY'] });
    if (typeof sdp !== 'string' || !sdp.includes('v=0')) return res.status(400).json({ error: 'sdp offer required' });
    const t0 = Date.now();
    try {
      noteWhere(where);
      const day = await dayContext({ tz: typeof where.tz === 'string' ? where.tz : '', city: typeof where.city === 'string' ? where.city.slice(0, 60) : '' });
      const opener = { heard: String(heard || '').slice(0, 600), say: String(say || '').slice(0, 800) };
      const out = provider === 'gemini' ? await geminiAnswer({ sdp, name, day, opener }) : await openaiAnswer({ sdp, name, day, opener });
      console.log(`[voice] ${provider} session ${out.id} in ${Date.now() - t0} ms`);
      voiceStatus.lastOk = Date.now();
      res.json(out);
    } catch (e) {
      console.error('[voice] session failed', e.status || '', e.message);
      noteError('server ' + (e.status || ''), e.message);
      res.status(502).json({ error: e.message, provider });
    }
  });

  // A request the voice handed over: Jarvis's brain does it, streaming panels and the result back.
  app.post('/api/voice/ask', auth, async (req, res) => {
    const { text, sessionId, name, context, where } = req.body || {};
    if (!text || typeof text !== 'string') return res.status(400).json({ error: 'text required' });
    res.set({ 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
    res.flushHeaders();
    const send = obj => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(obj)}\n\n`) };
    // Long tool runs (web search, maps) can leave the stream quiet for many seconds: keep proxies from dropping it.
    const ping = setInterval(() => { if (!res.writableEnded) res.write(': ping\n\n') }, 5000);
    try {
      await converse({
        sessionId: 'web:' + String(sessionId || 'default').slice(0, 64), text: text.slice(0, 2000), channel: 'web', live: true, name,
        context: typeof context === 'string' ? context.slice(-1500) : '', where: where && typeof where === 'object' ? where : {},
        onSentence: t => send({ type: 'say', text: t }),
        onTier: t => send({ type: 'tier', ...t }),
        onEvent: e => send(e),
        onDisplay: (tool, input) => send({ type: 'show', tool, input }),
      });
    } catch (e) {
      console.error('[voice] brain failed', e);
      noteError('brain ' + (e.status || ''), e.message || e);
      send({ type: 'say', text: 'My brain hit a problem with that just now. ' + (e.status === 401 ? 'The server key was rejected.' : 'Please ask again.') });
    }
    clearInterval(ping);
    send({ type: 'done' });
    res.end();
  });

  // Several screens may be open when Jarvis speaks up by himself: the first to claim it does the talking.
  const claims = new Map();
  app.post('/api/voice/claim', auth, (req, res) => {
    const key = String(req.body?.key || '').slice(0, 80), now = Date.now();
    for (const [k, t] of claims) if (now - t > 10 * 60e3) claims.delete(k);
    if (!key || claims.has(key)) return res.json({ ok: false });
    claims.set(key, now); res.json({ ok: true });
  });

  // The device reports why a live conversation failed or ended early (microphone, connection, provider events).
  app.post('/api/voice/error', auth, (req, res) => { noteError('device', String(req.body?.error || '').slice(0, 300)); console.warn('[voice] device:', voiceStatus.lastError); res.json({ ok: true }) });

  // What was said, so the next conversation (and the initiative loop) knows.
  app.post('/api/voice/turns', auth, (req, res) => res.json({ saved: saveTurns(req.body?.turns) }));
}
