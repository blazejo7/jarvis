// Background jobs: Jarvis answers instantly ("On it, sir"), the swarm or council works
// behind, and every step is streamed to any open screen. Finished results can ring the phone.
import { EventEmitter } from 'node:events';
import crypto from 'node:crypto';
import { runSwarm } from './swarm.js';
import { runCouncil } from './council.js';

export const bus = new EventEmitter();
bus.setMaxListeners(50);

const jobs = new Map(); // id -> job, newest last
const MAX_JOBS = 50;
const MAX_RUNNING = Number(process.env.SWARM_MAX_JOBS) || 3;

let notifier = null; // async (job) => void, e.g. phone call; set by index.js
export const setNotifier = fn => { notifier = fn };

const pub = j => ({ id: j.id, kind: j.kind, goal: j.goal, status: j.status, createdAt: j.createdAt, finishedAt: j.finishedAt, spoken: j.result?.final?.spoken, error: j.error });
export const list = () => [...jobs.values()].reverse().map(pub);
export const get = id => jobs.get(id);
export const running = () => [...jobs.values()].filter(j => j.status === 'running').length;

/** Start a job; returns at once. kind: 'swarm' | 'council' | 'debate'. */
export function start({ kind = 'swarm', goal, context = '', sessionId = '', channel = 'web', notify = 'screen', run } = {}) {
  goal = String(goal || '').trim().slice(0, 4000);
  if (!goal) throw new Error('goal required');
  if (running() >= MAX_RUNNING) throw new Error(`Already running ${MAX_RUNNING} swarms; wait for one to finish`);
  const job = { id: crypto.randomUUID().slice(0, 8), kind, goal, context, sessionId, channel, notify, status: 'running', createdAt: new Date().toISOString(), events: [], ac: new AbortController() };
  jobs.set(job.id, job);
  while (jobs.size > MAX_JOBS) jobs.delete(jobs.keys().next().value);

  const emit = ev => {
    const e = { job: job.id, t: Date.now(), ...ev };
    job.events.push(e);
    if (job.events.length > 300) job.events.shift();
    bus.emit('event', e);
  };
  emit({ type: 'job_start', kind, goal });

  const runner = run || (kind === 'swarm'
    ? () => runSwarm(goal, { emit, context, signal: job.ac.signal })
    : () => runCouncil(goal, { emit, context, debate: kind === 'debate' }));

  job.promise = (async () => {
    try {
      job.result = await runner({ emit });
      job.status = 'done';
      emit({ type: 'job_done', spoken: job.result.final?.spoken, report: job.result.final?.report });
    } catch (e) {
      job.status = 'failed';
      job.error = String(e.message || e);
      emit({ type: 'job_error', error: job.error });
    } finally {
      job.finishedAt = new Date().toISOString();
      if (notifier) notifier(job).catch?.(() => {});
    }
    return job;
  })();
  return pub(job);
}

export function cancel(id) {
  const j = jobs.get(id);
  if (!j || j.status !== 'running') return false;
  j.ac.abort();
  return true;
}

/** Finished results not yet read out, for the brain to report ("what did the swarm find?"). */
export function unread(sessionId) {
  const out = [];
  for (const j of jobs.values()) if (j.status !== 'running' && !j.read && (!sessionId || j.sessionId === sessionId || !j.sessionId)) { j.read = true; out.push(pub(j)) }
  return out;
}
