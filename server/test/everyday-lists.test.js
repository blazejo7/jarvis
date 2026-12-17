import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.fetch = async url => { throw new Error('lists should not fetch: ' + url) };
const { getTool } = await import('../tools.js');
const { listKey, similarity } = await import('../everyday/lists.js');
const run = (n, i) => getTool(n).run(i, {});

test('list names normalise and fuzzy matching finds spoken items', () => {
  assert.equal(listKey('my Shopping List'), 'shopping');
  assert.equal(listKey('to do'), 'to-do');
  assert.equal(listKey('Packing list for Bangkok'), 'packing for bangkok');
  assert.ok(similarity('the milk', 'Milk (2 pints)') >= .5);
  assert.ok(similarity('vat', 'VAT return') >= .5);
  assert.ok(similarity('egs', 'Eggs') >= .5);
  assert.ok(similarity('tea', 'Steak') < .5);
});

test('add, tick off, remove and show a list; the panel gets the full list each time', () => {
  let out = run('list_update', { list: 'shopping list', add: ['milk and eggs', 'bread'] });
  assert.equal(out.show.type, 'list');
  assert.deepEqual(out.items, ['Milk', 'Eggs', 'Bread']);
  assert.equal(out.show.changed.added.length, 3);
  assert.match(out.say, /Added milk, eggs and bread/);
  out = run('list_update', { list: 'shopping', add: ['milk'] }); // duplicate is ignored
  assert.equal(out.open, 3);
  out = run('list_update', { list: 'shopping', done: ['the milk'], remove: ['bred'] });
  assert.deepEqual(out.items, ['Eggs']);
  assert.equal(out.show.items.find(i => i.text === 'Milk').done, true);
  assert.equal(out.show.changed.done.length, 1);
  assert.deepEqual(out.show.changed.removed, ['Bread']);
  out = run('list_show', { list: 'shopping' });
  assert.match(out.say, /eggs/);
});

test('done with no list named finds the item on any list; overview shows every list', () => {
  run('list_update', { list: 'to-do', add: ['VAT return', 'call the accountant'] });
  const out = run('list_update', { list: '', done: ["the vat return"] });
  assert.equal(out.list, 'to-do');
  assert.deepEqual(out.items, ['Call the accountant']);
  const ov = run('list_show', {});
  assert.equal(ov.show.overview, true);
  assert.deepEqual(ov.show.lists.map(l => l.list).sort(), ['shopping', 'to-do']);
});

test('ticking something that is not there says so; clear empties the list', () => {
  let out = run('list_update', { list: 'shopping', done: ['caviar'] });
  assert.match(out.say, /couldn't find caviar/);
  out = run('list_update', { list: 'shopping', clear: true });
  assert.equal(out.open, 0);
  assert.match(out.say, /Cleared/);
  assert.deepEqual(run('list_show', {}).show.lists.map(l => l.list), ['to-do']);
});
