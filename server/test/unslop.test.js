import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { unslop, wireUnslop } from '../unslop.js';

test('strips stock filler, keeps the facts', () => {
  const draft = `Hi Tom,\n\nI hope this email finds you well. I wanted to reach out to confirm the order — 2 sliding gates, £4,250 + VAT, delivery 12–14 Jan. It's worth noting that the posts need concrete footings.\n\nAdditionally, we will utilize the new hinges in order to save time. Please find attached the drawing.\n\nPlease don't hesitate to reach out if you have any questions.\n\nBest,\nSzymon`;
  const out = unslop(draft);
  assert.doesNotMatch(out, /finds you well|hesitate|worth noting|utilize|in order to|—/);
  assert.match(out, /Confirm the order, 2 sliding gates, £4,250 \+ VAT, delivery 12–14 Jan\./);
  assert.match(out, /The posts need concrete footings\./);
  assert.match(out, /Also, we will use the new hinges to save time\./);
  assert.match(out, /I've attached the drawing\./);
  assert.match(out, /^Hi Tom,/);
  assert.match(out, /Best,\nSzymon$/);
});

test('never touches links, emails or code', () => {
  const t = 'See https://example.com/delve-into—utilize and mail a-b@x.co, code `in order to`.';
  assert.equal(unslop(t), t);
});

test('email_send gets cleaned before approval and sending', async () => {
  let sent;
  const tool = { name: 'email_send', preview: i => ({ summary: i.body }), run: i => { sent = i.body; return { ok: true } } };
  const reg = [];
  wireUnslop({ getTool: n => (n === 'email_send' ? tool : null), registerTools: l => reg.push(...l) });
  assert.equal(tool.preview({ body: 'I hope you are well. Invoice paid.' }).summary, 'Invoice paid.');
  await tool.run({ body: 'Kindly leverage the portal.' });
  assert.equal(sent, 'Please use the portal.');
  assert.equal(reg[0].name, 'polish_writing');
});
