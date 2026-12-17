// Everyday timers, kept by the server so every screen (and the phone) agrees: "set a timer for 10 minutes",
// "pasta timer 8 minutes", "how long left", "add 5 minutes", "cancel the timer". Timers live in kv with their end
// time; a checker started on import rings them through deliver() even when no screen is open.
// (skills/live.js keeps its own offline client timer; this is the brain path.)
import { registerTools } from '../tools.js';
import { kv } from '../memory.js';

const KEY = 'timers', MAX_MS = 24 * 3600e3;
const all = () => kv.get(KEY) || [];
const save = l => kv.set(KEY, l);
const norm = s => String(s || '').toLowerCase().replace(/\btimers?\b/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

const spokenDur = ms => {
  const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
  const p = []; if (h) p.push(`${h} hour${h > 1 ? 's' : ''}`); if (m) p.push(`${m} minute${m > 1 ? 's' : ''}`);
  if (sec && (!h && m < 5)) p.push(`${sec} second${sec > 1 ? 's' : ''}`);
  return p.length ? p.join(' and ').replace(' and ', p.length > 2 ? ', ' : ' and ') : 'less than a second';
};
const named = t => /timer$/i.test(t.label) ? t.label : `${t.label} timer`;

export function timerSpec(list = all(), now = Date.now()) {
  return { type: 'timer', id: 'timer', kind: 'timer', title: list.length > 1 ? `${list.length} timers` : 'Timer', ttl: 0, now, timers: list.map(({ id, label, end, total }) => ({ id, label, end, total })) };
}

/** Start a timer. minutes and seconds add up; label defaults to its length ("10 minute"). */
export function startTimer({ minutes = 0, seconds = 0, label = '' } = {}, now = Date.now()) {
  const ms = Math.round(((+minutes || 0) * 60 + (+seconds || 0)) * 1000);
  if (!(ms > 0)) return { error: 'how long should the timer be?' };
  if (ms > MAX_MS) return { error: 'timers go up to 24 hours; use a reminder for longer' };
  let name = String(label || '').replace(/\btimer\b/ig, '').trim().slice(0, 40);
  if (!name) name = spokenDur(ms).replace(/ (minute|second|hour)s\b/g, ' $1').replace(' and ', ' ');
  const t = { id: now.toString(36) + Math.random().toString(36).slice(2, 5), label: name, end: now + ms, total: ms, created: now };
  const list = all().filter(x => x.end > now); list.push(t); list.sort((a, b) => a.end - b.end); save(list);
  return { say: `${cap(named(t))} set for ${spokenDur(ms)}.`, timer: { label: t.label, ends_in: spokenDur(ms) }, running: list.length, show: timerSpec(list, now) };
}
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

// Which timer did he mean? Label match first; otherwise the one ending soonest.
function pick(list, label) {
  const l = norm(label); if (!l || !list.length) return list[0] || null;
  return list.find(t => norm(t.label) === l) || list.find(t => norm(t.label).includes(l) || l.includes(norm(t.label))) || list.find(t => l.split(' ').some(w => w.length > 2 && norm(t.label).includes(w))) || null;
}

/** cancel | add | status. label 'all' cancels everything. */
export function timerControl({ action = 'status', label = '', minutes = 0 } = {}, now = Date.now()) {
  let list = all().filter(t => t.end > now);
  if (!list.length) return { say: 'No timers running.', running: 0, show: timerSpec([], now) };
  if (action === 'cancel') {
    const everything = /^(all|every|everything|all timers)$/i.test(String(label).trim()) || (!label && list.length === 1);
    const gone = everything ? list : [pick(list, label)].filter(Boolean);
    if (!gone.length) return { say: `I can't find a ${label} timer.`, running: list.length, show: timerSpec(list, now) };
    list = list.filter(t => !gone.includes(t)); save(list);
    return { say: gone.length > 1 ? 'All timers cancelled.' : `${cap(named(gone[0]))} cancelled.${list.length ? ` ${list.length} still running.` : ''}`, running: list.length, show: timerSpec(list, now) };
  }
  if (action === 'add') {
    const t = pick(list, label); const ms = Math.round((+minutes || 0) * 60e3);
    if (!t) return { say: `I can't find a ${label} timer.`, show: timerSpec(list, now) };
    if (!ms) return { error: 'how many minutes should I add?' };
    t.end = Math.max(now + 1000, t.end + ms); t.total = Math.max(t.total + ms, t.end - now); save(list.sort((a, b) => a.end - b.end));
    return { say: `${ms > 0 ? 'Added' : 'Took off'} ${spokenDur(Math.abs(ms))}. ${spokenDur(t.end - now)} left on the ${named(t)}.`.replace(/^\w|\. \w/g, c => c.toUpperCase()), show: timerSpec(list, now) };
  }
  const want = label ? pick(list, label) : null, shown = want ? [want] : list;
  const say = shown.length === 1 ? `${cap(spokenDur(shown[0].end - now))} left on the ${named(shown[0])}.` : shown.map(t => `${spokenDur(t.end - now)} on the ${named(t)}`).join(', ').replace(/^\w/, c => c.toUpperCase()) + '.';
  return { say, timers: shown.map(t => ({ label: t.label, left: spokenDur(t.end - now) })), show: timerSpec(list, now) };
}

/** Ring every timer that has run out. send defaults to initiative's deliver (imported lazily: no cycle). */
export async function tickTimers(now = Date.now(), send) {
  const list = all(); if (!list.length) return [];
  const done = list.filter(t => t.end <= now); if (!done.length) return [];
  save(list.filter(t => t.end > now));
  if (!send) ({ deliver: send } = await import('../initiative.js'));
  for (const t of done) { try { await send({ text: `${cap(t.label)} timer's done`.replace(/timer timer/i, 'timer'), title: 'Timer', urgent: true, id: 'timer-' + t.id }) } catch (e) { console.error('[timer] deliver failed', e.message) } }
  return done;
}
if (process.env.NODE_ENV !== 'test') {
  let busy = false;
  setInterval(() => { if (busy || !all().length) return; busy = true; tickTimers().catch(e => console.error('[timer]', e.message)).finally(() => { busy = false }) }, 1000).unref();
}

registerTools([
  {
    name: 'start_timer',
    description: 'Start a countdown timer shown on every screen: "set a timer for 10 minutes", "pasta timer 8 minutes", "timer 90 seconds".',
    input_schema: { type: 'object', properties: { minutes: { type: 'number' }, seconds: { type: 'number' }, label: { type: 'string', description: 'What it is for, e.g. pasta; empty if not said' } }, required: [] },
    run: input => startTimer(input || {}),
  },
  {
    name: 'timer_control',
    description: 'Running timers: "how long left" (status), "cancel the timer" / "cancel the pasta timer" (cancel; label all for every one), "add 5 minutes" (add).',
    input_schema: { type: 'object', properties: { action: { type: 'string', enum: ['status', 'cancel', 'add'] }, label: { type: 'string' }, minutes: { type: 'number', description: 'For add' } }, required: ['action'] },
    run: input => timerControl(input || {}),
  },
]);

// Panel voice follow-ups and the panel's resync poll.
export function mount(app, auth) {
  app.post('/api/everyday/timer', auth, (req, res) => {
    const b = req.body || {};
    try { res.json(b.op === 'start' ? startTimer(b) : timerControl(b)) } catch (e) { res.status(500).json({ error: e.message }) }
  });
}
