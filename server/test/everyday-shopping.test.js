import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.ANTHROPIC_API_KEY = 'sk-ant-test';
let offers = [
  { store: 'Power Buy', price: 17990, currency: 'THB', region: 'Thailand', url: 'https://powerbuy.co.th/ps5', note: 'Slim disc', in_stock: true },
  { store: 'Argos', price: 479.99, currency: 'GBP', region: 'UK', url: 'https://argos.co.uk/ps5', note: '', in_stock: true },
  { store: 'Amazon UK', price: 449, currency: 'GBP', region: 'UK', url: 'https://amazon.co.uk/ps5', note: '', in_stock: false },
];
const asked = [];
globalThis.fetch = async (url, opts) => {
  const u = String(url);
  if (u.includes('open.er-api.com')) return Response.json({ result: 'success', rates: { GBP: 1, THB: 44, USD: 1.27 } });
  if (u.includes('api.anthropic.com')) {
    asked.push(JSON.parse(opts.body));
    return Response.json({ id: 'm', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', stop_reason: 'tool_use', usage: { input_tokens: 1, output_tokens: 1 },
      content: [{ type: 'tool_use', id: 't1', name: 'offers', input: { product: 'PlayStation 5 Slim', say: 'Power Buy has it for 17,990 baht.', offers } }] });
  }
  throw new Error('unexpected fetch ' + u);
};
const { getTool } = await import('../tools.js');
const { localCurrency } = await import('../everyday/shopping.js');

test('price_check converts offers, sorts cheapest first and gives a verdict', async () => {
  const out = await getTool('price_check').run({ product: 'PS5', where: 'UK or Thailand' }, { where: { tz: 'Asia/Bangkok', city: 'Chiang Mai' } });
  const v = out.show.input;
  assert.equal(v.type, 'prices');
  assert.equal(v.local, 'THB');
  assert.equal(v.offers[0].store, 'Power Buy'); // 17990 / 44 = £408.86
  assert.equal(v.offers[0].gbp, 408.86);
  assert.equal(v.offers[1].local, 449 * 44);
  assert.equal(v.cheapest, 1);
  assert.equal(v.verdict, 'Thailand is £40 cheaper');
  assert.equal(v.offers.find(o => o.store === 'Amazon UK').in_stock, false);
  assert.match(asked.at(-1).messages[0].content, /UK or Thailand/);
  assert.equal(localCurrency('Europe/London'), 'GBP');
});

test('no offers found is an error, not a throw', async () => {
  offers = [];
  const out = await getTool('price_check').run({ product: 'unobtainium', where: 'UK' }, {});
  assert.match(out.error, /couldn't find/);
});
