// Important dates: bills and subscriptions ("my Netflix renews on the 5th, £10.99"), renewals (car insurance, MOT,
// passport expiry, domains), birthdays and anniversaries, deadlines. Kept in kv ('dates'); the next occurrence of
// each is computed fresh against today where he is. Each date gets one 09:00 alarm N days before its next
// occurrence; a daily tick (and startup) re-arms repeating dates once an occurrence has passed.
// The Thai visa lives in visa.js, not here.
import { registerTools } from '../tools.js';
import { kv } from '../memory.js';
import { tzFor, localTz } from '../here.js';
import { fxRates, normCurrency } from './spending.js';

const KEY = 'dates', DAY = 86400e3, HOME = 'GBP';
export const KINDS = ['bill', 'birthday', 'renewal', 'deadline', 'other'];
const REMIND = { bill: 3, birthday: 7, renewal: 30, deadline: 7, other: 3 };
const MONTHS = ['jan(?:uary)?', 'feb(?:ruary)?', 'mar(?:ch)?', 'apr(?:il)?', 'may', 'june?', 'july?', 'aug(?:ust)?', 'sep(?:t|tember)?', 'oct(?:ober)?', 'nov(?:ember)?', 'dec(?:ember)?'];
const WD = ['sun(?:day)?', 'mon(?:day)?', 'tue(?:s|sday)?', 'wed(?:nesday)?', 'thu(?:rs|rsday)?', 'fri(?:day)?', 'sat(?:urday)?'];

const todayUTC = (tz = localTz()) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(Date.now()).map(x => [x.type, x.value])); return Date.UTC(+p.year, p.month - 1, +p.day) };
const iso = ms => new Date(ms).toISOString().slice(0, 10);
const nice = (ms, today = todayUTC()) => new Date(ms).toLocaleDateString('en-GB', ms - today > 300 * DAY || ms < today - 30 * DAY ? { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' } : { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'long' });
const dim = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
const clampDay = (y, m, d) => Date.UTC(y, m, Math.min(d, dim(y, m)));
const ord = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const norm = s => String(s || '').toLowerCase().replace(/['’]s\b/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Read what he said about a date. Returns { ms, dom?, wd?, hasYear } or null.
 * "2026-01-05", "5", "the 5th", "3 March", "March 3rd 1960", "3/3", "June 2029", "every Friday".
 */
export function parseWhen(s, today = todayUTC()) {
  s = String(s ?? '').trim().toLowerCase(); if (!s) return null;
  const ty = new Date(today).getUTCFullYear(), tm = new Date(today).getUTCMonth();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return { ms: Date.UTC(+m[1], m[2] - 1, +m[3]), hasYear: true };
  m = s.match(/^(\d{4})-(\d{1,2})$/); if (m) return { ms: Date.UTC(+m[1], m[2] - 1, 1), hasYear: true, approx: true };
  m = s.match(/^(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?$/);
  if (m) { const y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : null; return { ms: Date.UTC(y ?? ty, m[2] - 1, +m[1]), hasYear: !!y } }
  const mi = MONTHS.findIndex(x => new RegExp(`\\b${x}\\b`).test(s));
  const dm = s.match(/\b(\d{1,2})(?:st|nd|rd|th)?\b(?!\d)/), ym = s.match(/\b(\d{4})\b/);
  if (mi >= 0) {
    const d = dm ? +dm[1] : null;
    if (ym) return { ms: Date.UTC(+ym[1], mi, d || 1), hasYear: true, approx: !d };
    return { ms: Date.UTC(ty, mi, d || 1), hasYear: false };
  }
  const wi = WD.findIndex(x => new RegExp(`\\b${x}\\b`).test(s));
  if (wi >= 0) { const k = (wi - new Date(today).getUTCDay() + 7) % 7; return { ms: today + k * DAY, wd: wi, hasYear: true } }
  if (/\btoday\b/.test(s)) return { ms: today, hasYear: true };
  if (/\btomorrow\b/.test(s)) return { ms: today + DAY, hasYear: true };
  if (dm && +dm[1] >= 1 && +dm[1] <= 31) return { ms: clampDay(ty, tm, +dm[1]), dom: +dm[1], hasYear: false };
  return null;
}

/** Next occurrence (UTC-midnight ms) on or after today; one-offs return their date even when past. */
export function nextOcc(e, today = todayUTC()) {
  const a = Date.parse(e.date + 'T00:00:00Z'); if (!isFinite(a)) return null;
  const A = new Date(a), T = new Date(today);
  switch (e.repeat) {
    case 'weekly': return a >= today ? a : a + Math.ceil((today - a) / (7 * DAY)) * 7 * DAY;
    case 'monthly': {
      const dom = e.dom || A.getUTCDate(); if (a > today) return a;
      const y = T.getUTCFullYear(), mo = T.getUTCMonth(), t = clampDay(y, mo, dom);
      return t >= today ? t : mo === 11 ? clampDay(y + 1, 0, dom) : clampDay(y, mo + 1, dom);
    }
    case 'yearly': {
      if (a > today) return a;
      let t = clampDay(T.getUTCFullYear(), A.getUTCMonth(), A.getUTCDate());
      return t >= today ? t : clampDay(T.getUTCFullYear() + 1, A.getUTCMonth(), A.getUTCDate());
    }
    default: return a;
  }
}

const KIND_RE = [
  ['birthday', /birthday|b-?day|anniversary|bday/],
  ['renewal', /renew|expir|insurance|\bmot\b|passport|licen[cs]e|domain|registration|warranty|tax disc|road tax|tv licen|membership|certificate|lease/],
  ['deadline', /deadline|\bdue\b|tax return|self.?assessment|\bvat\b|filing|submit|hand in|payroll|accounts/],
  ['bill', /netflix|spotify|disney|prime|apple|icloud|youtube|chatgpt|claude|gym|rent|mortgage|phone|mobile|broadband|internet|wifi|electric|gas|water|council|bill|subscription|sub\b|direct debit|standing order|loan|credit card|patreon|adobe|google one|dropbox|hosting/],
];
export const guessKind = (what, amount) => { const w = norm(what); for (const [k, re] of KIND_RE) if (re.test(w)) return k; return amount ? 'bill' : 'other' };
const okKind = k => KINDS.includes(String(k || '').toLowerCase()) ? String(k).toLowerCase() : '';
const okRepeat = r => { const x = String(r || '').toLowerCase(); return /month/.test(x) ? 'monthly' : /year|annual/.test(x) ? 'yearly' : /week/.test(x) ? 'weekly' : /none|once|one.?off|no/.test(x) ? 'none' : '' };

const all = () => kv.get(KEY) || [];
const save = list => kv.set(KEY, list);
const findAll = (what, list = all()) => {
  const q = norm(what); if (!q) return [];
  const exact = list.filter(e => norm(e.what) === q); if (exact.length) return exact;
  const words = q.split(' ').filter(w => w.length > 2 && !['the', 'my', 'and', 'bill', 'date'].includes(w));
  return list.filter(e => { const n = norm(e.what); return n.includes(q) || q.includes(n) || (words.length && words.every(w => n.includes(w))) });
};

/* ---------- reminders ---------- */
async function arm(e, today = todayUTC()) {
  const { addAlarm, cancelAlarms } = await import('../initiative.js');
  const n = nextOcc(e, today); if (n == null) return e;
  const target = iso(n);
  if (e.armed_for === target) return e; // already armed (or fired) for this occurrence
  if (e.alarm) cancelAlarms(e.alarm);
  const before = +e.remind_days_before >= 0 ? +e.remind_days_before : REMIND[e.kind] ?? 3;
  let at = n - before * DAY; if (at < today) at = n;
  const amt = e.amount ? ` ${spoken(e.amount, e.currency)}` : '';
  const when = at === n ? 'today' : before === 1 ? 'tomorrow' : `in ${before} days, ${nice(n)}`;
  const label = e.kind === 'birthday' ? `${e.what} ${when === 'today' ? 'is today' : when}` : `${e.what}${amt} ${e.kind === 'renewal' ? 'renews' : e.kind === 'deadline' ? 'is due' : e.kind === 'bill' ? 'goes out' : 'is'} ${when}`;
  const r = addAlarm({ time: '09:00', date: iso(at), repeat: 'once', label: label.slice(0, 120) });
  return { ...e, alarm: r.set ? r.id : null, armed_for: target, remind_on: r.set ? iso(at) : null };
}

/** Daily: make sure every date has its next reminder (repeating dates roll on once an occurrence passes). */
export async function tickDates(today = todayUTC()) {
  const list = all(); if (!list.length) return 0; let changed = 0;
  const out = [];
  for (const e of list) { const n = await arm(e, today).catch(() => e); if (n !== e) changed++; out.push(n) }
  if (changed) save(out);
  return changed;
}

/* ---------- money ---------- */
const SYM = { GBP: '£', USD: '$', EUR: '€', JPY: '¥' };
const spoken = (n, cur = HOME) => { const v = Number(n) % 1 ? Number(n).toFixed(2) : String(Number(n)); return cur === 'THB' ? `${v} baht` : SYM[cur] ? SYM[cur] + v : `${v} ${cur}` };
const PER_MONTH = { monthly: 1, weekly: 52 / 12, yearly: 1 / 12 };
async function toGbp(items) {
  const need = items.some(e => e.amount && e.currency && e.currency !== HOME);
  let rates = null; if (need) { try { rates = await fxRates() } catch { rates = null } }
  for (const e of items) if (e.amount) e.gbp = e.currency === HOME || !e.currency ? +e.amount : rates?.[e.currency] ? Math.round(e.amount / rates[e.currency] * 100) / 100 : null;
  return !need || !!rates;
}

/* ---------- views ---------- */
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const until = d => d === 0 ? 'today' : d === 1 ? 'tomorrow' : d < 14 ? `in ${d} days` : d < 60 ? `in ${Math.round(d / 7)} weeks` : `in ${Math.round(d / 30.4)} months`;
const view = (e, today) => {
  const n = nextOcc(e, today), days = Math.round((n - today) / DAY);
  const age = e.kind === 'birthday' && e.year && e.repeat === 'yearly' ? new Date(n).getUTCFullYear() - e.year : null;
  return { id: e.id, what: e.what, kind: e.kind, repeat: e.repeat, date: iso(n), nice: nice(n, today), days, amount: e.amount || null, currency: e.currency || null, remind_days_before: e.remind_days_before, remind_on: e.remind_on || null, ...(age > 0 ? { turns: age } : {}), ...(e.dom ? { dom: e.dom } : {}) };
};

export async function upcoming({ days = 45, kind = '' } = {}, { tz } = {}) {
  const today = todayUTC(tz || localTz());
  days = Math.max(1, Math.min(3660, Math.round(+days || 45))); kind = okKind(kind);
  const list = all();
  const items = list.map(e => view(e, today)).filter(v => v.days >= 0 && v.days <= days && (!kind || v.kind === kind)).sort((a, b) => a.days - b.days);
  const repeating = list.filter(e => e.amount && PER_MONTH[e.repeat] && e.kind !== 'birthday').map(e => ({ what: e.what, amount: +e.amount, currency: e.currency || HOME, repeat: e.repeat, kind: e.kind }));
  const fxOk = await toGbp([...items, ...repeating]);
  const monthly = Math.round(repeating.reduce((s, e) => s + (e.gbp || 0) * PER_MONTH[e.repeat], 0) * 100) / 100;
  const subs = repeating.filter(e => e.repeat === 'monthly');
  const due = Math.round(items.reduce((s, e) => s + (e.gbp || 0), 0) * 100) / 100;
  const out = { today: iso(today), days, kind: kind || '', count: items.length, items, monthly_total_gbp: monthly, yearly_total_gbp: Math.round(monthly * 12 * 100) / 100, monthly_count: subs.length, recurring_count: repeating.length, due_in_window_gbp: due, ...(fxOk ? {} : { fx_note: 'Some amounts are in other currencies and rates were unavailable, so totals leave them out.' }), saved_total: list.length };
  out.say = sayUpcoming(out);
  out.show = { tool: 'show_panel', input: { type: 'dates', id: 'dates', title: kind ? `${kind[0].toUpperCase() + kind.slice(1)}s` : 'Coming up', ...out, say: undefined, show: undefined, focus: null, fx_note: out.fx_note || null } };
  return out;
}
function sayUpcoming(o) {
  if (!o.saved_total) return "You haven't told me any dates yet. Tell me a bill, birthday or renewal and I'll keep track.";
  const span = o.days <= 31 ? `in the next ${plural(o.days, 'day')}` : o.days <= 120 ? `in the next ${Math.round(o.days / 30.4)} months` : 'in the next year';
  let t = !o.items.length ? `Nothing${o.kind ? ' in ' + o.kind + 's' : ''} ${span}.` : '';
  const one = v => `${v.what}${v.amount ? ' ' + spoken(v.amount, v.currency) : ''}${v.turns ? `, turning ${v.turns},` : ''} ${v.days < 7 ? until(v.days) : 'on ' + v.nice.replace(/^[A-Z][a-z]{2} /, '')}`;
  if (o.items.length) t = `${o.items.length === 1 ? 'Just' : 'Next up,'} ${one(o.items[0])}${o.items[1] ? `, then ${one(o.items[1])}` : ''}${o.items.length > 2 ? `, and ${plural(o.items.length - 2, 'more')}` : ''}.`;
  if (o.monthly_total_gbp && (!o.kind || o.kind === 'bill')) t += ` Regular bills come to about ${spoken(Math.round(o.monthly_total_gbp * 100) / 100, HOME)} a month.`;
  return t;
}

export async function addDate(input = {}, { tz } = {}) {
  tz = tz || localTz(); const today = todayUTC(tz);
  const what = String(input.what || '').trim().slice(0, 80); if (!what) return { error: 'I need to know what the date is for.' };
  const w = parseWhen(input.date, today); if (!w) return { error: `I couldn't read the date "${input.date ?? ''}". Ask for a day of the month or a full date.` };
  const amount = +String(input.amount ?? '').replace(/[^0-9.]/g, '') || null;
  let kind = okKind(input.kind) || guessKind(what, amount);
  let repeat = okRepeat(input.repeat);
  if (!repeat) repeat = w.dom ? 'monthly' : w.wd != null ? 'weekly' : kind === 'birthday' ? 'yearly' : kind === 'bill' ? 'monthly' : kind === 'renewal' && !/passport|licen|expir|visa/.test(norm(what)) ? 'yearly' : 'none';
  if (kind === 'birthday' && repeat === 'none' && !/once/.test(String(input.repeat))) repeat = 'yearly';
  let ms = w.ms, year = null;
  if (kind === 'birthday' && w.hasYear && ms < today) year = new Date(ms).getUTCFullYear();
  if (!w.hasYear && repeat === 'none' && ms < today) ms = clampDay(new Date(ms).getUTCFullYear() + 1, new Date(ms).getUTCMonth(), new Date(ms).getUTCDate());
  const currency = amount ? normCurrency(input.currency || '', 'Europe/London') : null;
  const remind = input.remind_days_before != null && isFinite(+input.remind_days_before) ? Math.max(0, Math.round(+input.remind_days_before)) : REMIND[kind];
  const list = all(); const prev = findAll(what, list).find(e => norm(e.what) === norm(what));
  let e = { id: prev?.id || Math.random().toString(36).slice(2, 9), what, kind, repeat, date: iso(ms), ...(w.dom || (repeat === 'monthly' && new Date(ms).getUTCDate() > 28) ? { dom: w.dom || new Date(ms).getUTCDate() } : {}), ...(year ? { year } : {}), amount, currency, remind_days_before: remind, added: prev?.added || Date.now() };
  if (prev?.alarm) { try { (await import('../initiative.js')).cancelAlarms(prev.alarm) } catch {} }
  try { e = await arm(e, today) } catch {}
  save([...list.filter(x => x.id !== e.id), e]);
  const v = view(e, today);
  const rep = { monthly: `on the ${ord(e.dom || new Date(ms).getUTCDate())} every month`, yearly: `every year on ${new Date(nextOcc(e, today)).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long' })}`, weekly: `every ${new Date(ms).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'long' })}`, none: `on ${v.nice}${w.approx ? ' (I took the 1st of the month)' : ''}` }[repeat];
  const remindTxt = e.remind_on ? ` I'll remind you ${remind === 0 || e.remind_on === v.date ? 'on the day' : remind === 7 ? 'a week before' : remind === 30 ? 'a month before' : plural(remind, 'day') + ' before'}.` : '';
  const say = `Got it, ${what}${amount ? ' ' + spoken(amount, currency) : ''} ${rep}${v.days >= 0 && v.days < 60 ? `, next one ${until(v.days)}` : v.days < 0 ? ', which has already passed' : ''}.${remindTxt}`;
  const up = await upcoming({ days: Math.max(45, Math.min(400, v.days + 5)) }, { tz });
  return { saved: true, say, date: v, show: { ...up.show, input: { ...up.show.input, focus: e.id } } };
}

export async function removeDate({ what } = {}, { tz } = {}) {
  const list = all(), hits = findAll(what, list);
  if (!hits.length) return { error: `I couldn't find "${what || ''}" in your dates.${list.length ? ' Saved: ' + list.map(e => e.what).join(', ') : ''}` };
  const { cancelAlarms } = await import('../initiative.js');
  for (const e of hits) if (e.alarm) cancelAlarms(e.alarm);
  save(list.filter(e => !hits.includes(e)));
  const up = await upcoming({}, { tz });
  return { removed: hits.map(e => e.what), say: `Done, ${hits.map(e => e.what).join(' and ')} ${hits.length > 1 ? 'are' : 'is'} gone.`, show: up.show };
}

const safe = fn => async (input, ctx) => { try { return await fn(input || {}, { tz: tzFor(ctx) }) } catch (e) { return { error: 'Dates failed: ' + e.message } } };

registerTools([
  {
    name: 'date_add',
    description: 'Remember an important date: bills/subscriptions ("Netflix £10.99 on the 5th"), renewals (insurance, MOT, passport expiry), birthdays, deadlines. Reminds him before. Not for his Thai visa.',
    input_schema: { type: 'object', properties: {
      what: { type: 'string', description: 'e.g. Netflix, Mum\'s birthday, Car insurance' },
      date: { type: 'string', description: 'YYYY-MM-DD, or day of month like "5" for monthly bills, or "3 March"' },
      repeat: { type: 'string', enum: ['none', 'monthly', 'yearly', 'weekly'] },
      amount: { type: 'number' }, currency: { type: 'string', description: 'ISO code, default GBP' },
      remind_days_before: { type: 'number', description: 'Default 3 bills, 7 birthdays, 30 renewals' },
      kind: { type: 'string', enum: KINDS } }, required: ['what', 'date'] },
    run: safe(addDate),
  },
  {
    name: 'dates_upcoming',
    description: 'His saved dates coming up: "what bills are coming up", "any birthdays soon", "how much are my subscriptions a month", "when does my passport expire".',
    input_schema: { type: 'object', properties: { days: { type: 'number', description: 'Window, default 45' }, kind: { type: 'string', enum: KINDS } } },
    run: safe(upcoming),
  },
  {
    name: 'date_remove',
    description: 'Forget a saved date: "remove Netflix", "I cancelled Spotify".',
    input_schema: { type: 'object', properties: { what: { type: 'string' } }, required: ['what'] },
    run: safe(removeDate),
  },
]);

const okTz = tz => { try { if (!tz) return ''; new Intl.DateTimeFormat('en-GB', { timeZone: tz }); return tz } catch { return '' } };
// Voice follow-ups from the open panel: "just bills", "next 3 months", "remove Netflix".
export function mount(app, auth) {
  app.post('/api/everyday/dates', auth, async (req, res) => {
    const b = req.body || {}, ctx = { tz: okTz(b.tz) || localTz() };
    try { res.json(b.op === 'remove' ? await removeDate(b, ctx) : await upcoming(b, ctx)) } catch (e) { res.status(500).json({ error: e.message }) }
  });
}

if (process.env.NODE_ENV !== 'test') {
  setTimeout(() => tickDates().catch(e => console.error('[dates]', e.message)), 5000).unref?.();
  setInterval(() => tickDates().catch(e => console.error('[dates]', e.message)), 6 * 3600e3).unref?.();
}
