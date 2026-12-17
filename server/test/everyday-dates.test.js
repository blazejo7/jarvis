import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';

const { parseWhen, nextOcc, guessKind, tickDates } = await import('../everyday/dates.js');
const { _resetFx } = await import('../everyday/spending.js');
const { getTool } = await import('../tools.js');
const { kv } = await import('../memory.js');
const T = s => Date.parse(s + 'T00:00:00Z');
const iso = ms => new Date(ms).toISOString().slice(0, 10);
const realFetch = globalThis.fetch;

test('parses spoken dates and rolls repeating dates forward', () => {
  const today = T('2026-12-17');
  assert.equal(parseWhen('5', today).dom, 5);
  assert.equal(iso(parseWhen('3 March', today).ms), '2026-03-03');
  assert.equal(iso(parseWhen('June 2029', today).ms), '2029-06-01');
  assert.equal(parseWhen('junk', today), null);
  assert.equal(iso(nextOcc({ date: '2026-12-05', repeat: 'monthly', dom: 5 }, today)), '2027-01-05');
  assert.equal(iso(nextOcc({ date: '2026-12-31', repeat: 'monthly', dom: 31 }, T('2027-02-02'))), '2027-02-28');
  assert.equal(iso(nextOcc({ date: '1960-03-03', repeat: 'yearly' }, today)), '2027-03-03');
  assert.equal(iso(nextOcc({ date: '2026-12-11', repeat: 'weekly' }, today)), '2026-12-18');
  assert.equal(guessKind("Mum's birthday"), 'birthday');
  assert.equal(guessKind('Car insurance'), 'renewal');
  assert.equal(guessKind('Netflix', 10.99), 'bill');
});

test('date_add saves bills and birthdays with reminders; upcoming totals subscriptions in GBP', async () => {
  _resetFx(); kv.set('fx:GBP', null);
  globalThis.fetch = async url => { assert.match(String(url), /open\.er-api\.com/); return { ok: true, json: async () => ({ result: 'success', rates: { USD: 1.25, THB: 44 } }) } };
  try {
    const a = await getTool('date_add').run({ what: 'Netflix', date: '5', amount: 10.99, currency: 'GBP' });
    assert.equal(a.date.repeat, 'monthly'); assert.equal(a.date.kind, 'bill'); assert.equal(a.date.remind_days_before, 3);
    assert.match(a.say, /Netflix £10\.99 on the 5th every month/);
    assert.equal(a.show.input.type, 'dates');
    await getTool('date_add').run({ what: 'ChatGPT', date: '20', amount: 25, currency: 'USD' });
    const b = await getTool('date_add').run({ what: "Mum's birthday", date: '3 March' });
    assert.equal(b.date.repeat, 'yearly'); assert.equal(b.date.remind_days_before, 7);
    await getTool('date_add').run({ what: 'Netflix', date: '6', amount: 12.99 }); // update, not duplicate
    assert.equal(kv.get('dates').filter(e => e.what === 'Netflix').length, 1);
    const alarms = kv.get('alarms') || [];
    assert.ok(alarms.length >= 2 && alarms.length <= 3, 'one alarm per date');
    const up = await getTool('dates_upcoming').run({ days: 400 });
    assert.equal(up.monthly_total_gbp, 32.99); // 12.99 + 25 USD / 1.25
    assert.equal(up.items[0].days <= up.items.at(-1).days, true);
    assert.match(up.say, /about £32\.99 a month/);
    const bills = await getTool('dates_upcoming').run({ days: 400, kind: 'bill' });
    assert.ok(bills.items.every(i => i.kind === 'bill'));
    assert.equal(await tickDates(), 0); // already armed: nothing piles up
  } finally { globalThis.fetch = realFetch }
});

test('date_remove forgets a date and cancels its alarm; failure paths', async () => {
  const before = (kv.get('alarms') || []).length;
  const r = await getTool('date_remove').run({ what: 'netflix' });
  assert.deepEqual(r.removed, ['Netflix']);
  assert.equal((kv.get('alarms') || []).length, before - 1);
  assert.ok((await getTool('date_remove').run({ what: 'Disney' })).error);
  assert.ok((await getTool('date_add').run({ what: 'Thing', date: 'whenever' })).error);
  assert.ok((await getTool('date_add').run({ date: '5' })).error);
});
