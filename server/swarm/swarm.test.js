// Offline tests: a fake AI stands in for every provider, so no keys or credits are used.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plan, waves, assign, runSwarm, critiqueLoop } from './swarm.js';
import { runCouncil, tally } from './council.js';
import * as jobs from './jobs.js';

process.env.ANTHROPIC_API_KEY ||= 'test';
process.env.OPENAI_API_KEY ||= 'test';

function fakeAI(log = []) {
  return async (provider, { system = '', prompt = '', schema }) => {
    log.push({ provider, system, prompt });
    const props = schema?.properties || {};
    let json;
    if (props.subtasks) json = { subtasks: [
      { id: 'a', role: 'researcher', task: 'find facts', difficulty: 'easy', depends_on: [] },
      { id: 'b', role: 'analyst', task: 'weigh options', difficulty: 'hard', depends_on: [] },
      { id: 'c', role: 'writer', task: 'write it up', difficulty: 'easy', depends_on: ['a', 'b'] },
    ], success_criteria: 'clear' };
    else if (props.score) json = { score: 9, issues: [], verdict: 'pass' };
    else if (props.best) json = { best: 'A', reason: 'most accurate', corrections: [] };
    else if (props.report) json = { report: '# Report', spoken: 'Done, sir.', ...(props.agreement ? { agreement: 'majority' } : {}) };
    const text = json ? JSON.stringify(json) : `${provider} says hi`;
    return { text, json, provider, model: 'fake', ms: 1 };
  };
}

test('plan falls back to one task when the boss fails', async () => {
  const p = await plan('do x', { ask: async () => { throw new Error('down') } });
  assert.equal(p.subtasks.length, 1);
  assert.equal(p.subtasks[0].task, 'do x');
});

test('waves respect dependencies and break cycles', () => {
  const w = waves([
    { id: 'a', depends_on: [] }, { id: 'b', depends_on: ['a'] }, { id: 'c', depends_on: ['a'] },
    { id: 'x', depends_on: ['y'] }, { id: 'y', depends_on: ['x'] },
  ]);
  assert.deepEqual(w[0].map(t => t.id), ['a']);
  assert.deepEqual(w[1].map(t => t.id).sort(), ['b', 'c']);
  assert.equal(w.flat().length, 5);
});

test('hard tasks go to Claude, easy ones spread across the free tier and other AIs', () => {
  const a = assign([
    { id: '1', difficulty: 'hard' }, { id: '2', difficulty: 'easy' }, { id: '3', difficulty: 'easy' }, { id: '4', difficulty: 'easy' },
  ], ['claude', 'chatgpt']);
  assert.equal(a[0].provider, 'claude');
  assert.deepEqual(a.slice(1).map(t => t.provider), ['free', 'chatgpt', 'free']);
});

test('tasks needing the web go to Claude with web search on', async () => {
  const a = assign([{ id: '1', difficulty: 'easy', needs_web: true }], ['claude', 'chatgpt']);
  assert.equal(a[0].provider, 'claude');
  const seen = [];
  const ask = async (p, o) => { seen.push(o); return o.schema?.properties?.subtasks
    ? { json: { subtasks: [{ id: 'w', role: 'researcher', task: 'latest prices', difficulty: 'easy', needs_web: true, depends_on: [] }], success_criteria: '' } }
    : { text: 'x', json: o.schema ? { score: 9, issues: [], verdict: 'pass', report: 'r', spoken: 's' } : undefined, provider: p, ms: 1 } };
  await runSwarm('g', { ask });
  assert.ok(seen.some(o => o.web === true && /latest prices/.test(o.prompt)));
});

test('swarm runs plan, parallel workers, dependencies, review and synthesis', async () => {
  const log = [], events = [];
  const r = await runSwarm('plan my week', { ask: fakeAI(log), emit: e => events.push(e) });
  assert.equal(r.final.spoken, 'Done, sir.');
  assert.equal(Object.keys(r.results).length, 3);
  const writer = log.find(l => l.prompt.includes('write it up'));
  assert.match(writer.prompt, /Result of a:/);
  for (const t of ['plan', 'agent_start', 'agent_done', 'critique']) assert.ok(events.some(e => e.type === t), t);
});

test('critic loop revises until it passes', async () => {
  let n = 0;
  const ask = async (p, { schema }) => {
    if (schema) { n++; const ok = n > 1; return { json: { score: ok ? 9 : 4, issues: ok ? [] : ['wrong date'], verdict: ok ? 'pass' : 'revise' } } }
    return { text: 'fixed answer' };
  };
  const r = await critiqueLoop({ goal: 'g', draft: 'draft', ask, rounds: 3, passScore: 8 });
  assert.equal(r.text, 'fixed answer');
  assert.equal(r.history.length, 2);
});

test('vote tally ignores self-votes and bad letters', () => {
  const t = tally([{ best: 'B', self: 0 }, { best: 'A', self: 1 }, { best: 'B', self: 1 }, { best: 'C', self: 2 }, { best: 'Z', self: 0 }], 3);
  assert.deepEqual(t.tally, { B: 1, A: 1 });
});

test('council answers, debates and gives a verdict', async () => {
  const events = [];
  const r = await runCouncil('is it a good idea?', { ask: fakeAI(), emit: e => events.push(e), members: ['claude', 'chatgpt', 'gemini'] });
  assert.equal(r.answers.length, 3);
  assert.equal(r.votes.length, 3);
  assert.equal(r.final.spoken, 'Done, sir.');
  assert.ok(events.some(e => e.type === 'vote'));
});

test('jobs return at once and finish in the background', async () => {
  const seen = [];
  jobs.bus.on('event', e => seen.push(e.type));
  const j = jobs.start({ goal: 'g', run: async () => ({ final: { spoken: 'ok', report: 'r' } }) });
  assert.equal(j.status, 'running');
  await jobs.get(j.id).promise;
  assert.equal(jobs.get(j.id).status, 'done');
  assert.deepEqual(seen.filter(t => t.startsWith('job')), ['job_start', 'job_done']);
  assert.equal(jobs.unread().some(x => x.id === j.id), true);
});
