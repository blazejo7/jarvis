import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';

let fxCalls = 0, fxDown = false;
globalThis.fetch = async url => {
  const u = String(url);
  if (u.startsWith('https://open.er-api.com/v6/latest/GBP')) { fxCalls++; if (fxDown) return new Response('down', { status: 503 }); return Response.json({ result: 'success', base_code: 'GBP', rates: { GBP: 1, THB: 45, USD: 1.25, EUR: 1.2 } }) }
  throw new Error('unexpected fetch ' + u);
};
const { getTool } = await import('../tools.js');
const { currencyFor, normCurrency, guessCategory, _resetFx } = await import('../everyday/spending.js');
const { kv } = await import('../memory.js');
const BKK = { where: { tz: 'Asia/Bangkok' } }, LDN = { where: { tz: 'Europe/London' } };

test('currency follows location, words map to codes, categories are guessed', () => {
  assert.equal(currencyFor('Asia/Bangkok'), 'THB');
  assert.equal(currencyFor('Europe/London'), 'GBP');
  assert.equal(currencyFor('Europe/Paris'), 'EUR');
  assert.equal(normCurrency('baht'), 'THB');
  assert.equal(normCurrency('quid'), 'GBP');
  assert.equal(normCurrency('', 'Asia/Bangkok'), 'THB');
  assert.equal(guessCategory('lunch'), 'food');
  assert.equal(guessCategory('fuel'), 'transport');
  assert.equal(guessCategory('a mystery'), 'other');
});

test('log in baht where he is, converted to GBP, summary panel and undo', async () => {
  let out = await getTool('log_spend').run({ amount: 450, what: 'lunch' }, BKK);
  assert.equal(out.logged.currency, 'THB');
  assert.equal(out.logged.gbp, 10);
  assert.equal(out.logged.category, 'food');
  assert.match(out.say, /450 baht on lunch, about £10/);
  assert.equal(out.show.type, 'spending');
  out = await getTool('log_spend').run({ amount: 60, currency: 'GBP', what: 'fuel' }, BKK);
  assert.equal(out.logged.gbp, 60);
  assert.equal(out.today_gbp, 70);
  assert.equal(fxCalls, 1); // cached
  const sum = await getTool('spending_summary').run({ period: 'week' }, BKK);
  assert.equal(sum.total_gbp, 70);
  assert.equal(sum.show.local.currency, 'THB');
  assert.equal(sum.show.local.amount, 3150);
  assert.deepEqual(sum.show.cats.map(c => c.name), ['transport', 'food']);
  assert.ok(sum.show.bars.some(b => b.now && b.gbp === 70));
  const food = await getTool('spending_summary').run({ period: 'month', category: 'food' }, LDN);
  assert.equal(food.total_gbp, 10);
  assert.equal(food.show.local, null);
  const undo = await getTool('undo_spend').run({}, BKK);
  assert.match(undo.say, /Deleted £60 on fuel/);
  assert.equal((await getTool('spending_summary').run({ period: 'today' }, BKK)).total_gbp, 10);
});

test('bad amounts are refused; FX outage falls back to cached rates', async () => {
  assert.ok((await getTool('log_spend').run({ amount: 0, what: 'x' }, BKK)).error);
  fxDown = true; _resetFx();
  kv.set('fx:GBP', { at: 0, rates: { GBP: 1, USD: 1.25 } }); // stale beats nothing
  let out = await getTool('log_spend').run({ amount: 2.5, currency: 'USD', what: 'coffee' }, BKK);
  assert.equal(out.logged.gbp, 2);
  _resetFx(); kv.set('fx:GBP', null); // no rates at all: still logged, just not converted
  out = await getTool('log_spend').run({ amount: 100, what: 'water' }, BKK);
  assert.equal(out.logged.gbp, null);
  assert.ok(out.note);
});
