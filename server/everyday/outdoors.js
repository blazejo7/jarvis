// Outdoors: "best day this week for the pool", "when should I go for a run today", "is it a good day for a ride
// to Pai", "will it rain at 5", "what time does it cool down", "good day to dry washing", "is the air OK for a run".
// Open-Meteo hourly forecast + Open-Meteo air quality (PM2.5 / US AQI: Chiang Mai's burning season matters), every
// hour scored 0-100 for the activity with simple rules, then the best window(s) found and said like a friend.
// Free and keyless. Forecasts are cached 20 minutes per place so voice follow-ups ("what about tomorrow",
// "for running instead") answer instantly through POST /api/everyday/outdoors.
import { registerTools } from '../tools.js';
import { kv } from '../memory.js';
import { here, localCity, nearOf } from '../here.js';

const getJSON = async (url, ms = 7000) => { const r = await fetch(url, { signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json() };

/* ---------------- activities ---------------- */
// len: how many hours the window should be; day: daylight needed; label: how to say it.
export const ACTS = {
  pool: { len: 3, day: true, label: 'the pool', noun: 'pool' },
  beach: { len: 3, day: true, label: 'the beach', noun: 'beach' },
  run: { len: 1, label: 'a run', noun: 'run' },
  cycle: { len: 2, label: 'a cycle', noun: 'cycle' },
  walk: { len: 1, label: 'a walk', noun: 'walk' },
  ride: { len: 4, label: 'a ride', noun: 'ride' },
  drive: { len: 3, label: 'a drive', noun: 'drive' },
  washing: { len: 4, day: true, label: 'drying washing', noun: 'washing' },
  golf: { len: 4, day: true, label: 'golf', noun: 'golf' },
  photo: { len: 1, label: 'photos', noun: 'photography' },
  outside: { len: 2, label: 'being outside', noun: 'outside' },
  rain: { len: 1, label: 'staying dry', noun: 'rain' },
  cool: { len: 1, label: 'cooler air', noun: 'cool' },
};
const ALIAS = [
  [/pool|swim|sunbath|tan\b|sunbathe/i, 'pool'], [/beach|sea|island|snorkel|surf/i, 'beach'],
  [/motor|scooter|moto\b/i, 'ride'], [/\brun|jog|running/i, 'run'], [/cycl|bike ride|bicycle|\bbike\b|mtb/i, 'cycle'], [/walk|hike|trek|stroll|dog/i, 'walk'],
  [/\bride|riding/i, 'ride'], [/drive|road trip|car\b/i, 'drive'],
  [/wash|laundry|dry(ing)? (clothes|washing)|hang (out )?the/i, 'washing'], [/golf/i, 'golf'],
  [/photo|picture|golden hour|sunset|sunrise|camera|drone/i, 'photo'],
  [/rain|umbrella|wet|storm/i, 'rain'], [/cool|cold|heat|hot|temperature/i, 'cool'],
];
export const actOf = t => { t = String(t || ''); if (ACTS[t]) return t; return (ALIAS.find(([re]) => re.test(t)) || [])[1] || 'outside' };

const aqiWord = a => a == null ? '' : a <= 50 ? 'clean air' : a <= 100 ? 'the air is OK' : a <= 150 ? 'hazy air, not great for your lungs' : a <= 200 ? 'unhealthy air' : 'very unhealthy air';
const clamp = n => Math.max(0, Math.min(100, Math.round(n)));
const band = (t, lo, hi, below = 3, above = 5) => t < lo ? (lo - t) * below : t > hi ? (t - hi) * above : 0;

/** Score one hour 0-100 for an activity. h: {hr, temp, feels, rain, mm, wind, gust, uv, cloud, rh, day, aqi, golden} */
export function scoreHour(act, h) {
  const t = h.feels ?? h.temp, p = h.rain || 0, aqi = h.aqi, late = h.hr >= 22 || h.hr < 5;
  let s = 100;
  const rain = k => { s -= p * k + Math.min(30, (h.mm || 0) * 15) };
  const air = k => { if (aqi != null && aqi > 50) s -= (aqi - 50) * k; if (aqi > 150) s = Math.min(s, 20) };
  switch (act) {
    case 'pool': case 'beach':
      if (!h.day) return clamp(5);
      s -= band(t, 28, 35, 5, 3); s -= (h.cloud || 0) * .25; rain(.8);
      if (h.uv > 9) s -= (h.uv - 9) * 4; if (h.wind > 25) s -= (h.wind - 25) * 1.5; air(.15); break;
    case 'run': case 'cycle': case 'walk': {
      const [lo, hi] = act === 'run' ? [10, 22] : act === 'cycle' ? [13, 25] : [14, 27];
      s -= band(t, lo, hi, 3, 5); rain(.7); air(act === 'walk' ? .35 : .6);
      if (h.uv > 6) s -= (h.uv - 6) * 4; if (h.wind > 30) s -= (h.wind - 30) * (act === 'cycle' ? 2 : 1);
      if (!h.day) s -= act === 'run' ? 12 : 25; if (late) s -= 45; break;
    }
    case 'ride': case 'drive':
      rain(act === 'ride' ? 1.1 : .6); if (h.wind > 20) s -= (h.wind - 20) * (act === 'ride' ? 2 : 1); if (h.gust > 45) s -= (h.gust - 45);
      if (act === 'ride') s -= band(t, 16, 31, 2, 2.5); if (aqi > 100) s -= (aqi - 100) * .3;
      if (!h.day) s -= act === 'ride' ? 30 : 15; if (late) s -= 30; break;
    case 'washing':
      if (!h.day) return clamp(3);
      rain(1.2); s -= (h.cloud || 0) * .35; if (h.rh > 55) s -= (h.rh - 55) * .8;
      s += h.wind >= 8 && h.wind <= 28 ? 6 : h.wind < 4 ? -8 : 0; s -= band(t, 24, 40, 2, 0); break;
    case 'golf':
      if (!h.day) return clamp(3);
      s -= band(t, 17, 29, 3, 4); rain(.9); if (h.wind > 20) s -= (h.wind - 20) * 1.5; if (h.uv > 8) s -= (h.uv - 8) * 3; air(.3); break;
    case 'photo':
      s = h.golden === 2 ? 95 : h.golden === 1 ? 72 : h.day ? 35 : 8;
      if (h.cloud > 85) s -= 35; else if (h.cloud >= 15 && h.cloud <= 60) s += 4; rain(.6); if (aqi > 100) s -= (aqi - 100) * .25; break;
    case 'rain':
      s = 100 - p; if (h.mm) s -= Math.min(30, h.mm * 15); break;
    case 'cool':
      s = 100 - band(t, 0, 24, 0, 7); if (late) s -= 20; break;
    default:
      s -= band(t, 18, 29, 3, 5); rain(.8); air(.4); if (h.uv > 8) s -= (h.uv - 8) * 3; if (late) s -= 40; else if (!h.day) s -= 15;
  }
  return clamp(s);
}

/* ---------------- place + forecast ---------------- */
const HERE = /^(|here|home|my location|current location|where i am|near me|nearby|outside|local|my area|today)$/i;
async function placeOf(place, ctx) {
  place = String(place || '').trim();
  if (HERE.test(place)) {
    const n = nearOf(ctx); const city = ctx?.where?.city || here()?.city || localCity();
    if (n) return { ...n, name: city || 'your area', here: true };
    if (!city) return null; place = city;
  }
  const me0 = nearOf(ctx), key = 'od:geo:' + place.toLowerCase() + (me0 ? ':' + Math.round(me0.lat / 5) + ',' + Math.round(me0.lon / 5) : '');
  const hit = kv.get(key); if (hit) return hit;
  const g = await getJSON('https://geocoding-api.open-meteo.com/v1/search?count=8&language=en&name=' + encodeURIComponent(place.replace(/,.*$/, '')), 5000).catch(() => null);
  const res = g?.results || []; if (!res.length) return null;
  // "Pai" is a town near him, not a city in China: prefer the nearest match within a day's travel, else the first.
  const me = nearOf(ctx), cc = (place.match(/,\s*([^,]+)$/) || [])[1]?.toLowerCase();
  const km = r => me ? Math.hypot(r.latitude - me.lat, (r.longitude - me.lon) * Math.cos(me.lat * Math.PI / 180)) * 111 : Infinity;
  const r = (cc && res.find(x => String(x.country || '').toLowerCase().startsWith(cc) || String(x.country_code || '').toLowerCase() === cc)) || res.filter(x => km(x) < 1500).sort((a, b) => km(a) - km(b))[0] || res[0];
  const out = { lat: r.latitude, lon: r.longitude, name: r.name, country: r.country || '', tz: r.timezone || '' };
  kv.set(key, out); return out;
}

const mem = new Map(); // forecast cache, 20 min
async function forecast(lat, lon, days) {
  const key = `${(+lat).toFixed(2)},${(+lon).toFixed(2)},${days}`, hit = mem.get(key);
  if (hit && Date.now() - hit.at < 20 * 60e3) return hit.v;
  const H = 'temperature_2m,apparent_temperature,precipitation_probability,precipitation,wind_speed_10m,wind_gusts_10m,uv_index,cloud_cover,relative_humidity_2m,is_day,weather_code';
  const [w, a] = await Promise.all([
    getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=${H}&daily=sunrise,sunset,temperature_2m_max,temperature_2m_min&forecast_days=${days}&timezone=auto`),
    getJSON(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&hourly=pm2_5,us_aqi&forecast_days=${Math.min(days, 7)}&timezone=auto`, 5000).catch(() => null),
  ]);
  const v = { w, a }; mem.set(key, { at: Date.now(), v }); if (mem.size > 40) mem.delete(mem.keys().next().value);
  return v;
}

/* ---------------- analysis (pure: testable without the network) ---------------- */
const h12 = hr => `${hr % 12 || 12}${hr < 12 ? 'am' : 'pm'}`;
export function span(a, b) { // hours a..b (b exclusive): "7 to 9am", "11am to 2pm", "6pm"
  b = ((b % 24) + 24) % 24;
  const name = h => h === 0 ? 'midnight' : h === 12 ? 'midday' : h12(h);
  if ((b - a + 24) % 24 <= 1) return name(a);
  const pm = h => h >= 12;
  return a !== 0 && a !== 12 && b !== 0 && b !== 12 && pm(a) === pm(b) ? `${a % 12} to ${h12(b)}` : `${name(a)} to ${name(b)}`;
}
const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const dayWord = (date, today) => { const d = Math.round((Date.parse(date) - Date.parse(today)) / 864e5); return d === 0 ? 'today' : d === 1 ? 'tomorrow' : WD[new Date(date + 'T12:00Z').getUTCDay()] };
const part = hr => hr < 12 ? 'morning' : hr < 17 ? 'afternoon' : 'evening';
const dayName = (date, today, hr) => { const w = dayWord(date, today); return w === 'today' ? (hr >= 20 ? 'tonight' : 'this ' + part(hr)) : w === 'tomorrow' ? (hr >= 20 ? 'tomorrow night' : 'tomorrow ' + part(hr)) : w };
const whenOf = b => `${b.day}${b.end - b.start === 1 || (b.end === 0 && b.start === 23) ? ' at' : ''} ${b.when}`;

/** Turn raw Open-Meteo JSON into scored hours + best windows. now: local 'YYYY-MM-DDTHH' at the place. */
export function analyse(raw, { act = 'outside', day = '', hour = null, now = null } = {}) {
  const w = raw.w, a = raw.a, H = w.hourly, off = (w.utc_offset_seconds || 0) * 1000;
  now = now || new Date(Date.now() + off).toISOString().slice(0, 13);
  const today = now.slice(0, 10), nowHr = +now.slice(11, 13);
  const aqiAt = new Map(); (a?.hourly?.time || []).forEach((t, i) => aqiAt.set(t, { aqi: a.hourly.us_aqi?.[i], pm: a.hourly.pm2_5?.[i] }));
  const sun = new Map(); (w.daily?.time || []).forEach((d, i) => sun.set(d, { rise: w.daily.sunrise[i], set: w.daily.sunset[i], max: w.daily.temperature_2m_max?.[i], min: w.daily.temperature_2m_min?.[i] }));
  const golden = t => { const s = sun.get(t.slice(0, 10)); if (!s) return 0; const m = Date.parse(t + 'Z'), r = Date.parse(s.rise + 'Z'), st = Date.parse(s.set + 'Z'); const near = x => m <= x && x < m + 3600e3 || m >= x - 3600e3 && m < x; return (m >= r - 15 * 60e3 && m < r + 60 * 60e3) || (m >= st - 75 * 60e3 && m < st) ? 2 : near(r - 30 * 60e3) || near(st + 20 * 60e3) ? 1 : 0 };
  const r1 = x => x == null ? null : Math.round(x * 10) / 10;
  const hours = H.time.map((t, i) => {
    const q = aqiAt.get(t) || {};
    const h = { t: t.slice(0, 13), hr: +t.slice(11, 13), temp: r1(H.temperature_2m[i]), feels: r1(H.apparent_temperature?.[i]), rain: H.precipitation_probability?.[i] ?? 0, mm: r1(H.precipitation?.[i] || 0), wind: Math.round(H.wind_speed_10m?.[i] || 0), gust: Math.round(H.wind_gusts_10m?.[i] || 0), uv: r1(H.uv_index?.[i] || 0), cloud: H.cloud_cover?.[i] ?? 0, rh: H.relative_humidity_2m?.[i] ?? 50, day: !!H.is_day?.[i], code: H.weather_code?.[i] ?? 0, aqi: q.aqi ?? null, pm: r1(q.pm) };
    h.golden = golden(t); h.s = scoreHour(act, h); return h;
  });
  const L = ACTS[act]?.len || 2;
  // Candidates: future hours only (the current hour counts), within the asked day when there is one.
  const future = hours.filter(h => h.t >= now);
  const pool = day ? future.filter(h => h.t.startsWith(day)) : future;
  const windowAt = (list, i) => { const run = list.slice(i, i + L); if (run.length < Math.min(L, list.length)) return null; for (let k = 1; k < run.length; k++) if (Date.parse(run[k].t + ':00Z') - Date.parse(run[k - 1].t + ':00Z') !== 3600e3) return null; return run };
  const best = list => { let top = null; for (let i = 0; i < list.length; i++) { const run = windowAt(list, i); if (!run) continue; const m = run.reduce((x, h) => x + h.s, 0) / run.length - Math.max(0, ...run.map(h => 60 - h.s)) * .2; if (!top || m > top.m + .01) top = { m, run } } return top };
  const pack = top => { if (!top) return null; const r = top.run, f = r[0], l = r.at(-1), date = f.t.slice(0, 10), aq = r.map(h => h.aqi).filter(x => x != null);
    return { date, start: f.hr, end: (l.hr + 1) % 24, from: f.t, to: l.t, score: clamp(top.m), when: span(f.hr, l.hr + 1), day: dayName(date, today, f.hr), temp: Math.round(r.reduce((x, h) => x + h.temp, 0) / r.length), feels: Math.round(Math.max(...r.map(h => h.feels ?? h.temp))), rain: Math.max(...r.map(h => h.rain)), uv: Math.max(...r.map(h => h.uv)), wind: Math.max(...r.map(h => h.wind)), aqi: aq.length ? Math.max(...aq) : null } };
  const days = [...new Set(hours.map(h => h.t.slice(0, 10)))].map(d => {
    const own = hours.filter(h => h.t.startsWith(d)), fut = own.filter(h => h.t >= now), s = sun.get(d) || {};
    return { date: d, word: dayWord(d, today), best: pack(best(fut)), max: s.max != null ? Math.round(s.max) : null, min: s.min != null ? Math.round(s.min) : null, rise: s.rise?.slice(11, 16), set: s.set?.slice(11, 16), rain: Math.max(0, ...own.map(h => h.rain)), aqi: Math.max(0, ...own.map(h => h.aqi ?? 0)) || null };
  }).filter(d => d.best || d.date >= today);
  const top = pack(best(pool));
  // Runner-up on another day, for the multi-day view.
  const alt = !day ? days.filter(d => d.best && d.date !== top?.date).sort((x, y) => y.best.score - x.best.score)[0]?.best || null : null;
  let at = null;
  if (hour != null) { const hh = ((+hour % 24) + 24) % 24; at = future.find(h => h.hr === hh && (!day || h.t.startsWith(day))) || null }
  return { today, now, nowHr, hours, days, best: top, alt, at };
}

/* ---------------- speech ---------------- */
const pct = n => `${Math.round(n / 10) * 10 || n}%`;
export function sayFor(act, r, { place = '', askedDay = false } = {}) {
  const A = ACTS[act] || ACTS.outside, b = r.best, where = place ? ` in ${place}` : '';
  if (act === 'rain') {
    const h = r.at;
    if (h) return h.rain < 15 ? `Should stay dry at ${h12(h.hr)}${h.rain >= 5 ? `, only ${h.rain}% chance` : ''}.` : h.rain < 45 ? `Maybe: ${h.rain}% chance of rain at ${h12(h.hr)}.` : `Yes, likely: ${h.rain}% chance of rain at ${h12(h.hr)}${h.mm ? `, around ${h.mm}mm` : ''}.`;
    const fut = r.hours.filter(h => h.t >= r.now && (!askedDay || h.t.startsWith(b?.date || r.today))).slice(0, 24), wet = fut.filter(h => h.rain >= 40);
    if (!wet.length) return `No rain worth worrying about${where} in the next ${askedDay ? 'day' : '24 hours'}.`;
    const f = wet[0]; return `Rain likely from about ${h12(f.hr)}${dayWord(f.t.slice(0, 10), r.today) === 'today' ? '' : ' ' + dayWord(f.t.slice(0, 10), r.today)}, ${Math.max(...wet.map(h => h.rain))}% at its worst.`;
  }
  if (act === 'cool') {
    const fut = r.hours.filter(h => h.t >= r.now).slice(0, 24), nowT = fut[0];
    if (!nowT) return 'No forecast to go on.';
    const F = h => h.feels ?? h.temp, peak = fut.slice(0, 12).reduce((m, h) => F(h) > F(m) ? h : m, nowT);
    const after = fut.filter(h => h.t >= peak.t), c = after.find(h => F(h) < 28), low = after.reduce((m, h) => h.temp < m.temp ? h : m, after[0]);
    if (F(nowT) < 26) return `It's already cool, ${Math.round(nowT.temp)} degrees now, down to ${Math.round(low.temp)} by ${h12(low.hr)}.`;
    return c ? `It cools down from about ${h12(c.hr)}, ${Math.round(c.temp)} degrees, getting down to ${Math.round(low.temp)} by ${h12(low.hr)}.` : `It doesn't really cool down, still ${Math.round(low.temp)} degrees at its lowest.`;
  }
  if (!b) return `I can't find a decent slot for ${A.label}${where} in that time.`;
  const facts = [`${b.temp} degrees`];
  if (b.rain >= 25) facts.push(`${pct(b.rain)} chance of rain`); else if (act === 'washing' || act === 'ride') facts.push('dry');
  if (/run|cycle|walk|golf|outside/.test(act) && b.aqi != null) facts.push(aqiWord(b.aqi));
  if ((act === 'ride' || act === 'washing') && b.wind >= 20) facts.push(`wind up to ${b.wind} k-p-h`);
  if (act === 'washing' && b.wind >= 8 && b.wind < 20) facts.push('a decent breeze');
  let lead;
  const when = whenOf(b);
  if (askedDay) lead = b.score >= 70 ? `Yes, good day for ${A.label}${where}: ${when} is best` : b.score >= 50 ? `It's OK for ${A.label}${where}, best ${when}` : `Not a great day for ${A.label}${where}. Least bad is ${when}`;
  else lead = b.score >= 50 ? `${when[0].toUpperCase() + when.slice(1)} is your best bet${A.noun === 'outside' ? '' : ' for ' + A.label}` : `Not great for ${A.label} this ${r.days.length > 2 ? 'week' : 'day'}. Least bad is ${when}`;
  let t = `${lead}, ${facts.join(' and ')}.`;
  if ((act === 'pool' || act === 'beach' || act === 'golf') && b.uv >= 8) t += ` UV hits ${Math.round(b.uv)}, so suncream.`;
  if (/run|cycle|walk/.test(act) && b.aqi > 100) t += ' The air is poor, maybe go easy or wear a mask.';
  if (act === 'photo') { const d = r.days.find(x => x.date === b.date); if (d?.set && b.start >= 12) t += ` Sunset's at ${d.set}.`; else if (d?.rise) t += ` Sunrise is ${d.rise}.` }
  if (askedDay && r.alt && r.alt.score - b.score >= 15) t += ` ${r.alt.day[0].toUpperCase() + r.alt.day.slice(1)} looks better.`;
  else if (!askedDay && r.alt && r.alt.score >= 70 && b.score - r.alt.score <= 6) t += ` ${r.alt.day[0].toUpperCase() + r.alt.day.slice(1)} is nearly as good.`;
  return t;
}

/* ---------------- the tool ---------------- */
const parseHour = h => { if (h == null || h === '') return null; const m = String(h).toLowerCase().match(/(\d{1,2})(?::(\d\d))?\s*(am|pm)?/); if (!m) return null; let n = +m[1]; if (m[3] === 'pm' && n < 12) n += 12; if (m[3] === 'am' && n === 12) n = 0; return { n, ampm: !!m[3] || n > 12 || m[1].length === 2 && m[1][0] === '0' } };
function resolveDay(day, today) {
  const d = String(day || '').toLowerCase().trim(); if (!d || d === 'week' || d === 'this week') return '';
  if (/^\d{4}-\d\d-\d\d$/.test(d)) return d;
  const add = n => new Date(Date.parse(today) + n * 864e5).toISOString().slice(0, 10);
  if (/today|tonight|this (morning|afternoon|evening)/.test(d)) return today;
  if (/tomorrow/.test(d)) return add(1);
  const wi = WD.findIndex(w => d.includes(w.toLowerCase().slice(0, 3))); if (wi >= 0) { const cur = new Date(today + 'T12:00Z').getUTCDay(); return add(((wi - cur + 7) % 7) || 7) }
  return '';
}

export async function bestTime(input = {}, ctx = {}, { now } = {}) {
  const act = actOf(input.activity || input.what), A = ACTS[act];
  const at = await placeOf(input.place, ctx);
  if (!at) return { error: input.place ? `I couldn't find ${input.place} on the map.` : "I don't know where you are yet. Which town?" };
  const days = Math.max(1, Math.min(16, Math.round(+input.days || 7)));
  let raw; try { raw = await forecast(at.lat, at.lon, Math.max(days, 2)) } catch (e) { return { error: /abort|timeout/i.test(e.name + e.message) ? 'The weather service did not answer in time.' : 'The weather service is not answering right now.' } }
  if (!raw?.w?.hourly?.time) return { error: 'The weather service sent nothing back.' };
  const off = (raw.w.utc_offset_seconds || 0) * 1000, nowLocal = now || new Date(Date.now() + off).toISOString().slice(0, 13), today = nowLocal.slice(0, 10);
  let day = resolveDay(input.day, today);
  // "will it rain at 5": the next 5 o'clock that is still to come (5pm if 5am has passed; 5pm over 5am for daytime words).
  let hour = null; const ph = parseHour(input.hour);
  if (ph) { hour = ph.n; if (!ph.ampm && hour < 12) { const nh = +nowLocal.slice(11, 13); if (hour <= nh || hour < 7) hour += 12 } if (!day && hour <= +nowLocal.slice(11, 13)) day = new Date(Date.parse(today) + 864e5).toISOString().slice(0, 10) }
  if (!day && (days <= 1 || (act === 'rain' || act === 'cool'))) day = days <= 1 ? today : '';
  if (act === 'cool' && !day) day = '';
  const r = analyse(raw, { act, day, hour, now: nowLocal });
  // Keep the panel light: today/the asked day as a 24h curve, otherwise the whole range as a heat strip.
  const lastDay = new Date(Date.parse(today) + (days - 1) * 864e5).toISOString().slice(0, 10);
  const view = day || act === 'rain' || act === 'cool' || days <= 1 ? 'day' : 'week';
  const focus = day || r.best?.date || today;
  const keep = view === 'day' ? r.hours.filter(h => h.t.startsWith(focus)) : r.hours.filter(h => h.t.slice(0, 10) >= today && h.t.slice(0, 10) <= lastDay);
  const place = at.here ? '' : at.name;
  const say = sayFor(act, r, { place, askedDay: !!day && act !== 'rain' && act !== 'cool' });
  const slim = h => ({ t: h.t, s: h.s, temp: Math.round(h.temp), feels: Math.round(h.feels ?? h.temp), rain: h.rain, uv: Math.round(h.uv), aqi: h.aqi, wind: h.wind, cloud: h.cloud, day: h.day ? 1 : 0, code: h.code });
  const show = { type: 'outdoors', id: 'outdoors', title: `${A.noun === 'outside' ? 'Outside' : A.label[0].toUpperCase() + A.label.slice(1)}${place ? ' · ' + place : ''}`,
    activity: act, label: A.label, place: at.name, here: !!at.here, lat: at.lat, lon: at.lon, view, focus, now: r.now, today: r.today, days,
    hours: keep.map(slim), daily: r.days.filter(d => d.date <= lastDay).map(d => ({ date: d.date, word: d.word, max: d.max, min: d.min, rise: d.rise, set: d.set, rain: d.rain, aqi: d.aqi, best: d.best && { start: d.best.start, end: d.best.end, score: d.best.score, when: d.best.when } })),
    best: r.best, alt: r.alt, at: r.at && slim(r.at), say };
  const b = r.best;
  return { say, shown: true, place: at.name, activity: act, best: b && `${b.day} ${b.when} (score ${b.score}/100, ${b.temp}°C, rain ${b.rain}%, UV ${b.uv}${b.aqi != null ? ', AQI ' + b.aqi : ''})`, runner_up: r.alt && `${r.alt.day} ${r.alt.when} (${r.alt.score}/100)`, at_hour: r.at ? `${h12(r.at.hr)}: rain ${r.at.rain}%, ${Math.round(r.at.temp)}°C` : undefined, note: 'It is on screen. Say the say line.', show: { tool: 'show_panel', input: show } };
}

registerTools([{
  name: 'best_time_for',
  description: 'Best time/day for an outdoor activity from the hourly forecast and air quality, with a panel: "best day this week for the pool", "when should I go for a run", "good day for a ride to Pai", "will it rain at 5", "when does it cool down", "good day to dry washing", "is the air OK for a run".',
  input_schema: { type: 'object', properties: {
    activity: { type: 'string', description: 'pool, beach, run, cycle, walk, ride (motorbike), drive, washing, golf, photo, rain, cool, outside' },
    place: { type: 'string', description: 'Town; empty = where he is' },
    days: { type: 'number', description: 'How many days ahead to look (default 7; 1 = today)' },
    day: { type: 'string', description: 'A specific day: today, tomorrow, saturday or YYYY-MM-DD' },
    hour: { type: 'string', description: 'A specific time asked about, e.g. "5pm" or "17"' } } },
  run: (input, ctx) => bestTime(input || {}, ctx).catch(e => ({ error: 'Forecast check failed: ' + e.message })),
}]);

// Voice follow-ups from the open panel: same tool, instant from the 20-minute cache.
export function mount(app, auth) {
  app.post('/api/everyday/outdoors', auth, async (req, res) => {
    try { const out = await bestTime(req.body || {}, { where: req.body?.where }); out.error ? res.status(400).json(out) : res.json(out.show.input) }
    catch (e) { res.status(500).json({ error: e.message }) }
  });
}
