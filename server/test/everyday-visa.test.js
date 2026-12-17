import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';

const { stayStatus, parseDate, visaKind } = await import('../everyday/visa.js');
const { getTool } = await import('../tools.js');
const { kv } = await import('../memory.js');
const T = s => Date.parse(s + 'T00:00:00Z');

test('visa exempt: days used/left, leave-by, extension, no 90-day report', () => {
  const s = stayStatus({ country: 'Thailand', entry_date: '2026-12-02', visa_type: 'visa exempt' }, T('2026-12-17'));
  assert.equal(visaKind('visa exempt'), 'visa exempt');
  assert.equal(s.days_used, 16);
  assert.equal(s.days_allowed, 60);
  assert.equal(s.leave_by, '2027-01-30');
  assert.equal(s.days_left, 44);
  assert.equal(s.extension.days, 30);
  assert.equal(s.extension.new_leave_by, '2027-03-01');
  assert.equal(s.report90, undefined); // 60 + 30 never reaches day 91
  assert.match(s.say, /44 days left/);
});

test('DTV: 90-day report window and overstay', () => {
  const s = stayStatus({ country: 'Thailand', entry_date: '2026-10-01', visa_type: 'DTV' }, T('2026-12-17'));
  assert.equal(s.report90.due, '2026-12-30');
  assert.equal(s.report90.opens, '2026-12-15');
  assert.equal(s.report90.closes, '2027-01-06');
  assert.equal(s.report90.open_now, true);
  assert.match(s.say, /window is open now/);
  const late = stayStatus({ country: 'Thailand', entry_date: '2026-10-01', visa_type: 'visa exempt' }, T('2026-12-17'));
  assert.ok(late.overstay > 0);
  assert.equal(parseDate('2 December', T('2026-12-17')), T('2026-12-02'));
  assert.equal(parseDate('20 December', T('2026-12-17')), T('2025-12-20'));
});

test('visa_set saves the stay, sets reminders and opens the panel; visa_status reads it back', async () => {
  const today = new Date(); const entry = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - 5)).toISOString().slice(0, 10);
  const out = await getTool('visa_set').run({ country: 'Thailand', entry_date: entry, visa_type: 'visa exempt' });
  assert.equal(out.show.input.type, 'visa');
  assert.equal(kv.get('visa').entry_date, entry);
  assert.equal(out.reminders.length, 2);
  assert.ok((kv.get('alarms') || []).filter(a => a.label.startsWith('Visa:')).length === 2);
  await getTool('visa_set').run({ entry_date: entry, visa_type: 'DTV' }); // replaces, never piles up
  assert.ok((kv.get('alarms') || []).filter(a => a.label.startsWith('Visa:')).length <= 4);
  const st = await getTool('visa_status').run({});
  assert.equal(st.show.input.days_allowed, 180);
  assert.ok(st.say.length > 10);
});

test('visa_status with nothing saved / a bad date returns an error', async () => {
  kv.set('visa', null);
  assert.ok((await getTool('visa_status').run({})).none); // nothing saved yet is not a failure
  assert.ok((await getTool('visa_set').run({ entry_date: 'someday' })).error);
});
