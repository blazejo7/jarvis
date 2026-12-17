import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.fetch = async url => { throw new Error('timers should not fetch: ' + url) };
const { getTool } = await import('../tools.js');
const { startTimer, timerControl, tickTimers } = await import('../everyday/timer.js');

test('start, status, add and cancel timers; every reply carries the shared panel', () => {
  const t0 = Date.now();
  let out = getTool('start_timer').run({ minutes: 8, label: 'pasta timer' });
  assert.equal(out.say, 'Pasta timer set for 8 minutes.');
  assert.equal(out.show.type, 'timer');
  assert.equal(out.show.ttl, 0);
  assert.ok(Math.abs(out.show.timers[0].end - (t0 + 8 * 60e3)) < 1000);
  out = getTool('start_timer').run({ minutes: 10 });
  assert.equal(out.say, '10 minute timer set for 10 minutes.');
  assert.equal(out.running, 2);
  out = getTool('timer_control').run({ action: 'status', label: 'pasta' });
  assert.match(out.say, /^(7|8) minutes.* left on the pasta timer\.$/);
  out = getTool('timer_control').run({ action: 'add', label: 'pasta', minutes: 5 });
  assert.match(out.say, /^Added 5 minutes\. 1[23] minutes.* left on the pasta timer\.$/);
  out = getTool('timer_control').run({ action: 'cancel', label: 'pasta' });
  assert.match(out.say, /Pasta timer cancelled\. 1 still running/);
  out = getTool('timer_control').run({ action: 'cancel' });
  assert.equal(out.show.timers.length, 0);
  assert.equal(getTool('timer_control').run({ action: 'status' }).say, 'No timers running.');
});

test('a finished timer is delivered once, urgently, and leaves the list', async () => {
  const now = Date.now();
  startTimer({ seconds: 30, label: 'eggs' }, now);
  startTimer({ minutes: 5, label: 'tea' }, now);
  const sent = [];
  assert.equal((await tickTimers(now + 10e3, async m => sent.push(m))).length, 0);
  const done = await tickTimers(now + 31e3, async m => sent.push(m));
  assert.equal(done.length, 1);
  assert.deepEqual(sent.map(m => [m.text, m.title, m.urgent]), [["Eggs timer's done", 'Timer', true]]);
  await tickTimers(now + 32e3, async m => sent.push(m));
  assert.equal(sent.length, 1);
  assert.deepEqual(timerControl({ action: 'status' }, now + 32e3).timers.map(t => t.label), ['tea']);
});

test('nonsense lengths are refused', () => {
  assert.ok(startTimer({}).error);
  assert.ok(startTimer({ minutes: 60 * 25 }).error);
});
