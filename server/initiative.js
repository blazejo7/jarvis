// Jarvis's own initiative: wake-up alarms that escalate until you're up, and a background loop that
// decides by itself when to check in, ask you something, or brief you. Runs on the server, so it works
// with every device closed. Delivery: live to any open Jarvis screen, phone push notifications,
// Telegram, and a phone call when it matters (once Twilio is set up).
import * as webpush from 'web-push';
import { kv, facts, recent, logEvent } from './memory.js';
import { askTier, compose } from './brain.js';
import { digest as peopleDigest } from './people.js';
import { registerTools, setNotifier, getWeather } from './tools.js';
import { sendTelegram } from './telegram.js';
import { canCallMe as phoneReady, callMe } from './phone.js';
import { buildBrief, briefDay } from './brief.js';
import { localTz, localCity, tzFor } from './here.js';

const TZ = () => localTz();
const MIN = 60000;
const uid = () => Math.random().toString(36).slice(2, 10);

/* ---------- time zone maths (no libraries) ---------- */
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
function parts(ms, tz = TZ()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short' }).formatToParts(ms).map(x => [x.type, x.value]));
  return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour, mi: +p.minute, wd: DAYS.indexOf(p.weekday.toLowerCase().slice(0, 3)) };
}
function zoned(y, mo, d, h, mi, tz = TZ()) {
  const want = Date.UTC(y, mo - 1, d, h, mi);
  let t = want;
  for (let i = 0; i < 3; i++) { const p = parts(t, tz); t -= Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi) - want }
  return t;
}
const hm = s => { const m = String(s).match(/^(\d{1,2}):(\d{2})$/); return m && +m[1] < 24 && +m[2] < 60 ? [+m[1], +m[2]] : null };
const fmt = (ms, tz = TZ()) => new Date(ms).toLocaleString('en-GB', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const nowHM = () => { const p = parts(Date.now()); return p.h * 60 + p.mi };
const toMin = s => { const v = hm(s); return v ? v[0] * 60 + v[1] : 0 };

// An alarm keeps the zone it was set in ("7am" meant 7am where he was), else follows the current one.
export function nextFire(a, from = Date.now()) {
  const tz = a.tz || TZ();
  const [h, mi] = hm(a.time) || [7, 0];
  if (a.date) { const [y, mo, d] = a.date.split('-').map(Number); const t = zoned(y, mo, d, h, mi, tz); return t > from ? t : null }
  const p = parts(from, tz);
  for (let k = 0; k < 9; k++) {
    const day = new Date(Date.UTC(p.y, p.mo - 1, p.d + k));
    const t = zoned(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), h, mi, tz);
    if (t <= from) continue;
    const wd = parts(t, tz).wd;
    if (a.repeat === 'weekdays' && (wd === 0 || wd === 6)) continue;
    if (a.repeat === 'weekends' && wd > 0 && wd < 6) continue;
    return t;
  }
  return null;
}

/* ---------- live channel to open Jarvis screens ---------- */
const clients = new Set();
export const liveScreens = () => clients.size;
export function broadcast(evt) { const line = `data: ${JSON.stringify(evt)}\n\n`; for (const res of clients) { try { res.write(line) } catch {} } }

/* ---------- phone push notifications (Web Push, free, no account) ---------- */
function vapid() {
  let v = kv.get('vapid');
  if (!v) { v = webpush.generateVAPIDKeys(); kv.set('vapid', v) }
  const site = process.env.PUBLIC_URL || (process.env.RAILWAY_PUBLIC_DOMAIN ? 'https://' + process.env.RAILWAY_PUBLIC_DOMAIN : 'https://blazejo7.github.io/jarvis/');
  webpush.setVapidDetails(site, v.publicKey, v.privateKey);
  return v;
}
async function push(payload) {
  const subs = kv.get('pushSubs') || [];
  if (!subs.length) return 0;
  vapid();
  let ok = 0; const keep = [];
  await Promise.all(subs.map(async s => {
    try { await webpush.sendNotification(s, JSON.stringify(payload), { TTL: 600, urgency: payload.kind === 'alarm' ? 'high' : 'normal' }); ok++; keep.push(s) }
    catch (e) { if (![404, 410].includes(e.statusCode)) keep.push(s) }
  }));
  if (keep.length !== subs.length) kv.set('pushSubs', keep);
  return ok;
}

/**
 * Send something Jarvis decided to say by itself. Always: open screens + push. Telegram when no screen is
 * open, or for alarms and reminders. A phone call only when urgent and nothing else reached you.
 */
export async function deliver({ kind = 'update', text, title, urgent = false, id, screen = true }) {
  const sent = [];
  const evt = { type: 'initiative', kind, text, title: title || ({ question: 'JARVIS ASKS', update: 'UPDATE', reminder: 'REMINDER', briefing: 'BRIEFING', alarm: 'WAKE UP' }[kind] || 'JARVIS'), id, at: Date.now() };
  if (kind !== 'alarm' && screen) broadcast(evt);
  if (clients.size) sent.push('screen');
  if (await push(evt).catch(() => 0)) sent.push('push');
  if (!clients.size || ['alarm', 'reminder'].includes(kind) || urgent) { try { if (await sendTelegram(`${kind === 'alarm' ? '⏰ ' : ''}${text}`)) sent.push('telegram') } catch {} }
  if (urgent && !sent.length && phoneReady()) { try { await callMe(text); sent.push('call') } catch {} }
  if (kind !== 'alarm') { kv.set('lastProactive', { text, kind, at: Date.now() }); logEvent('initiative', `jarvis (${kind}, unprompted): ${text}`) }
  return sent;
}

/* ---------- alarms ---------- */
const alarms = () => kv.get('alarms') || [];
const saveAlarms = list => { kv.set('alarms', list); broadcast({ type: 'alarms', alarms: publicAlarms() }) };
export const publicAlarms = () => alarms().filter(a => a.next || a.ringing).sort((a, b) => (a.next || 0) - (b.next || 0)).map(a => ({ id: a.id, time: a.time, repeat: a.repeat, label: a.label, next: a.next, at: a.next ? fmt(a.next, a.tz) : null, ringing: !!a.ringing }));

export function addAlarm({ time, date = '', repeat = 'once', label = '' }, tz = '') {
  time = String(time || '').trim().replace(/^(\d{1,2})[.h](\d{2})$/, '$1:$2'); // "7.30" / "7h30" from speech
  if (!hm(time)) return { error: 'time must be HH:MM, 24 hour' };
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: 'date must be YYYY-MM-DD' };
  const a = { id: uid(), time: time.padStart(5, '0'), date: date || '', repeat: ['daily', 'weekdays', 'weekends'].includes(repeat) ? repeat : 'once', label: String(label || '').slice(0, 120), ...(tz ? { tz } : {}) };
  a.next = nextFire(a);
  if (!a.next) return { error: 'that time has already passed' };
  saveAlarms([...alarms(), a]);
  logEvent('alarm', `set ${a.time} ${a.repeat}${a.label ? ' ' + a.label : ''}`);
  const mins = Math.round((a.next - Date.now()) / MIN);
  return { set: true, id: a.id, rings: fmt(a.next, a.tz), in: mins < 60 ? `${mins} minutes` : `${Math.floor(mins / 60)} hours ${mins % 60} minutes`, repeat: a.repeat, channels: channels() };
}
export function cancelAlarms(match = 'all') {
  const m = String(match).toLowerCase().trim(), before = alarms();
  const keep = m === 'all' || !m ? [] : before.filter(a => !(a.id === m || a.time === m.padStart(5, '0') || (a.label && a.label.toLowerCase().includes(m))));
  saveAlarms(keep);
  return { cancelled: before.length - keep.length, left: keep.length };
}
const channels = () => ({ screens_open: clients.size, phones_with_push: (kv.get('pushSubs') || []).length, telegram: !!kv.get('telegramChat') && !!process.env.TELEGRAM_BOT_TOKEN, phone_call: phoneReady() });

function ring(a, stage) {
  const text = stage === 0
    ? `Wake up${a.label ? ': ' + a.label : ''}. It's ${a.time}.`
    : `Still ringing. It's ${new Date().toLocaleTimeString('en-GB', { timeZone: TZ(), hour: '2-digit', minute: '2-digit' })}, time to get up${a.label ? ': ' + a.label : ''}.`;
  broadcast({ type: 'alarm', id: a.id, time: a.time, label: a.label, stage, text });
  deliver({ kind: 'alarm', text, id: a.id }).catch(() => {});
  if (stage >= 1 && phoneReady() && process.env.MY_PHONE_NUMBER) callMe(`Good morning. This is your ${a.time} wake-up call${a.label ? ' for ' + a.label : ''}. Time to get up.`).catch(e => console.error('alarm call failed', e.message));
}

export function tickAlarms() {
  const now = Date.now(); let changed = false;
  const list = alarms().map(a => {
    if (!a.ringing && a.next && a.next <= now) { a.ringing = now; a.stage = 0; ring(a, 0); changed = true }
    else if (a.ringing) {
      const t = now - a.ringing;
      // escalate: 90s, 4 min, 8 min, then give up after 15 min
      const stage = t > 15 * MIN ? 9 : t > 8 * MIN ? 3 : t > 4 * MIN ? 2 : t > 1.5 * MIN ? 1 : 0;
      if (stage === 9) { finish(a, 'missed'); changed = true }
      else if (stage > a.stage) { a.stage = stage; ring(a, stage); changed = true }
    }
    return a;
  }).filter(a => a.next || a.ringing);
  if (changed) saveAlarms(list);
}
function finish(a, how) {
  a.ringing = 0; a.stage = 0;
  a.next = a.repeat === 'once' ? null : nextFire(a, Date.now() + MIN);
  broadcast({ type: 'alarm-off', id: a.id, how });
  logEvent('alarm', `${a.time} ${how}`);
}

export async function ackAlarm(id, action = 'stop', minutes = 9) {
  const list = alarms(), a = list.find(x => x.id === id) || list.find(x => x.ringing);
  if (!a) return { ok: false, error: 'no such alarm' };
  if (action === 'snooze') {
    a.ringing = 0; a.stage = 0; a.next = Date.now() + Math.max(1, Math.min(60, +minutes || 9)) * MIN;
    saveAlarms(list); broadcast({ type: 'alarm-off', id: a.id, how: 'snooze' });
    return { ok: true, snoozed: true, rings: fmt(a.next) };
  }
  finish(a, 'stopped'); saveAlarms(list);
  const st = state(); st.wokeAt = Date.now(); st.day = today(); saveState(st);
  // the moment you stop the alarm, Jarvis briefs you (mornings only)
  const b = settings().brief && parts(Date.now()).h < 13 ? await morningBriefing().catch(() => null) : null;
  return { ok: true, stopped: true, say: b?.brief ? null : b?.text, brief: b?.brief || null };
}

/* ---------- initiative: check-ins, questions, briefings ---------- */
// Szymon (2026-12-17): no briefings or chat out of nowhere. Morning brief and evening wrap only if he turns them on;
// otherwise Jarvis speaks up only for things that are genuinely time-sensitive.
const DEFAULTS = { on: true, quietFrom: '22:30', quietTo: '07:30', perDay: 3, minGap: 120, city: '', evening: '21:30', brief: false, wrap: false };
export const settings = () => ({ ...DEFAULTS, ...(kv.get('initiative') || {}) });
const today = () => { const p = parts(Date.now()); return `${p.y}-${p.mo}-${p.d}` };
function state() { const s = kv.get('initiativeState') || {}; return s.day === today() ? s : { day: today(), count: 0, last: s.last || 0, sent: (s.sent || []).slice(-12), briefed: false, evening: false } }
const saveState = s => kv.set('initiativeState', s);
function quiet(s = settings()) { const n = nowHM(), a = toMin(s.quietFrom), b = toMin(s.quietTo); return a > b ? n >= a || n < b : n >= a && n < b }

async function weatherLine(city) {
  if (!city) return '';
  try { const w = await getWeather(city); if (w.error) return ''; const d = w.next_days[0]; return `Weather in ${w.place}: ${Math.round(w.now.temp_c)}°C, ${w.now.sky}; today ${Math.round(d.min_c)} to ${Math.round(d.max_c)}°C, ${d.rain_pct}% chance of rain.` } catch { return '' }
}
const upcoming = () => {
  const al = publicAlarms().slice(0, 5).map(a => `alarm ${a.at}${a.label ? ' (' + a.label + ')' : ''}`);
  const rem = (kv.get('reminders') || []).slice(0, 8).map(r => `reminder ${fmt(r.due)}: ${r.text}`);
  return [...al, ...rem].join('\n') || 'nothing scheduled';
};

export async function morningBriefing() {
  const s = settings(), st = state();
  st.briefed = true; saveState(st);
  // The full animated brief (server/brief.js) plays on every open screen; phones and Telegram get the words.
  const brief = await buildBrief({ fresh: true, city: s.city || undefined }).catch(e => { console.error('brief failed', e.message); return null });
  let text = brief?.say;
  if (!text) text = await compose(`Give the user their wake-up briefing, spoken, under 60 words, warm and sharp like Jarvis. Include the day and date, ${s.city ? 'the weather, ' : ''}what is scheduled today, and one useful thing from what you know about them.
${await weatherLine(s.city)}
Scheduled: ${upcoming()}
What you know about them: ${facts().slice(-30).join('; ') || 'not much yet'}`);
  if (brief) broadcast({ type: 'brief', brief });
  await deliver({ kind: 'briefing', text, title: 'MORNING BRIEF', screen: !brief });
  return { text, brief };
}

const CURIOUS = ['their usual wake-up time and whether to set a daily alarm', 'their home city (for weather)', 'what they are working on this week', 'the people they deal with most (business partner, accountant, suppliers)', 'what a great day looks like for them', 'habits they want to keep (gym, reading, sleep)', 'upcoming trips, deadlines or bills'];

/** Ask the model whether Jarvis should say something right now. Returns {act, kind, text}. */
const hhmm = ms => new Date(ms).toLocaleTimeString('en-GB', { timeZone: TZ(), hour: '2-digit', minute: '2-digit' });
async function todayLine() {
  const d = await Promise.race([briefDay().catch(() => null), new Promise(r => setTimeout(() => r(null), 4000))]);
  if (!d) return 'unknown';
  const left = d.items.filter(x => x.start >= Date.now() - 30 * MIN).map(x => `${x.allDay ? 'all day' : hhmm(x.start)} ${x.title}`);
  const tasks = d.tasks.map(t => `${t.title}${t.overdue ? ' (overdue)' : ''}`);
  return [left.length ? left.join('; ') : d.calendar ? 'nothing else in the calendar' : 'calendar not connected', tasks.length ? 'tasks due: ' + tasks.join('; ') : ''].filter(Boolean).join('. ');
}

export async function decide(force = false) {
  const s = settings(), st = state();
  const sys = `You are the initiative of Jarvis, a personal AI assistant. Every few minutes you decide whether Jarvis should speak up unprompted. The user dislikes being interrupted: act ONLY when something is genuinely time-sensitive right now, such as something scheduled soon that needs preparing or leaving for, a deadline or payment due today, or something they promised someone that is now due. Never brief them, never make small talk, never check in just to check in, never ask questions to get to know them. When in doubt, act: false. Reply with ONLY a JSON object: {"act": true|false, "kind": "question"|"update"|"nudge", "text": "what Jarvis says, max 2 sentences, spoken style"}.`;
  const ctx = `Local time: ${new Date().toLocaleString('en-GB', { timeZone: TZ(), dateStyle: 'full', timeStyle: 'short' })}.
${force ? 'The user asked you to check in now, so act: true.' : `Unprompted messages sent today: ${st.count} of ${s.perDay}.`}
Already sent today: ${st.sent.filter(x => x.day === today()).map(x => '"' + x.text + '"').join(' ') || 'none'}
Scheduled: ${upcoming()}
Today (calendar and tasks): ${await todayLine()}
Known facts about the user: ${facts().slice(-40).join('; ') || 'almost nothing yet'}
People and things in their life (bring one up if something is owed, promised or due): ${peopleDigest(10) || 'none yet'}
Recent activity (oldest first):
${recent(18).map(e => `${e.at.slice(11, 16)} ${e.kind}: ${e.text.slice(0, 160)}`).join('\n')}`;
  const raw = await askTier('free', { system: sys, messages: [{ role: 'user', content: ctx }], maxTokens: 300 });
  const m = raw.match(/\{[\s\S]*\}/);
  try { const j = JSON.parse(m ? m[0] : raw); return { act: !!j.act && !!j.text, kind: ['question', 'update', 'nudge'].includes(j.kind) ? j.kind : 'update', text: String(j.text || '').trim().slice(0, 400) } }
  catch { return { act: false } }
}

let busy = false;
export async function initiativeTick(force = false) {
  if (busy) return null; busy = true;
  try {
    const s = settings(), st = state(), now = Date.now();
    if (!force && (!s.on || quiet(s))) return null;
    // morning briefing on the first waking tick if no alarm already did it
    if (!force && s.brief && !st.briefed && nowHM() >= toMin(s.quietTo) && nowHM() < 13 * 60) { await morningBriefing(); return 'briefing' }
    if (!force && s.wrap && !st.evening && nowHM() >= toMin(s.evening)) {
      st.evening = true; saveState(st);
      const text = await compose(`It's evening. In under 35 words, check in with the user like Jarvis: ${publicAlarms().length ? 'mention their next alarm (' + publicAlarms()[0].at + ')' : 'offer to set a wake-up alarm for tomorrow'}, and ask if there is anything to remember or prepare for tomorrow. Scheduled: ${upcoming()}`);
      await deliver({ kind: 'question', text }); return 'evening';
    }
    if (!force) {
      if (st.count >= s.perDay || now - (st.last || 0) < s.minGap * MIN) return null;
      const last = recent(1)[0]; if (last && now - Date.parse(last.at) < 8 * MIN && last.kind !== 'initiative') return null; // you're mid-conversation
    }
    const d = await decide(force);
    if (!d.act) return null;
    st.count++; st.last = now; st.sent = [...st.sent, { day: today(), text: d.text }].slice(-12); saveState(st);
    await deliver({ kind: d.kind, text: d.text });
    return d;
  } catch (e) { console.error('initiative failed', e.message); return null }
  finally { busy = false }
}

/* ---------- heads-up shortly before anything in the calendar ---------- */
// Not counted against the daily check-in limit: it's what an assistant who knows your day would do.
export async function headsUp(now = Date.now(), day) {
  const s = settings();
  if (!s.on || quiet(s)) return null;
  if (day === undefined) day = await briefDay(now).catch(() => null);
  const lead = (+s.lead || 15) * MIN;
  const seen = Object.fromEntries(Object.entries(kv.get('headsUp') || {}).filter(([, t]) => now - t < 36 * 3600e3));
  const x = (day?.items || []).find(i => i.kind === 'event' && !i.allDay && i.start > now && i.start - now <= lead && !seen[i.title + '@' + i.start]);
  if (!x) return null;
  seen[x.title + '@' + x.start] = now; kv.set('headsUp', seen);
  const mins = Math.max(1, Math.round((x.start - now) / MIN));
  const text = `Heads up: ${x.title}${x.location ? ' at ' + x.location : ''} starts in ${mins} minute${mins === 1 ? '' : 's'}, at ${hhmm(x.start)}.`;
  await deliver({ kind: 'nudge', text, title: 'COMING UP' });
  return { title: x.title, start: x.start, text };
}

/* ---------- HTTP ---------- */
export function mountInitiative(app, auth) {
  app.get('/api/live', auth, (req, res) => {
    res.set({ 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive', 'x-accel-buffering': 'no' });
    res.flushHeaders();
    clients.add(res);
    res.write(`data: ${JSON.stringify({ type: 'hello', alarms: publicAlarms(), settings: settings() })}\n\n`);
    for (const a of alarms().filter(x => x.ringing)) res.write(`data: ${JSON.stringify({ type: 'alarm', id: a.id, time: a.time, label: a.label, stage: a.stage, text: `Wake up. It's ${a.time}.` })}\n\n`);
    const hb = setInterval(() => res.write(': ping\n\n'), 25000);
    req.on('close', () => { clearInterval(hb); clients.delete(res) });
  });
  app.get('/api/alarms', auth, (req, res) => res.json({ alarms: publicAlarms(), channels: channels() }));
  app.post('/api/alarms', auth, (req, res) => { const r = addAlarm(req.body || {}); res.status(r.error ? 400 : 200).json(r) });
  app.delete('/api/alarms/:id', auth, (req, res) => res.json(cancelAlarms(req.params.id)));
  app.post('/api/alarms/:id/ack', auth, async (req, res) => res.json(await ackAlarm(req.params.id, req.body?.action, req.body?.minutes)));
  app.get('/api/initiative', auth, (req, res) => res.json({ settings: settings(), today: state() }));
  app.post('/api/initiative', auth, (req, res) => res.json({ settings: saveSettings(req.body || {}) }));
  app.post('/api/initiative/now', auth, async (req, res) => res.json({ result: await initiativeTick(true) }));
  app.get('/api/push/key', auth, (req, res) => res.json({ key: vapid().publicKey }));
  app.post('/api/push/subscribe', auth, (req, res) => {
    const s = req.body; if (!s?.endpoint || !s?.keys?.p256dh) return res.status(400).json({ error: 'bad subscription' });
    kv.set('pushSubs', [...(kv.get('pushSubs') || []).filter(x => x.endpoint !== s.endpoint), { endpoint: s.endpoint, keys: s.keys }].slice(-10));
    res.json({ ok: true, devices: kv.get('pushSubs').length });
  });
  app.post('/api/push/test', auth, async (req, res) => res.json({ sent: await push({ type: 'initiative', kind: 'update', title: 'JARVIS', text: 'Notifications are working, sir.' }) }));
}
function saveSettings(b) {
  const s = settings();
  if (typeof b.on === 'boolean') s.on = b.on;
  for (const k of ['quietFrom', 'quietTo', 'evening']) if (hm(b[k])) s[k] = b[k];
  if (Number.isFinite(+b.perDay) && b.perDay !== '' && +b.perDay >= 0) s.perDay = Math.min(20, Math.round(+b.perDay));
  if (Number.isFinite(+b.minGap) && +b.minGap >= 15) s.minGap = Math.min(600, Math.round(+b.minGap));
  for (const k of ['brief', 'wrap']) if (typeof b[k] === 'boolean') s[k] = b[k];
  if (typeof b.city === 'string' && b.city.trim()) s.city = b.city.trim().slice(0, 80);
  kv.set('initiative', s); broadcast({ type: 'settings', settings: s });
  return s;
}

/* ---------- brain tools (voice, chat, phone, Telegram) ---------- */
const obj = (props) => ({ type: 'object', properties: props, required: Object.keys(props), additionalProperties: false });
registerTools([
  {
    name: 'set_alarm', strict: true,
    description: 'Set a wake-up alarm (or any alarm at a clock time). It rings loudly on every open Jarvis screen, pushes to the phone, messages Telegram and, if not stopped, phones the user. Use for "wake me up at 7", "alarm for 6:30 every weekday". time is 24h HH:MM local time; date YYYY-MM-DD or "" for the next occurrence; repeat once|daily|weekdays|weekends; label may be "".',
    input_schema: obj({ time: { type: 'string' }, date: { type: 'string' }, repeat: { type: 'string', enum: ['once', 'daily', 'weekdays', 'weekends'] }, label: { type: 'string' } }),
    run: (i, ctx = {}) => addAlarm(i, tzFor(ctx)),
  },
  { name: 'list_alarms', strict: true, description: 'List upcoming alarms.', input_schema: obj({}), run: () => publicAlarms() },
  { name: 'cancel_alarm', strict: true, description: 'Cancel alarms. match is "all", a time like "07:00", or words from the label.', input_schema: obj({ match: { type: 'string' } }), run: i => cancelAlarms(i.match) },
  {
    name: 'checkin_settings', strict: true,
    description: 'Change how Jarvis checks in by itself: on (true/false), per_day (max unprompted messages a day, -1 to keep), quiet_from / quiet_to (HH:MM, "" to keep), city for weather in briefings ("" to keep), morning_brief / evening_wrap ("on", "off" or "" to keep; both off unless the user asks). Use for "stop checking in", "don\'t message me after 10pm", "I live in London", "brief me every morning".',
    input_schema: obj({ on: { type: 'boolean' }, per_day: { type: 'number' }, quiet_from: { type: 'string' }, quiet_to: { type: 'string' }, city: { type: 'string' }, morning_brief: { type: 'string', enum: ['on', 'off', ''] }, evening_wrap: { type: 'string', enum: ['on', 'off', ''] } }),
    run: i => saveSettings({ on: i.on, perDay: i.per_day >= 0 ? i.per_day : undefined, quietFrom: i.quiet_from, quietTo: i.quiet_to, city: i.city, brief: i.morning_brief ? i.morning_brief === 'on' : undefined, wrap: i.evening_wrap ? i.evening_wrap === 'on' : undefined }),
  },
]);

export function startInitiative() {
  setNotifier(async text => (await deliver({ kind: 'reminder', text: text.replace(/^Reminder:\s*/, ''), urgent: true })).length > 0);
  setInterval(tickAlarms, 5000);
  setTimeout(() => { initiativeTick(); setInterval(() => initiativeTick(), 10 * MIN) }, 2 * MIN);
  setInterval(() => headsUp().catch(e => console.error('heads-up failed', e.message)), 2 * MIN);
}
