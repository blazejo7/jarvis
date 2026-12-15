// Time, dates and calendars: public holidays, world clocks, time zone maths, countdowns,
// sunrise and sunset, star signs and other date lore. APIs: date.nager.at, api.sunrise-sunset.org.
export const category = 'time';

const NAGER = 'https://date.nager.at/api/v3/';
const DAY = 864e5;
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MON = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const WDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const monthIdx = s => { s = String(s || '').slice(0, 3); return MONTHS.findIndex(m => m.startsWith(s)) };

// ---------- date helpers (dates are UTC-midnight milliseconds, so no DST surprises) ----------
const U = (y, m, d) => Date.UTC(y, m, d);
const todayU = () => { const n = new Date(); return U(n.getFullYear(), n.getMonth(), n.getDate()) };
const parts = ms => { const d = new Date(ms); return [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()] };
const fmt = (ms, o = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) => new Date(ms).toLocaleDateString('en-GB', { timeZone: 'UTC', ...o });
const fmtShort = ms => fmt(ms, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const isLeap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const up1 = s => String(s).charAt(0).toUpperCase() + String(s).slice(1);
const an = w => (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w;
const plural = (n, w) => `${n.toLocaleString('en-GB')} ${w}${Math.abs(n) === 1 ? '' : 's'}`;
const isoWeek = ms => { const d = new Date(ms); const day = d.getUTCDay() || 7; d.setUTCDate(d.getUTCDate() + 4 - day); const y0 = U(d.getUTCFullYear(), 0, 1); return [Math.ceil(((d - y0) / DAY + 1) / 7), d.getUTCFullYear()] };
const dayOfYear = ms => { const [y] = parts(ms); return (ms - U(y, 0, 1)) / DAY + 1 };
const nthWeekday = (y, m, wd, n) => { const first = new Date(U(y, m, 1)).getUTCDay(); return U(y, m, 1 + ((wd - first + 7) % 7) + (n - 1) * 7) };
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), kk = c % 4, l = (32 + 2 * e + 2 * i - h - kk) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1; return U(y, mo - 1, da);
}
const CNY = { 2020: [0, 25], 2021: [1, 12], 2022: [1, 1], 2023: [0, 22], 2024: [1, 10], 2025: [0, 29], 2026: [1, 17], 2027: [1, 6], 2028: [0, 26], 2029: [1, 13], 2030: [1, 3], 2031: [0, 23], 2032: [1, 11] };

// Named days: [display name, regex source, year -> date]
const NAMED = [
  ['Christmas Eve', "christmas eve", y => U(y, 11, 24)],
  ['Christmas Day', "christmas(?: day)?|xmas", y => U(y, 11, 25)],
  ['Boxing Day', "boxing day", y => U(y, 11, 26)],
  ["New Year's Eve", "new year'?s eve", y => U(y, 11, 31)],
  ["New Year's Day", "(?:the )?new year(?:'?s)?(?: day)?", y => U(y, 0, 1)],
  ['Halloween', "hallowe'?en", y => U(y, 9, 31)],
  ["Valentine's Day", "(?:st |saint )?valentine'?s(?: day)?", y => U(y, 1, 14)],
  ["St Patrick's Day", "(?:st |saint )?patrick'?s day", y => U(y, 2, 17)],
  ["St George's Day", "(?:st |saint )?george'?s day", y => U(y, 3, 23)],
  ["Burns Night", "burns night", y => U(y, 0, 25)],
  ["April Fools' Day", "april fools'?(?: day)?", y => U(y, 3, 1)],
  ['Independence Day', "independence day|(?:the )?(?:4th|fourth) of july", y => U(y, 6, 4)],
  ['Bonfire Night', "bonfire night|guy fawkes(?: night| day)?", y => U(y, 10, 5)],
  ['Remembrance Day', "remembrance day|armistice day", y => U(y, 10, 11)],
  ['Easter Sunday', "easter(?: sunday)?", y => easter(y)],
  ['Good Friday', "good friday", y => easter(y) - 2 * DAY],
  ['Easter Monday', "easter monday", y => easter(y) + DAY],
  ['Pancake Day', "pancake day|shrove tuesday", y => easter(y) - 47 * DAY],
  ['Mothering Sunday', "mother'?s day|mothering sunday", y => easter(y) - 21 * DAY],
  ["Father's Day", "father'?s day", y => nthWeekday(y, 5, 0, 3)],
  ['Thanksgiving', "thanksgiving", y => nthWeekday(y, 10, 4, 4)],
  ['Black Friday', "black friday", y => nthWeekday(y, 10, 4, 4) + DAY],
  ['Chinese New Year', "chinese new year|lunar new year", y => CNY[y] ? U(y, ...CNY[y]) : null],
  ['the summer solstice', "(?:the )?summer solstice|midsummer(?: day)?", y => U(y, 5, 21)],
  ['the winter solstice', "(?:the )?winter solstice|midwinter", y => U(y, 11, 21)],
  ['Leap Day', "leap day", y => isLeap(y) ? U(y, 1, 29) : null],
];
const NAMED_RE = NAMED.map(n => n[1]).join('|');
const namedFind = s => NAMED.find(n => new RegExp('^(?:' + n[1] + ')$').test(s));

const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth', 'twentieth'];
function ordWords(s) {
  return s.replace(/\btwenty[- ](first|second|third|fourth|fifth|sixth|seventh|eighth|ninth)\b/g, (_, w) => String(20 + ORD.indexOf(w) + 1))
    .replace(/\bthirty[- ]first\b/g, '31').replace(/\bthirtieth\b/g, '30')
    .replace(new RegExp('\\b(' + ORD.join('|') + ')\\b(?= of| (?:' + MON + ')\\b)', 'g'), w => String(ORD.indexOf(w) + 1));
}

// Free-text date -> { ms, label, hasYear, named }. opts.future: roll to the next occurrence; opts.month: allow "march 2027".
function parseDate(raw, opts = {}) {
  let s = ordWords(String(raw || '').toLowerCase().trim()).replace(/[,]/g, ' ').replace(/\s+/g, ' ')
    .replace(/^(?:(?:my|his|her|their|our) )?(?:birthday|anniversary|wedding|holiday|trip|party)(?: is| on| falls on)? ?/, '').replace(/^(?:on |the )/, '').trim();
  const t = todayU(), [ty] = parts(t);
  if (/^(?:today|now)$/.test(s)) return { ms: t, hasYear: true };
  if (s === 'tomorrow') return { ms: t + DAY, hasYear: true };
  if (s === 'yesterday') return { ms: t - DAY, hasYear: true };
  let year = null, ym = s.match(/ (?:in )?(\d{4}|this year|next year|last year)$/);
  if (ym && !/^\d{1,2}[/.-]/.test(s)) { year = /^\d/.test(ym[1]) ? +ym[1] : ty + ({ 'this year': 0, 'next year': 1, 'last year': -1 })[ym[1]]; s = s.slice(0, ym.index).trim() }
  const roll = (fn, label, named) => {
    if (year != null) { const ms = fn(year); return ms == null ? null : { ms, label, hasYear: true, named } }
    for (let y = ty; y < ty + 9; y++) { const ms = fn(y); if (ms != null && (!opts.future || ms >= t)) return { ms, label, hasYear: false, named } }
    return null;
  };
  let m;
  if ((m = s.match(/^(next|this|coming) (\w+day)$/)) || (m = s.match(/^()(monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/))) {
    const wd = WDAYS.indexOf(m[2]); if (wd < 0) return null; let add = (wd - new Date(t).getUTCDay() + 7) % 7; if (m[1] === 'next' && add === 0) add = 7; if (!add && !m[1]) add = 7;
    return { ms: t + add * DAY, hasYear: true };
  }
  const n = namedFind(s); if (n) return roll(n[2], n[0], true);
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) return { ms: U(+m[1], m[2] - 1, +m[3]), hasYear: true };
  if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?$/))) { const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] - (+m[3] > ty % 100 + 10 ? 100 : 0) : +m[3]) : null; if (y != null) year = y; return roll(yy => U(yy, m[2] - 1, +m[1])) }
  if ((m = s.match(new RegExp(`^(\\d{1,2})(?:st|nd|rd|th)?(?: of)? (${MON})(?: (\\d{4}))?$`)))) { if (m[3]) year = +m[3]; const mi = monthIdx(m[2]); return roll(yy => U(yy, mi, +m[1])) }
  if ((m = s.match(new RegExp(`^(${MON})(?: the)? (\\d{1,2})(?:st|nd|rd|th)?(?: (\\d{4}))?$`)))) { if (m[3]) year = +m[3]; const mi = monthIdx(m[1]); return roll(yy => U(yy, mi, +m[2])) }
  if (opts.month && (m = s.match(new RegExp(`^(${MON})(?: (\\d{4}))?$`)))) { if (m[2]) year = +m[2]; const mi = monthIdx(m[1]); return roll(yy => U(yy, mi, 1)) }
  return null;
}
function needDate(raw, opts) { const r = parseDate(raw, opts); if (!r || !isFinite(r.ms)) throw new Error(`I couldn't make out the date "${raw}"`); return r }
const dateLabel = r => r.label ? `${r.label} (${fmt(r.ms)})` : fmt(r.ms);

// ---------- time zone helpers ----------
const localTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' } catch { return 'UTC' } };
const clock = (date, tz, o = {}) => date.toLocaleTimeString('en-GB', { timeZone: tz, hour: 'numeric', minute: '2-digit', hour12: true, ...o });
const dayName = (date, tz) => date.toLocaleDateString('en-GB', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'short' });
function offsetMin(tz, date = new Date()) {
  const p = {}; for (const x of new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(date)) p[x.type] = +x.value;
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second) - date.getTime()) / 60000);
}
const gmt = m => 'GMT' + (m === 0 ? '' : (m > 0 ? '+' : '−') + Math.floor(Math.abs(m) / 60) + (Math.abs(m) % 60 ? ':' + String(Math.abs(m) % 60).padStart(2, '0') : ''));
const hrs = m => { const a = Math.abs(m), h = Math.floor(a / 60), mm = a % 60; return (h ? plural(h, 'hour') : '') + (h && mm ? ' and ' : '') + (mm ? plural(mm, 'minute') : '') || 'no time' };
// Countries with several zones: the geocoder gives no zone, so use the capital's or the largest city's.
const BIG_TZ = { AU: 'Australia/Sydney', US: 'America/New_York', CA: 'America/Toronto', RU: 'Europe/Moscow', BR: 'America/Sao_Paulo', MX: 'America/Mexico_City', ID: 'Asia/Jakarta', CN: 'Asia/Shanghai', KZ: 'Asia/Almaty', CL: 'America/Santiago', AR: 'America/Argentina/Buenos_Aires', NZ: 'Pacific/Auckland', CD: 'Africa/Kinshasa', MN: 'Asia/Ulaanbaatar', PT: 'Europe/Lisbon', ES: 'Europe/Madrid', EC: 'America/Guayaquil', FM: 'Pacific/Pohnpei', KI: 'Pacific/Tarawa', PF: 'Pacific/Tahiti', GL: 'America/Nuuk', UA: 'Europe/Kyiv' };
async function place(k, q) {
  q = String(q || '').trim().replace(/^the /, '');
  if (!q || /^(?:here|my (?:time|location|place)|local(?: time)?|where i am|me)$/.test(q)) { const h = await k.here().catch(() => null); return { name: h && h.name !== 'your location' ? h.name : 'Here', tz: (h && h.tz) || localTz(), lat: h?.lat, lon: h?.lon, cc: h?.cc } }
  const g = await k.geocode(q).catch(() => null); if (!g) throw new Error(`I couldn't find a place called ${q}`);
  if (!g.tz) g.tz = BIG_TZ[g.cc]; if (!g.tz) throw new Error(`${g.name} spans several time zones; name a city, if you would`);
  return g;
}

// ---------- countries for the holiday API ----------
const ALIAS = { uk: 'GB', britain: 'GB', 'great britain': 'GB', england: 'GB', scotland: 'GB', wales: 'GB', 'northern ireland': 'GB', 'united kingdom': 'GB', us: 'US', usa: 'US', america: 'US', 'united states': 'US', 'united states of america': 'US', states: 'US', holland: 'NL', 'south korea': 'KR', korea: 'KR', uae: 'AE', emirates: 'AE', 'czech republic': 'CZ', czechia: 'CZ', russia: 'RU', vietnam: 'VN', 'ivory coast': 'CI', turkey: 'TR', 'türkiye': 'TR' };
async function country(k, q) {
  const list = await k.get(NAGER + 'AvailableCountries', { ttl: 86400 });
  const byCc = cc => list.find(c => c.countryCode === cc);
  q = String(q || '').toLowerCase().trim().replace(/^the /, '');
  if (!q || /^(?:here|my country|this country)$/.test(q)) {
    const h = await k.here().catch(() => null);
    let cc = h?.cc?.toUpperCase();
    if (!cc && typeof navigator !== 'undefined') cc = (navigator.language || '').split('-')[1];
    const hit = byCc(cc || 'GB') || byCc('GB'); return { cc: hit.countryCode, name: hit.name };
  }
  const hit = byCc(ALIAS[q]) || (q.length === 2 && byCc(q.toUpperCase())) || list.find(c => c.name.toLowerCase() === q) || list.find(c => c.name.toLowerCase().startsWith(q)) || list.find(c => c.name.toLowerCase().includes(q));
  if (!hit) throw new Error(`I don't have a holiday calendar for ${q}`);
  return { cc: hit.countryCode, name: hit.name };
}
const theName = n => /^(United|Netherlands|Philippines|Bahamas|Czech|Dominican|Gambia|Central African|Faroe|Vatican)/.test(n) ? 'the ' + n : n;
const hdate = s => { const [y, m, d] = s.split('-').map(Number); return U(y, m - 1, d) };
const yearArg = (s, ty) => !s ? ty : /next/.test(s) ? ty + 1 : /last/.test(s) ? ty - 1 : /\d{4}/.test(s) ? +s.match(/\d{4}/)[0] : ty;

// ---------- sun ----------
async function sun(k, q, when) {
  const p = await place(k, q);
  const tz = p.tz || localTz();
  if (p.lat == null) throw new Error("I couldn't work out where you are");
  const local = new Date(Date.now() + (when === 'tomorrow' ? DAY : 0)).toLocaleDateString('en-CA', { timeZone: tz });
  const d = await k.get(`https://api.sunrise-sunset.org/json?lat=${p.lat}&lng=${p.lon}&formatted=0&date=${local}`, { ttl: 3600 });
  if (d.status !== 'OK') throw new Error('the sun service had no answer for that place');
  const r = d.results, T = x => new Date(x), c = x => { const t = T(x); return isNaN(t) || t.getUTCFullYear() < 1971 ? '—' : clock(t, tz) };
  return { p, tz, r, T, c, label: (p.name || 'here') + (p.country ? ', ' + p.country : ''), when: when === 'tomorrow' ? 'tomorrow' : 'today', date: local };
}

// ---------- lore ----------
const SIGNS = [['Capricorn', '♑', 0, 19, 'Earth', 'Saturn'], ['Aquarius', '♒', 1, 18, 'Air', 'Uranus'], ['Pisces', '♓', 2, 20, 'Water', 'Neptune'], ['Aries', '♈', 3, 19, 'Fire', 'Mars'], ['Taurus', '♉', 4, 20, 'Earth', 'Venus'], ['Gemini', '♊', 5, 20, 'Air', 'Mercury'], ['Cancer', '♋', 6, 22, 'Water', 'the Moon'], ['Leo', '♌', 7, 22, 'Fire', 'the Sun'], ['Virgo', '♍', 8, 22, 'Earth', 'Mercury'], ['Libra', '♎', 9, 22, 'Air', 'Venus'], ['Scorpio', '♏', 10, 21, 'Water', 'Pluto'], ['Sagittarius', '♐', 11, 21, 'Fire', 'Jupiter'], ['Capricorn', '♑', 12, 31, 'Earth', 'Saturn']];
const starSign = (m, d) => SIGNS.find(s => m < s[2] || (m === s[2] && d <= s[3]));
const ANIMALS = ['Rat', 'Ox', 'Tiger', 'Rabbit', 'Dragon', 'Snake', 'Horse', 'Goat', 'Monkey', 'Rooster', 'Dog', 'Pig'];
const ELEMENTS = ['Metal', 'Metal', 'Water', 'Water', 'Wood', 'Wood', 'Fire', 'Fire', 'Earth', 'Earth'];
const chinese = y => ({ animal: ANIMALS[((y - 4) % 12 + 12) % 12], element: ELEMENTS[((y % 10) + 10) % 10] });
const STONES = ['Garnet', 'Amethyst', 'Aquamarine', 'Diamond', 'Emerald', 'Pearl and Alexandrite', 'Ruby', 'Peridot', 'Sapphire', 'Opal and Tourmaline', 'Topaz and Citrine', 'Turquoise and Tanzanite'];
const FLOWERS = ['Carnation and Snowdrop', 'Violet and Primrose', 'Daffodil', 'Daisy and Sweet Pea', 'Lily of the Valley and Hawthorn', 'Rose and Honeysuckle', 'Larkspur and Water Lily', 'Gladiolus and Poppy', 'Aster and Morning Glory', 'Marigold and Cosmos', 'Chrysanthemum', 'Narcissus and Holly'];

// ---------- panels ----------
function calendarHtml(k, y, m, marks = {}) {
  const t = todayU(), first = new Date(U(y, m, 1)).getUTCDay(), lead = (first + 6) % 7, days = new Date(U(y, m + 1, 0)).getUTCDate();
  const cell = 'padding:8px 4px;text-align:center;border:1px solid color-mix(in srgb,var(--c) 18%,transparent);font-size:16px';
  let html = '<table style="table-layout:fixed"><thead><tr>' + ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<th style="text-align:center">${d}</th>`).join('') + '</tr></thead><tbody><tr>';
  for (let i = 0; i < lead; i++) html += `<td style="${cell};opacity:.2"></td>`;
  for (let d = 1; d <= days; d++) {
    const ms = U(y, m, d), col = (lead + d - 1) % 7, isT = ms === t, mk = marks[ms];
    html += `<td title="${k.esc(mk || '')}" style="${cell};${isT ? 'background:var(--c);color:#000;font-weight:700;box-shadow:0 0 14px var(--c)' : mk ? 'color:var(--warn);font-weight:700' : col > 4 ? 'opacity:.7' : ''}">${d}${mk && !isT ? '•' : ''}</td>`;
    if (col === 6 && d < days) html += '</tr><tr>';
  }
  return html + '</tr></tbody></table>';
}

let cdTimer = null;
function tick(wb, sel, target) {
  if (typeof window === 'undefined' || !wb || typeof wb.querySelector !== 'function') return;
  const el = wb.querySelector(sel); if (!el || !('isConnected' in el)) return;
  clearInterval(cdTimer);
  const draw = () => {
    if (!el.isConnected) { clearInterval(cdTimer); return }
    let s = Math.max(0, Math.floor((target - Date.now()) / 1000));
    const dd = Math.floor(s / 86400); s %= 86400; const hh = Math.floor(s / 3600); s %= 3600;
    el.textContent = `${dd}d ${String(hh).padStart(2, '0')}h ${String(Math.floor(s / 60)).padStart(2, '0')}m ${String(s % 60).padStart(2, '0')}s`;
  };
  draw(); cdTimer = setInterval(draw, 1000);
}
const countdownText = target => { let s = Math.max(0, Math.floor((target - Date.now()) / 1000)); const dd = Math.floor(s / 86400); s %= 86400; const hh = Math.floor(s / 3600); s %= 3600; return `${dd}d ${String(hh).padStart(2, '0')}h ${String(Math.floor(s / 60)).padStart(2, '0')}m ${String(s % 60).padStart(2, '0')}s` };

// ---------- visuals: clock faces, timelines, sun arcs, count-up numbers ----------
const VIS = `<style>
.tmv-faces{display:flex;flex-wrap:wrap;gap:14px;justify-content:center;margin:8px 0 12px}
.tmv-face{text-align:center;animation:pkIn .5s both;flex:0 1 150px;min-width:110px}
.tmv-face svg{width:100%;max-width:150px;filter:drop-shadow(0 0 10px color-mix(in srgb,var(--c) 45%,transparent))}
.tmv-face b{display:block;color:#fff;font:700 clamp(13px,2.6cqw,16px) Orbitron,sans-serif;margin-top:4px}
.tmv-face span{display:block;font-size:13px;opacity:.75}
.tmv-tl{position:relative;margin:12px 0 12px 8px;padding-left:20px;border-left:2px solid color-mix(in srgb,var(--c) 40%,transparent)}
.tmv-ev{position:relative;margin:0 0 9px;padding:6px 10px;background:color-mix(in srgb,var(--c) 6%,transparent);animation:pkIn .45s both;display:flex;gap:10px;align-items:center;cursor:default}
.tmv-ev[data-run]{cursor:pointer}.tmv-ev[data-run]:hover{background:color-mix(in srgb,var(--c) 16%,transparent)}
.tmv-ev:before{content:'';position:absolute;left:-27px;top:50%;width:10px;height:10px;margin-top:-5px;border-radius:50%;background:var(--c);box-shadow:0 0 10px var(--c)}
.tmv-ev.past{opacity:.42}.tmv-ev.next:before{background:var(--warn);box-shadow:0 0 14px var(--warn);animation:tmvBeat 1.6s ease-in-out infinite}
.tmv-ev .t{flex:1;min-width:0}.tmv-ev .t b{display:block;color:#fff;font-size:16px}.tmv-ev .t span{opacity:.75;font-size:13px}
.tmv-ev .d{font:600 12px Orbitron,sans-serif;color:var(--c2);flex:none;text-align:right}
.tmv-chip{flex:none;font:700 11px Orbitron,sans-serif;padding:3px 9px;border:1px solid var(--c);color:var(--c2);border-radius:12px;white-space:nowrap}
.tmv-ev.next .tmv-chip,.tmv-chip.hot{border-color:var(--warn);color:var(--warn);box-shadow:0 0 10px color-mix(in srgb,var(--warn) 50%,transparent)}
.tmv-sun{width:100%;display:block;margin:6px 0 2px;overflow:visible}
.tmv-sun .arc{fill:none;stroke:#ffd166;stroke-width:3;filter:drop-shadow(0 0 6px #ffb347);stroke-dasharray:1400;animation:tmvDraw 1.8s both}
.tmv-sun text{font:600 11px Rajdhani,sans-serif;fill:#cfe}
.tmv-sun .lbl{font:700 12px Orbitron,sans-serif;fill:#fff}
@keyframes tmvBeat{50%{transform:scale(1.6)}}
@keyframes tmvDraw{from{stroke-dashoffset:1400}to{stroke-dashoffset:0}}
</style>`;
const hms = (date, tz) => { const p = {}; for (const x of new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(date)) p[x.type] = +x.value; return [p.hour % 24, p.minute, p.second] };
// An analogue clock face with hands set to the local time in tz; live hands keep turning.
function face(k, date, tz, name, sub, live = true) {
  const [h, mi, s] = hms(date, tz), night = h < 6 || h >= 19;
  const aH = (h % 12) * 30 + mi * .5 + s / 120, aM = mi * 6 + s * .1, aS = s * 6;
  const hand = (a, len, w, col, dur) => `<g transform="rotate(${a.toFixed(2)} 50 50)"><line x1="50" y1="${(50 + len * .2).toFixed(1)}" x2="50" y2="${50 - len}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>${live ? `<animateTransform attributeName="transform" type="rotate" from="${a.toFixed(2)} 50 50" to="${(a + 360).toFixed(2)} 50 50" dur="${dur}s" repeatCount="indefinite"/>` : ''}</g>`;
  let ticks = ''; for (let i = 0; i < 60; i++) { const big = i % 5 === 0, r1 = big ? 38 : 41, a = i * 6 * Math.PI / 180; ticks += `<line x1="${(50 + r1 * Math.sin(a)).toFixed(1)}" y1="${(50 - r1 * Math.cos(a)).toFixed(1)}" x2="${(50 + 44 * Math.sin(a)).toFixed(1)}" y2="${(50 - 44 * Math.cos(a)).toFixed(1)}" stroke="${big ? '#fff' : 'rgba(255,255,255,.35)'}" stroke-width="${big ? 2 : .8}"/>` }
  return `<div class="tmv-face"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="47" fill="${night ? '#030a18' : '#0b2233'}" stroke="var(--c)" stroke-width="2"/>${ticks}<text x="50" y="68" text-anchor="middle" font-size="9" fill="${night ? '#9ab' : '#ffd166'}">${night ? '☾' : '☀'}</text>` +
    hand(aH, 24, 4, '#fff', 43200) + hand(aM, 34, 2.6, 'var(--c2)', 3600) + (live ? hand(aS, 38, 1, '#ff6b6b', 60) : '') + `<circle cx="50" cy="50" r="3" fill="var(--warn)"/></svg><b>${k.esc(clock(date, tz))}</b><span>${k.esc(name)}${sub ? ' · ' + k.esc(sub) : ''}</span></div>`;
}
const faces = (k, list) => `<div class="tmv-faces">${list.map((f, i) => face(k, f.date, f.tz, f.name, f.sub, f.live !== false).replace('class="tmv-face"', `class="tmv-face" style="animation-delay:${(i * .08).toFixed(2)}s"`)).join('')}</div>`;
// A vertical timeline: [{title, sub, date (ms), run}] with countdown chips.
function timeline(k, items) {
  const t = todayU(), nx = items.find(x => x.date >= t);
  return `<div class="tmv-tl">${items.map((x, i) => { const n = Math.round((x.date - t) / DAY), cls = x.date < t ? 'past' : x === nx ? 'next' : '';
    const chip = n === 0 ? 'TODAY' : n === 1 ? 'TOMORROW' : n > 0 ? (n < 60 ? `IN ${n} DAYS` : `IN ${Math.round(n / 7)} WKS`) : n === -1 ? 'YESTERDAY' : `${-n}D AGO`;
    return `<div class="tmv-ev ${cls}" ${x.run ? `data-run="${k.esc(x.run)}"` : ''} style="animation-delay:${Math.min(i * .04, 1.6).toFixed(2)}s"><div class="t"><b>${k.esc(x.title)}</b>${x.sub ? `<span>${k.esc(x.sub)}</span>` : ''}</div><div class="d">${k.esc(x.when || fmt(x.date, { weekday: 'short', day: 'numeric', month: 'short' }))}</div><span class="tmv-chip">${chip}</span></div>` }).join('')}</div>`;
}
// A big number that counts up from zero when the panel opens.
const bigCount = (k, n, small, cls = '') => `<div class="big tmv-count ${cls}" data-n="${Number(n) || 0}"><span>${k.esc(Number(n).toLocaleString('en-GB'))}</span>${small ? `<small>${k.esc(small)}</small>` : ''}</div>`;
function animate(wb) {
  if (typeof window === 'undefined' || !wb || typeof wb.querySelectorAll !== 'function') return;
  wb.querySelectorAll('.tmv-count').forEach(el => {
    const to = +el.dataset.n, sp = el.querySelector('span'); if (!sp || !isFinite(to) || !to) return; const t0 = performance.now(), dur = 1300;
    const step = now => { const f = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - f, 3); sp.textContent = Math.round(to * e).toLocaleString('en-GB'); if (f < 1 && el.isConnected) requestAnimationFrame(step) };
    requestAnimationFrame(step);
  });
}
const panelA = (k, title, html, kind) => { const wb = k.panel(title, VIS + html, kind); animate(wb); return wb };
const mapA = (k, title, pts, o = {}) => k.mapPoints(title, pts.filter(p => p && p.lat != null && p.lon != null && isFinite(+p.lat) && isFinite(+p.lon)), { ...o, html: VIS + (o.html || '') }).then(wb => { animate(wb); return wb }, () => null);
// Local hour (0-24, fractional) of an instant in a zone.
const localH = (d, tz) => { const [h, m, s] = hms(d, tz); return h + m / 60 + s / 3600 };
// The sun's path across the day: arc from sunrise to sunset, golden and blue bands, and where the sun is now.
function sunArc(k, s) {
  const ok = x => { const t = s.T(x); return !isNaN(t) && t.getUTCFullYear() > 1971 ? t : null };
  const rise = ok(s.r.sunrise), set = ok(s.r.sunset), noon = ok(s.r.solar_noon), cb = ok(s.r.civil_twilight_begin), ce = ok(s.r.civil_twilight_end);
  if (!rise || !set) return '';
  const W = 600, H = 210, base = 170, A = 130, X = h => 20 + h / 24 * (W - 40);
  const hr = localH(rise, s.tz), hs = localH(set, s.tz); if (hs <= hr) return '';
  const Y = h => base - A * Math.sin(Math.PI * (h - hr) / (hs - hr));
  let path = ''; for (let i = 0; i <= 60; i++) { const h = hr + (hs - hr) * i / 60; path += (i ? 'L' : 'M') + X(h).toFixed(1) + ',' + Y(h).toFixed(1) }
  const band = (a, b, col) => a != null && b != null && b > a ? `<rect x="${X(a).toFixed(1)}" y="20" width="${(X(b) - X(a)).toFixed(1)}" height="${base - 20}" fill="${col}"/>` : '';
  const hcb = cb ? localH(cb, s.tz) : null, hce = ce ? localH(ce, s.tz) : null;
  const mark = (h, lbl, t, col = '#ffd166') => `<g><line x1="${X(h).toFixed(1)}" y1="${base}" x2="${X(h).toFixed(1)}" y2="${(Y(h) - 4).toFixed(1)}" stroke="${col}" stroke-dasharray="2 3" opacity=".6"/><circle cx="${X(h).toFixed(1)}" cy="${Y(h).toFixed(1)}" r="5" fill="${col}"/><text class="lbl" x="${X(h).toFixed(1)}" y="${base + 17}" text-anchor="middle">${k.esc(t)}</text><text x="${X(h).toFixed(1)}" y="${base + 31}" text-anchor="middle">${lbl}</text></g>`;
  let now = '';
  if (s.when === 'today') {
    const hn = localH(new Date(), s.tz), up = hn > hr && hn < hs, y = up ? Y(hn) : base + 8;
    now = `<g><circle cx="${X(hn).toFixed(1)}" cy="${y.toFixed(1)}" r="16" fill="${up ? '#ffd166' : '#9ab'}" opacity=".25"><animate attributeName="r" values="10;22;10" dur="2.4s" repeatCount="indefinite"/><animate attributeName="opacity" values=".5;0;.5" dur="2.4s" repeatCount="indefinite"/></circle><circle cx="${X(hn).toFixed(1)}" cy="${y.toFixed(1)}" r="9" fill="${up ? '#ffe28a' : '#cdd'}" style="filter:drop-shadow(0 0 10px ${up ? '#ffb347' : '#9ab'})"/><text class="lbl" x="${X(hn).toFixed(1)}" y="${(y - 16).toFixed(1)}" text-anchor="middle">NOW</text></g>`;
  }
  const hours = [0, 6, 12, 18, 24].map(h => `<text x="${X(h).toFixed(1)}" y="${H + 12}" text-anchor="middle" opacity=".55">${String(h % 24).padStart(2, '0')}:00</text>`).join('');
  return `<svg class="tmv-sun" viewBox="0 0 ${W} ${H + 16}"><defs><linearGradient id="tmvSky" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#0b3a5a" stop-opacity=".55"/><stop offset="1" stop-color="#ffb347" stop-opacity=".12"/></linearGradient></defs>` +
    `<rect x="${X(hr).toFixed(1)}" y="20" width="${(X(hs) - X(hr)).toFixed(1)}" height="${base - 20}" fill="url(#tmvSky)"/>` +
    band(hcb, hr, 'rgba(90,140,255,.28)') + band(hs, hce, 'rgba(90,140,255,.28)') + band(hr, Math.min(hr + 1, hs), 'rgba(255,179,71,.3)') + band(Math.max(hs - 1, hr), hs, 'rgba(255,179,71,.3)') +
    `<line x1="20" y1="${base}" x2="${W - 20}" y2="${base}" stroke="var(--c)" stroke-width="1.5" opacity=".7"/><path class="arc" d="${path}"/>` +
    mark(hr, 'SUNRISE', clock(rise, s.tz)) + (noon ? mark(localH(noon, s.tz), 'SOLAR NOON', clock(noon, s.tz), '#fff') : '') + mark(hs, 'SUNSET', clock(set, s.tz), '#ff9f5a') + now + hours +
    `<g font-size="11"><rect x="24" y="4" width="10" height="10" fill="rgba(255,179,71,.6)"/><text x="38" y="13">golden hour</text><rect x="118" y="4" width="10" height="10" fill="rgba(90,140,255,.6)"/><text x="132" y="13">blue hour</text></g></svg>`;
}
const sunPin = s => [{ lat: s.p.lat, lon: s.p.lon, label: `${s.p.name} · ☀ ${s.c(s.r.sunrise)} → ${s.c(s.r.sunset)}`, color: '#ffd166', size: 1.4 }];

// A date-ish thing follows: a digit, month, weekday, named day, birthday, or today/tomorrow.
const DATEISH = `(?=\\d|(?:the |my |next |this )?(?:${MON}|${NAMED_RE}|monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow|yesterday|birthday|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|twent|thirt|\\w+teenth|(?:my |his |her |our |their )(?:birthday|anniversary|wedding|holiday|trip|party)))`;
const TIME_RE = "(\\d{1,2}(?::\\d\\d)? ?(?:am|pm|a\\.m\\.|p\\.m\\.)|\\d{1,2}:\\d\\d|noon|midday|midnight)";
const parseClock = s => { s = s.replace(/\./g, ''); if (/noon|midday/.test(s)) return [12, 0]; if (/midnight/.test(s)) return [0, 0]; const m = s.match(/(\d{1,2})(?::(\d\d))? ?(am|pm)?/); let h = +m[1]; const mi = +(m[2] || 0); if (m[3] === 'pm' && h < 12) h += 12; if (m[3] === 'am' && h === 12) h = 0; if (h > 23 || mi > 59) throw new Error("that isn't a time I recognise"); return [h, mi] };

export const skills = [
  // ---------------- holidays ----------------
  {
    id: 'tm_holidays', name: 'Public holidays', desc: 'Every public holiday for a country this year, next year or any year.',
    re: /^(?:what are |list |show (?:me )?|give me )?(?:the |all )?(?:public|bank|national) holidays(?: (?:in|for) (?:the )?(.+?))?(?: (this year|next year|last year|(?:in |for )?20\d\d))?$/,
    examples: ['public holidays in france', 'bank holidays in the uk next year', 'what are the public holidays in japan in 2027', 'bank holidays'],
    async run(m, k) {
      let q = m[1], ys = m[2]; if (q && /^20\d\d$/.test(q)) { ys = q; q = '' }
      const ty = new Date().getFullYear(), year = yearArg(ys, ty);
      k.status('CHECKING THE HOLIDAY CALENDAR');
      const c = await country(k, q), list = await k.get(`${NAGER}PublicHolidays/${year}/${c.cc}`, { ttl: 86400 });
      if (!list.length) throw new Error(`I have no holidays listed for ${c.name} in ${year}`);
      const t = todayU(), seen = new Set(), rows = list.filter(h => { const key = h.date + h.name; if (seen.has(key)) return false; seen.add(key); return true });
      const next = rows.find(h => hdate(h.date) >= t);
      panelA(k, `HOLIDAYS · ${c.name} ${year}`, k.ui.h(`${c.name} · ${year}`, `${rows.length} public holidays`) +
        (next ? bigCount(k, (hdate(next.date) - t) / DAY, ((hdate(next.date) - t) / DAY === 1 ? 'day to ' : 'days to ') + next.name) : '') +
        timeline(k, rows.map(h => ({ title: h.name, sub: (h.localName !== h.name ? h.localName + ' · ' : '') + (h.global ? 'Nationwide' : 'Regional') + (h.types?.length ? ' · ' + h.types.join(', ') : ''), date: hdate(h.date) }))) +
        k.ui.chips([`long weekends in ${c.name.toLowerCase()}`, `when is the next public holiday in ${c.name.toLowerCase()}`, `public holidays in ${c.name.toLowerCase()} ${year === ty ? 'next year' : 'this year'}`]));
      return k.say(`${theName(c.name)} has ${rows.length} public holidays in ${year}.` + (next ? ` The next is ${next.name} on ${fmt(hdate(next.date), { weekday: 'long', day: 'numeric', month: 'long' })}.` : ''));
    },
  },
  {
    id: 'tm_next_holiday', name: 'Next public holiday', desc: 'The next public holiday in a country, with the ones after it.',
    re: /^(?:when(?:'s| is) |what(?:'s| is) )?(?:the )?next (?:public |bank |national )?holiday(?: (?:in|for) (?:the )?(.+))?$/,
    examples: ['when is the next public holiday in germany', 'when is the next bank holiday', "what's the next holiday in the usa"],
    async run(m, k) {
      k.status('CHECKING THE HOLIDAY CALENDAR');
      const c = await country(k, m[1]), list = await k.get(`${NAGER}NextPublicHolidays/${c.cc}`, { ttl: 3600 });
      if (!list.length) throw new Error(`I have no upcoming holidays for ${c.name}`);
      const n = list[0], ms = hdate(n.date), days = (ms - todayU()) / DAY;
      panelA(k, 'NEXT HOLIDAY · ' + c.name, k.ui.h(n.name, `${c.name} · ${fmt(ms)}`) + (days === 0 ? k.ui.big('TODAY') : bigCount(k, days, days === 1 ? 'day to go' : 'days to go')) +
        timeline(k, list.slice(0, 8).map(h => ({ title: h.name, sub: h.localName !== h.name ? h.localName : '', date: hdate(h.date) }))) + k.ui.chips([`public holidays in ${c.name.toLowerCase()}`, `long weekends in ${c.name.toLowerCase()}`]));
      return k.say(days === 0 ? `Today is ${n.name} in ${theName(c.name)}.` : `The next public holiday in ${theName(c.name)} is ${n.name}, on ${fmt(ms, { weekday: 'long', day: 'numeric', month: 'long' })}. That's ${days === 1 ? 'tomorrow' : 'in ' + days + ' days'}.`);
    },
  },
  {
    id: 'tm_is_holiday', name: 'Is today a holiday', desc: 'Whether today is a public holiday in a country.',
    re: /^is (?:it |today )?(?:a )?(?:public |bank |national )?holiday(?: today)?(?: (?:in|for) (?:the )?(.+?))?(?: today)?$/,
    examples: ['is today a holiday', 'is today a bank holiday in spain', 'is it a public holiday today in canada'],
    async run(m, k) {
      k.status('CHECKING THE HOLIDAY CALENDAR');
      const c = await country(k, m[1]), y = new Date().getFullYear(), t = todayU();
      const list = await k.get(`${NAGER}PublicHolidays/${y}/${c.cc}`, { ttl: 86400 });
      const hits = list.filter(h => hdate(h.date) === t), next = list.find(h => hdate(h.date) > t);
      panelA(k, 'HOLIDAY CHECK · ' + c.name, k.ui.h(hits.length ? 'Yes, a holiday' : 'An ordinary day', `${c.name} · ${fmt(t)}`) +
        (hits.length ? k.ui.list(hits.map(h => ({ title: h.name, sub: h.localName, meta: h.global ? 'Nationwide' : 'Regional' }))) : k.ui.big('NO', 'public holiday today')) +
        (next ? k.ui.kv([['Next holiday', next.name], ['On', fmtShort(hdate(next.date))], ['In', plural((hdate(next.date) - t) / DAY, 'day')]]) + timeline(k, list.filter(h => hdate(h.date) >= t).slice(0, 4).map(h => ({ title: h.name, sub: h.localName !== h.name ? h.localName : '', date: hdate(h.date) }))) : '') + k.ui.chips([`public holidays in ${c.name.toLowerCase()}`]));
      if (hits.length) return k.say(`Indeed it is. Today is ${hits[0].name} in ${theName(c.name)}${hits[0].global ? '' : ', in some regions at least'}.`);
      return k.say(`I'm afraid not, today is an ordinary working day in ${theName(c.name)}.` + (next ? ` The next holiday is ${next.name}, in ${plural((hdate(next.date) - t) / DAY, 'day')}.` : ''));
    },
  },
  {
    id: 'tm_long_weekends', name: 'Long weekends', desc: 'Long weekends in a country this year, including bridge days to book off.',
    re: /^(?:when(?:'s| is| are) )?(?:the )?(next )?long weekends?(?: (?:in|for) (?:the )?(.+?))?(?: (this year|next year|(?:in |for )?20\d\d))?$/,
    examples: ['long weekends in ireland', 'when is the next long weekend', 'long weekends next year'],
    async run(m, k) {
      let q = m[2], ys = m[3]; if (q && /^20\d\d$/.test(q)) { ys = q; q = '' }
      const ty = new Date().getFullYear(), year = yearArg(ys, ty), t = todayU();
      k.status('FINDING LONG WEEKENDS');
      const c = await country(k, q);
      let list = await k.get(`${NAGER}LongWeekend/${year}/${c.cc}`, { ttl: 86400 });
      let up = list.filter(w => hdate(w.endDate) >= t);
      if (m[1] && !up.length && !ys) { list = await k.get(`${NAGER}LongWeekend/${ty + 1}/${c.cc}`, { ttl: 86400 }); up = list }
      if (!list.length) throw new Error(`I found no long weekends for ${c.name}`);
      const show = m[1] ? up : list, nx = up[0];
      panelA(k, `LONG WEEKENDS · ${c.name}`, k.ui.h(`Long weekends · ${c.name}`, `${list.length} in ${parts(hdate(list[0].startDate))[0]}`) +
        timeline(k, show.map(w => ({ title: `${fmt(hdate(w.startDate), { weekday: 'short', day: 'numeric', month: 'short' })} to ${fmt(hdate(w.endDate), { weekday: 'short', day: 'numeric', month: 'short' })}`, sub: w.needBridgeDay ? 'Book off ' + (w.bridgeDays || []).map(b => fmt(hdate(b), { weekday: 'long', day: 'numeric', month: 'short' })).join(', ') : 'No leave needed', when: plural(w.dayCount, 'day'), date: hdate(w.startDate) }))) +
        k.ui.chips([`public holidays in ${c.name.toLowerCase()}`]));
      if (m[1] && nx) return k.say(`The next long weekend in ${theName(c.name)} runs from ${fmt(hdate(nx.startDate), { weekday: 'long', day: 'numeric', month: 'long' })}, ${plural(nx.dayCount, 'day')} in all${nx.needBridgeDay ? ', if you book a bridge day' : ''}.`);
      return k.say(`${theName(c.name)} has ${list.length} long weekends that year${nx ? `. The next begins on ${fmt(hdate(nx.startDate), { weekday: 'long', day: 'numeric', month: 'long' })}.` : '.'}`);
    },
  },
  {
    id: 'tm_world_holidays', name: 'Holidays around the world', desc: 'Public holidays happening worldwide in the coming week.',
    re: /^(?:public |bank )?holidays (?:around the world|worldwide|across the world)(?: (?:today|this week))?$|^(?:which|what) countries (?:have|are having|celebrate) (?:a )?(?:public |bank |national )?holidays? (?:today|this week)$/,
    examples: ['holidays around the world', 'which countries have a holiday today', 'public holidays worldwide this week'],
    async run(m, k) {
      k.status('SURVEYING THE WORLD');
      const [list, cs] = await Promise.all([k.get(NAGER + 'NextPublicHolidaysWorldwide', { ttl: 3600 }), k.get(NAGER + 'AvailableCountries', { ttl: 86400 })]);
      const nm = cc => (cs.find(c => c.countryCode === cc) || {}).name || cc, t = todayU();
      const today = list.filter(h => hdate(h.date) === t);
      const ccs = [...new Set(list.map(h => h.countryCode))].slice(0, 30);
      const geo = await Promise.all(ccs.map(cc => k.geocode(nm(cc)).then(g => g.cc && g.cc.toUpperCase() === cc ? g : null).catch(() => null)));
      const pts = ccs.map((cc, i) => { const g = geo[i]; if (!g) return null; const hs = list.filter(h => h.countryCode === cc), first = hs[0], today0 = hdate(first.date) === t;
        return { lat: g.lat, lon: g.lon, label: `${nm(cc)} · ${today0 ? 'TODAY' : fmt(hdate(first.date), { weekday: 'short', day: 'numeric' })}`, color: today0 ? '#ff6b6b' : undefined, size: today0 ? 1.5 : 1, info: `<b>${k.esc(nm(cc))}</b><br>` + hs.map(h => `${k.esc(h.name)} · ${k.esc(fmtShort(hdate(h.date)))}`).join('<br>') } }).filter(Boolean);
      await mapA(k, 'WORLD HOLIDAYS', pts, { height: '44vh', labels: 30, html: k.ui.h('Holidays around the world', `${list.length} in the coming week · red pins are today`),
        after: timeline(k, list.slice(0, 60).map(h => ({ title: `${nm(h.countryCode)} · ${h.name}`, sub: h.localName !== h.name ? h.localName : '', date: hdate(h.date), run: `public holidays in ${nm(h.countryCode).toLowerCase()}` }))) });
      const first = list[0];
      return k.say(today.length ? `${plural(new Set(today.map(h => h.countryCode)).size, 'country')} have a public holiday today, including ${theName(nm(today[0].countryCode))} for ${today[0].name}.` : `No country has a public holiday today. The next is ${first.name} in ${theName(nm(first.countryCode))}, on ${fmt(hdate(first.date), { weekday: 'long', day: 'numeric', month: 'long' })}.`);
    },
  },

  // ---------------- clocks and time zones ----------------
  {
    id: 'tm_world_clock', name: 'World clock', desc: 'The local time in one or several cities at once.',
    re: /^(?:what(?:'s| is) the )?(?:current |local )?time (?:right )?(?:now )?in (.+)$|^what time is it (?:now |right now )?in (.+)$|^world ?clock(?: for (.+))?$/,
    examples: ['time in tokyo, new york and london', 'what time is it in sydney', "what's the local time in dubai and singapore", 'world clock'],
    async run(m, k) {
      const q = m[1] || m[2] || m[3] || 'london, new york, tokyo and sydney';
      const names = q.split(/\s*,\s*|\s+and\s+|\s*&\s*/).map(s => s.trim()).filter(Boolean).slice(0, 12);
      k.status('SYNCHRONISING CLOCKS');
      const places = await Promise.all(names.map(n => place(k, n).catch(() => null)));
      const ok = places.filter(Boolean); if (!ok.length) throw new Error(`I couldn't find ${q}`);
      const now = new Date(), me = offsetMin(localTz(), now);
      const rows = ok.map(p => { const off = offsetMin(p.tz, now); const diff = off - me; return { title: p.name + (p.country ? ', ' + p.country : ''), sub: `${dayName(now, p.tz)} · ${gmt(off)}${diff ? ' · ' + (diff > 0 ? '+' : '−') + hrs(diff).replace(/ hours?/, 'h').replace(/ and (\d+) minutes?/, ' $1m') + ' on you' : ' · same as you'}`, meta: clock(now, p.tz) } });
      const pins = ok.map(p => { const [hh] = hms(now, p.tz); return { lat: p.lat, lon: p.lon, label: `${p.name} · ${clock(now, p.tz)}`, color: hh < 6 || hh >= 19 ? '#7fa8ff' : '#ffd166', info: `<b>${k.esc(p.name)}</b><br>${k.esc(dayName(now, p.tz))}<br>${k.esc(gmt(offsetMin(p.tz, now)))}` } });
      await mapA(k, 'WORLD CLOCK', pins, { height: '40vh', zoom: 5, html: (ok.length === 1 ? k.ui.h(rows[0].title, rows[0].sub) : k.ui.h('World clock', 'Local time across ' + ok.length + ' places · gold pins in daylight, blue at night')) +
        faces(k, ok.map(p => ({ date: now, tz: p.tz, name: p.name, sub: dayName(now, p.tz).split(' ')[0].slice(0, 3) + ' · ' + gmt(offsetMin(p.tz, now)) }))),
        after: k.ui.list(rows) + k.ui.chips(ok.length > 1 ? [`time difference between ${ok[0].name.toLowerCase()} and ${ok[1].name.toLowerCase()}`] : [`sunrise in ${ok[0].name.toLowerCase()}`]) });
      const said = ok.slice(0, 4).map(p => `${clock(now, p.tz)} in ${p.name}`);
      return k.say(said.length === 1 ? `It's ${said[0]}, ${dayName(now, ok[0].tz).split(' ')[0]}.` : `It's ${said.slice(0, -1).join(', ')} and ${said[said.length - 1]}.`);
    },
  },
  {
    id: 'tm_time_diff', name: 'Time difference', desc: 'How many hours apart two places are.',
    re: /^(?:what(?:'s| is) the )?time (?:difference|gap) (?:between|from) (.+?) (?:and|to) (.+)$|^how many hours (?:ahead|behind) is (.+?) (?:of|from|than) (.+)$/,
    examples: ['time difference between london and tokyo', 'how many hours ahead is bangkok from paris', "what's the time difference between new york and sydney"],
    async run(m, k) {
      const [a, b] = await Promise.all([place(k, m[1] || m[3]), place(k, m[2] || m[4])]);
      const now = new Date(), oa = offsetMin(a.tz, now), ob = offsetMin(b.tz, now), d = oa - ob;
      await mapA(k, 'TIME DIFFERENCE', [{ lat: a.lat, lon: a.lon, label: `${a.name} · ${clock(now, a.tz)}` }, { lat: b.lat, lon: b.lon, label: `${b.name} · ${clock(now, b.tz)}`, color: '#7fdbff' }], {
        height: '36vh', lines: a.lat != null && b.lat != null ? [[{ lat: a.lat, lon: a.lon }, { lat: b.lat, lon: b.lon }]] : [],
        html: k.ui.h(`${a.name} and ${b.name}`, d ? `${a.name} is ${hrs(d)} ${d > 0 ? 'ahead of' : 'behind'} ${b.name}` : 'The same time') +
          faces(k, [{ date: now, tz: a.tz, name: a.name, sub: gmt(oa) }, { date: now, tz: b.tz, name: b.name, sub: gmt(ob) }]) +
          k.ui.big((d >= 0 ? '+' : '−') + (Math.abs(d) / 60).toFixed(Math.abs(d) % 60 ? 1 : 0), 'hours'),
        after: k.ui.kv([[a.name, clock(now, a.tz)], [a.name + ' zone', gmt(oa)], [b.name, clock(now, b.tz)], [b.name + ' zone', gmt(ob)]]) +
          k.ui.chips([`time in ${a.name.toLowerCase()} and ${b.name.toLowerCase()}`, `9am ${a.name.toLowerCase()} in ${b.name.toLowerCase()}`]) });
      return k.say(d ? `${a.name} is ${hrs(d)} ${d > 0 ? 'ahead of' : 'behind'} ${b.name}. It's ${clock(now, a.tz)} there and ${clock(now, b.tz)} in ${b.name}.` : `${a.name} and ${b.name} keep the same time, ${clock(now, a.tz)} at present.`);
    },
  },
  {
    id: 'tm_convert', name: 'Convert a time between cities', desc: 'What a given time in one place is somewhere else.',
    re: new RegExp(`^(?:convert |what(?:'s| is) |when is )?${TIME_RE} (?:in )?(.+?)(?: time)? (?:in|to|for) (.+?)(?: time)?$`),
    examples: ['3pm london in bangkok', 'convert 14:30 paris to sydney time', 'what is 9am new york time in tokyo'],
    async run(m, k) {
      const [h, mi] = parseClock(m[1]);
      const [a, b] = await Promise.all([place(k, m[2]), place(k, m[3])]);
      const ymd = new Date().toLocaleDateString('en-CA', { timeZone: a.tz }).split('-').map(Number);
      let inst = Date.UTC(ymd[0], ymd[1] - 1, ymd[2], h, mi) - offsetMin(a.tz) * 60000;
      inst = Date.UTC(ymd[0], ymd[1] - 1, ymd[2], h, mi) - offsetMin(a.tz, new Date(inst)) * 60000;
      const at = new Date(inst), dayA = at.toLocaleDateString('en-CA', { timeZone: a.tz }), dayB = at.toLocaleDateString('en-CA', { timeZone: b.tz });
      const rel = dayB > dayA ? 'the next day' : dayB < dayA ? 'the day before' : 'the same day';
      await mapA(k, 'TIME CONVERTER', [{ lat: a.lat, lon: a.lon, label: `${a.name} · ${clock(at, a.tz)}` }, { lat: b.lat, lon: b.lon, label: `${b.name} · ${clock(at, b.tz)}`, color: '#7fdbff', size: 1.3 }], {
        height: '34vh', lines: a.lat != null && b.lat != null ? [[{ lat: a.lat, lon: a.lon }, { lat: b.lat, lon: b.lon }]] : [],
        html: k.ui.h(`${clock(at, a.tz)} in ${a.name}`, `${dayName(at, a.tz)} · ${gmt(offsetMin(a.tz, at))}`) +
          faces(k, [{ date: at, tz: a.tz, name: a.name, sub: dayName(at, a.tz), live: false }, { date: at, tz: b.tz, name: b.name, sub: dayName(at, b.tz), live: false }]) + k.ui.big(clock(at, b.tz), b.name),
        after: k.ui.kv([['Day in ' + b.name, dayName(at, b.tz)], ['Zone', gmt(offsetMin(b.tz, at))], ['Your time', clock(at, localTz())]]) +
          k.ui.chips([`time difference between ${a.name.toLowerCase()} and ${b.name.toLowerCase()}`]) });
      return k.say(`${clock(at, a.tz)} in ${a.name} is ${clock(at, b.tz)} in ${b.name}, ${rel}.`);
    },
  },

  // ---------------- date maths ----------------
  {
    id: 'tm_days_until', name: 'Days until', desc: 'How many days until a date, holiday or birthday.',
    re: new RegExp(`^(?:how many (?:days|weeks|sleeps)(?: (?:is it|are there|left))?|how long(?: is it)?|days|sleeps|weeks)(?: left)? (?:until|till|til|before|to) ${DATEISH}(.+)$`),
    examples: ['days until christmas', 'how many days until 4 july', 'how long until new year', 'how many sleeps till my birthday on 12 march'],
    async run(m, k) {
      const r = needDate(m[1], { future: true }), t = todayU(), n = (r.ms - t) / DAY, what = r.label || fmt(r.ms, { day: 'numeric', month: 'long', ...(r.hasYear ? { year: 'numeric' } : {}) });
      panelA(k, 'DAYS UNTIL · ' + what, k.ui.h(what, fmt(r.ms)) + bigCount(k, Math.abs(n), n < 0 ? 'days ago' : n === 1 ? 'day to go' : 'days to go') +
        k.ui.kv([['Weeks', k.num(Math.abs(n) / 7, 1)], ['Weekdays', String(Math.abs(n) - Math.round(Math.abs(n) / 7 * 2))], ['Hours', Math.abs(n * 24).toLocaleString('en-GB')]]) + k.ui.chips([`countdown to ${m[1]}`]));
      if (n === 0) return k.say(`That's today, ${k.name()}.`);
      return k.say(n > 0 ? `${up1(plural(n, 'day'))} until ${what}, which falls on a ${k.cap(WDAYS[new Date(r.ms).getUTCDay()])}.` : `That was ${plural(-n, 'day')} ago.`);
    },
  },
  {
    id: 'tm_days_between', name: 'Days between dates', desc: 'Days, weeks and months between two dates, or since a date.',
    re: /^(?:how many )?(?:days|weeks) (?:are there )?between (.+?) and (.+)$|^how many days (?:from|since) (.+?) (?:to|until|till) (.+)$|^how many days (?:has it been |is it )?since (.+)$/,
    examples: ['days between 1 january 2024 and 15 march 2024', 'how many days from 1 may to 4 july', 'how many days since 20 july 1969'],
    async run(m, k) {
      const a = needDate(m[1] || m[3] || m[5]), b = m[5] ? { ms: todayU(), hasYear: true } : needDate(m[2] || m[4]);
      if (!a.hasYear && !b.hasYear) { const [y] = parts(todayU()); a.ms = U(y, ...parts(a.ms).slice(1)); b.ms = U(y, ...parts(b.ms).slice(1)); if (b.ms < a.ms) b.ms = U(y + 1, ...parts(b.ms).slice(1)) }
      const n = Math.abs(b.ms - a.ms) / DAY, [lo, hi] = [Math.min(a.ms, b.ms), Math.max(a.ms, b.ms)];
      const [y1, m1, d1] = parts(lo), [y2, m2, d2] = parts(hi); let months = (y2 - y1) * 12 + (m2 - m1); if (d2 < d1) months--;
      panelA(k, 'DAYS BETWEEN', k.ui.h(`${fmtShort(lo)} → ${fmtShort(hi)}`, m[5] ? 'Since then, to today' : 'Between the two dates') + bigCount(k, n, 'days') +
        k.ui.kv([['Weeks', k.num(n / 7, 1)], ['Months', String(months)], ['Years', k.num(n / 365.2425, 2)], ['Hours', (n * 24).toLocaleString('en-GB')]]));
      return k.say(m[5] ? `It has been ${plural(n, 'day')} since ${fmt(a.ms)}.` : `There are ${plural(n, 'day')} between those dates, about ${k.num(n / 7, 1)} weeks.`);
    },
  },
  {
    id: 'tm_date_offset', name: 'Date from now', desc: 'The date a number of days, weeks, months or years from now, or ago.',
    re: /^(?:what (?:date|day) (?:is it|will it be|was it) |(?:what(?:'s| is) )?(?:the )?date )?(?:in )?(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|twelve|a hundred) (days?|weeks?|fortnights?|months?|years?)(?: (from (?:now|today)|ago|time|from today|hence))?$/,
    examples: ['date in 90 days', '100 days from now', 'what date will it be in 3 weeks', 'what day was it 6 months ago'],
    async run(m, k) {
      if (!m[3] && !/\b(?:date|day)\b/.test(m[0])) throw new Error('say, for example, 100 days from now');
      const W = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, 'a hundred': 100 };
      const n = W[m[1]] ?? +m[1], u = m[2].replace(/s$/, ''), sign = m[3] === 'ago' ? -1 : 1, t = todayU(), [y, mo, d] = parts(t);
      let ms = u === 'day' ? t + sign * n * DAY : u === 'week' ? t + sign * n * 7 * DAY : u === 'fortnight' ? t + sign * n * 14 * DAY : u === 'month' ? U(y, mo + sign * n, Math.min(d, new Date(U(y, mo + sign * n + 1, 0)).getUTCDate())) : U(y + sign * n, mo, isLeap(y + sign * n) || mo !== 1 || d < 29 ? d : 28);
      const days = Math.abs(ms - t) / DAY;
      k.panel('DATE CALCULATOR', k.ui.h(`${n} ${u}${n === 1 ? '' : 's'} ${sign < 0 ? 'ago' : 'from today'}`, 'Counting from ' + fmt(t)) + k.ui.big(fmt(ms, { day: 'numeric', month: 'short', year: 'numeric' }), WDAYS[new Date(ms).getUTCDay()]) +
        k.ui.kv([['Days', String(days)], ['Week number', 'W' + isoWeek(ms)[0]], ['Day of year', String(dayOfYear(ms))]]));
      return k.say(`${up1(/^\d/.test(m[1]) ? n : m[1])} ${u}${n === 1 ? '' : 's'} ${sign < 0 ? 'ago it was' : 'from today will be'} ${fmt(ms)}.`);
    },
  },
  {
    id: 'tm_weekday', name: 'Day of the week for a date', desc: 'Which day of the week any date was or will be.',
    re: /^what day (?:of the week )?(?:was|is|will|did|does)(?! it\b| today\b) (?:the )?(.+?)(?: be| fall on| land on| fall| land| on)?$|^which day (?:of the week )?(?:was|is|will) (.+?)(?: be)?$/,
    examples: ['what day of the week was 4 july 1776', 'what day is christmas this year', 'what day will 1 january 2030 be'],
    async run(m, k) {
      const r = needDate(m[1] || m[2], { future: true }), wd = WDAYS[new Date(r.ms).getUTCDay()], past = r.ms < todayU();
      k.panel('DAY OF THE WEEK', k.ui.h(r.label || fmt(r.ms, { day: 'numeric', month: 'long', year: 'numeric' }), fmt(r.ms)) + k.ui.big(k.cap(wd)) +
        k.ui.kv([['Week number', 'W' + isoWeek(r.ms)[0]], ['Day of year', String(dayOfYear(r.ms))], [past ? 'Days ago' : 'Days away', String(Math.abs(r.ms - todayU()) / DAY)]]));
      return k.say(`${r.label ? r.label + ', ' + fmt(r.ms, { day: 'numeric', month: 'long', year: 'numeric' }) + ',' : fmt(r.ms, { day: 'numeric', month: 'long', year: 'numeric' })} ${past ? 'was' : r.ms === todayU() ? 'is' : 'falls on'} a ${k.cap(wd)}.`);
    },
  },
  {
    id: 'tm_week_number', name: 'Week number', desc: 'The ISO week number today or for any date.',
    re: /^(?:what(?:'s| is) (?:the )?)?(?:current )?week (?:number|of the year)(?: is it)?(?: (?:of|for|on) (.+))?$|^what week (?:number )?(?:of the year )?is (?:it|this)(?: today)?$|^which week (?:number )?is (.+)$/,
    examples: ['what week number is it', 'week number for 3 march 2027', 'what week is it'],
    async run(m, k) {
      const q = m[1] || m[2], r = q ? needDate(q, { future: true }) : { ms: todayU() }, [w, wy] = isoWeek(r.ms);
      const mon = r.ms - ((new Date(r.ms).getUTCDay() + 6) % 7) * DAY, weeks = isoWeek(U(wy, 11, 28))[0];
      panelA(k, 'WEEK NUMBER', k.ui.h(q ? fmt(r.ms) : 'This week', `ISO week · ${wy}`) + k.ui.big('W' + w, `of ${weeks}`) + k.ui.gauge(w, weeks, `week of ${weeks}`, 'var(--c)') + k.ui.kv([['Starts', fmtShort(mon)], ['Ends', fmtShort(mon + 6 * DAY)], ['Weeks left', String(weeks - w)]]));
      return k.say(q ? `${fmt(r.ms, { day: 'numeric', month: 'long', year: 'numeric' })} is in week ${w}.` : `We are in week ${w} of ${wy}, ${k.name()}.`);
    },
  },
  {
    id: 'tm_day_of_year', name: 'Day of the year', desc: 'Which day of the year it is and how much of the year is left.',
    re: /^(?:what(?:'s| is) (?:the )?)?day of the year(?: is it)?(?: today)?$|^what day of the year is (?:it|today)$|^how many days (?:are )?left (?:in|this|of) (?:the )?year$|^how much of the year is (?:left|gone)$/,
    examples: ['what day of the year is it', 'how many days are left in the year', 'day of the year'],
    async run(m, k) {
      const t = todayU(), [y] = parts(t), n = dayOfYear(t), total = isLeap(y) ? 366 : 365, left = total - n, pct = n / total * 100;
      panelA(k, 'DAY OF THE YEAR', k.ui.h(fmt(t), `${y} · ${total} days`) + k.ui.gauge(n, total, `day of ${total} · ${Math.round(pct)}%`, 'var(--c)') + k.ui.big('Day ' + n, `of ${total}`) + k.ui.bars([{ label: 'Gone', value: pct, show: k.num(pct, 1) + '%' }, { label: 'Left', value: 100 - pct, show: k.num(100 - pct, 1) + '%' }]) +
        k.ui.kv([['Days left', String(left)], ['Weeks left', k.num(left / 7, 1)], ['Week', 'W' + isoWeek(t)[0]]]));
      return k.say(`Today is day ${n} of ${y}, with ${plural(left, 'day')} remaining. The year is ${Math.round(pct)} percent done.`);
    },
  },
  {
    id: 'tm_month_days', name: 'Days in a month', desc: 'How many days a month or year has.',
    re: new RegExp(`^how many days (?:are )?(?:there )?in (?:the month of )?(${MON}|this month|next month|last month|a year|this year|next year|(?:the year )?\\d{4})(?: (\\d{4}))?$`),
    examples: ['how many days in february 2028', 'how many days are there in this month', 'how many days in 2027'],
    async run(m, k) {
      const t = todayU(), [ty, tm] = parts(t), g = m[1].replace('the year ', '');
      if (/year|^\d{4}$/.test(g)) { const y = /^\d{4}$/.test(g) ? +g : g === 'next year' ? ty + 1 : ty; const n = isLeap(y) ? 366 : 365; k.panel('DAYS IN ' + y, k.ui.h(String(y), isLeap(y) ? 'A leap year' : 'An ordinary year') + k.ui.big(String(n), 'days') + k.ui.kv([['Weeks', k.num(n / 7, 2)], ['Starts on', k.cap(WDAYS[new Date(U(y, 0, 1)).getUTCDay()])], ['Ends on', k.cap(WDAYS[new Date(U(y, 11, 31)).getUTCDay()])]])); return k.say(`${y} has ${n} days${isLeap(y) ? ', being a leap year' : ''}.`) }
      const mi = /this month/.test(g) ? tm : /next month/.test(g) ? tm + 1 : /last month/.test(g) ? tm - 1 : monthIdx(g), y = m[2] ? +m[2] : ty, first = U(y, mi, 1), [yy, mm] = parts(first), n = new Date(U(yy, mm + 1, 0)).getUTCDate();
      let wk = 0; for (let d = 1; d <= n; d++) { const w = new Date(U(yy, mm, d)).getUTCDay(); if (w && w < 6) wk++ }
      const title = fmt(first, { month: 'long', year: 'numeric' });
      k.panel('DAYS IN ' + title, k.ui.h(title, `Starts on a ${k.cap(WDAYS[new Date(first).getUTCDay()])}`) + k.ui.big(String(n), 'days') + k.ui.kv([['Weekdays', String(wk)], ['Weekend days', String(n - wk)]]) + calendarHtml(k, yy, mm));
      return k.say(`${title} has ${n} days, ${wk} of them weekdays.`);
    },
  },
  {
    id: 'tm_age', name: 'Age calculator', desc: 'Exact age from a date of birth, and the next birthday.',
    re: /^(?:how old (?:am i|is someone|is somebody|is a person|would i be|are you)(?: if (?:i was|i'm|you were|they were))?|calculate (?:my )?age|age calculator|my age)(?: (?:born|from|for))?(?: on| in)? (.+)$|^i was born (?:on |in )?(.+?) how old am i$/,
    examples: ['how old am i if i was born on 14 march 1990', 'age calculator 1985-06-05', 'how old is someone born on 29 february 2000'],
    async run(m, k) {
      const r = needDate(m[1] || m[2]); if (!r.hasYear) throw new Error('I need the year of birth as well');
      const t = todayU(), [by, bm, bd] = parts(r.ms), [ty, tm, td] = parts(t);
      if (r.ms > t) throw new Error("that date hasn't happened yet");
      let years = ty - by; if (tm < bm || (tm === bm && td < bd)) years--;
      const lastBd = U(by + years, bm, bd), mo = (() => { let n = 0; while (U(by + years, bm + n + 1, bd) <= t) n++; return n })();
      let nb = U(ty, bm, bd); if (nb < t) nb = U(ty + 1, bm, bd); const toNext = (nb - t) / DAY, days = (t - r.ms) / DAY;
      const sign = starSign(bm, bd), cz = chinese(by);
      panelA(k, 'AGE CALCULATOR', k.ui.h(`Born ${fmt(r.ms)}`, `Next birthday ${fmt(nb)}`) + bigCount(k, years, 'years old') + k.ui.gauge(365 - toNext, 365, `${toNext} days to birthday`, 'var(--warn)') +
        k.ui.kv([['Exactly', `${years}y ${mo}m ${(t - U(by + years, bm + mo, bd)) / DAY}d`], ['Days alive', days.toLocaleString('en-GB')], ['Weeks alive', Math.floor(days / 7).toLocaleString('en-GB')], ['Next birthday', toNext === 0 ? 'Today!' : `in ${plural(toNext, 'day')}`], ['Star sign', sign[1] + ' ' + sign[0]], ['Chinese zodiac', `${cz.element} ${cz.animal}`]]));
      void lastBd;
      return k.say(toNext === 0 ? `Happy birthday. That makes ${years} years exactly.` : `That makes ${years} years old, ${plural(days, 'day')} in all. The next birthday is in ${plural(toNext, 'day')}.`);
    },
  },
  {
    id: 'tm_leap_year', name: 'Leap year check', desc: 'Whether a year is a leap year, and the next ones.',
    re: /^is (\d{4}|this year|next year|last year) a leap year$|^(?:when is )?(?:the )?next leap (?:year|day)$|^leap year check (\d{4})$/,
    examples: ['is 2028 a leap year', 'is this year a leap year', 'when is the next leap year'],
    async run(m, k) {
      const ty = new Date().getFullYear(), g = m[1] || m[2], y = !g ? null : /^\d{4}$/.test(g) ? +g : g === 'next year' ? ty + 1 : g === 'last year' ? ty - 1 : ty;
      const nexts = []; for (let i = (y || ty) + (y ? 1 : 0); nexts.length < 5; i++) if (isLeap(i)) nexts.push(i);
      if (y == null) { const n = isLeap(ty) ? ty : nexts[0]; k.panel('LEAP YEARS', k.ui.h('The next leap year', 'Leap day is the 29th of February') + k.ui.big(String(n)) + k.ui.list(nexts.map(n2 => ({ title: String(n2), meta: `29 Feb is a ${fmt(U(n2, 1, 29), { weekday: 'long' })}` })))); return k.say(`The next leap year is ${n}, with leap day on a ${k.cap(WDAYS[new Date(U(n, 1, 29)).getUTCDay()])}.`) }
      const l = isLeap(y), why = y % 400 === 0 ? 'Divisible by 400' : y % 100 === 0 ? 'A century not divisible by 400' : y % 4 === 0 ? 'Divisible by 4' : 'Not divisible by 4';
      k.panel('LEAP YEAR · ' + y, k.ui.h(String(y), why) + k.ui.big(l ? 'YES' : 'NO', l ? '366 days' : '365 days', l ? 'up' : 'down') + k.ui.list(nexts.map(n2 => ({ title: String(n2), sub: 'Leap year after' }))));
      return k.say(l ? `Yes, ${y} is a leap year, with 366 days.` : `No, ${y} is not a leap year. The next one after it is ${nexts[0]}.`);
    },
  },

  // ---------------- calendar panels ----------------
  {
    id: 'tm_calendar', name: 'Month calendar', desc: 'A month calendar with today and public holidays marked.',
    re: new RegExp(`^(?:show |open |display |pull up |bring up )?(?:me )?(?:the |a )?(?:month(?:ly)? )?calendar(?: (?:for|of))?(?: (this month|next month|last month|(?:${MON})(?: \\d{4})?|\\d{4}))?$|^(this|next|last) month'?s calendar$`),
    examples: ['show me the calendar', 'calendar for march 2027', 'calendar for next month'],
    async run(m, k) {
      const t = todayU(), [ty, tm] = parts(t); let g = m[1] || (m[2] ? m[2] + ' month' : 'this month'), y = ty, mo = tm;
      if (/month/.test(g)) mo = tm + (/next/.test(g) ? 1 : /last/.test(g) ? -1 : 0); else if (/^\d{4}$/.test(g)) { y = +g; mo = 0 } else { const r = needDate(g, { month: true }); [y, mo] = parts(r.ms); if (!/\d{4}/.test(g)) { y = ty } }
      [y, mo] = parts(U(y, mo, 1));
      const marks = {}; let hol = [], c = null;
      try { c = await country(k, ''); const list = await k.get(`${NAGER}PublicHolidays/${y}/${c.cc}`, { ttl: 86400 }); hol = list.filter(h => parts(hdate(h.date))[1] === mo); for (const h of hol) marks[hdate(h.date)] = h.name } catch { /* calendar still works without holidays */ }
      const title = fmt(U(y, mo, 1), { month: 'long', year: 'numeric' });
      k.panel('CALENDAR · ' + title, k.ui.h(title, (y === ty && mo === tm ? 'Today is ' + fmt(t) : `Week ${isoWeek(U(y, mo, 1))[0]} onwards`)) + calendarHtml(k, y, mo, marks) +
        (hol.length ? k.ui.list(hol.map(h => ({ title: h.name, sub: c.name, meta: fmtShort(hdate(h.date)) }))) : '') +
        k.ui.chips([`calendar for ${fmt(U(y, mo - 1, 1), { month: 'long', year: 'numeric' }).toLowerCase()}`, `calendar for ${fmt(U(y, mo + 1, 1), { month: 'long', year: 'numeric' }).toLowerCase()}`]));
      return k.say(`Here is ${title}.` + (hol.length ? ` ${hol.length === 1 ? 'There is one public holiday' : `There are ${hol.length} public holidays`} in it.` : ''));
    },
  },
  {
    id: 'tm_countdown', name: 'Live countdown', desc: 'A live, ticking countdown to a date or event.',
    re: new RegExp(`^(?:start |show |make |begin )?(?:me )?(?:a |the )?(?:live )?count ?down (?:to|until|till|for) ${DATEISH}(.+)$`),
    examples: ['countdown to christmas', 'start a countdown to new year', 'count down to 1 june'],
    async run(m, k) {
      const r = needDate(m[1], { future: true }), [y, mo, d] = parts(r.ms), target = new Date(y, mo, d).getTime();
      const what = r.label || fmt(r.ms, { day: 'numeric', month: 'long', year: 'numeric' }), days = (r.ms - todayU()) / DAY;
      const wb = k.panel('COUNTDOWN · ' + what, k.ui.h(what, fmt(r.ms)) + `<div class="big tm-cd" style="font-variant-numeric:tabular-nums">${k.esc(countdownText(target))}</div>` +
        k.ui.kv([['Days', String(days)], ['Weeks', k.num(days / 7, 1)], ['Weekday', k.cap(WDAYS[new Date(r.ms).getUTCDay()])]]), 'countdown');
      tick(wb, '.tm-cd', target);
      return k.say(days <= 0 ? `That moment has arrived, ${k.name()}.` : `Counting down to ${what}. ${up1(plural(days, 'day'))} to go.`);
    },
  },

  // ---------------- the sun ----------------
  {
    id: 'tm_sun', name: 'Sunrise and sunset', desc: 'Sunrise, sunset, twilight and day length for any place.',
    re: /^(?:when(?:'s| is) |what time(?:'s| is) |what time does the sun (?:rise|set) )?(?:the )?(sunrise|sunset|sun ?rise and sun ?set|sunrise and sunset|sunset and sunrise)(?: times?)?(?: (?:in|at|for) (?!today|tomorrow)(.+?))?(?: (today|tomorrow))?$|^what time does the sun (rise|set)(?: (?:in|at) (?!today|tomorrow)(.+?))?(?: (today|tomorrow))?$/,
    examples: ['sunrise in tokyo', 'when is sunset in paris tomorrow', 'sunrise and sunset times in reykjavik', 'what time does the sun set'],
    async run(m, k) {
      const which = m[1] || (m[4] && 'sun' + m[4]), s = await sun(k, m[2] || m[5], m[3] || m[6]);
      k.status('TRACKING THE SUN');
      const len = s.r.day_length, lh = Math.floor(len / 3600), lm = Math.round(len % 3600 / 60);
      await mapA(k, 'SUN · ' + s.p.name, sunPin(s), { height: '30vh', zoom: 8, html: k.ui.h(s.label, `${k.cap(s.when)} · ${s.date} · local time`) + sunArc(k, s) +
        k.ui.kv([['Sunrise', s.c(s.r.sunrise)], ['Sunset', s.c(s.r.sunset)], ['Solar noon', s.c(s.r.solar_noon)], ['Day length', `${lh}h ${lm}m`], ['First light', s.c(s.r.civil_twilight_begin)], ['Last light', s.c(s.r.civil_twilight_end)]]),
        after: k.ui.chips([`golden hour in ${s.p.name.toLowerCase()}`, `time in ${s.p.name.toLowerCase()}`]) });
      const where = m[2] || m[5] ? ` in ${s.p.name}` : '';
      if (/rise.*set|set.*rise/.test(which)) return k.say(`${k.cap(s.when)}${where}, the sun rises at ${s.c(s.r.sunrise)} and sets at ${s.c(s.r.sunset)}.`);
      return /rise/.test(which) ? k.say(`Sunrise${where} ${s.when} is at ${s.c(s.r.sunrise)}.`) : k.say(`Sunset${where} ${s.when} is at ${s.c(s.r.sunset)}.`);
    },
  },
  {
    id: 'tm_golden_hour', name: 'Golden and blue hour', desc: 'Golden hour and blue hour times for photographers.',
    re: /^(?:when(?:'s| is) |what time(?:'s| is) )?(?:the )?(golden|blue|magic) hours?(?: (?:in|at|for) (?!today|tomorrow)(.+?))?(?: (today|tomorrow))?$/,
    examples: ['golden hour in london', 'when is golden hour tomorrow', 'blue hour in paris'],
    async run(m, k) {
      const s = await sun(k, m[2], m[3]), H = 3600e3, rise = s.T(s.r.sunrise), set = s.T(s.r.sunset), c = d => clock(d, s.tz);
      const gm = [rise, new Date(+rise + H)], ge = [new Date(+set - H), set], bm = [s.T(s.r.civil_twilight_begin), rise], be = [set, s.T(s.r.civil_twilight_end)];
      await mapA(k, 'GOLDEN HOUR · ' + s.p.name, sunPin(s), { height: '26vh', zoom: 8, html: k.ui.h(s.label, `${k.cap(s.when)} · local time · approximate`) + sunArc(k, s) +
        k.ui.list([{ title: 'Morning blue hour', sub: 'Soft, cool light before sunrise', meta: `${c(bm[0])}–${c(bm[1])}` }, { title: 'Morning golden hour', sub: 'Warm low sun after sunrise', meta: `${c(gm[0])}–${c(gm[1])}` }, { title: 'Evening golden hour', sub: 'Warm, long shadows before sunset', meta: `${c(ge[0])}–${c(ge[1])}` }, { title: 'Evening blue hour', sub: 'Deep blue twilight after sunset', meta: `${c(be[0])}–${c(be[1])}` }]),
        after: k.ui.chips([`sunrise and sunset in ${s.p.name.toLowerCase()}`]) });
      const where = m[2] ? ` in ${s.p.name}` : '';
      return m[1] === 'blue' ? k.say(`Evening blue hour${where} ${s.when} runs from ${c(be[0])} to ${c(be[1])}.`) : k.say(`Evening golden hour${where} ${s.when} starts around ${c(ge[0])}, with the morning one from ${c(gm[0])}.`);
    },
  },
  {
    id: 'tm_day_length', name: 'Day length', desc: 'Hours of daylight in a place today versus the longest and shortest days.',
    re: /^(?:how long is (?:the )?day ?light|how long is the day|day ?length|(?:how many )?hours of (?:day ?light|sun ?light)|how much day ?light(?: is there)?)(?: (?:in|at|for) (?!today|tomorrow)(.+?))?(?: (today|tomorrow))?$/,
    examples: ['how long is the day in oslo', 'hours of daylight in london', 'how much daylight is there today'],
    async run(m, k) {
      const s = await sun(k, m[1], m[2]), len = s.r.day_length, h = Math.floor(len / 3600), mm = Math.round(len % 3600 / 60);
      await mapA(k, 'DAYLIGHT · ' + s.p.name, sunPin(s), { height: '26vh', zoom: 7, html: k.ui.h(s.label, `${k.cap(s.when)} · ${s.date}`) + k.ui.gauge(len / 3600, 24, `${h}h ${mm}m daylight`, '#ffd166') + sunArc(k, s) +
        k.ui.bars([{ label: 'Daylight', value: len, show: `${h}h ${mm}m` }, { label: 'Darkness', value: 86400 - len, show: `${Math.floor((86400 - len) / 3600)}h ${Math.round((86400 - len) % 3600 / 60)}m` }]) +
        k.ui.kv([['Sunrise', s.c(s.r.sunrise)], ['Sunset', s.c(s.r.sunset)]]) });
      return k.say(`${s.p.name} has ${h} hours and ${mm} minutes of daylight ${s.when}, from ${s.c(s.r.sunrise)} to ${s.c(s.r.sunset)}.`);
    },
  },

  // ---------------- date lore ----------------
  {
    id: 'tm_star_sign', name: 'Star sign', desc: 'Western star sign for a birthday, plus the Chinese zodiac when the year is given.',
    re: /^(?:what(?:'s| is) (?:my |the |their |his |her )?)?(?:star|zodiac|astrological|astrology|sun) sign(?: (?:for|of|is|if i was born on|if i was born|for someone born on|born on|on))? (.+)$/,
    examples: ['star sign for 14 march', "what's my star sign if i was born on 3 may 1992", 'zodiac sign for july 4'],
    async run(m, k) {
      const r = needDate(m[1]), [y, mo, d] = parts(r.ms), s = starSign(mo, d), cz = r.hasYear ? chinese(y) : null;
      const range = (() => { const i = SIGNS.indexOf(s), prev = SIGNS[(i + 11) % 13 === 12 ? 11 : (i + 12) % 13]; return `${(prev[3] % 31) + 1} ${MONTHS[(prev[2] + 1) % 12].slice(0, 3)} – ${s[3]} ${MONTHS[s[2] % 12].slice(0, 3)}` })();
      k.panel('STAR SIGN · ' + s[0], k.ui.h(`${s[1]} ${s[0]}`, fmt(r.ms, { day: 'numeric', month: 'long', ...(r.hasYear ? { year: 'numeric' } : {}) })) + k.ui.big(s[1], s[0]) +
        k.ui.kv([['Dates', s[0] === 'Capricorn' ? '22 Dec – 19 Jan' : range], ['Element', s[4]], ['Ruled by', s[5]], ...(cz ? [['Chinese zodiac', `${cz.element} ${cz.animal}`]] : [])]) + k.ui.chips([`birthstone for ${MONTHS[mo]}`]));
      return k.say(`Someone born on ${fmt(r.ms, { day: 'numeric', month: 'long' })} is a ${s[0]}, ${an(s[4].toLowerCase())} sign.` + (cz ? ` In the Chinese zodiac, ${an(cz.element)} ${cz.animal}.` : ''));
    },
  },
  {
    id: 'tm_chinese_zodiac', name: 'Chinese zodiac', desc: 'The Chinese zodiac animal and element for a year.',
    re: /^(?:what(?:'s| is) (?:my |the )?)?chinese (?:zodiac|horoscope|year|animal|star sign)(?: (?:sign|animal))?(?: (?:for|of|in|is))? ?(\d{4}|this year|next year|.*\d{4})?$|^what chinese (?:zodiac )?year is (?:it|this)$|^year of the (rat|ox|tiger|rabbit|dragon|snake|horse|goat|sheep|monkey|rooster|dog|pig)$/,
    examples: ['chinese zodiac for 1988', 'what chinese year is it', 'chinese zodiac 2027', 'year of the dragon'],
    async run(m, k) {
      const ty = new Date().getFullYear(); let y = ty, note = '';
      if (m[2]) { const a = ANIMALS.indexOf(k.cap(m[2] === 'sheep' ? 'goat' : m[2])); y = ty; while (chinese(y).animal !== ANIMALS[a]) y++ }
      else if (m[1]) { if (/^\d{4}$/.test(m[1])) y = +m[1]; else if (m[1] === 'next year') y = ty + 1; else if (m[1] !== 'this year') { const r = needDate(m[1]); y = parts(r.ms)[0]; const cn = CNY[y]; if (cn ? r.ms < U(y, ...cn) : parts(r.ms)[1] === 0 || (parts(r.ms)[1] === 1 && parts(r.ms)[2] < 20)) { if (cn) y--; else note = 'Births before Chinese New Year belong to the previous sign.' } } }
      else { const cn = CNY[ty]; if (cn && todayU() < U(ty, ...cn)) y = ty - 1 }
      const z = chinese(y), others = []; for (let i = 1; i <= 4; i++) { const yy = y - 12 * i; others.push(yy) }
      k.panel('CHINESE ZODIAC · ' + y, k.ui.h(`Year of the ${z.element} ${z.animal}`, CNY[y] ? `Begins ${fmt(U(y, ...CNY[y]))}` : String(y)) + k.ui.big(z.animal, z.element) +
        k.ui.kv([['Other ' + z.animal + ' years', [...others.reverse(), y + 12].join(', ')], ['Next year', `${chinese(y + 1).element} ${chinese(y + 1).animal}`]]) + (note ? k.ui.note(note) : '') +
        k.ui.table(['Year', 'Animal'], Array.from({ length: 12 }, (_, i) => [String(y + i), `${chinese(y + i).element} ${chinese(y + i).animal}`])));
      return k.say(m[2] ? `The next year of the ${z.animal} is ${y}, a ${z.element} ${z.animal}.` : m[1] ? `${y} is the year of the ${z.element} ${z.animal}.` : `This is the year of the ${z.element} ${z.animal}.`);
    },
  },
  {
    id: 'tm_birthstone', name: 'Birthstone and birth flower', desc: 'The birthstone and birth flower for each month.',
    re: new RegExp(`^(?:what(?:'s| is| are) (?:the |my )?)?birth ?(?:stones?|flowers?)(?: (?:for|of|in) (${MON}|this month|next month))?$|^(${MON}|this month'?s?) birth ?(?:stones?|flowers?)$`),
    examples: ['birthstone for july', 'what is the birth flower for may', 'april birthstone', 'birthstones'],
    async run(m, k) {
      const tm = new Date().getMonth(), g = m[1] || m[2] || '', mo = !g || /this/.test(g) ? tm : /next/.test(g) ? (tm + 1) % 12 : monthIdx(g), flower = /flower/.test(m[0]);
      k.panel('BIRTHSTONES · ' + k.cap(MONTHS[mo]), k.ui.h(k.cap(MONTHS[mo]), `${STONES[mo]} · ${FLOWERS[mo]}`) + k.ui.kv([['Birthstone', STONES[mo]], ['Birth flower', FLOWERS[mo]]]) +
        k.ui.table(['Month', 'Stone', 'Flower'], MONTHS.map((n, i) => [(i === mo ? '▸ ' : '') + k.cap(n), STONES[i], FLOWERS[i]])));
      return k.say(flower ? `The birth flower for ${k.cap(MONTHS[mo])} is ${FLOWERS[mo].toLowerCase()}.` : `The birthstone for ${k.cap(MONTHS[mo])} is ${STONES[mo].toLowerCase()}.`);
    },
  },
  {
    id: 'tm_season', name: 'Season now', desc: 'The current season for your hemisphere, and when the next begins.',
    re: /^what season is it(?: now)?(?: (?:in|now in) (?:the )?(.+?))?(?: now)?$|^when (?:does|is) (?:the )?(?:first day of )?(spring|summer|autumn|fall|winter)(?: start| begin)?$|^(?:what(?:'s| is) the )?current season$/,
    examples: ['what season is it', 'what season is it in australia', 'when does spring start'],
    async run(m, k) {
      const p = m[1] ? await place(k, m[1]) : await k.here().catch(() => ({ lat: 51.5, name: 'London' })), south = (p.lat ?? 51) < 0;
      const t = todayU(), [y, mo] = parts(t), N = ['Winter', 'Spring', 'Summer', 'Autumn'], flip = i => south ? (i + 2) % 4 : i;
      const astro = yy => [[U(yy, 2, 20), 1], [U(yy, 5, 21), 2], [U(yy, 8, 22), 3], [U(yy, 11, 21), 0]];
      const marks = [...astro(y - 1), ...astro(y), ...astro(y + 1)];
      const cur = [...marks].reverse().find(x => x[0] <= t), nxt = marks.find(x => x[0] > t), metIdx = flip([0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 0][mo]);
      const where = p.name && p.name !== 'your location' ? p.name : 'here';
      if (m[2]) {
        const want = N.indexOf(k.cap(m[2] === 'fall' ? 'autumn' : m[2])), a = marks.find(x => x[0] >= t && flip(x[1]) === want), metM = [11, 2, 5, 8][(want + (south ? 2 : 0)) % 4];
        const metD = U(metM < mo || (metM === mo && t > U(y, metM, 1)) ? y + 1 : y, metM, 1);
        k.panel('SEASONS · ' + N[want], k.ui.h(N[want], south ? 'Southern hemisphere' : 'Northern hemisphere') + k.ui.kv([['Astronomical start', fmt(a[0])], ['Meteorological start', fmt(metD)], ['Days away', String((a[0] - t) / DAY)]]));
        return k.say(`${N[want]} begins astronomically on ${fmt(a[0], { weekday: 'long', day: 'numeric', month: 'long' })}, though meteorologists count from ${fmt(metD, { day: 'numeric', month: 'long' })}.`);
      }
      k.panel('SEASON · ' + N[metIdx], k.ui.h(N[metIdx], `${where} · ${south ? 'Southern' : 'Northern'} hemisphere`) + k.ui.big(N[metIdx]) +
        k.ui.kv([['Astronomical', N[flip(cur[1])]], ['Meteorological', N[metIdx]], ['Next season', N[flip(nxt[1])]], ['Begins', fmtShort(nxt[0])], ['Days away', String((nxt[0] - t) / DAY)]]));
      const nm = N[flip(nxt[1])], dn = plural((nxt[0] - t) / DAY, 'day');
      return k.say(`It's ${N[metIdx].toLowerCase()} in ${where === 'here' ? 'your hemisphere' : where}. ${nm} begins astronomically in ${dn}.`);
    },
  },
  {
    id: 'tm_unix', name: 'Unix timestamp', desc: 'The current Unix time, or a timestamp converted to a date.',
    re: /^(?:what(?:'s| is) the )?(?:current )?(?:unix|epoch|posix) (?:time(?:stamp)?|seconds)(?: now| right now)?$|^(?:convert )?(?:the )?(?:unix |epoch )?(?:time ?stamp|time|epoch) (\d{9,13})(?: to (?:a )?date)?$|^(?:unix|epoch) (?:time(?:stamp)? )?(?:for|of) (.+)$/,
    examples: ['unix timestamp', 'convert unix time 1700000000', 'epoch 1893456000000', 'unix time for 1 january 2030'],
    async run(m, k) {
      let ms, label;
      if (m[1]) { ms = m[1].length > 11 ? +m[1] : +m[1] * 1000; label = m[1] }
      else if (m[2]) { const r = needDate(m[2], { future: true }); const [y, mo, d] = parts(r.ms); ms = r.ms; label = 'Midnight UTC, ' + fmt(U(y, mo, d)) }
      else { ms = Date.now(); label = 'Now' }
      const d = new Date(ms), secs = Math.floor(ms / 1000), tz = localTz();
      k.panel('UNIX TIME', k.ui.h(label, 'Seconds since 1 January 1970 UTC') + k.ui.big(String(secs), 'seconds') +
        k.ui.kv([['UTC', d.toISOString().replace('T', ' ').replace(/\.\d+Z/, ' Z')], ['Your time', d.toLocaleString('en-GB', { timeZone: tz, dateStyle: 'medium', timeStyle: 'short' })], ['Milliseconds', String(ms)], ['Day', fmt(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))]]));
      if (m[1]) return k.say(`That timestamp is ${d.toLocaleString('en-GB', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true })}, your time.`);
      if (m[2]) return k.say(`At midnight UTC on that day, the Unix time will be ${secs}.`);
      return k.say(`The Unix time is ${secs}, give or take a heartbeat.`);
    },
  },
  {
    id: 'tm_when_is', name: 'When is a holiday', desc: 'The date of Easter, Thanksgiving, Chinese New Year and other moveable days.',
    re: new RegExp(`^when(?:'s| is| was| will be| does) (?:the )?(${NAMED_RE})(?: (?:in |for )?(\\d{4}|this year|next year|last year))?(?: fall)?$`),
    examples: ['when is easter', 'when is thanksgiving 2027', 'when is chinese new year', "when's mother's day"],
    async run(m, k) {
      const n = namedFind(m[1]); if (!n) throw new Error("I don't know that day");
      const ty = new Date().getFullYear(), t = todayU(), y0 = m[2] ? yearArg(m[2], ty) : null;
      let ms = null, y = y0 ?? ty; if (y0 == null) { for (let yy = ty; yy < ty + 9; yy++) { const v = n[2](yy); if (v != null && v >= t) { ms = v; y = yy; break } } } else ms = n[2](y);
      if (ms == null) throw new Error(`I don't have the date of ${n[0]} for ${y}`);
      const rows = []; for (let yy = y; yy < y + 6; yy++) { const v = n[2](yy); if (v != null) rows.push([String(yy), fmt(v, { weekday: 'long', day: 'numeric', month: 'long' })]) }
      const days = (ms - t) / DAY;
      panelA(k, n[0].toUpperCase(), k.ui.h(n[0], fmt(ms)) + (days === 0 ? k.ui.big('TODAY') : bigCount(k, Math.abs(days), days > 0 ? 'days away' : 'days ago')) + timeline(k, rows.map((r2, i) => ({ title: `${n[0]} ${r2[0]}`, sub: r2[1], date: n[2](+r2[0]), when: r2[0] }))) + k.ui.chips([`countdown to ${m[1]}`]));
      return k.say(`${k.cap(n[0])} ${ms < t ? 'was' : 'is'} on ${fmt(ms)}${days > 0 ? `, ${plural(days, 'day')} from now` : days === 0 ? ', which is today' : ''}.`);
    },
  },
];
export default skills;
