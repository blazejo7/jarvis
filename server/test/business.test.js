import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import pg from 'pg';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-biz-'));
process.env.JARVIS_TOKEN = 'test-token-biz';
process.env.TZ = 'Europe/London';
for (const k of Object.keys(process.env)) if (/^SHOPIFY_|DATABASE_URL|^SUPABASE_URL/.test(k)) delete process.env[k];
const biz = await import('../business.js');
const accounts = await import('../integrations/accounts.js');
const { runRegistered } = await import('../tools.js');

const NOW = Date.parse('2026-12-16T15:00:00Z');
const noBylo = (x, what) => assert.ok(!/bylo|\bBY-/i.test(JSON.stringify(x)), what + ' mentions Bylo: ' + JSON.stringify(x).match(/.{0,60}(bylo|BY-).{0,60}/i)?.[0]);

test('with nothing connected: demo sales only, no signups or invoices, nothing about Bylo', async () => {
  const d = await biz.gather({ fresh: true, now: NOW });
  assert.equal(d.demo, true);
  assert.equal(d.sales.demo, true);
  assert.equal(d.sales.daily.length, 30);
  assert.ok(d.sales.last30 > 0 && d.sales.orders30 > 0);
  assert.equal(d.signups, null);
  assert.equal(d.invoices, null, 'no invoice source, no made-up invoices');
  assert.ok(d.sales.recent.every(o => o.at <= new Date(NOW).toISOString()), 'no orders from the future');
  assert.equal(biz.demoSales(NOW + 3600e3).daily[0].v, d.sales.daily[0].v, 'demo is stable within a day');
  assert.equal(biz.demoSignups, undefined); assert.equal(biz.demoInvoices, undefined);
  noBylo(d, 'dashboard'); noBylo(biz.headline(d), 'headline');
  assert.match(biz.headline(d), /demo figures until Shopify is connected/);
});

test('lastDays gives 30 consecutive local days ending today', () => {
  const k = biz.lastDays(30, NOW);
  assert.equal(k.length, 30);
  assert.equal(k.at(-1), '2026-12-16');
  assert.equal(k[0], '2026-11-17');
});

test('live Shopify sales are bucketed by day, unpaid orders become invoices, and a non-Bylo database is not Bylo', async () => {
  accounts.save({ type: 'shopify', shop: 'steel-and-sap.myshopify.com', token: 'shpat_x' });
  accounts.save({ type: 'db', id: 'steelsap-db', label: 'Steelsap', url: 'postgres://u:p@localhost:1/x' });
  const real = global.fetch;
  global.fetch = async (url, opts) => {
    const body = JSON.parse(opts.body);
    if (/financial_status:pending/.test(body.query)) return new Response(JSON.stringify({ data: { orders: { nodes: [
      { name: '#9', createdAt: '2026-11-01T10:00:00Z', displayFinancialStatus: 'PENDING', cancelledAt: null, totalOutstandingSet: { shopMoney: { amount: '1200.00', currencyCode: 'GBP' } }, billingAddress: { company: 'Acme', name: 'A' }, paymentTerms: { overdue: true, paymentSchedules: { nodes: [{ dueAt: '2026-12-01T00:00:00Z' }] } } },
    ] } } }));
    return new Response(JSON.stringify({ data: { orders: { pageInfo: { hasNextPage: false }, nodes: [
      { name: '#1', createdAt: '2026-12-16T09:00:00Z', displayFinancialStatus: 'PAID', currentTotalPriceSet: { shopMoney: { amount: '500.00', currencyCode: 'GBP' } }, lineItems: { nodes: [{ title: 'Gate' }] }, shippingAddress: { city: 'Leeds', latitude: 53.8, longitude: -1.5 } },
      { name: '#2', createdAt: '2026-12-10T09:00:00Z', displayFinancialStatus: 'PAID', currentTotalPriceSet: { shopMoney: { amount: '300.00', currencyCode: 'GBP' } }, lineItems: { nodes: [] }, shippingAddress: null },
      { name: '#3', createdAt: '2026-10-25T09:00:00Z', displayFinancialStatus: 'PAID', currentTotalPriceSet: { shopMoney: { amount: '400.00', currencyCode: 'GBP' } }, lineItems: { nodes: [] }, shippingAddress: null },
    ] } } }));
  };
  try {
    const d = await biz.gather({ fresh: true, now: NOW });
    assert.deepEqual(d.errors, []);
    assert.equal(d.demo, false);
    assert.equal(d.sales.demo, false);
    assert.equal(d.sales.today, 500);
    assert.equal(d.sales.last30, 800);
    assert.equal(d.sales.prev30, 400);
    assert.equal(d.sales.delta, 100);
    assert.equal(d.invoices.demo, false);
    assert.equal(d.invoices.count, 1, 'only the real unpaid order');
    assert.equal(d.invoices.items[0].who, 'Acme');
    assert.equal(d.invoices.items[0].daysOverdue, 15);
    assert.equal(d.signups, null, 'no Bylo database connected');
    assert.match(biz.headline(d), /£500 today from 1 order/);
    assert.match(biz.headline(d), /Unpaid: 1 invoice worth £1,200, 1 overdue/);
    assert.ok(!/demo/i.test(biz.headline(d)));
    noBylo(d, 'dashboard');

    const out = await runRegistered('business_dashboard', {});
    assert.equal(out.show.input.type, 'business');
    assert.match(out.summary, /Steel and Sap/);
    assert.equal(out.demo_sales, undefined);
    assert.equal(out.top_unpaid[0].ref, '#9');
    noBylo(out, 'tool result');
  } finally { global.fetch = real }
});

test('a broken Shopify connection keeps the last live figures (stale), else says unavailable, never demo data', async () => {
  const real = global.fetch;
  global.fetch = async () => new Response('nope', { status: 401 });
  try {
    const stale = await biz.gather({ fresh: true, now: NOW });
    assert.equal(stale.sales.demo, false);
    assert.equal(stale.sales.stale, true);
    assert.equal(stale.sales.recent[0].name, '#1', 'the last live orders');
    assert.equal(stale.invoices.stale, true);
    assert.equal(stale.invoices.items[0].who, 'Acme');
    assert.match(biz.headline(stale), /last live figures/);
    biz._clearCache();
    const d = await biz.gather({ fresh: true, now: NOW });
    assert.equal(d.sales.unavailable, true);
    assert.ok(!d.sales.demo && d.sales.today === undefined, 'no made-up figures');
    assert.equal(d.invoices.unavailable, true);
    assert.equal(d.demo, false);
    assert.ok(d.errors.some(e => /Shopify 401: the access token was rejected/.test(e)), d.errors.join());
    assert.match(biz.headline(d), /Steel and Sap sales are unavailable right now\. Unpaid invoices are unavailable right now\./);
    const out = await runRegistered('business_dashboard', {});
    assert.ok(!/demo/i.test(out.summary) && out.demo_sales === undefined);
    noBylo(out, 'tool result');
  } finally { global.fetch = real; biz._clearCache() }
});

test('a database labelled Bylo brings back live signups, and unavailable (not demo) when it fails', async () => {
  const realConnect = pg.Pool.prototype.connect, real = global.fetch;
  let down = false;
  const day = biz.lastDays(30, NOW);
  pg.Pool.prototype.connect = async function () {
    if (down) throw new Error('connection refused');
    return { release() {}, query: async sql => (/group by 1/.test(sql) ? { rows: [{ d: day.at(-1), n: 3 }, { d: day.at(-2), n: 5 }, { d: day.at(-10), n: 4 }] } : /count\(\*\)::int as n from/.test(sql) ? { rows: [{ n: 250 }] } : { rows: [] }) };
  };
  global.fetch = async () => new Response('nope', { status: 401 });
  accounts.save({ type: 'db', id: 'bylo-db', label: 'Bylo', url: 'postgres://u:p@localhost:1/bylo' });
  try {
    const d = await biz.gather({ fresh: true, now: NOW });
    assert.equal(d.signups.demo, false);
    assert.equal(d.signups.today, 3);
    assert.equal(d.signups.week, 8);
    assert.equal(d.signups.total, 250);
    assert.match(d.signups.source, /Supabase · Bylo · auth\.users/);
    assert.match(biz.headline(d), /Bylo: 8 signups this week.*, 3 today/);
    biz._clearCache(); down = true;
    const u = await biz.gather({ fresh: true, now: NOW });
    assert.equal(u.signups.unavailable, true);
    assert.equal(u.signups.week, undefined);
    assert.match(biz.headline(u), /Bylo signups are unavailable right now/);
  } finally { pg.Pool.prototype.connect = realConnect; global.fetch = real; accounts.remove('bylo-db'); biz._clearCache() }
});

test('invoice emails: amount, currency and due date are read when stated', async () => {
  const { billFacts } = await import('../business.js');
  assert.deepEqual(billFacts('Invoice INV-0017 from SheCounts Accountancy for £1,075.00 is due 24 December'), { amount: 1075, currency: 'GBP', due: '24 December' });
  assert.deepEqual(billFacts('Reminder: 250.50 EUR overdue'), { amount: 250.5, currency: 'EUR', overdue: true });
  assert.deepEqual(billFacts('Your invoice is ready'), {});
});
