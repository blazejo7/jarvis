// Money: "how much is 5000 baht in pounds", "100 quid in baht", "what's the rate today". Live rate from
// open.er-api.com (keyless, cached 1h), 30-day history from Frankfurter (fallback Yahoo chart), defaults from
// where he is right now (Chiang Mai: THB <-> GBP; home currency is GBP unless HOME_CURRENCY says otherwise).
import { registerTools } from '../tools.js';
import { here, localTz } from '../here.js';

const UA = { 'user-agent': 'Jarvis/1.0 (personal assistant)' };
const getJSON = async (url, ms = 5000) => { const r = await fetch(url, { signal: AbortSignal.timeout(ms), headers: UA }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json() };

// Time zone -> where he is: country, currency, language (BCP 47) and language name. Good enough without a geocoder.
const TZ = {
  'Asia/Bangkok': ['TH', 'THB', 'th-TH', 'Thai'], 'Europe/London': ['GB', 'GBP', 'en-GB', 'English'], 'Europe/Warsaw': ['PL', 'PLN', 'pl-PL', 'Polish'],
  'Europe/Paris': ['FR', 'EUR', 'fr-FR', 'French'], 'Europe/Berlin': ['DE', 'EUR', 'de-DE', 'German'], 'Europe/Madrid': ['ES', 'EUR', 'es-ES', 'Spanish'],
  'Europe/Rome': ['IT', 'EUR', 'it-IT', 'Italian'], 'Europe/Lisbon': ['PT', 'EUR', 'pt-PT', 'Portuguese'], 'Europe/Amsterdam': ['NL', 'EUR', 'nl-NL', 'Dutch'],
  'Europe/Athens': ['GR', 'EUR', 'el-GR', 'Greek'], 'Europe/Istanbul': ['TR', 'TRY', 'tr-TR', 'Turkish'], 'Europe/Dublin': ['IE', 'EUR', 'en-IE', 'English'],
  'Asia/Tokyo': ['JP', 'JPY', 'ja-JP', 'Japanese'], 'Asia/Seoul': ['KR', 'KRW', 'ko-KR', 'Korean'], 'Asia/Shanghai': ['CN', 'CNY', 'zh-CN', 'Mandarin Chinese'],
  'Asia/Hong_Kong': ['HK', 'HKD', 'zh-HK', 'Cantonese'], 'Asia/Ho_Chi_Minh': ['VN', 'VND', 'vi-VN', 'Vietnamese'], 'Asia/Saigon': ['VN', 'VND', 'vi-VN', 'Vietnamese'],
  'Asia/Phnom_Penh': ['KH', 'KHR', 'km-KH', 'Khmer'], 'Asia/Vientiane': ['LA', 'LAK', 'lo-LA', 'Lao'], 'Asia/Kuala_Lumpur': ['MY', 'MYR', 'ms-MY', 'Malay'],
  'Asia/Singapore': ['SG', 'SGD', 'en-SG', 'English'], 'Asia/Jakarta': ['ID', 'IDR', 'id-ID', 'Indonesian'], 'Asia/Makassar': ['ID', 'IDR', 'id-ID', 'Indonesian'],
  'Asia/Manila': ['PH', 'PHP', 'fil-PH', 'Filipino'], 'Asia/Kolkata': ['IN', 'INR', 'hi-IN', 'Hindi'], 'Asia/Dubai': ['AE', 'AED', 'ar-AE', 'Arabic'],
  'America/New_York': ['US', 'USD', 'en-US', 'English'], 'America/Los_Angeles': ['US', 'USD', 'en-US', 'English'], 'America/Chicago': ['US', 'USD', 'en-US', 'English'],
  'America/Mexico_City': ['MX', 'MXN', 'es-MX', 'Spanish'], 'Australia/Sydney': ['AU', 'AUD', 'en-AU', 'English'],
};
export function localeOf(ctx) {
  const tz = ctx?.where?.tz || here()?.tz || localTz();
  const [cc, cur, lang, langName] = TZ[tz] || (tz?.startsWith('Europe/') ? ['EU', 'EUR', 'en-GB', 'English'] : ['GB', 'GBP', 'en-GB', 'English']);
  return { tz, cc, cur, lang, langName };
}
export const homeCur = () => (process.env.HOME_CURRENCY || 'GBP').toUpperCase();

const WORDS = { baht: 'THB', thb: 'THB', '฿': 'THB', pound: 'GBP', pounds: 'GBP', quid: 'GBP', sterling: 'GBP', '£': 'GBP', gbp: 'GBP', dollar: 'USD', dollars: 'USD', bucks: 'USD', usd: 'USD', '$': 'USD',
  euro: 'EUR', euros: 'EUR', '€': 'EUR', zloty: 'PLN', 'złoty': 'PLN', zlotys: 'PLN', yen: 'JPY', '¥': 'JPY', won: 'KRW', yuan: 'CNY', rmb: 'CNY', dong: 'VND', ringgit: 'MYR', rupiah: 'IDR', rupee: 'INR', rupees: 'INR', peso: 'PHP', pesos: 'PHP', dirham: 'AED', lira: 'TRY' };
export const code = c => {
  let t = String(c || '').trim().toLowerCase(); if (!t) return '';
  if (/^(?:aussie|australian) dollars?$/.test(t)) return 'AUD';
  t = t.replace(/^(?:us|american|uk|british|thai|polish|japanese) /, '');
  return WORDS[t] || WORDS[t.replace(/s$/, '')] || (/^[a-z]{3}$/.test(t) ? t.toUpperCase() : '');
};
const NAME = { GBP: ['pound', 'pounds'], THB: ['baht', 'baht'], USD: ['dollar', 'dollars'], EUR: ['euro', 'euros'], PLN: ['złoty', 'złoty'], JPY: ['yen', 'yen'], AUD: ['Australian dollar', 'Australian dollars'], KRW: ['won', 'won'], CNY: ['yuan', 'yuan'], VND: ['dong', 'dong'], INR: ['rupee', 'rupees'] };
const SYM = { GBP: '£', USD: '$', EUR: '€', THB: '฿', JPY: '¥' };
const dpOf = (n, cur) => (['JPY', 'KRW', 'VND', 'IDR', 'LAK', 'KHR'].includes(cur) || Math.abs(n) >= 1000) ? 0 : 2;
export const sayAmt = (n, cur) => {
  const dp = dpOf(n, cur), txt = Number(n).toLocaleString('en-GB', { minimumFractionDigits: dp, maximumFractionDigits: dp });
  return SYM[cur] && cur !== 'THB' ? SYM[cur] + txt : `${txt} ${(NAME[cur] || [cur, cur])[Number(n) === 1 ? 0 : 1]}`;
};

const cache = new Map(); // key -> { at, v }
async function cached(key, ttl, fn) { const c = cache.get(key); if (c && Date.now() - c.at < ttl) return c.v; const v = await fn(); cache.set(key, { at: Date.now(), v }); return v }

export const liveRate = (from, to) => cached('r:' + from, 3600e3, async () => {
  const j = await getJSON('https://open.er-api.com/v6/latest/' + encodeURIComponent(from));
  if (j.result && j.result !== 'success') throw new Error(j['error-type'] || 'rate lookup failed');
  return { rates: j.rates || {}, at: j.time_last_update_unix ? j.time_last_update_unix * 1000 : Date.now() };
}).then(r => { const v = r.rates[to]; if (!isFinite(v)) throw new Error(`no rate for ${from} to ${to}`); return { rate: v, at: r.at } });

const day = d => d.toISOString().slice(0, 10);
export const history = (from, to) => cached(`h:${from}:${to}`, 6 * 3600e3, async () => {
  const end = new Date(), start = new Date(Date.now() - 31 * 864e5);
  try {
    const j = await getJSON(`https://api.frankfurter.dev/v1/${day(start)}..${day(end)}?base=${from}&symbols=${to}`, 3500);
    const pts = Object.entries(j.rates || {}).map(([d, r]) => ({ d, r: +r[to] })).filter(p => isFinite(p.r)).sort((a, b) => a.d < b.d ? -1 : 1);
    if (pts.length > 3) return pts;
  } catch {}
  try {
    const j = await getJSON(`https://query1.finance.yahoo.com/v8/finance/chart/${from}${to}=X?range=1mo&interval=1d`, 3500);
    const r = j.chart?.result?.[0], ts = r?.timestamp || [], cl = r?.indicators?.quote?.[0]?.close || [];
    const pts = ts.map((t, i) => ({ d: day(new Date(t * 1000)), r: +cl[i] })).filter(p => isFinite(p.r) && p.r > 0);
    if (pts.length > 3) return pts;
  } catch {}
  return [];
});

// Best and worst of the month, today's live rate included.
export function marksOf(hist, rate) {
  const pts = [...hist, { d: new Date().toISOString().slice(0, 10), r: rate }].filter(p => isFinite(p.r));
  if (pts.length < 2) return { best: null, worst: null };
  const best = pts.reduce((m, p) => p.r > m.r ? p : m), worst = pts.reduce((m, p) => p.r < m.r ? p : m);
  return { best: { d: best.d, r: best.r }, worst: { d: worst.d, r: worst.r } };
}

export async function convert({ amount, from, to } = {}, ctx) {
  const loc = localeOf(ctx), home = homeCur();
  let a = code(from), b = code(to);
  const n0 = typeof amount === 'string' ? parseFloat(amount.replace(/[^\d.\-]/g, '')) : +amount;
  const hasAmt = isFinite(n0) && n0 > 0, n = hasAmt ? n0 : 1;
  const other = c => c === loc.cur ? (home !== loc.cur ? home : 'USD') : (loc.cur !== c ? loc.cur : home);
  if (!a && !b) { a = hasAmt ? loc.cur : home; b = other(a); if (a === b) b = a === 'USD' ? 'EUR' : 'USD' }
  else if (!a) a = other(b);
  else if (!b) b = other(a);
  if (a === b) return { error: `Both sides are ${a}; which currency should I convert to?` };
  let live;
  const histP = history(a, b).catch(() => []);
  try { live = await liveRate(a, b) } catch (e) { return { error: `I couldn't get the ${a} to ${b} rate just now (${e.message}).` } }
  // Speed first: the history gets a short grace period after the live rate; if it is late the panel fetches it itself.
  const hist = await Promise.race([histP, new Promise(r => setTimeout(() => r(null), 1200).unref?.())]);
  const rate = live.rate, result = n * rate;
  const marks = marksOf(hist || [], rate);
  const { best, worst } = marks, hi = best?.r, lo = worst?.r;
  let mood = '';
  if (hi != null && hi > lo) { const k = (rate - lo) / (hi - lo); mood = k > .85 ? ' Near the best rate this month.' : k < .15 ? ' Near the weakest rate this month.' : '' }
  const strong = rate >= 1 ? [a, b, rate] : [b, a, 1 / rate];
  const say = hasAmt ? `${sayAmt(n, a)} is about ${sayAmt(result, b)}.${mood}` : `A ${NAME[strong[0]]?.[0] || strong[0]} gets you ${sayAmt(+strong[2].toFixed(2), strong[1])} today.${mood}`;
  const show = { type: 'fx', id: 'fx', kind: 'fx', title: `${a} → ${b}`, amount: n, from: a, to: b, rate, result, at: live.at,
    history: (hist || []).map(p => [p.d, +p.r.toPrecision(6)]), history_pending: !hist, best, worst, say };
  return { show: { tool: 'show_panel', input: show }, shown: true, amount: n, from: a, to: b, rate: +rate.toPrecision(6), result: +result.toFixed(dpOf(result, b)), say, note: 'It is on screen. Say the say line.' };
}

registerTools([{
  name: 'convert_money',
  description: 'Currency conversion and exchange rates with a live panel: "how much is 5000 baht in pounds", "100 quid in baht", "what\'s the rate today". Leave from/to empty to use his local and home currency.',
  input_schema: { type: 'object', properties: { amount: { type: 'number', description: 'Omit for just the rate' }, from: { type: 'string', description: 'ISO code, e.g. THB' }, to: { type: 'string', description: 'ISO code, e.g. GBP' } }, required: [] },
  run: (input, ctx) => convert(input || {}, ctx),
}]);

export function mount(app, auth) {
  app.post('/api/everyday/money', auth, async (req, res) => {
    try { const out = await convert(req.body || {}, { where: req.body?.where }); out.error ? res.status(400).json(out) : res.json(out.show.input) }
    catch (e) { res.status(500).json({ error: e.message }) }
  });
  app.get('/api/everyday/money/history', auth, async (req, res) => {
    const a = code(req.query.from), b = code(req.query.to);
    if (!a || !b) return res.status(400).json({ error: 'from and to required' });
    const h = await history(a, b).catch(() => []);
    res.json({ history: h.map(p => [p.d, +p.r.toPrecision(6)]) });
  });
}

// Warm the caches for where he is, so the first "how much is..." answers in one fast hop.
if (process.env.NODE_ENV !== 'test') setTimeout(() => {
  const l = localeOf(), h = homeCur(); if (l.cur === h) return;
  for (const [x, y] of [[h, l.cur], [l.cur, h]]) { liveRate(x, y).catch(() => {}); history(x, y).catch(() => {}) }
}, 3000).unref?.();
