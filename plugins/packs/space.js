// Space & science pack: NASA (APOD, Mars rovers, asteroids, EPIC, image library), launches and astronauts
// (Launch Library 2), space weather (NOAA SWPC), sunrise/sunset, and local astronomy maths: moon phases,
// planet positions, periodic table, physical constants, weight and age on other worlds.
export const category = 'space';

const NASA = 'https://api.nasa.gov';
const KEY = 'api_key=DEMO_KEY';
const DEG = Math.PI / 180;
const PL = 'mercury|venus|earth|mars|jupiter|saturn|uranus|neptune|pluto';
const WORLDS = PL + '|the moon|moon|the sun|sun';

// ---------- small helpers ----------
const iso = d => d.toISOString().slice(0, 10);
const fmtDate = (d, tz) => d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', ...(tz ? { timeZone: tz } : {}) });
const fmtTime = (d, tz) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', ...(tz ? { timeZone: tz } : {}) });
const fmtWhen = (d, tz) => d.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', ...(tz ? { timeZone: tz } : {}) });
const spokenDate = d => d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
function until(d) {
  let s = (d - Date.now()) / 1000; const past = s < 0; s = Math.abs(s);
  const dd = Math.floor(s / 86400), hh = Math.floor(s % 86400 / 3600), mm = Math.floor(s % 3600 / 60);
  const t = dd ? `${dd}d ${hh}h` : hh ? `${hh}h ${mm}m` : `${mm}m`;
  return past ? t + ' ago' : 'T-' + t;
}
function untilWords(d) {
  const s = (d - Date.now()) / 1000; if (s < 0) return 'any moment now';
  const dd = Math.floor(s / 86400), hh = Math.floor(s % 86400 / 3600), mm = Math.floor(s % 3600 / 60);
  if (dd >= 2) return `in ${dd} days`;
  if (dd === 1) return `in a day and ${hh} hour${hh === 1 ? '' : 's'}`;
  if (hh) return `in ${hh} hour${hh === 1 ? '' : 's'} and ${mm} minute${mm === 1 ? '' : 's'}`;
  return `in ${mm} minute${mm === 1 ? '' : 's'}`;
}
const isoDur = s => { const m = /P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)D)?/.exec(s || '') || []; return (+m[1] || 0) * 365 + (+m[2] || 0) * 30 + (+m[3] || 0) };
const plain = s => String(s || '').replace(/\s+/g, ' ').trim();
const firstSentence = s => { const t = plain(s); const m = /^(.{20,220}?[.!?])\s/.exec(t + ' '); return m ? m[1] : t.slice(0, 200) };
const normWorld = w => w.replace(/^the /, '');

// ---------- visuals: gauges, gauge rows, pad pins ----------
const gauge = (k, v, max, lbl, col, text) => { const g = k.ui.gauge(v, max, lbl, col).replace('style="color:', 'style="width:100%;max-width:190px;color:'); return text == null ? g : g.replace(/(<text[^>]*>)[^<]*(<\/text>)/, `$1${k.esc(text)}$2`) };
const gauges = gs => `<div style="display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin:6px 0">${gs.filter(Boolean).map(g => `<div style="flex:1 1 130px;max-width:200px;text-align:center">${g}</div>`).join('')}</div>`;
const kpCol = kp => kp >= 7 ? '#ff5050' : kp >= 5 ? '#ff9e3d' : kp >= 4 ? '#ffd166' : '#7dffb0';
const padOk = l => l.pad && isFinite(parseFloat(l.pad.latitude)) && isFinite(parseFloat(l.pad.longitude));
const shortName = l => l.name.split('|')[1]?.trim() || l.name;
// One pin per launch pad; several launches from the same pad share it.
function padPins(k, list, labelOf, colorOf) {
  const by = new Map();
  for (const l of list.filter(padOk)) { const key = l.pad.id ?? l.pad.name; if (!by.has(key)) by.set(key, []); by.get(key).push(l) }
  return [...by.values()].map(ls => ({ lat: parseFloat(ls[0].pad.latitude), lon: parseFloat(ls[0].pad.longitude), color: colorOf ? colorOf(ls[0]) : undefined, size: 1 + Math.min(ls.length, 4) * 0.25,
    label: labelOf(ls[0]) + (ls.length > 1 ? ` (+${ls.length - 1})` : ''),
    info: `<b>${k.esc(ls[0].pad.name)}</b><br>${k.esc(ls[0].pad.location?.name || '')}<br>${ls.map(l => `${k.esc(shortName(l))} · ${k.esc(l.rocket?.configuration?.name || '')}<br><small>${k.esc(fmtWhen(new Date(l.net)))} · ${k.esc(new Date(l.net) > Date.now() ? until(new Date(l.net)) : l.status?.abbrev || '')}</small>`).join('<br>')}` }));
}
// Animated flyby diagram: Earth in the middle, the Moon's orbit, each asteroid sweeping past at its
// closest distance (log scale), faster rocks moving faster. Red = potentially hazardous.
function passSvg(k, list) {
  const W = 640, H = 380, cx = W / 2, cy = H / 2, R = ld => Math.min(178, 30 + 62 * Math.log10(1 + ld));
  const rocks = list.slice(0, 12).map((a, i) => {
    const ang = (i * 137.5 + 20) * DEG, r = R(a.ld), px = cx + r * Math.cos(ang), py = cy + r * Math.sin(ang), dx = -Math.sin(ang), dy = Math.cos(ang), L = 460;
    const path = `M${(px - L * dx).toFixed(1)},${(py - L * dy).toFixed(1)} L${(px + L * dx).toFixed(1)},${(py + L * dy).toFixed(1)}`;
    const dur = (3 + 7 * (1 - Math.min(a.kmh || 40000, 120000) / 120000)).toFixed(1), col = a.haz ? '#ff6b6b' : '#ffd166', dot = (2.5 + Math.log10(Math.max(a.size, 1)) * 1.3).toFixed(1);
    const lx = cx + (r + 10) * Math.cos(ang), ly = cy + (r + 10) * Math.sin(ang);
    return `<path d="${path}" stroke="${col}" stroke-opacity=".18" stroke-dasharray="3 5" fill="none"/>` +
      `<circle r="${dot}" fill="${col}" style="filter:drop-shadow(0 0 5px ${col})"><animateMotion dur="${dur}s" begin="${(i * 0.45).toFixed(2)}s" repeatCount="indefinite" path="${path}"/></circle>` +
      (i < 8 ? `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" fill="${col}" font-size="10" font-family="Rajdhani,sans-serif" text-anchor="${Math.cos(ang) < -0.2 ? 'end' : Math.cos(ang) > 0.2 ? 'start' : 'middle'}">${k.esc(a.name.replace(/^\d+\s+/, ''))} · ${k.esc(k.num(a.ld, 1))} LD</text>` : '');
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;display:block;margin:8px 0;background:radial-gradient(circle at 50% 50%,rgba(40,90,160,.18),transparent 70%);border:1px solid color-mix(in srgb,var(--c) 30%,transparent)">` +
    `<defs><radialGradient id="sxEarth" cx="35%" cy="35%"><stop offset="0" stop-color="#9fe0ff"/><stop offset=".6" stop-color="#1c6fd1"/><stop offset="1" stop-color="#0a2c5a"/></radialGradient></defs>` +
    [1, 10, 50].map(ld => `<circle cx="${cx}" cy="${cy}" r="${R(ld).toFixed(1)}" fill="none" stroke="rgba(255,255,255,${ld === 1 ? .35 : .1})" stroke-dasharray="${ld === 1 ? '4 4' : '2 6'}"/><text x="${cx + 4}" y="${(cy - R(ld) - 3).toFixed(1)}" fill="rgba(255,255,255,.45)" font-size="9" font-family="Orbitron,sans-serif">${ld === 1 ? 'MOON 1 LD' : ld + ' LD'}</text>`).join('') +
    `<g><circle cx="${(cx + R(1)).toFixed(1)}" cy="${cy}" r="4" fill="#ddd"/><animateTransform attributeName="transform" type="rotate" from="0 ${cx} ${cy}" to="360 ${cx} ${cy}" dur="40s" repeatCount="indefinite"/></g>` +
    `<circle cx="${cx}" cy="${cy}" r="13" fill="url(#sxEarth)" style="filter:drop-shadow(0 0 10px #4dabf7)"/>` + rocks + `</svg>`;
}

// ---------- NASA APOD (DEMO_KEY, with a public mirror as a fallback) ----------
let nasaDownUntil = 0; // skip the slow NASA call for a while after it fails
async function apod(k, q = '') {
  if (Date.now() > nasaDownUntil) {
    try { return await k.get(`${NASA}/planetary/apod?${KEY}${q}`, { ttl: q.includes('count') ? 60 : 21600 }) }
    catch (e) { nasaDownUntil = Date.now() + 6e5 }
  }
  { return await k.get(`https://apod.ellanan.com/api?${q.replace(/^&/, '')}`, { ttl: q.includes('count') ? 60 : 21600 }) }
}
const apodOk = a => a && a.url && /^https?:/.test(a.url) && a.title;
function showApod(k, a, label) {
  const img = a.media_type === 'image' ? a.url : a.thumbnail_url;
  const html = k.ui.h(a.title, `${fmtDate(new Date(a.date + 'T12:00:00Z'))}${a.copyright || a.credit ? ' · © ' + plain(a.copyright || a.credit) : ''}`) +
    (img ? k.ui.img(img, a.title) : '') + k.ui.p(plain(a.explanation)) +
    k.ui.links([[a.media_type === 'image' ? 'Full resolution' : 'Watch', a.hdurl || a.url], ['APOD archive', 'https://apod.nasa.gov/apod/archiv.html']]) +
    k.ui.chips(['random space picture', 'astronomy picture of the day', 'earth from space']);
  k.panel(label + ' · ' + a.title, html, 'space');
}
function parseDay(s) {
  s = s.trim().replace(/(\d)(st|nd|rd|th)\b/g, '$1').replace(/^the /, '');
  const now = new Date();
  if (s === 'today') return now;
  if (s === 'yesterday') return new Date(now - 864e5);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return new Date(s + 'T12:00:00Z');
  let d = new Date(s); if (!isNaN(d)) return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 12));
  d = new Date(s + ' ' + now.getFullYear()); if (!isNaN(d)) { if (d > now) d.setFullYear(d.getFullYear() - 1); return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 12)) }
  return null;
}

// ---------- Launch Library 2 (prod, falling back to the dev mirror when rate-limited) ----------
async function ll(k, path) {
  try { return await k.get('https://ll.thespacedevs.com/2.3.0/' + path, { ttl: 1800 }) }
  catch (e) { return await k.get('https://lldev.thespacedevs.com/2.3.0/' + path, { ttl: 1800 }) }
}
const lpad = l => l.pad ? [l.pad.name, l.pad.location?.name].filter(Boolean).join(', ') : '';
const lrow = l => ({ title: l.name, sub: [l.launch_service_provider?.name, lpad(l)].filter(Boolean).join(' · '), meta: new Date(l.net) > Date.now() ? until(new Date(l.net)) : (l.status?.abbrev || ''), img: l.image?.thumbnail_url || l.image?.image_url, href: l.slug ? 'https://www.spacelaunchnow.me/launch/' + l.slug : undefined });
async function launchPanel(k, l, title) {
  const net = new Date(l.net);
  const html = k.ui.h(l.name, `${l.launch_service_provider?.name || ''} · ${l.status?.name || ''}`) +
    (l.image?.image_url ? k.ui.img(l.image.image_url, l.name) : '') +
    k.ui.big(until(net), fmtWhen(net)) +
    k.ui.kv([['Rocket', l.rocket?.configuration?.full_name || l.rocket?.configuration?.name], ['Mission', l.mission?.name], ['Orbit', l.mission?.orbit?.name], ['Pad', l.pad?.name], ['Location', l.pad?.location?.name], ['Precision', l.net_precision?.name], ['Probability', l.probability != null ? l.probability + '%' : null]]) +
    (l.mission?.description ? k.ui.p(l.mission.description) : '') +
    k.ui.chips(['upcoming rocket launches', 'recent rocket launches', 'who is in space right now']);
  // The pad on satellite imagery, pulsing, with the countdown floating above it.
  if (padOk(l)) await k.mapPoints(title, padPins(k, [l], x => `${x.pad.name} · ${until(net)}`), { html, sat: true, zoom: 14, height: '40vh', kind: 'space' });
  else k.panel(title, html, 'space');
}

// ---------- NOAA SWPC ----------
const SW = 'https://services.swpc.noaa.gov/';
const kpWord = kp => kp >= 8 ? 'a severe geomagnetic storm' : kp >= 7 ? 'a strong geomagnetic storm' : kp >= 6 ? 'a moderate geomagnetic storm' : kp >= 5 ? 'a minor geomagnetic storm' : kp >= 4 ? 'unsettled, active conditions' : 'quiet conditions';
const flareVal = c => { const m = /^([ABCMX])([\d.]+)/.exec(c || ''); return m ? 'ABCMX'.indexOf(m[1]) + 1 + Math.min(+m[2], 9.9) / 10 : 0 };
async function kpData(k) {
  const [obs, fc] = await Promise.all([k.get(SW + 'products/noaa-planetary-k-index.json', { ttl: 600 }), k.get(SW + 'products/noaa-planetary-k-index-forecast.json', { ttl: 1800 }).catch(() => [])]);
  const rows = (obs || []).map(r => Array.isArray(r) ? { t: r[0], kp: +r[1] } : { t: r.time_tag, kp: +(r.Kp ?? r.kp) }).filter(r => isFinite(r.kp));
  const pred = (fc || []).map(r => Array.isArray(r) ? { t: r[0], kp: +r[1], o: r[2] } : { t: r.time_tag, kp: +r.kp, o: r.observed }).filter(r => r.o === 'predicted' && isFinite(r.kp));
  return { rows, pred, now: rows.length ? rows[rows.length - 1].kp : 0, max: pred.length ? Math.max(...pred.slice(0, 8).map(r => r.kp)) : null };
}
// Approximate lowest latitude from which the aurora may be seen, by Kp (NOAA rule of thumb).
const auroraLat = kp => 66.5 - 2.05 * kp;

// ---------- Astronomy maths ----------
const jd = d => d.getTime() / 864e5 + 2440587.5;
const fromJd = j => new Date((j - 2440587.5) * 864e5);
// Meeus ch. 49: true new (phase 0) or full (phase 0.5) moon nearest lunation k.
function moonPhaseJd(kk) {
  const T = kk / 1236.85, E = 1 - 0.002516 * T, r = x => (x % 360) * DEG;
  let J = 2451550.09766 + 29.530588861 * kk + 0.00015437 * T * T;
  const M = r(2.5534 + 29.1053567 * kk), Mp = r(201.5643 + 385.81693528 * kk), F = r(160.7108 + 390.67050284 * kk), S = Math.sin;
  const full = kk % 1 !== 0;
  J += (full ? -0.40614 : -0.4072) * S(Mp) + (full ? 0.17302 : 0.17241) * E * S(M) + (full ? 0.01614 : 0.01608) * S(2 * Mp) + (full ? 0.01043 : 0.01039) * S(2 * F) +
    (full ? 0.00734 : 0.00739) * E * S(Mp - M) - (full ? 0.00515 : 0.00514) * E * S(Mp + M) + (full ? 0.00209 : 0.00208) * E * E * S(2 * M) - 0.00111 * S(Mp - 2 * F) -
    0.00057 * S(Mp + 2 * F) + 0.00056 * E * S(2 * Mp + M) - 0.00042 * S(3 * Mp);
  return J;
}
function moonEvents(from, n, phase) {
  const out = []; let kk = Math.floor((from.getFullYear() + (from.getMonth() + 1) / 12 - 2000) * 12.3685) - 2 + phase;
  while (out.length < n) { const d = fromJd(moonPhaseJd(kk)); if (d > from) out.push(d); kk++ }
  return out;
}
function moonNow(d = new Date()) {
  const lastNew = moonEvents(new Date(d - 32 * 864e5), 3, 0).filter(x => x <= d).pop();
  const age = (d - lastNew) / 864e5, P = 29.530588853, f = age / P;
  const illum = (1 - Math.cos(2 * Math.PI * f)) / 2;
  const name = f < 0.017 || f > 0.983 ? 'New Moon' : f < 0.233 ? 'Waxing Crescent' : f < 0.267 ? 'First Quarter' : f < 0.483 ? 'Waxing Gibbous' : f < 0.517 ? 'Full Moon' : f < 0.733 ? 'Waning Gibbous' : f < 0.767 ? 'Last Quarter' : 'Waning Crescent';
  return { age, f, illum, name };
}
function moonSvg(f) {
  const r = 90, waxing = f < 0.5, x = Math.cos(2 * Math.PI * f) * r; // terminator ellipse half-width
  const lit = waxing ? `M100,10 A${r},${r} 0 0,1 100,190 A${Math.abs(x)},${r} 0 0,${x > 0 ? 0 : 1} 100,10Z` : `M100,10 A${r},${r} 0 0,0 100,190 A${Math.abs(x)},${r} 0 0,${x > 0 ? 1 : 0} 100,10Z`;
  // Breathing glow, a soft halo and a few twinkling stars around the drawing.
  const stars = [[14, 22], [182, 30], [24, 168], [176, 160], [100, 4], [6, 96], [194, 108], [150, 12]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 1 : 1.6}" fill="#fff" class="sx-star" style="animation-delay:${(i * .45).toFixed(2)}s"/>`).join('');
  return `<style>@keyframes sxGlow{0%,100%{filter:drop-shadow(0 0 14px rgba(255,255,230,.35))}50%{filter:drop-shadow(0 0 34px rgba(255,255,230,.75))}}@keyframes sxTw{0%,100%{opacity:.15}50%{opacity:.9}}@keyframes sxHalo{0%,100%{opacity:.25;transform:scale(1)}50%{opacity:.5;transform:scale(1.04)}}.sx-moon{animation:sxGlow 5s ease-in-out infinite}.sx-star{animation:sxTw 2.8s ease-in-out infinite}.sx-halo{transform-origin:100px 100px;animation:sxHalo 5s ease-in-out infinite}</style><svg class="sx-moon" viewBox="0 0 200 200" style="width:min(240px,55%);display:block;margin:10px auto;overflow:visible"><defs><radialGradient id="sxh" cx="50%" cy="50%"><stop offset=".72" stop-color="#fffbe8" stop-opacity=".35"/><stop offset="1" stop-color="#fffbe8" stop-opacity="0"/></radialGradient><radialGradient id="sxm" cx="40%" cy="35%"><stop offset="0" stop-color="#fffbe8"/><stop offset="1" stop-color="#c9c2a8"/></radialGradient></defs>${stars}<circle class="sx-halo" cx="100" cy="100" r="${r + 14}" fill="url(#sxh)"/><circle cx="100" cy="100" r="${r}" fill="#1b1d26"/><path d="${lit}" fill="url(#sxm)"/><circle cx="70" cy="80" r="12" fill="#000" opacity=".07"/><circle cx="125" cy="120" r="18" fill="#000" opacity=".06"/><circle cx="110" cy="60" r="8" fill="#000" opacity=".07"/></svg>`;
}
const MOON_NAMES = ['Wolf Moon', 'Snow Moon', 'Worm Moon', 'Pink Moon', 'Flower Moon', 'Strawberry Moon', 'Buck Moon', 'Sturgeon Moon', 'Harvest Moon', "Hunter's Moon", 'Beaver Moon', 'Cold Moon'];

// JPL approximate Keplerian elements (J2000 + rate per century): a, e, I, L, long.peri, long.node.
const ELEM = {
  mercury: [0.38709927, 0.00000037, 0.20563593, 0.00001906, 7.00497902, -0.00594749, 252.2503235, 149472.67411175, 77.45779628, 0.16047689, 48.33076593, -0.12534081],
  venus: [0.72333566, 0.0000039, 0.00677672, -0.00004107, 3.39467605, -0.0007889, 181.9790995, 58517.81538729, 131.60246718, 0.00268329, 76.67984255, -0.27769418],
  earth: [1.00000261, 0.00000562, 0.01671123, -0.00004392, -0.00001531, -0.01294668, 100.46457166, 35999.37244981, 102.93768193, 0.32327364, 0, 0],
  mars: [1.52371034, 0.00001847, 0.0933941, 0.00007882, 1.84969142, -0.00813131, -4.55343205, 19140.30268499, -23.94362959, 0.44441088, 49.55953891, -0.29257343],
  jupiter: [5.202887, -0.00011607, 0.04838624, -0.00013253, 1.30439695, -0.00183714, 34.39644051, 3034.74612775, 14.72847983, 0.21252668, 100.47390909, 0.20469106],
  saturn: [9.53667594, -0.0012506, 0.05386179, -0.00050991, 2.48599187, 0.00193609, 49.95424423, 1222.49362201, 92.59887831, -0.41897216, 113.66242448, -0.28867794],
  uranus: [19.18916464, -0.00196176, 0.04725744, -0.00004397, 0.77263783, -0.00242939, 313.23810451, 428.48202785, 170.9542763, 0.40805281, 74.01692503, 0.04240589],
  neptune: [30.06992276, 0.00026291, 0.00859048, 0.00005105, 1.77004347, 0.00035372, -55.12002969, 218.45945325, 44.96476227, -0.32241464, 131.78422574, -0.00508664],
};
function helio(p, d) {
  const T = (jd(d) - 2451545) / 36525, E = ELEM[p], v = i => E[i] + E[i + 1] * T;
  const a = v(0), e = v(2), I = v(4) * DEG, L = v(6), w = v(8), O = v(10);
  let M = ((L - w) % 360 + 540) % 360 - 180; M *= DEG;
  let Ea = M + e * Math.sin(M); for (let i = 0; i < 6; i++) Ea -= (Ea - e * Math.sin(Ea) - M) / (1 - e * Math.cos(Ea));
  const xp = a * (Math.cos(Ea) - e), yp = a * Math.sqrt(1 - e * e) * Math.sin(Ea), om = (w - O) * DEG, Om = O * DEG;
  return [
    (Math.cos(om) * Math.cos(Om) - Math.sin(om) * Math.sin(Om) * Math.cos(I)) * xp + (-Math.sin(om) * Math.cos(Om) - Math.cos(om) * Math.sin(Om) * Math.cos(I)) * yp,
    (Math.cos(om) * Math.sin(Om) + Math.sin(om) * Math.cos(Om) * Math.cos(I)) * xp + (-Math.sin(om) * Math.sin(Om) + Math.cos(om) * Math.cos(Om) * Math.cos(I)) * yp,
    Math.sin(om) * Math.sin(I) * xp + Math.cos(om) * Math.sin(I) * yp,
  ];
}
// Geocentric distance (AU), elongation from the Sun (deg, + = east/evening), RA/Dec (rad).
function geo(p, d) {
  const e = helio('earth', d), s = p === 'sun' ? [0, 0, 0] : helio(p, d), g = [s[0] - e[0], s[1] - e[1], s[2] - e[2]];
  const dist = Math.hypot(...g), sun = [-e[0], -e[1], -e[2]];
  const cosE = (g[0] * sun[0] + g[1] * sun[1] + g[2] * sun[2]) / (dist * Math.hypot(...sun));
  const lonP = Math.atan2(g[1], g[0]), lonS = Math.atan2(sun[1], sun[0]);
  let dl = (lonP - lonS) / DEG; dl = ((dl % 360) + 540) % 360 - 180;
  const ob = 23.4393 * DEG, x = g[0], y = g[1] * Math.cos(ob) - g[2] * Math.sin(ob), z = g[1] * Math.sin(ob) + g[2] * Math.cos(ob);
  return { dist, elong: Math.acos(Math.max(-1, Math.min(1, cosE))) / DEG * Math.sign(dl || 1), ra: Math.atan2(y, x), dec: Math.asin(z / Math.hypot(x, y, z)) };
}
function altitude(ra, dec, d, lat, lon) {
  const gmst = (280.46061837 + 360.98564736629 * (jd(d) - 2451545)) * DEG, H = gmst + lon * DEG - ra;
  return Math.asin(Math.sin(lat * DEG) * Math.sin(dec) + Math.cos(lat * DEG) * Math.cos(dec) * Math.cos(H)) / DEG;
}
const AU = 149597870.7, C = 299792.458;
const lightTime = s => s < 120 ? `${k0(s)} seconds` : s < 7200 ? `${k0(s / 60)} minutes` : `${(s / 3600).toFixed(1)} hours`;
const k0 = n => Math.round(n).toLocaleString('en-GB');

// Planet facts: diameter km, gravity m/s2, day (hours, solar), year (Earth days), moons, mean distance from Sun (million km), mean temp C, mass (Earth = 1), note.
const PLANETS = {
  mercury: [4879, 3.7, 4222.6, 88, 0, 57.9, 167, 0.055, 'The smallest planet, and the fastest, circling the Sun every 88 days.'],
  venus: [12104, 8.9, 2802, 224.7, 0, 108.2, 464, 0.815, 'The hottest planet, wrapped in sulphuric acid clouds; it spins backwards.'],
  earth: [12756, 9.8, 24, 365.25, 1, 149.6, 15, 1, 'The only world known to harbour life, and the densest planet of all.'],
  mars: [6792, 3.7, 24.7, 687, 2, 227.9, -65, 0.107, 'Home to Olympus Mons, the tallest volcano in the solar system.'],
  jupiter: [142984, 23.1, 9.9, 4331, 97, 778.5, -110, 317.8, 'More than twice as massive as all the other planets combined; its Great Red Spot is a storm wider than Earth.'],
  saturn: [120536, 9, 10.7, 10747, 274, 1432, -140, 95.2, 'Less dense than water, with the most spectacular rings and the most moons.'],
  uranus: [51118, 8.7, 17.2, 30589, 29, 2867, -195, 14.5, 'An ice giant tipped on its side, so each pole gets 42 years of sunlight.'],
  neptune: [49528, 11, 16.1, 59800, 16, 4515, -200, 17.1, 'The windiest world, with supersonic gales of over 2,000 km/h.'],
  pluto: [2376, 0.62, 153.3, 90560, 5, 5906.4, -225, 0.0022, 'A dwarf planet with a heart-shaped glacier of nitrogen ice.'],
};
const GRAV = { mercury: 3.7, venus: 8.87, earth: 9.81, moon: 1.62, mars: 3.71, jupiter: 24.79, saturn: 10.44, uranus: 8.69, neptune: 11.15, pluto: 0.62, sun: 274 };
const YEAR = { mercury: 87.97, venus: 224.7, earth: 365.256, mars: 686.98, jupiter: 4332.59, saturn: 10759.22, uranus: 30688.5, neptune: 60182, pluto: 90560 };

// Periodic table: symbol, name, standard atomic weight.
const EL = ('H Hydrogen 1.008|He Helium 4.0026|Li Lithium 6.94|Be Beryllium 9.0122|B Boron 10.81|C Carbon 12.011|N Nitrogen 14.007|O Oxygen 15.999|F Fluorine 18.998|Ne Neon 20.18|' +
  'Na Sodium 22.99|Mg Magnesium 24.305|Al Aluminium 26.982|Si Silicon 28.085|P Phosphorus 30.974|S Sulfur 32.06|Cl Chlorine 35.45|Ar Argon 39.948|K Potassium 39.098|Ca Calcium 40.078|' +
  'Sc Scandium 44.956|Ti Titanium 47.867|V Vanadium 50.942|Cr Chromium 51.996|Mn Manganese 54.938|Fe Iron 55.845|Co Cobalt 58.933|Ni Nickel 58.693|Cu Copper 63.546|Zn Zinc 65.38|' +
  'Ga Gallium 69.723|Ge Germanium 72.63|As Arsenic 74.922|Se Selenium 78.971|Br Bromine 79.904|Kr Krypton 83.798|Rb Rubidium 85.468|Sr Strontium 87.62|Y Yttrium 88.906|Zr Zirconium 91.224|' +
  'Nb Niobium 92.906|Mo Molybdenum 95.95|Tc Technetium 98|Ru Ruthenium 101.07|Rh Rhodium 102.91|Pd Palladium 106.42|Ag Silver 107.87|Cd Cadmium 112.41|In Indium 114.82|Sn Tin 118.71|' +
  'Sb Antimony 121.76|Te Tellurium 127.6|I Iodine 126.9|Xe Xenon 131.29|Cs Caesium 132.91|Ba Barium 137.33|La Lanthanum 138.91|Ce Cerium 140.12|Pr Praseodymium 140.91|Nd Neodymium 144.24|' +
  'Pm Promethium 145|Sm Samarium 150.36|Eu Europium 151.96|Gd Gadolinium 157.25|Tb Terbium 158.93|Dy Dysprosium 162.5|Ho Holmium 164.93|Er Erbium 167.26|Tm Thulium 168.93|Yb Ytterbium 173.05|' +
  'Lu Lutetium 174.97|Hf Hafnium 178.49|Ta Tantalum 180.95|W Tungsten 183.84|Re Rhenium 186.21|Os Osmium 190.23|Ir Iridium 192.22|Pt Platinum 195.08|Au Gold 196.97|Hg Mercury 200.59|' +
  'Tl Thallium 204.38|Pb Lead 207.2|Bi Bismuth 208.98|Po Polonium 209|At Astatine 210|Rn Radon 222|Fr Francium 223|Ra Radium 226|Ac Actinium 227|Th Thorium 232.04|' +
  'Pa Protactinium 231.04|U Uranium 238.03|Np Neptunium 237|Pu Plutonium 244|Am Americium 243|Cm Curium 247|Bk Berkelium 247|Cf Californium 251|Es Einsteinium 252|Fm Fermium 257|' +
  'Md Mendelevium 258|No Nobelium 259|Lr Lawrencium 266|Rf Rutherfordium 267|Db Dubnium 268|Sg Seaborgium 269|Bh Bohrium 270|Hs Hassium 277|Mt Meitnerium 278|Ds Darmstadtium 281|' +
  'Rg Roentgenium 282|Cn Copernicium 285|Nh Nihonium 286|Fl Flerovium 289|Mc Moscovium 290|Lv Livermorium 293|Ts Tennessine 294|Og Oganesson 294').split('|').map((s, i) => { const [sym, name, mass] = s.split(' '); return { n: i + 1, sym, name, mass: +mass } });
const inSet = (n, s) => s.includes(n);
function elCat(n) {
  if (inSet(n, [3, 11, 19, 37, 55, 87])) return 'Alkali metal';
  if (inSet(n, [4, 12, 20, 38, 56, 88])) return 'Alkaline earth metal';
  if (inSet(n, [2, 10, 18, 36, 54, 86, 118])) return 'Noble gas';
  if (inSet(n, [9, 17, 35, 53, 85, 117])) return 'Halogen';
  if (inSet(n, [5, 14, 32, 33, 51, 52])) return 'Metalloid';
  if (inSet(n, [1, 6, 7, 8, 15, 16, 34])) return 'Reactive nonmetal';
  if (n >= 57 && n <= 71) return 'Lanthanide';
  if (n >= 89 && n <= 103) return 'Actinide';
  if (inSet(n, [13, 31, 49, 50, 81, 82, 83, 84, 113, 114, 115, 116])) return 'Post-transition metal';
  return 'Transition metal';
}
function elPos(n) {
  const P = [[1, 2, 1], [3, 10, 2], [11, 18, 3], [19, 36, 4], [37, 54, 5], [55, 86, 6], [87, 118, 7]], [a, , p] = P.find(([a, b]) => n >= a && n <= b);
  let g;
  if (p === 1) g = n === 1 ? 1 : 18;
  else if (p <= 3) g = n - a < 2 ? n - a + 1 : n - a + 11;
  else if (p <= 5) g = n - a + 1;
  else { const o = n - a; g = o < 2 ? o + 1 : o <= 16 ? (o === 2 ? 3 : null) : o - 13 }
  return { period: p, group: g };
}
const elState = n => inSet(n, [1, 2, 7, 8, 9, 10, 17, 18, 36, 54, 86]) ? 'Gas' : inSet(n, [35, 80]) ? 'Liquid' : n > 103 ? 'Unknown (synthetic)' : 'Solid';
const ALIAS = { aluminum: 'aluminium', sulphur: 'sulfur', cesium: 'caesium' };
function findEl(q) {
  q = q.trim().toLowerCase().replace(/^(?:the |number |atomic number |symbol )/, '').replace(/^(?:element )/, '');
  q = ALIAS[q] || q;
  if (/^\d+$/.test(q)) return EL[+q - 1];
  return EL.find(e => e.name.toLowerCase() === q) || EL.find(e => e.sym.toLowerCase() === q);
}

// Physical constants: [name, value, unit, aliases regex source]
const CONST = [
  ['Speed of light', '299,792,458', 'm/s', 'speed of light|light speed|c'],
  ['Gravitational constant', '6.67430 × 10⁻¹¹', 'm³ kg⁻¹ s⁻²', 'gravitational constant|big g|newton'],
  ['Planck constant', '6.62607015 × 10⁻³⁴', 'J s', "planck'?s? constant|planck"],
  ['Reduced Planck constant', '1.054571817 × 10⁻³⁴', 'J s', 'reduced planck constant|h bar|hbar'],
  ['Elementary charge', '1.602176634 × 10⁻¹⁹', 'C', 'elementary charge|charge of an electron|electron charge'],
  ['Boltzmann constant', '1.380649 × 10⁻²³', 'J/K', "boltzmann'?s? constant|boltzmann"],
  ['Avogadro constant', '6.02214076 × 10²³', 'mol⁻¹', "avogadro'?s? (?:constant|number)|avogadro"],
  ['Gas constant', '8.314462618', 'J mol⁻¹ K⁻¹', '(?:ideal |universal )?gas constant'],
  ['Stefan–Boltzmann constant', '5.670374419 × 10⁻⁸', 'W m⁻² K⁻⁴', 'stefan[- ]boltzmann constant'],
  ['Electron mass', '9.1093837015 × 10⁻³¹', 'kg', 'mass of (?:an |the )?electron|electron mass'],
  ['Proton mass', '1.67262192369 × 10⁻²⁷', 'kg', 'mass of (?:a |the )?proton|proton mass'],
  ['Neutron mass', '1.67492749804 × 10⁻²⁷', 'kg', 'mass of (?:a |the )?neutron|neutron mass'],
  ['Fine-structure constant', '7.2973525693 × 10⁻³ (≈ 1/137)', '', 'fine[- ]structure constant'],
  ['Vacuum permittivity', '8.8541878128 × 10⁻¹²', 'F/m', 'vacuum permittivity|permittivity of free space|epsilon (?:zero|nought)'],
  ['Standard gravity', '9.80665', 'm/s²', 'standard gravity|acceleration due to gravity|little g'],
  ['Astronomical unit', '149,597,870,700', 'm', 'astronomical unit|au'],
  ['Light year', '9.4607 × 10¹⁵', 'm', 'light[- ]year'],
  ['Parsec', '3.0857 × 10¹⁶', 'm (3.26 light years)', 'parsec'],
  ['Solar mass', '1.98847 × 10³⁰', 'kg', 'solar mass|mass of the sun'],
  ['Earth mass', '5.9722 × 10²⁴', 'kg', 'earth mass|mass of (?:the )?earth'],
  ['Hubble constant', '≈ 67–73', 'km/s per megaparsec', 'hubble constant'],
  ['Absolute zero', '−273.15', '°C (0 K)', 'absolute zero'],
];
const CONST_RE = CONST.map(c => c[3]).join('|');

// ---------- Skills ----------
export const skills = [
  {
    id: 'sx_apod', name: 'Astronomy picture of the day',
    desc: "NASA's astronomy picture of the day with its explanation.",
    re: /^(?:show me )?(?:the |today'?s )?(?:nasa(?:'s)? |astronomy |space )?(?:picture|photo|image) of the day(?: today)?$|^(?:show me )?(?:the |today'?s )?(?:apod|astronomy picture)$/,
    examples: ['astronomy picture of the day', 'nasa picture of the day', "today's apod"],
    async run(m, k) {
      k.status('CONTACTING NASA');
      let a = await apod(k);
      if (!apodOk(a)) a = await apod(k, '&date=' + iso(new Date(Date.now() - 864e5))).catch(() => null);
      if (apodOk(a)) { showApod(k, a, 'APOD'); return k.say(`Today's astronomy picture is ${a.title}.`) }
      for (let i = 0; i < 3 && !apodOk(a); i++) { const r = await apod(k, '&count=1&thumbs=true'); a = Array.isArray(r) ? r[0] : r }
      if (!apodOk(a)) return k.say("NASA hasn't published a usable picture just now, I'm afraid.");
      showApod(k, a, 'APOD ' + a.date);
      return k.say(`Today's picture isn't available yet, so here's one from ${new Date(a.date).getFullYear()}: ${a.title}.`);
    },
  },
  {
    id: 'sx_apod_random', name: 'Random space picture',
    desc: 'A random astronomy picture of the day from the NASA archive since 1995.',
    re: /^(?:show me |give me )?(?:a(?:nother)? )?random (?:space|astronomy|nasa|apod) (?:picture|photo|image)$|^(?:another|random) (?:apod|astronomy picture)$/,
    examples: ['random space picture', 'show me a random astronomy photo', 'another apod'],
    async run(m, k) {
      k.status('SEARCHING THE APOD ARCHIVE');
      let a = null;
      for (let i = 0; i < 3 && !apodOk(a); i++) { const r = await apod(k, '&count=1&thumbs=true'); a = Array.isArray(r) ? r[0] : r }
      if (!apodOk(a)) return k.say('The archive came back empty-handed, sir. Do try again.');
      showApod(k, a, 'APOD ' + a.date);
      return k.say(`From ${spokenDate(new Date(a.date + 'T12:00:00Z'))}, ${new Date(a.date).getFullYear()}: ${a.title}.`);
    },
  },
  {
    id: 'sx_apod_date', name: 'Astronomy picture on a date',
    desc: "NASA's astronomy picture of the day for any date since June 1995.",
    re: /^(?:the |nasa(?:'s)? )?(?:astronomy |space |nasa )?(?:picture|photo|image) of the day (?:on|for|from) (.+)$|^apod (?:on|for|from) (.+)$/,
    examples: ['astronomy picture of the day on 2024-01-01', 'apod for july 20 1999', 'picture of the day from yesterday'],
    async run(m, k) {
      const d = parseDay(m[1] || m[2]);
      if (!d) return k.say(`I couldn't make out the date ${m[1] || m[2]}, sir.`);
      if (d < new Date('1995-06-16') || d > new Date()) return k.say('The archive runs from the sixteenth of June 1995 to today, sir.');
      k.status('CONTACTING NASA');
      const a = await apod(k, '&thumbs=true&date=' + iso(d));
      if (!apodOk(a)) return k.say('NASA has no picture for that date, I\'m afraid.');
      showApod(k, a, 'APOD ' + a.date);
      return k.say(`On ${spokenDate(d)}, ${d.getUTCFullYear()}, the picture was ${a.title}.`);
    },
  },
  {
    id: 'sx_mars_photos', name: 'Mars rover photos',
    desc: 'The latest raw images from Perseverance or Curiosity on Mars.',
    re: /^(?:show me )?(?:the )?(?:latest |newest |recent )?(?:(?:mars )?(perseverance|curiosity)(?: rover)?|mars rover|rover) (?:photos|pictures|images|pics)(?: from mars)?$|^(?:latest |new )?(?:photos|pictures|images) from (?:mars|the (perseverance|curiosity) rover)$/,
    examples: ['mars rover photos', 'latest curiosity photos', 'pictures from mars'],
    async run(m, k) {
      const rover = m[1] || m[2] || 'perseverance';
      k.status('DOWNLINKING FROM MARS');
      let pics = [];
      if (rover === 'curiosity') {
        const d = await k.get('https://mars.nasa.gov/api/v1/raw_image_items/?order=sol%20desc&per_page=60&condition_1=msl:mission', { ttl: 3600 });
        pics = (d.items || []).filter(i => !i.is_thumbnail && i.https_url && !/_T\d|THUMB/i.test(i.imageid)).map(i => ({ src: i.https_url, caption: `Sol ${i.sol} · ${String(i.instrument || '').replace(/_/g, ' ').toLowerCase()}`, href: i.https_url, sol: i.sol, at: i.date_taken }));
      } else {
        const d = await k.get('https://mars.nasa.gov/rss/api/?feed=raw_images&category=mars2020&feedtype=json&num=60&order=sol+desc', { ttl: 3600 });
        pics = (d.images || []).filter(i => i.sample_type === 'Full' && i.image_files).map(i => ({ src: i.image_files.medium || i.image_files.small, caption: `Sol ${i.sol} · ${String(i.camera?.instrument || '').replace(/_/g, ' ').toLowerCase()}`, href: i.image_files.large || i.image_files.full_res, sol: i.sol, at: i.date_taken_utc }));
      }
      if (!pics.length) return k.say(`${k.cap(rover)} hasn't sent anything new, sir.`);
      const seen = new Set(); pics = pics.filter(p => !seen.has(p.caption + p.src.slice(-30)) && seen.add(p.caption + p.src.slice(-30))).slice(0, 24);
      const sol = pics[0].sol, when = pics[0].at ? fmtDate(new Date(pics[0].at)) : '';
      k.panel(`MARS · ${rover.toUpperCase()} · SOL ${sol}`, k.ui.h(`${k.cap(rover)} rover, sol ${sol}`, `Raw images, latest first · ${when}`) + k.ui.img(pics[0].href || pics[0].src) + k.ui.grid(pics.slice(1)) +
        k.ui.chips([rover === 'curiosity' ? 'latest perseverance photos' : 'latest curiosity photos', 'tell me about mars', 'how far is mars']), 'space');
      return k.say(`Here are ${pics.length} fresh images from ${k.cap(rover)}, taken on sol ${sol}.`);
    },
  },
  {
    id: 'sx_asteroids', name: 'Near-Earth asteroids',
    desc: 'Asteroids passing Earth this week, with sizes, speeds and miss distances.',
    re: /^(?:are there )?(?:any )?(?:near[- ]earth |close |nearby )?(?:asteroids?|near[- ]earth objects?|neos?)(?: passing| approaching| near| close to| flying by)?(?: (?:the )?earth)?(?: this week| today| right now)?$/,
    examples: ['near earth asteroids', 'any asteroids passing earth this week', 'near earth objects'],
    async run(m, k) {
      k.status('SCANNING NEAR-EARTH SPACE');
      const d = await k.get(`${NASA}/neo/rest/v1/feed?start_date=${iso(new Date())}&${KEY}`, { ttl: 21600 });
      const all = Object.values(d.near_earth_objects || {}).flat().map(a => {
        const c = a.close_approach_data?.[0] || {};
        return { name: a.name.replace(/[()]/g, ''), size: (a.estimated_diameter.meters.estimated_diameter_min + a.estimated_diameter.meters.estimated_diameter_max) / 2, ld: +c.miss_distance?.lunar, km: +c.miss_distance?.kilometers, kmh: +c.relative_velocity?.kilometers_per_hour, when: c.close_approach_date_full || c.close_approach_date, haz: a.is_potentially_hazardous_asteroid, url: a.nasa_jpl_url };
      }).filter(a => isFinite(a.ld)).sort((a, b) => a.ld - b.ld);
      if (!all.length) return k.say('No asteroids are due past Earth this week, sir. Quiet skies.');
      const near = all[0], big = [...all].sort((a, b) => b.size - a.size)[0], haz = all.filter(a => a.haz).length;
      k.panel('NEAR-EARTH ASTEROIDS · 7 DAYS', k.ui.h(`${all.length} asteroids pass Earth this week`, 'Miss distance in lunar distances (1 LD = 384,400 km)') +
        k.ui.kv([['Closest', near.name], ['Closest pass', k.num(near.ld, 1) + ' LD'], ['Largest', `${k0(big.size)} m`], ['Hazardous', haz], ['Fastest', k0(Math.max(...all.map(a => a.kmh))) + ' km/h']]) +
        passSvg(k, all) + k.ui.note('Flybys drawn at their closest distance on a log scale; the grey dot is the Moon. Red rocks are potentially hazardous.') +
        k.ui.bars(all.slice(0, 12).map(a => ({ label: (a.haz ? '⚠ ' : '') + a.name, value: a.ld, show: `${k.num(a.ld, 1)} LD` }))) +
        k.ui.h('Size', 'Estimated diameter in metres') + k.ui.bars([...all].sort((a, b) => b.size - a.size).slice(0, 8).map(a => ({ label: a.name, value: a.size, show: k0(a.size) + ' m' }))) +
        k.ui.list(all.slice(0, 10).map(a => ({ title: a.name, sub: `${a.when} · ${k0(a.kmh)} km/h · ~${k0(a.size)} m`, meta: k0(a.km) + ' km', href: a.url }))), 'space');
      return k.say(`${all.length} asteroids pass us this week. The closest, ${near.name}, misses by ${k.num(near.ld, 1)} lunar distances${haz ? `, and ${haz} ${haz === 1 ? 'is' : 'are'} classed as potentially hazardous` : ''}.`);
    },
  },
  {
    id: 'sx_epic', name: 'Earth from deep space',
    desc: "Full-disc images of Earth from NASA's EPIC camera, a million miles away.",
    re: /^(?:show me )?(?:the )?(?:latest |today'?s )?(?:(?:whole |full )?earth from (?:deep )?space|epic (?:earth )?(?:images?|photos?|pictures?)|(?:whole |full )?earth (?:images?|photos?|pictures?) from (?:deep )?space|blue marble(?: today)?|dscovr (?:images?|photos?))$/,
    examples: ['earth from space', 'show me the latest epic images', 'blue marble today'],
    async run(m, k) {
      k.status('CONTACTING DSCOVR');
      const d = await k.get('https://epic.gsfc.nasa.gov/api/natural', { ttl: 7200 });
      if (!d?.length) return k.say('No fresh Earth images today, sir.');
      const pics = d.map(i => { const [y, mo, dd] = i.date.slice(0, 10).split('-'); const base = `https://epic.gsfc.nasa.gov/archive/natural/${y}/${mo}/${dd}`; return { src: `${base}/thumbs/${i.image}.jpg`, big: `${base}/jpg/${i.image}.jpg`, caption: i.date.slice(11, 16) + ' UTC · over ' + k.num(i.centroid_coordinates.lat, 0) + '°, ' + k.num(i.centroid_coordinates.lon, 0) + '°', href: `${base}/png/${i.image}.png` } });
      k.panel('EARTH · EPIC · ' + d[0].date.slice(0, 10), k.ui.h('Earth from a million miles', `NASA EPIC camera on DSCOVR at the L1 point · ${fmtDate(new Date(d[0].date.replace(' ', 'T') + 'Z'))}`) +
        k.ui.img(pics[Math.floor(pics.length / 2)].big, 'Earth') + k.ui.grid(pics) + k.ui.chips(['astronomy picture of the day', 'near earth asteroids']), 'space');
      return k.say(`Here is the whole Earth as seen from a million miles away, ${pics.length} views across the day.`);
    },
  },
  {
    id: 'sx_nasa_images', name: 'NASA image library',
    desc: "Searches NASA's image and video library.",
    re: /^(?:search )?(?:the )?nasa (?:images?|pictures?|photos?|image library|archive)(?: of| for| about| on)? (.+)$|^(?:search nasa|nasa search) for (.+)$|^space (?:images?|pictures?|photos?) of (.+)$/,
    examples: ['nasa images of saturn', 'search nasa for apollo 11', 'space pictures of the orion nebula'],
    async run(m, k) {
      const q = m[1] || m[2] || m[3];
      k.status('SEARCHING NASA ARCHIVE');
      const d = await k.get('https://images-api.nasa.gov/search?media_type=image&page_size=40&q=' + encodeURIComponent(q), { ttl: 86400 });
      const items = (d.collection?.items || []).filter(i => i.links?.[0]?.href).slice(0, 24);
      if (!items.length) return k.say(`NASA's library has nothing for ${q}, sir.`);
      const pics = items.map(i => ({ src: i.links[0].href, caption: i.data[0].title, href: `https://images.nasa.gov/details/${encodeURIComponent(i.data[0].nasa_id)}` }));
      const top = items[0].data[0];
      k.panel('NASA IMAGES · ' + q, k.ui.h(k.cap(q), `${k0(d.collection.metadata?.total_hits || items.length)} images in NASA's library`) + k.ui.img(pics[0].src.replace('~thumb', '~medium'), top.title) +
        k.ui.p(firstSentence(k.strip(top.description || top.title))) + k.ui.grid(pics.slice(1)), 'space');
      return k.say(`I found ${k0(d.collection.metadata?.total_hits || items.length)} NASA images of ${q}. The best are on screen.`);
    },
  },
  {
    id: 'sx_launches', name: 'Upcoming rocket launches',
    desc: 'The next rocket launches worldwide with countdowns.',
    re: /^(?:what are the |show me the |list the )?(?:upcoming|next|future) (?:rocket |space )?launch(?:es| schedule)$|^(?:rocket|space) launch(?:es| schedule)(?: this week| coming up)?$|^launch schedule$/,
    examples: ['upcoming rocket launches', 'rocket launches this week', 'launch schedule'],
    async run(m, k) {
      k.status('CHECKING THE LAUNCH MANIFEST');
      const d = await ll(k, 'launches/upcoming/?limit=12&mode=normal');
      const list = (d.results || []).filter(l => new Date(l.net) > Date.now() - 36e5);
      if (!list.length) return k.say('Nothing is on the launch manifest just now, sir.');
      const soon = l => { const h = (new Date(l.net) - Date.now()) / 36e5; return h < 24 ? '#ff6b6b' : h < 72 ? '#ffd166' : '#7dffb0' };
      await k.mapPoints('UPCOMING LAUNCHES', padPins(k, list, l => `${l.rocket?.configuration?.name || shortName(l)} · ${until(new Date(l.net))}`, soon), { height: '44vh', kind: 'space',
        html: k.ui.h(`Next ${list.length} launches`, 'Pads worldwide · countdown above each pad · red within 24 h'),
        after: k.ui.list(list.map(lrow)) +
          k.ui.table(['Date', 'Rocket', 'Provider'], list.map(l => [fmtWhen(new Date(l.net)), l.rocket?.configuration?.name || '', l.launch_service_provider?.abbrev || l.launch_service_provider?.name || ''])) +
          k.ui.chips(['when is the next rocket launch', 'when is the next spacex launch', 'recent rocket launches']) });
      const l = list[0];
      return k.say(`The next launch is ${l.name.split('|')[1]?.trim() || l.name} on ${l.rocket?.configuration?.name || 'a rocket'}, ${untilWords(new Date(l.net))}.`);
    },
  },
  {
    id: 'sx_next_launch', name: 'Next rocket launch',
    desc: 'The very next launch: rocket, mission, pad on the globe, countdown.',
    re: /^(?:when(?:'s| is) )?(?:the )?next (?:rocket |space )?launch(?: countdown)?$|^when(?:'s| is) the next rocket (?:launch|going up)$|^launch countdown$/,
    examples: ['when is the next rocket launch', 'launch countdown', "when's the next space launch"],
    async run(m, k) {
      k.status('CHECKING THE LAUNCH MANIFEST');
      const d = await ll(k, 'launches/upcoming/?limit=12&mode=normal');
      const l = (d.results || []).find(l => new Date(l.net) > Date.now());
      if (!l) return k.say('Nothing is on the launch manifest just now, sir.');
      await launchPanel(k, l, 'NEXT LAUNCH · ' + (l.rocket?.configuration?.name || ''));
      return k.say(`The next launch is ${l.name.split('|')[1]?.trim() || l.name} on ${l.rocket?.configuration?.name || 'a rocket'} from ${l.pad?.location?.name?.split(',')[0] || 'its pad'}, ${untilWords(new Date(l.net))}.`);
    },
  },
  {
    id: 'sx_spacex', name: 'Next SpaceX launch',
    desc: "SpaceX's next launch and the pad on the globe.",
    re: /^(?:when(?:'s| is) )?(?:the )?(?:next|upcoming) (?:spacex|falcon(?: 9| heavy)?|starship) launch(?:es)?$|^spacex(?: next)? launch(?:es)?$|^when does spacex launch next$/,
    examples: ['when is the next spacex launch', 'when is the next starship launch', 'spacex launches'],
    async run(m, k, ctx) {
      const star = /starship/.test(m[0]);
      k.status('CHECKING SPACEX MANIFEST');
      const d = await ll(k, 'launches/upcoming/?limit=10&mode=normal&lsp__name=SpaceX');
      const all = (d.results || []).filter(l => new Date(l.net) > Date.now() - 36e5);
      const l = star ? all.find(l => /starship/i.test(l.name)) : all[0];
      if (!l) return k.say(star ? 'No Starship flight is on the manifest yet, sir.' : 'SpaceX has nothing on the manifest just now.');
      await launchPanel(k, l, 'SPACEX · ' + (l.rocket?.configuration?.name || ''));
      return k.say(`SpaceX's next launch is ${l.name.split('|')[1]?.trim() || l.name} on ${l.rocket?.configuration?.name || 'Falcon 9'}, ${untilWords(new Date(l.net))}.`);
    },
  },
  {
    id: 'sx_recent_launches', name: 'Recent rocket launches',
    desc: 'The latest launches worldwide and how they went.',
    re: /^(?:show me )?(?:the )?(?:recent|latest|last|previous) (?:rocket |space )?launch(?:es)?$|^(?:what|which) rockets? (?:launched|went up) (?:recently|this week|today)$/,
    examples: ['recent rocket launches', 'last launch', 'what rockets launched this week'],
    async run(m, k) {
      k.status('READING THE LAUNCH LOG');
      const d = await ll(k, 'launches/previous/?limit=12&mode=normal');
      const list = d.results || [];
      if (!list.length) return k.say('The launch log is empty, sir.');
      const ok = list.filter(l => /success/i.test(l.status?.name || '')).length;
      const stCol = l => /success/i.test(l.status?.name || '') ? '#7dffb0' : /fail/i.test(l.status?.name || '') ? '#ff5050' : '#ffd166';
      await k.mapPoints('RECENT LAUNCHES', padPins(k, list, l => `${l.rocket?.configuration?.name || shortName(l)} · ${l.status?.abbrev || ''}`, stCol), { height: '44vh', kind: 'space',
        html: k.ui.h(`Last ${list.length} launches`, `${ok} successful · green success, red failure`) + gauges([gauge(k, ok, list.length, 'successful', ok === list.length ? '#7dffb0' : '#ffd166', `${ok}/${list.length}`)]),
        after: k.ui.list(list.map(l => ({ ...lrow(l), sub: `${fmtWhen(new Date(l.net))} · ${l.launch_service_provider?.name || ''} · ${l.pad?.location?.name || ''}`, meta: l.status?.abbrev || '' }))) +
          k.ui.chips(['upcoming rocket launches', 'when is the next spacex launch']) });
      const l = list[0];
      return k.say(`The latest was ${l.name.split('|')[1]?.trim() || l.name} on ${l.rocket?.configuration?.name || 'a rocket'}: ${(l.status?.name || 'status unknown').toLowerCase()}. ${ok} of the last ${list.length} succeeded.`);
    },
  },
  {
    id: 'sx_astronauts', name: 'People in space',
    desc: 'Everyone in space right now, with photos and time aloft.',
    re: /^(?:who(?:'s| is| are)|how many (?:people|astronauts|humans) are) (?:currently )?(?:in space|in orbit|on the space station|up there)(?: right now| now| today)?$|^(?:people|astronauts|humans) in (?:space|orbit)(?: right now| now)?$/,
    examples: ['who is in space right now', 'how many people are in space', 'astronauts in space'],
    async run(m, k) {
      k.status('TAKING THE ORBITAL HEADCOUNT');
      const d = await ll(k, 'astronauts/?in_space=true&limit=40&mode=list');
      const list = (d.results || []).filter(a => !/non-human/i.test(a.type?.name || ''));
      if (!list.length) return k.say('Remarkably, nobody appears to be in space right now, sir.');
      const by = {}; for (const a of list) { const g = a.agency?.abbrev || a.agency?.name || 'Other'; by[g] = (by[g] || 0) + 1 }
      // Crew portraits first, as a photo wall, then where the station is right now.
      const crew = list.filter(a => a.image?.image_url).map((a, i) => `<figure style="margin:0;text-align:center;animation:pkIn .5s ${(i * .06).toFixed(2)}s both">${a.wiki ? `<a href="${k.esc(a.wiki)}" target="_blank" rel="noopener">` : ''}<img src="${k.esc(a.image.thumbnail_url || a.image.image_url)}" alt="${k.esc(a.name)}" loading="lazy" style="width:100%;aspect-ratio:1;object-fit:cover;object-position:top;border-radius:50%;border:2px solid var(--c);box-shadow:0 0 16px color-mix(in srgb,var(--c) 60%,transparent)">${a.wiki ? '</a>' : ''}<figcaption style="font-size:14px;color:#fff;margin-top:6px">${k.esc(a.name)}</figcaption><figcaption style="font-size:12px;opacity:.7">${k.esc(a.agency?.abbrev || '')} · ${k.esc(k0(isoDur(a.time_in_space)))} days aloft</figcaption></figure>`).join('');
      const top = k.ui.big(list.length, 'humans off-world') + (crew ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:14px;margin:12px 0">${crew}</div>` : '');
      const rest = k.ui.bars(Object.entries(by).sort((a, b) => b[1] - a[1]).map(([g, n]) => ({ label: g, value: n, show: n }))) +
        k.ui.table(['Name', 'Agency', 'Nationality', 'Career days in space'], list.map(a => [a.name, a.agency?.abbrev || '', a.nationality?.[0]?.nationality_name || '', k0(isoDur(a.time_in_space))])) +
        k.ui.chips(['where is the iss', 'when is the next rocket launch']);
      const iss = await k.get('https://api.wheretheiss.at/v1/satellites/25544', { ttl: 5 }).catch(() => null);
      if (iss && isFinite(iss.latitude)) await k.mapPoints(`${list.length} PEOPLE IN SPACE`, [{ lat: iss.latitude, lon: iss.longitude, label: `ISS · ${k0(iss.altitude)} km up · ${k0(iss.velocity)} km/h`, color: '#4dabf7', size: 2, info: '<b>International Space Station</b><br>Position right now' }], { html: top, after: rest, zoom: 3, height: '32vh', kind: 'space' });
      else k.panel(`${list.length} PEOPLE IN SPACE`, top + rest, 'space');
      const names = list.slice(0, 3).map(a => a.name).join(', ');
      return k.say(`There are ${list.length} people in space right now, including ${names}.`);
    },
  },
  {
    id: 'sx_events', name: 'Upcoming space events',
    desc: 'Spacewalks, dockings, landings and other upcoming spaceflight events.',
    re: /^(?:upcoming |next )?(?:space(?:flight)? events|spacewalks?|space station events|dockings)(?: coming up| this week| this month)?$|^(?:what'?s|what is) (?:happening|coming up) in space(?: this week)?$/,
    examples: ['upcoming space events', "what's happening in space this week", 'spacewalks'],
    async run(m, k) {
      k.status('READING THE SPACEFLIGHT CALENDAR');
      const d = await ll(k, 'events/upcoming/?limit=10');
      const list = (d.results || []).filter(e => e.date);
      if (!list.length) return k.say('The spaceflight calendar is clear, sir.');
      k.panel('SPACE EVENTS', k.ui.h('Coming up in space', 'Spacewalks, dockings, landings, tests') +
        (list[0].image?.image_url ? k.ui.img(list[0].image.image_url, list[0].name) : '') +
        k.ui.list(list.map(e => ({ title: e.name, sub: `${fmtWhen(new Date(e.date))} · ${e.type?.name || ''}${e.location ? ' · ' + e.location : ''}`, meta: until(new Date(e.date)), img: e.image?.thumbnail_url }))) +
        (list[0].description ? k.ui.p(list[0].description) : ''), 'space');
      return k.say(`Next up: ${list[0].name}, ${untilWords(new Date(list[0].date))}.`);
    },
  },
  {
    id: 'sx_space_weather', name: 'Space weather',
    desc: 'NOAA space weather: storm scales, Kp index, solar wind and flare odds.',
    re: /^(?:what'?s the |how'?s the |current |today'?s )?space weather(?: today| now| report| forecast)?$|^(?:is there |any )?(?:a )?(?:geomagnetic|solar) storm(?:s)?(?: today| now| coming)?$/,
    examples: ['space weather', "what's the space weather today", 'is there a geomagnetic storm'],
    async run(m, k) {
      k.status('CONTACTING NOAA SWPC');
      const [sc, kp, ws, mg, pr] = await Promise.all([k.get(SW + 'products/noaa-scales.json', { ttl: 600 }), kpData(k),
        k.get(SW + 'products/summary/solar-wind-speed.json', { ttl: 300 }).catch(() => []), k.get(SW + 'products/summary/solar-wind-mag-field.json', { ttl: 300 }).catch(() => []), k.get(SW + 'json/solar_probabilities.json', { ttl: 3600 }).catch(() => [])]);
      const now = sc['0'] || {}, speed = (Array.isArray(ws) ? ws[0] : ws)?.proton_speed, bz = (Array.isArray(mg) ? mg[0] : mg)?.bz_gsm, p = pr[0] || {};
      const lvl = (s, t) => (s?.Scale ?? '0') === '0' || s?.Scale == null ? 'None' : `${t}${s.Scale}`;
      k.panel('SPACE WEATHER', k.ui.h('Space weather now', 'NOAA Space Weather Prediction Center') + k.ui.big('Kp ' + k.num(kp.now, 1), kpWord(kp.now)) +
        gauges([gauge(k, kp.now, 9, 'Kp now', kpCol(kp.now), k.num(kp.now, 1)), kp.max != null && gauge(k, kp.max, 9, 'Kp next 24h', kpCol(kp.max), k.num(kp.max, 1)),
          speed && gauge(k, +speed, 1000, 'km/s solar wind', +speed > 600 ? '#ff6b6b' : +speed > 450 ? '#ffd166' : '#7dffb0', k0(+speed)), bz != null && gauge(k, Math.max(0, -bz), 20, 'Bz nT (south = aurora)', bz < -5 ? '#ff6b6b' : bz < 0 ? '#ffd166' : '#7dffb0', String(bz)),
          p.m_class_1_day != null && gauge(k, +p.m_class_1_day, 100, 'M-flare odds %'), p.x_class_1_day != null && gauge(k, +p.x_class_1_day, 100, 'X-flare odds %')]) +
        k.ui.kv([['Geomagnetic storm', lvl(now.G, 'G')], ['Solar radiation', lvl(now.S, 'S')], ['Radio blackout', lvl(now.R, 'R')], ['Solar wind', speed ? speed + ' km/s' : null], ['Bz', bz != null ? bz + ' nT' : null], ['Kp next 24h max', kp.max != null ? k.num(kp.max, 1) : null], ['M-flare odds', p.m_class_1_day != null ? p.m_class_1_day + '%' : null], ['X-flare odds', p.x_class_1_day != null ? p.x_class_1_day + '%' : null]]) +
        k.ui.spark(kp.rows.map(r => r.kp), ['Kp, 7 days ago', 'now']) + k.ui.chips(['aurora forecast', 'solar flares', 'solar wind', 'kp index']), 'space');
      return k.say(`Space weather shows ${kpWord(kp.now)}, Kp ${k.num(kp.now, 1)}${speed ? `, with the solar wind at ${speed} kilometres a second` : ''}.`);
    },
  },
  {
    id: 'sx_aurora', name: 'Aurora forecast',
    desc: 'Chance of seeing the northern or southern lights where you are, from the Kp forecast.',
    re: /^(?:what'?s the |show me the )?(?:aurora|northern lights|southern lights|aurora borealis)(?: forecast| tonight| chances?| alert)?(?: (?:for|in|at) (.+))?$|^(?:can|will) i see the (?:aurora|northern lights|southern lights)(?: tonight)?(?: (?:from|in) (.+))?$/,
    examples: ['aurora forecast', 'can i see the northern lights tonight', 'aurora forecast for tromso'],
    async run(m, k) {
      k.status('READING THE KP FORECAST');
      const place = m[1] || m[2];
      const [kp, at] = await Promise.all([kpData(k), place ? k.geocode(place) : k.here()]);
      const peak = Math.max(kp.now, kp.max ?? 0), need = auroraLat(peak), lat = Math.abs(at.lat);
      const chance = lat >= need + 3 ? 'Good' : lat >= need ? 'Possible' : lat >= need - 4 ? 'Unlikely' : 'Very unlikely';
      const where = at.name || place || 'your location';
      const cc = { Good: '#7dffb0', Possible: '#ffd166', Unlikely: '#ff9e3d', 'Very unlikely': '#ff6b6b' }[chance], hemi = at.lat >= 0 ? 1 : -1;
      const edge = Array.from({ length: 37 }, (_, i) => ({ lat: hemi * need, lon: -180 + i * 10 }));
      await k.mapPoints('AURORA · ' + where, [{ lat: at.lat, lon: at.lon, color: cc, size: 1.8, label: `${where} · ${chance}`, info: `<b>${k.esc(where)}</b><br>Latitude ${k.esc(k.num(at.lat, 1))}°<br>Aurora visible from about ${k.esc(k.num(need, 0))}° tonight` }], { lines: [edge], zoom: 3, height: '36vh', kind: 'space',
        html: k.ui.h(`Aurora outlook for ${where}`, `${at.lat >= 0 ? 'Northern' : 'Southern'} lights · latitude ${k.num(at.lat, 1)}°`) + k.ui.big(chance, `Kp ${k.num(peak, 1)} peak`) +
          gauges([gauge(k, peak, 9, 'Kp peak · 24h', kpCol(peak), k.num(peak, 1)), gauge(k, kp.now, 9, 'Kp now', kpCol(kp.now), k.num(kp.now, 1)), gauge(k, Math.max(0, Math.min(10, lat - need + 6)), 10, 'from the line · ' + chance.toLowerCase(), cc, (lat >= need ? '+' : '−') + k.num(Math.abs(lat - need), 0) + '°')]) +
          k.ui.kv([['Kp now', k.num(kp.now, 1)], ['Kp next 24h', kp.max != null ? k.num(kp.max, 1) : '—'], ['Visible from about', `${k.num(need, 0)}° latitude`], ['Your latitude', `${k.num(lat, 1)}°`]]),
        after: k.ui.note('The moving dashed line is roughly how far from the pole the aurora may be seen tonight.') +
          (kp.pred.length ? k.ui.h('Kp forecast', 'Three-hour blocks, UTC') + k.ui.bars(kp.pred.slice(0, 12).map(r => ({ label: fmtWhen(new Date(r.t + 'Z'), 'UTC'), value: r.kp, show: k.num(r.kp, 2) }))) : '') +
          k.ui.note('Rule of thumb only: dark, clear skies away from city lights help enormously. Best between 10 pm and 2 am.') + k.ui.chips(['space weather', 'moon phase tonight']) });
      return k.say(chance === 'Good' ? `Good odds for the aurora from ${where}, with Kp reaching ${k.num(peak, 0)}. Look poleward once it's properly dark.` :
        chance === 'Possible' ? `Aurora is possible from ${where} if the skies are clear and dark, with Kp around ${k.num(peak, 0)}.` :
        `I'm afraid the aurora is ${chance.toLowerCase()} from ${where}; it would need Kp of about ${k.num(Math.min(9, (66.5 - lat) / 2.05), 0)}, and we're at ${k.num(peak, 0)}.`);
    },
  },
  {
    id: 'sx_flares', name: 'Solar flares',
    desc: 'Solar X-ray flares over the last week from the GOES satellites.',
    re: /^(?:any |recent |latest |today'?s )?solar flares?(?: today| this week| recently)?$|^(?:has|did) the sun (?:flared|had a flare|erupt(?:ed)?)(?: today| recently| this week)?$|^x[- ]?ray flares?$/,
    examples: ['solar flares', 'any solar flares today', 'has the sun flared recently'],
    async run(m, k) {
      k.status('READING GOES X-RAY SENSORS');
      const [wk, pr] = await Promise.all([k.get(SW + 'json/goes/primary/xray-flares-7-day.json', { ttl: 900 }), k.get(SW + 'json/solar_probabilities.json', { ttl: 3600 }).catch(() => [])]);
      const fl = (wk || []).filter(f => f.max_class).map(f => ({ cls: f.max_class, t: new Date(f.max_time), v: flareVal(f.max_class) }));
      const p = pr[0] || {};
      if (!fl.length) return k.say('The Sun has been perfectly quiet this week, sir. No flares recorded.');
      const top = [...fl].sort((a, b) => b.v - a.v)[0], strong = fl.filter(f => f.v >= 4).length;
      k.panel('SOLAR FLARES · 7 DAYS', k.ui.h(`${fl.length} flares this week`, 'GOES X-ray peak class: A < B < C < M < X (each ten times stronger)') + k.ui.big(top.cls, 'strongest · ' + fmtWhen(top.t)) +
        gauges([gauge(k, top.v, 6, 'strongest class', top.v >= 5 ? '#ff5050' : top.v >= 4 ? '#ff9e3d' : top.v >= 3 ? '#ffd166' : '#7dffb0', top.cls), p.c_class_1_day != null && gauge(k, +p.c_class_1_day, 100, 'C-flare odds %'), p.m_class_1_day != null && gauge(k, +p.m_class_1_day, 100, 'M-flare odds %'), p.x_class_1_day != null && gauge(k, +p.x_class_1_day, 100, 'X-flare odds %')]) +
        (fl.length > 1 ? k.ui.p('Flare strength through the week') + k.ui.spark([...fl].sort((a, b) => a.t - b.t).map(f => f.v), ['7 days ago', 'now']) : '') +
        k.ui.kv([['M or X class', strong], ['C-flare odds 24h', p.c_class_1_day != null ? p.c_class_1_day + '%' : null], ['M-flare odds 24h', p.m_class_1_day != null ? p.m_class_1_day + '%' : null], ['X-flare odds 24h', p.x_class_1_day != null ? p.x_class_1_day + '%' : null]]) +
        k.ui.bars([...fl].sort((a, b) => b.v - a.v).slice(0, 14).map(f => ({ label: fmtWhen(f.t), value: f.v, show: f.cls }))) + k.ui.chips(['space weather', 'aurora forecast']), 'space');
      return k.say(`${fl.length} flares in the past week. The strongest was a class ${top.cls}${strong ? `, and ${strong} reached M class or above` : ', nothing alarming'}.`);
    },
  },
  {
    id: 'sx_kp', name: 'Kp index',
    desc: 'The planetary K index: geomagnetic activity now, over the week, and forecast.',
    re: /^(?:what'?s the |current |today'?s )?(?:planetary )?(?:kp|k p|k) index(?: now| today| forecast)?$|^geomagnetic (?:activity|index)(?: now| today)?$/,
    examples: ['kp index', "what's the kp index", 'geomagnetic activity'],
    async run(m, k) {
      k.status('CONTACTING NOAA SWPC');
      const kp = await kpData(k);
      if (!kp.rows.length) return k.say('NOAA has no Kp readings just now, sir.');
      k.panel('KP INDEX', k.ui.big('Kp ' + k.num(kp.now, 2), kpWord(kp.now)) +
        gauges([gauge(k, kp.now, 9, 'Kp now · ' + (kp.now >= 5 ? 'storm' : kp.now >= 4 ? 'active' : 'quiet'), kpCol(kp.now), k.num(kp.now, 1)), kp.max != null && gauge(k, kp.max, 9, 'max next 24h', kpCol(kp.max), k.num(kp.max, 1))]) + k.ui.spark(kp.rows.map(r => r.kp), [fmtDate(new Date(kp.rows[0].t + 'Z')), 'now']) +
        (kp.pred.length ? k.ui.h('Forecast', 'Three-hour blocks, UTC') + k.ui.bars(kp.pred.slice(0, 16).map(r => ({ label: fmtWhen(new Date(r.t + 'Z'), 'UTC'), value: r.kp, show: k.num(r.kp, 2) }))) : '') +
        k.ui.note('Kp 0 to 9. Kp 5 or more is a geomagnetic storm.') + k.ui.chips(['aurora forecast', 'space weather']), 'space');
      return k.say(`The Kp index is ${k.num(kp.now, 1)}, meaning ${kpWord(kp.now)}${kp.max != null ? kp.max > kp.now ? `. It may reach ${k.num(kp.max, 1)} in the next day` : `, easing to about ${k.num(kp.max, 1)} at most over the next day` : ''}.`);
    },
  },
  {
    id: 'sx_solar_wind', name: 'Solar wind',
    desc: 'Solar wind speed and magnetic field at the L1 point right now.',
    re: /^(?:what'?s the |current |how fast is the )?solar wind(?: speed| now| today)?$/,
    examples: ['solar wind', 'how fast is the solar wind', 'solar wind speed'],
    async run(m, k) {
      k.status('READING L1 SENSORS');
      const [ws, mg] = await Promise.all([k.get(SW + 'products/summary/solar-wind-speed.json', { ttl: 300 }), k.get(SW + 'products/summary/solar-wind-mag-field.json', { ttl: 300 })]);
      const s = (Array.isArray(ws) ? ws[0] : ws) || {}, b = (Array.isArray(mg) ? mg[0] : mg) || {};
      if (s.proton_speed == null) return k.say('The solar wind sensors are silent just now, sir.');
      const v = +s.proton_speed, word = v > 700 ? 'very fast' : v > 500 ? 'fast' : v > 350 ? 'moderate' : 'slow';
      k.panel('SOLAR WIND', k.ui.big(k0(v), 'km/s · ' + word) +
        gauges([gauge(k, v, 1000, 'km/s · ' + word, v > 600 ? '#ff6b6b' : v > 450 ? '#ffd166' : '#7dffb0', k0(v)), b.bt != null && gauge(k, +b.bt, 30, 'Bt nT', '#4dabf7', String(b.bt)), b.bz_gsm != null && gauge(k, Math.max(0, -b.bz_gsm), 20, 'Bz nT (south = aurora)', b.bz_gsm < -5 ? '#ff6b6b' : b.bz_gsm < 0 ? '#ffd166' : '#7dffb0', String(b.bz_gsm))]) +
        k.ui.kv([['Speed', k0(v) + ' km/s'], ['Speed', k0(v * 3600) + ' km/h'], ['Total field Bt', b.bt != null ? b.bt + ' nT' : null], ['Bz', b.bz_gsm != null ? b.bz_gsm + ' nT' : null], ['Sun to Earth', `${k.num(AU / v / 86400, 1)} days at this speed`], ['Measured', s.time_tag ? fmtTime(new Date(s.time_tag)) : null]]) +
        k.ui.bars([{ label: 'Slow wind', value: 300 }, { label: 'Now', value: v }, { label: 'Fast stream', value: 700 }, { label: 'Big CME', value: 1500 }].map(x => ({ ...x, show: x.value + ' km/s' }))) +
        k.ui.note('A southward (negative) Bz couples with Earth\'s field and favours aurora.') + k.ui.chips(['space weather', 'aurora forecast']), 'space');
      return k.say(`The solar wind is ${word}, at ${k0(v)} kilometres a second${b.bz_gsm != null ? `, with Bz at ${b.bz_gsm} nanotesla` : ''}.`);
    },
  },
  {
    id: 'sx_moon_phase', name: 'Moon phase',
    desc: "Tonight's moon phase, illumination, age and the next full and new moons.",
    re: /^(?:what(?:'s| is) the )?(?:moon(?:'s)? phase|phase of the moon|moon)(?: tonight| today| now| right now)?$|^(?:how full is|what does) the moon(?: look like)?(?: tonight| today)?$|^moon phase$/,
    examples: ['moon phase tonight', "what's the phase of the moon", 'how full is the moon tonight'],
    async run(m, k) {
      const now = new Date(), mo = moonNow(now), full = moonEvents(now, 1, 0.5)[0], nu = moonEvents(now, 1, 0)[0];
      k.panel('MOON · ' + mo.name, moonSvg(mo.f) + k.ui.h(mo.name, `${k.num(mo.illum * 100, 0)}% illuminated · ${k.num(mo.age, 1)} days old`) +
        k.ui.kv([['Illumination', k.num(mo.illum * 100, 0) + '%'], ['Age', k.num(mo.age, 1) + ' days'], ['Next full moon', fmtWhen(full)], ['Next new moon', fmtWhen(nu)], ['Distance', '~384,400 km'], ['Light time', '1.3 seconds']]) +
        k.ui.chips(['when is the next full moon', 'what planets are visible tonight', 'aurora forecast']), 'space');
      return k.say(`Tonight's moon is a ${mo.name.toLowerCase()}, ${k.num(mo.illum * 100, 0)} percent lit. The next full moon is ${spokenDate(full)}.`);
    },
  },
  {
    id: 'sx_full_moon', name: 'Next full or new moon',
    desc: 'Dates of the coming full moons (with their traditional names) or new moons.',
    re: /^(?:when(?:'s| is) )?(?:the )?(?:next|upcoming) (full|new) moons?$|^(full|new) moon (?:dates|calendar|schedule)$|^when(?:'s| is) the (full|new) moon$/,
    examples: ['when is the next full moon', 'when is the next new moon', 'full moon dates'],
    async run(m, k) {
      const kind = m[1] || m[2] || m[3], list = moonEvents(new Date(), 12, kind === 'full' ? 0.5 : 0);
      const nm = d => kind === 'full' ? MOON_NAMES[d.getMonth()] : 'New Moon';
      k.panel((kind === 'full' ? 'FULL' : 'NEW') + ' MOONS', moonSvg(kind === 'full' ? 0.5 : 0.02) + k.ui.h(`Next ${kind} moon: ${fmtDate(list[0])}`, `${untilWords(list[0])} · ${fmtTime(list[0])} your time`) +
        k.ui.list(list.map(d => ({ title: fmtDate(d), sub: nm(d) + ' · ' + fmtTime(d), meta: until(d) }))) + k.ui.chips(['moon phase tonight', kind === 'full' ? 'when is the next new moon' : 'when is the next full moon']), 'space');
      return k.say(`The next ${kind} moon is ${spokenDate(list[0])}${kind === 'full' ? `, the ${nm(list[0])}` : ''}, ${untilWords(list[0])}.`);
    },
  },
  {
    id: 'sx_planets_tonight', name: 'Planets visible tonight',
    desc: 'Which planets you can see tonight from where you are, when and where to look.',
    re: /^(?:what|which) planets (?:are|can i see|will be)(?: visible)?(?: in the sky)? (?:tonight|now|this evening)(?: (?:from|in) (.+))?$|^(?:visible )?planets (?:visible )?(?:tonight|in the sky tonight)(?: (?:from|in) (.+))?$|^(?:can i see|where is) (mercury|venus|mars|jupiter|saturn|uranus|neptune) (?:tonight|in the sky)$/,
    examples: ['what planets are visible tonight', 'planets tonight from sydney', 'can i see jupiter tonight'],
    async run(m, k) {
      const place = m[1] || m[2], only = m[3];
      k.status('COMPUTING PLANET POSITIONS');
      const at = place ? await k.geocode(place) : await k.here(), tz = at.tz;
      const start = new Date(), out = [];
      for (const p of ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']) {
        let best = null;
        for (let i = 0; i <= 72; i++) {
          const t = new Date(start.getTime() + i * 20 * 6e4), s = geo('sun', t);
          if (altitude(s.ra, s.dec, t, at.lat, at.lon) > -8) continue;
          const g = geo(p, t), alt = altitude(g.ra, g.dec, t, at.lat, at.lon);
          if (!best || alt > best.alt) best = { alt, t, g };
        }
        const g0 = geo(p, start);
        const az = best ? (() => { const L = at.lat * DEG, H = (280.46061837 + 360.98564736629 * (jd(best.t) - 2451545)) * DEG + at.lon * DEG - best.g.ra; return (Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(L) - Math.tan(best.g.dec) * Math.cos(L)) / DEG + 180) % 360 })() : 0;
        const dir = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(az / 45) % 8];
        out.push({ p, vis: best && best.alt > 8 && Math.abs(g0.elong) > 12, best, dist: g0.dist, elong: g0.elong, dir, eye: !/uranus|neptune/.test(p) });
      }
      const vis = out.filter(o => o.vis);
      const where = at.name || place || 'here';
      if (only) {
        const o = out.find(x => x.p === only);
        k.panel(only.toUpperCase() + ' TONIGHT', k.ui.h(`${k.cap(only)} from ${where}`, o.vis ? `Best around ${fmtTime(o.best.t, tz)}, ${k.num(o.best.alt, 0)}° up in the ${o.dir}` : 'Not well placed tonight') +
          k.ui.kv([['Distance', k.num(o.dist, 2) + ' AU'], ['Distance', k0(o.dist * AU) + ' km'], ['From the Sun', k.num(Math.abs(o.elong), 0) + '°'], ['Sky', o.elong > 0 ? 'Evening' : 'Morning'], ['Light time', lightTime(o.dist * AU / C)]]) + k.ui.chips(['what planets are visible tonight', 'tell me about ' + only]), 'space');
        return k.say(o.vis ? `Yes, ${k.cap(only)} is up tonight. Look ${o.dir} around ${fmtTime(o.best.t, tz)}, about ${k.num(o.best.alt, 0)} degrees high.` : `I'm afraid ${k.cap(only)} isn't well placed tonight; it's too close to the Sun or below the horizon.`);
      }
      k.panel('PLANETS TONIGHT · ' + where, k.ui.h(vis.length ? `${vis.length} planets up tonight` : 'A quiet night for planets', `From ${where} · best viewing time, height and direction`) +
        k.ui.list(out.map(o => ({ title: k.cap(o.p) + (o.vis && !o.eye ? ' (telescope)' : ''), sub: o.vis ? `Best ${fmtTime(o.best.t, tz)} · ${k.num(o.best.alt, 0)}° high in the ${o.dir}` : Math.abs(o.elong) < 12 ? 'Lost in the Sun\'s glare' : 'Below the horizon at night', meta: o.vis ? '● visible' : '—', run: 'can i see ' + o.p + ' tonight' }))) +
        k.ui.bars(out.map(o => ({ label: k.cap(o.p), value: o.best ? Math.max(0, o.best.alt) : 0, show: o.best && o.best.alt > 0 ? k.num(o.best.alt, 0) + '°' : 'down' }))) +
        k.ui.note('Computed on-device from orbital elements; positions accurate to a degree or so.') + k.ui.chips(['moon phase tonight', 'aurora forecast']), 'space');
      const eye = vis.filter(o => o.eye).map(o => k.cap(o.p));
      return k.say(eye.length ? `Tonight you can see ${eye.length > 1 ? eye.slice(0, -1).join(', ') + ' and ' + eye.at(-1) : eye[0]} with the naked eye. Details are on screen.` : 'No bright planets are well placed tonight, I\'m afraid.');
    },
  },
  {
    id: 'sx_planet', name: 'Planet facts',
    desc: 'Size, gravity, day and year length, moons and temperature of any planet.',
    re: new RegExp(`^(?:tell me about|facts about|fun facts about|planet facts(?: for| about)?|info on|stats for) (?:the )?(?:planet |dwarf planet )?(${PL})$|^(${PL}) (?:facts|stats|fact file)$`),
    examples: ['tell me about mars', 'facts about the planet jupiter', 'saturn facts'],
    async run(m, k) {
      const p = m[1] || m[2], [dia, g, day, yr, moons, dist, temp, mass, note] = PLANETS[p];
      k.status('CONSULTING THE ALMANAC');
      let img = '';
      try { const d = await k.get('https://images-api.nasa.gov/search?media_type=image&page_size=20&q=' + encodeURIComponent(p + ' planet'), { ttl: 604800 }); const it = (d.collection?.items || []).find(i => new RegExp(p, 'i').test(i.data?.[0]?.title || '')); if (it) img = it.links[0].href.replace('~thumb', '~medium') } catch {}
      const now = p !== 'earth' && ELEM[p] ? geo(p, new Date()) : null;
      k.panel(p.toUpperCase(), (img ? k.ui.img(img, p) : '') + k.ui.h(k.cap(p), note) +
        k.ui.kv([['Diameter', k0(dia) + ' km'], ['Mass', k.num(mass, 3) + ' × Earth'], ['Gravity', g + ' m/s²'], ['Day', day >= 48 ? k.num(day / 24, 1) + ' Earth days' : k.num(day, 1) + ' hours'], ['Year', yr > 1000 ? k.num(yr / 365.25, 1) + ' Earth years' : k.num(yr, 0) + ' days'], ['Moons', moons], ['From the Sun', k0(dist) + ' million km'], ['Mean temp', temp + ' °C'], ['From Earth now', now ? k0(now.dist * AU / 1e6) + ' million km' : null]]) +
        k.ui.h('Size compared', 'Diameter in km') + k.ui.bars(['earth', p].filter((x, i, a) => a.indexOf(x) === i).concat(p === 'jupiter' ? [] : ['jupiter']).map(x => ({ label: k.cap(x), value: PLANETS[x][0], show: k0(PLANETS[x][0]) + ' km' }))) +
        k.ui.chips([`how much would i weigh on ${p}`, `how far is ${p}`, 'what planets are visible tonight']), 'space');
      return k.say(`${k.cap(p)}: ${note}`);
    },
  },
  {
    id: 'sx_planets_compare', name: 'Compare the planets',
    desc: 'All the planets side by side: size, distance, moons, day and year.',
    re: /^(?:compare (?:the )?planets|planet sizes|planets compared|(?:list|show)(?: me)? (?:all )?the planets|solar system (?:overview|planets|facts)|(?:how big|how far) are the planets)$/,
    examples: ['compare the planets', 'planet sizes', 'solar system overview'],
    async run(m, k) {
      const names = Object.keys(PLANETS).filter(p => p !== 'pluto');
      k.panel('THE PLANETS', k.ui.h('The solar system', 'Eight planets, inner to outer') + k.ui.h('Diameter', 'km') + k.ui.bars(names.map(p => ({ label: k.cap(p), value: PLANETS[p][0], show: k0(PLANETS[p][0]) }))) +
        k.ui.h('Distance from the Sun', 'million km') + k.ui.bars(names.map(p => ({ label: k.cap(p), value: PLANETS[p][5], show: k0(PLANETS[p][5]) }))) +
        k.ui.table(['Planet', 'Moons', 'Day', 'Year', 'Gravity'], names.map(p => { const x = PLANETS[p]; return [k.cap(p), x[4], x[2] >= 48 ? k.num(x[2] / 24, 0) + ' d' : k.num(x[2], 1) + ' h', x[3] > 1000 ? k.num(x[3] / 365.25, 1) + ' yr' : k.num(x[3], 0) + ' d', x[1] + ' m/s²'] })) +
        k.ui.chips(names.map(p => 'tell me about ' + p)), 'space');
      return k.say('Here are the eight planets side by side. Jupiter could swallow eleven Earths across its middle.');
    },
  },
  {
    id: 'sx_distance', name: 'Distance and light time to a planet',
    desc: "How far a planet is from Earth right now, and how long its light takes to reach us.",
    re: new RegExp(`^how (?:far away|far) is (?:the planet )?(${PL.replace('earth|', '')})(?: from (?:the )?earth)?(?: right now| now| today)?$|^how long (?:does|would) (?:it take )?(?:light|a radio signal|a signal)(?: take)? to (?:reach|get to|travel to) (?:the planet )?(${PL.replace('earth|', '')}|the sun|the moon)$|^light (?:travel )?time to (${PL.replace('earth|', '')}|the sun|the moon)$|^distance to (${PL.replace('earth|', '')})$`),
    examples: ['how far is mars', 'how long does light take to reach jupiter', 'light travel time to the sun', 'distance to neptune'],
    async run(m, k) {
      const raw = m[1] || m[2] || m[3] || m[4], p = normWorld(raw);
      let km;
      if (p === 'moon') km = 384400;
      else if (!ELEM[p] && p !== 'sun') km = PLANETS[p][5] * 1e6;
      else km = geo(p, new Date()).dist * AU;
      const sec = km / C;
      const rows = ['moon', 'sun', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'].filter(x => x === 'moon' || x === 'sun' || ELEM[x]).map(x => { const d = x === 'moon' ? 384400 : geo(x, new Date()).dist * AU; return { x, d } });
      k.panel('DISTANCE · ' + p.toUpperCase(), k.ui.h(`${k.cap(p)} right now`, 'Distance from Earth today, computed from orbital elements') + k.ui.big(k0(km / 1e6 >= 1 ? km / 1e6 : km), km >= 1e6 ? 'million km' : 'km') +
        k.ui.kv([['Light time', lightTime(sec)], ['In AU', k.num(km / AU, 3)], ['In miles', k0(km * 0.621371)], ['Round-trip signal', lightTime(sec * 2)], ['By car at 100 km/h', k0(km / 100 / 24 / 365.25) + ' years'], ['By Apollo (40,000 km/h)', km / 40000 / 24 > 365 ? k.num(km / 40000 / 24 / 365.25, 1) + ' years' : k.num(km / 40000 / 24, 1) + ' days']]) +
        k.ui.h('Light time from Earth', 'today') + k.ui.bars(rows.map(r => ({ label: k.cap(r.x), value: Math.log10(r.d / C + 1), show: lightTime(r.d / C) }))), 'space');
      return k.say(`${k.cap(p)} is about ${km >= 1e6 ? k0(km / 1e6) + ' million' : k0(km)} kilometres away right now. Light takes ${lightTime(sec)} to cross that distance.`);
    },
  },
  {
    id: 'sx_weight', name: 'Your weight on other worlds',
    desc: 'What you would weigh on the Moon, Mars, Jupiter or anywhere in the solar system.',
    re: new RegExp(`^(?:what|how much) (?:would|will|do) i weigh on (?:the planet )?(${WORLDS}|other planets|the other planets|each planet)(?: if i weigh (\\d+(?:\\.\\d+)?) ?(kg|kilos?|kilograms?|pounds|lbs?|stone)?)?$|^my weight on (${WORLDS}|other planets)(?: (?:if i weigh |at )?(\\d+(?:\\.\\d+)?) ?(kg|kilos?|kilograms?|pounds|lbs?|stone)?)?$`),
    examples: ['how much would i weigh on mars', 'what would i weigh on jupiter if i weigh 80 kg', 'my weight on the moon at 150 pounds', 'what would i weigh on other planets if i weigh 12 stone'],
    async run(m, k) {
      const w = m[1] || m[4], n = m[2] || m[5], u = (m[3] || m[6] || 'kg').replace(/s$/, '');
      const unit = /^(?:lb|pound)/.test(u) ? 'pounds' : u === 'stone' ? 'stone' : 'kilograms';
      const mass = n ? +n : k.store.get('sx_weight', unit === 'pounds' ? 154 : unit === 'stone' ? 11 : 70);
      if (n) k.store.set('sx_weight', mass);
      const all = /other|each/.test(w), p = all ? null : normWorld(w);
      const f = x => mass * GRAV[x] / GRAV.earth, fmt = v => `${k.num(v, 1)} ${unit === 'kilograms' ? 'kg' : unit === 'pounds' ? 'lb' : 'st'}`;
      const list = ['moon', 'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'sun'];
      k.panel('WEIGHT · ' + (p || 'SOLAR SYSTEM').toUpperCase(), (p ? k.ui.big(fmt(f(p)), 'on ' + k.cap(p)) : k.ui.h('Your weight across the solar system', `${fmt(mass)} on Earth`)) +
        k.ui.bars(list.filter(x => x !== 'sun').map(x => ({ label: k.cap(x), value: f(x), show: fmt(f(x)) }))) +
        k.ui.kv([['On Earth', fmt(mass)], ['On the Sun', fmt(f('sun'))], ['Jump height on ' + k.cap(p || 'mars'), k.num(GRAV.earth / GRAV[p || 'mars'] * 0.5, 1) + ' m']]) +
        (n ? '' : k.ui.note(`Assuming ${fmt(mass)} on Earth. Say "my weight on ${p || 'mars'} at 80 kg" to use yours.`)), 'space');
      return k.say(p ? `You would weigh ${k.num(f(p), 1)} ${unit} on ${p === 'moon' || p === 'sun' ? 'the ' + k.cap(p) : k.cap(p)}${n ? '' : `, assuming ${k.num(mass, 0)} ${unit} on Earth`}.` : `On Jupiter you'd weigh ${k.num(f('jupiter'), 0)} ${unit}, on the Moon a mere ${k.num(f('moon'), 0)}. The full list is on screen.`);
    },
  },
  {
    id: 'sx_age', name: 'Your age on other planets',
    desc: 'How old you would be in Mars years, Jupiter years and so on.',
    re: new RegExp(`^how old (?:would i be|am i|will i be) on (${PL}|other planets|the other planets|each planet)(?: if i(?:'m| am) (\\d{1,3})(?: years old)?| if i was born in (\\d{4}))?$|^my age on (${PL}|other planets)(?: (?:if i(?:'m| am) |at )?(\\d{1,3})| born in (\\d{4}))?$`),
    examples: ["how old would i be on mars if i'm 30", 'how old am i on other planets if i was born in 1990', 'my age on jupiter at 40'],
    async run(m, k) {
      const w = m[1] || m[4], ageN = m[2] || m[5], born = m[3] || m[6];
      let years = born ? (Date.now() - new Date(+born, 6, 1)) / 864e5 / 365.25 : ageN ? +ageN + 0.5 : k.store.get('sx_age', null);
      if (years == null) return k.say('Tell me your age and I shall work it out, sir. For example: how old would I be on Mars if I\'m 30.');
      k.store.set('sx_age', years);
      const days = years * 365.25, all = /other|each/.test(w), p = all ? null : w, age = x => days / YEAR[x];
      const list = Object.keys(YEAR);
      const nextBday = x => { const left = (1 - (age(x) % 1)) * YEAR[x]; return new Date(Date.now() + left * 864e5) };
      k.panel('AGE · ' + (p || 'SOLAR SYSTEM').toUpperCase(), (p ? k.ui.big(k.num(age(p), 2), `${k.cap(p)} years old`) : k.ui.h('Your age across the solar system', `${k.num(years, 1)} Earth years`)) +
        k.ui.bars(list.map(x => ({ label: k.cap(x), value: age(x), show: k.num(age(x), age(x) < 1 ? 3 : 1) }))) +
        k.ui.table(['World', 'Age', 'Next birthday'], list.map(x => [k.cap(x), k.num(age(x), 2), age(x) >= 1 || x === 'mercury' || x === 'venus' || x === 'mars' ? fmtDate(nextBday(x)) : '—'])), 'space');
      return k.say(p ? `You would be ${k.num(age(p), 1)} on ${k.cap(p)}. Your next ${k.cap(p)} birthday is ${spokenDate(nextBday(p))}${nextBday(p).getFullYear() !== new Date().getFullYear() ? ', ' + nextBday(p).getFullYear() : ''}.` : `On Mercury you'd be ${k.num(age('mercury'), 0)}, on Jupiter just ${k.num(age('jupiter'), 1)}. The rest are on screen.`);
    },
  },
  {
    id: 'sx_element', name: 'Periodic table element',
    desc: 'Look up any of the 118 elements by name, symbol or atomic number.',
    re: /^(?:look up |tell me about )?(?:the )?(?:chemical )?element (.+)$|^(?:what|which) element (?:is|has) (?:atomic number |the symbol |symbol |number )?(.+)$|^(?:what'?s the )?(?:atomic (?:number|mass|weight)|chemical symbol) (?:of|for) (.+)$|^periodic table (?:entry |info )?(?:for|on) (.+)$/,
    examples: ['element iron', 'which element has atomic number 79', 'atomic mass of uranium', 'periodic table entry for na'],
    async run(m, k) {
      const q = m[1] || m[2] || m[3] || m[4], e = findEl(q);
      if (!e) return k.say(`I don't know an element called ${q}, sir.`);
      const pos = elPos(e.n), cat = elCat(e.n);
      const near = EL.slice(Math.max(0, e.n - 4), Math.min(118, e.n + 3));
      k.panel(`ELEMENT ${e.n} · ${e.name}`, `<div style="display:flex;gap:18px;align-items:center;flex-wrap:wrap"><div style="width:130px;height:150px;border:2px solid var(--c);box-shadow:0 0 22px var(--c) inset,0 0 18px var(--c);display:flex;flex-direction:column;justify-content:center;align-items:center;font-family:Orbitron,sans-serif;animation:pkIn .5s both"><span style="align-self:flex-start;margin-left:10px;color:var(--c2)">${e.n}</span><span style="font-size:58px;color:#fff;text-shadow:0 0 16px var(--c)">${k.esc(e.sym)}</span><span style="font-size:12px;color:var(--c2)">${k.esc(String(e.mass))}</span></div><div>${k.ui.h(e.name, cat)}</div></div>` +
        k.ui.kv([['Atomic number', e.n], ['Symbol', e.sym], ['Atomic mass', e.mass + ' u'], ['Category', cat], ['Period', pos.period], ['Group', pos.group ?? (e.n < 90 ? 'Lanthanides' : 'Actinides')], ['State at 20 °C', elState(e.n)], ['Neighbours', near.map(x => x.sym).join(' · ')]]) +
        k.ui.chips([e.n > 1 ? 'element ' + EL[e.n - 2].name.toLowerCase() : null, e.n < 118 ? 'element ' + EL[e.n].name.toLowerCase() : null, 'show the periodic table'].filter(Boolean)), 'space');
      return k.say(`${e.name}, symbol ${e.sym.split('').join(' ')}, atomic number ${e.n}. A ${cat.toLowerCase()} with an atomic mass of ${e.mass}.`);
    },
  },
  {
    id: 'sx_periodic_table', name: 'Periodic table',
    desc: 'The whole periodic table, colour-coded by category.',
    re: /^(?:show(?: me)?|open|display)? ?(?:the )?periodic table(?: of (?:the )?elements)?$|^(?:list )?all (?:the )?(?:118 )?elements$/,
    examples: ['show the periodic table', 'periodic table of elements', 'all the elements'],
    async run(m, k) {
      const COL = { 'Alkali metal': '#ff6b6b', 'Alkaline earth metal': '#ffa94d', 'Transition metal': '#ffd43b', 'Post-transition metal': '#8ce99a', Metalloid: '#63e6be', 'Reactive nonmetal': '#4dabf7', Halogen: '#9775fa', 'Noble gas': '#f783ac', Lanthanide: '#e599f7', Actinide: '#ff8787' };
      const cell = (e, r, c) => `<button type="button" data-run="element ${e.name.toLowerCase()}" title="${e.name}" style="grid-row:${r};grid-column:${c};aspect-ratio:1;min-width:0;padding:0;background:color-mix(in srgb,${COL[elCat(e.n)]} 22%,transparent);border:1px solid ${COL[elCat(e.n)]};color:#fff;font:600 clamp(7px,1.6cqw,13px) Orbitron,sans-serif;cursor:pointer;animation:pkIn .4s both;animation-delay:${(e.n * 0.006).toFixed(3)}s"><span style="display:block;font-size:.6em;opacity:.7">${e.n}</span>${e.sym}</button>`;
      const cells = EL.map(e => { const p = elPos(e.n); if (e.n >= 58 && e.n <= 71) return cell(e, 9, e.n - 58 + 4); if (e.n >= 90 && e.n <= 103) return cell(e, 10, e.n - 90 + 4); return cell(e, p.period, p.group ?? 3) }).join('');
      const legend = Object.entries(COL).map(([n, c]) => `<span style="display:inline-flex;align-items:center;gap:4px;margin:2px 8px 2px 0;font-size:12px"><i style="width:10px;height:10px;background:${c};display:inline-block"></i>${n}</span>`).join('');
      k.panel('PERIODIC TABLE', k.ui.h('Periodic table of the elements', '118 elements · tap one for details') + `<div style="display:grid;grid-template-columns:repeat(18,1fr);grid-template-rows:repeat(10,auto);gap:2px;margin:10px 0">${cells}</div><div>${legend}</div>`, 'space');
      return k.say('The periodic table, sir. Tap any element for its details.');
    },
  },
  {
    id: 'sx_constant', name: 'Physical constants',
    desc: 'Values of the fundamental physical constants: c, G, h, Avogadro and more.',
    re: new RegExp(`^(?:what(?:'s| is) )?(?:the )?(?:value of (?:the )?)?(${CONST_RE})(?: value| in si units)?$|^(?:list (?:the |of )?|show (?:me )?(?:the )?)?(?:fundamental |physical )constants$`),
    examples: ['what is the speed of light', 'planck constant', "what's avogadro's number", 'physical constants'],
    async run(m, k) {
      const q = m[1];
      const c = q ? CONST.find(x => new RegExp(`^(?:${x[3]})$`).test(q)) : null;
      const table = k.ui.table(['Constant', 'Value', 'Unit'], CONST.map(x => [x[0], x[1], x[2]]));
      if (!c) { k.panel('PHYSICAL CONSTANTS', k.ui.h('Fundamental constants', 'CODATA 2018 values') + table, 'space'); return k.say(`Here are ${CONST.length} fundamental constants, sir.`) }
      k.panel('CONSTANT · ' + c[0], k.ui.h(c[0], c[2]) + `<div class="big" style="font-size:clamp(26px,7cqw,60px)">${k.esc(c[1])}<small>${k.esc(c[2])}</small></div>` + k.ui.note('CODATA 2018 recommended value') + table, 'space');
      const spoken = c[1].replace(/ × 10([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)/, (_, e) => ' times ten to the ' + e.replace(/[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]/g, ch => ({ '⁻': 'minus ', '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' }[ch])));
      return k.say(`The ${c[0].toLowerCase()} is ${spoken} ${c[2].replace('m/s', 'metres per second').replace(/[⁻¹²³⁴]/g, '')}.`.replace(/\s+\./, '.'));
    },
  },
];
export default skills;
