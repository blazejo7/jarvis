// Every conversation turn, with signs that it went badly, kept on this server only (DATA_DIR/turns/<local date>.jsonl).
// The nightly review (improve.js) reads a day of these and asks Claude what to fix. Nothing here leaves the server
// except through that review. Secrets are redacted before writing; files older than KEEP_DAYS are deleted.
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './memory.js';
import { redact } from './safety.js';
import { localTz } from './here.js';

export const TURNS_DIR = path.join(DATA_DIR, 'turns');
const KEEP_DAYS = Number(process.env.TURNLOG_KEEP_DAYS) || 30;
export const SLOW_FIRST_MS = 3500; // no first words for this long feels like dead air
export const SLOW_TOTAL_MS = 15000;

// "No, that's not what I meant", "I said...", "you misunderstood", "try again".
export const CORRECTION = /\b(no,? (that'?s|thats) not|not what i (meant|said|asked)|that'?s (wrong|not right|incorrect|not it)|you (misunderstood|misheard|got it wrong|didn'?t (get|understand|listen))|i (said|meant|asked)\b|i didn'?t (say|ask)|try again|wrong (one|answer|place|thing)|listen to me|are you (listening|deaf)|what\?+$|huh\??$)/i;
// Jarvis saying it can't do something: a missing skill.
export const UNSUPPORTED = /\b(i can'?t (do|help|access|check|see|book|send|open|control|set)|i (don'?t|do not) have (a way|access|the ability|a tool|any way)|i'?m (not able|unable) to|not (something|a thing) i can|no (tool|skill|way) (for|to)|isn'?t (connected|set up)|not (connected|set up) yet|(can'?t|cannot) reach)\b/i;
export const GLITCH = /brain (hit a problem|link failed)|glitch|something went wrong|systems hiccupped|try again in a moment|not answering right now/i;
// Didn't catch it: Jarvis asking the user to repeat.
export const MISHEARD = /\b(didn'?t (catch|quite catch|hear)|say (that|it) again|could you repeat|come again|sorry,? what)\b/i;

const words = t => new Set(String(t).toLowerCase().replace(/[^a-z0-9à-ÿ\u0e00-\u0e7f ]/g, ' ').split(/\s+/).filter(w => w.length > 2));
export function similar(a, b) {
  const A = words(a), B = words(b);
  if (A.size < 2 || B.size < 2) return 0;
  let n = 0; for (const w of A) if (B.has(w)) n++;
  return n / Math.min(A.size, B.size);
}

const last = new Map(); // sessionId -> { user, at, said }
export const localDate = (t = Date.now(), tz = localTz()) => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(t) } catch { return new Date(t).toISOString().slice(0, 10) } };

/** Which signals does this turn show? Pure, so it can be tested. prev = the session's previous turn, if any. */
export function signalsFor({ user = '', said = '', firstMs = 0, ms = 0, tools = [], error = '' }, prev) {
  const s = [];
  if (CORRECTION.test(user)) s.push('correction');
  if (prev && Date.now() - prev.at < 3 * 60e3 && user.trim().toLowerCase() !== 'yes' && similar(user, prev.user) >= 0.6) s.push('rephrase');
  if (error || GLITCH.test(said)) s.push('error');
  if (tools.some(t => t.error)) s.push('tool_error');
  if (UNSUPPORTED.test(said)) s.push('unsupported');
  if (MISHEARD.test(said)) s.push('misheard');
  if (!String(said).trim() && !error) s.push('silent');
  if ((firstMs && firstMs > SLOW_FIRST_MS) || (!firstMs && ms > SLOW_FIRST_MS)) s.push('slow_start');
  if (ms > SLOW_TOTAL_MS) s.push('slow');
  return s;
}

let swept = 0;
function sweep() {
  if (Date.now() - swept < 6 * 3600e3) return; swept = Date.now();
  try {
    const cut = localDate(Date.now() - KEEP_DAYS * 86400e3);
    for (const f of fs.readdirSync(TURNS_DIR)) if (/^\d{4}-\d{2}-\d{2}\.jsonl$/.test(f) && f.slice(0, 10) < cut) fs.unlinkSync(path.join(TURNS_DIR, f));
  } catch {}
}

/** Record one finished turn. Scratch conversations (self-test) are skipped. Never throws. */
export function logTurn({ sessionId = '', channel = 'web', live = false, user = '', said = '', tier = '', ms = 0, firstMs = 0, tools = [], shown = [], error = '' }) {
  try {
    if (String(sessionId).startsWith('selftest:') || process.env.TURNLOG === 'off') return null;
    if (live && !String(sessionId).startsWith('voice:')) { brainAsks.push({ text: String(user), at: Date.now() }); if (brainAsks.length > 50) brainAsks.shift() }
    const prev = last.get(sessionId);
    const signals = signalsFor({ user, said, firstMs, ms, tools, error }, prev);
    last.set(sessionId, { user, at: Date.now(), said });
    if (last.size > 200) last.delete(last.keys().next().value);
    const rec = {
      at: new Date().toISOString(), session: String(sessionId).replace(/^(\w+):.*/, '$1') + ':' + hash(sessionId), channel, live: !!live,
      user: redact(String(user)).slice(0, 600), said: redact(String(said)).slice(0, 800), tier, ms, firstMs,
      tools: tools.map(t => ({ name: t.name, ms: t.ms, ...(t.error ? { error: redact(String(t.error)).slice(0, 200) } : {}) })),
      shown: [...new Set(shown)].slice(0, 6), signals, ...(error ? { error: redact(String(error)).slice(0, 300) } : {}),
      ...(prev && signals.some(s => s === 'correction' || s === 'rephrase') ? { prevUser: redact(prev.user).slice(0, 300), prevSaid: redact(prev.said).slice(0, 400) } : {}),
    };
    fs.mkdirSync(TURNS_DIR, { recursive: true });
    fs.appendFileSync(path.join(TURNS_DIR, localDate() + '.jsonl'), JSON.stringify(rec) + '\n');
    sweep();
    return rec;
  } catch (e) { console.error('[turnlog]', e.message); return null }
}

// Live voice: the speech model answers small talk itself and only hands real asks to the brain (converse(), logged
// above). Without this, everything it says on its own, and every "no, I said..." to it, is invisible to the review.
const brainAsks = []; // recent live asks the brain already logged, so a handed-over ask isn't counted twice
const WAKE_ONLY = /^\s*(hey\s+|ok(ay)?\s+)?jarvis[\s.,!?]*$/i;
/** Log a live voice conversation (the transcript the device saves at the end of a session) as turns. Never throws. */
export function logVoiceTurns(list) {
  try {
    const out = [], items = (Array.isArray(list) ? list : []).filter(t => t && typeof t.text === 'string' && t.text.trim());
    for (let i = 0; i < items.length;) {
      if (items[i].role !== 'user') { i++; continue }
      const user = [], said = [];
      while (i < items.length && items[i].role === 'user') { const t = items[i++].text.trim(); if (!WAKE_ONLY.test(t)) user.push(t) }
      while (i < items.length && items[i].role !== 'user') said.push(items[i++].text.trim());
      const u = user.join(' ');
      if (!u) continue;
      const cut = Date.now() - 10 * 60e3;
      if (brainAsks.some(a => a.at > cut && (similar(a.text, u) >= 0.6 || a.text.trim().toLowerCase() === u.toLowerCase()))) continue;
      const r = logTurn({ sessionId: 'voice:live', channel: 'voice', live: true, user: u, said: said.join(' '), tier: 'live' });
      if (r) out.push(r);
    }
    return out;
  } catch (e) { console.error('[turnlog] voice', e.message); return [] }
}
const hash = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return (h >>> 0).toString(36).slice(0, 5) };

/** One local day of turns (YYYY-MM-DD). */
export function readTurns(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) return [];
  try { return fs.readFileSync(path.join(TURNS_DIR, date + '.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => { try { return JSON.parse(l) } catch { return null } }).filter(Boolean) } catch { return [] }
}
export const turnDays = () => { try { return fs.readdirSync(TURNS_DIR).filter(f => f.endsWith('.jsonl')).map(f => f.slice(0, 10)).sort() } catch { return [] } };

/** Numbers for a day: how many turns, how many flagged, latency, worst tools. */
export function dayStats(turns) {
  const pct = (a, p) => a.length ? a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))] : 0;
  const firsts = turns.map(t => t.firstMs || t.ms).filter(Boolean), totals = turns.map(t => t.ms).filter(Boolean);
  const bySignal = {}, toolErr = {}, toolMs = {};
  for (const t of turns) {
    for (const s of t.signals || []) bySignal[s] = (bySignal[s] || 0) + 1;
    for (const x of t.tools || []) { (toolMs[x.name] ||= []).push(x.ms); if (x.error) toolErr[x.name] = (toolErr[x.name] || 0) + 1 }
  }
  const slowTools = Object.entries(toolMs).map(([n, a]) => [n, pct(a, 0.5), a.length]).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name, p50, n]) => ({ name, p50, n }));
  return { turns: turns.length, flagged: turns.filter(t => t.signals?.length).length, bySignal, firstWordsP50: pct(firsts, 0.5), firstWordsP90: pct(firsts, 0.9), totalP90: pct(totals, 0.9), toolErrors: toolErr, slowTools };
}
