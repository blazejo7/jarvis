import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';

// Szymon's "my brain glitched" bug: a turn left thinking blocks (signed for one model) in the history,
// the next turn went to a different model and the API answered 400 on every turn after that.
process.env.ANTHROPIC_API_KEY = 'sk-ant-test';
const bodies = [];
let failNext = 0;
const ev = (type, data) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
const reply = text => ev('message_start', { message: { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 0 } } })
  + ev('content_block_start', { index: 0, content_block: { type: 'thinking', thinking: '', signature: '' } })
  + ev('content_block_delta', { index: 0, delta: { type: 'thinking_delta', thinking: 'hmm' } })
  + ev('content_block_delta', { index: 0, delta: { type: 'signature_delta', signature: 'SIG' } })
  + ev('content_block_stop', { index: 0 })
  + ev('content_block_start', { index: 1, content_block: { type: 'text', text: '' } })
  + ev('content_block_delta', { index: 1, delta: { type: 'text_delta', text } })
  + ev('content_block_stop', { index: 1 })
  + ev('message_delta', { delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 5 } })
  + ev('message_stop', {});
globalThis.fetch = async (url, opts) => {
  if (!String(url).includes('api.anthropic.com')) throw new Error('unexpected fetch ' + url);
  const body = JSON.parse(opts.body);
  bodies.push(body);
  if (failNext > 0) { failNext--; return new Response(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: 'Invalid `signature` in `thinking` block' } }), { status: 400, headers: { 'content-type': 'application/json' } }) }
  return new Response(reply('Here you go.'), { headers: { 'content-type': 'text/event-stream' } });
};
const { converse, cleanHistory } = await import('../brain.js');

const hasThinking = msgs => msgs.some(m => Array.isArray(m.content) && m.content.some(b => b.type === 'thinking'));

test('earlier turns are sent without their thinking blocks', async () => {
  await converse({ sessionId: 'h1', text: 'find me a food spot nearby', onSentence: () => {} });
  await converse({ sessionId: 'h1', text: 'give me directions there', onSentence: () => {} });
  const last = bodies.at(-1);
  assert.equal(hasThinking(last.messages), false);
  assert.equal(last.messages.at(-1).role, 'user');
  assert.ok(last.messages.some(m => m.role === 'assistant'));
});

test('a 400 from a bad history is retried once with plain words, and the user still gets an answer', async () => {
  failNext = 1;
  const said = [];
  await converse({ sessionId: 'h2', text: 'give me a brief', onSentence: s => said.push(s) });
  assert.deepEqual(said, ['Here you go.']);
  const said2 = [];
  await converse({ sessionId: 'h2', text: 'and the weather', onSentence: s => said2.push(s) });
  assert.deepEqual(said2, ['Here you go.']);
});

test('cleanHistory drops orphaned tool calls, merges roles and starts on a user turn', () => {
  const h = [
    { role: 'assistant', content: 'stray' },
    { role: 'user', content: 'one' },
    { role: 'assistant', content: [{ type: 'thinking', thinking: 'x', signature: 's' }, { type: 'text', text: 'checking' }, { type: 'tool_use', id: 't1', name: 'weather', input: {} }] },
    { role: 'user', content: 'crashed, no result' },
    { role: 'user', content: 'two' },
    { role: 'assistant', content: [{ type: 'tool_use', id: 't2', name: 'weather', input: {} }] },
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't2', content: '{}' }] },
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'gone', content: '{}' }, { type: 'text', text: 'three' }] },
  ];
  cleanHistory(h);
  assert.equal(h[0].role, 'user');
  for (let i = 1; i < h.length; i++) assert.notEqual(h[i].role, h[i - 1].role);
  const blocks = h.flatMap(m => Array.isArray(m.content) ? m.content : []);
  assert.ok(!blocks.some(b => b.type === 'thinking'));
  assert.ok(!blocks.some(b => b.type === 'tool_use' && b.id === 't1'));
  assert.ok(!blocks.some(b => b.type === 'tool_result' && b.tool_use_id === 'gone'));
  assert.ok(blocks.some(b => b.type === 'tool_result' && b.tool_use_id === 't2'));
});
