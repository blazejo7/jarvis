// Runs every skill in a pack against the real APIs with a fake HUD, and checks that each API
// answers browsers (CORS). Usage: node plugins/test-pack.mjs packs/space.js [skill_id]
// Needs: NODE_USE_ENV_PROXY=1 when behind a proxy.
import path from 'node:path'; import { pathToFileURL, fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
globalThis.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null }, setItem(k, v) { this._d[k] = String(v) }, removeItem(k) { delete this._d[k] } };

const { k: real } = await import(pathToFileURL(path.join(here, 'kit.js')));
const ORIGIN = 'https://blazejo7.github.io';
let log = [];
async function cfetch(url, headers = {}) {
  const r = await fetch(url, { headers: { origin: ORIGIN, ...headers }, signal: AbortSignal.timeout(15000) });
  const ao = r.headers.get('access-control-allow-origin');
  if (!ao || (ao !== '*' && ao !== ORIGIN)) log.push(`NO CORS: ${url.slice(0, 120)}`);
  if (!r.ok) throw new Error('the source answered ' + r.status);
  return r;
}
const k = {
  ...real,
  async get(url, o = {}) { return (await cfetch(url, o.headers)).json() },
  async text(url) { return (await cfetch(url)).text() },
  panel(title, html) { log.push(`PANEL ${title} (${html.length} chars)`); if (/undefined|NaN|\[object Object\]/.test(html)) log.push('WARN panel html contains undefined/NaN/[object Object]'); return { addEventListener() {}, querySelector: () => ({ set innerHTML(v) {}, set oninput(v) {}, value: '' }), querySelectorAll: () => [] } },
  say(t) { log.push(`SAY ${t}`); if (/undefined|NaN|\[object Object\]/.test(t)) log.push('WARN speech contains undefined/NaN'); return Promise.resolve() },
  status() {}, run(p) { log.push(`RUN ${p}`) }, name: () => 'sir',
  async geocode(q) { const g = await k.get('https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name=' + encodeURIComponent(q)); const r = g.results?.[0]; if (!r) throw new Error('nowhere'); return { lat: r.latitude, lon: r.longitude, name: r.name, country: r.country, cc: r.country_code, tz: r.timezone } },
  async here() { return { lat: 51.5072, lon: -0.1276, name: 'London', cc: 'GB', tz: 'Europe/London' } },
  async mapPoints(t, pts, o = {}) { log.push(`MAPPOINTS ${t} (${(pts || []).length} points)`); if ((pts || []).some(p => !isFinite(+p.lat) || !isFinite(+p.lon))) log.push('WARN mapPoints got a point without lat/lon'); return real.mapPoints.call(this, t, pts, o) },
  map(p) { log.push('MAP ' + p) }, globe(a, b, l) { log.push('GLOBE ' + l) }, lib: async () => {},
};
const file = process.argv[2], only = process.argv[3];
const mod = await import(pathToFileURL(path.resolve(here, file)));
const list = mod.skills || mod.default; let bad = 0;
for (const s of list) {
  if (only && s.id !== only) continue;
  for (const ex of s.examples.slice(0, 2)) {
    log = []; const t = ex.toLowerCase().replace(/[.!?]+$/, ''); const m = t.match(s.re);
    if (!m) { console.log(`✗ ${s.id}: "${ex}" doesn't match`); bad++; continue }
    try { await s.run(m, k, { text: ex }) } catch (e) { log.push('ERROR ' + e.message + (e.cause ? ' (' + e.cause.message + ')' : '')) }
    const fail = log.some(l => /^(ERROR|NO CORS|WARN)/.test(l));
    if (fail) bad++;
    console.log(`${fail ? '✗' : '✓'} ${s.id} "${ex}"\n   ${log.join('\n   ')}`);
  }
}
console.log(bad ? `\n${bad} problem(s)` : '\nall good'); process.exit(bad ? 1 : 0);
