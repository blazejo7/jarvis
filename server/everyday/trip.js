// Trips: "I'm flying to London on the 20th", "my trip to Bangkok next week", "how long until my trip", "what do I
// need for London". Upcoming trips live in kv ('trips'). trip_show builds a travel-day dashboard: countdown, the
// destination's weather for the travel dates (Open-Meteo forecast, or last year's same dates as "typical" when
// beyond 16 days), time difference from where he is now, local currency with a live rate, plug type and driving
// side, packing hints from the weather and his packing list count (the lists module's kv, read only).
import { registerTools } from '../tools.js';
import { kv } from '../memory.js';
import { here, nearOf, tzFor, localCity } from '../here.js';
import { liveRate, homeCur, localeOf } from './money.js';

const KEY = 'trips';
const DAY = 86400e3;
const UA = { 'user-agent': 'Jarvis/1.0 (personal assistant)' };
const getJSON = async (url, ms = 6000) => { const r = await fetch(url, { signal: AbortSignal.timeout(ms), headers: UA }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json() };
const str = description => ({ type: 'string', description });

// cc -> [currency, plug types, drives on]
export const COUNTRY = {
  GB: ['GBP', 'G', 'left'], IE: ['EUR', 'G', 'left'], TH: ['THB', 'A, B, C, O', 'left'], PL: ['PLN', 'C, E', 'right'], FR: ['EUR', 'C, E', 'right'],
  DE: ['EUR', 'C, F', 'right'], ES: ['EUR', 'C, F', 'right'], IT: ['EUR', 'C, F, L', 'right'], PT: ['EUR', 'C, F', 'right'], NL: ['EUR', 'C, F', 'right'],
  BE: ['EUR', 'C, E', 'right'], GR: ['EUR', 'C, F', 'right'], AT: ['EUR', 'C, F', 'right'], CH: ['CHF', 'C, J', 'right'], CZ: ['CZK', 'C, E', 'right'],
  HU: ['HUF', 'C, F', 'right'], HR: ['EUR', 'C, F', 'right'], TR: ['TRY', 'C, F', 'right'], US: ['USD', 'A, B', 'right'], CA: ['CAD', 'A, B', 'right'],
  MX: ['MXN', 'A, B', 'right'], JP: ['JPY', 'A, B', 'left'], KR: ['KRW', 'C, F', 'right'], CN: ['CNY', 'A, C, I', 'right'], HK: ['HKD', 'G', 'left'],
  SG: ['SGD', 'G', 'left'], MY: ['MYR', 'G', 'left'], ID: ['IDR', 'C, F', 'left'], VN: ['VND', 'A, C', 'right'], KH: ['KHR', 'A, C, G', 'right'],
  LA: ['LAK', 'A, B, C, E, F', 'right'], PH: ['PHP', 'A, B, C', 'right'], IN: ['INR', 'C, D, M', 'left'], LK: ['LKR', 'D, G', 'left'], AE: ['AED', 'G', 'right'],
  AU: ['AUD', 'I', 'left'], NZ: ['NZD', 'I', 'left'], ZA: ['ZAR', 'M, N', 'left'], EG: ['EGP', 'C, F', 'right'], MA: ['MAD', 'C, E', 'right'],
  BR: ['BRL', 'N', 'right'], AR: ['ARS', 'C, I', 'right'], TW: ['TWD', 'A, B', 'right'], NP: ['NPR', 'C, D, M', 'left'], MV: ['MVR', 'G', 'left'],
  DK: ['DKK', 'C, F, K', 'right'], SE: ['SEK', 'C, F', 'right'], NO: ['NOK', 'C, F', 'right'], IS: ['ISK', 'C, F', 'right'], CY: ['EUR', 'G', 'left'], MT: ['EUR', 'G', 'left'],
};

// Today in a zone, as UTC midnight ms.
const todayIn = tz => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(Date.now()).map(x => [x.type, x.value])); return Date.UTC(+p.year, p.month - 1, +p.day) };
const iso = ms => new Date(ms).toISOString().slice(0, 10);
const nice = ms => new Date(ms).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'long' });
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const WD = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/** "2026-12-20", "the 20th", "20 December", "Dec 20", "20/12", "tomorrow", "next friday" -> UTC-midnight ms, never in the past. */
export function futureDate(s, today) {
  s = String(s || '').trim().toLowerCase(); if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return Date.UTC(+m[1], m[2] - 1, +m[3]);
  if (/^today$/.test(s)) return today;
  if (/^tomorrow$/.test(s)) return today + DAY;
  m = s.match(/^in (\d+) (day|week)s?$/); if (m) return today + +m[1] * (m[2] === 'week' ? 7 : 1) * DAY;
  if (/^next week$/.test(s)) return today + 7 * DAY;
  const wd = WD.findIndex(w => new RegExp('\\b' + w).test(s));
  if (wd >= 0 && !/\d/.test(s)) { const dow = new Date(today).getUTCDay(); return today + ((wd - dow + 7) % 7 || 7) * DAY }
  let y = null, mo = null, d = null;
  m = s.match(/^(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?$/);
  if (m) { d = +m[1]; mo = m[2] - 1; y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : null }
  else {
    const dm = s.match(/\b(\d{1,2})(?:st|nd|rd|th)?\b/); if (!dm) return null; d = +dm[1];
    const mi = MONTHS.findIndex(x => s.includes(x)); mo = mi >= 0 ? mi : null;
    const ym = s.match(/\b(20\d\d)\b/); y = ym ? +ym[1] : null;
  }
  const t = new Date(today);
  if (mo == null) { let c = Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), d); if (c < today) c = Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, d); return c }
  if (y) return Date.UTC(y, mo, d);
  const c = Date.UTC(t.getUTCFullYear(), mo, d); return c < today ? Date.UTC(t.getUTCFullYear() + 1, mo, d) : c;
}

/** Destination -> { name, country, cc, lat, lon, tz } (Open-Meteo geocoder: keyless, gives the time zone too). */
async function place(name) {
  const g = await getJSON('https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name=' + encodeURIComponent(name));
  const p = g.results?.[0]; if (!p) return null;
  return { name: p.name, country: p.country || '', cc: (p.country_code || '').toUpperCase(), lat: p.latitude, lon: p.longitude, tz: p.timezone || '' };
}

// Minutes the zone is ahead of UTC at a moment.
const offsetMin = (tz, at = Date.now()) => { try { const s = new Intl.DateTimeFormat('en-GB', { timeZone: tz, timeZoneName: 'longOffset' }).formatToParts(at).find(p => p.type === 'timeZoneName')?.value || ''; const m = s.match(/([+-])(\d\d):?(\d\d)?/); return m ? (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +(m[3] || 0)) : 0 } catch { return 0 } };

const WX = c => c == null ? 'cloud' : c <= 1 ? 'sun' : c <= 3 ? 'partly' : c <= 48 ? 'fog' : c <= 67 || (c >= 80 && c <= 82) ? 'rain' : c <= 77 || c === 85 || c === 86 ? 'snow' : c >= 95 ? 'storm' : 'cloud';
/** Daily weather at the destination for the trip's days (max 10). Forecast within 16 days, else last year's same days as "typical". */
async function weatherFor(t, today) {
  const start = Math.max(t.depart, today), end = Math.min(t.ret || t.depart + 6 * DAY, start + 9 * DAY);
  if (end < start) return { typical: false, days: [] };
  const daily = 'daily=temperature_2m_max,temperature_2m_min,weather_code,precipitation_sum';
  const forecast = end <= today + 15 * DAY;
  const url = forecast
    ? `https://api.open-meteo.com/v1/forecast?latitude=${t.lat}&longitude=${t.lon}&${daily},precipitation_probability_max&timezone=auto&start_date=${iso(start)}&end_date=${iso(end)}`
    : `https://archive-api.open-meteo.com/v1/archive?latitude=${t.lat}&longitude=${t.lon}&${daily}&timezone=auto&start_date=${iso(start - 365 * DAY)}&end_date=${iso(end - 365 * DAY)}`;
  const j = await getJSON(url);
  const d = j.daily || {};
  const days = (d.time || []).map((x, i) => ({ date: iso(Date.parse(x + 'T00:00:00Z') + (forecast ? 0 : 365 * DAY)), hi: Math.round(d.temperature_2m_max?.[i]), lo: Math.round(d.temperature_2m_min?.[i]), rain: Math.round((d.precipitation_sum?.[i] || 0) * 10) / 10, chance: d.precipitation_probability_max?.[i] ?? null, icon: WX(d.weather_code?.[i]) })).filter(x => isFinite(x.hi));
  return { typical: !forecast, days };
}

export function packingHints(days, { plugDiffers = false, cc = '', abroad = true } = {}) {
  const out = [];
  if (abroad) out.push('Passport');
  if (plugDiffers) out.push(`Plug adapter (type ${COUNTRY[cc]?.[1] || '?'})`);
  if (!days.length) return [...out, 'Phone charger', 'Toiletries'];
  const hi = Math.max(...days.map(d => d.hi)), lo = Math.min(...days.map(d => d.lo));
  const wet = days.filter(d => d.icon === 'rain' || d.icon === 'storm' || d.rain >= 2 || (d.chance ?? 0) >= 50).length;
  if (hi >= 27) out.push('Light, breathable clothes', 'Sunscreen', 'Sunglasses');
  else if (hi >= 18) out.push('T-shirts and a light layer');
  if (lo <= 12) out.push('A warm jumper');
  if (lo <= 5) out.push('Winter coat', 'Gloves and a hat');
  if (days.some(d => d.icon === 'snow')) out.push('Waterproof boots');
  if (wet) out.push(wet >= days.length / 2 ? 'Rain jacket' : 'Compact umbrella');
  out.push('Phone charger');
  return out;
}

const loadTrips = () => (kv.get(KEY) || []).filter(t => t && t.depart_date);
const saveTrips = ts => kv.set(KEY, ts.slice(-20));
const parsedTrip = t => ({ ...t, depart: Date.parse(t.depart_date + 'T00:00:00Z'), ret: t.return_date ? Date.parse(t.return_date + 'T00:00:00Z') : null });
const days = n => `${n} day${n === 1 ? '' : 's'}`;

/** The dashboard for a stored trip, against now. */
export async function tripBoard(trip, ctx = {}) {
  const tz = tzFor(ctx), today = todayIn(tz), t = parsedTrip(trip);
  const from = nearOf(ctx), whereNow = here();
  const fromCity = ctx?.where?.city || localCity() || '';
  // Departure moment: the given time (or 09:00) in his zone on the day.
  const [hh, mm] = (/^\d{1,2}:\d{2}$/.test(trip.depart_time || '') ? trip.depart_time : '09:00').split(':').map(Number);
  const departAt = t.depart + (hh * 60 + mm) * 60e3 - offsetMin(tz, t.depart) * 60e3;
  const ms = departAt - Date.now(), daysTo = Math.round((t.depart - today) / DAY);
  const away = t.ret ? Math.round((t.ret - t.depart) / DAY) : null;
  const status = t.ret && today > t.ret ? 'over' : today >= t.depart ? 'on' : 'upcoming';
  const diffH = t.tz ? (offsetMin(t.tz) - offsetMin(tz)) / 60 : null;
  const [cur, plug, drive] = COUNTRY[t.cc] || ['', '', ''];
  const curHere = localeOf(ctx).cur, home = homeCur();
  const plugHere = COUNTRY[localeOf(ctx).cc]?.[1] || '';
  const rates = [];
  if (cur) for (const base of [...new Set([home, curHere])].filter(b => b && b !== cur)) {
    try { const r = await liveRate(base, cur); rates.push({ from: base, to: cur, rate: r.rate }) } catch { }
  }
  let weather = { typical: false, days: [] };
  try { if (isFinite(t.lat)) weather = await weatherFor(t, today) } catch { }
  const packList = (kv.get('lists') || {}).packing;
  const packOpen = packList ? (packList.items || []).filter(i => !i.done).length : null;
  const plugDiffers = !!plug && !!plugHere && !plug.split(', ').some(p => plugHere.split(', ').includes(p));
  const hints = packingHints(weather.days, { plugDiffers, cc: t.cc, abroad: !!t.cc && t.cc !== localeOf(ctx).cc });
  const wx = weather.days;
  const hi = wx.length ? Math.max(...wx.map(d => d.hi)) : null, lo = wx.length ? Math.min(...wx.map(d => d.lo)) : null;
  const d = {
    type: 'trip', id: 'trip', title: `Trip to ${trip.destination}`, destination: trip.destination, country: trip.country || '', cc: t.cc || '',
    depart_date: trip.depart_date, depart_nice: nice(t.depart), depart_time: trip.depart_time || '', return_date: trip.return_date || '', return_nice: t.ret ? nice(t.ret) : '',
    flight: trip.flight || '', notes: trip.notes || '', status, depart_at: departAt, days_to: daysTo, hours_to: Math.max(0, Math.floor(ms / 3600e3)), away_days: away,
    from: from ? { ...from, name: fromCity } : null, to: isFinite(t.lat) ? { lat: t.lat, lon: t.lon, name: trip.destination } : null,
    tz_there: t.tz || '', diff_hours: diffH, currency: cur, rates, plug, plug_here: plugHere, plug_differs: plugDiffers, drive,
    weather: wx, typical: weather.typical, hi, lo, packing: hints, packing_list: packOpen, others: loadTrips().filter(x => x.id !== trip.id).length,
  };
  d.say = sayFor(d);
  return d;
}

const hrs = h => { const a = Math.abs(h), w = Number.isInteger(a) ? String(a) : a.toFixed(1).replace(/\.0$/, ''); return `${w} hour${a === 1 ? '' : 's'}` };
function sayFor(d) {
  let s = d.status === 'on' ? `You're on your ${d.destination} trip` + (d.return_nice ? `, back ${d.return_nice}.` : '.')
    : d.status === 'over' ? `Your ${d.destination} trip is over.`
      : d.days_to <= 0 ? `You fly to ${d.destination} today${d.depart_time ? ' at ' + d.depart_time : ''}.`
        : d.days_to === 1 ? `You fly to ${d.destination} tomorrow.` : `${days(d.days_to)} until ${d.destination}, you fly ${d.depart_nice}.`;
  if (d.hi != null) s += ` ${d.typical ? 'It\'s usually' : 'Looks like'} ${d.lo} to ${d.hi} degrees there${d.weather.some(x => x.icon === 'rain' || x.icon === 'storm') ? ', with some rain' : ''}.`;
  if (d.diff_hours) s += ` They're ${hrs(d.diff_hours)} ${d.diff_hours > 0 ? 'ahead of' : 'behind'} you.`;
  return s;
}

const pick = (trips, dest, today) => {
  const live = trips.map(parsedTrip).filter(t => (t.ret || t.depart) >= today - DAY).sort((a, b) => a.depart - b.depart);
  if (dest) { const q = dest.toLowerCase(); return live.find(t => t.destination.toLowerCase().includes(q) || q.includes(t.destination.toLowerCase())) || trips.map(parsedTrip).reverse().find(t => t.destination.toLowerCase().includes(q)) }
  return live[0] || null;
};
const brief = d => ({ destination: d.destination, departs: d.depart_nice + (d.depart_time ? ' ' + d.depart_time : ''), days_to_go: d.days_to, returns: d.return_nice || undefined, flight: d.flight || undefined,
  weather: d.hi != null ? `${d.typical ? 'typical' : 'forecast'} ${d.lo}-${d.hi}°C, ${d.weather.map(x => x.icon).join(' ')}` : 'unknown', time_difference_hours: d.diff_hours,
  currency: d.currency ? `${d.currency}${d.rates.length ? ' (' + d.rates.map(r => `1 ${r.from} = ${+r.rate.toFixed(r.rate < 10 ? 3 : 1)} ${r.to}`).join(', ') + ')' : ''}` : undefined,
  plug: d.plug ? `type ${d.plug}${d.plug_differs ? ', needs an adapter' : ''}` : undefined, drives_on: d.drive || undefined, packing_hints: d.packing.join(', '), packing_list_open: d.packing_list ?? undefined });

registerTools([
  {
    name: 'trip_add',
    description: 'Save an upcoming trip: "I\'m flying to London on the 20th", "my trip to Bangkok next week, flight TG 910". Dates YYYY-MM-DD.',
    input_schema: { type: 'object', required: ['destination', 'depart_date'], properties: {
      destination: str('City'), depart_date: str('YYYY-MM-DD'), return_date: str('YYYY-MM-DD or empty'), depart_time: str('HH:MM if known'),
      flight: str('Flight number if given, e.g. TG 910'), notes: str('Anything else he said') } },
    async run(input = {}, ctx = {}) {
      const dest = String(input.destination || '').trim().slice(0, 80); if (!dest) return { error: 'Where is he going?' };
      const today = todayIn(tzFor(ctx));
      const dep = futureDate(input.depart_date, today); if (dep == null) return { error: `I couldn't read the date "${input.depart_date}". Ask when he flies.` };
      const ret = input.return_date ? futureDate(input.return_date, dep) : null;
      let p = null; try { p = await place(dest) } catch { }
      const trips = loadTrips();
      const same = trips.find(t => t.destination.toLowerCase() === (p?.name || dest).toLowerCase() && Math.abs(Date.parse(t.depart_date) - dep) < 21 * DAY);
      const trip = { ...(same || { id: Date.now().toString(36) }), destination: p?.name || dest, country: p?.country || '', cc: p?.cc || '', lat: p?.lat, lon: p?.lon, tz: p?.tz || '',
        depart_date: iso(dep), return_date: ret != null && ret >= dep ? iso(ret) : (same?.return_date || ''), depart_time: input.depart_time || same?.depart_time || '',
        flight: String(input.flight || same?.flight || '').toUpperCase().replace(/\s+/g, ' ').trim(), notes: input.notes || same?.notes || '', saved: Date.now() };
      saveTrips([...trips.filter(t => t !== same), trip]);
      const d = await tripBoard(trip, ctx);
      return { saved: true, say: `Got it. ${d.say}`, ...brief(d), show: { tool: 'show_panel', input: d } };
    },
  },
  {
    name: 'trip_show',
    description: 'His upcoming trip dashboard: "how long until my trip", "what do I need for London", "weather for my trip", "my trips". destination optional.',
    input_schema: { type: 'object', properties: { destination: str('City, or empty for the next trip') } },
    async run(input = {}, ctx = {}) {
      const trips = loadTrips(); if (!trips.length) return { none: true, note: 'No trips saved. Ask where and when he is going, then call trip_add.' };
      const t = pick(trips, String(input.destination || '').trim(), todayIn(tzFor(ctx)));
      if (!t) return { error: input.destination ? `No trip to ${input.destination} saved.` : 'No upcoming trips saved.' };
      const d = await tripBoard(t, ctx);
      return { say: d.say, ...brief(d), show: { tool: 'show_panel', input: d } };
    },
  },
]);
