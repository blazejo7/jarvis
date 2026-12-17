import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { envAccounts, all, find } from '../integrations/accounts.js';

test('Railway Variables become accounts', () => {
  const a = envAccounts({ SHOPIFY_STORE: 'steel-and-sap', SHOPIFY_ADMIN_TOKEN: 'shpat_x', SHOPIFY_LABEL: 'Steel and Sap', RAILWAY_API_TOKEN: 'r', VERCEL_TOKEN: 'v', BYLO_DATABASE_URL: 'postgresql://u:p@db.supabase.co/postgres', DATABASE_URL: 'postgres://ignored', OTHER_DATABASE_URL: 'nope' });
  assert.deepEqual(a.map(x => x.id), ['env-shopify', 'env-railway', 'env-vercel', 'env-bylo']);
  assert.equal(a[0].shop, 'steel-and-sap.myshopify.com');
  assert.equal(a[0].label, 'Steel and Sap');
  assert.equal(a[3].label, 'Bylo');
});

test('all() and find() see env accounts', () => {
  process.env.SHOPIFY_STORE = 'https://shop-two.myshopify.com/admin'; process.env.SHOPIFY_ADMIN_TOKEN = 't';
  assert.equal(all('shopify').at(-1).shop, 'shop-two.myshopify.com');
  assert.equal(find('shopify').token, 't');
  delete process.env.SHOPIFY_STORE; delete process.env.SHOPIFY_ADMIN_TOKEN;
});
