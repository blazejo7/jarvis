// Nightly self-improvement review. Every night at IMPROVE_HOUR (default 3 am) in Szymon's live time zone, Jarvis
// reads yesterday's turn log (turnlog.js: corrections, rephrases, errors, slow replies, asks it couldn't do), plus the
// post-deploy self-test, and asks Claude for a ranked list of concrete fixes. The list is saved on this server
// (DATA_DIR/improve/<date>.json). A scheduled Claude Code task reads /api/improve/plan each night, implements the top
// fixes in the repo, tests them and merges (docs/self-improve/README.md). Raw turns never leave this server except to
// Claude for the review; the plan itself is written as generic engineering tasks with no personal details.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DATA_DIR, kv } from './memory.js';
import { readTurns, dayStats, localDate, turnDays } from './turnlog.js';
import { localTz } from './here.js';
import { askTier } from './brain.js';
import { selfTest } from './selftest.js';
import { registerTools } from './tools.js';

const DIR = path.join(DATA_DIR, 'improve');
const HOUR = Number(process.env.IMPROVE_HOUR ?? 3);
const LOGFILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'self-improve', 'log.md');
export const scrub = t => String(t ?? '').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]').replace(/\+?\d[\d\s().-]{7,}\d/g, '[number]').replace(/https?:\/\/\S+/g, '[link]');

const SYSTEM = `You review a day of conversations between Szymon and Jarvis, his personal voice assistant (vanilla JS web app + Node server: brain.js converse() routes to free models / Claude Haiku / Sonnet with ~70 tools; live voice via GPT-Live delegating to the brain; panels render results visually; phone line; Telegram).
Each turn shows the user's words, what Jarvis said, timings (firstMs = time to first spoken words), tools called (with errors) and failure signals: correction, rephrase (user repeated themselves = Jarvis misunderstood), error, tool_error, unsupported (Jarvis said it can't), misheard, silent, slow_start, slow.
Find the root causes behind the failures and propose concrete code improvements, ranked by how much they would improve Szymon's daily experience. Speed (instant first words, no dead air), understanding him first time, and asks Jarvis should handle but can't, matter most.
Rules:
- Each item must be a specific, implementable engineering task (what to change, where it probably lives, how to verify), not advice. Group repeated failures into one item.
- Write items as generic engineering tasks. Never include personal details: no names of people, email addresses, phone numbers, addresses, message or email contents, amounts or account details. Paraphrase asks generically (e.g. "asking for a cafe near a named street").
- Mark autoFix false for anything that needs a new paid service, a new account/API key, Szymon's decision, or touches money, bookings, sending messages or deleting data.
- If the day shows no real problems, return an empty items list.
Reply with JSON only: {"summary":"one or two sentences","items":[{"title":"...","problem":"what went wrong and how often","evidence":["turn numbers"],"fix":"concrete change","area":"file or module guess","verify":"how to test it","impact":1-5,"effort":"small|medium|large","autoFix":true|false}]} with at most 8 items, best first.`;

/** Compact, numbered view of a day for the reviewer: every flagged turn (with what came before), the rest as one line. */
export function digest(turns, { maxFlagged = 70, maxOther = 60 } = {}) {
  const lines = []; let flagged = 0, other = 0;
  turns.forEach((t, i) => {
    const n = '#' + (i + 1);
    if (t.signals?.length && flagged++ < maxFlagged) {
      lines.push(`${n} [${t.channel}${t.live ? ' live' : ''} ${t.tier || '-'} first ${t.firstMs || '-'}ms total ${t.ms}ms] signals: ${t.signals.join(', ')}`);
      if (t.prevUser) lines.push(`   before: user "${t.prevUser}" / jarvis "${t.prevSaid || ''}"`);
      lines.push(`   user: "${t.user}"`, `   jarvis: "${t.said}"${t.error ? ' ERROR ' + t.error : ''}`);
      if (t.tools?.length) lines.push('   tools: ' + t.tools.map(x => `${x.name} ${(x.ms / 1000).toFixed(1)}s${x.error ? ' ERR ' + x.error : ''}`).join('; '));
    } else if (!t.signals?.length && other++ < maxOther) lines.push(`${n} ok ${t.firstMs || t.ms}ms: "${String(t.user).slice(0, 100)}"${t.tools?.length ? ' -> ' + t.tools.map(x => x.name).join(',') : ''}`);
  });
  return lines.join('\n');
}

export function parsePlan(text) {
  const m = String(text).match(/\{[\s\S]*\}/);
  if (!m) throw new Error('reviewer gave no JSON');
  const j = JSON.parse(m[0]);
  const items = (Array.isArray(j.items) ? j.items : []).slice(0, 8).map((x, i) => ({
    rank: i + 1, title: scrub(x.title).slice(0, 160), problem: scrub(x.problem).slice(0, 600), evidence: (x.evidence || []).map(String).slice(0, 12),
    fix: scrub(x.fix).slice(0, 900), area: scrub(x.area).slice(0, 160), verify: scrub(x.verify).slice(0, 400),
    impact: Math.max(1, Math.min(5, Number(x.impact) || 1)), effort: ['small', 'medium', 'large'].includes(x.effort) ? x.effort : 'medium', autoFix: x.autoFix !== false,
  }));
  return { summary: scrub(j.summary).slice(0, 400), items };
}

let running = false;
/** Review one local day (default: yesterday where Szymon is). ask = model call, swappable in tests. */
export async function review({ date, ask = (sys, user) => askTier('deep', { system: sys, messages: [{ role: 'user', content: user }], maxTokens: 4000 }) } = {}) {
  if (running) return { running: true };
  running = true;
  try {
    date ||= localDate(Date.now() - 86400e3);
    const turns = readTurns(date), stats = dayStats(turns);
    const failedSelfTest = (selfTest.results || []).filter(r => !r.ok).map(r => `${r.name}: ${scrub(r.err || r.said).slice(0, 160)}`);
    let plan = { summary: 'No conversations logged that day.', items: [] };
    if (stats.flagged || failedSelfTest.length) {
      const user = `Day ${date} (${localTz()}). ${stats.turns} turns, ${stats.flagged} flagged.\nStats: ${JSON.stringify(stats)}\n` +
        (failedSelfTest.length ? `Post-deploy self-test failures:\n${failedSelfTest.join('\n')}\n` : '') + `\nTurns:\n${digest(turns)}`;
      plan = parsePlan(await ask(SYSTEM, user.slice(0, 60000)));
    } else if (stats.turns) plan.summary = `${stats.turns} turns, none flagged.`;
    const out = { date, generatedAt: new Date().toISOString(), tz: localTz(), stats, selfTestFailures: failedSelfTest.length, ...plan };
    fs.mkdirSync(DIR, { recursive: true });
    fs.writeFileSync(path.join(DIR, date + '.json'), JSON.stringify(out, null, 1));
    kv.set('improveLast', date);
    console.log(`[improve] ${date}: ${stats.turns} turns, ${stats.flagged} flagged, ${out.items.length} improvements`);
    return out;
  } finally { running = false }
}
export const readPlan = date => { try { return JSON.parse(fs.readFileSync(path.join(DIR, (date || kv.get('improveLast')) + '.json'), 'utf8')) } catch { return null } };

/** What the nightly coding run shipped (docs/self-improve/log.md in the repo, newest last). */
export function shipped(n = 3) {
  try { return fs.readFileSync(LOGFILE, 'utf8').split(/\n(?=## )/).filter(s => s.startsWith('## ')).slice(-n).join('\n').slice(0, 3000) } catch { return '' }
}

// Every 15 minutes: once it is past IMPROVE_HOUR where Szymon is, review yesterday if that hasn't been done.
export function startImprove() {
  if (process.env.IMPROVE === 'off') return;
  const tick = () => {
    const tz = localTz(), now = Date.now();
    const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }).format(now));
    const yesterday = localDate(now - 86400e3, tz);
    if (hour < HOUR || (kv.get('improveLast') || '') >= yesterday) return;
    const tried = kv.get('improveTried') || {}; // at most 3 attempts a night, so a broken review can't keep spending
    if (tried.date === yesterday && tried.n >= 3) return;
    kv.set('improveTried', { date: yesterday, n: tried.date === yesterday ? tried.n + 1 : 1 });
    review({ date: yesterday }).catch(e => console.error('[improve] review failed', e.message));
  };
  setTimeout(tick, 90e3);
  setInterval(tick, 15 * 60e3).unref?.();
}

export function mountImprove(app, auth) {
  // For the nightly Claude Code run. Generic engineering tasks only (no turns, no personal details); if IMPROVE_KEY
  // is set it must be sent as ?key= or a bearer token.
  app.get('/api/improve/plan', (req, res) => {
    const key = process.env.IMPROVE_KEY;
    if (key && req.query.key !== key && (req.get('authorization') || '') !== 'Bearer ' + key) return res.status(401).json({ error: 'unauthorized' });
    const p = readPlan(req.query.date && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date) ? req.query.date : undefined);
    if (!p) return res.json({ date: null, items: [], note: 'No review yet.' });
    const { stats } = p;
    res.json({ date: p.date, generatedAt: p.generatedAt, summary: p.summary, stats: { turns: stats.turns, flagged: stats.flagged, bySignal: stats.bySignal, firstWordsP50: stats.firstWordsP50, firstWordsP90: stats.firstWordsP90, toolErrors: stats.toolErrors, slowTools: stats.slowTools }, items: p.items, days: turnDays().length });
  });
  app.get('/api/improve', auth, (req, res) => res.json(readPlan(req.query.date) || { items: [] }));
  app.post('/api/improve/run', auth, async (req, res) => {
    try { res.json(await review({ date: /^\d{4}-\d{2}-\d{2}$/.test(req.body?.date || '') ? req.body.date : undefined })) } catch (e) { res.status(500).json({ error: e.message }) }
  });
  app.get('/api/turns', auth, (req, res) => {
    const date = String(req.query.date || localDate()), t = readTurns(date);
    res.json({ date, days: turnDays(), stats: dayStats(t), turns: req.query.flagged ? t.filter(x => x.signals?.length) : t.slice(-200) });
  });
}

registerTools([{
  name: 'self_improvement',
  description: 'What Jarvis noticed going wrong in recent conversations and what it has improved about itself overnight. Use for "what did you improve last night", "how are you getting better", "what went wrong yesterday", "what are you working on".',
  input_schema: { type: 'object', properties: {}, additionalProperties: false },
  run: async () => {
    const p = readPlan();
    return { lastReview: p ? { date: p.date, summary: p.summary, turns: p.stats?.turns, flagged: p.stats?.flagged, todo: p.items.slice(0, 5).map(i => i.title) } : null, shippedRecently: shipped(3) || 'Nothing shipped by the nightly run yet.', note: 'Answer in two or three spoken sentences.' };
  },
}]);
