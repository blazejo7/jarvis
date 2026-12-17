import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';

// A fake 3-day forecast for Chiang Mai (UTC+7): hot afternoons, cool mornings, rain on day 2 afternoon,
// smoky air on day 3. Air quality from its own API.
const DAYS = ['2026-12-17', '2026-12-18', '2026-12-19'];
const hours = DAYS.flatMap(d => Array.from({ length: 24 }, (_, h) => `${d}T${String(h).padStart(2, '0')}:00`));
const temp = t => { const h = +t.slice(11, 13); return 18 + 13 * Math.max(0, Math.sin((h - 7) / 24 * 2 * Math.PI * 1.0 + 0)) };
const W = {
  latitude: 18.79, longitude: 98.98, utc_offset_seconds: 25200, timezone: 'Asia/Bangkok',
  hourly: { time: hours, temperature_2m: hours.map(temp), apparent_temperature: hours.map(temp),
    precipitation_probability: hours.map(t => t.startsWith(DAYS[1]) && +t.slice(11, 13) >= 13 && +t.slice(11, 13) <= 18 ? 80 : 5),
    precipitation: hours.map(() => 0), wind_speed_10m: hours.map(() => 8), wind_gusts_10m: hours.map(() => 15),
    uv_index: hours.map(t => { const h = +t.slice(11, 13); return h >= 10 && h <= 15 ? 9 : h >= 7 && h <= 17 ? 3 : 0 }),
    cloud_cover: hours.map(() => 10), relative_humidity_2m: hours.map(() => 45), is_day: hours.map(t => +t.slice(11, 13) >= 7 && +t.slice(11, 13) < 18 ? 1 : 0), weather_code: hours.map(() => 0) },
  daily: { time: DAYS, sunrise: DAYS.map(d => d + 'T06:40'), sunset: DAYS.map(d => d + 'T17:50'), temperature_2m_max: [31, 30, 31], temperature_2m_min: [18, 18, 18] },
};
const AQ = { hourly: { time: hours, us_aqi: hours.map(t => t.startsWith(DAYS[2]) ? 165 : 40), pm2_5: hours.map(t => t.startsWith(DAYS[2]) ? 80 : 9) } };
const calls = [];
let down = false;
globalThis.fetch = async url => {
  const u = String(url); calls.push(u);
  if (down) return new Response('nope', { status: 503 });
  if (u.includes('geocoding-api')) return Response.json({ results: [{ name: 'Pai', latitude: 23.9, longitude: 106.6, country: 'China', timezone: 'Asia/Shanghai' }, { name: 'Pai', latitude: 19.36, longitude: 98.44, country: 'Thailand', timezone: 'Asia/Bangkok' }] });
  if (u.includes('air-quality-api')) return Response.json(AQ);
  if (u.includes('api.open-meteo.com/v1/forecast')) return Response.json(W);
  throw new Error('unexpected fetch ' + u);
};
const { analyse, scoreHour, actOf, span, bestTime } = await import('../everyday/outdoors.js');
const { getTool } = await import('../tools.js');
const raw = { w: W, a: AQ };
const ctx = { where: { lat: 18.79, lon: 98.98, tz: 'Asia/Bangkok', city: 'Chiang Mai' } };

test('activities, scoring rules and spoken spans', () => {
  assert.equal(actOf('motorbike ride'), 'ride');
  assert.equal(actOf('dry the washing'), 'washing');
  assert.equal(actOf('going for a jog'), 'run');
  assert.equal(actOf('something'), 'outside');
  const base = { hr: 7, temp: 18, feels: 18, rain: 0, wind: 5, uv: 1, cloud: 10, rh: 50, day: true, aqi: 30 };
  assert.ok(scoreHour('run', base) > 90);
  assert.ok(scoreHour('run', { ...base, aqi: 180 }) <= 20, 'smoke kills a run');
  assert.ok(scoreHour('pool', { ...base, day: false }) < 10, 'no pool at night');
  assert.ok(scoreHour('pool', { ...base, hr: 14, temp: 31, feels: 31 }) > scoreHour('pool', base));
  assert.equal(span(7, 9), '7 to 9am');
  assert.equal(span(11, 14), '11am to 2pm');
  assert.equal(span(18, 19), '6pm');
});

test('run: cool clean morning beats the hot afternoon and the smoky day', () => {
  const r = analyse(raw, { act: 'run', now: '2026-12-17T10' });
  assert.equal(r.best.date, '2026-12-18');
  assert.ok(r.best.start <= 8, 'a morning run: ' + r.best.when);
  assert.ok(r.best.aqi < 50);
  assert.ok(r.days.find(d => d.date === '2026-12-19').best.score < r.best.score);
});

test('pool: dry warm afternoon, not the rainy one; rain at 5 tomorrow is likely', () => {
  const r = analyse(raw, { act: 'pool', now: '2026-12-17T08' });
  assert.notEqual(r.best.date, '2026-12-18');
  assert.ok(r.best.start >= 10 && r.best.start <= 15);
  const q = analyse(raw, { act: 'rain', day: '2026-12-18', hour: 17, now: '2026-12-17T08' });
  assert.equal(q.at.rain, 80);
});

test('the tool: a ride to Pai picks the Thai Pai, opens the panel and says it', async () => {
  const out = await getTool('best_time_for').run({ activity: 'motorbike ride', place: 'Pai', day: 'today' }, ctx);
  assert.equal(out.show.input.type, 'outdoors');
  assert.equal(out.show.input.activity, 'ride');
  assert.ok(Math.abs(out.show.input.lat - 19.36) < .01, 'nearest Pai, not China');
  assert.ok(out.say.length > 10 && !/sir/i.test(out.say));
  assert.ok(calls.some(u => u.includes('air-quality-api')));
  const n = calls.length;
  await bestTime({ activity: 'run', place: 'Pai' }, ctx); // follow-up: forecast cached
  assert.equal(calls.filter((u, i) => i >= n && u.includes('/v1/forecast')).length, 0);
});

test('weather service down returns a spoken error, never throws', async () => {
  down = true;
  const out = await getTool('best_time_for').run({ activity: 'pool', place: 'Krabi' }, {});
  assert.ok(out.error);
  down = false;
});
