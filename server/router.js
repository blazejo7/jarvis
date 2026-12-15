// The model hierarchy. Decides who answers each request:
//   free  -> a free model (Groq / NVIDIA Nemotron / OpenRouter / Ollama): quick, everyday asks
//   claude -> Claude Haiku: real conversation, multi-step, anything the free tier fumbles
//   deep  -> a stronger Claude model: analysis, writing, code, "think hard"
// The free tier can also hand a request up itself (escalate_to_claude), and every
// escalation is remembered so similar requests go straight to Claude next time.
// Complexity scoring is adapted from OpenJarvis's learning/routing/complexity.py (Apache-2.0).
import { kv } from './memory.js';

const CODE = /```|`[^`]+`|\bdef\s|\bclass\s|\bimport\s|\bfunction\s|\bconst\s|=>|#include|\b(code|script|regex|sql|bug|debug|program)\b/i;
const MATH = /\bsolve\b|\bintegral\b|\bequation\b|\bproof\b|\bderivative\b|\bmatrix\b|\btheorem\b|\bprobability\b|\bstatistic/i;
const REASON = /\bexplain\b|\banaly[sz]e\b|\bcompare\b|\bwhy\b|\bstep[- ]by[- ]step\b|\breason\b|\bpros and cons\b|\btrade-?offs?\b|\bevaluate\b|\bstrategy\b|\bplan\b|\badvice\b|\bshould i\b/i;
const MULTI = /\bstep\s*\d|,\s*(and\s+)?then\b|\b(and also|additionally|furthermore)\b|\bfirst\b[\s\S]*\bthen\b|\bthen\b[\s\S]*\bthen\b/i;
const CREATIVE = /\b(write|draft|compose|create|design)\b[\s\S]*\b(essay|story|article|report|poem|email|letter|plan|speech|business|proposal|post)\b/i;
const ASK_CLAUDE = /\b(ask|use|get|switch to) claude\b|\bthink (hard|harder|carefully|deeply)\b|\bdeep dive\b|\bin (full )?detail\b|\bproperly\b/i;
const QUICK = /^(hi|hello|hey|thanks|thank you|cheers|good (morning|evening|night)|what(?:'s| is) the (time|date)|how are you|show|open|close|map|globe|weather|bitcoin|define|who is|what is|where is)\b/i;
// "That's wrong", "not good enough": the user is unhappy with the last free answer.
export const UNHAPPY = /^\s*(that'?s (wrong|not right|incorrect|not it)|wrong|no,? that'?s|not good enough|try again|you'?re wrong|that'?s rubbish|ask claude)\b/i;

export function score(text) {
  const t = String(text);
  let s = 0;
  const len = t.length;
  s += 0.20 * (len < 25 ? 0 : len < 100 ? 0.3 : len < 300 ? 0.6 : len < 800 ? 0.8 : 1);
  const code = CODE.test(t), math = MATH.test(t);
  s += 0.25 * (code && math ? 1 : math ? 0.8 : code ? 0.7 : 0);
  const reason = REASON.test(t), multi = MULTI.test(t);
  s += 0.25 * (reason && multi ? 1 : multi ? 0.8 : reason ? 0.6 : 0);
  const parts = (t.match(/\?/g) || []).length;
  s += 0.15 * (parts <= 1 ? 0 : parts <= 3 ? 0.5 : 1);
  s += 0.15 * (CREATIVE.test(t) ? 0.7 : 0);
  return Math.min(1, s);
}

// A rough fingerprint of a request, for learning which kinds of asks need Claude.
const STOP = new Set('a an the to of for in on at is are be me my i you your it this that and or with please can could would jarvis hey ok what how'.split(' '));
export const signature = t => [...new Set(String(t).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !STOP.has(w)))].sort();
const overlap = (a, b) => a.filter(w => b.includes(w)).length;

function learned() { return kv.get('escalations') || [] }
export function learnEscalation(text, why = 'escalated') {
  const sig = signature(text);
  if (sig.length < 2) return;
  const list = learned().filter(e => e.sig.join(' ') !== sig.join(' '));
  list.push({ sig, why, at: Date.now() });
  kv.set('escalations', list.slice(-300));
}
const wasEscalated = text => { const s = signature(text); return s.length >= 2 && learned().some(e => overlap(e.sig, s) >= Math.min(3, e.sig.length)) };

/** Pick a tier for one request. `have` = { free: bool, claude: bool }. */
export function route(text, have) {
  if (!have.claude) return { tier: 'free', why: 'no Claude key' };
  if (!have.free) return { tier: 'claude', why: 'no free models set' };
  if (ASK_CLAUDE.test(text)) return { tier: 'deep', why: 'asked for Claude' };
  const s = score(text);
  if (s >= 0.35) return { tier: 'deep', why: `hard (${s.toFixed(2)})` };
  if (wasEscalated(text)) return { tier: 'claude', why: 'learned: similar asks needed Claude' };
  if (QUICK.test(text.trim()) || s < 0.12) return { tier: 'free', why: `quick (${s.toFixed(2)})` };
  return { tier: 'claude', why: `normal (${s.toFixed(2)})` };
}

// Speed stats per model, so the HUD (and you) can see who is pulling their weight.
export function recordStat(model, ms, ok) {
  const st = kv.get('stats') || {};
  const s = st[model] ||= { n: 0, fail: 0, avgMs: 0 };
  s.n++; if (!ok) s.fail++;
  s.avgMs = Math.round(s.avgMs + (ms - s.avgMs) / s.n);
  kv.set('stats', st);
}
export const stats = () => ({ models: kv.get('stats') || {}, learnedEscalations: learned().length });
