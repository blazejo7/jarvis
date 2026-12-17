// Everyday spending log: "I spent 450 baht on lunch", "paid £60 for fuel", "what have I spent this week",
// "this month", "just food", "delete the last one". Every entry keeps its original amount and currency and is
// converted to GBP (his home currency) with free FX rates (open.er-api.com, cached 6h). The local currency
// follows wherever he is (Thailand -> THB, UK -> GBP) via the device time zone.
import { registerTools } from '../tools.js';
import { kv } from '../memory.js';
import { localTz } from '../here.js';

const KEY = 'spending', FX_KEY = 'fx:GBP', FX_TTL = 6 * 3600e3, HOME = 'GBP';
export const CATS = ['food', 'transport', 'shopping', 'bills', 'fun', 'health', 'business', 'other'];

// Time zone -> local currency. Euro zones are grouped; anything unknown falls back to GBP.
const TZ_CUR = {
  'Asia/Bangkok': 'THB', 'Europe/London': 'GBP', 'Europe/Belfast': 'GBP', 'Europe/Dublin': 'EUR', 'Europe/Warsaw': 'PLN', 'Asia/Tokyo': 'JPY', 'Asia/Singapore': 'SGD',
  'Asia/Kuala_Lumpur': 'MYR', 'Asia/Ho_Chi_Minh': 'VND', 'Asia/Saigon': 'VND', 'Asia/Jakarta': 'IDR', 'Asia/Makassar': 'IDR', 'Asia/Manila': 'PHP', 'Asia/Phnom_Penh': 'KHR', 'Asia/Vientiane': 'LAK',
  'Asia/Hong_Kong': 'HKD', 'Asia/Dubai': 'AED', 'Asia/Kolkata': 'INR', 'Asia/Calcutta': 'INR', 'Asia/Seoul': 'KRW', 'Asia/Shanghai': 'CNY', 'Asia/Taipei': 'TWD', 'Australia/Sydney': 'AUD', 'Australia/Melbourne': 'AUD',
  'Pacific/Auckland': 'NZD', 'Europe/Zurich': 'CHF', 'Europe/Prague': 'CZK', 'Europe/Budapest': 'HUF', 'Europe/Stockholm': 'SEK', 'Europe/Oslo': 'NOK', 'Europe/Copenhagen': 'DKK', 'Europe/Istanbul': 'TRY',
  'America/Toronto': 'CAD', 'America/Vancouver': 'CAD', 'America/Mexico_City': 'MXN', 'Africa/Johannesburg': 'ZAR',
};
const EURO = /^Europe\/(Paris|Berlin|Madrid|Rome|Amsterdam|Brussels|Vienna|Lisbon|Athens|Helsinki|Luxembourg|Monaco|Malta|Tallinn|Riga|Vilnius|Bratislava|Ljubljana|Zagreb)$|^Atlantic\/Canary$/;
export function currencyFor(tz = '') {
  if (TZ_CUR[tz]) return TZ_CUR[tz];
  if (EURO.test(tz)) return 'EUR';
  if (/^America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Detroit)|^Pacific\/Honolulu/.test(tz)) return 'USD';
  return HOME;
}
const WORDS = { '£': 'GBP', pound: 'GBP', pounds: 'GBP', quid: 'GBP', sterling: 'GBP', gbp: 'GBP', '฿': 'THB', baht: 'THB', thb: 'THB', '$': 'USD', dollar: 'USD', dollars: 'USD', bucks: 'USD', usd: 'USD', '€': 'EUR', euro: 'EUR', euros: 'EUR', eur: 'EUR', 'zł': 'PLN', zloty: 'PLN', zlotys: 'PLN', zlotych: 'PLN', pln: 'PLN', '¥': 'JPY', yen: 'JPY', ringgit: 'MYR', dong: 'VND', rupiah: 'IDR', peso: 'PHP', pesos: 'PHP', dirham: 'AED', dirhams: 'AED', rupee: 'INR', rupees: 'INR' };
export const normCurrency = (c, tz) => { const s = String(c || '').trim(); if (!s) return currencyFor(tz); const w = WORDS[s.toLowerCase()] || WORDS[s]; return w || (/^[A-Za-z]{3}$/.test(s) ? s.toUpperCase() : currencyFor(tz)) };

const GUESS = [
  ['food', /\b(lunch|dinner|breakfast|brunch|food|meal|coffee|cafe|café|restaurant|snack|groceries|grocery|supermarket|tesco|sainsbury|aldi|lidl|7-?eleven|makro|big ?c|lotus|bakery|pizza|burger|takeaway|grab ?food|lineman|deliveroo|beer|drinks?|pub|bar|wine|smoothie|noodles|curry|sushi|street food|market|fruit)\b/i],
  ['transport', /\b(fuel|petrol|diesel|gas station|taxi|grab|bolt|uber|bus|train|tube|metro|bts|mrt|flight|plane|airline|parking|toll|car|scooter|motorbike|bike rental|songthaew|tuk ?tuk|ferry|congestion|mot|tyres?)\b/i],
  ['bills', /\b(rent|electric|electricity|water bill|internet|wifi|broadband|phone bill|mobile|sim|insurance|council tax|subscription|netflix|spotify|utilities|bill|mortgage|visa (?:fee|extension))\b/i],
  ['health', /\b(pharmacy|chemist|doctor|dentist|hospital|clinic|medicine|meds|gym|massage|physio|vitamins?|spa|haircut|barber)\b/i],
  ['fun', /\b(cinema|movie|film|concert|gig|club|tickets?|game|games|party|bowling|museum|tour|trip|hotel|airbnb|holiday|show|golf|muay thai)\b/i],
  ['business', /\b(steel|sap|bylo|gates?|supplier|invoice|vat|accountant|software|hosting|domain|office|stationery|ads|advertising|business|client|tools?|materials?|welding)\b/i],
  ['shopping', /\b(clothes|shoes|shirt|jeans|amazon|shopee|lazada|shop|shopping|phone case|laptop|headphones|gift|present|book|electronics|ikea|furniture)\b/i],
];
export const guessCategory = what => { const w = String(what || ''); for (const [c, re] of GUESS) if (re.test(w)) return c; return 'other' };

let fxMem = null;
export const _resetFx = () => { fxMem = null }; // tests
/** GBP-based rates { THB: 44.2, ... } meaning 1 GBP = 44.2 THB. Cached 6h in memory and kv; stale beats nothing. */
export async function fxRates() {
  const now = Date.now(), cached = fxMem || kv.get(FX_KEY);
  if (cached && now - cached.at < FX_TTL) return (fxMem = cached).rates;
  try {
    const r = await fetch('https://open.er-api.com/v6/latest/GBP', { signal: AbortSignal.timeout(6000), headers: { 'user-agent': 'Jarvis/1.0' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json(); if (j.result && j.result !== 'success' || !j.rates) throw new Error('bad FX reply');
    fxMem = { at: now, rates: { ...j.rates, GBP: 1 } }; kv.set(FX_KEY, fxMem); return fxMem.rates;
  } catch (e) { if (cached) return cached.rates; throw e }
}
const toGbp = (amount, cur, rates) => cur === HOME ? amount : rates?.[cur] ? amount / rates[cur] : null;
const r2 = n => Math.round(n * 100) / 100;

const entries = () => kv.get(KEY) || [];
// Local calendar parts of a timestamp in the zone he is in now.
const parts = (t, tz) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' }).formatToParts(new Date(t)).map(x => [x.type, x.value])); return { y: p.year, ym: `${p.year}-${p.month}`, d: `${p.year}-${p.month}-${p.day}`, wd: p.weekday, day: +p.day, m: +p.month } };
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const SYM = { GBP: '£', USD: '$', EUR: '€', THB: '฿', JPY: '¥' };
const spoken = (n, cur) => { const v = Math.abs(n) >= 100 || cur === 'THB' || cur === 'JPY' ? Math.round(n).toLocaleString('en-GB') : (Math.round(n * 100) / 100).toFixed(2).replace(/\.00$/, ''); return cur === 'THB' ? `${v} baht` : SYM[cur] ? SYM[cur] + v : `${v} ${cur}` };

/** Log one spend. */
export async function logSpend({ amount, currency, what = '', category = '' } = {}, { tz } = {}) {
  tz = tz || localTz();
  const amt = +String(amount ?? '').replace(/[^0-9.\-]/g, '');
  if (!isFinite(amt) || amt <= 0) return { error: 'I need an amount to log' };
  const cur = normCurrency(currency, tz);
  let rates = null; try { rates = await fxRates() } catch {}
  const gbp = toGbp(amt, cur, rates);
  const cat = CATS.includes(String(category).toLowerCase()) ? String(category).toLowerCase() : guessCategory(what);
  const e = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), at: Date.now(), amount: amt, currency: cur, gbp: gbp == null ? null : r2(gbp), what: String(what || '').trim().slice(0, 80) || cat, category: cat };
  const list = entries(); list.push(e); kv.set(KEY, list.slice(-5000));
  const sum = await summary({ period: 'today' }, { tz, rates, logged: e });
  const say = `Logged ${spoken(amt, cur)} on ${e.what}${cur !== HOME && gbp != null ? `, about ${spoken(gbp, HOME)}` : ''}. That's ${spoken(sum.total_gbp, HOME)} today.`;
  return { say, logged: { amount: amt, currency: cur, gbp: e.gbp, what: e.what, category: cat }, today_gbp: sum.total_gbp, ...(gbp == null ? { note: 'Exchange rates were unavailable, so it is not converted to GBP yet.' } : {}), show: sum.show };
}

/** Totals for a period (today | week | month | year), optionally one category. */
export async function summary({ period = 'month', category = '' } = {}, { tz, rates, logged = null } = {}) {
  tz = tz || localTz(); period = ['today', 'week', 'month', 'year'].includes(period) ? period : 'month';
  const cat = CATS.includes(String(category || '').toLowerCase()) ? String(category).toLowerCase() : '';
  if (!rates) { try { rates = await fxRates() } catch {} }
  const now = Date.now(), P = parts(now, tz), localCur = currencyFor(tz);
  const dowIdx = DOW.indexOf(P.wd), weekStart = parts(now - dowIdx * 86400e3, tz).d;
  const inPeriod = p => period === 'today' ? p.d === P.d : period === 'week' ? p.d >= weekStart && p.d <= P.d : period === 'month' ? p.ym === P.ym : p.y === P.y;
  const rows = entries().map(e => ({ ...e, p: parts(e.at, tz), g: e.gbp ?? toGbp(e.amount, e.currency, rates) })).filter(e => inPeriod(e.p));
  const pick = rows.filter(e => !cat || e.category === cat), counted = pick.filter(e => e.g != null);
  const total = r2(counted.reduce((s, e) => s + e.g, 0));
  const byCat = {}; for (const e of rows.filter(e => e.g != null)) byCat[e.category] = (byCat[e.category] || 0) + e.g;
  const allTotal = Object.values(byCat).reduce((a, b) => a + b, 0) || 1;
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([name, g]) => ({ name, gbp: r2(g), pct: Math.round(g / allTotal * 100), on: !cat || cat === name }));
  // Bars: days of the week / month so far, months of the year. "today" shows the last 7 days for context.
  let bars;
  if (period === 'year') bars = MONTHS.slice(0, P.m).map((label, i) => ({ label, key: `${P.y}-${String(i + 1).padStart(2, '0')}`, gbp: 0 }));
  else {
    const n = period === 'month' ? P.day : period === 'week' ? dowIdx + 1 : 7;
    bars = Array.from({ length: n }, (_, i) => { const q = parts(now - (n - 1 - i) * 86400e3, tz); return { label: period === 'month' ? String(q.day) : q.wd.slice(0, 2), key: q.d, gbp: 0 } });
  }
  const barRows = period === 'today' ? entries().map(e => ({ ...e, p: parts(e.at, tz), g: e.gbp ?? toGbp(e.amount, e.currency, rates) })) : rows;
  for (const e of barRows) { if (e.g == null || (cat && e.category !== cat)) continue; const b = bars.find(b => b.key === (period === 'year' ? e.p.ym : e.p.d)); if (b) b.gbp += e.g }
  bars.forEach(b => { b.gbp = r2(b.gbp); b.now = b.key === (period === 'year' ? P.ym : P.d) });
  const latest = pick.slice(-8).reverse().map(({ id, at, amount, currency, g, what, category }) => ({ id, at, amount, currency, gbp: g == null ? null : r2(g), what, category }));
  const localAmt = localCur !== HOME && rates?.[localCur] ? Math.round(total * rates[localCur]) : null;
  const label = { today: 'today', week: 'this week', month: 'this month', year: 'this year' }[period];
  const show = { type: 'spending', id: 'spending', kind: 'spending', title: `Spending ${label}${cat ? ' · ' + cat : ''}`, period, label, category: cat, total_gbp: total, local: localAmt != null ? { currency: localCur, amount: localAmt } : null, count: pick.length, cats, bars, latest, logged: logged ? { id: logged.id, what: logged.what, amount: logged.amount, currency: logged.currency, gbp: logged.gbp } : null, at: now };
  const topCat = cats[0];
  const say = !pick.length ? `Nothing logged ${cat ? 'on ' + cat + ' ' : ''}${label}.`
    : `${spoken(total, HOME)} ${cat ? 'on ' + cat + ' ' : ''}${label}${localAmt != null ? `, about ${spoken(localAmt, localCur)}` : ''}, across ${pick.length} ${pick.length === 1 ? 'thing' : 'things'}${!cat && topCat && cats.length > 1 ? `. Most of it on ${topCat.name}` : ''}.`;
  return { say, total_gbp: total, period, category: cat || null, count: pick.length, by_category: cats.map(c => `${c.name} £${c.gbp}`), show };
}

/** Delete the most recent entry ("delete the last one", "undo that"). */
export async function undoSpend({}, { tz } = {}) {
  const list = entries(); const e = list.pop();
  if (!e) return { say: "There's nothing logged to delete." };
  kv.set(KEY, list);
  const sum = await summary({ period: 'today' }, { tz });
  return { say: `Deleted ${spoken(e.amount, e.currency)} on ${e.what}.`, deleted: { amount: e.amount, currency: e.currency, what: e.what }, show: sum.show };
}

const okTz = tz => { try { if (tz) { new Intl.DateTimeFormat('en-GB', { timeZone: tz }); return tz } } catch {} return '' };
const tzOf = ctx => ({ tz: okTz(ctx?.where?.tz) });
const safe = fn => async (input, ctx) => { try { return await fn(input || {}, tzOf(ctx)) } catch (e) { return { error: 'spending log failed: ' + e.message } } };
registerTools([
  {
    name: 'log_spend',
    description: 'Log money he spent: "I spent 450 baht on lunch", "paid £60 for fuel". Currency defaults to where he is; converted to GBP.',
    input_schema: { type: 'object', properties: { amount: { type: 'number' }, currency: { type: 'string', description: 'ISO code or word (baht, quid); empty for local' }, what: { type: 'string', description: 'What it was for' }, category: { type: 'string', enum: CATS } }, required: ['amount', 'what'] },
    run: safe(logSpend),
  },
  {
    name: 'spending_summary',
    description: 'How much he has spent: "what have I spent this week", "spending this month", "how much on food". Shows a chart.',
    input_schema: { type: 'object', properties: { period: { type: 'string', enum: ['today', 'week', 'month', 'year'] }, category: { type: 'string', enum: [...CATS, ''] } }, required: ['period'] },
    run: safe(summary),
  },
  {
    name: 'undo_spend',
    description: 'Delete the last logged spend: "delete the last one", "undo that expense".',
    input_schema: { type: 'object', properties: {}, required: [] },
    run: safe(undoSpend),
  },
]);

// Voice follow-ups from the open panel ("this month", "just food", "delete the last one").
export function mount(app, auth) {
  app.post('/api/everyday/spending', auth, async (req, res) => {
    const b = req.body || {}, ctx = { tz: okTz(b.tz) };
    try { res.json(b.op === 'undo' ? await undoSpend({}, ctx) : b.op === 'log' ? await logSpend(b, ctx) : await summary(b, ctx)) } catch (e) { res.status(500).json({ error: e.message }) }
  });
}
