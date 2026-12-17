import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';

const { normMetric } = await import('../everyday/tracker.js');
const { getTool } = await import('../tools.js');
const { kv } = await import('../memory.js');
const D = n => new Date(Date.now() - n * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });

test('metric names are normalised', () => {
  assert.equal(normMetric('kg'), 'weight');
  assert.equal(normMetric('I weigh'), 'weight');
  assert.equal(normMetric('Runs'), 'run');
  assert.equal(normMetric('coffees'), 'coffee');
  assert.equal(normMetric('push-ups'), 'push up');
  assert.equal(normMetric('glasses'), 'glass');
});

test('weight: log, deltas, goal and panel', async () => {
  kv.set('here', { tz: 'Asia/Bangkok' });
  for (const [n, v] of [[20, 84.1], [10, 83.2], [3, 82.8]]) await getTool('track_log').run({ metric: 'weight', value: v, unit: 'kg', date: D(n) });
  const r = await getTool('track_log').run({ metric: 'kilos', value: 82.4 });
  assert.match(r.say, /82\.4 kilos, down 0\.4 kilos since last time/);
  assert.equal(r.show.input.type, 'tracker');
  const g = await getTool('track_goal').run({ metric: 'weight', target: 78 });
  assert.match(g.say, /4\.4 kilos to go/);
  const s = await getTool('track_show').run({ metric: 'weight', period: 'month' });
  assert.equal(s.stats.delta_start, -1.7);
  assert.equal(s.stats.goal.direction, 'down');
  assert.equal(s.stats.goal.toward, true);
  assert.equal(s.show.input.series.length, 30);
  assert.equal(s.stats.series, undefined); // kept out of the brain's copy
  const lb = await getTool('track_log').run({ metric: 'weight', value: 180, unit: 'lb' });
  assert.equal(lb.logged.value, 81.65);
});

test('runs and water add up; overview; failure paths', async () => {
  await getTool('track_log').run({ metric: 'run', value: 5, unit: 'km' });
  const r = await getTool('track_log').run({ metric: 'runs', value: 3.1, unit: 'miles' });
  assert.match(r.say, /2 runs this month, 9\.99k in total/);
  await getTool('track_log').run({ metric: 'water', value: 500, unit: 'ml' });
  const w = await getTool('track_log').run({ metric: 'water', value: 1.5, unit: 'litres' });
  assert.match(w.say, /2 litres today/);
  const all = await getTool('track_show').run({});
  assert.equal(all.show.input.mode, 'overview');
  assert.deepEqual(new Set(all.show.input.metrics.map(m => m.metric)), new Set(['weight', 'run', 'water']));
  assert.ok((await getTool('track_show').run({ metric: 'cigarettes' })).error);
  assert.ok((await getTool('track_log').run({ metric: 'weight' })).error);
  assert.ok((await getTool('track_goal').run({ metric: 'weight' })).error);
});
