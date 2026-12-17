// Everyday lists: shopping, to-do, packing, anything. "add milk and eggs to my shopping list", "what's on my to-do
// list", "I've done the VAT return", "tick off milk", "clear the shopping list". Lists live in kv ('lists') so every
// screen and the phone line see the same thing; each change returns the full list so the open panel updates live.
import { registerTools } from '../tools.js';
import { kv } from '../memory.js';

const KEY = 'lists';
const KEEP_DONE_MS = 2 * 86400e3; // ticked items linger two days, then tidy away
const ALIAS = { shopping: 'shopping', groceries: 'shopping', grocery: 'shopping', shop: 'shopping', food: 'shopping', 'to-do': 'to-do', todo: 'to-do', 'to do': 'to-do', todos: 'to-do', tasks: 'to-do', task: 'to-do', jobs: 'to-do', packing: 'packing', pack: 'packing' };

/** "my Shopping List" -> "shopping"; "to do" -> "to-do"; '' stays ''. */
export function listKey(name) {
  let n = String(name || '').toLowerCase().replace(/[’']/g, "'").replace(/\b(?:my|the|our|a)\b/g, ' ').replace(/\blists?\b/g, ' ').replace(/[^a-z0-9' -]/g, ' ').replace(/\s+/g, ' ').trim();
  return ALIAS[n] || n.slice(0, 40);
}
const nice = k => k === 'to-do' ? 'to-do' : k;
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\b(?:the|a|an|some|my|of|to|for)\b/g, ' ').split(/\s+/).filter(Boolean).map(w => w.length > 3 ? w.replace(/(?:es|s)$/, '') : w);
function lev(a, b) {
  if (a === b) return 0; const m = a.length, n = b.length; if (!m || !n) return m + n;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur }
  return prev[n];
}
/** How well a spoken phrase matches a list item, 0..1. "the milk" ~ "Milk (2 pints)", "vat" ~ "VAT return". */
export function similarity(said, item) {
  const a = norm(said), b = norm(item); if (!a.length || !b.length) return 0;
  const A = a.join(' '), B = b.join(' ');
  if (A === B) return 1;
  if ((' ' + B + ' ').includes(' ' + A + ' ') || (' ' + A + ' ').includes(' ' + B + ' ')) return .85;
  const word = (w, ws) => Math.max(...ws.map(x => x === w ? 1 : (w.length > 3 && x.length > 3 && lev(w, x) <= (Math.max(w.length, x.length) > 6 ? 2 : 1)) ? .8 : 0));
  const hit = a.reduce((s, w) => s + word(w, b), 0) / a.length, back = b.reduce((s, w) => s + word(w, a), 0) / b.length;
  return Math.max(.75 * hit + .25 * back, 1 - lev(A, B) / Math.max(A.length, B.length)) * .8;
}
const best = (said, items) => { let top = null, score = 0; for (const it of items) { const s = similarity(said, it.text); if (s > score) { score = s; top = it } } return score >= .5 ? top : null };

const all = () => kv.get(KEY) || {};
const save = lists => kv.set(KEY, lists);
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const tidy = l => { const now = Date.now(); l.items = l.items.filter(i => !i.done || now - (i.doneAt || 0) < KEEP_DONE_MS); return l };
const clean = s => String(s || '').replace(/\s+/g, ' ').trim().replace(/^(?:some|a|an)\s+/i, '').slice(0, 120);
// "milk and eggs" arrives as one string sometimes: split on commas / "and" (but keep "fish and chips").
const split = arr => (Array.isArray(arr) ? arr : arr ? [arr] : []).flatMap(s => String(s).split(/\s*,\s*|\s+(?:and|&)\s+(?!chips\b)/i)).map(clean).filter(Boolean);

function listSpec(k, l, changed = {}) {
  const items = [...l.items].sort((a, b) => (a.done - b.done) || (a.done ? (b.doneAt || 0) - (a.doneAt || 0) : a.at - b.at));
  return { type: 'list', id: 'list', kind: 'list', title: cap(nice(k)) + ' list', overview: false, list: nice(k), items: items.map(({ id, text, done }) => ({ id, text, done: !!done })), open: items.filter(i => !i.done).length, done: items.filter(i => i.done).length, changed: { added: changed.added || [], done: changed.done || [], removed: changed.removed || [] } };
}
function overviewSpec(lists) {
  const cols = Object.entries(lists).map(([k, l]) => { tidy(l); const open = l.items.filter(i => !i.done); return { list: nice(k), open: open.length, done: l.items.length - open.length, items: open.slice(0, 10).map(i => ({ id: i.id, text: i.text, done: false })), at: l.at || 0 } })
    .filter(c => c.open || c.done).sort((a, b) => b.at - a.at);
  return { type: 'list', id: 'list', kind: 'list', title: 'Your lists', overview: true, lists: cols, changed: { added: [], done: [], removed: [] } };
}
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const join = xs => xs.length <= 1 ? (xs[0] || '') : xs.slice(0, -1).join(', ') + ' and ' + xs.at(-1);
const things = n => n === 1 ? 'one thing' : `${n} things`;

/** Change a list. Returns { say, list, open, ...} plus show. */
export function updateList({ list = '', add = [], remove = [], done = [], clear = false } = {}) {
  const lists = all();
  add = split(add); remove = split(remove); done = split(done);
  let k = listKey(list);
  // "I've done the VAT return" with no list named: find the item on whichever list has it.
  if (!k && !add.length && (remove.length || done.length)) {
    const want = [...remove, ...done][0]; let top = 0;
    for (const [lk, l] of Object.entries(lists)) for (const it of l.items) { const s = similarity(want, it.text); if (s > top && s >= .5) { top = s; k = lk } }
  }
  if (!k) k = 'to-do';
  const l = tidy(lists[k] || { items: [], at: Date.now() });
  const changed = { added: [], done: [], removed: [] }, missing = [];
  if (clear) { changed.removed = l.items.map(i => i.text); l.items = [] }
  for (const text of add) {
    const ex = l.items.find(i => similarity(text, i.text) >= .95);
    if (ex) { if (ex.done) { ex.done = false; delete ex.doneAt; changed.added.push(ex.id) } continue }
    const it = { id: id(), text: text.charAt(0).toUpperCase() + text.slice(1), done: false, at: Date.now() };
    l.items.push(it); changed.added.push(it.id);
  }
  for (const text of done) {
    const it = best(text, l.items.filter(i => !i.done)) || best(text, l.items);
    if (!it) { missing.push(text); continue }
    if (!it.done) { it.done = true; it.doneAt = Date.now() } changed.done.push(it.id);
  }
  for (const text of remove) {
    const it = best(text, l.items); if (!it) { missing.push(text); continue }
    l.items = l.items.filter(i => i !== it); changed.removed.push(it.text);
  }
  l.at = Date.now(); lists[k] = l;
  if (!l.items.length && clear) delete lists[k]; // a cleared list disappears from the overview
  save(lists);

  const spec = listSpec(k, l, changed), name = nice(k);
  const bits = [];
  if (clear) bits.push(`Cleared your ${name} list`);
  const addedNames = changed.added.map(i => l.items.find(x => x.id === i)?.text.toLowerCase()).filter(Boolean);
  if (addedNames.length) bits.push(`Added ${join(addedNames.slice(0, 4))}${addedNames.length > 4 ? ` and ${addedNames.length - 4} more` : ''}`);
  const doneNames = changed.done.map(i => l.items.find(x => x.id === i)?.text.toLowerCase()).filter(Boolean);
  if (doneNames.length) bits.push(`Ticked off ${join(doneNames.slice(0, 3))}`);
  if (changed.removed.length && !clear) bits.push(`Took ${join(changed.removed.map(s => s.toLowerCase()).slice(0, 3))} off`);
  if (missing.length) bits.push(`I couldn't find ${join(missing)} on your ${name} list`);
  let say = bits.join('. ');
  if (!clear) say += `${say ? '. ' : ''}${spec.open ? `${cap(things(spec.open))} left on your ${name} list.` : `Your ${name} list is all done.`}`;
  else say += '.';
  return { say, list: name, open: spec.open, items: spec.items.filter(i => !i.done).map(i => i.text), show: spec };
}

/** Show one list, or every list when no name is given. */
export function showList({ list = '' } = {}) {
  const lists = all(), k = listKey(list);
  if (!k) {
    const ov = overviewSpec(lists);
    if (!ov.lists.length) return { say: "You don't have any lists yet. Tell me something to add.", lists: [], show: ov };
    const parts = ov.lists.map(c => `${nice(c.list)} with ${things(c.open)}`);
    return { say: `You've got ${ov.lists.length === 1 ? 'one list' : ov.lists.length + ' lists'}: ${join(parts.slice(0, 4))}.`, lists: ov.lists.map(c => ({ list: c.list, open: c.open })), show: ov };
  }
  // Unknown name: try a near match ("shop list", "packing for bangkok").
  let key = k; if (!lists[key]) { const near = Object.keys(lists).find(x => similarity(k, x) >= .6); if (near) key = near }
  const l = tidy(lists[key] || { items: [] }), spec = listSpec(key, l);
  const open = spec.items.filter(i => !i.done).map(i => i.text.toLowerCase()), name = nice(key);
  const say = !open.length ? (l.items.length ? `Everything on your ${name} list is ticked off.` : `Your ${name} list is empty.`)
    : open.length <= 4 ? `On your ${name} list: ${join(open)}.` : `${cap(things(open.length))} on your ${name} list, starting with ${join(open.slice(0, 3))}.`;
  return { say, list: name, items: open, show: spec };
}

const strs = d => ({ type: 'array', items: { type: 'string' }, description: d });
registerTools([
  {
    name: 'list_update',
    description: 'Change a named list (shopping, to-do, packing, any): "add milk and eggs to my shopping list", "tick off milk", "I\'ve done the VAT return" (done), "remove bread", "clear the shopping list". Shows the list live.',
    input_schema: { type: 'object', properties: { list: { type: 'string', description: 'List name, e.g. shopping, to-do, packing. Empty to find the item on any list.' }, add: strs('Items to add'), remove: strs('Items to delete'), done: strs('Items to tick off as done'), clear: { type: 'boolean', description: 'Empty the list first' } }, required: ['list'] },
    run: input => { try { return updateList(input) } catch (e) { return { error: 'list update failed: ' + e.message } } },
  },
  {
    name: 'list_show',
    description: 'Show a list: "what\'s on my shopping list", "read my to-do list". Empty list name shows every list.',
    input_schema: { type: 'object', properties: { list: { type: 'string', description: 'List name, or empty for all lists' } }, required: [] },
    run: input => { try { return showList(input) } catch (e) { return { error: 'could not read lists: ' + e.message } } },
  },
]);

// Voice follow-ups from the open panel ("add X", "tick off X") call this directly, no brain round-trip.
export function mount(app, auth) {
  app.post('/api/everyday/lists', auth, (req, res) => {
    const b = req.body || {};
    try { res.json(b.op === 'show' ? showList(b) : updateList(b)) } catch (e) { res.status(500).json({ error: e.message }) }
  });
}
