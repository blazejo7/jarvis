import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-biz-'));
process.env.JARVIS_TOKEN = 'test-token-biz';
process.env.TZ = 'Europe/London';
const biz = await import('../business.js');
const accounts = await import('../integrations/accounts.js');
const { runRegistered } = await import('../tools.js');

const NOW = Date.parse('2026-12-16T15:00:00Z');

test('demo data fills every section and is stable within a day', async () => {
  const d = await biz.gather({ fresh: true, now: NOW });
  assert.equal(d.demo, true);
  assert.equal(d.sales.daily.length, 30);
  assert.equal(d.signups.daily.length, 30);
  assert.ok(d.sales.last30 > 0 && d.sales.orders30 > 0);
  assert.ok(d.invoices.items.length > 0 && d.invoices.overdueCount > 0);
  assert.ok(d.sales.recent.every(o => o.at <= new Date(NOW).toISOString()), 'no orders from the future');
  const again = biz.demoSales(NOW + 3600e3);
  assert.equal(again.daily[0].v, d.sales.daily[0].v);
});

test('lastDays gives 30 consecutive local days ending today', () => {
  const k = biz.lastDays(30, NOW);
  assert.equal(k.length, 30);
  assert.equal(k.at(-1), '2026-12-16');
  assert.equal(k[0], '2026-11-17');
});

test('live Shopify sales are bucketed by day and unpaid orders become invoices', async () => {
  accounts.save({ type: 'shopify', shop: 'steel-and-sap.myshopify.com', token: 'shpat_x' });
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
    assert.equal(d.sales.demo, false);
    assert.equal(d.sales.today, 500);
    assert.equal(d.sales.last30, 800);
    assert.equal(d.sales.prev30, 400);
    assert.equal(d.sales.delta, 100);
    assert.equal(d.invoices.demo, false);
    assert.equal(d.invoices.items[0].who, 'Acme');
    assert.equal(d.invoices.items[0].daysOverdue, 15);
    assert.equal(d.signups.demo, true, 'no database connected yet');
    assert.match(biz.headline(d), /£500 today from 1 order/);

    const out = await runRegistered('business_dashboard', {});
    assert.equal(out.show.input.type, 'business');
    assert.match(out.summary, /Steel and Sap/);
  } finally { global.fetch = real }
});

test('a broken Shopify connection keeps the last live figures, else demo data, and reports the error', async () => {
  const real = global.fetch;
  global.fetch = async () => new Response('nope', { status: 401 });
  try {
    const stale = await biz.gather({ fresh: true, now: NOW });
    assert.equal(stale.sales.demo, false);
    assert.equal(stale.sales.stale, true);
    biz._clearCache();
    const d = await biz.gather({ fresh: true, now: NOW });
    assert.equal(d.sales.demo, true);
    assert.ok(d.errors.some(e => /Shopify 401: the access token was rejected/.test(e)), d.errors.join());
  } finally { global.fetch = real }
});
