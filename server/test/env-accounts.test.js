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

test('Shopify client ID + secret from another project get a token by client credentials, cached', async () => {
  const { shopifyToken } = await import('../integrations/accounts.js');
  const [acc] = envAccounts({ SHOPIFY_STORE_DOMAIN: 'steel-and-sap.myshopify.com', SHOPIFY_CLIENT_ID: 'cid', SHOPIFY_CLIENT_SECRET: 'csec' });
  assert.equal(acc.client_id, 'cid'); assert.equal(acc.token, undefined);
  const real = globalThis.fetch; let calls = 0, body;
  globalThis.fetch = async (url, opts) => { calls++; assert.equal(String(url), 'https://steel-and-sap.myshopify.com/admin/oauth/access_token'); body = String(opts.body); return new Response(JSON.stringify({ access_token: 'shpat_new', scope: 'read_orders', expires_in: 86399 })) };
  try {
    assert.equal(await shopifyToken(acc), 'shpat_new');
    assert.equal(await shopifyToken(acc), 'shpat_new');
    assert.equal(calls, 1);
    assert.match(body, /grant_type=client_credentials/); assert.match(body, /client_secret=csec/);
  } finally { globalThis.fetch = real }
});

test('SUPABASE_URL_<NAME> pooler URIs become databases; Bylo is found by name', () => {
  const a = envAccounts({ SUPABASE_URL_STEELSAP: 'postgresql://postgres.x:p@aws-0-eu-west-2.pooler.supabase.com:5432/postgres', SUPABASE_URL_BYLO: 'postgresql://postgres.y:p@aws-0-eu-west-2.pooler.supabase.com:5432/postgres', SUPABASE_URL: 'https://x.supabase.co' });
  assert.deepEqual(a.map(x => [x.id, x.label]), [['env-steelsap', 'Steelsap'], ['env-bylo', 'Bylo']]);
});
