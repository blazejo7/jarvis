import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.fetch = async u => { throw new Error('unexpected fetch ' + u) }; // the brain fills it: no network at all
await import('../everyday/answer.js');
const { getTool } = await import('../tools.js');

test('show_answer opens an answer panel straight from the brain input', async () => {
  const out = await getTool('show_answer').run({ title: 'iPhone 17 vs Pixel 11', layout: 'compare', say: 'The Pixel wins on camera.', columns: ['iPhone 17', 'Pixel 11'],
    items: [{ label: 'Price', values: ['£799', '£699'] }, { label: 'Battery', values: ['20h', '24h'], detail: 'video playback' }] });
  assert.equal(out.shown, true);
  const s = out.show.input;
  assert.equal(out.show.tool, 'show_panel');
  assert.equal(s.type, 'answer');
  assert.equal(s.layout, 'compare');
  assert.deepEqual(s.columns, ['iPhone 17', 'Pixel 11']);
  assert.deepEqual(s.items[1].values, ['20h', '24h']);
  assert.equal(out.say, 'The Pixel wins on camera.');
});

test('unknown layouts fall back to facts; no items is an error, not a throw', async () => {
  const t = getTool('show_answer');
  const out = await t.run({ title: 'Moon', layout: 'weird', say: '', items: [{ label: 'Distance', value: '384,400 km' }] });
  assert.equal(out.show.input.layout, 'facts');
  assert.ok((await t.run({ title: 'x', layout: 'steps', say: '', items: [] })).error);
});
