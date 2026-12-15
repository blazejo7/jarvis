// Approval gate: anything with a side effect (send, delete, deploy, spend, shut down your PC)
// is held until YOU say yes. The model can only propose; the read-back is written by code,
// so you approve exactly what will happen (idea from OpenUltron).
// Approval only comes from the user's own next message in the same session ("yes"),
// or from POST /api/approvals/:id in the UI. Never from the model.
import crypto from 'node:crypto';
import { logAction } from './actions.js';
import { YES, NO } from './safety.js';

const TTL = 10 * 60 * 1000;
const pending = new Map(); // id -> { id, sessionId, channel, tool, summary, details, run, at }

function sweep() { const now = Date.now(); for (const [id, p] of pending) if (now - p.at > TTL) pending.delete(id) }

export function requestApproval({ sessionId = '', channel = '', tool, summary, details = {}, run }) {
  sweep();
  // One pending action per session: a new proposal replaces the old one.
  for (const [id, p] of pending) if (p.sessionId === sessionId) pending.delete(id);
  const id = crypto.randomBytes(6).toString('hex');
  pending.set(id, { id, sessionId, channel, tool, summary, details, run, at: Date.now() });
  logAction({ channel, tool: 'approval-requested:' + tool, args: details, result: summary });
  const say = `Shall I ${summary}? Say yes to confirm.`;
  return { pending: true, id, say, note: 'Not done yet. Read the "say" text to the user verbatim and wait; only the user can approve.' };
}

export const listPending = () => { sweep(); return [...pending.values()].map(({ run, ...p }) => p) };
export const pendingFor = sessionId => { sweep(); return [...pending.values()].find(p => p.sessionId === sessionId) };

// Short spoken outcome for a run() result.
function spoken(result) {
  if (typeof result === 'string') return result;
  if (result?.error) return `That didn't work: ${result.error}`;
  return result?.say || 'Done.';
}

/** Returns { done, result, say } | { cancelled, say } | { error }. */
export async function resolveApproval(id, approve) {
  const p = pending.get(id);
  if (!p) return { error: 'No such pending action (it may have expired).' };
  pending.delete(id);
  if (!approve) { logAction({ channel: p.channel, tool: 'declined:' + p.tool, args: p.details, result: 'cancelled' }); return { cancelled: true, tool: p.tool, say: 'Cancelled.' } }
  let out;
  try { const result = await p.run(); out = { done: !result?.error, tool: p.tool, result, ...(result?.error ? { error: String(result.error) } : {}), say: spoken(result) } }
  catch (e) { out = { done: false, tool: p.tool, error: String(e.message || e), say: `That didn't work: ${e.message || e}` } }
  logAction({ channel: p.channel, tool: 'approved:' + p.tool, args: p.details, result: out.result ?? out.error });
  return out;
}

// Called by the brain before each user turn. Returns null, or the outcome of the user's yes/no
// ({ summary, done | cancelled | error | dropped, say? }). "dropped" means the message was about
// something else: the action is discarded and the message is handled normally.
export async function answerPending(sessionId, text) {
  const p = pendingFor(sessionId);
  if (!p) return null;
  if (YES.test(text)) return { summary: p.summary, ...(await resolveApproval(p.id, true)) };
  if (NO.test(text)) return { summary: p.summary, ...(await resolveApproval(p.id, false)) };
  pending.delete(p.id);
  return { summary: p.summary, dropped: true };
}
