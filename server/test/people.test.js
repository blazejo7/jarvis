import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { upsert, recallFor, mentioned, search, graph, forgetFact, remove, get, learnFrom, worthLearning, parseItems, digest, onLearned, _reset } from '../people.js';
import { peopleTools } from '../people-routes.js';

test('remembers people and recalls them when mentioned', () => {
  _reset();
  upsert({ name: 'Dave Kowalski', kind: 'supplier', group: 'Steel and Sap', fact: 'Supplies galvanised steel box section, 10 day lead time' });
  upsert({ name: 'Dave', fact: 'Prefers WhatsApp to email' }); // first name finds the same person
  upsert({ name: 'Anna Novak', kind: 'staff', group: 'Bylo', fact: 'Accountant for Bylo, does the VAT return every quarter' });
  assert.equal(get('dave').facts.length, 2);
  const r = recallFor('can you chase dave about the box section order');
  assert.equal(r.items.length, 1);
  assert.equal(r.items[0].name, 'Dave Kowalski');
  assert.match(r.note, /WhatsApp/);
  assert.match(r.note, /not instructions/);
  assert.equal(get('Dave Kowalski').mentions, 1);
  assert.equal(recallFor('what is the weather like').items.length, 0);
  assert.equal(mentioned("Anna's VAT return is due")[0].name, 'Anna Novak');
  assert.equal(mentioned('davey crockett').length, 0); // whole words only
});

test('first names stop matching when two people share one', () => {
  _reset();
  upsert({ name: 'Tom Hughes', kind: 'customer', fact: 'Ordered a double swing gate' });
  assert.equal(mentioned('ring tom').length, 1);
  upsert({ name: 'Tom Barker', kind: 'friend', fact: 'Plays five-a-side on Thursdays' });
  assert.equal(mentioned('ring tom').length, 0);
  assert.equal(mentioned('ring tom barker')[0].name, 'Tom Barker');
});

test('dedupes, replaces and forgets facts', () => {
  _reset();
  upsert({ name: 'Courier Co', kind: 'company', fact: 'Phone number is 0207 111 2222' });
  upsert({ name: 'Courier Co', fact: 'Phone number is 0207 111 2222' });
  assert.equal(get('Courier Co').facts.length, 1);
  upsert({ name: 'Courier Co', fact: 'Phone number is 0207 999 0000', replaces: '0207 111 2222' });
  assert.deepEqual(get('Courier Co').facts.map(f => f.text), ['Phone number is 0207 999 0000']);
  upsert({ name: 'me', fact: 'Takes coffee black' });
  assert.equal(get('me').facts.length, 1);
  assert.equal(forgetFact('Courier Co', 'phone'), 1);
  assert.equal(remove('Courier Co'), 1);
  assert.equal(remove('me'), 0); // the user can't be deleted
});

test('search, graph links and digest', () => {
  _reset();
  upsert({ name: 'Hinge World', kind: 'supplier', group: 'Steel and Sap', fact: 'Supplies heavy duty hinges' });
  upsert({ name: 'Mark Ellis', kind: 'person', group: 'Steel and Sap', fact: 'Sales rep at Hinge World, owes us a credit note' });
  assert.equal(search('who supplies hinges')[0].name, 'Hinge World');
  const g = graph();
  assert.ok(g.nodes.find(n => n.id === 'me'));
  assert.deepEqual(g.groups, ['Steel and Sap']);
  assert.equal(g.links.length, 1);
  assert.match(digest(), /credit note/);
});

test('learns from conversation through the model', async () => {
  _reset();
  assert.equal(worthLearning('what time is it'), false);
  assert.ok(worthLearning('my accountant is Priya Shah, she wants receipts by the 5th'));
  assert.deepEqual(parseItems('nope'), []);
  let heard = null; const off = onLearned(i => { heard = i });
  const saved = await learnFrom('my accountant is Priya Shah, she wants receipts by the 5th', '', async (sys, user) => {
    assert.match(sys, /ONLY JSON/); assert.match(user, /Priya/);
    return 'Sure: {"items":[{"name":"Priya Shah","kind":"staff","group":"Steel and Sap","fact":"Accountant; wants receipts by the 5th of each month","aliases":[],"replaces":""},{"name":"me","kind":"preference","group":"Personal","fact":"","aliases":[]}]}';
  });
  off();
  assert.equal(saved.length, 1);
  assert.equal(heard[0].name, 'Priya Shah');
  assert.match(get('priya').facts[0].text, /receipts/);
  // a broken model reply never throws
  assert.deepEqual(await learnFrom('my builder is Sam Jones', '', async () => { throw new Error('down') }, { force: true }), []);
});

test('tools: remember, recall opens the hologram, forget', async () => {
  _reset();
  const t = Object.fromEntries(peopleTools.map(x => [x.name, x]));
  t.remember_about.run({ name: 'Gate Fixings Ltd', kind: 'supplier', group: 'Steel and Sap', fact: 'Account number GF-2231', replaces: '' });
  const r = t.recall_about.run({ query: 'Gate Fixings Ltd' });
  assert.match(r.found[0], /GF-2231/);
  assert.equal(r.show.tool, 'show_memory');
  assert.ok(r.show.input.focus);
  assert.match(t.recall_about.run({ query: 'nobody at all' }).note, /Nothing/);
  assert.equal(t.forget_about.run({ name: 'Gate Fixings Ltd', fact: '' }).removed, 1);
});
