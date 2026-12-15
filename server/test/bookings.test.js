import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-book-'));
process.env.JARVIS_TOKEN = 'test-token-bookings';
process.env.DUFFEL_ACCESS_TOKEN = 'duffel_test_abc';
process.env.BOOKING_MAX_AMOUNT = '900';

// Fake network: Nominatim, OSRM and Duffel.
let duffelPrice = '120.00';
const calls = [];
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url); calls.push({ u, opts });
  const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
  if (u.includes('nominatim')) {
    const q = decodeURIComponent(new URL(u).searchParams.get('q'));
    if (q.startsWith('Nowhere')) return json([]);
    const bkk = /bangkok|sukhumvit|suvarnabhumi/i.test(q);
    return json([{ name: q.split(',')[0], display_name: q + (bkk ? ', Bangkok, Thailand' : ', London, UK'), lat: bkk ? '13.74' : '51.50', lon: bkk ? '100.56' : '-0.12', address: { country_code: bkk ? 'th' : 'gb' }, extratags: { phone: '+44 20 7123 4567' } }]);
  }
  if (u.includes('project-osrm')) return json({ routes: [{ distance: 12345, duration: 1500 }] });
  if (u.includes('/air/offer_requests')) return json({ data: { passengers: [{ id: 'pas_1' }], offers: [
    { id: 'off_2', total_amount: '999.00', total_currency: 'GBP', owner: { name: 'Pricey Air' }, slices: [{ origin: { iata_code: 'LHR' }, destination: { iata_code: 'BKK' }, segments: [{ departing_at: '2026-12-20T09:00:00', arriving_at: '2026-12-21T05:00:00' }] }] },
    { id: 'off_1', total_amount: '120.00', total_currency: 'GBP', owner: { name: 'Thai' }, slices: [{ origin: { iata_code: 'LHR' }, destination: { iata_code: 'BKK' }, segments: [{ departing_at: '2026-12-20T21:30:00', arriving_at: '2026-12-21T15:00:00' }] }] },
  ] } });
  if (u.includes('/air/offers/')) return json({ data: { id: u.split('/').pop(), total_amount: u.endsWith('off_2') ? '999.00' : duffelPrice, total_currency: 'GBP' } });
  if (u.includes('/air/orders')) return json({ data: { id: 'ord_1', booking_reference: 'ABC123', total_amount: JSON.parse(opts.body).data.payments[0].amount, total_currency: 'GBP' } });
  throw new Error('unexpected fetch ' + u);
};

const { rideLink } = await import('../bookings/rides.js');
const { BOOKING_TOOLS } = await import('../bookings/index.js');
const { registerTools, runRegistered } = await import('../tools.js');
const { answerPending } = await import('../approvals.js');
const vault = await import('../vault.js');
registerTools(BOOKING_TOOLS);
const ctx = { sessionId: 't1', channel: 'web' };

test('Uber link uses the documented universal link with JSON locations', () => {
  const l = rideLink('uber', null, { lat: 51.5, lng: -0.12, name: 'Big Ben', address: 'Westminster' });
  assert.ok(l.url.startsWith('https://m.uber.com/looking?'));
  const drop = JSON.parse(new URL(l.url).searchParams.get('drop[0]'));
  assert.deepEqual([drop.latitude, drop.longitude, drop.addressLine1], [51.5, -0.12, 'Big Ben']);
  assert.equal(new URL(l.url).searchParams.get('pickup'), null);
});

test('ride options pick Grab and Bolt in Bangkok, with route and a display card', async () => {
  const r = await runRegistered('ride_options', { from: 'Sukhumvit Soi 11', to: 'Suvarnabhumi Airport', app: '' }, ctx);
  assert.deepEqual(r.options.map(o => o.app), ['grab', 'bolt']);
  assert.deepEqual(r.trip, { km: 12.3, minutes: 25 });
  assert.equal(r.show.tool, 'booking_options');
});

test('ride options in London offer Uber first and accept "here" as pickup', async () => {
  const r = await runRegistered('ride_options', { from: 'here', to: 'Tower Bridge', app: '' }, ctx);
  assert.equal(r.options[0].app, 'uber');
  assert.equal(r.trip, null);
  assert.equal(r.pickup, 'your current location');
});

test('unknown places give a clear error', async () => {
  const r = await runRegistered('ride_options', { from: 'here', to: 'Nowhere at all', app: '' }, ctx);
  assert.match(r.error, /couldn't find/);
});

test('flight search returns cheapest first as stored quotes, without internal ids', async () => {
  const r = await runRegistered('flight_search', { from: 'lhr', to: 'bkk', date: '2026-12-20', return_date: '', adults: 1, cabin: 'economy' }, ctx);
  assert.equal(r.bookable[0].amount, 120);
  assert.match(r.bookable[0].id, /^q_/);
  assert.equal(r.bookable[0].data, undefined);
  assert.equal(r.test_mode, true);
});

async function quote(i = 0) {
  const r = await runRegistered('flight_search', { from: 'LHR', to: 'BKK', date: '2026-12-20', return_date: '', adults: 1, cabin: 'economy' }, ctx);
  return r.bookable[i].id;
}

test('booking needs the user\'s yes, and the read-back carries the real price', async () => {
  vault.set('bookings:traveller', { given_name: 'Tony', family_name: 'Stark', born_on: '1980-07-24', gender: 'm', title: 'mr', email: 't@example.com', phone_number: '+447700900000' });
  const id = await quote();
  const before = calls.length;
  const p = await runRegistered('booking_confirm', { quote_id: id }, ctx);
  assert.equal(p.pending, true);
  assert.match(p.say, /120\.00 GBP/);
  assert.match(p.say, /test mode/);
  assert.equal(calls.slice(before).filter(c => c.u.includes('/air/orders')).length, 0, 'nothing booked before yes');
  const done = await answerPending('t1', 'yes please');
  assert.equal(done.done, true, JSON.stringify(done));
  assert.equal(done.result.reference, 'ABC123');
});

test('"no" cancels and nothing is ordered', async () => {
  const id = await quote();
  await runRegistered('booking_confirm', { quote_id: id }, ctx);
  const before = calls.length;
  const r = await answerPending('t1', 'no');
  assert.equal(r.cancelled, true);
  assert.equal(calls.slice(before).length, 0);
});

test('a price change stops the booking', async () => {
  const id = await quote();
  duffelPrice = '150.00';
  await runRegistered('booking_confirm', { quote_id: id }, ctx);
  const r = await answerPending('t1', 'yes');
  duffelPrice = '120.00';
  assert.equal(r.done, false);
  assert.match(r.error, /price changed/);
});

test('bookings over the limit are refused even after a yes', async () => {
  const id = await quote(1); // 999 GBP > 900 limit
  await runRegistered('booking_confirm', { quote_id: id }, ctx);
  const r = await answerPending('t1', 'yes');
  assert.equal(r.done, false);
  assert.match(r.error, /limit/);
});

test('made-up quote ids are rejected before any approval', async () => {
  await assert.rejects(runRegistered('booking_confirm', { quote_id: 'q_fake' }, ctx), /expired or does not exist/);
});

test('booking_status lists the confirmed booking', async () => {
  const r = await runRegistered('booking_status', {}, ctx);
  assert.ok(r.bookings.some(b => b.reference === 'ABC123' && b.status === 'booked'));
});
