// Shared guards for the business/admin tools (Gmail, Calendar, Shopify, brief, dashboard): every outside call
// has a deadline, failures read as one short human reason, and results fit the brain's 6000-char tool-result
// cap whole (brain.js resultText slices the JSON, so anything longer reaches the model as broken JSON).

// Resolves to fallback (or { error }) instead of hanging or throwing; fallback may be a function of the error.
export function timed(p, ms, fallback) {
  let timer;
  const fb = e => (typeof fallback === 'function' ? fallback(e) : fallback);
  return Promise.race([
    Promise.resolve(p).catch(e => fb(e) ?? { error: short(e) }),
    new Promise(r => { timer = setTimeout(() => r(fb(null) ?? { error: 'timed out' }), ms) }),
  ]).finally(() => clearTimeout(timer));
}
export const short = (e, n = 200) => String(e?.message || e || 'failed').replace(/\s+/g, ' ').trim().slice(0, n);
export const clipText = (s, n) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s };
export const wait = ms => new Promise(r => setTimeout(r, ms));

// Keep whole items from the front until the JSON would pass the budget; say how many were left out.
export function fit(items, budget = 4800) {
  const out = []; let used = 2;
  for (const x of items) { const n = JSON.stringify(x).length + 1; if (used + n > budget) break; out.push(x); used += n }
  return { items: out, more: items.length - out.length };
}
// Any JSON value cut down to a budget, still valid JSON: big values become a clipped string with a note.
export function fitJSON(v, budget = 4800) {
  const s = JSON.stringify(v ?? null);
  return s.length <= budget ? v : { truncated: true, chars: s.length, partial: s.slice(0, budget - 200), note: 'Result too large: ask for fewer fields or a smaller first: count.' };
}

/* ---------- local time ---------- */
export function parts(ms, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(ms).map(x => [x.type, x.value]));
  return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour, mi: +p.minute, s: +p.second };
}
export function zoned(y, mo, d, h = 0, mi = 0, tz, s = 0) {
  const want = Date.UTC(y, mo - 1, d, h, mi, s); let t = want;
  for (let i = 0; i < 3; i++) { const p = parts(t, tz); t -= Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - want }
  return t;
}
// The model often sends local times without an offset ("2026-12-17T09:00" or "2026-12-17"); Google's timeMin/timeMax
// reject those with a 400, so read them as wall-clock time in the user's zone. Times with an offset pass through.
export function toRfc3339(s, tz) {
  const v = String(s || '').trim();
  if (!v) return '';
  if (/[zZ]$|[+-]\d\d:?\d\d$/.test(v) && !Number.isNaN(Date.parse(v))) return new Date(v).toISOString();
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) { const t = Date.parse(v); if (Number.isNaN(t)) throw new Error(`"${v.slice(0, 40)}" is not a date I can read; use YYYY-MM-DDTHH:MM`); return new Date(t).toISOString() }
  return new Date(zoned(+m[1], +m[2], +m[3], +(m[4] || 0), +(m[5] || 0), tz, +(m[6] || 0))).toISOString();
}
