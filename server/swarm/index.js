// Wires the swarm into Jarvis: HTTP routes, a live event stream, brain tools, phone notifications.
// index.js calls mountSwarm(app, auth) once. Brain tools plug in through server/tools.js
// (registerTools) when that module exists; the HTTP API works either way.
import * as jobs from './jobs.js';
import { providers, LABELS } from './llm.js';
import { logEvent } from '../memory.js';

const obj = (props, req = Object.keys(props)) => ({ type: 'object', properties: props, required: req, additionalProperties: false });
const S = { type: 'string' }, B = { type: 'boolean' };

export const SWARM_TOOLS = [
  {
    name: 'deploy_swarm',
    description: 'Send a swarm of sub-agents (several AIs working in parallel, with a boss planner and reviewers) to work on a big task in the background: research, analysis, plans, comparisons, drafting. Returns at once; tell the user it is under way in one short sentence. Use for anything that needs more than a quick answer, or when the user says "swarm", "deploy the agents", "work on this".',
    input_schema: obj({ goal: S, call_me_when_done: B }),
    run: (i, ctx = {}) => startFor('swarm', i.goal, ctx, i.call_me_when_done),
  },
  {
    name: 'ask_council',
    description: 'Put a hard question to the council of AIs (Claude, ChatGPT, Gemini, Grok and free models, whichever are connected). They answer independently; with debate=true they also review each other blind and vote, then Claude gives the verdict. Runs in the background; say it is under way in one short sentence. Use for important decisions, contested facts, or "ask all the AIs" / "what do the others think".',
    input_schema: obj({ question: S, debate: B, call_me_when_done: B }),
    run: (i, ctx = {}) => startFor(i.debate ? 'debate' : 'council', i.question, ctx, i.call_me_when_done),
  },
  {
    name: 'swarm_status',
    description: 'Check background swarms and council debates: what is still running and the results of finished ones not yet reported. Use when the user asks how the agents are doing or what they found.',
    input_schema: obj({}),
    run: (_, ctx = {}) => ({
      running: jobs.list().filter(j => j.status === 'running').map(j => ({ id: j.id, kind: j.kind, goal: j.goal })),
      finished: jobs.unread(ctx.sessionId).map(j => ({ id: j.id, kind: j.kind, goal: j.goal, status: j.status, summary: j.spoken || j.error, report: (jobs.get(j.id)?.result?.final?.report || '').slice(0, 3000) })),
    }),
  },
].map(t => ({ ...t, strict: true }));

function startFor(kind, goal, ctx, call) {
  try {
    const j = jobs.start({ kind, goal, sessionId: ctx.sessionId, channel: ctx.channel, notify: call || ctx.channel === 'phone' ? 'call' : 'screen' });
    const who = providers().map(p => LABELS[p] || p).join(', ') || 'Claude';
    return { started: true, job: j.id, kind, ais: who, note: 'Working in the background. Results will appear on screen' + (call ? ' and you will be called' : '') + '. Do not wait for them.' };
  } catch (e) { return { started: false, error: String(e.message || e) } }
}

let registered = false;
async function registerBrainTools() {
  if (registered) return;
  try {
    const t = await import('../tools.js');
    if (typeof t.registerTools === 'function') { t.registerTools(SWARM_TOOLS); registered = true }
  } catch { /* tools registry not deployed yet; the HTTP API still works */ }
}

async function notify(job) {
  logEvent('swarm', `${job.kind} ${job.status}: ${job.goal.slice(0, 120)} -> ${(job.result?.final?.spoken || job.error || '').slice(0, 300)}`);
  if (job.notify !== 'call' || job.status !== 'done') return;
  try {
    const phone = await import('../phone.js');
    if ((phone.canCallMe || phone.phoneReady)()) await phone.callMe(`Sir, your ${job.kind === 'swarm' ? 'agent swarm' : 'AI council'} has finished. ${job.result.final.spoken}`);
  } catch (e) { console.error('swarm call failed:', e.message) }
}

export function mountSwarm(app, auth) {
  jobs.setNotifier(notify);
  registerBrainTools();

  app.get('/api/swarm', auth, (req, res) => res.json({ ais: providers(), jobs: jobs.list() }));
  app.post('/api/swarm', auth, (req, res) => {
    const { goal, kind = 'swarm', call = false, context = '' } = req.body || {};
    if (!['swarm', 'council', 'debate'].includes(kind)) return res.status(400).json({ error: 'kind must be swarm, council or debate' });
    try { res.json(jobs.start({ kind, goal, context: String(context).slice(0, 4000), notify: call ? 'call' : 'screen' })) }
    catch (e) { res.status(400).json({ error: e.message }) }
  });
  app.get('/api/swarm/events', auth, (req, res) => {
    res.set({ 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive', 'x-accel-buffering': 'no' });
    res.flushHeaders();
    const send = e => res.write(`data: ${JSON.stringify(e)}\n\n`);
    send({ type: 'hello', ais: providers(), jobs: jobs.list() });
    bus_on(send, req, res);
  });
  app.get('/api/swarm/:id', auth, (req, res) => {
    const j = jobs.get(req.params.id);
    if (!j) return res.status(404).json({ error: 'not found' });
    res.json({ id: j.id, kind: j.kind, goal: j.goal, status: j.status, error: j.error, result: j.result, events: j.events });
  });
  app.delete('/api/swarm/:id', auth, (req, res) => res.json({ cancelled: jobs.cancel(req.params.id) }));
}

function bus_on(send, req, res) {
  jobs.bus.on('event', send);
  const beat = setInterval(() => res.write(': beat\n\n'), 25000);
  req.on('close', () => { jobs.bus.off('event', send); clearInterval(beat) });
}
