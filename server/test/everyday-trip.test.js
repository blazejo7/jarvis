import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';

// Trips: saved in kv, dashboard built from Open-Meteo (geocode + forecast or last year's archive), open.er-api rates,
// the built-in country table and the lists module's packing list.
const hits = [];
let geoDown = false;
globalThis.fetch = async url => {
  const u = String(url); hits.push(u);
  if (u.includes('geocoding-api.open-meteo.com')) {
    if (geoDown) return new Response('x', { status: 503 });
    return Response.json({ results: [{ name: 'London', country: 'United Kingdom', country_code: 'GB', latitude: 51.5, longitude: -0.12, timezone: 'Europe/London' }] });
  }
  if (u.includes('api.open-meteo.com/v1/forecast') || u.includes('archive-api.open-meteo.com')) {
    const s = u.match(/start_date=([\d-]+)/)[1], e = u.match(/end_date=([\d-]+)/)[1], time = [];
    for (let t = Date.parse(s); t <= Date.parse(e); t += 864e5) time.push(new Date(t).toISOString().slice(0, 10));
    return Response.json({ daily: { time, temperature_2m_max: time.map(() => 8), temperature_2m_min: time.map(() => 3), weather_code: time.map((_, i) => i % 2 ? 61 : 3), precipitation_sum: time.map((_, i) => i % 2 ? 4 : 0) } });
  }
  if (u.includes('open.er-api.com')) return Response.json({ result: 'success', rates: { GBP: 1, THB: 44, USD: 1.27 } });
  throw new Error('unexpected fetch ' + u);
};
const { kv } = await import('../memory.js');
const { futureDate } = await import('../everyday/trip.js');
const { getTool } = await import('../tools.js');
const DAY = 864e5;
const ctx = { where: { lat: 18.79, lon: 98.98, tz: 'Asia/Bangkok', city: 'Chiang Mai' } };
const iso = ms => new Date(ms).toISOString().slice(0, 10);

test('dates are read forward: "the 20th", "20 December", weekdays, ISO', () => {
  const today = Date.UTC(2026, 11, 17);
  assert.equal(iso(futureDate('the 20th', today)), '2026-12-20');
  assert.equal(iso(futureDate('the 5th', today)), '2027-01-05');
  assert.equal(iso(futureDate('3 March', today)), '2027-03-03');
  assert.equal(iso(futureDate('friday', today)), '2026-12-18');
  assert.equal(iso(futureDate('2027-02-01', today)), '2027-02-01');
  assert.equal(futureDate('whenever', today), null);
});

test('trip_add saves a London trip with the flight and shows the dashboard', async () => {
  kv.set('lists', { packing: { items: [{ id: 'a', text: 'Passport', done: false }, { id: 'b', text: 'Charger', done: true }, { id: 'c', text: 'Coat', done: false }] } });
  const dep = Date.now() + 5 * DAY;
  const out = await getTool('trip_add').run({ destination: 'London', depart_date: iso(dep), return_date: iso(dep + 7 * DAY), flight: 'tg 910' }, ctx);
  assert.equal(out.saved, true);
  const d = out.show.input;
  assert.equal(d.type, 'trip');
  assert.equal(d.flight, 'TG 910');
  assert.equal(d.currency, 'GBP');
  assert.equal(d.diff_hours, -7);
  assert.equal(d.drive, 'left');
  assert.equal(d.plug_differs, true); // Thailand A/B/C/O vs UK G
  assert.equal(d.typical, false);
  assert.ok(d.weather.length >= 7);
  assert.ok(d.packing.some(p => /adapter/i.test(p)) && d.packing.some(p => /coat/i.test(p)) && d.packing.some(p => /umbrella|rain/i.test(p)));
  assert.equal(d.packing_list, 2);
  assert.ok(d.rates.some(r => r.from === 'THB')); // home GBP is the same currency: only the local one
  assert.match(out.say, /until London/);
  assert.equal(kv.get('trips').length, 1);
  assert.deepEqual(kv.get('lists').packing.items.length, 3); // read, never written
});

test('trip_show finds it, and a trip months away gets "typical" weather from last year', async () => {
  const out = await getTool('trip_show').run({}, ctx);
  assert.equal(out.destination, 'London');
  const far = Date.now() + 60 * DAY;
  const add = await getTool('trip_add').run({ destination: 'London', depart_date: iso(far) }, ctx);
  assert.equal(add.show.input.typical, true);
  assert.ok(hits.some(h => h.includes('archive-api.open-meteo.com')));
  const one = await getTool('trip_show').run({ destination: 'london' }, ctx);
  assert.equal(one.show.input.depart_date, iso(Date.now() + 5 * DAY).slice(0, 10)); // the nearest one first
});

test('failures are spoken errors: no trips, unreadable date, nothing to Narnia', async () => {
  kv.set('trips', []);
  assert.match((await getTool('trip_show').run({}, ctx)).note, /No trips/); // nothing saved is not a failure
  assert.match((await getTool('trip_add').run({ destination: 'Paris', depart_date: 'someday' }, ctx)).error, /couldn't read/);
  geoDown = true;
  const out = await getTool('trip_add').run({ destination: 'Narnia', depart_date: iso(Date.now() + 3 * DAY) }, ctx);
  geoDown = false;
  assert.equal(out.saved, true); // saved anyway, just without the map/weather
  assert.equal(out.show.input.weather.length, 0);
});
