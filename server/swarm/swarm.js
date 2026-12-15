// The agent hierarchy: a boss plans, a swarm of sub-agents works in parallel,
// critics from a different AI check the work, and the boss writes the final answer.
//
//   boss (fast Claude)  ->  plan: sub-tasks with roles and dependencies
//   workers (parallel)  ->  each sub-task on a provider: free tier, Claude, ChatGPT, Gemini, Grok
//   critic loop         ->  another AI scores the draft; below the bar it gets refined (max N rounds)
//   synthesis (deep)    ->  one report + a 1-3 sentence spoken summary
import * as llm from './llm.js';

const obj = (props, req = Object.keys(props)) => ({ type: 'object', properties: props, required: req, additionalProperties: false });
const S = { type: 'string' };

const PLAN_SCHEMA = obj({
  subtasks: {
    type: 'array',
    items: obj({
      id: S,
      role: S,
      task: S,
      difficulty: { type: 'string', enum: ['easy', 'hard'] },
      needs_web: { type: 'boolean' },
      depends_on: { type: 'array', items: S },
    }),
  },
  success_criteria: S,
});

const CRITIQUE_SCHEMA = obj({
  score: { type: 'integer' },
  issues: { type: 'array', items: S },
  verdict: { type: 'string', enum: ['pass', 'revise'] },
});

const FINAL_SCHEMA = obj({ spoken: S, report: S });

const cfg = () => ({
  maxAgents: Number(process.env.SWARM_MAX_AGENTS) || 6,
  concurrency: Number(process.env.SWARM_CONCURRENCY) || 6,
  rounds: Number(process.env.SWARM_CRITIC_ROUNDS) || 2,
  passScore: Number(process.env.SWARM_PASS_SCORE) || 8,
});

/** Boss: split the goal into sub-tasks. Falls back to one task if planning fails. */
export async function plan(goal, { ask = llm.ask, maxAgents = cfg().maxAgents, context = '' } = {}) {
  try {
    const r = await ask('claude', {
      system: `You are the boss agent of Jarvis, a personal AI. Split the user's goal into 2 to ${maxAgents} independent, concrete sub-tasks for specialist sub-agents that run in parallel. Give each a short role (e.g. "researcher", "analyst", "devil's advocate", "writer"). Mark a task "hard" only if it needs deep reasoning. Set needs_web for tasks that need current facts, prices, news, companies, people or anything that may have changed (those agents get live web search). Use depends_on (ids) only when a task truly needs another's output. Keep tasks self-contained: sub-agents cannot see each other or the user. Agents without needs_web have no web access.`,
      prompt: `${context ? 'Context:\n' + context + '\n\n' : ''}Goal: ${goal}`,
      schema: PLAN_SCHEMA, maxTokens: 1500,
    });
    const subs = (r.json?.subtasks || []).filter(s => s && s.task).slice(0, maxAgents);
    if (subs.length) {
      const ids = new Set(subs.map(s => s.id));
      for (const s of subs) s.depends_on = (s.depends_on || []).filter(d => ids.has(d) && d !== s.id);
      return { subtasks: subs, success_criteria: r.json.success_criteria || '' };
    }
  } catch {}
  return { subtasks: [{ id: 't1', role: 'analyst', task: goal, difficulty: 'hard', depends_on: [] }], success_criteria: '' };
}

/** Order tasks into waves; tasks in a wave have all their dependencies done. Cycles are broken. */
export function waves(subtasks) {
  const done = new Set(), left = [...subtasks], out = [];
  while (left.length) {
    let wave = left.filter(s => s.depends_on.every(d => done.has(d)));
    if (!wave.length) wave = [left[0]];
    for (const s of wave) { done.add(s.id); left.splice(left.indexOf(s), 1) }
    out.push(wave);
  }
  return out;
}

/** Pick who does a sub-task: hard ones go to Claude, easy ones spread across the free tier and other AIs. */
export function assign(subtasks, available = llm.providers()) {
  const others = available.filter(p => p !== 'claude');
  const easyPool = ['free', ...others];
  let i = 0;
  return subtasks.map(s => ({ ...s, provider: (s.difficulty === 'hard' || s.needs_web) && available.includes('claude') ? 'claude' : easyPool[i++ % easyPool.length] }));
}

async function pool(items, n, fn) {
  const res = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (next < items.length) { const k = next++; res[k] = await fn(items[k], k) }
  }));
  return res;
}

/** Critic loop: a different AI scores the draft; below the bar the author revises. */
export async function critiqueLoop({ goal, draft, author = 'claude', criteria = '', ask = llm.ask, emit = () => {}, rounds = cfg().rounds, passScore = cfg().passScore }) {
  const avail = llm.providers();
  const critic = avail.find(p => p !== author) || 'free';
  let text = draft, history = [];
  for (let round = 1; round <= rounds; round++) {
    let c;
    try {
      c = (await ask(critic, {
        system: 'You are a strict reviewer. Score the answer 1-10 for correctness, completeness and usefulness against the goal. List concrete issues. verdict "pass" if score >= ' + passScore + '.',
        prompt: `Goal: ${goal}\n${criteria ? 'Success criteria: ' + criteria + '\n' : ''}\nAnswer to review:\n${text}`,
        schema: CRITIQUE_SCHEMA, maxTokens: 800,
      })).json;
    } catch { break }
    if (!c) break;
    history.push({ round, critic, score: c.score, issues: c.issues || [] });
    emit({ type: 'critique', round, critic, score: c.score, issues: (c.issues || []).slice(0, 5) });
    if (c.verdict === 'pass' || c.score >= passScore || !c.issues?.length) break;
    try {
      text = (await ask(author === 'free' ? 'claude' : author, {
        system: 'Revise the answer to fix every issue the reviewer raised. Return only the improved answer.',
        prompt: `Goal: ${goal}\n\nCurrent answer:\n${text}\n\nReviewer issues:\n- ${c.issues.join('\n- ')}`,
        maxTokens: 2500,
      })).text || text;
      emit({ type: 'refined', round });
    } catch { break }
  }
  return { text, history };
}

/**
 * Run the full hierarchy on a goal. emit(event) streams progress for the UI.
 * Returns { goal, plan, results, final: { spoken, report }, critiques }.
 */
export async function runSwarm(goal, { ask = llm.ask, emit = () => {}, context = '', signal } = {}) {
  const c = cfg();
  emit({ type: 'phase', phase: 'planning' });
  const p = await plan(goal, { ask, maxAgents: c.maxAgents, context });
  const tasks = assign(p.subtasks);
  emit({ type: 'plan', subtasks: tasks.map(({ id, role, task, provider, depends_on, needs_web }) => ({ id, role, task, provider, depends_on, web: !!needs_web })), criteria: p.success_criteria });

  const results = {};
  emit({ type: 'phase', phase: 'working' });
  for (const wave of waves(tasks)) {
    if (signal?.aborted) throw new Error('cancelled');
    await pool(wave, c.concurrency, async t => {
      emit({ type: 'agent_start', id: t.id, role: t.role, provider: t.provider });
      const deps = t.depends_on.map(d => `Result of ${d}:\n${results[d]?.text || '(none)'}`).join('\n\n');
      try {
        // A failed worker falls back to Claude, so one dead provider never sinks the swarm.
        const run = ask === llm.ask ? (p, o) => llm.askAny([...new Set([p, ...llm.providers().slice(0, 1)])], o) : ask;
        const r = await run(t.provider, { system: workerSystem(t), prompt: workerPrompt(goal, t, deps, context), maxTokens: 1800, web: !!t.needs_web, timeoutMs: t.needs_web ? 90000 : 45000 });
        results[t.id] = { ...t, text: r.text, by: r.provider, model: r.model, ms: r.ms };
        emit({ type: 'agent_done', id: t.id, by: r.provider, ms: r.ms, preview: r.text.slice(0, 200) });
      } catch (e) {
        results[t.id] = { ...t, text: '', error: String(e.message || e) };
        emit({ type: 'agent_error', id: t.id, error: String(e.message || e) });
      }
    });
  }

  emit({ type: 'phase', phase: 'synthesising' });
  const findings = tasks.map(t => `## ${t.role} (${t.id}, by ${LABEL(results[t.id]?.by || t.provider)})\nTask: ${t.task}\n${results[t.id]?.text || 'FAILED: ' + results[t.id]?.error}`).join('\n\n');
  let draft = await synthesize(goal, findings, p.success_criteria, ask);

  emit({ type: 'phase', phase: 'reviewing' });
  const reviewed = await critiqueLoop({ goal, draft: draft.report, author: 'claude', criteria: p.success_criteria, ask, emit });
  if (reviewed.text !== draft.report) draft = { report: reviewed.text, spoken: await speakable(goal, reviewed.text, ask) || draft.spoken };

  return { goal, plan: tasks, results, final: draft, critiques: reviewed.history };
}

const LABEL = p => llm.LABELS[p] || p;
const workerSystem = t => `You are a ${t.role}, one sub-agent in Jarvis's swarm. Do only your sub-task, thoroughly and concretely. Be honest about uncertainty and never invent facts, numbers or sources.${t.needs_web ? ' Use web search for current facts and name your sources with links.' : ''} Plain text, under 400 words.`;
const workerPrompt = (goal, t, deps, context) => `Overall goal: ${goal}\n${context ? 'Context: ' + context + '\n' : ''}Your sub-task: ${t.task}${deps ? '\n\nInputs from other agents:\n' + deps : ''}`;

async function synthesize(goal, findings, criteria, ask) {
  try {
    const r = await ask('claude', {
      deep: true,
      system: 'You are Jarvis, the boss agent. Merge your sub-agents\' findings into one answer. Resolve contradictions, drop anything unsupported, and note real uncertainty. "report": a clear markdown report. "spoken": 1-3 short sentences Jarvis says aloud (no markdown), British-butler tone, leading with the answer.',
      prompt: `Goal: ${goal}\n${criteria ? 'Success criteria: ' + criteria + '\n' : ''}\nFindings:\n${findings}`,
      schema: FINAL_SCHEMA, maxTokens: 4000, timeoutMs: 120000,
    });
    if (r.json?.report) return r.json;
    if (r.text) return { report: r.text, spoken: r.text.split(/(?<=[.!?])\s/).slice(0, 2).join(' ') };
  } catch {}
  return { report: findings, spoken: 'The swarm has finished, sir, though I could not merge the findings neatly. The full notes are on screen.' };
}

async function speakable(goal, report, ask) {
  try { return (await ask('claude', { system: 'Summarise this report in 1-3 short spoken sentences, no markdown, leading with the answer.', prompt: `Goal: ${goal}\n\n${report}`, maxTokens: 200 })).text } catch { return '' }
}
