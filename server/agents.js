// Background agents: heavy jobs that run while the fast voice layer keeps talking.
// First agent: deep web research that comes back as a slide briefing with sources.
import Anthropic from '@anthropic-ai/sdk';
import crypto from 'node:crypto';
import { logEvent } from './memory.js';

const client = new Anthropic();
const RESEARCH_MODEL = process.env.RESEARCH_MODEL || 'claude-opus-5-5';
const FORMAT_MODEL = process.env.VOICE_MODEL || 'claude-haiku-5-5';
const jobs = new Map(); // id -> job

const BRIEFING = {
  type: 'object', additionalProperties: false,
  required: ['title', 'spoken_summary', 'slides', 'sources'],
  properties: {
    title: { type: 'string' },
    spoken_summary: { type: 'string', description: 'Two or three sentences Jarvis says out loud.' },
    slides: {
      type: 'array',
      items: { type: 'object', additionalProperties: false, required: ['heading', 'bullets'], properties: { heading: { type: 'string' }, bullets: { type: 'array', items: { type: 'string' } } } },
    },
    sources: {
      type: 'array',
      items: { type: 'object', additionalProperties: false, required: ['title', 'url'], properties: { title: { type: 'string' }, url: { type: 'string' } } },
    },
  },
};

async function research(job) {
  const tools = [
    { type: 'web_search_20260318', name: 'web_search', max_uses: 8 },
    { type: 'web_fetch_20260318', name: 'web_fetch', max_uses: 4 },
  ];
  const messages = [{ role: 'user', content: `Research this thoroughly using the web and write a factual, current briefing with key numbers, dates and named sources: ${job.task}` }];
  let res, container;
  for (let i = 0; i < 6; i++) {
    job.step = i === 0 ? 'searching the web' : 'still digging';
    const stream = client.beta.messages.stream({
      model: RESEARCH_MODEL,
      max_tokens: 32000,
      output_config: { effort: 'medium' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: `Today is ${new Date().toDateString()}. You are the research agent for Jarvis, a personal assistant. Be accurate, cite sources, and prefer recent information.`,
      tools, messages, ...(container ? { container } : {}),
    });
    res = await stream.finalMessage();
    if (res.container?.id) container = res.container.id;
    if (res.stop_reason !== 'pause_turn') break;
    messages.push({ role: 'assistant', content: res.content }); // server resumes automatically
  }
  if (res.stop_reason === 'refusal') throw new Error('The research request was declined.');
  const text = res.content.filter(b => b.type === 'text').map(b => b.text).join('\n');
  const urls = [];
  for (const b of res.content) {
    if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) for (const r of b.content) if (r.url) urls.push({ title: r.title || r.url, url: r.url });
    if (b.type === 'text' && b.citations) for (const c of b.citations) if (c.url) urls.push({ title: c.title || c.url, url: c.url });
  }

  job.step = 'building the briefing';
  const fmt = await client.messages.create({
    model: FORMAT_MODEL,
    max_tokens: 4000,
    output_config: { effort: 'low', format: { type: 'json_schema', schema: BRIEFING } },
    messages: [{ role: 'user', content: `Turn this research into a slide briefing of 4 to 8 slides with 2 to 4 short bullets each. Keep facts exact. Include the most useful sources from the list.\n\nTASK: ${job.task}\n\nRESEARCH:\n${text}\n\nSOURCES:\n${JSON.stringify(urls.slice(0, 30))}` }],
  });
  if (fmt.stop_reason === 'refusal' || fmt.stop_reason === 'max_tokens') throw new Error('Could not format the briefing.');
  return JSON.parse(fmt.content.find(b => b.type === 'text').text);
}

export function startJob(task, kind = 'research') {
  const id = crypto.randomUUID().slice(0, 8);
  const job = { id, kind, task: String(task).slice(0, 500), status: 'running', step: 'starting', startedAt: Date.now() };
  jobs.set(id, job);
  logEvent('agent', `${kind} started: ${job.task}`);
  research(job)
    .then(r => { job.status = 'done'; job.result = r; logEvent('agent', `${kind} done: ${job.task}`) })
    .catch(e => { job.status = 'error'; job.error = String(e.message || e); console.error('agent failed', e) })
    .finally(() => { job.finishedAt = Date.now() });
  // keep the last 50 jobs
  if (jobs.size > 50) jobs.delete(jobs.keys().next().value);
  return job;
}

export const getJob = id => jobs.get(id);
export const listJobs = () => [...jobs.values()].map(({ result, ...j }) => j);

// Tool for the voice brain, in the shape server/tools.js registerTools() expects.
export const agentTools = [{
  name: 'start_research',
  description: 'Start a background research agent for anything that needs current or in-depth information from the web (news, prices, comparisons, "research X", "find out about X"). It runs for a minute or two while you keep talking; the briefing pops up on screen when ready. Tell the user it is underway.',
  input_schema: { type: 'object', properties: { task: { type: 'string' } }, required: ['task'], additionalProperties: false },
  summary: input => `Research: ${input.task}`,
  async run(input, ctx) {
    const job = startJob(input.task);
    ctx?.emit?.({ type: 'agent', id: job.id, task: job.task });
    return { started: true, id: job.id };
  },
}];

export function mountAgents(app, auth) {
  app.post('/api/agents', auth, (req, res) => {
    const task = String(req.body?.task || '').trim();
    if (!task) return res.status(400).json({ error: 'task required' });
    if (!process.env.ANTHROPIC_API_KEY) return res.status(503).json({ error: 'no brain key' });
    const j = startJob(task);
    res.json({ id: j.id, task: j.task });
  });
  app.get('/api/agents', auth, (req, res) => res.json({ jobs: listJobs() }));
  app.get('/api/agents/:id', auth, (req, res) => {
    const j = getJob(req.params.id);
    return j ? res.json(j) : res.status(404).json({ error: 'not found' });
  });
}
