// Business pack for a UK steel gate fabricator: bank holidays and working days (gov.uk), invoice terms,
// pricing (markup, margin, VAT, quotes), steel weights, coating areas, gate and picket layouts,
// postcodes and delivery distances (postcodes.io), parcel volumetric weight and supplier currencies (Frankfurter).
export const category = 'business';

// ---------- helpers ----------
const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fourteen: 14, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty five': 45, fifty: 50, sixty: 60, ninety: 90 };
const words = s => String(s).replace(/\b(forty five|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fourteen|fifteen|twenty|thirty|forty|fifty|sixty|ninety)\b/g, w => WORDS[w]);
const NUM = '(\\d+(?:\\.\\d+)?)';
function money(s) {
  const m = String(s).match(/(\d[\d,]*(?:\.\d+)?)\s*(k|m|million|thousand|grand)?\b/);
  if (!m) return NaN;
  return parseFloat(m[1].replace(/,/g, '')) * ({ k: 1e3, thousand: 1e3, grand: 1e3, m: 1e6, million: 1e6 }[m[2]] || 1);
}
const pctOf = s => { const m = String(s).match(/([\d.]+)\s*(?:%|percent|per cent)/); return m ? parseFloat(m[1]) : null };
const gbp = (n, dp = 2) => '£' + Number(n).toLocaleString('en-GB', { minimumFractionDigits: dp, maximumFractionDigits: dp });
const gbp0 = n => gbp(n, 0);
const sayGbp = n => { n = Math.round(n * 100) / 100; const p = Math.floor(n), c = Math.round((n - p) * 100); if (!p) return `${c} pence`; return `${p.toLocaleString('en-GB')} pounds${c ? (c < 10 ? ` ${c} pence` : ' ' + c) : ''}` };
const sayGbp0 = n => `${Math.round(n).toLocaleString('en-GB')} pounds`;
const r1 = n => Math.round(n * 10) / 10;
const bad = (k, title, msg, tryThese) => { k.panel(title, k.ui.h(title, msg) + k.ui.chips(tryThese)); return k.say(msg) };
// mm from a spoken length: "3.6 metres" / "3600" / "3600mm" / "12 feet". Bare numbers up to 20 are metres.
function toMm(v, unit) {
  v = parseFloat(v); unit = unit || '';
  if (/^mm|millim/.test(unit)) return v; if (/^cm|centim/.test(unit)) return v * 10;
  if (/^(?:m|met)/.test(unit)) return v * 1000; if (/^(?:ft|feet|foot|')/.test(unit)) return v * 304.8; if (/^(?:in|")/.test(unit)) return v * 25.4;
  return v <= 20 ? v * 1000 : v;
}
const UNIT = '(mm|millimet(?:re|er)s?|cm|centimet(?:re|er)s?|m|met(?:re|er)s?|ft|feet|foot|inch(?:es)?|in)?';
const firstLen = s => { const m = String(s).match(new RegExp(NUM + '\\s*' + UNIT + '\\b')); return m ? toMm(m[1], m[2]) : NaN };
const mmTxt = mm => mm >= 1000 ? `${k_num(mm / 1000, 3)} m` : `${Math.round(mm)} mm`;
const k_num = (n, dp) => Number(n).toLocaleString('en-GB', { maximumFractionDigits: dp });

// ---------- dates and bank holidays ----------
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MON_RE = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const monIdx = s => MONTHS.findIndex(m => m.startsWith(s.slice(0, 3)));
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const today0 = () => { const d = new Date(); d.setHours(12, 0, 0, 0); return d };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x };
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const nice = d => d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const short = d => d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const spoken = d => d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
// Finds a date anywhere in a phrase. future: roll a year-less date that has passed into next year.
function findDate(s, { future = false, grace = 0 } = {}) {
  s = String(s).toLowerCase(); const t = today0(), y = t.getFullYear(); let m, d = null, hasYear = false;
  if ((m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/))) { d = new Date(+m[1], m[2] - 1, +m[3], 12); hasYear = true }
  else if ((m = s.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/))) { hasYear = !!m[3]; d = new Date(m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : y, m[2] - 1, +m[1], 12) }
  else if ((m = s.match(new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?(?: of)? ' + MON_RE + '\\b(?:,? (\\d{4}))?')))) { hasYear = !!m[3]; d = new Date(m[3] ? +m[3] : y, monIdx(m[2]), +m[1], 12) }
  else if ((m = s.match(new RegExp('\\b' + MON_RE + ' (\\d{1,2})(?:st|nd|rd|th)?\\b(?:,? (\\d{4}))?')))) { hasYear = !!m[3]; d = new Date(m[3] ? +m[3] : y, monIdx(m[1]), +m[2], 12) }
  else if (/\btoday\b|\bnow\b/.test(s)) return t;
  else if (/\btomorrow\b/.test(s)) return addDays(t, 1);
  else if (/\byesterday\b/.test(s)) return addDays(t, -1);
  else if (/christmas eve/.test(s)) d = new Date(y, 11, 24, 12);
  else if (/christmas/.test(s)) d = new Date(y, 11, 25, 12);
  else if (/boxing day/.test(s)) d = new Date(y, 11, 26, 12);
  else if (/new year/.test(s)) { d = new Date(y + 1, 0, 1, 12); hasYear = true }
  else if (/end of (?:the )?month/.test(s)) return new Date(y, t.getMonth() + 1, 0, 12);
  else if (/end of (?:the )?year/.test(s)) return new Date(y, 11, 31, 12);
  else if (/end of (?:the )?quarter/.test(s)) return new Date(y, Math.floor(t.getMonth() / 3) * 3 + 3, 0, 12);
  else if ((m = s.match(/\bin (\d+) (days?|weeks?|months?)\b/))) { const n = +m[1]; if (/day/.test(m[2])) return addDays(t, n); if (/week/.test(m[2])) return addDays(t, n * 7); const x = new Date(t); x.setMonth(x.getMonth() + n); return x }
  else if ((m = s.match(/\b(?:next |this )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/))) { let n = (DAYS.indexOf(m[1]) - t.getDay() + 7) % 7 || 7; return addDays(t, n) }
  else if ((m = s.match(new RegExp('\\b' + MON_RE + '\\b(?: (\\d{4}))?')))) { hasYear = !!m[2]; d = new Date(m[2] ? +m[2] : y, monIdx(m[1]), 1, 12) }
  if (!d || isNaN(d)) return null;
  if (future && !hasYear && d < addDays(t, -grace)) d.setFullYear(d.getFullYear() + 1);
  return d;
}
const DIV = s => /scotland|scottish/.test(s || '') ? 'scotland' : /northern ireland|northern irish/.test(s || '') ? 'northern-ireland' : 'england-and-wales';
const DIV_NAME = { 'england-and-wales': 'England and Wales', scotland: 'Scotland', 'northern-ireland': 'Northern Ireland' };
async function holidays(k, div) {
  const d = await k.get('https://www.gov.uk/bank-holidays.json', { ttl: 86400 });
  const ev = (d[div] && d[div].events) || [];
  return { list: ev, set: new Set(ev.map(e => e.date)), byDate: Object.fromEntries(ev.map(e => [e.date, e.title])) };
}
const isWork = (d, hol) => d.getDay() % 6 !== 0 && !hol.set.has(ymd(d));
function workingBetween(a, b, hol) { // a exclusive, b inclusive
  const sign = b >= a ? 1 : -1; let n = 0, d = new Date(a); const bh = [];
  while (sign > 0 ? d < b : d > b) { d = addDays(d, sign); if (d.getDay() % 6 !== 0) { if (hol.set.has(ymd(d))) bh.push(d); else n++ } }
  return { n: n * sign, bh };
}
const nextWork = (d, hol) => { while (!isWork(d, hol)) d = addDays(d, 1); return d };

// ---------- steel sections ----------
const DENS = 7850; // kg/m3
const SHAPES = 'flat bar|flat|box section|box|shs|rhs|square hollow section|rectangular hollow section|square tube|rectangular tube|round bar|round|rod|square bar|solid square|bar|sheet|plate|chs|tube|pipe|angle iron|angle|equal angle';
// Section properties: area mm2, kg per metre, coatable perimeter mm (external).
function section(shape, a, b, t) {
  const S = shape;
  if (/flat/.test(S)) { const [w, th] = [Math.max(a, b || 0), Math.min(a, b || a)]; return { name: `${w} × ${th} flat bar`, area: w * th, perim: 2 * (w + th), face: w } }
  if (/box|shs|rhs|hollow|square tube|rectangular tube/.test(S)) { b = b || a; t = t || (a >= 60 ? 3 : 2); return { name: `${a} × ${b} × ${t} box section`, area: 2 * t * (a + b) - 4 * t * t, perim: 2 * (a + b), face: a } }
  if (/chs|tube|pipe/.test(S)) { t = b || t || 3; return { name: `${a} × ${t} round tube`, area: Math.PI * (a - t) * t, perim: Math.PI * a, face: a } }
  if (/angle/.test(S)) { b = b || a; t = t || 5; if (!t || t === b) { t = b; b = a } return { name: `${a} × ${b} × ${t} angle`, area: t * (a + b - t), perim: 2 * (a + b), face: a } }
  if (/square bar|solid square/.test(S)) return { name: `${a} mm square bar`, area: a * a, perim: 4 * a, face: a };
  if (/round|rod/.test(S)) return { name: `${a} mm round bar`, area: Math.PI * a * a / 4, perim: Math.PI * a, face: a };
  if (/bar/.test(S)) return b ? { name: `${Math.max(a, b)} × ${Math.min(a, b)} flat bar`, area: a * b, perim: 2 * (a + b), face: Math.max(a, b) } : { name: `${a} mm square bar`, area: a * a, perim: 4 * a, face: a };
  return null;
}
const kgm = sec => sec.area * 1e-6 * DENS;
// parse "50x50x3 box", "20mm round bar", "25 by 25 box", "40 x 8 flat"
function parseSection(txt, fallbackShape) {
  const sh = (txt.match(new RegExp('\\b(' + SHAPES + ')\\b')) || [])[1] || fallbackShape;
  const d = txt.match(/(\d+(?:\.\d+)?)\s*(?:mm)?\s*(?:x|by|\*)\s*(\d+(?:\.\d+)?)\s*(?:mm)?(?:\s*(?:x|by|\*)\s*(\d+(?:\.\d+)?))?/);
  if (d) return { sec: section(sh, +d[1], +d[2], d[3] ? +d[3] : null), used: d[0], shape: sh };
  const one = txt.match(/(\d+(?:\.\d+)?)\s*(?:mm)?(?:\s*(?:diameter|dia|square|round|box|flat|bar|solid|rod|tube))/) || txt.match(/(\d+(?:\.\d+)?)\s*mm/);
  if (one) return { sec: section(sh, +one[1]), used: one[0], shape: sh };
  return { sec: null, shape: sh };
}

// ---------- gate model (weight and coating area) ----------
function gateDims(s) {
  const m = s.match(new RegExp(NUM + '\\s*' + UNIT + '\\s*(?:wide\\s*)?(?:x|by|and|wide)\\s*' + NUM + '\\s*' + UNIT));
  if (!m) return null;
  return { W: toMm(m[1], m[2]), H: toMm(m[3], m[4]), used: m[0] };
}
function gateModel(s) {
  const g = gateDims(s); if (!g) return null;
  const rest = s.replace(g.used, ' ');
  const leaves = /\b(?:pair|double|two leaf|2 leaf|twin|split)\b/.test(rest) ? 2 : 1;
  const fm = rest.match(/frame (?:of |in )?([^,]*?)(?= with| and|,|$)/), pm = rest.match(/(?:with |and )?([\d.]+\s*(?:mm)?(?:\s*(?:x|by)\s*[\d.]+(?:\s*(?:x|by)\s*[\d.]+)?)?\s*(?:mm\s*)?(?:square |round |box |flat )?(?:bar |box |section |flat )?(?:pickets?|bars?|railings?|spindles?|uprights?|infill))/);
  const frame = (fm && parseSection(fm[1], 'box').sec) || section('box', g.H <= 1200 ? 40 : 50, g.H <= 1200 ? 40 : 50, 3);
  let pick = pm && parseSection(pm[1], /box/.test(pm[1]) ? 'box' : /round/.test(pm[1]) ? 'round' : /flat/.test(pm[1]) ? 'flat' : 'square bar').sec;
  pick = pick || section('square bar', 20);
  const gm = rest.match(/(\d+)\s*(?:mm)?\s*(?:gaps?|spacing)/); const gap = gm ? +gm[1] : 100;
  const fw = frame.face;
  const w = g.W / leaves, rails = g.H > 1300 ? 2 : 1, clear = w - 2 * fw;
  const pw = pick.face;
  const n = Math.max(0, Math.ceil((clear - gap) / (pw + gap)));
  const parts = [
    { part: 'Frame', sec: frame, len: leaves * 2 * (w + g.H) / 1000 },
    { part: rails > 1 ? `Mid rails ×${rails}` : 'Mid rail', sec: frame, len: leaves * rails * clear / 1000 },
    { part: `Pickets ×${n * leaves}`, sec: pick, len: leaves * n * (g.H - 2 * fw) / 1000 },
  ];
  for (const p of parts) { p.kg = p.len * kgm(p.sec); p.area = p.len * p.sec.perim / 1000 }
  return { ...g, leaves, gap, n, parts, kg: parts.reduce((a, p) => a + p.kg, 0), area: parts.reduce((a, p) => a + p.area, 0) };
}

// ---------- currencies ----------
const CUR = { euro: 'EUR', euros: 'EUR', eur: 'EUR', dollar: 'USD', dollars: 'USD', usd: 'USD', 'us dollars': 'USD', zloty: 'PLN', zlotys: 'PLN', pln: 'PLN', yuan: 'CNY', rmb: 'CNY', cny: 'CNY', renminbi: 'CNY', lira: 'TRY', try: 'TRY', 'turkish lira': 'TRY', rupees: 'INR', rupee: 'INR', inr: 'INR', 'swiss francs': 'CHF', francs: 'CHF', chf: 'CHF', 'czech koruna': 'CZK', koruna: 'CZK', czk: 'CZK', krona: 'SEK', kronor: 'SEK', sek: 'SEK', 'danish krone': 'DKK', dkk: 'DKK', 'norwegian krone': 'NOK', nok: 'NOK', forint: 'HUF', huf: 'HUF', yen: 'JPY', jpy: 'JPY', 'canadian dollars': 'CAD', cad: 'CAD', 'australian dollars': 'AUD', aud: 'AUD', leu: 'RON', lei: 'RON', ron: 'RON' };
const CURRE = Object.keys(CUR).sort((a, b) => b.length - a.length).join('|');
const FX = 'https://api.frankfurter.dev/v1/';

// ---------- supplier countries ----------
const TZ = { poland: 'Europe/Warsaw', germany: 'Europe/Berlin', italy: 'Europe/Rome', spain: 'Europe/Madrid', france: 'Europe/Paris', netherlands: 'Europe/Amsterdam', holland: 'Europe/Amsterdam', belgium: 'Europe/Brussels', 'czech republic': 'Europe/Prague', czechia: 'Europe/Prague', sweden: 'Europe/Stockholm', denmark: 'Europe/Copenhagen', norway: 'Europe/Oslo', finland: 'Europe/Helsinki', portugal: 'Europe/Lisbon', ireland: 'Europe/Dublin', austria: 'Europe/Vienna', switzerland: 'Europe/Zurich', romania: 'Europe/Bucharest', hungary: 'Europe/Budapest', slovakia: 'Europe/Bratislava', lithuania: 'Europe/Vilnius', latvia: 'Europe/Riga', estonia: 'Europe/Tallinn', ukraine: 'Europe/Kyiv', greece: 'Europe/Athens', bulgaria: 'Europe/Sofia', turkey: 'Europe/Istanbul', china: 'Asia/Shanghai', india: 'Asia/Kolkata', vietnam: 'Asia/Ho_Chi_Minh', taiwan: 'Asia/Taipei', japan: 'Asia/Tokyo', 'south korea': 'Asia/Seoul', korea: 'Asia/Seoul', thailand: 'Asia/Bangkok', malaysia: 'Asia/Kuala_Lumpur', indonesia: 'Asia/Jakarta', uae: 'Asia/Dubai', dubai: 'Asia/Dubai', usa: 'America/New_York', 'the us': 'America/New_York', america: 'America/New_York', 'new york': 'America/New_York', california: 'America/Los_Angeles', canada: 'America/Toronto', mexico: 'America/Mexico_City', brazil: 'America/Sao_Paulo', australia: 'Australia/Sydney', 'new zealand': 'Pacific/Auckland', 'south africa': 'Africa/Johannesburg', uk: 'Europe/London', london: 'Europe/London' };
const DEFAULT_SUPPLIERS = ['poland', 'germany', 'italy', 'turkey', 'china', 'india', 'usa'];
function clock(tz) {
  const now = new Date(), f = o => new Intl.DateTimeFormat('en-GB', { timeZone: tz, ...o }).format(now);
  const hh = +f({ hour: '2-digit', hourCycle: 'h23' }), wd = f({ weekday: 'short' });
  const open = !['Sat', 'Sun'].includes(wd) && hh >= 8 && hh < 17;
  const lon = +new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', hourCycle: 'h23' }).format(now);
  let diff = hh - lon; if (diff > 12) diff -= 24; if (diff < -12) diff += 24;
  return { time: f({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }), wd, open, diff, hh };
}

// ---------- postcodes ----------
const PC = '([a-z]{1,2}\\d[a-z\\d]?(?: ?\\d[a-z]{2})?)';
async function postcode(k, q) {
  q = q.replace(/\s+/g, '').toUpperCase();
  const full = /\d[A-Z]{2}$/.test(q) && q.length >= 5;
  try {
    const d = await k.get(`https://api.postcodes.io/${full ? 'postcodes' : 'outcodes'}/${encodeURIComponent(q)}`, { ttl: 86400 });
    const r = d.result; if (!r) return null;
    const arr = x => Array.isArray(x) ? x.filter(Boolean).join(', ') : x;
    return { pc: full ? r.postcode : r.outcode, full, lat: r.latitude, lon: r.longitude, district: arr(r.admin_district), ward: arr(r.admin_ward), county: arr(r.admin_county), region: r.region, country: arr(r.country), constituency: arr(r.parliamentary_constituency_2024 || r.parliamentary_constituency) };
  } catch (e) { if (/404/.test(e.message)) return null; throw e }
}
const hav = (a, b) => { const R = 6371, t = x => x * Math.PI / 180, dl = t(b.lat - a.lat), dn = t(b.lon - a.lon); const h = Math.sin(dl / 2) ** 2 + Math.cos(t(a.lat)) * Math.cos(t(b.lat)) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)) };

// ---------- visuals (scoped .bz styles + SVG drawings) ----------
const STYLE = `<style>
.bz-stack{display:flex;height:26px;margin:10px 0 4px;border:1px solid color-mix(in srgb,var(--c) 30%,transparent);overflow:hidden}
.bz-stack i{display:block;height:100%;transform-origin:left;animation:pkGrow 1s both}
.bz-leg{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:13px;margin-bottom:10px}.bz-leg span:before{content:'';display:inline-block;width:10px;height:10px;margin-right:6px;background:var(--k)}
.bz-flex{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:center}
.bz-cal{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:12px;margin:10px 0}
.bz-cal h4{margin:0 0 4px;font:600 11px Orbitron,sans-serif;letter-spacing:.1em;color:var(--c)}
.bz-cal .g{display:grid;grid-template-columns:repeat(7,1fr);gap:2px}
.bz-cal .g span{font-size:11px;text-align:center;padding:3px 0;color:rgba(255,255,255,.35);animation:pkIn .3s both}
.bz-cal .g .h{font:600 9px Orbitron,sans-serif;color:var(--c)}
.bz-cal .w{background:color-mix(in srgb,var(--c) 28%,transparent);color:#fff}.bz-cal .we{background:rgba(255,255,255,.04)}
.bz-cal .bh{background:#ffb347;color:#02070d;font-weight:700;box-shadow:0 0 8px #ffb347}.bz-cal .t{outline:2px solid #fff}
.bz-cal .x{background:#ff4d5e;color:#fff;font-weight:700;box-shadow:0 0 10px #ff4d5e;animation:bzPulse 1.4s infinite}
.bz-draw{width:100%;height:auto;max-height:52vh;margin:8px 0;display:block}
.bz-draw .s{fill:color-mix(in srgb,var(--c) 30%,transparent);stroke:var(--c);stroke-width:2;filter:drop-shadow(0 0 6px var(--c))}
.bz-draw .d{stroke:#ffd166;stroke-width:1;fill:none}.bz-draw text{fill:#fff;font:600 13px Rajdhani,sans-serif}.bz-draw .dt{fill:#ffd166}
.bz-draw .in{animation:pkIn .5s both}
@keyframes bzPulse{50%{box-shadow:0 0 2px #ff4d5e}}
</style>`;
const PAL = ['#4dd8ff', '#ffd166', '#7dffb0', '#ff6b6b', '#c58bff', '#ff9f5a', '#8fb3ff'];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dl = (i, s = .05) => `animation-delay:${(i * s).toFixed(2)}s`;
const stack = items => { items = items.filter(x => x.value > 0); const t = items.reduce((a, x) => a + x.value, 0) || 1;
  return `<div class="bz-stack">${items.map((x, i) => `<i style="width:${(x.value / t * 100).toFixed(2)}%;background:${x.color || PAL[i % PAL.length]};${dl(i, .15)}" title="${esc(x.label)}"></i>`).join('')}</div><div class="bz-leg">${items.map((x, i) => `<span style="--k:${x.color || PAL[i % PAL.length]}">${esc(x.label)} <b>${esc(x.show ?? '')}</b></span>`).join('')}</div>` };
const gaugeBox = (k, v, max, label, col) => `<div style="width:min(170px,40%)">${k.ui.gauge(v, max, label, col)}</div>`;
// Month calendars from a to b: working days lit, weekends dim, bank holidays amber, target pulsing red.
function calendar(a, b, hol, target) {
  a = new Date(a); b = new Date(b); if (b < a) [a, b] = [b, a];
  const months = []; let m = new Date(a.getFullYear(), a.getMonth(), 1, 12);
  while (m <= b && months.length < 6) { months.push(new Date(m)); m = new Date(m.getFullYear(), m.getMonth() + 1, 1, 12) }
  const t = ymd(today0()), from = ymd(a), to = ymd(b), tg = target ? ymd(target) : '';
  return `<div class="bz-cal">${months.map((mo, mi) => { const first = (mo.getDay() + 6) % 7, n = new Date(mo.getFullYear(), mo.getMonth() + 1, 0).getDate(); let cells = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => `<span class="h">${x}</span>`).join('') + '<span></span>'.repeat(first);
    for (let dd = 1; dd <= n; dd++) { const d = new Date(mo.getFullYear(), mo.getMonth(), dd, 12), id = ymd(d), inR = id >= from && id <= to, bh = hol && hol.set.has(id), we = d.getDay() % 6 === 0;
      const cls = [id === tg ? 'x' : inR ? (bh ? 'bh' : we ? 'we' : 'w') : '', id === t ? 't' : ''].join(' ');
      cells += `<span class="${cls}" style="${dl(mi * 3 + dd, .01)}" title="${esc(bh ? hol.byDate[id] : '')}">${dd}</span>` }
    return `<div><h4>${mo.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</h4><div class="g">${cells}</div></div>` }).join('')}</div>`;
}
// Dimension line with ticks and a label.
const dim = (x1, y1, x2, y2, label, off = 0) => { const v = x1 === x2, tx = v ? x1 - 8 : (x1 + x2) / 2, ty = v ? (y1 + y2) / 2 : y1 - 6;
  return `<g class="in"><line class="d" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/><line class="d" x1="${v ? x1 - 5 : x1}" y1="${v ? y1 : y1 - 5}" x2="${v ? x1 + 5 : x1}" y2="${v ? y1 : y1 + 5}"/><line class="d" x1="${v ? x2 - 5 : x2}" y1="${v ? y2 : y2 - 5}" x2="${v ? x2 + 5 : x2}" y2="${v ? y2 : y2 + 5}"/><text class="dt" x="${tx}" y="${ty}" text-anchor="${v ? 'end' : 'middle'}"${v ? ` dominant-baseline="middle"` : ''}>${esc(label)}</text></g>` };
// Cross-section drawing of a steel section, to scale inside a 260 box.
function sectionSvg(shape, sec, a, b, t) {
  const S = shape || '', box = 200, W = 360, H = 300, cx = 200, cy = 150;
  let body = '', dims = '';
  if (/round|rod|chs|tube|pipe/.test(S) && !/square|rectangular|box/.test(S)) {
    const R = box / 2, hollow = /chs|tube|pipe/.test(S), tt = hollow ? Math.max(4, (t || b || 3) / a * box) : 0;
    body = hollow ? `<path class="s" fill-rule="evenodd" d="M${cx - R},${cy}a${R},${R} 0 1,0 ${2 * R},0a${R},${R} 0 1,0 ${-2 * R},0ZM${cx - R + tt},${cy}a${R - tt},${R - tt} 0 1,1 ${2 * (R - tt)},0a${R - tt},${R - tt} 0 1,1 ${-2 * (R - tt)},0Z"/>` : `<circle class="s" cx="${cx}" cy="${cy}" r="${R}"/>`;
    dims = dim(cx - R, cy + R + 22, cx + R, cy + R + 22, `Ø ${a} mm`) + (hollow ? `<text class="dt" x="${cx}" y="${cy + 4}" text-anchor="middle">${esc((t || b || 3) + ' mm wall')}</text>` : '');
  } else if (/angle/.test(S)) {
    const A = a, B = b || a, T = t || 5, sc = box / Math.max(A, B), w = B * sc, h = A * sc, tt = Math.max(4, T * sc), x0 = cx - w / 2, y0 = cy - h / 2;
    body = `<path class="s" d="M${x0},${y0}h${tt}v${h - tt}h${w - tt}v${tt}h${-w}Z"/>`;
    dims = dim(x0 - 22, y0, x0 - 22, y0 + h, `${A}`) + dim(x0, y0 + h + 22, x0 + w, y0 + h + 22, `${B} mm`) + `<text class="dt" x="${x0 + tt + 8}" y="${y0 + 16}">t ${T}</text>`;
  } else {
    let A = a, B = b || a; if (/flat/.test(S) || (/bar/.test(S) && b && !/square/.test(S))) { A = Math.max(a, b || a); B = Math.min(a, b || a) }
    const hollow = /box|shs|rhs|hollow|square tube|rectangular tube/.test(S), T = t || (a >= 60 ? 3 : 2), sc = box / Math.max(A, B), w = Math.max(6, A * sc), h = Math.max(6, B * sc), x0 = cx - w / 2, y0 = cy - h / 2, tt = Math.max(4, T * sc);
    body = hollow ? `<path class="s" fill-rule="evenodd" d="M${x0},${y0}h${w}v${h}h${-w}ZM${x0 + tt},${y0 + tt}v${h - 2 * tt}h${w - 2 * tt}v${-(h - 2 * tt)}Z"/>` : `<rect class="s" x="${x0}" y="${y0}" width="${w}" height="${h}"/>`;
    dims = dim(x0, y0 + h + 22, x0 + w, y0 + h + 22, `${A} mm`) + dim(x0 - 22, y0, x0 - 22, y0 + h, `${B}`) + (hollow ? `<text class="dt" x="${cx}" y="${cy + 4}" text-anchor="middle">t ${T}</text>` : '');
  }
  return `<svg class="bz-draw" viewBox="0 0 ${W} ${H + 30}" style="max-height:300px">${body}${dims}<text x="${W / 2}" y="${H + 24}" text-anchor="middle">${esc(sec.name)}</text></svg>`;
}
// Elevation of a gate (or pair): frame, mid rails, pickets, with overall dimensions.
function gateSvg(g) {
  const W = 640, maxW = 540, maxH = 300, sc = Math.min(maxW / g.W, maxH / g.H), w = g.W * sc, h = g.H * sc, x0 = (W - w) / 2 + 10, y0 = 30, fw = Math.max(3, g.parts[0].sec.face * sc), pw = Math.max(1.5, g.parts[2].sec.face * sc);
  const lw = w / g.leaves, rails = g.H > 1300 ? 2 : 1; let out = '';
  for (let L = 0; L < g.leaves; L++) {
    const lx = x0 + L * lw, gap = g.leaves > 1 ? 2 : 0, ww = lw - gap;
    out += `<rect class="s" x="${lx}" y="${y0}" width="${ww}" height="${h}" style="fill:none;stroke-width:${fw}"/>`;
    for (let r = 1; r <= rails; r++) out += `<line x1="${lx}" x2="${lx + ww}" y1="${y0 + h * r / (rails + 1)}" y2="${y0 + h * r / (rails + 1)}" stroke="var(--c)" stroke-width="${fw * .8}"/>`;
    const clear = ww - 2 * fw, n = g.n, sp = (clear - n * pw) / (n + 1);
    for (let i = 0; i < n; i++) out += `<rect x="${(lx + fw + sp * (i + 1) + pw * i).toFixed(1)}" y="${y0 + fw / 2}" width="${pw.toFixed(1)}" height="${h - fw}" fill="var(--c2,#9ff)" opacity=".85" class="in" style="${dl(i, .02)}"/>`;
  }
  out += `<line x1="${x0 - 30}" x2="${x0 + w + 30}" y1="${y0 + h + 4}" y2="${y0 + h + 4}" stroke="rgba(255,255,255,.3)" stroke-dasharray="6 6"/>`;
  return `<svg class="bz-draw" viewBox="0 0 ${W} ${h + 90}" style="filter:drop-shadow(0 0 4px var(--c))">${out}${dim(x0, y0 + h + 32, x0 + w, y0 + h + 32, mmTxt(g.W))}${dim(x0 - 18, y0, x0 - 18, y0 + h, mmTxt(g.H))}</svg>`;
}
// Plan view of an opening with leaves and their swing arcs.
function leavesSvg(O, hg, cg, leaves) {
  const W = 640, sc = 520 / O, x0 = 60, y0 = 40, post = 14, total = O * sc; let out = `<rect x="${x0 - post}" y="${y0 - 4}" width="${post}" height="${post}" fill="#888"/><rect x="${x0 + total}" y="${y0 - 4}" width="${post}" height="${post}" fill="#888"/>`;
  let x = x0 + hg * sc; const lw = leaves.map(l => l * sc);
  lw.forEach((L, i) => { const right = i === lw.length - 1 && lw.length > 1, hx = right ? x + L : x;
    out += `<line x1="${x}" y1="${y0 + 3}" x2="${x + L}" y2="${y0 + 3}" stroke="var(--c)" stroke-width="6" class="in" style="${dl(i, .2)}"/>`;
    out += `<path d="M${right ? hx - L : hx + L},${y0 + 3} A${L},${L} 0 0,${right ? 0 : 1} ${hx},${y0 + 3 + L}" class="d" stroke-dasharray="5 5" style="stroke:var(--c2,#9ff)"/><line x1="${hx}" y1="${y0 + 3}" x2="${hx}" y2="${y0 + 3 + L}" stroke="var(--c2,#9ff)" stroke-dasharray="3 5"/>`;
    out += dim(x, y0 - 14, x + L, y0 - 14, Math.floor(leaves[i]) + ' mm');
    x += L + cg * sc; });
  const deep = Math.max(...lw);
  return `<svg class="bz-draw" viewBox="0 0 ${W} ${y0 + deep + 50}">${out}${dim(x0, y0 + deep + 30, x0 + total, y0 + deep + 30, Math.round(O) + ' mm opening')}</svg>`;
}
// Elevation of pickets across a gap with the even gap marked.
function picketSvg(Wd, b, n, gap) {
  const W = 640, sc = 560 / Wd, x0 = 40, y0 = 30, h = 160; let out = `<rect x="${x0 - 8}" y="${y0 - 10}" width="8" height="${h + 20}" fill="#888"/><rect x="${x0 + Wd * sc}" y="${y0 - 10}" width="8" height="${h + 20}" fill="#888"/>`;
  for (let i = 0; i < n; i++) out += `<rect x="${(x0 + (gap * (i + 1) + b * i) * sc).toFixed(1)}" y="${y0}" width="${Math.max(1.5, b * sc).toFixed(1)}" height="${h}" class="s in" style="${dl(i, .03)}"/>`;
  return `<svg class="bz-draw" viewBox="0 0 ${W} ${h + 90}">${out}${n ? dim(x0, y0 + h + 18, x0 + gap * sc, y0 + h + 18, gap.toFixed(1)) : ''}${dim(x0, y0 + h + 50, x0 + Wd * sc, y0 + h + 50, Math.round(Wd) + ' mm')}</svg>`;
}
// A stock bar cut into pieces, kerfs and the offcut.
function cutSvg(stock, piece, per, off, kerf) {
  const W = 640, sc = 600 / stock, x0 = 20, y0 = 30; let out = '', x = x0;
  for (let i = 0; i < per; i++) { out += `<rect x="${x.toFixed(1)}" y="${y0}" width="${(piece * sc).toFixed(1)}" height="34" class="s in" style="${dl(i, .08)}"/>${piece * sc > 34 ? `<text x="${(x + piece * sc / 2).toFixed(1)}" y="${y0 + 22}" text-anchor="middle">${i + 1}</text>` : ''}`; x += (piece + kerf) * sc }
  if (off > 0) out += `<rect x="${(x0 + (stock - off) * sc).toFixed(1)}" y="${y0}" width="${(off * sc).toFixed(1)}" height="34" fill="#ff6b6b" opacity=".6"/>`;
  return `<svg class="bz-draw" viewBox="0 0 ${W} 120">${out}${dim(x0, y0 + 56, x0 + piece * sc, y0 + 56, Math.round(piece) + ' mm')}${off > 0 ? `<text class="dt" x="${W - 20}" y="${y0 - 8}" text-anchor="end">offcut ${Math.round(off)} mm</text>` : ''}${dim(x0, y0 + 84, x0 + stock * sc, y0 + 84, mmTxt(stock) + ' stock')}</svg>`;
}
// An isometric parcel with its three dimensions.
function boxSvg(L, Wd, H) {
  const m = Math.max(L, Wd, H), s = 150 / m, l = L * s, w = Wd * s * .6, h = H * s, x0 = 120, y0 = 60 + w * .5 + 10;
  const p = (x, y) => `${(x0 + x).toFixed(1)},${(y0 + y).toFixed(1)}`, dx = w * .87, dy = -w * .5;
  return `<svg class="bz-draw" viewBox="0 0 440 ${y0 + h + 60}" style="max-height:280px"><polygon class="s" points="${p(0, 0)} ${p(l, 0)} ${p(l, h)} ${p(0, h)}"/><polygon class="s" style="fill:color-mix(in srgb,var(--c) 45%,transparent)" points="${p(0, 0)} ${p(dx, dy)} ${p(l + dx, dy)} ${p(l, 0)}"/><polygon class="s" style="fill:color-mix(in srgb,var(--c) 18%,transparent)" points="${p(l, 0)} ${p(l + dx, dy)} ${p(l + dx, h + dy)} ${p(l, h)}"/>
<line class="d" x1="${x0 + l / 2 - 20}" y1="${y0 + h / 2}" x2="${x0 + l / 2 + 20}" y2="${y0 + h / 2}" stroke-width="2"/><line class="d" x1="${x0 + l / 2}" y1="${y0 + h / 2 - 12}" x2="${x0 + l / 2}" y2="${y0 + h / 2 + 12}" stroke-width="2"/>
${dim(x0, y0 + h + 22, x0 + l, y0 + h + 22, Math.round(L) + ' cm')}${dim(x0 - 16, y0, x0 - 16, y0 + h, Math.round(H) + ' cm')}<text class="dt" x="${x0 + l + dx / 2 + 12}" y="${y0 + dy / 2 + 4}">${Math.round(Wd)} cm</text></svg>`;
}
// Supplier country positions (capital or main industrial city).
const PLACE_AT = { poland: [52.23, 21.01], germany: [52.52, 13.4], italy: [45.46, 9.19], spain: [40.42, -3.7], france: [48.86, 2.35], netherlands: [52.37, 4.9], holland: [52.37, 4.9], belgium: [50.85, 4.35], 'czech republic': [50.08, 14.44], czechia: [50.08, 14.44], sweden: [59.33, 18.07], denmark: [55.68, 12.57], norway: [59.91, 10.75], finland: [60.17, 24.94], portugal: [38.72, -9.14], ireland: [53.35, -6.26], austria: [48.21, 16.37], switzerland: [47.38, 8.54], romania: [44.43, 26.1], hungary: [47.5, 19.04], slovakia: [48.15, 17.11], lithuania: [54.69, 25.28], latvia: [56.95, 24.11], estonia: [59.44, 24.75], ukraine: [50.45, 30.52], greece: [37.98, 23.73], bulgaria: [42.7, 23.32], turkey: [41.01, 28.98], china: [31.23, 121.47], india: [28.61, 77.21], vietnam: [10.82, 106.63], taiwan: [25.03, 121.57], japan: [35.68, 139.69], 'south korea': [37.57, 126.98], korea: [37.57, 126.98], thailand: [13.76, 100.5], malaysia: [3.14, 101.69], indonesia: [-6.21, 106.85], uae: [25.2, 55.27], dubai: [25.2, 55.27], usa: [40.71, -74.01], 'the us': [40.71, -74.01], america: [40.71, -74.01], 'new york': [40.71, -74.01], california: [34.05, -118.24], canada: [43.65, -79.38], mexico: [19.43, -99.13], brazil: [-23.55, -46.63], australia: [-33.87, 151.21], 'new zealand': [-36.85, 174.76], 'south africa': [-26.2, 28.05], uk: [51.51, -0.13], london: [51.51, -0.13] };

export const skills = [
  // ======================= DATES =======================
  {
    id: 'biz_bank_holidays', name: 'UK bank holidays', desc: 'Upcoming bank holidays for England and Wales, Scotland or Northern Ireland.',
    re: /^(?:the )?(?:next |upcoming |remaining )?(?:uk|british|english|scottish|welsh|northern irish|gov\.?uk) bank holidays?(?: left)?(?: (?:this year|next year|(?:in |for )?(20\d\d)))?$|^bank holidays? (?:in|for) (england|wales|scotland|northern ireland|england and wales)(?: (?:this year|next year|(?:in |for )?20\d\d))?$|^when(?:'s| is) the next (?:uk |scottish |english |welsh |northern irish )bank holiday$|^when(?:'s| is) the next bank holiday in (scotland|northern ireland|england|wales)$/,
    examples: ['uk bank holidays', 'when is the next uk bank holiday', 'bank holidays in scotland', 'uk bank holidays 2027'],
    async run(m, k) {
      const s = m[0], div = DIV(s);
      k.status('CHECKING GOV.UK');
      const hol = await holidays(k, div), t = ymd(today0());
      const yr = (s.match(/20\d\d/) || [])[0] || (/next year/.test(s) ? String(today0().getFullYear() + 1) : null);
      const list = yr ? hol.list.filter(e => e.date.startsWith(yr)) : hol.list.filter(e => e.date >= t).slice(0, 10);
      if (!list.length) return bad(k, 'Bank holidays', `GOV.UK hasn't published bank holidays for ${yr || 'that period'} yet.`, ['uk bank holidays']);
      const next = hol.list.find(e => e.date >= t), nd = next && new Date(next.date + 'T12:00:00'), days = nd ? Math.round((nd - today0()) / 864e5) : null;
      k.panel('BANK HOLIDAYS · ' + DIV_NAME[div], k.ui.h(`Bank holidays · ${DIV_NAME[div]}`, yr ? `Year ${yr}` : 'Coming up')
        + (next ? `<div class="bz-flex"><div style="flex:1;min-width:200px">${k.ui.big(days === 0 ? 'Today' : days + (days === 1 ? ' day' : ' days'), `until ${next.title}`)}</div>${gaugeBox(k, days, Math.max(days, 90), 'days to go', '#ffb347')}</div>` : '')
        + STYLE + (() => { const ds = list.map(e => new Date(e.date + 'T12:00:00')), a0 = ds[0], b0 = ds[ds.length - 1], span = (b0 - a0) / 864e5; if (span > 400) return '';
          const W = 640, x = d => 20 + (d - a0) / ((b0 - a0) || 1) * (W - 40), now = today0();
          return `<svg class="bz-draw" viewBox="0 0 ${W} 90"><line x1="20" x2="${W - 20}" y1="45" y2="45" stroke="var(--c)" stroke-width="2"/>${now >= a0 && now <= b0 ? `<line x1="${x(now)}" x2="${x(now)}" y1="25" y2="65" stroke="#fff" stroke-dasharray="3 3"/><text x="${x(now)}" y="20" text-anchor="middle">today</text>` : ''}${ds.map((d, i) => `<g class="in" style="${dl(i, .08)}"><circle cx="${x(d)}" cy="45" r="7" fill="${ymd(d) >= t ? '#ffb347' : '#556'}" style="filter:drop-shadow(0 0 6px #ffb347)"/><text x="${x(d)}" y="${i % 2 ? 78 : 30}" text-anchor="middle" style="font-size:11px">${esc(d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }))}</text></g>`).join('')}</svg>` })()
        + (next && !yr ? calendar(new Date(nd.getFullYear(), nd.getMonth(), 1, 12), new Date(nd.getFullYear(), nd.getMonth() + 1, 0, 12), hol, nd) : '')
        + k.ui.list(list.map(e => { const d = new Date(e.date + 'T12:00:00'); return { title: e.title, sub: nice(d) + (e.notes ? ' · ' + e.notes : ''), meta: e.date < t ? 'passed' : Math.round((d - today0()) / 864e5) + 'd' } }))
        + k.ui.chips(['working days until christmas', 'bank holidays in scotland', `uk bank holidays ${today0().getFullYear() + 1}`]) + k.ui.note('Source: GOV.UK'));
      return k.say(yr ? `There are ${list.length} bank holidays in ${yr} for ${DIV_NAME[div]}, starting with ${list[0].title} on ${spoken(new Date(list[0].date + 'T12:00:00'))}.` : next ? `The next bank holiday is ${next.title}, ${spoken(nd)}${days > 1 ? `, in ${days} days` : days === 1 ? ', tomorrow' : ', today'}.` : 'The bank holidays are on screen.');
    },
  },
  {
    id: 'biz_working_days', name: 'Working days between dates', desc: 'Counts weekdays between two dates, skipping UK bank holidays.',
    re: /^(?:how many )?(?:working|business|work) days (?:are there )?(?:between|from) (.+?) (?:and|to|until|till) (.+?)$|^(?:how many )?(?:working|business|work) days (?:are )?(?:left )?(?:until|till|to|before) (.+?)$|^(?:how many )?(?:working|business|work) days (?:are )?(?:left )?(?:in|this) (?:the )?(month|year|this month|this year|quarter)$/,
    examples: ['working days until christmas', 'how many working days between 1 march and 30 april', 'working days left this month'],
    async run(m, k) {
      const s = m[0], div = DIV(s), t = today0();
      let a = t, b;
      if (m[1]) { a = findDate(m[1], { future: true, grace: 60 }); b = findDate(m[2], { future: true, grace: 60 }); if (a && b && b < a && !/\d{4}/.test(m[2])) b.setFullYear(b.getFullYear() + 1) }
      else if (m[3]) b = findDate(m[3], { future: true });
      else b = /year/.test(m[4]) ? new Date(t.getFullYear(), 11, 31, 12) : /quarter/.test(m[4]) ? new Date(t.getFullYear(), Math.floor(t.getMonth() / 3) * 3 + 3, 0, 12) : new Date(t.getFullYear(), t.getMonth() + 1, 0, 12);
      if (!a || !b) return bad(k, 'Working days', "I couldn't make out those dates. Try: working days between 1 march and 30 april.", ['working days until christmas', 'working days left this month']);
      k.status('COUNTING WORKING DAYS');
      const hol = await holidays(k, div);
      if (m[1]) a = addDays(a, -1); // "between" counts both ends
      const { n, bh } = workingBetween(a, b, hol), cal = Math.round((b - a) / 864e5);
      const from = m[1] ? addDays(a, 1) : t;
      k.panel('WORKING DAYS', k.ui.h(`${short(from)} → ${short(b)}`, `${DIV_NAME[div]}, weekends and bank holidays excluded`)
        + `<div class="bz-flex"><div style="flex:1;min-width:200px">${k.ui.big(String(Math.abs(n)), 'working days')}</div>${gaugeBox(k, Math.abs(n), Math.max(1, Math.abs(cal)), 'work days', 'var(--c)')}</div>`
        + STYLE + (Math.abs(cal) <= 186 ? calendar(from, b, hol, b) : stack([{ label: 'Working', value: Math.abs(n), show: Math.abs(n), color: '#4dd8ff' }, { label: 'Weekend', value: Math.abs(cal) - Math.abs(n) - bh.length, show: Math.abs(cal) - Math.abs(n) - bh.length, color: '#556' }, { label: 'Bank holidays', value: bh.length, show: bh.length, color: '#ffb347' }]))
        + k.ui.kv([['Calendar days', Math.abs(cal)], ['Weeks', r1(Math.abs(cal) / 7)], ['Weekend days', Math.abs(cal) - Math.abs(n) - bh.length], ['Bank holidays', bh.length]])
        + (bh.length ? k.ui.list(bh.map(d => ({ title: hol.byDate[ymd(d)], sub: nice(d) }))) : '')
        + k.ui.chips(['10 working days from today', 'uk bank holidays', 'working days left this year']));
      return k.say(`There ${Math.abs(n) === 1 ? 'is' : 'are'} ${Math.abs(n)} working day${Math.abs(n) === 1 ? '' : 's'}${m[1] ? ' in that period' : ` until ${spoken(b)}`}${bh.length ? `, allowing for ${bh.length} bank holiday${bh.length > 1 ? 's' : ''}` : ''}.`);
    },
  },
  {
    id: 'biz_add_working_days', name: 'Lead time date', desc: 'The date N working days (or weeks) from a start date, skipping bank holidays.',
    re: /^(?:what(?:'s| is) |when is |what date is )?(?:a lead time of )?(\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|thirty) (working days?|business days?|working weeks?|weeks?)(?: lead time)? (?:from|after) (.+)$|^lead time (?:of )?(\d+|one|two|three|four|five|six|eight|ten|twelve) (working days?|business days?|weeks?)(?: from (.+))?$/,
    examples: ['10 working days from today', 'lead time of 3 weeks from 5 january', 'what date is 15 working days from monday'],
    async run(m, k) {
      const n = +words(m[1] || m[4]), unit = m[2] || m[5], start = findDate(m[3] || m[6] || 'today') || null;
      if (!(n > 0) || !start) return bad(k, 'Lead time', "I couldn't work out the start date.", ['10 working days from today']);
      const days = /week/.test(unit) ? n * 5 : n;
      k.status('COUNTING FORWARD');
      const hol = await holidays(k, DIV(m[0]));
      let d = new Date(start), c = 0; const bh = [];
      while (c < days) { d = addDays(d, 1); if (d.getDay() % 6 === 0) continue; if (hol.set.has(ymd(d))) { bh.push(d); continue } c++ }
      k.panel('LEAD TIME', k.ui.h(`${n} ${unit} from ${short(start)}`, `${days} working days, ${DIV_NAME[DIV(m[0])]} bank holidays excluded`)
        + k.ui.big(d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), d.toLocaleDateString('en-GB', { weekday: 'long', year: 'numeric' }))
        + STYLE + (days <= 130 ? calendar(addDays(start, 1), d, hol, d) : '')
        + k.ui.kv([['Calendar days', Math.round((d - start) / 864e5)], ['Bank holidays skipped', bh.length]])
        + (bh.length ? k.ui.list(bh.map(x => ({ title: hol.byDate[ymd(x)], sub: nice(x) }))) : '')
        + k.ui.table(['Lead time', 'Ready by'], [5, 10, 15, 20, 30].map(w => { let x = new Date(start), cc = 0; while (cc < w) { x = addDays(x, 1); if (isWork(x, hol)) cc++ } return [`${w} working days`, short(x)] })));
      return k.say(`${n} ${unit} from ${spoken(start)} takes you to ${spoken(d)}.`);
    },
  },
  {
    id: 'biz_invoice_due', name: 'Invoice due date', desc: 'Due date for an invoice on net 7, 14, 30, 60 days or end-of-month terms.',
    re: /^(?:when is (?:an? |the |my |our )?invoice\b|(?:invoice|payment) due date\b|due date (?:for|of|on) (?:an? |the )?invoice\b|net ?(?:\d+|seven|fourteen|thirty|sixty|ninety) (?:days )?(?:from|on)\b)(.*)$/,
    examples: ['invoice due date net 30', 'when is an invoice dated 1 december due on net 60', 'net 30 from 15 november', 'payment due date 30 days end of month from 20 november'],
    async run(m, k) {
      const s = words(m[0]);
      const tm = s.match(/net ?(\d+)|(\d+) days?(?! from today)/), terms = tm ? +(tm[1] || tm[2]) : 30, eom = /end of (?:the )?month|\beom\b/.test(s);
      const dateTxt = s.replace(/net ?\d+|\d+ days?|end of (?:the )?month|\beom\b/g, ' ');
      const inv = findDate(dateTxt) || today0();
      const base = eom ? new Date(inv.getFullYear(), inv.getMonth() + 1, 0, 12) : inv;
      const due = addDays(base, terms);
      k.status('CHECKING THE CALENDAR');
      const hol = await holidays(k, 'england-and-wales'), work = nextWork(new Date(due), hol), shifted = ymd(work) !== ymd(due);
      const left = Math.round((due - today0()) / 864e5);
      k.panel('INVOICE DUE', k.ui.h(`Invoice dated ${short(inv)}`, `${terms} days${eom ? ' end of month' : ''}`)
        + `<div class="bz-flex"><div style="flex:1;min-width:200px">${k.ui.big(due.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }), due.toLocaleDateString('en-GB', { weekday: 'long' }), left < 0 ? 'down' : '')}</div>${gaugeBox(k, Math.max(0, Math.min(Math.round((today0() - base) / 864e5), terms)), terms || 1, left < 0 ? 'overdue' : 'days used', left < 0 ? '#ff4d5e' : null)}</div>`
        + STYLE + ((due - inv) / 864e5 <= 130 ? calendar(inv, due, hol, due) : '')
        + k.ui.kv([[left < 0 ? 'Overdue by' : 'Days left', Math.abs(left) + ' days'], shifted ? ['Next working day', short(work)] : null, ['Terms', `${terms} days${eom ? ' EOM' : ''}`]])
        + k.ui.table(['Terms', 'Due date'], [[7, 0], [14, 0], [30, 0], [30, 1], [60, 0], [90, 0]].map(([d, e]) => [`${d} days${e ? ' EOM' : ''}`, short(addDays(e ? new Date(inv.getFullYear(), inv.getMonth() + 1, 0, 12) : inv, d))]))
        + k.ui.chips([`late payment interest on 5000 for ${Math.max(left < 0 ? -left : 30, 1)} days`, 'working days until christmas'])
        + k.ui.note('UK default for business-to-business invoices with no agreed terms is 30 days.'));
      return k.say(`It's due on ${spoken(due)}${shifted ? `, which isn't a working day, so expect payment by ${spoken(work)}` : ''}${left < 0 ? `. That's ${-left} days overdue.` : '.'}`);
    },
  },
  {
    id: 'biz_late_payment', name: 'Late payment interest', desc: 'Statutory interest and fixed compensation on an overdue UK business invoice.',
    re: /^(?:statutory |late payment |overdue )(?:interest|charges?|compensation|fees?)(?: (?:on|for))? (?:an? )?(?:invoice (?:of|for) )?£?([\d,.]+k?)(.*)$/,
    examples: ['late payment interest on 5000 for 45 days', 'statutory interest on an invoice of 1200 60 days late'],
    async run(m, k) {
      const amt = money(m[1]), rest = words(m[2] || ''), dm = rest.match(/(\d+)\s*days?/), days = dm ? +dm[1] : 30;
      const bm = rest.match(/base rate (?:of |at |is )?([\d.]+)/), base = bm ? +bm[1] : 3.75, rate = 8 + base;
      if (!(amt > 0)) return bad(k, 'Late payment', 'Tell me the invoice amount, say: late payment interest on 5000 for 45 days.', ['late payment interest on 5000 for 45 days']);
      const daily = amt * rate / 100 / 365, interest = daily * days, comp = amt < 1000 ? 40 : amt < 10000 ? 70 : 100;
      k.panel('LATE PAYMENT', k.ui.h(`${gbp(amt)} invoice, ${days} days late`, 'Late Payment of Commercial Debts (Interest) Act 1998')
        + k.ui.big(gbp(interest + comp), 'you can claim')
        + STYLE + stack([{ label: 'Interest', value: interest, show: gbp(interest), color: '#ff6b6b' }, { label: 'Fixed compensation', value: comp, show: gbp0(comp), color: '#ffd166' }])
        + k.ui.p('Claim as the debt ages') + k.ui.bars([30, 60, 90, 180, 365].map(d => ({ label: d + ' days', value: daily * d + comp, show: gbp(daily * d + comp) })))
        + k.ui.kv([['Interest', gbp(interest)], ['Fixed compensation', gbp0(comp)], ['Daily interest', gbp(daily)], ['Rate', `${rate}% a year`]])
        + k.ui.table(['Days late', 'Interest', 'Total claim'], [30, 60, 90, 180].map(d => [d, gbp(daily * d), gbp(daily * d + comp)]))
        + k.ui.note(`Statutory rate is 8% above the Bank of England base rate; ${bm ? 'using' : 'assuming'} ${base}%. Say "base rate 4" to change it. Guide only.`));
      return k.say(`You could claim ${sayGbp(interest)} interest plus ${comp} pounds fixed compensation, ${sayGbp(interest + comp)} in all.`);
    },
  },
  {
    id: 'biz_vat_deadlines', name: 'VAT return deadlines', desc: 'Upcoming UK VAT return and payment deadlines for each quarter stagger.',
    re: /^(?:when(?:'s| is| are) )?(?:my |our |the |next )?vat (?:return )?(?:due|deadlines?|dates?|due dates?)$|^vat (?:return )?quarters?(?: dates| deadlines)?$/,
    examples: ['when is my vat return due', 'vat deadlines', 'vat quarters'],
    async run(m, k) {
      const t = today0(), rows = [];
      for (const [stag, first] of [['Stagger 1 (Mar, Jun, Sep, Dec)', 2], ['Stagger 2 (Apr, Jul, Oct, Jan)', 3], ['Stagger 3 (May, Aug, Nov, Feb)', 4]]) {
        for (let i = -1; i < 8; i++) {
          const end = new Date(t.getFullYear(), first + i * 3 + 1 - 12 * 0, 0, 12); // last day of quarter month
          const due = addDays(new Date(end.getFullYear(), end.getMonth() + 2, 0, 12), 7);
          if (due >= t) { rows.push([stag, end.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }), short(due), Math.round((due - t) / 864e5) + ' days']); break }
        }
      }
      k.panel('VAT DEADLINES', k.ui.h('Next VAT return deadlines', 'Return and payment due 1 month and 7 days after the period ends')
        + `<div class="bz-flex">${rows.map((r, i) => `<div style="width:min(180px,30%);text-align:center">${k.ui.gauge(parseInt(r[3]), 100, 'days left', ['#4dd8ff', '#ffd166', '#c58bff'][i])}<small>${esc(r[0].replace(/ \(.*/, ''))}<br>${esc(r[2])}</small></div>`).join('')}</div>`
        + k.ui.table(['Your quarters', 'Period ends', 'File and pay by', 'Left'], rows)
        + k.ui.chips(['add vat to 1250', 'quote for 1200 plus vat']) + k.ui.note('Direct Debit payments are collected 3 working days after the deadline. Check your stagger in your HMRC VAT account.'));
      const soon = rows.slice().sort((a, b) => parseInt(a[3]) - parseInt(b[3]))[0];
      return k.say(`The nearest VAT deadline is ${soon[2]}, for quarters ending ${soon[1]}. All three staggers are on screen.`);
    },
  },

  // ======================= PRICING =======================
  {
    id: 'biz_markup_margin', name: 'Markup vs margin', desc: 'Markup and margin from a cost and a selling price, side by side.',
    re: /^(?:markup|mark-up|mark up|margin|profit margin|markup (?:and|vs|versus|or) margin|margin (?:and|vs|versus|or) markup)(?: (?:on|for|of|with|if))? (?=.*\d)(.+)$/,
    examples: ['markup vs margin cost 400 price 650', 'margin on 400 selling at 650', 'profit margin if cost is 1200 and i charge 1800'],
    async run(m, k) {
      const s = words(m[1]);
      const cm = s.match(/(?:cost(?:s| is| of| price)?|bought (?:at|for)|buy (?:at|for)|paid)\s*£?([\d,.]+k?)/), pm = s.match(/(?:sell(?:ing)?(?: price)?(?: at| for| of| is)?|sold (?:at|for)|price(?: of| is)?|charge|charging|for)\s*£?([\d,.]+k?)/);
      const nums = (s.match(/\d[\d,.]*k?/g) || []).map(money);
      let cost = cm ? money(cm[1]) : nums[0], price = pm && (!cm || pm.index !== cm.index) ? money(pm[1]) : nums[1];
      if (cost != null && price != null && cost === price && nums.length > 1) [cost, price] = nums;
      if (!(cost > 0) || !(price > 0)) return bad(k, 'Markup and margin', 'I need a cost and a selling price, say: margin on 400 selling at 650.', ['margin on 400 selling at 650', 'price for a 30 percent margin on 400']);
      const profit = price - cost, markup = profit / cost * 100, margin = profit / price * 100;
      k.panel('MARKUP VS MARGIN', k.ui.h(`Cost ${gbp(cost)} → price ${gbp(price)}`, 'Markup is profit over cost; margin is profit over price')
        + `<div class="bz-flex">${gaugeBox(k, +markup.toFixed(1), Math.max(100, markup), 'markup %', '#4dd8ff')}${gaugeBox(k, +margin.toFixed(1), 100, 'margin %', '#7dffb0')}</div>`
        + STYLE + stack([{ label: 'Cost', value: cost, show: gbp(cost), color: '#ff9f5a' }, { label: 'Profit', value: profit, show: gbp(profit), color: '#7dffb0' }, { label: 'VAT', value: price * .2, show: gbp(price * .2), color: '#556' }])
        + k.ui.kv([['Profit', gbp(profit)], ['Markup', markup.toFixed(1) + '%'], ['Margin', margin.toFixed(1) + '%'], ['Price inc VAT', gbp(price * 1.2)]])
        + k.ui.bars([{ label: 'Markup', value: markup, show: markup.toFixed(1) + '%' }, { label: 'Margin', value: margin, show: margin.toFixed(1) + '%' }])
        + k.ui.table(['Margin', 'Equals markup', 'Price on this cost'], [20, 25, 30, 35, 40, 50].map(g => [g + '%', (g / (100 - g) * 100).toFixed(1) + '%', gbp(cost / (1 - g / 100))]))
        + k.ui.chips([`price for a 30 percent margin on ${cost}`, `add vat to ${price}`]));
      return k.say(`That's a markup of ${markup.toFixed(1)} percent and a margin of ${margin.toFixed(1)} percent, ${sayGbp(profit)} profit.`);
    },
  },
  {
    id: 'biz_price_for_margin', name: 'Price for a target margin', desc: 'The selling price that hits a target margin or markup on a cost.',
    re: /^(?:what(?: price)? should i charge|what (?:to|do i) charge|(?:selling |sell )?price|what price) (?:for|to (?:get|make)) (?:an? )?([\d.]+) ?(?:%|percent|per cent) (margin|markup|mark up|mark-up) on (?:a cost of |cost of |costs of )?£?([\d,.]+k?)$/,
    examples: ['price for a 30 percent margin on 400', 'what should i charge for 25% markup on 1200'],
    async run(m, k) {
      const p = parseFloat(m[1]), isMargin = m[2] === 'margin', cost = money(m[3]);
      if (!(cost > 0) || !(p >= 0) || (isMargin && p >= 100)) return bad(k, 'Pricing', 'A margin has to be under 100 percent, sir.', ['price for a 30 percent margin on 400']);
      const price = isMargin ? cost / (1 - p / 100) : cost * (1 + p / 100), profit = price - cost;
      k.panel('TARGET PRICE', k.ui.h(`${p}% ${isMargin ? 'margin' : 'markup'} on ${gbp(cost)}`, '')
        + k.ui.big(gbp(price), 'ex VAT')
        + STYLE + stack([{ label: 'Cost', value: cost, show: gbp(cost), color: '#ff9f5a' }, { label: 'Profit', value: profit, show: gbp(profit), color: '#7dffb0' }, { label: 'VAT', value: price * .2, show: gbp(price * .2), color: '#556' }])
        + k.ui.kv([['Inc VAT', gbp(price * 1.2)], ['Profit', gbp(profit)], [isMargin ? 'Equals markup' : 'Equals margin', (isMargin ? profit / cost : profit / price) * 100 > 0 ? ((isMargin ? profit / cost : profit / price) * 100).toFixed(1) + '%' : '0%']])
        + k.ui.table(['Target', 'Margin price', 'Markup price'], [15, 20, 25, 30, 40, 50].map(x => [x + '%', gbp(cost / (1 - x / 100)), gbp(cost * (1 + x / 100))])));
      return k.say(`Charge ${sayGbp(price)} plus VAT for a ${p} percent ${isMargin ? 'margin' : 'markup'}. That's ${sayGbp(profit)} profit.`);
    },
  },
  {
    id: 'biz_quote_vat', name: 'Quote with VAT', desc: 'Net, VAT and gross for a quote or invoice total.',
    re: /^(?:quote|invoice|price|total|bill) (?:for|of|total for|total of|is) £?([\d,.]+k?) (plus|with|inc|incl|including|ex|excl|excluding|exc|without|\+) vat$/,
    examples: ['quote for 1200 plus vat', 'invoice for 3600 including vat', 'price of 850 ex vat'],
    async run(m, k) {
      const v = money(m[1]), inc = /^inc/.test(m[2]);
      if (!(v > 0)) return bad(k, 'VAT', 'I need an amount.', ['quote for 1200 plus vat']);
      const net = inc ? v / 1.2 : v, vat = net * .2, gross = net + vat;
      k.panel('QUOTE · VAT', k.ui.h(`${gbp(v)} ${inc ? 'including' : 'plus'} VAT`, 'UK standard rate 20%')
        + k.ui.big(gbp(gross), 'total inc VAT') + STYLE + stack([{ label: 'Net', value: net, show: gbp(net), color: '#4dd8ff' }, { label: 'VAT', value: vat, show: gbp(vat), color: '#ffd166' }])
        + k.ui.table(['', 'Amount'], [['Net', gbp(net)], ['VAT @ 20%', gbp(vat)], ['Total', gbp(gross)]])
        + k.ui.kv([['50% deposit', gbp(gross / 2)], ['30% deposit', gbp(gross * .3)], ['Balance after 50%', gbp(gross / 2)]])
        + k.ui.chips([`margin on ${Math.round(net * .65)} selling at ${Math.round(net)}`, 'vat deadlines']));
      return k.say(inc ? `That's ${sayGbp(net)} net plus ${sayGbp(vat)} VAT.` : `With VAT the total is ${sayGbp(gross)}, of which ${sayGbp(vat)} is VAT.`);
    },
  },
  {
    id: 'biz_quote', name: 'Job quote calculator', desc: 'Builds a quote from materials, labour hours, markup, coating and fitting, with VAT.',
    re: /^(?:quote|price up|work out a quote|build a quote|quote calculator)(?: for| with)? (?=.*\b(?:materials?|labour|labor|hours?|steel)\b)(.+)$/,
    examples: ['quote materials 850 labour 12 hours at 35 markup 25 percent', 'price up steel 420 and 8 hours labour with powder coating 180 and fitting 250'],
    async run(m, k) {
      const s = words(m[1]);
      const g = re => { const x = s.match(re); return x ? money(x[1]) : 0 };
      const mat = g(/(?:materials?|steel|parts)\s*(?:of|at|cost|costs|is|for)?\s*£?([\d,.]+k?)/);
      const hm = s.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?)/), hrs = hm ? +hm[1] : 0;
      const rm = s.match(/(?:at|@|rate(?: of)?)\s*£?([\d.]+)\s*(?:an? hour|per hour|ph|\/h|hourly)?(?!\s*(?:%|percent))/), rate = rm && !/(?:markup|margin)\s*$/.test(s.slice(0, rm.index)) ? +rm[1] : 35;
      const mk = s.match(/(?:markup|mark up|mark-up|margin)\s*(?:of\s*)?([\d.]+)/), markup = mk ? +mk[1] : 25;
      const coat = g(/(?:powder ?coat(?:ing)?|paint(?:ing)?|galvanis(?:ing|ed)|coating)\s*(?:of|at|is)?\s*£?([\d,.]+k?)/);
      const fit = g(/(?:fitting|installation|install|delivery)\s*(?:of|at|is)?\s*£?([\d,.]+k?)/);
      if (!mat && !hrs) return bad(k, 'Quote', 'Give me materials and labour, say: quote materials 850 labour 12 hours at 35.', ['quote materials 850 labour 12 hours at 35 markup 25 percent']);
      const matSell = mat * (1 + markup / 100), lab = hrs * rate, net = matSell + lab + coat + fit, vat = net * .2, costBase = mat + coat + fit;
      k.panel('QUOTE', k.ui.h('Job quote', `Materials marked up ${markup}%, labour at ${gbp0(rate)}/hour`)
        + k.ui.table(['Line', 'Amount'], [['Materials ' + gbp(mat) + ` + ${markup}%`, gbp(matSell)], [`Labour ${hrs} h × ${gbp0(rate)}`, gbp(lab)], coat ? ['Coating', gbp(coat)] : null, fit ? ['Fitting / delivery', gbp(fit)] : null, ['Net', gbp(net)], ['VAT 20%', gbp(vat)], ['Total', gbp(net + vat)]].filter(Boolean))
        + k.ui.big(gbp(net + vat), 'inc VAT')
        + STYLE + stack([{ label: 'Materials', value: mat, show: gbp0(mat), color: '#ff9f5a' }, { label: 'Markup', value: matSell - mat, show: gbp0(matSell - mat), color: '#7dffb0' }, { label: 'Labour', value: lab, show: gbp0(lab), color: '#4dd8ff' }, { label: 'Coating', value: coat, show: gbp0(coat), color: '#c58bff' }, { label: 'Fitting', value: fit, show: gbp0(fit), color: '#8fb3ff' }, { label: 'VAT', value: vat, show: gbp0(vat), color: '#556' }])
        + k.ui.kv([['Gross profit', gbp(net - costBase)], ['Margin (labour as profit)', ((net - costBase) / net * 100).toFixed(1) + '%'], ['50% deposit', gbp((net + vat) / 2)]])
        + k.ui.note('Defaults if not said: labour £35/hour, 25% markup on materials. Coating and fitting passed through at cost.'));
      return k.say(`The quote comes to ${sayGbp(net)} plus VAT, ${sayGbp(net + vat)} in total.`);
    },
  },
  {
    id: 'biz_corp_tax', name: 'Corporation tax', desc: 'UK corporation tax on company profits, with marginal relief.',
    re: /^(?:how much )?corp(?:oration)? tax (?:on|for|would we pay on) (?:a )?(?:profits? of |profit of )?£?([\d,.]+k?)(?: profits?)?$/,
    examples: ['corporation tax on 80000', 'corporation tax on profits of 250k'],
    async run(m, k) {
      const p = money(m[1]);
      if (!(p >= 0)) return bad(k, 'Corporation tax', 'I need a profit figure.', ['corporation tax on 80000']);
      const ct = x => x <= 50000 ? x * .19 : x >= 250000 ? x * .25 : x * .25 - (250000 - x) * 3 / 200;
      const tax = ct(p), eff = p ? tax / p * 100 : 0;
      k.panel('CORPORATION TAX', k.ui.h(`Profits of ${gbp0(p)}`, 'UK rates: 19% up to £50k, 25% over £250k, marginal relief between')
        + `<div class="bz-flex"><div style="flex:1;min-width:200px">${k.ui.big(gbp0(tax), 'tax due')}</div>${gaugeBox(k, +eff.toFixed(1), 25, 'effective rate %')}</div>`
        + STYLE + stack([{ label: 'Kept', value: p - tax, show: gbp0(p - tax), color: '#7dffb0' }, { label: 'Corporation tax', value: tax, show: gbp0(tax), color: '#ff6b6b' }])
        + k.ui.kv([['Effective rate', eff.toFixed(2) + '%'], ['Profit after tax', gbp0(p - tax)], ['Marginal rate', p > 50000 && p < 250000 ? '26.5%' : p >= 250000 ? '25%' : '19%']])
        + k.ui.table(['Profit', 'Tax', 'Effective'], [25000, 50000, 100000, 150000, 250000, 500000].map(x => [gbp0(x), gbp0(ct(x)), (ct(x) / x * 100).toFixed(1) + '%']))
        + k.ui.note('Single company, 12-month period, no associated companies. Due 9 months and 1 day after the year end. Guide only.'));
      return k.say(`Corporation tax on ${sayGbp0(p)} would be about ${sayGbp0(tax)}, an effective rate of ${eff.toFixed(1)} percent.`);
    },
  },
  {
    id: 'biz_mileage', name: 'Mileage allowance', desc: 'HMRC approved mileage allowance for business miles.',
    re: /^(?:business )?mileage (?:allowance|claim|expenses|rate)(?: (?:for|on))? ([\d,]+) (?:business )?miles(?: (?:in|by) (?:a |the )?(car|van|motorbike|motorcycle|bike|bicycle))?$|^how much can i claim for ([\d,]+) (?:business )?miles$/,
    examples: ['mileage allowance for 300 miles', 'how much can i claim for 12000 business miles'],
    async run(m, k) {
      const mi = parseFloat((m[1] || m[3]).replace(/,/g, '')), veh = m[2] || 'car';
      const amt = /motor/.test(veh) ? mi * .24 : /bi(?:ke|cycle)$/.test(veh) && !/motor/.test(veh) ? mi * .2 : Math.min(mi, 10000) * .45 + Math.max(0, mi - 10000) * .25;
      k.panel('MILEAGE', k.ui.h(`${k_num(mi, 0)} business miles`, 'HMRC approved mileage allowance payments')
        + k.ui.big(gbp(amt), 'tax-free')
        + (/car|van/.test(veh) ? STYLE + stack([{ label: 'First 10,000 at 45p', value: Math.min(mi, 10000) * .45, show: gbp(Math.min(mi, 10000) * .45), color: '#4dd8ff' }, { label: 'Over 10,000 at 25p', value: Math.max(0, mi - 10000) * .25, show: gbp(Math.max(0, mi - 10000) * .25), color: '#ffd166' }]) + gaugeBox(k, Math.min(mi, 10000), 10000, 'miles at 45p', 'var(--c)') : '')
        + k.ui.table(['Vehicle', 'Rate'], [['Car or van, first 10,000 miles', '45p'], ['Car or van, after 10,000', '25p'], ['Motorcycle', '24p'], ['Bicycle', '20p'], ['Each passenger', '5p']])
        + k.ui.note('For your own vehicle used for business. Company vans use HMRC advisory fuel rates instead.'));
      return k.say(`You can claim ${sayGbp(amt)} for ${k_num(mi, 0)} miles.`);
    },
  },

  // ======================= FABRICATION =======================
  {
    id: 'biz_steel_weight', name: 'Steel weight calculator', desc: 'Weight of flat bar, box section, round or square bar, tube, angle or sheet (7850 kg/m³).',
    re: new RegExp(`^(?!.*\\bgates?\\b)(?:steel weight|weight|how heavy is|how much does|what does)(?: of| for)? (?:an? |the )?(.*\\b(?:${SHAPES})\\b.*?)(?: weigh)?$`),
    examples: ['steel weight 50x50x3 box section 6 metres', 'weight of 40 by 10 flat bar 6m', 'how much does 20mm round bar weigh', 'steel weight 3mm sheet 2500x1250'],
    async run(m, k) {
      const s = words(m[1]);
      const qm = s.match(/(\d+)\s*(?:lengths?|pieces|pcs|bars|sheets|off)\b/), qty = qm ? +qm[1] : 1;
      const sq = qm ? s.replace(qm[0], ' ') : s;
      if (/\b(?:sheet|plate)\b/.test(sq)) {
        const d = sq.match(/(\d+(?:\.\d+)?)\s*(?:mm)?\s*(?:x|by)\s*(\d+(?:\.\d+)?)(?:\s*(?:mm)?\s*(?:x|by)\s*(\d+(?:\.\d+)?))?/);
        let dims = d ? [d[1], d[2], d[3]].filter(Boolean).map(Number) : [];
        let th = (sq.match(/(\d+(?:\.\d+)?)\s*mm\s*(?:thick\s*)?(?:sheet|plate)/) || [])[1];
        if (!th && dims.length === 3) { th = Math.min(...dims); dims = dims.filter(x => x !== th).concat(dims.filter(x => x === th).slice(1)) }
        th = +th; if (/8 ?(?:x|by) ?4/.test(sq)) dims = [2438, 1219];
        let [L, W] = dims.length >= 2 ? dims : [2500, 1250]; if (L < 20) L *= 1000; if (W < 20) W *= 1000;
        if (!(th > 0)) return bad(k, 'Steel weight', 'Tell me the sheet thickness, say: steel weight 3mm sheet 2500x1250.', ['steel weight 3mm sheet 2500x1250']);
        const perM2 = th * DENS / 1000, one = perM2 * L * W / 1e6;
        k.panel('STEEL WEIGHT · SHEET', k.ui.h(`${th} mm sheet, ${L} × ${W}`, `Mild steel, ${DENS} kg/m³`)
          + k.ui.big(k_num(one * qty, 1) + ' kg', qty > 1 ? `${qty} sheets` : 'per sheet')
          + STYLE + (() => { const sc = Math.min(460 / L, 220 / W), w = L * sc, h = W * sc, x0 = 60, y0 = 30, tt = Math.max(6, th * 4);
            return `<svg class="bz-draw" viewBox="0 0 600 ${h + 90}" style="max-height:320px"><polygon class="s" points="${x0},${y0 + tt} ${x0 + w},${y0 + tt} ${x0 + w},${y0 + tt + h} ${x0},${y0 + tt + h}"/><polygon class="s" style="fill:color-mix(in srgb,var(--c) 50%,transparent)" points="${x0 + w},${y0 + tt} ${x0 + w + tt},${y0} ${x0 + w + tt},${y0 + h} ${x0 + w},${y0 + tt + h}"/>${dim(x0, y0 + tt + h + 24, x0 + w, y0 + tt + h + 24, L + ' mm')}${dim(x0 - 16, y0 + tt, x0 - 16, y0 + tt + h, W + '')}<text class="dt" x="${x0 + w + tt + 8}" y="${y0 + 14}">${th} mm</text></svg>` })()
          + k.ui.kv([['Per m²', k_num(perM2, 2) + ' kg'], ['Area', k_num(L * W / 1e6, 3) + ' m²'], ['Coat area (2 sides)', k_num(2 * L * W / 1e6 * qty, 2) + ' m²']])
          + k.ui.table(['Thickness', 'kg/m²', `${L}×${W}`], [1.5, 2, 3, 4, 5, 6, 8, 10].map(t => [t + ' mm', k_num(t * DENS / 1000, 2), k_num(t * DENS / 1000 * L * W / 1e6, 1) + ' kg'])));
        return k.say(`A ${th} millimetre sheet at ${L} by ${W} weighs about ${k_num(one, 1)} kilos${qty > 1 ? `, ${k_num(one * qty, 0)} for ${qty}` : ''}.`);
      }
      const p = parseSection(sq.replace(/(\d+(?:\.\d+)?)\s*(?:m|metres?|meters?)\b(?!m)/, ' '), null);
      if (!p.sec) return bad(k, 'Steel weight', 'I need the section size, say: steel weight 50x50x3 box section 6 metres.', ['steel weight 50x50x3 box section 6 metres', 'weight of 40 by 10 flat bar 6m']);
      const rest = sq.replace(p.used, ' ');
      const lm = rest.match(/(\d+(?:\.\d+)?)\s*(m|metres?|meters?|mm|millimet(?:re|er)s?)\b(?:\s*long| lengths?)?/), L = lm ? toMm(lm[1], lm[2]) / 1000 : 1;
      const w = kgm(p.sec), tot = w * L * qty;
      k.panel('STEEL WEIGHT', k.ui.h(p.sec.name, `Mild steel, ${DENS} kg/m³, sharp corners`)
        + `<div class="bz-flex"><div style="flex:1;min-width:220px">${STYLE + sectionSvg(p.shape, p.sec, ...(p.used.match(/\d+(?:\.\d+)?/g) || []).map(Number))}</div><div style="flex:1;min-width:200px">${k.ui.big(k_num(tot, 2) + ' kg', `${qty > 1 ? qty + ' × ' : ''}${k_num(L, 3)} m`)}</div></div>`
        + k.ui.kv([['Per metre', k_num(w, 3) + ' kg'], ['6 m length', k_num(w * 6, 1) + ' kg'], ['7.5 m length', k_num(w * 7.5, 1) + ' kg'], ['Section area', k_num(p.sec.area, 1) + ' mm²'], ['Coat area', k_num(p.sec.perim / 1000 * L * qty, 2) + ' m²']])
        + k.ui.chips(['steel weight 40x40x3 box section 6m', 'steel weight 20mm square bar 6m', 'steel weight 3mm sheet 2500x1250']));
      return k.say(`${p.sec.name} weighs ${k_num(w, 2)} kilos a metre${lm || qty > 1 ? `, so ${k_num(tot, 1)} kilos for ${qty > 1 ? qty + ' at ' : ''}${k_num(L, 2)} metres` : `, or ${k_num(w * 6, 1)} for a 6 metre length`}.`);
    },
  },
  {
    id: 'biz_gate_weight', name: 'Gate weight estimate', desc: 'Estimated steel weight of a gate from its size, frame and pickets (for hinges and lifting).',
    re: /^(?:how heavy (?:is|will|would)|(?:estimated? )?weight (?:of|for)|gate weight (?:of|for)|estimate (?:the )?weight of|how much (?:does|will|would)) (?:an? |the |my |our )?(.+?\bgates?\b.*?)(?: be| weigh)?$/,
    examples: ['how heavy is a 3m by 1.8m gate', 'weight of a pair of 4 metre by 2 metre gates with 25x25 box pickets', 'gate weight for 1000 x 1200 gate'],
    async run(m, k) {
      const g = gateModel(words(m[1]));
      if (!g) return bad(k, 'Gate weight', 'I need the gate width and height, say: how heavy is a 3m by 1.8m gate.', ['how heavy is a 3m by 1.8m gate']);
      const per = g.kg / g.leaves;
      k.panel('GATE WEIGHT', k.ui.h(`${mmTxt(g.W)} × ${mmTxt(g.H)} ${g.leaves > 1 ? 'pair of gates' : 'gate'}`, `${g.parts[0].sec.name} frame, ${g.parts[2].sec.name} pickets at ≤${g.gap} mm gaps`)
        + STYLE + gateSvg(g)
        + k.ui.big(k_num(g.kg, 0) + ' kg', g.leaves > 1 ? `${k_num(per, 0)} kg per leaf` : 'estimated')
        + stack(g.parts.map((p, i) => ({ label: p.part, value: p.kg, show: k_num(p.kg, 0) + ' kg', color: ['#4dd8ff', '#8fb3ff', '#ffd166'][i] })))
        + k.ui.table(['Part', 'Section', 'Metres', 'kg'], g.parts.map(p => [p.part, p.sec.name, k_num(p.len, 1), k_num(p.kg, 1)]))
        + k.ui.kv([['Coat area', k_num(g.area, 1) + ' m²'], ['Pickets per leaf', g.n], ['Hinge load per leaf', k_num(per, 0) + ' kg']])
        + k.ui.chips([`powder coat area for a ${mmTxt(g.W).replace(' ', '')} by ${mmTxt(g.H).replace(' ', '')} gate`, `picket spacing for a ${Math.round(g.W / g.leaves - 100)} gap`])
        + k.ui.note('Estimate: steel only, no hardware, cappings or decorative work. Say e.g. "frame 60x40x3" or "with 25x25 box pickets" to change sections.'));
      return k.say(`That ${g.leaves > 1 ? 'pair' : 'gate'} comes to about ${k_num(g.kg, 0)} kilos of steel${g.leaves > 1 ? `, ${k_num(per, 0)} per leaf` : ''}.`);
    },
  },
  {
    id: 'biz_coating_area', name: 'Paint and powder-coat estimate', desc: 'Surface area of a gate for powder coating, paint or galvanising, with powder and paint quantities.',
    re: /^(?:powder ?coat(?:ing)?|paint(?:ing)?|coating|galvanising|galvanizing|shot ?blast(?:ing)?|blast(?:ing)?)(?: surface)? (?:area|estimate|quantity|cost|quote)(?: (?:for|of|on))? (?:an? |the |my )?(.+)$|^how much (?:paint|powder) (?:for|do i need for|to coat) (?:an? |the )?(.+)$/,
    examples: ['powder coat area for a 3m by 1.8m gate', 'paint estimate for a pair of 4m x 2m gates at 15 per square metre', 'how much paint for a 1000 x 1200 gate'],
    async run(m, k) {
      const s = words(m[1] || m[2]), g = gateModel(s);
      if (!g) return bad(k, 'Coating estimate', 'I need the gate size, say: powder coat area for a 3m by 1.8m gate.', ['powder coat area for a 3m by 1.8m gate']);
      const pm = s.match(/(?:at|@)\s*£?([\d.]+)\s*(?:per|a|\/)\s*(?:square met(?:re|er)|sq ?m|m2|metre squared)/), rate = pm ? +pm[1] : null;
      const powder = g.area / 7, paint = g.area * 2 / 10, primer = g.area / 10;
      k.panel('COATING ESTIMATE', k.ui.h(`${mmTxt(g.W)} × ${mmTxt(g.H)} ${g.leaves > 1 ? 'pair of gates' : 'gate'}`, `${g.parts[0].sec.name} frame, ${g.n * g.leaves} pickets of ${g.parts[2].sec.name}`)
        + STYLE + gateSvg(g)
        + k.ui.big(k_num(g.area, 2) + ' m²', 'surface area')
        + k.ui.kv([['Powder', k_num(powder, 1) + ' kg'], ['Primer (1 coat)', k_num(primer, 1) + ' L'], ['Topcoat (2 coats)', k_num(paint, 1) + ' L'], ['Steel weight', k_num(g.kg, 0) + ' kg'], rate ? ['Coating cost', gbp(g.area * rate)] : null])
        + k.ui.bars(g.parts.map(p => ({ label: p.part, value: p.area, show: k_num(p.area, 2) + ' m²' })))
        + k.ui.note('Assumes external faces only for box sections, powder at about 7 m² per kg including overspray, paint at 10 m² per litre per coat. Galvanisers usually price by weight.'));
      return k.say(`About ${k_num(g.area, 1)} square metres to coat, roughly ${k_num(powder, 1)} kilos of powder${rate ? `, costing ${sayGbp(g.area * rate)}` : ''}.`);
    },
  },
  {
    id: 'biz_gate_leaves', name: 'Gate leaf widths', desc: 'Leaf sizes for a driveway opening: pair, uneven pair, single swing and sliding.',
    re: /^(?:driveway )?(?:gate )?leaf (?:widths?|sizes?)(?: (?:for|on))? (?:an? |the |my )?(.+)$|^(?:split|divide) (?:an? |the |my )?(.+?) (?:opening|gateway|driveway|entrance)(?: into (?:two|2) (?:gates|leaves))?$|^(?:what size )?gates? (?:do i need )?for (?:an? |the |my )?(.+?) (?:opening|gateway|driveway|entrance)$/,
    examples: ['gate leaf widths for a 3600 opening', 'split a 4 metre opening into two gates', 'gates for a 3.2m opening'],
    async run(m, k) {
      const s = words(m[1] || m[2] || m[3]), O = firstLen(s);
      if (!(O > 300)) return bad(k, 'Gate leaves', 'Tell me the opening between the posts, say: gate leaf widths for a 3600 opening.', ['gate leaf widths for a 3600 opening']);
      const hg = +((s.match(/hinge gaps? (?:of )?(\d+)/) || [])[1] || 15), cg = +((s.match(/(?:centre|center|closing|meeting|latch) gaps? (?:of )?(\d+)/) || [])[1] || 10);
      const pair = (O - 2 * hg - cg) / 2, big = (O - 2 * hg - cg) * 2 / 3, small = (O - 2 * hg - cg) / 3, single = O - hg - cg;
      k.panel('GATE LEAVES', k.ui.h(`${Math.round(O)} mm opening`, `Hinge gap ${hg} mm each side, closing gap ${cg} mm`)
        + k.ui.big(`2 × ${Math.floor(pair)} mm`, 'pair of gates')
        + STYLE + k.ui.p('Equal pair (plan view, swing shown)') + leavesSvg(O, hg, cg, [pair, pair]) + k.ui.p('Uneven pair') + leavesSvg(O, hg, cg, [big, small])
        + k.ui.table(['Layout', 'Leaf widths'], [
          ['Equal pair', `${Math.floor(pair)} + ${Math.floor(pair)} mm`],
          ['Uneven pair (2/3, 1/3)', `${Math.floor(big)} + ${Math.floor(small)} mm`],
          ['Single swing gate', `${Math.floor(single)} mm`],
          ['Sliding (track), with 150 mm overlap each end', `${Math.ceil(O + 300)} mm`],
          ['Cantilever slider (≈ 45% tail)', `${Math.ceil(O * 1.45 + 150)} mm overall`],
        ])
        + k.ui.kv([['Swing arc (pair)', Math.round(pair) + ' mm'], ['Swing arc (single)', Math.round(single) + ' mm']])
        + k.ui.chips([`picket spacing for a ${Math.floor(pair) - 100} gap`, `how heavy is a pair of ${r1(O / 1000)}m by 1.8m gates`])
        + k.ui.note('Check hinge manufacturer gaps. Allow ground clearance and check the swing arc clears a sloping drive.'));
      return k.say(`For a ${Math.round(O)} millimetre opening, make a pair at ${Math.floor(pair)} millimetres each, or a single gate at ${Math.floor(single)}.`);
    },
  },
  {
    id: 'biz_picket_spacing', name: 'Picket spacing', desc: 'How many pickets or bars fit a gap, and the exact even spacing (100 mm rule).',
    re: /^(?:picket|bar|baluster|railing|spindle|upright|infill) (?:spacing|count|layout|centres|centers)(?: (?:for|across|in|on))? (?:an? |the |my )?(.+)$|^how many (?:pickets|bars|railings|spindles|balusters|uprights|infill bars) (?:for|in|across|on|do i need (?:for|in|across)) (?:an? |the |my )?(.+)$/,
    examples: ['picket spacing for a 1800 gap with 20mm bars and 100mm gaps', 'how many pickets for a 1500 mm gate', 'spindle spacing for a 2.4m panel with 25mm spindles'],
    async run(m, k) {
      const s = words(m[1] || m[2]), W = firstLen(s);
      const rest = s.replace(new RegExp('^\\D*' + NUM + '\\s*' + UNIT), ' ');
      const bm = rest.match(/(\d+(?:\.\d+)?)\s*(?:mm)?\s*(?:square |round |box |flat )?(?:bars?|pickets?|spindles?|uprights?|balusters?|railings?)/), b = bm ? +bm[1] : 20;
      const gm = rest.match(/(\d+(?:\.\d+)?)\s*(?:mm)?\s*(?:max(?:imum)? )?(?:gaps?|spacing|space)/) || rest.match(/(?:gaps?|spacing) (?:of |under |below |max(?:imum)? )?(\d+(?:\.\d+)?)/), g = gm ? +gm[1] : 100;
      if (!(W > b + g)) return bad(k, 'Picket spacing', 'Tell me the width of the gap, say: picket spacing for a 1800 gap.', ['picket spacing for a 1800 gap with 20mm bars and 100mm gaps']);
      const calc = (bw, gg) => { const n = Math.ceil((W - gg) / (bw + gg)); return { n, gap: (W - n * bw) / (n + 1), ctr: (W - n * bw) / (n + 1) + bw } };
      const r = calc(b, g);
      k.panel('PICKET SPACING', k.ui.h(`${Math.round(W)} mm between the uprights`, `${b} mm pickets, gaps no more than ${g} mm`)
        + k.ui.big(String(r.n), 'pickets')
        + STYLE + picketSvg(W, b, r.n, r.gap)
        + k.ui.kv([['Actual gap', r.gap.toFixed(1) + ' mm'], ['Centres', r.ctr.toFixed(1) + ' mm'], ['First centre from edge', (r.gap + b / 2).toFixed(1) + ' mm'], ['Steel per metre high', k_num(r.n, 0) + ' m']])
        + k.ui.table(['Picket', `Count (≤${g} mm)`, 'Gap', 'Centres'], [12, 16, 20, 25, 30, 40].map(bw => { const x = calc(bw, g); return [bw + ' mm', x.n, x.gap.toFixed(1) + ' mm', x.ctr.toFixed(1) + ' mm'] }))
        + k.ui.note('Gaps of 100 mm or less stop a child\'s head passing through, the usual rule for gates and railings near homes.'));
      return k.say(`You need ${r.n} pickets, with even gaps of ${r.gap.toFixed(1)} millimetres, at ${r.ctr.toFixed(1)} millimetre centres.`);
    },
  },
  {
    id: 'biz_cut_list', name: 'Cuts from a stock length', desc: 'How many pieces you get from a bar, allowing for saw kerf, and bars needed for a job.',
    re: /^how many (\d+(?:\.\d+)?) ?(mm|millimet(?:re|er)s?|m|met(?:re|er)s?)? ?(?:long )?(?:lengths|pieces|bits|cuts|offcuts) (?:can i (?:get|cut) )?(?:from|out of|in) (?:an? |one )?(\d+(?:\.\d+)?) ?(mm|m|met(?:re|er)s?)?(?: (?:bar|length|tube|box|stock|section))?$|^(?:cut(?:ting)? list|cutting) (?:for )?(\d+) (?:pieces|lengths|bits) (?:of|at) (\d+(?:\.\d+)?) ?(mm|m)?(?: (?:from|out of) (\d+(?:\.\d+)?) ?(m|mm|metres?)?(?: lengths| bars)?)?$/,
    examples: ['how many 1200mm lengths from a 6 metre bar', 'how many 850 pieces from 7.5m', 'cutting list for 14 pieces of 1750 from 6m lengths'],
    async run(m, k) {
      const piece = m[1] ? toMm(m[1], m[2] || 'mm') : toMm(m[6], m[7] || 'mm'), stock = m[1] ? toMm(m[3], m[4]) : toMm(m[8] || 6, m[9] || 'm'), need = m[5] ? +m[5] : null, kerf = 3;
      if (!(piece > 0) || !(stock > 0)) return bad(k, 'Cut list', 'I need the piece length and the stock length.', ['how many 1200mm lengths from a 6 metre bar']);
      if (piece > stock) return bad(k, 'Cut list', 'That piece is longer than the bar, sir.', ['how many 1200mm lengths from a 6 metre bar']);
      const per = Math.floor((stock + kerf) / (piece + kerf)), off = stock - per * piece - (per - 1) * kerf, bars = need ? Math.ceil(need / per) : null;
      k.panel('CUT LIST', k.ui.h(`${Math.round(piece)} mm pieces from ${mmTxt(stock)}`, `Allowing ${kerf} mm saw kerf per cut`)
        + k.ui.big(String(bars || per), bars ? 'bars needed' : 'pieces per bar')
        + STYLE + cutSvg(stock, piece, per, off, kerf)
        + `<div class="bz-flex">${gaugeBox(k, +(off / stock * 100).toFixed(1), 100, '% waste')}${gaugeBox(k, +(100 - off / stock * 100).toFixed(1), 100, '% used', '#7dffb0')}</div>`
        + k.ui.kv([['Per bar', per], ['Offcut', Math.round(off) + ' mm'], ['Waste', (off / stock * 100).toFixed(1) + '%'], need ? ['Spare pieces', bars * per - need] : null])
        + k.ui.table(['Stock', 'Pieces', 'Offcut'], [3000, 6000, 6500, 7500].map(st => { const p = Math.floor((st + kerf) / (piece + kerf)); return [mmTxt(st), p, Math.round(st - p * piece - Math.max(0, p - 1) * kerf) + ' mm'] })));
      return k.say(bars ? `You'll need ${bars} bars of ${mmTxt(stock).replace('m', 'metres').replace(' mmetres', ' millimetres')}, ${per} pieces from each.` : `You'll get ${per} pieces from each bar, with a ${Math.round(off)} millimetre offcut.`);
    },
  },
  {
    id: 'biz_length_convert', name: 'Fabrication length converter', desc: 'Converts mm, metres, feet and inches, with inch fractions to the nearest 1/16.',
    re: /^(?:convert )?(\d+(?:\.\d+)?(?: \d+\/\d+)?|\d+\/\d+) ?(mm|millimet(?:re|er)s?|cm|centimet(?:re|er)s?|m|met(?:re|er)s?|inch(?:es)?|in|feet|foot|ft|yards?|yd)(?: (?:and )?(\d+(?:\.\d+)?) ?(?:inch(?:es)?|in))? (?:to|in|into) (mm|millimet(?:re|er)s?|cm|centimet(?:re|er)s?|m|met(?:re|er)s?|inch(?:es)?|feet and inches|feet|foot|ft|yards?)$/,
    examples: ['6 feet to mm', '1800 mm in feet and inches', '3/8 inch to mm', '6 foot 6 inches to metres'],
    async run(m, k) {
      const v = m[1].split(' ').reduce((a, x) => a + (x.includes('/') ? x.split('/')[0] / x.split('/')[1] : +x), 0);
      const fac = u => /^mm|millim/.test(u) ? 1 : /^cm|centim/.test(u) ? 10 : /^yard|^yd/.test(u) ? 914.4 : /^(?:ft|feet|foot)/.test(u) ? 304.8 : /^in/.test(u) ? 25.4 : 1000;
      const mm = v * fac(m[2]) + (m[3] ? +m[3] * 25.4 : 0);
      if (!(mm > 0)) return bad(k, 'Convert', 'I need a length to convert.', ['6 feet to mm']);
      const inches = mm / 25.4, sixteenths = Math.round(inches * 16), whole = Math.floor(sixteenths / 16), frac = sixteenths % 16;
      const g = (a, b) => b ? g(b, a % b) : a, fr = frac ? `${frac / g(frac, 16)}/${16 / g(frac, 16)}` : '';
      const ftIn = `${Math.floor(whole / 12)}′ ${whole % 12}${fr ? ' ' + fr : ''}″`;
      const to = m[4], out = /feet and/.test(to) ? ftIn : /^in/.test(to) ? `${whole}${fr ? ' ' + fr : ''}″` : `${k_num(mm / fac(to), 4)} ${to}`;
      k.panel('CONVERT', k.ui.h(`${m[1]} ${m[2]}${m[3] ? ' ' + m[3] + ' in' : ''}`, 'Length conversion for fabrication')
        + k.ui.big(out)
        + STYLE + (() => { const inMax = Math.max(1, Math.ceil(inches)), cmMax = Math.max(1, Math.ceil(mm / 10)), W = 640, x0 = 20, span = 600, pxIn = span / Math.max(inMax, cmMax / 2.54), px = mm / 25.4 * pxIn;
          let t = ''; const stepI = inMax > 48 ? 12 : inMax > 12 ? 6 : 1, stepC = cmMax > 120 ? 50 : cmMax > 30 ? 10 : 1;
          for (let i = 0; i <= inMax; i += stepI) t += `<line x1="${x0 + i * pxIn}" x2="${x0 + i * pxIn}" y1="30" y2="44" stroke="#ffd166"/><text x="${x0 + i * pxIn}" y="24" text-anchor="middle" style="font-size:11px;fill:#ffd166">${i}″</text>`;
          for (let c = 0; c <= cmMax; c += stepC) t += `<line x1="${x0 + c / 2.54 * pxIn}" x2="${x0 + c / 2.54 * pxIn}" y1="66" y2="80" stroke="var(--c)"/><text x="${x0 + c / 2.54 * pxIn}" y="94" text-anchor="middle" style="font-size:11px">${c}</text>`;
          return `<svg class="bz-draw" viewBox="0 0 ${W} 104"><rect x="${x0}" y="44" width="${px.toFixed(1)}" height="22" fill="var(--c)" opacity=".7" style="transform-origin:left;animation:pkGrow 1.2s both;filter:drop-shadow(0 0 8px var(--c))"/>${t}<text x="${W - 10}" y="94" text-anchor="end" style="font-size:11px">cm</text></svg>` })()
        + k.ui.kv([['Millimetres', k_num(mm, 1)], ['Metres', k_num(mm / 1000, 4)], ['Inches', k_num(inches, 3)], ['Inches (1/16)', `${whole}${fr ? ' ' + fr : ''}″`], ['Feet and inches', ftIn], ['Feet', k_num(mm / 304.8, 3)]]));
      return k.say(`That's ${/feet and/.test(to) ? `${Math.floor(whole / 12)} feet ${whole % 12}${fr ? ' and ' + fr : ''} inches` : /^in/.test(to) ? `${whole}${fr ? ' and ' + fr : ''} inches` : `${k_num(mm / fac(to), 3)} ${({ mm: 'millimetres', cm: 'centimetres', m: 'metres', ft: 'feet', yd: 'yards' })[to] || to}`}.`);
    },
  },

  // ======================= LOGISTICS =======================
  {
    id: 'biz_postcode', name: 'UK postcode lookup', desc: 'Area, council, ward and constituency for a UK postcode.',
    re: new RegExp(`^(?:look ?up |check |find )?(?:the )?post ?code (?:lookup |check |info |details )?(?:for )?${PC}$|^${PC} post ?code$|^(?:what|which) (?:area|town|council) is (?:post ?code )?${PC}(?: in)?$`),
    examples: ['postcode sw1a 1aa', 'm1 1ae postcode', 'which area is ls1 4dy in'],
    async run(m, k) {
      const q = m[1] || m[2] || m[3];
      k.status('LOOKING UP ' + q.toUpperCase());
      const p = await postcode(k, q);
      if (!p) return bad(k, 'Postcode', `${q.toUpperCase()} doesn't appear to be a valid postcode.`, ['postcode sw1a 1aa']);
      const top = k.ui.h(p.pc, [p.district, p.region || p.country].filter(Boolean).join(', '));
      const rest = k.ui.kv([['District', p.district], ['Ward', p.ward && p.ward.length > 60 ? p.ward.slice(0, 57) + '…' : p.ward], ['County', p.county], ['Region', p.region], ['Country', p.country], ['Constituency', p.constituency], ['Lat, lon', `${p.lat.toFixed(4)}, ${p.lon.toFixed(4)}`]])
        + k.ui.chips([`distance from ${p.pc.toLowerCase()} to b1 1bb`]) + k.ui.links([['Google Maps', `https://www.google.com/maps?q=${p.lat},${p.lon}`]]);
      await k.mapPoints('POSTCODE · ' + p.pc, [{ lat: p.lat, lon: p.lon, label: p.pc + (p.district ? ' · ' + p.district : ''), info: `<b>${esc(p.pc)}</b><br>${esc([p.ward, p.district, p.region].filter(Boolean).join(', '))}`, size: 1.8 }], { html: top, after: rest, zoom: p.full ? 15 : 12, height: '40vh' });
      return k.say(`${p.pc.split('').join(' ').replace(/ {3}/g, ', ')} is in ${p.district || p.country}${p.region ? ', ' + p.region : ''}.`);
    },
  },
  {
    id: 'biz_postcode_distance', name: 'Distance between postcodes', desc: 'Straight-line and estimated road distance between two UK postcodes, with drive time and mileage cost.',
    re: new RegExp(`^(?:distance|how far(?: is it)?|delivery distance|mileage|drive|driving distance) (?:from |between )${PC} (?:to|and) ${PC}$|^how far is ${PC} from ${PC}$`),
    examples: ['distance from sw1a 1aa to m1 1ae', 'how far is b1 1bb from ls1', 'delivery distance between cf10 and bs1 4dj'],
    async run(m, k) {
      const a = m[1] || m[3], b = m[2] || m[4];
      k.status('PLOTTING THE ROUTE');
      const [p, q] = await Promise.all([postcode(k, a), postcode(k, b)]);
      if (!p || !q) return bad(k, 'Distance', `I couldn't find ${!p ? a.toUpperCase() : b.toUpperCase()}.`, ['distance from sw1a 1aa to m1 1ae']);
      const km = hav(p, q), mi = km / 1.609, road = mi * 1.25, hrs = road / 45, rt = road * 2;
      const top = k.ui.h(`${p.pc} → ${q.pc}`, `${p.district || p.country} to ${q.district || q.country}`) + k.ui.big(k_num(road, 0) + ' miles', 'by road, estimated');
      await k.mapPoints('DELIVERY DISTANCE', [{ lat: p.lat, lon: p.lon, label: 'A · ' + p.pc, info: `<b>${esc(p.pc)}</b><br>${esc(p.district || '')}`, color: '#7dffb0', size: 1.5 }, { lat: q.lat, lon: q.lon, label: `B · ${q.pc} · ${k_num(road, 0)} mi`, info: `<b>${esc(q.pc)}</b><br>${esc(q.district || '')}`, color: '#ff6b6b', size: 1.5 }],
        { html: top, lines: [[p, q]], height: '42vh', after: ''
        + k.ui.kv([['Straight line', `${k_num(mi, 1)} mi / ${k_num(km, 1)} km`], ['Drive time', `${Math.floor(hrs)}h ${Math.round(hrs % 1 * 60)}m`], ['Round trip', k_num(rt, 0) + ' miles'], ['Van fuel, round trip', gbp(rt * 0.22)], ['HMRC 45p, round trip', gbp(rt * 0.45)]])
        + k.ui.links([['Route on Google Maps', `https://www.google.com/maps/dir/${encodeURIComponent(p.pc)}/${encodeURIComponent(q.pc)}`]])
        + k.ui.note('Road distance is straight line × 1.25 at an average 45 mph. Van fuel assumes 30 mpg diesel at about £1.45 a litre.') });
      return k.say(`That's about ${k_num(road, 0)} miles by road, roughly ${hrs < 1 ? Math.round(hrs * 60) + ' minutes' : r1(hrs) + ' hours'} each way.`);
    },
  },
  {
    id: 'biz_volumetric', name: 'Volumetric weight', desc: 'Courier volumetric (dimensional) weight of a parcel and the chargeable weight.',
    re: /^(?:volumetric|dimensional|dim|volume) weight(?: (?:of|for))? (?:an? |the |my )?(?:parcel |box |package |crate |carton )?(?:of |measuring )?(.+)$/,
    examples: ['volumetric weight of 120 x 60 x 40 cm', 'volumetric weight for a parcel 200 by 50 by 30 weighing 12 kg'],
    async run(m, k) {
      const s = words(m[1]);
      const d = s.match(/(\d+(?:\.\d+)?)\s*(?:cm|mm|m)?\s*(?:x|by|\*)\s*(\d+(?:\.\d+)?)\s*(?:cm|mm|m)?\s*(?:x|by|\*)\s*(\d+(?:\.\d+)?)\s*(cm|mm|m)?/);
      if (!d) return bad(k, 'Volumetric weight', 'I need three dimensions, say: volumetric weight of 120 x 60 x 40 cm.', ['volumetric weight of 120 x 60 x 40 cm']);
      let dims = [+d[1], +d[2], +d[3]]; const u = d[4] || (Math.max(...dims) > 400 ? 'mm' : 'cm');
      dims = dims.map(x => u === 'mm' ? x / 10 : u === 'm' ? x * 100 : x);
      const wm = s.replace(d[0], ' ').match(/(\d+(?:\.\d+)?)\s*(?:kg|kilos?|kilograms?)/), actual = wm ? +wm[1] : null;
      const dv = +((s.match(/(?:divisor|factor|at|by) (\d{4})/) || [])[1] || 5000);
      const vol = dims[0] * dims[1] * dims[2], vw = vol / dv, charge = actual ? Math.max(actual, vw) : vw;
      k.panel('VOLUMETRIC WEIGHT', k.ui.h(dims.map(x => k_num(x, 1)).join(' × ') + ' cm', `Divisor ${dv}`)
        + `<div class="bz-flex"><div style="flex:1;min-width:220px">${STYLE + boxSvg(dims[0], dims[1], dims[2])}</div><div style="flex:1;min-width:180px">${k.ui.big(k_num(vw, 1) + ' kg', 'volumetric')}</div></div>`
        + (actual ? k.ui.bars([{ label: 'Actual', value: actual, show: actual + ' kg' }, { label: 'Volumetric', value: vw, show: k_num(vw, 1) + ' kg' }]) : '')
        + k.ui.kv([actual ? ['Actual weight', actual + ' kg'] : null, ['Chargeable', k_num(Math.ceil(charge * 2) / 2, 1) + ' kg'], ['Volume', k_num(vol / 1e6, 3) + ' m³'], ['Girth + length', k_num(Math.max(...dims) + 2 * (dims.reduce((a, b) => a + b, 0) - Math.max(...dims)), 0) + ' cm']])
        + k.ui.table(['Divisor', 'Used by', 'Volumetric kg'], [[4000, 'some express and couriers', k_num(vol / 4000, 1)], [5000, 'most couriers', k_num(vol / 5000, 1)], [6000, 'air freight', k_num(vol / 6000, 1)]])
        + k.ui.note('Couriers charge whichever is greater, actual or volumetric weight. Check your carrier\'s divisor.'));
      return k.say(`The volumetric weight is ${k_num(vw, 1)} kilos${actual ? `, so you'll be charged for ${k_num(charge, 1)}` : ''}.`);
    },
  },
  {
    id: 'biz_supplier_invoice', name: 'Supplier invoice in pounds', desc: 'What a foreign-currency supplier invoice costs in sterling today, with the 30-day range.',
    re: new RegExp(`^(?:how much is |what(?:'s| is) )?(?:an? |the |this |our )?(?:supplier )?(?:invoice|bill) (?:of|for) ([\\d,.]+k?) ?(${CURRE})(?: in (?:pounds|sterling|gbp))?$|^(?:how much is |what(?:'s| is) )?(?:an? |the |this |our )?([\\d,.]+k?) ?(${CURRE}) (?:supplier )?(?:invoice|bill)(?: in (?:pounds|sterling|gbp))?$|^pay (?:an? |the |our )?(?:supplier )?(?:invoice|bill) (?:of|for) ([\\d,.]+k?) ?(${CURRE})$`),
    examples: ['supplier invoice of 4500 euros', 'how much is a 12000 zloty invoice in pounds', 'pay supplier invoice for 8000 dollars'],
    async run(m, k) {
      const amt = money(m[1] || m[3] || m[5]), cur = CUR[m[2] || m[4] || m[6]];
      if (!(amt > 0)) return bad(k, 'Supplier invoice', 'I need the invoice amount.', ['supplier invoice of 4500 euros']);
      k.status('CHECKING ' + cur + ' RATES');
      const from = new Date(Date.now() - 31 * 864e5).toISOString().slice(0, 10);
      const d = await k.get(`${FX}${from}..?base=${cur}&symbols=GBP`, { ttl: 3600 });
      const days = Object.keys(d.rates || {}).sort(), vals = days.map(x => amt * d.rates[x].GBP);
      if (!vals.length) return bad(k, 'Supplier invoice', `No ${cur} rate came back.`, ['exchange rates']);
      const now = vals[vals.length - 1], then = vals[0], hi = Math.max(...vals), lo = Math.min(...vals);
      k.panel(`${cur} INVOICE`, `<img src="https://flagcdn.com/w80/${cur === 'EUR' ? 'eu' : cur.slice(0, 2).toLowerCase()}.png" alt="" style="float:right;width:64px;height:42px;object-fit:cover;box-shadow:0 0 10px var(--c)">` + k.ui.h(`${k_num(amt, 2)} ${cur} in sterling`, `ECB rate ${days[days.length - 1]}: 1 ${cur} = £${d.rates[days[days.length - 1]].GBP.toFixed(4)}`)
        + `<div class="bz-flex"><div style="flex:1;min-width:200px">${k.ui.big(gbp(now), 'at the mid-market rate', now > then ? 'down' : 'up')}</div>${gaugeBox(k, Math.round((now - lo) / ((hi - lo) || 1) * 100), 100, '30d range %')}</div>`
        + k.ui.kv([['Via a bank (+2.5%)', gbp(now * 1.025)], ['Via a transfer service (+0.5%)', gbp(now * 1.005)], ['A month ago', gbp(then)], ['30-day best', gbp(lo)], ['30-day worst', gbp(hi)]])
        + k.ui.spark(vals, ['30 days ago', 'today'])
        + k.ui.chips([`${{ EUR: 'euro', USD: 'dollar', PLN: 'zloty', CNY: 'yuan' }[cur] || 'euro'} vs pound this year`, 'supplier clocks']) + k.ui.note('Bank and transfer margins are typical guides, not quotes.'));
      return k.say(`That's about ${sayGbp(now)} at today's rate, ${now > then ? 'up' : 'down'} ${sayGbp(Math.abs(now - then))} on a month ago.`);
    },
  },
  {
    id: 'biz_supplier_time', name: 'Supplier clocks', desc: 'Local time and office hours in supplier countries.',
    re: /^(?:supplier (?:times?|clocks?|hours)|world business clocks?)(?: (?:in|for) (.+))?$|^(?:is it|are we in) (?:office|working|business) hours in (.+)$|^(?:are|is) (?:our |my |the )?suppliers? (?:in (.+?) )?(?:open|working|in the office|at work)(?: now| right now)?$|^(?:office|working|business) hours (?:in|for) (.+)$/,
    examples: ['supplier clocks', 'is it office hours in china', 'are our suppliers in poland open', 'supplier time in turkey'],
    async run(m, k) {
      const q = (m[1] || m[2] || m[3] || m[4] || '').trim().replace(/^the /, '');
      const list = q ? q.split(/,| and /).map(x => x.trim().replace(/^the /, '')).filter(Boolean) : DEFAULT_SUPPLIERS;
      const known = list.filter(x => TZ[x]);
      if (!known.length) return bad(k, 'Supplier clocks', `I don't have a time zone for ${q}. Try a country name.`, ['supplier clocks']);
      const rows = known.map(c => ({ c, ...clock(TZ[c]) }));
      const top = k.ui.h('Supplier time zones', 'Office hours taken as 8am to 5pm, Monday to Friday · green is open');
      const rest = k.ui.list(rows.map(r => ({ title: k.cap(r.c), sub: `${r.wd} · ${r.diff === 0 ? 'same as UK' : (r.diff > 0 ? '+' : '') + r.diff + 'h on UK'}`, meta: `${r.time} ${r.open ? '● open' : '○ closed'}` })))
        + k.ui.chips(['supplier invoice of 4500 euros', 'uk bank holidays']);
      const uk = clock('Europe/London');
      const pts = rows.filter(r => PLACE_AT[r.c]).map(r => ({ lat: PLACE_AT[r.c][0], lon: PLACE_AT[r.c][1], label: `${k.cap(r.c)} ${r.time} ${r.open ? 'OPEN' : 'closed'}`, color: r.open ? '#7dffb0' : '#ff6b6b', size: r.open ? 1.4 : .9, info: `<b>${esc(k.cap(r.c))}</b><br>${esc(r.wd + ' ' + r.time)}<br>${r.open ? 'In office hours' : 'Outside office hours'}` }));
      if (pts.length) await k.mapPoints('SUPPLIER CLOCKS', pts.concat(rows.some(r => r.c === 'uk' || r.c === 'london') ? [] : [{ lat: 51.51, lon: -0.13, label: `UK ${uk.time}`, color: '#ffd166', size: 1.2 }]), { html: top, after: rest, height: '44vh', lines: pts.map(p => [{ lat: 51.51, lon: -0.13 }, p]) });
      else k.panel('SUPPLIER CLOCKS', top + rest);
      const r = rows[0];
      return k.say(rows.length === 1 ? `It's ${r.time} in ${k.cap(r.c)}, so they're ${r.open ? 'likely in the office' : 'probably closed'}.` : `${rows.filter(x => x.open).length} of ${rows.length} supplier countries are in office hours right now.`);
    },
  },
];
export default skills;
