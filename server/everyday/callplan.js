// Call planner: "best time to call my accountant in the UK", "what time is it for Dave in London", "when can I
// call the supplier in Poland", "is it too late to ring mum". His live zone (the device's, else the last reported)
// against theirs (a built-in table of common places, else Open-Meteo geocoding, which returns the zone; cached).
// Their hours: 9-17:30 weekdays for business, 9-21 every day for personal; his own: 8-22. Overlap windows for
// today and the next day that has one, plus what they are doing right now. Pure computation: instant.
import { registerTools } from '../tools.js';
import { kv } from '../memory.js';
import { tzFor, validTz, localCity } from '../here.js';

/* ---------------- place -> IANA zone ---------------- */
const Z = {
  'Europe/London': 'uk|united kingdom|britain|great britain|england|scotland|wales|northern ireland|london|manchester|birmingham|leeds|liverpool|glasgow|edinburgh|bristol|cardiff|belfast|newcastle|sheffield|nottingham|leicester|brighton|southampton|oxford|cambridge|york|reading|norwich|aberdeen|bath|coventry|hull|plymouth|exeter|milton keynes|gb',
  'Europe/Dublin': 'ireland|dublin|cork|galway',
  'Europe/Warsaw': 'poland|warsaw|krakow|kraków|cracow|gdansk|gdańsk|wroclaw|wrocław|poznan|poznań|lodz|łódź|katowice|szczecin|lublin|bydgoszcz|gdynia|rzeszow|rzeszów|torun|toruń|bialystok|białystok|polish',
  'Europe/Paris': 'france|paris|lyon|marseille|nice|toulouse|bordeaux',
  'Europe/Berlin': 'germany|berlin|munich|hamburg|frankfurt|cologne|stuttgart|dusseldorf|düsseldorf',
  'Europe/Amsterdam': 'netherlands|holland|amsterdam|rotterdam|the hague',
  'Europe/Brussels': 'belgium|brussels|antwerp',
  'Europe/Madrid': 'spain|madrid|barcelona|valencia|seville|malaga|málaga|marbella|ibiza|mallorca',
  'Europe/Lisbon': 'portugal|lisbon|porto|algarve|faro',
  'Europe/Rome': 'italy|rome|milan|naples|florence|venice|turin',
  'Europe/Zurich': 'switzerland|zurich|zürich|geneva|basel',
  'Europe/Vienna': 'austria|vienna',
  'Europe/Prague': 'czech|czechia|prague|brno',
  'Europe/Budapest': 'hungary|budapest',
  'Europe/Stockholm': 'sweden|stockholm',
  'Europe/Copenhagen': 'denmark|copenhagen',
  'Europe/Oslo': 'norway|oslo',
  'Europe/Helsinki': 'finland|helsinki',
  'Europe/Athens': 'greece|athens',
  'Europe/Kyiv': 'ukraine|kyiv|kiev|lviv',
  'Europe/Istanbul': 'turkey|türkiye|istanbul|ankara',
  'Europe/Moscow': 'russia|moscow',
  'Asia/Dubai': 'uae|dubai|abu dhabi|emirates',
  'Asia/Kolkata': 'india|delhi|new delhi|mumbai|bangalore|bengaluru|chennai|kolkata|hyderabad|pune',
  'Asia/Bangkok': 'thailand|bangkok|chiang mai|phuket|pattaya|koh samui|krabi|pai|chiang rai|hua hin',
  'Asia/Ho_Chi_Minh': 'vietnam|ho chi minh|saigon|hanoi|da nang',
  'Asia/Jakarta': 'jakarta',
  'Asia/Makassar': 'bali|denpasar',
  'Asia/Singapore': 'singapore',
  'Asia/Kuala_Lumpur': 'malaysia|kuala lumpur|penang',
  'Asia/Manila': 'philippines|manila|cebu',
  'Asia/Hong_Kong': 'hong kong',
  'Asia/Shanghai': 'china|shanghai|beijing|shenzhen|guangzhou|yiwu|ningbo',
  'Asia/Taipei': 'taiwan|taipei',
  'Asia/Tokyo': 'japan|tokyo|osaka|kyoto',
  'Asia/Seoul': 'korea|south korea|seoul|busan',
  'Australia/Sydney': 'australia|sydney|canberra',
  'Australia/Melbourne': 'melbourne',
  'Australia/Brisbane': 'brisbane|gold coast',
  'Australia/Perth': 'perth',
  'Pacific/Auckland': 'new zealand|auckland|wellington',
  'America/New_York': 'new york|nyc|boston|miami|washington|dc|philadelphia|atlanta|toronto|montreal|east coast|eastern time|est',
  'America/Chicago': 'chicago|texas|dallas|houston|austin|central time|cst',
  'America/Denver': 'denver|mountain time|mst',
  'America/Phoenix': 'phoenix|arizona',
  'America/Los_Angeles': 'los angeles|la|san francisco|sf|seattle|vancouver|california|silicon valley|las vegas|pacific time|pst|west coast',
  'America/Sao_Paulo': 'brazil|sao paulo|são paulo|rio',
  'America/Mexico_City': 'mexico|mexico city',
  'America/Argentina/Buenos_Aires': 'argentina|buenos aires',
  'Africa/Johannesburg': 'south africa|johannesburg|cape town',
  'Africa/Cairo': 'egypt|cairo',
  'Africa/Lagos': 'nigeria|lagos',
  'Africa/Nairobi': 'kenya|nairobi',
  'Asia/Jerusalem': 'israel|tel aviv|jerusalem',
  'America/Toronto': 'canada',
  'America/New_York ': 'usa|united states|america|us',
};
const TABLE = new Map(); for (const [tz, names] of Object.entries(Z)) for (const n of names.split('|')) if (!TABLE.has(n)) TABLE.set(n, tz.trim());
const ABBR = { utc: 'UTC', gmt: 'Europe/London', bst: 'Europe/London', cet: 'Europe/Berlin', cest: 'Europe/Berlin', ict: 'Asia/Bangkok', ist: 'Asia/Kolkata', jst: 'Asia/Tokyo', aest: 'Australia/Sydney' };
const nameOf = tz => tz.split('/').pop().replace(/_/g, ' ');

export async function zoneOf(place) {
  const p = String(place || '').trim(); if (!p) return null;
  if (validTz(p) && p.includes('/')) return { tz: p, name: nameOf(p) };
  const k = p.toLowerCase().replace(/^the\s+/, '').replace(/[.?!]+$/, '');
  if (ABBR[k]) return { tz: ABBR[k], name: p.toUpperCase() };
  if (TABLE.has(k)) return { tz: TABLE.get(k), name: titled(p) };
  // "Dave in London, UK" / "Gdańsk, Poland": try each part against the table before the network.
  for (const part of k.split(/[,/]| in /).map(x => x.trim()).filter(Boolean)) if (TABLE.has(part)) return { tz: TABLE.get(part), name: titled(p.split(',')[0]) };
  const hit = kv.get('cp:geo:' + k); if (hit) return hit;
  try {
    const r = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name=' + encodeURIComponent(p.split(',')[0]), { signal: AbortSignal.timeout(4000) });
    const g = (await r.json())?.results?.[0];
    if (g?.timezone && validTz(g.timezone)) { const out = { tz: g.timezone, name: g.name + (g.country && g.country !== g.name ? ', ' + g.country : '') }; kv.set('cp:geo:' + k, out); return out }
  } catch { }
  return null;
}
const titled = s => String(s).trim().split(/\s+/).map(w => /^(uk|usa|us|uae|nyc|la|sf|dc)$/i.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)).join(' ');
const THE = /^(UK|USA|US|UAE|Netherlands|Philippines|Czech Republic|United Kingdom|United States)$/;
const placeSay = n => THE.test(n) ? 'the ' + n : n;

/* ---------------- time maths ---------------- */
// Local wall-clock parts of an instant in a zone.
const FMT = new Map();
const fmtFor = tz => FMT.get(tz) || (FMT.set(tz, new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short' })), FMT.get(tz));
export function wall(tz, ms) {
  const p = {}; for (const x of fmtFor(tz).formatToParts(ms)) p[x.type] = x.value;
  const date = `${p.year}-${p.month}-${p.day}`, mins = (+p.hour % 24) * 60 + +p.minute;
  return { date, mins, hour: +p.hour % 24, minute: +p.minute, wd: p.weekday, weekend: p.weekday === 'Sat' || p.weekday === 'Sun' };
}
export const offsetMin = (tz, ms) => { const w = wall(tz, ms); return Math.round((Date.UTC(+w.date.slice(0, 4), +w.date.slice(5, 7) - 1, +w.date.slice(8, 10), w.hour, w.minute) - Math.floor(ms / 60e3) * 60e3) / 60e3) };
// The instant of local midnight on a date in a zone (DST-safe enough: two passes).
export function midnight(tz, date) { let g = Date.parse(date + 'T00:00:00Z'); for (let i = 0; i < 2; i++) g = Date.parse(date + 'T00:00:00Z') - offsetMin(tz, g) * 60e3; return g }

const BUSINESS = /accountant|account|supplier|client|customer|office|lawyer|solicitor|bank|company|business|manufacturer|factory|warehouse|agent|team|support|hmrc|developer|dev\b|freelancer|contractor|vendor|partner|investor|broker|insurer|insurance|landlord|letting|estate agent|courier|shop|store|council|embassy|doctor|gp\b|dentist|clinic|hospital|vet\b|garage|mechanic|printer|designer|manager|boss|colleague|staff|employee|recruiter|ceo|director|logistics|fulfil|amazon|shopify|xero|stripe|paypal/i;
const PERSONAL = /\bmum\b|\bmom\b|mother|\bdad\b|father|parents|sister|brother|\bsis\b|\bbro\b|nan\b|nana|gran|grandma|grandad|grandpa|auntie|aunt|uncle|cousin|wife|husband|girlfriend|boyfriend|partner at home|fianc|son\b|daughter|kids|family|friend|mate|buddy|pal\b/i;
export const kindOf = (who, kind) => kind === 'business' || kind === 'personal' ? kind : BUSINESS.test(who || '') ? 'business' : 'personal';
const HOURS = { business: [9 * 60, 17 * 60 + 30], personal: [9 * 60, 21 * 60] };
const MINE = [8 * 60, 22 * 60];

const fmtT = (tz, ms) => { const w = wall(tz, ms); const h = w.hour % 12 || 12; return `${h}${w.minute ? ':' + String(w.minute).padStart(2, '0') : ''}${w.hour < 12 ? 'am' : 'pm'}` };
const rangeT = (tz, a, b) => { const x = fmtT(tz, a), y = fmtT(tz, b); const ma = x.slice(-2), mb = y.slice(-2); return ma === mb && !/^12/.test(x) ? `${x.slice(0, -2)} to ${y}` : `${x} to ${y}` };
const WD = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' };

/** What they are up to at an instant. */
export function statusAt(tz, kind, ms) {
  const w = wall(tz, ms), m = w.mins, [s, e] = HOURS[kind];
  if (m < 6 * 60 || m >= 23 * 60) return { key: 'asleep', text: 'asleep' };
  if (m < 8 * 60) return { key: 'early', text: 'early morning, probably not up for calls' };
  if (kind === 'business' && w.weekend) return { key: 'weekend', text: `the weekend there, the office is shut` };
  if (m >= s && m < e) return kind === 'business' ? (m >= 12 * 60 + 30 && m < 13 * 60 + 30 ? { key: 'lunch', text: 'lunchtime, but in work hours' } : { key: 'work', text: 'in working hours' }) : { key: 'free', text: 'a fine time to ring' };
  if (m < s) return { key: 'early', text: kind === 'business' ? 'before the working day' : 'still early there' };
  if (m < 21 * 60) return { key: 'evening', text: kind === 'business' ? 'after hours' : 'the evening' };
  return { key: 'late', text: 'late evening, a bit late to ring' };
}

/** Overlap windows (15-minute steps) from a start instant over the next `hours`. */
export function windows(myTz, theirTz, kind, from, hours = 24 * 8, minLen = 15) {
  const out = []; let cur = null; const step = 15 * 60e3, start = Math.ceil(from / step) * step;
  for (let t = start; t < start + hours * 3600e3; t += step) {
    const me = wall(myTz, t), th = wall(theirTz, t), [s, e] = HOURS[kind];
    const ok = me.mins >= MINE[0] && me.mins < MINE[1] && th.mins >= s && th.mins < e && !(kind === 'business' && th.weekend);
    if (ok) { if (cur && cur.end === t) cur.end = t + step; else { cur = { start: t, end: t + step }; out.push(cur) } }
  }
  return out.filter(w => w.end - w.start >= minLen * 60e3);
}

export function plan({ who = '', place = '', theirTz, theirName = '', myTz, myCity = '', kind, duration = 30, day = '' } = {}, now = Date.now()) {
  kind = kindOf(who, kind);
  const dur = Math.max(5, Math.min(240, +duration || 30));
  const wins = windows(myTz, theirTz, kind, now, 24 * 8, dur);
  const myToday = wall(myTz, now).date;
  const label = w => { const d = wall(myTz, w.start).date, diff = Math.round((Date.parse(d) - Date.parse(myToday)) / 864e5); return diff === 0 ? 'today' : diff === 1 ? 'tomorrow' : WD[wall(myTz, w.start).wd] };
  // If we're in a window now, the window starts now.
  const list = wins.map(w => ({ start: Math.max(w.start, now), end: w.end, day: label(w), mine: rangeT(myTz, Math.max(w.start, now), w.end), theirs: rangeT(theirTz, Math.max(w.start, now), w.end), now: w.start <= now + 15 * 60e3 && now < w.end }));
  const today = list.filter(w => w.day === 'today'), next = list.find(w => w.day !== 'today');
  const nextDay = next ? list.filter(w => w.day === next.day) : [];
  const st = statusAt(theirTz, kind, now), tw = wall(theirTz, now), mw = wall(myTz, now);
  const diffH = (offsetMin(theirTz, now) - offsetMin(myTz, now)) / 60;
  const them = who ? (/^(my|the|our|a|an) /i.test(who) || !BUSINESS.test(who) ? who.replace(/^(my|our) /i, 'your ') : 'your ' + who) : '';
  const there = theirName || nameOf(theirTz);
  const timeThere = `${fmtT(theirTz, now)}${tw.date !== mw.date ? (tw.date > mw.date ? ' tomorrow' : ' yesterday') : ''}`;
  const focus = /tomorrow|next/i.test(day) ? 'next' : 'today';
  const sameZone = diffH === 0 && theirTz === myTz;
  let say;
  if (sameZone) say = `${them ? titled(them) + "'s" : placeSay(there) + ' is'} on your time, it's ${fmtT(theirTz, now)} there too. ${list[0]?.now ? "Now's fine." : list[0] ? `Best from ${list[0].mine}${list[0].day === 'today' ? '' : ' ' + list[0].day}.` : ''}`.trim();
  else {
    say = `It's ${timeThere} ${them ? `for ${them} in ${placeSay(there)}` : `in ${placeSay(there)}`}, ${st.text}.`;
    const nowWin = list.find(w => w.now);
    if (nowWin && focus === 'today') say += ` Now's good, you've got until ${fmtT(myTz, nowWin.end)} your time.`;
    else {
      const pick = focus === 'next' ? (list.find(w => w.day === 'tomorrow') || next) : today[0] || next;
      if (pick) say += ` ${focus === 'today' && pick.day === 'today' ? 'Best window today is' : `Best is ${pick.day},`} ${pick.mine} your time, that's ${pick.theirs} ${them ? 'for them' : 'there'}.`;
      else say += ' Your waking hours don\'t overlap with theirs this week.';
    }
  }
  return {
    say, kind, duration: dur, now, diff_hours: diffH,
    me: { label: myCity || nameOf(myTz), tz: myTz, hours: MINE },
    them: { label: there, who: who || '', tz: theirTz, hours: HOURS[kind], weekdays_only: kind === 'business' },
    status: st, focus,
    windows: list.slice(0, 12).map(w => ({ start: w.start, end: w.end, day: w.day, mine: w.mine, theirs: w.theirs, now: w.now })),
    today: today.map(w => `${w.mine} (${w.theirs} theirs)`), next_day: nextDay.length ? { day: nextDay[0].day, windows: nextDay.map(w => `${w.mine} (${w.theirs} theirs)`) } : null,
  };
}

export async function callPlanner(input = {}, ctx = {}, now = Date.now()) {
  const who = String(input.who || '').trim();
  let target = String(input.place_or_tz || input.place || '').trim();
  if (!target) { const m = who.match(/\bin\s+(.+)$/i); if (m) target = m[1] }
  if (!target) { const saved = who && kv.get('cp:who:' + who.toLowerCase()); if (saved) target = saved }
  if (!target) return { error: `Where is ${who || 'the person'}? I need a city or country.` };
  const z = await zoneOf(target); if (!z) return { error: `I don't know the time zone for ${target}.` };
  if (who) kv.set('cp:who:' + who.toLowerCase().replace(/\s+in\s+.+$/, ''), target); // "ring mum" next time knows where mum is
  const myTz = validTz(input.my_tz) || tzFor(ctx);
  const myCity = input.my_tz ? nameOf(myTz) : (ctx?.where?.city || localCity() || nameOf(myTz));
  const p = plan({ who: who.replace(/\s+in\s+.+$/i, ''), theirTz: z.tz, theirName: z.name, myTz, myCity, kind: input.kind, duration: input.duration_minutes, day: input.day }, now);
  const show = { type: 'callplan', id: 'callplan', title: `${p.them.who ? titled(p.them.who) + ' · ' : ''}${p.them.label}`, ...p };
  return { say: p.say, shown: true, their_time: fmtT(z.tz, now), their_zone: z.tz, status: p.status.text, kind: p.kind, today: p.today, next_day: p.next_day, note: 'It is on screen. Say the say line.', show: { tool: 'show_panel', input: show } };
}

registerTools([{
  name: 'call_planner',
  description: 'Time zones and best time to call someone, with a dual-clock panel: "best time to call my accountant in the UK", "what time is it for Dave in London", "is it too late to ring mum".',
  input_schema: { type: 'object', properties: {
    who: { type: 'string', description: 'Who, e.g. "my accountant", "mum", "Dave"' },
    place_or_tz: { type: 'string', description: 'Their city, country or IANA zone; may be empty if known from before' },
    my_tz: { type: 'string', description: 'Only if not where he is now' },
    kind: { type: 'string', enum: ['business', 'personal'] },
    duration_minutes: { type: 'number' },
    day: { type: 'string', description: 'today or tomorrow' } } },
  run: (input, ctx) => callPlanner(input || {}, ctx).catch(e => ({ error: 'Call planner failed: ' + e.message })),
}]);

export function mount(app, auth) {
  app.post('/api/everyday/callplan', auth, async (req, res) => {
    try { const out = await callPlanner(req.body || {}, { where: req.body?.where }); out.error ? res.status(400).json(out) : res.json(out.show.input) }
    catch (e) { res.status(500).json({ error: e.message }) }
  });
}
