import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect, findTools, callTool, isReadOnly, MCP_TOOLS, configured, _reset, status } from '../mcp/index.js';

const fixture = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'mcp', 'echo-server.fixture.mjs');

test('presets switch on only when their keys exist', () => {
  delete process.env.GITHUB_PAT; process.env.MCP_DEFAULTS = '0';
  assert.equal(configured().some(d => d.id === 'github'), false);
  process.env.GITHUB_PAT = 'ghp_test';
  const gh = configured().find(d => d.id === 'github');
  assert.ok(gh && gh.headers.Authorization === 'Bearer ghp_test');
  delete process.env.GITHUB_PAT;
  delete process.env.MCP_DEFAULTS;
  assert.ok(configured().some(d => d.id === 'deepwiki'), 'keyless preset on by default');
});

test('stdio MCP server: find, read-only call, write tool needs approval', async t => {
  _reset();
  const s = await connect({ id: 'books', label: 'Books', command: process.execPath, args: [fixture] });
  t.after(() => s.client?.close());
  assert.equal(s.status, 'online', s.error);
  assert.equal(status()[0].tools, 2);
  const found = findTools('invoice');
  assert.equal(found.length, 2);
  assert.equal(found.find(f => f.tool === 'lookup_invoice').needs_approval, false);
  assert.equal(found.find(f => f.tool === 'create_invoice').needs_approval, true);
  assert.equal(isReadOnly('books', 'lookup_invoice'), true);
  const call = MCP_TOOLS.find(x => x.name === 'mcp_call');
  assert.equal(call.sideEffect({ server: 'books', tool: 'create_invoice' }), true);
  assert.equal(call.sideEffect({ server: 'books', tool: 'lookup_invoice' }), false);
  const r = await callTool('books', 'lookup_invoice', { number: 'A7' });
  assert.equal(r.untrusted_content, true);
  assert.match(r.data, /Invoice A7/);
  const bad = await callTool('books', 'nope', {});
  assert.match(bad.error, /no tool/);
});
