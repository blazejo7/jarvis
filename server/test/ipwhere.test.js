import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillWhere, ipGeo } from '../ipwhere.js';

const cm = { lat: 18.79, lon: 98.98, tz: 'Asia/Bangkok', city: 'Chiang Mai', cc: 'TH' };

test('no device position: the IP fills position, city and the real time zone (not the London clock)', () => {
  const w = fillWhere({ tz: 'Europe/London' }, cm);
  assert.equal(w.tz, 'Asia/Bangkok'); assert.equal(w.city, 'Chiang Mai'); assert.equal(w.approx, true); assert.equal(w.lat, 18.79);
});
test('GPS position wins; the IP zone replaces the clock zone when they are in the same place', () => {
  const w = fillWhere({ lat: 18.80, lon: 98.99, tz: 'Europe/London' }, cm);
  assert.equal(w.lat, 18.80); assert.equal(w.tz, 'Asia/Bangkok'); assert.ok(!w.approx);
});
test('IP far from the GPS (VPN): the device report is left alone', () => {
  const w = fillWhere({ lat: 51.5, lon: -0.12, tz: 'Europe/London' }, cm);
  assert.equal(w.tz, 'Europe/London');
});
test('private IPs and lookup failures change nothing', async () => {
  assert.equal(await ipGeo('10.0.0.1'), null);
  assert.equal(await ipGeo('203.0.113.9', async () => { throw new Error('down') }), null);
  assert.deepEqual(fillWhere({ tz: 'Asia/Bangkok' }, null), { tz: 'Asia/Bangkok' });
});
