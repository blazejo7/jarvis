// Approval gate for anything with a side effect (send, delete, deploy, spend, write).
// The model can only *propose*; approval comes from the user's own next message ("yes")
// in the same session, or from POST /api/approvals/:id in the UI. Never from the model.
import crypto from 'node:crypto';

const TTL = 10 * 60 * 1000;
const pending = new Map(); // id -> { id, sessionId, channel, tool, summary, details, run, at }
const YES = /^\s*(yes|yeah|yep|yup|sure|ok(ay)?|do it|go ahead|go for it|send it|confirm(ed)?|approved?|please do|affirmative)\b/i;
const NO = /^\s*(no|nope|nah|don'?t|cancel|stop|abort|wait|hold on|never ?mind)\b/i;

function sweep() { const now = Date.now(); for (const [id, p] of pending) if (now - p.at > TTL) pending.delete(id) }

export function requestApproval({ sessionId, channel, tool, summary, details, run }) {
  sweep();
  // One pending action per session: a new proposal replaces the old one.
  for (const [id, p] of pending) if (p.sessionId === sessionId) pending.delete(id);
  const id = crypto.randomBytes(6).toString('hex');
  pending.set(id, { id, sessionId, channel, tool, summary, details, run, at: Date.now() });
  const say = `Shall I ${summary}? Say yes to confirm.`;
  return { pending: true, id, say, note: 'Not done yet. Read the "say" text to the user verbatim and wait; only the user can approve.' };
}

export const listPending = () => { sweep(); return [...pending.values()].map(({ run, ...p }) => p) };
export const pendingFor = sessionId => { sweep(); return [...pending.values()].find(p => p.sessionId === sessionId) };

export async function resolveApproval(id, approve) {
  const p = pending.get(id);
  if (!p) return { error: 'No such pending action (it may have expired).' };
  pending.delete(id);
  if (!approve) return { cancelled: true, tool: p.tool };
  try { return { done: true, tool: p.tool, result: await p.run() } }
  catch (e) { return { done: false, tool: p.tool, error: String(e.message || e) } }
}

// Called by the brain before each user turn. Returns null, or the outcome of the user's yes/no.
export async function answerPending(sessionId, text) {
  const p = pendingFor(sessionId);
  if (!p) return null;
  if (YES.test(text)) return { summary: p.summary, ...(await resolveApproval(p.id, true)) };
  if (NO.test(text)) return { summary: p.summary, ...(await resolveApproval(p.id, false)) };
  pending.delete(p.id); // anything else drops it
  return { summary: p.summary, dropped: true };
}
