import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.GROQ_API_KEY = 'gsk_testtesttesttesttesttest';
process.env.GROQ_MODEL = 'test-model';
const sse = chunks => new Response(chunks.map(c => `data: ${JSON.stringify(c)}\n\n`).join('') + 'data: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } });
const sent = [];
let replies = [];
globalThis.fetch = async (url, opts) => {
  if (String(url).includes('api.groq.com')) { sent.push(JSON.parse(opts.body)); return sse(replies.shift()) }
  if (String(url).includes('open-meteo.com/v1/search')) return Response.json({ results: [{ name: 'Bangkok', country: 'Thailand', latitude: 13.7, longitude: 100.5 }] });
  if (String(url).includes('open-meteo.com')) return Response.json({ current: { temperature_2m: 31, apparent_temperature: 36, weather_code: 2, wind_speed_10m: 9, relative_humidity_2m: 70 }, daily: { time: ['2026-12-15'], temperature_2m_max: [33], temperature_2m_min: [25], weather_code: [2], precipitation_probability_max: [10] } });
  throw new Error('unexpected fetch ' + url);
};
const { converse } = await import('../brain.js');
const { listPending } = await import('../approvals.js');
const { recentActions } = await import('../actions.js');

test('free model answers, streams sentences, keeps the persona and redacts secrets', async () => {
  replies = [[{ choices: [{ delta: { content: "Hello sir. I'm Nemotron" } }] }, { choices: [{ delta: { content: ', at your service.' } }] }]];
  const said = [], tiers = [];
  await converse({ sessionId: 't1', text: 'hello, my password: hunter2', onSentence: s => said.push(s), onTier: t => tiers.push(t) });
  assert.deepEqual(said, ['Hello sir.', "I'm Jarvis, at your service."]);
  assert.equal(tiers[0].tier, 'free');
  assert.ok(!JSON.stringify(sent.at(-1)).includes('hunter2'));
});

test('free model uses a server tool, then answers', async () => {
  replies = [
    [{ choices: [{ delta: { tool_calls: [{ index: 0, id: 'c1', function: { name: 'get_weather', arguments: '{"place":"Bangkok"}' } }] } }] }],
    [{ choices: [{ delta: { content: 'It is 31 degrees in Bangkok.' } }] }],
  ];
  const said = [];
  await converse({ sessionId: 't2', text: 'weather in Bangkok', channel: 'phone', onSentence: s => said.push(s) });
  assert.deepEqual(said, ['It is 31 degrees in Bangkok.']);
  assert.match(sent.at(-1).messages.at(-1).content, /Bangkok/);
  assert.equal(recentActions(1)[0].tool, 'get_weather');
});

test('text-style tool calls work and display tools reach the web app', async () => {
  replies = [[{ choices: [{ delta: { content: '<function=show_map><parameter=place>Tokyo</parameter></function>' } }] }], [{ choices: [{ delta: { content: 'There it is.' } }] }]];
  const shown = [], said = [];
  await converse({ sessionId: 't3', text: 'show me Tokyo', onDisplay: (n, i) => shown.push([n, i]), onSentence: s => said.push(s) });
  assert.deepEqual(shown, [['show_map', { place: 'Tokyo' }]]);
  assert.deepEqual(said, ['There it is.']);
});

test('risky actions wait for a yes from the user', async () => {
  replies = [[{ choices: [{ delta: { tool_calls: [{ index: 0, id: 'c9', function: { name: 'pc_control', arguments: '{"action":"shutdown","target":""}' } }] } }] }]];
  const said = [];
  await converse({ sessionId: 't4', text: 'shut down my pc', onSentence: s => said.push(s) });
  assert.match(said.join(' '), /Shall I shut down your computer\? Say yes to confirm/);
  assert.equal(listPending().length, 1);
  const after = [];
  await converse({ sessionId: 't4', text: 'yes', onSentence: s => after.push(s) });
  assert.match(after.join(' '), /not connected/); // no desktop agent in tests, but it ran only after yes
  assert.equal(listPending().length, 0);
});
