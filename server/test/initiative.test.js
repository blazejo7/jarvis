import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup.js';
const ini = await import('../initiative.js');
const { kv } = await import('../memory.js');

test('nextFire respects weekdays and time zone', () => {
  process.env.TZ = 'Europe/London';
  const fri = Date.UTC(2026, 11, 18, 12, 0); // Friday 18 Dec 2026, noon London
  assert.equal(new Date(ini.nextFire({ time: '07:00', repeat: 'weekdays' }, fri)).toISOString(), '2026-12-21T07:00:00.000Z'); // Monday
  assert.equal(new Date(ini.nextFire({ time: '07:00', repeat: 'weekends' }, fri)).toISOString(), '2026-12-19T07:00:00.000Z');
  process.env.TZ = 'Asia/Bangkok';
  assert.equal(new Date(ini.nextFire({ time: '07:00', repeat: 'daily' }, fri)).toISOString(), '2026-12-19T00:00:00.000Z');
  assert.equal(ini.nextFire({ time: '07:00', date: '2020-01-01' }), null);
});

test('alarm rings, escalates and stops', async () => {
  kv.set('alarms', []);
  const r = ini.addAlarm({ time: '06:30', repeat: 'daily', label: 'gym' });
  assert.ok(r.set);
  kv.set('alarms', kv.get('alarms').map(a => ({ ...a, next: Date.now() - 1 })));
  ini.tickAlarms();
  assert.equal(ini.publicAlarms()[0].ringing, true);
  kv.set('alarms', kv.get('alarms').map(a => ({ ...a, ringing: Date.now() - 2 * 60000 })));
  ini.tickAlarms();
  assert.equal(kv.get('alarms')[0].stage, 1);
  const s = await ini.ackAlarm(r.id, 'snooze', 5);
  assert.ok(s.snoozed);
  const a = kv.get('alarms')[0];
  assert.ok(!a.ringing && a.next > Date.now() + 4 * 60000);
  kv.set('alarms', kv.get('alarms').map(x => ({ ...x, ringing: Date.now() })));
  const st = await ini.ackAlarm(r.id, 'stop');
  assert.ok(st.stopped);
  assert.ok(kv.get('alarms')[0].next > Date.now(), 'daily alarm re-armed for tomorrow');
  assert.deepEqual(ini.cancelAlarms('gym'), { cancelled: 1, left: 0 });
});

test('one-off alarm is removed after stopping', async () => {
  const r = ini.addAlarm({ time: '23:59' });
  kv.set('alarms', kv.get('alarms').map(a => ({ ...a, next: Date.now() - 1 })));
  ini.tickAlarms();
  await ini.ackAlarm(r.id, 'stop');
  ini.tickAlarms();
  assert.equal(ini.publicAlarms().length, 0);
});
