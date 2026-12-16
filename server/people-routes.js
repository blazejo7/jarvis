// Brain tools and HTTP routes for long-term memory of people (server/people.js).
import { upsert, remove, forgetFact, edit, get, search, graph, all, brief, KINDS } from './people.js';

const obj = (props, req = Object.keys(props)) => ({ type: 'object', properties: props, required: req, additionalProperties: false });
const str = { type: 'string' };

export const peopleTools = [
  {
    name: 'remember_about',
    description: 'Save a lasting fact about a person, supplier, customer, company or place in the user\'s life, or one of the user\'s own preferences (name "me"). Use whenever the user tells you who someone is, how to reach them, what they supply or ordered, what they owe, their birthday, or how the user likes things done. One short third-person fact per call. replaces = text of an older fact this updates, or "".',
    input_schema: obj({ name: str, kind: { type: 'string', enum: KINDS }, group: { type: 'string', description: 'Steel and Sap, Bylo or Personal' }, fact: str, replaces: str }),
    run: i => ({ saved: upsert({ ...i, source: 'told' }) }),
  },
  {
    name: 'recall_about',
    description: 'Look up everything Jarvis remembers about a person, supplier, customer, company or place, or search memory by topic ("who supplies hinges", "who owes us money"). On the web display it also opens the memory hologram on them. Use before saying you do not know someone.',
    input_schema: obj({ query: str }),
    run: i => {
      const exact = get(i.query);
      const list = exact ? [exact] : search(i.query, 5);
      if (!list.length) return { note: 'Nothing remembered about that yet.' };
      return { found: list.map(e => brief(e, 12)), show: { tool: 'show_memory', input: { focus: list[0].id } } };
    },
  },
  {
    name: 'show_memory',
    description: 'Open the memory hologram: a live constellation of everyone and everything Jarvis remembers, grouped by Steel and Sap, Bylo and personal life. focus = a name to fly to, or "" for everything. Use for "show me what you know", "who do you know", "show my contacts/suppliers".',
    input_schema: obj({ focus: str }),
    run: i => { const e = i.focus ? get(i.focus) : null; return { people: all().length, show: { tool: 'show_memory', input: { focus: e?.id || '' } } } },
  },
  {
    name: 'forget_about',
    description: 'Forget a fact about someone (fact = text to match), or forget them entirely (fact = "").',
    input_schema: obj({ name: str, fact: str }),
    run: i => (i.fact ? { removed_facts: forgetFact(i.name, i.fact) } : { removed: remove(i.name) }),
  },
].map(t => ({ ...t, strict: true }));

export function mountPeople(app, auth) {
  app.get('/api/people', auth, (req, res) => res.json(req.query.q ? { results: search(String(req.query.q), 8), exact: get(String(req.query.q)) } : graph()));
  app.post('/api/people', auth, (req, res) => {
    try { res.json(upsert({ ...req.body, source: 'app' })) } catch (e) { res.status(400).json({ error: e.message }) }
  });
  app.patch('/api/people/:id', auth, (req, res) => { const r = edit(req.params.id, req.body || {}); r ? res.json(r) : res.status(404).json({ error: 'not found' }) });
  app.delete('/api/people/:id/facts/:i', auth, (req, res) => res.json({ removed: forgetFact(req.params.id, Number(req.params.i)) }));
  app.delete('/api/people/:id', auth, (req, res) => res.json({ removed: remove(req.params.id) }));
}
