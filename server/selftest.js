// After each deploy, Jarvis runs Szymon's everyday asks through his own brain in a scratch conversation and
// reports any that fail on /api/health (selfTest). Read-only asks only: nothing is sent, booked or called.
// Runs once per deployed commit (Railway's RAILWAY_GIT_COMMIT_SHA); SELFTEST=off disables it.
import { converse, endSession } from './brain.js';
import { kv } from './memory.js';
import { here } from './here.js';

export const selfTest = { at: 0, commit: '', results: [], running: false };
const ASKS = [
  ['brief', ['give me a brief']],
  ['food then directions', ['give me a food spot nearby', 'give me directions to the first one']],
  ['business dashboard', ['show me the business dashboard']],
  ['email', ['any important emails today?']],
  ['weather', ["what's the weather like?"]],
  ['calendar', ["what's on my calendar today?"]],
];

export async function runSelfTest({ force = false } = {}) {
  const commit = process.env.RAILWAY_GIT_COMMIT_SHA || 'local';
  if (selfTest.running || process.env.SELFTEST === 'off') return selfTest;
  if (!force && kv.get('selfTestCommit') === commit) return Object.assign(selfTest, kv.get('selfTest') || {});
  selfTest.running = true; selfTest.results = [];
  const h = here() || {};
  const where = { tz: h.tz || process.env.TZ || '', city: h.city || '', lat: h.lat, lon: h.lon };
  for (const [name, turns] of ASKS) {
    const sessionId = 'selftest:' + name, t0 = Date.now();
    let ok = true, said = '', shown = [], err = '';
    try {
      for (const text of turns) {
        said = await converse({ sessionId, text, channel: 'web', live: true, name: 'Szymon', where, onDisplay: t => shown.push(t), onEvent: e => { if (e?.type === 'show') shown.push(e.tool) } });
        if (/brain (hit a problem|link failed)|glitch|something went wrong/i.test(said)) { ok = false; break }
      }
    } catch (e) { ok = false; err = (e.status ? e.status + ' ' : '') + String(e.message || e).slice(0, 240) }
    endSession(sessionId);
    selfTest.results.push({ name, ok, ms: Date.now() - t0, said: said.slice(0, 160), shown: [...new Set(shown)].slice(0, 4), ...(err ? { err } : {}) });
  }
  Object.assign(selfTest, { at: Date.now(), commit: commit.slice(0, 7), running: false });
  kv.set('selfTest', { at: selfTest.at, commit: selfTest.commit, results: selfTest.results }); kv.set('selfTestCommit', commit);
  console.log('[selftest]', selfTest.results.map(r => `${r.name}:${r.ok ? 'ok' : 'FAIL ' + (r.err || r.said)}`).join(' | '));
  return selfTest;
}
