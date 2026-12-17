import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';

// Claude tier: the stable prompt is cached, real web search replaces the encyclopedia search,
// and the user's time zone reaches the prompt. The Anthropic API is faked over fetch.
process.env.ANTHROPIC_API_KEY = 'sk-ant-test';
const bodies = [];
const ev = (type, data) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
const reply = text => ev('message_start', { message: { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 0 } } })
  + ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } })
  + ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text } })
  + ev('content_block_stop', { index: 0 })
  + ev('message_delta', { delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 5 } })
  + ev('message_stop', {});
globalThis.fetch = async (url, opts) => {
  if (String(url).includes('api.anthropic.com')) { bodies.push(JSON.parse(opts.body)); return new Response(reply('Try Dishoom in Shoreditch, sir.'), { headers: { 'content-type': 'text/event-stream' } }) }
  throw new Error('unexpected fetch ' + url);
};
const { converse } = await import('../brain.js');

test('Claude gets a cached stable prompt, real web search and the device time zone', async () => {
  const said = [];
  await converse({ sessionId: 'c1', text: 'give me a good place for food to go to', where: { tz: 'Asia/Bangkok' }, onSentence: s => said.push(s) });
  assert.deepEqual(said, ['Try Dishoom in Shoreditch, sir.']);
  const b = bodies.at(-1);
  assert.equal(b.system[0].cache_control.type, 'ephemeral');
  assert.match(b.system[0].text, /speech recognition/);
  assert.doesNotMatch(b.system[0].text, /Local time/); // time lives in the uncached part
  assert.match(b.system[1].text, /Asia\/Bangkok/);
  const names = b.tools.map(t => t.name);
  assert.equal(names.filter(n => n === 'web_search').length, 1);
  assert.equal(b.tools.find(t => t.name === 'web_search').type, 'web_search_20260318');
});

test('a bad time zone from the client is ignored', async () => {
  await converse({ sessionId: 'c2', text: 'hello there', where: { tz: 'Not/AZone' }, onSentence: () => {} });
  assert.doesNotMatch(bodies.at(-1).system[1].text, /Not\/AZone/);
});

test('requests stay inside the API limits for strict tools (20) and their optional parameters (24)', async () => {
  await converse({ sessionId: 'c3', text: 'what can you do', onSentence: () => {} });
  const strict = bodies.at(-1).tools.filter(t => t.strict);
  assert.ok(strict.length <= 20, `${strict.length} strict tools`);
  let optional = 0;
  const walk = s => { if (!s || typeof s !== 'object') return; if (s.properties) { const req = new Set(s.required || []); for (const [k, v] of Object.entries(s.properties)) { if (!req.has(k)) optional++; walk(v) } } if (s.items) walk(s.items) };
  for (const t of strict) walk(t.input_schema);
  assert.ok(optional <= 24, `${optional} optional strict parameters`);
});

test('old thinking blocks are dropped before replay, current turn kept', async () => {
  const { stripOldThinking } = await import('../brain.js');
  const h = [
    { role: 'user', content: 'food nearby' },
    { role: 'assistant', content: [{ type: 'thinking', thinking: 'x', signature: 's' }, { type: 'text', text: 'Try Khao Soi.' }] },
    { role: 'user', content: 'directions' },
    { role: 'assistant', content: [{ type: 'thinking', thinking: 'y', signature: 't' }, { type: 'tool_use', id: 'a', name: 'route', input: {} }] },
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'a', content: 'ok' }] },
  ];
  stripOldThinking(h);
  assert.deepEqual(h[1].content.map(b => b.type), ['text']);
  assert.deepEqual(h[3].content.map(b => b.type), ['thinking', 'tool_use']);
});
