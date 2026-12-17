import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';

const hits = [];
let down = false;
globalThis.fetch = async url => {
  const u = String(url); hits.push(u);
  if (u.includes('open.er-api.com')) {
    if (down) return new Response('no', { status: 503 });
    const base = u.split('/').pop();
    return Response.json({ result: 'success', time_last_update_unix: 1765929600, rates: base === 'THB' ? { GBP: 0.0225, THB: 1 } : { THB: 44.4, GBP: 1 } });
  }
  if (u.includes('frankfurter')) {
    const m = u.match(/base=(\w+)&symbols=(\w+)/), rates = {};
    [43.1, 43.8, 44.9, 44.2, 44.0].forEach((r, i) => rates[`2026-12-0${i + 1}`] = { [m[2]]: m[1] === 'GBP' ? r : 1 / r });
    return Response.json({ base: m[1], rates });
  }
  throw new Error('unexpected fetch ' + u);
};
await import('../everyday/money.js');
const { getTool } = await import('../tools.js');
const run = (i, tz = 'Asia/Bangkok') => getTool('convert_money').run(i, { where: { tz } });

test('5000 baht in pounds: live rate, 30-day history, natural line, fx panel', async () => {
  const out = await run({ amount: 5000, from: 'baht', to: 'GBP' });
  assert.equal(out.from, 'THB'); assert.equal(out.to, 'GBP');
  assert.equal(out.result, 112.5);
  assert.match(out.say, /5,000 baht is about £112\.50/);
  const s = out.show.input;
  assert.equal(s.type, 'fx');
  assert.equal(s.history.length, 5);
  assert.ok(s.best && s.worst);
  assert.ok(hits.some(h => h.includes('frankfurter.dev/v1/') && h.includes('base=THB&symbols=GBP')));
});

test('defaults from where he is: in Thailand the rate is pounds to baht, cached for the hour', async () => {
  const n = hits.filter(h => h.includes('er-api.com/v6/latest/GBP')).length;
  const out = await run({});
  assert.equal(out.from, 'GBP'); assert.equal(out.to, 'THB');
  assert.match(out.say, /A pound gets you 44\.40 baht/);
  await run({ amount: 100, from: 'quid' });
  assert.equal(hits.filter(h => h.includes('er-api.com/v6/latest/GBP')).length, n + 1);
});

test('a rate outage is an error for the brain, not a throw', async () => {
  down = true;
  const out = await run({ amount: 10, from: 'EUR', to: 'THB' });
  assert.ok(out.error);
});
