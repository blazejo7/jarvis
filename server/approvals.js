// Approval gate: anything with a side effect (shutting down your PC, sending a message,
// spending money) is held until YOU say yes. The read-back is written by code, not the
// model, so you approve exactly what will happen (idea from OpenUltron).
// Approval only comes from the user: their next message saying yes, or the UI button
// (POST /api/approvals/:id). The model can never approve its own request.
import crypto from 'node:crypto';
import { logAction } from './actions.js';
import { YES, NO } from './safety.js';

const pending = new Map(); // id -> { id, sessionId, channel, tool, summary, details, run, at }
const TTL = 10 * 60 * 1000;

export function requestApproval({ sessionId = '', channel = '', tool, summary, details = {}, run }) {
  for (const [id, p] of pending) if (p.sessionId === sessionId || Date.now() - p.at > TTL) pending.delete(id); // one at a time per session
  const id = crypto.randomUUID();
  pending.set(id, { id, sessionId, channel, tool, summary, details, run, at: Date.now() });
  logAction({ channel, tool: 'approval-requested:' + tool, args: details, result: summary });
  return { pending: true, id, say: `Shall I ${summary}? Say yes to confirm, or no to cancel.` };
}

export const listPending = () => [...pending.values()].filter(p => Date.now() - p.at <= TTL).map(({ run, ...p }) => p);
export const pendingFor = sessionId => [...pending.values()].find(p => p.sessionId === sessionId && Date.now() - p.at <= TTL);

export async function resolveApproval(id, approve) {
  const p = pending.get(id);
  if (!p) return { ok: false, error: 'No such pending action (it may have expired).' };
  pending.delete(id);
  if (!approve) { logAction({ channel: p.channel, tool: 'declined:' + p.tool, args: p.details, result: 'cancelled' }); return { ok: true, approved: false, say: 'Cancelled.' } }
  let result;
  try { result = await p.run() } catch (e) { result = { error: String(e.message || e) } }
  logAction({ channel: p.channel, tool: 'approved:' + p.tool, args: p.details, result });
  const say = typeof result === 'string' ? result : result?.say || (result?.error ? `That didn't work: ${result.error}` : 'Done.');
  return { ok: true, approved: true, result, say };
}

/** Called at the start of each user turn. Returns a reply if the message answered a pending approval. */
export async function answerPending(sessionId, text) {
  const p = pendingFor(sessionId);
  if (!p) return null;
  if (YES.test(text)) return (await resolveApproval(p.id, true)).say;
  if (NO.test(text)) return (await resolveApproval(p.id, false)).say;
  pending.delete(p.id); // anything else: dropped, and the message is handled normally
  return null;
}
