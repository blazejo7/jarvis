// Structured answers: anything the brain answers from its own knowledge or a web search that has shape (steps,
// options, dates, several facts) goes on screen as an animated panel instead of plain speech. The brain fills
// the content in the tool input itself, so there is no extra model call: run() only tidies it and shows it.
import { registerTools } from '../tools.js';

const LAYOUTS = ['steps', 'compare', 'timeline', 'facts', 'checklist', 'pros_cons', 'ranking'];
const s = (v, n = 400) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

export function answerSpec(input = {}) {
  const layout = LAYOUTS.includes(input.layout) ? input.layout : 'facts';
  const columns = Array.isArray(input.columns) ? input.columns.map(c => s(c, 40)).filter(Boolean).slice(0, 4) : [];
  const items = (Array.isArray(input.items) ? input.items : []).slice(0, 14).map(it => {
    const o = typeof it === 'object' && it ? it : { label: it };
    const out = { label: s(o.label, 120), value: s(o.value, 120), detail: s(o.detail, 400) };
    if (o.icon) out.icon = s(o.icon, 4);
    if (Array.isArray(o.values)) out.values = o.values.slice(0, 4).map(v => s(v, 80));
    if (o.side) out.side = /con|against|minus|-/.test(String(o.side).toLowerCase()) ? 'con' : 'pro';
    if (o.date) out.date = s(o.date, 40);
    if (Number.isInteger(+o.best) && o.best !== '' && o.best != null) out.best = +o.best;
    return out;
  }).filter(it => it.label || it.value);
  return { type: 'answer', id: 'answer', kind: 'answer', title: s(input.title, 90) || 'Answer', layout, say: s(input.say, 400), items, columns, source: s(input.source, 200) };
}

registerTools([{
  name: 'show_answer',
  description: 'Show any answer with structure (steps, options to compare, dates, 3+ facts, a checklist, pros and cons, a ranking) as an animated panel; use it instead of plain text whenever you answer from knowledge or a web search. You fill the content. layout: steps|compare|timeline|facts|checklist|pros_cons|ranking. compare: columns = the options, each item a row {label, values[] per column}. pros_cons: item.side "pro"|"con". facts: value is the number with unit.',
  input_schema: {
    type: 'object', required: ['title', 'layout', 'say', 'items'],
    properties: {
      title: { type: 'string' },
      layout: { type: 'string', enum: LAYOUTS },
      say: { type: 'string', description: 'One or two short spoken sentences with the gist' },
      items: { type: 'array', items: { type: 'object', properties: { label: { type: 'string' }, value: { type: 'string' }, detail: { type: 'string' }, icon: { type: 'string' }, values: { type: 'array', items: { type: 'string' } }, side: { type: 'string' }, date: { type: 'string' }, best: { type: 'integer', description: 'compare: index of the winning column' } }, required: ['label'] } },
      columns: { type: 'array', items: { type: 'string' } },
      source: { type: 'string' },
    },
  },
  async run(input) {
    const show = answerSpec(input);
    if (!show.items.length) return { error: 'No items to show; give at least one item.' };
    return { show: { tool: 'show_panel', input: show }, shown: true, say: show.say, note: 'It is on screen. Say the gist in one or two sentences; do not read the items out.' };
  },
}]);
