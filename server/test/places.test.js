import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Places -> follow-ups, the way Szymon used it in Chiang Mai: "give me a food spot nearby", then "give me
// directions" / "the second one" / "book a Grab there". Every upstream (Claude scout, Photon, Nominatim, OSRM,
// Open-Meteo) is faked; `down` makes them all time out.
process.env.ANTHROPIC_API_KEY = 'sk-ant-test';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-places-'));
process.env.JARVIS_TOKEN = 'test-token-places';
delete process.env.HOME_CITY; delete process.env.TZ;

const CM = { lat: 18.7883, lon: 98.9853, city: 'Chiang Mai', tz: 'Asia/Bangkok' };
const long = 'x'.repeat(400); // a chatty scout must not push the result past the brain's 6000-char cap
const PICKS = { title: 'Food near you', say: 'Khao Soi Khun Yai is the one, sir.', places: [
  { name: 'Khao Soi Khun Yai', tag: 'Khao soi', why: 'Best khao soi in the old city ' + long, address: 'Sri Phum Soi 8, Chiang Mai ' + long, price: '฿', rating: '4.7', time: '' },
  { name: 'Huen Phen', tag: 'Northern Thai', why: 'Classic northern dishes', address: '112 Ratchamanka Rd, Chiang Mai', price: '฿฿', rating: '4.5', time: '' },
  ...[3, 4, 5, 6].map(i => ({ name: 'Place ' + i + long, tag: 'Thai', why: long, address: long, price: '', rating: '', time: '' }))] };
let down = false;
const seen = [], prompts = [];
const timeout = () => { throw new DOMException('The operation was aborted due to timeout', 'TimeoutError') };
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url); seen.push(u);
  if (u.includes('api.anthropic.com')) {
    if (down) return timeout();
    prompts.push(JSON.parse(opts.body).messages[0].content);
    return Response.json({ id: 'm', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', stop_reason: 'tool_use', usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'tool_use', id: 't1', name: 'picks', input: PICKS }] });
  }
  if (down) return timeout();
  if (u.includes('photon.komoot.io/reverse')) return Response.json({ features: [{ properties: { district: 'ตำบลศรีภูมิ', city: 'Chiang Mai', countrycode: 'th' } }] });
  if (u.includes('photon.komoot.io/api')) return Response.json({ features: [{ geometry: { coordinates: [98.9833, 18.7953] }, properties: { name: 'Somewhere', city: 'Chiang Mai', countrycode: 'th' } }] });
  if (u.includes('nominatim')) return Response.json([{ name: 'Tha Phae Gate', display_name: 'Tha Phae Gate, ตำบลพระสิงห์, Chiang Mai, Thailand', lat: '18.7877', lon: '98.9932', address: { country_code: 'th' } }]);
  if (u.includes('routed-foot')) return Response.json({ routes: [{ distance: 840, duration: 672 }] });
  if (u.includes('project-osrm') || u.includes('routed-car')) return Response.json({ routes: [{ distance: 1300, duration: 150 }] });
  if (u.includes('open-meteo.com/v1/forecast')) return Response.json({ current: { temperature_2m: 30, apparent_temperature: 32, weather_code: 1, wind_speed_10m: 6, relative_humidity_2m: 50 }, daily: { time: ['2026-12-17'], temperature_2m_max: [30], temperature_2m_min: [19], weather_code: [3], precipitation_probability_max: [0] } });
  if (u.includes('open-meteo.com/v1/search')) return Response.json({});
  throw new Error('unexpected fetch ' + u);
};
const { runRegistered, registerTools } = await import('../tools.js');
await import('../life.js');
const { BOOKING_TOOLS } = await import('../bookings/index.js');
registerTools(BOOKING_TOOLS);
const { _test: geo } = await import('../bookings/geo.js');
const resultText = out => JSON.stringify(out).slice(0, 6000); // as brain.js caps it
const after = () => seen.length;

test('food nearby uses the live position, in English, and returns compact picks with coordinates', async () => {
  const out = await runRegistered('find_places', { what: 'a food spot', area: '', mode: 'picks' }, { sessionId: 's1', channel: 'web', where: CM });
  assert.ok(!out.error, out.error);
  assert.ok(seen.some(u => u.includes('reverse?lat=18.7883&lon=98.9853') && u.includes('lang=en')));
  assert.match(prompts.at(-1), /Area: Chiang Mai\./); // Thai-script district dropped, never London
  assert.equal(out.picks[1].name, 'Huen Phen');
  assert.ok(out.picks.every(p => p.lat != null && p.address));
  const { show, ...forBrain } = out; // runTool strips show before the result reaches the model
  const text = resultText(forBrain);
  assert.ok(text.length < 6000, 'result fits whole: ' + text.length);
  assert.doesNotThrow(() => JSON.parse(text));
});

test('directions to "the second one" goes from the user to that pick, with no new search', async () => {
  const i = after();
  const out = await runRegistered('directions', { to: 'the second one', by: '' }, { sessionId: 's1', channel: 'web', where: CM });
  assert.equal(out.to.name, 'Huen Phen');
  assert.deepEqual(out.walk, { km: 0.8, minutes: 11 });
  assert.match(out.maps_url, /origin=18.7883,98.9853&destination=18.7953,98.9833&travelmode=walking/);
  assert.ok(!seen.slice(i).some(u => /nominatim|photon/.test(u)), 'used the remembered coordinates');
  assert.equal(out.show.tool, 'booking_options');
  assert.ok(out.show.input.options.some(o => o.name === 'Grab'));
  const there = await runRegistered('directions', { to: 'there' }, { sessionId: 's1', where: CM });
  assert.equal(there.to.name, 'Khao Soi Khun Yai');
});

test('a Grab "there" from here: pickup is the live position, so the trip is timed', async () => {
  const r = await runRegistered('ride_options', { from: 'here', to: 'number 2', app: '' }, { sessionId: 's1', channel: 'web', where: CM });
  assert.equal(r.options[0].app, 'grab');
  assert.deepEqual(r.trip, { km: 1.3, minutes: 3 });
  assert.match(r.destination, /^Huen Phen/);
});

test('directions to a named place are looked up near the user and read in English', async () => {
  const out = await runRegistered('directions', { to: 'Tha Phae Gate', by: 'drive' }, { sessionId: 'other', where: CM });
  assert.ok(seen.some(u => u.includes('nominatim') && /viewbox=98\.685\d*,19\.088\d*,99\.285\d*,18\.488\d*&/.test(u)));
  assert.equal(out.to.address, 'Tha Phae Gate, Chiang Mai, Thailand');
  assert.equal(out.walk, null);
  assert.match(out.maps_url, /travelmode=driving/);
});

test('weather with no place is for where the user is', async () => {
  const w = await runRegistered('get_weather', { place: '' }, { where: CM });
  assert.equal(w.place, 'Chiang Mai');
  assert.ok(seen.some(u => u.includes('forecast?latitude=18.7883&longitude=98.9853')));
  const s = await runRegistered('get_weather', { place: 'Old City, Chiang Mai' }, { where: CM });
  assert.equal(s.now.temp_c, 30); // Open-Meteo doesn't know it: Photon finds it
});

test('with no location anywhere it asks where instead of guessing London', async () => {
  const out = await runRegistered('find_places', { what: 'pizza', area: '', mode: 'picks' }, { sessionId: 'n1', where: {} });
  assert.match(out.error, /where you are/);
  assert.ok(!prompts.some(p => /London/.test(p)));
  const w = await runRegistered('get_weather', { place: '' }, { where: {} });
  assert.match(w.error, /where you are/);
  const saved = new Map(geo.shown); geo.shown.clear(); // nothing was shown yet, so "there" means nothing
  const d = await runRegistered('directions', { to: '' }, { sessionId: 'n1', where: {} });
  for (const [k, v] of saved) geo.shown.set(k, v);
  assert.match(d.error, /Where to/);
});

test('without a location, directions still give a maps link that starts from the phone', async () => {
  const out = await runRegistered('directions', { to: '1' }, { sessionId: 's1', where: {} });
  assert.equal(out.to.name, 'Khao Soi Khun Yai');
  assert.ok(!out.maps_url.includes('origin='));
  assert.match(out.note, /location/);
});

test('upstream timeouts come back as short spoken reasons, never a throw', async () => {
  down = true;
  try {
    const f = await runRegistered('find_places', { what: 'noodles', area: 'Nimman', mode: 'picks' }, { sessionId: 't', where: CM });
    assert.match(f.error, /took too long|unavailable/);
    const d = await runRegistered('directions', { to: 'Wat Phra Singh' }, { sessionId: 't', where: CM });
    assert.ok(!d.error); assert.match(d.maps_url, /destination=Wat%20Phra%20Singh/); // map down: still a Google Maps link
    const r = await runRegistered('directions', { to: '2' }, { sessionId: 's1', where: CM }); // remembered pick: still useful
    assert.equal(r.walk, null);
    assert.match(r.maps_url, /destination=18.7953,98.9833/);
    const w = await runRegistered('get_weather', { place: '' }, { where: CM });
    assert.match(w.error, /weather service/);
    const ride = await runRegistered('ride_options', { from: 'here', to: 'Maya Mall', app: '' }, { where: CM });
    assert.match(ride.error, /did not answer in time/);
  } finally { down = false }
});

test('pick recall understands numbers and ordinals but not unrelated places', () => {
  geo.shown.set('r', { at: Date.now(), places: [{ n: 1, name: 'A Cafe' }, { n: 2, name: 'Bistro Two' }, { n: 3, name: 'Third Bar' }] });
  return import('../bookings/geo.js').then(({ recallPlace }) => {
    for (const [t, n] of [['2', 2], ['#3', 3], ['number two', 2], ['the second one', 2], ['first', 1], ['last', 3], ['there', 1], ['Bistro Two', 2]]) assert.equal(recallPlace('r', t)?.n, n, t);
    assert.equal(recallPlace('r', 'Chiang Mai Airport'), null);
  });
});

test('directions: an address the map cannot find still gives a Google Maps link, never an error', async () => {
  const { directionsTo } = await import('../life.js');
  const real = globalThis.fetch;
  globalThis.fetch = async u => { const s = String(u); if (/nominatim|photon/.test(s)) return Response.json(s.includes('photon') ? { features: [] } : []); return real(u) };
  try {
    const out = await directionsTo('Nowhere Café, 54/2 Imaginary Road, Chiang Mai', { sessionId: 'dx', where: { lat: 18.79, lon: 98.98 } });
    assert.ok(!out.error, out.error);
    assert.match(out.maps_url, /destination=Nowhere/);
  } finally { globalThis.fetch = real }
});
