// After each deploy, Jarvis runs Szymon's everyday asks through his own brain in a scratch conversation and
// reports any that fail on /api/health (selfTest). Read-only asks only: nothing is sent, booked or called.
// Runs once per deployed commit (Railway's RAILWAY_GIT_COMMIT_SHA); SELFTEST=off disables it.
import { converse, endSession } from './brain.js';
import { kv } from './memory.js';
import { here } from './here.js';

// The report is public on /api/health: no email addresses or phone numbers in it.
const scrub = t => String(t || '').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]').replace(/\+?\d[\d\s-]{7,}\d/g, '[number]');
export const selfTest = { at: 0, commit: '', results: [], running: false };
const ASKS = [
  ['brief', ['give me a brief']],
  ['food then directions', ['give me a food spot nearby', 'give me directions to the first one']],
  ['business dashboard', ['show me the business dashboard']],
  ['email', ['any important emails today?']],
  ['weather', ["what's the weather like?"]],
  ['calendar', ["what's on my calendar today?"]],
  ['email follow-up', ['check my emails', 'read me the first one']],
  ['shopify orders', ['how many orders did we get this week?']],
  ['alarms', ['what alarms do I have?']],
  ['news', ["what's in the news?"]],
  ['time', ['what time is it?']],
  ['money', ['how much is 5000 baht in pounds?']],
  ['markets', ["how's the FTSE doing today?"]],
  ['lists', ["what's on my shopping list?"]],
  ['cinema', ["what's on at the cinema tonight?"]],
  ['best time', ["when's the best time for a run today?"]],
  ['spending', ['how much have I spent this week?']],
  ['parcels', ['where are my parcels?']],
  ['visa', ['how many days are left on my visa?']],
  ['dates', ['any birthdays coming up?']],
  ['translate', ['how do I say thank you very much in Thai?']],
  ['trips', ['what trips have I got coming up?']],
  ['reminders', ['what reminders have I got?']],
  ['home', ['is anything left on at home?']],
  ['memory', ['what do you know about me?']],
];

export async function runSelfTest({ force = false } = {}) {
  const commit = process.env.RAILWAY_GIT_COMMIT_SHA || 'local';
  if (selfTest.running || process.env.SELFTEST === 'off') return selfTest;
  if (!force && kv.get('selfTestCommit') === commit) return Object.assign(selfTest, kv.get('selfTest') || {});
  selfTest.running = true; selfTest.results = [];
  const h = here() || {};
  // No device has reported a position since this server started: test from Chiang Mai (where Szymon is, Dec 2026)
  // rather than nowhere, and say so in the report.
  const where = h.lat != null ? { tz: h.tz || process.env.TZ || '', city: h.city || '', lat: h.lat, lon: h.lon } : { tz: 'Asia/Bangkok', city: 'Chiang Mai', lat: 18.7883, lon: 98.9853 };
  selfTest.whereKnown = h.lat != null;
  for (const [name, turns] of ASKS) {
    const sessionId = 'selftest:' + name, t0 = Date.now();
    let ok = true, said = '', shown = [], err = '';
    const steps = []; // per turn: how long, which model, which tools and how long each took (finds the slow part)
    try {
      for (const text of turns) {
        const st = { ms: Date.now(), first: 0, tier: '', tools: [] }; steps.push(st); const t1 = st.ms;
        said = await converse({ sessionId, text, channel: 'web', live: true, name: 'Szymon', where, onDisplay: t => shown.push(t), onEvent: e => { if (e?.type === 'show') shown.push(e.tool) },
          onTier: t => { st.tier = t.tier }, onSentence: () => { if (!st.first) st.first = Date.now() - t1 }, // first spoken words: what the user feels
           onToolDone: t => st.tools.push(t.name + ' ' + (t.ms / 1000).toFixed(1) + 's' + (t.error ? ' ERR ' + scrub(t.error) : '')) });
        st.ms = Date.now() - st.ms;
        if (st.tools.some(t => t.includes(' ERR '))) ok = false;
        if (/brain (hit a problem|link failed)|glitch|something went wrong/i.test(said)) { ok = false; break }
      }
    } catch (e) { ok = false; err = (e.status ? e.status + ' ' : '') + String(e.message || e).slice(0, 240) }
    endSession(sessionId);
    selfTest.results.push({ name, ok, ms: Date.now() - t0, said: scrub(said).slice(0, 160), steps, shown: [...new Set(shown)].slice(0, 4), ...(err ? { err } : {}) });
  }
  Object.assign(selfTest, { at: Date.now(), commit: commit.slice(0, 7), running: false });
  kv.set('selfTest', { at: selfTest.at, commit: selfTest.commit, results: selfTest.results }); kv.set('selfTestCommit', commit);
  console.log('[selftest]', selfTest.results.map(r => `${r.name}:${r.ok ? 'ok' : 'FAIL ' + (r.err || r.said)}`).join(' | '));
  return selfTest;
}
