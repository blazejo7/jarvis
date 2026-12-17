import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';

let geo = 0;
globalThis.fetch = async url => {
  const u = String(url);
  if (u.includes('geocoding-api')) { geo++; return Response.json(u.includes('Reykjavik') ? { results: [{ name: 'Reykjavik', country: 'Iceland', timezone: 'Atlantic/Reykjavik' }] } : {}) }
  throw new Error('unexpected fetch ' + u);
};
const { zoneOf, windows, plan, kindOf, statusAt } = await import('../everyday/callplan.js');
const { getTool } = await import('../tools.js');
// Wed 17 Dec 2026 08:00 UTC = 15:00 Chiang Mai, 08:00 London, 09:00 Warsaw, 03:00 New York.
const NOW = Date.parse('2026-12-17T08:00:00Z');

test('zones come from the table instantly, the geocoder only on a miss', async () => {
  assert.equal((await zoneOf('UK')).tz, 'Europe/London');
  assert.equal((await zoneOf('Kraków')).tz, 'Europe/Warsaw');
  assert.equal((await zoneOf('Dave in London')).tz, 'Europe/London');
  assert.equal((await zoneOf('Asia/Tokyo')).tz, 'Asia/Tokyo');
  assert.equal(geo, 0);
  assert.equal((await zoneOf('Reykjavik')).tz, 'Atlantic/Reykjavik');
  assert.equal(await zoneOf('Nowhere Xyz'), null);
});

test('accountant in the UK: business hours overlap with his evening', () => {
  assert.equal(kindOf('my accountant'), 'business');
  assert.equal(kindOf('mum'), 'personal');
  const p = plan({ who: 'my accountant', theirTz: 'Europe/London', theirName: 'UK', myTz: 'Asia/Bangkok', myCity: 'Chiang Mai' }, NOW);
  assert.equal(p.kind, 'business');
  assert.equal(p.diff_hours, -7);
  assert.equal(p.status.key, 'early'); // 8am there
  const today = p.windows.filter(w => w.day === 'today');
  assert.equal(today[0].mine, '4 to 10pm'); // 9am-3pm London, until he stops at 10pm
  assert.equal(today[0].theirs, '9am to 3pm');
  assert.match(p.say, /8am for your accountant in the UK/);
  assert.match(p.say, /4 to 10pm your time/);
  // Friday -> the next working day is Monday, not the weekend
  const fri = plan({ who: 'supplier', theirTz: 'Europe/Warsaw', myTz: 'Asia/Bangkok' }, Date.parse('2026-12-18T16:00:00Z'));
  assert.equal(fri.windows[0].day, 'Monday');
});

test('mum at 3am in New York is asleep; now-windows say so', () => {
  assert.equal(statusAt('America/New_York', 'personal', NOW).key, 'asleep');
  const p = plan({ who: 'the supplier', theirTz: 'Europe/Warsaw', theirName: 'Poland', myTz: 'Asia/Bangkok' }, NOW);
  assert.ok(p.windows[0].now);
  assert.match(p.say, /Now's good/);
  const w = windows('Asia/Bangkok', 'Asia/Bangkok', 'personal', NOW, 24);
  assert.ok(w.length >= 1);
});

test('the tool opens the panel instantly, remembers where people are, and errors in words', async () => {
  const t = Date.now();
  const out = await getTool('call_planner').run({ who: 'mum', place_or_tz: 'Gdansk' }, { where: { tz: 'Asia/Bangkok', city: 'Chiang Mai' } });
  assert.ok(Date.now() - t < 150, 'pure computation');
  assert.equal(out.show.input.type, 'callplan');
  assert.equal(out.show.input.them.tz, 'Europe/Warsaw');
  assert.equal(out.show.input.me.label, 'Chiang Mai');
  assert.ok(!/sir/i.test(out.say));
  const again = await getTool('call_planner').run({ who: 'mum' }, { where: { tz: 'Asia/Bangkok' } });
  assert.equal(again.show.input.them.tz, 'Europe/Warsaw');
  assert.ok((await getTool('call_planner').run({ who: 'Bob' }, {})).error);
  assert.ok((await getTool('call_planner').run({ who: 'Bob', place_or_tz: 'Nowhere Xyz' }, {})).error);
});
