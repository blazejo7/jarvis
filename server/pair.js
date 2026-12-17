// Link a new device to Jarvis by voice, without typing the token.
// A linked screen says "link a device" and reads out an 8 digit code; or the new device asks for one,
// and the code is spoken on every linked screen, sent on Telegram if paired, and written to the server log.
// The new device hears the digits and swaps them for the token. Codes last 10 minutes, allow 3 tries each,
// and pairing locks for the day after 30 wrong codes, so guessing is hopeless.
import crypto from 'node:crypto';

const LIFE = 10 * 60e3, TRIES = 3, DAY_FAILS = 30, REQ_GAP = 20e3;
let pending = null; // { code, until, tries }
let fails = { day: '', n: 0 };
let lastReq = 0;

const today = () => new Date().toISOString().slice(0, 10);
const locked = () => fails.day === today() && fails.n >= DAY_FAILS;
export const spoken = code => code.match(/../g).join(' '); // "48 15 22 90"
function newCode() {
  pending = { code: String(crypto.randomInt(0, 1e8)).padStart(8, '0'), until: Date.now() + LIFE, tries: 0 };
  return pending.code;
}

export function claim(raw) {
  if (locked()) return { error: 'Linking is locked for today after too many wrong codes.' };
  const code = String(raw || '').replace(/\D/g, '');
  if (!pending || Date.now() > pending.until) { pending = null; return { error: 'There is no link code waiting. Ask for a new one.' } }
  const ok = code.length === 8 && crypto.timingSafeEqual(Buffer.from(code), Buffer.from(pending.code));
  if (ok) { pending = null; return { ok: true } }
  if (fails.day !== today()) fails = { day: today(), n: 0 };
  fails.n++;
  if (++pending.tries >= TRIES) { pending = null; return { error: 'That code did not match, and it has now expired. Ask for a new one.' } }
  return { error: 'That code did not match. Try once more.' };
}

/** Routes. token() returns the JARVIS_TOKEN; announce(code) tells linked screens / Telegram. */
export function mountPair(app, auth, { token, announce = () => {} }) {
  // From a linked device: make a code and read it out there.
  app.post('/api/pair/start', auth, (req, res) => {
    if (locked()) return res.status(429).json({ error: 'Linking is locked for today.' });
    const code = newCode();
    res.json({ code, say: `Your link code is ${spoken(code)}. Say it to the other device within ten minutes.` });
  });
  // From a new device: ask for a code to be shown where only the owner can see it.
  app.post('/api/pair/request', (req, res) => {
    if (!token()) return res.status(503).json({ error: 'The server has no JARVIS_TOKEN set yet.' });
    if (locked()) return res.status(429).json({ error: 'Linking is locked for today.' });
    if (pending && Date.now() < pending.until && Date.now() - lastReq < REQ_GAP) return res.json({ ok: true, reused: true });
    lastReq = Date.now();
    const code = newCode();
    console.log(`[pair] LINK CODE ${spoken(code)} (a device asked to link; valid 10 minutes)`);
    try { announce(code) } catch {}
    res.json({ ok: true });
  });
  app.post('/api/pair/claim', (req, res) => {
    const r = claim(req.body?.code);
    if (!r.ok) return res.status(r.error?.includes('locked') ? 429 : 400).json(r);
    res.json({ token: token() });
  });
}
