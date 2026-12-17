import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.ANTHROPIC_API_KEY = 'sk-ant-test';
let mode = 'found';
const asked = [];
globalThis.fetch = async (url, opts) => {
  const u = String(url);
  if (u.includes('api.anthropic.com')) {
    asked.push(JSON.parse(opts.body));
    const input = mode === 'found'
      ? { found: true, status: 'Out for delivery', eta: '2026-12-18', origin: 'London', destination: 'Chiang Mai', say: 'Your headphones are out for delivery, due tomorrow.', events: [{ time: '2026-12-17T08:10:00Z', place: 'Chiang Mai depot', text: 'Out for delivery' }, { time: '2026-12-15T10:00:00Z', place: 'London', text: 'Dispatched' }] }
      : { found: false, status: '', say: '', events: [] };
    return Response.json({ id: 'm', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', stop_reason: 'tool_use', usage: { input_tokens: 1, output_tokens: 1 },
      content: [{ type: 'server_tool_use', id: 's1', name: 'web_search', input: { query: 'track' } }, { type: 'tool_use', id: 't1', name: 'tracking', input }] });
  }
  throw new Error('unexpected fetch ' + u);
};
const { detectCarrier, stageOf } = await import('../everyday/parcel.js');
const { getTool } = await import('../tools.js');

test('carrier is detected from the number format', () => {
  assert.equal(detectCarrier('AB123456789GB'), 'royalmail');
  assert.equal(detectCarrier('EX123456789TH'), 'thaipost');
  assert.equal(detectCarrier('1Z999AA10123456784'), 'ups');
  assert.equal(detectCarrier('15501234567890'), 'dpd');
  assert.equal(detectCarrier('H01HYA0012345678'), 'evri');
  assert.equal(detectCarrier('1234567890'), 'dhl');
  assert.equal(detectCarrier('TH01234567890A'), 'flash');
  assert.equal(detectCarrier('KEX123456789'), 'kerry');
  assert.equal(detectCarrier('TBA123456789012'), 'amazon');
  assert.equal(detectCarrier('PB1234567'), 'parcelforce');
  assert.equal(detectCarrier('123456789012'), 'fedex');
  assert.equal(detectCarrier('whatever', 'it is Evri'), 'evri');
  assert.equal(stageOf('Out for delivery'), 3);
  assert.equal(stageOf('Delivered'), 4);
  assert.equal(stageOf('Delivery failed'), 2);
});

test('track_parcel reads tracking via web search, saves it and opens the journey panel', async () => {
  const out = await getTool('track_parcel').run({ number: 'ab 123456789 gb', label: 'headphones' });
  assert.equal(out.carrier, 'Royal Mail');
  assert.equal(out.show.input.type, 'parcel');
  const p = out.show.input.parcels[0];
  assert.equal(p.stage, 3);
  assert.equal(p.events.length, 2);
  assert.match(p.url, /royalmail\.com/);
  assert.ok(asked.at(-1).tools.some(t => t.type === 'web_search_20260318'));
  const all = await getTool('parcels').run({});
  assert.equal(all.show.input.parcels.length, 1);
  assert.match(all.say, /One parcel/);
});

test('when tracking cannot be read it falls back to the carrier link', async () => {
  mode = 'none';
  const out = await getTool('track_parcel').run({ number: '15501234567890' });
  assert.equal(out.carrier, 'DPD');
  assert.match(out.tracking_url, /dpd\.co\.uk/);
  assert.equal(out.show.input.parcels[0].source, 'link');
  assert.match(out.say, /tracking page/);
  assert.ok((await getTool('track_parcel').run({ number: '' })).error);
});
