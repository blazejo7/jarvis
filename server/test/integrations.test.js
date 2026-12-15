import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-'));
process.env.JARVIS_TOKEN = 'test-token-123';
const vault = await import('../vault.js');
const accounts = await import('../integrations/accounts.js');
const ops = await import('../integrations/ops.js');
const { registerTools, runRegistered } = await import('../tools.js');
const { answerPending, listPending } = await import('../approvals.js');
const { redact } = await import('../safety.js');

test('vault encrypts at rest and round-trips', () => {
  vault.set('x', { password: 'hunter2' });
  const raw = fs.readFileSync(path.join(process.env.DATA_DIR, 'vault.enc'), 'utf8');
  assert.ok(!raw.includes('hunter2'));
  vault._reset();
  assert.equal(vault.get('x').password, 'hunter2');
});

test('vault refuses to overwrite when the key changed', () => {
  vault._reset();
  process.env.JARVIS_TOKEN = 'other';
  assert.equal(vault.get('x'), undefined);
  assert.throws(() => vault.set('y', 1), /locked/);
  process.env.JARVIS_TOKEN = 'test-token-123';
  vault._reset();
  assert.equal(vault.get('x').password, 'hunter2');
});

test('accounts hide secrets and keep them on re-save', () => {
  const a = accounts.save({ type: 'db', label: 'Orders', url: 'postgresql://u:pw@db.supabase.co:5432/postgres' });
  assert.match(a.url, /u:••••@/);
  accounts.save({ type: 'shopify', shop: 'https://my-shop.myshopify.com/admin', token: 'shpat_abc' });
  const s = accounts.save({ type: 'shopify', shop: 'my-shop.myshopify.com', token: '••••', id: 'shopify-my-shop-myshopify-com' });
  assert.equal(s.token, '••••');
  assert.equal(accounts.find('shopify').token, 'shpat_abc');
  assert.throws(() => accounts.save({ type: 'shopify', shop: 'evil.com', token: 'x' }));
});

test('side effects wait for the user, and only "yes" runs them', async () => {
  let ran = 0;
  registerTools([{ name: 't_send', sideEffect: true, input_schema: {}, preview: () => ({ summary: 'send a test' }), run: async () => (++ran, { sent: true }) }]);
  const p = await runRegistered('t_send', {}, { sessionId: 's1', channel: 'web' });
  assert.equal(p.pending, true);
  assert.equal(p.say, 'Shall I send a test? Say yes to confirm.');
  assert.equal(ran, 0);
  assert.equal(await answerPending('s2', 'yes'), null); // other session can't approve
  const r = await answerPending('s1', 'yes please');
  assert.equal(r.done, true); assert.equal(ran, 1);
  await runRegistered('t_send', {}, { sessionId: 's1' });
  const n = await answerPending('s1', 'actually what is the weather');
  assert.equal(n.dropped, true); assert.equal(ran, 1);
  assert.equal(listPending().length, 0);
});

test('GraphQL mutations are treated as side effects', () => {
  assert.equal(ops.isMutation('query { me { email } }'), false);
  assert.equal(ops.isMutation('{ shop { name note: description } }'), false);
  assert.equal(ops.isMutation('mutation { serviceInstanceRedeploy(serviceId:"x") }'), true);
  assert.equal(ops.isMutation('# hi\n mutation X { a }'), true);
  assert.equal(ops.isMutation('{ products(query: "mutation") { id } }'), false);
});

test('HTTP API calls cannot leave the account origin', async () => {
  const a = { base_url: 'https://api.example.com/v1', headers: { Authorization: 'secret' } };
  await assert.rejects(ops.http(a, { path: 'https://evil.com/x' }), /stay on/);
});

test('redact hides secrets', () => {
  const s = redact({ url: 'postgres://u:pw@h/db', password: 'abc', key: 'sk-ant-aaaaaaaaaaaaaaaaaaaa' });
  assert.ok(!s.includes('pw@') && !s.includes('abc') && !s.includes('sk-ant'));
});
