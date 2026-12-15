// Plug-in kit: the toolbox every skill gets as `k`. Keeps packs tiny and panels consistent.
// Packs never touch the HUD directly; they go through this, so the HUD can change underneath.
const J = () => window.J || {};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cache = new Map();

let styled = false;
function style() {
  if (styled || typeof document === 'undefined') return; styled = true;
  const s = document.createElement('style');
  s.textContent = `
.pk{padding:16px 20px;container-type:inline-size}
.pk h3{font:700 clamp(18px,4cqw,30px)/1.15 Orbitron,sans-serif;margin:0 0 6px;color:#fff;text-shadow:0 0 14px var(--c)}
.pk .sub{color:var(--c2);opacity:.8;margin:0 0 12px}
.pk .big{font:700 clamp(34px,11cqw,84px)/1 Orbitron,sans-serif;color:#fff;text-shadow:0 0 24px var(--c);margin:6px 0}
.pk .big small{font-size:.35em;color:var(--c2);margin-left:8px}
.pk .up{color:#7dffb0}.pk .down{color:#ff7d7d}
.pk .kv{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px;margin:12px 0}
.pk .kv div{border:1px solid color-mix(in srgb,var(--c) 35%,transparent);background:color-mix(in srgb,var(--c) 7%,transparent);padding:8px 10px;animation:pkIn .45s both}
.pk .kv b{display:block;font:600 10px Orbitron,sans-serif;letter-spacing:.12em;color:var(--c);text-transform:uppercase}
.pk .kv span{font-size:19px;color:#fff}
.pk .list{display:flex;flex-direction:column;gap:8px;margin:10px 0}
.pk .row{display:flex;gap:12px;align-items:center;border-left:2px solid var(--c);padding:6px 10px;background:color-mix(in srgb,var(--c) 6%,transparent);animation:pkIn .45s both;text-decoration:none;color:inherit}
.pk button.row{width:100%;color:inherit;background:color-mix(in srgb,var(--c) 6%,transparent)}.pk .row .t{text-align:left}
.pk a.row:hover,.pk button.row:hover{background:color-mix(in srgb,var(--c) 16%,transparent)}
.pk .row img{width:56px;height:56px;object-fit:cover;flex:none;border:1px solid color-mix(in srgb,var(--c) 40%,transparent)}
.pk .row .t{flex:1;min-width:0}.pk .row .t b{display:block;color:#fff;font-size:17px}.pk .row .t span{opacity:.75;font-size:14px}
.pk .row .m{font:600 14px Orbitron,sans-serif;color:var(--warn);flex:none;text-align:right}
.pk table{width:100%;border-collapse:collapse;margin:10px 0;font-size:15px}
.pk th{font:600 10px Orbitron,sans-serif;letter-spacing:.12em;color:var(--c);text-align:left;padding:6px;border-bottom:1px solid var(--c)}
.pk td{padding:6px;border-bottom:1px solid color-mix(in srgb,var(--c) 18%,transparent);color:#fff}
.pk tr{animation:pkIn .4s both}
.pk .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin:10px 0}
.pk .grid figure{margin:0;animation:pkIn .5s both}.pk .grid img{width:100%;aspect-ratio:1;object-fit:cover;border:1px solid color-mix(in srgb,var(--c) 40%,transparent)}
.pk .grid figcaption{font-size:13px;opacity:.8;margin-top:4px}
.pk .hero{width:100%;max-height:52cqh;object-fit:contain;border:1px solid color-mix(in srgb,var(--c) 40%,transparent);margin:8px 0;animation:pkIn .6s both}
.pk .bars{display:flex;flex-direction:column;gap:6px;margin:10px 0}
.pk .bars div{display:grid;grid-template-columns:minmax(80px,30%) 1fr auto;gap:8px;align-items:center;font-size:14px}
.pk .bars i{display:block;height:12px;background:linear-gradient(90deg,var(--c),var(--c2));box-shadow:0 0 10px var(--c);transform-origin:left;animation:pkGrow .9s both}
.pk svg.spark{width:100%;height:120px;margin:8px 0}
.pk svg.spark path.l{fill:none;stroke:var(--c);stroke-width:2;filter:drop-shadow(0 0 6px var(--c));stroke-dasharray:3000;animation:pkDraw 1.6s both}
.pk svg.spark path.a{fill:color-mix(in srgb,var(--c) 14%,transparent)}
.pk .chips{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}
.pk .chips button,.pk .links a{background:none;border:1px solid var(--c);color:var(--c2);padding:6px 12px;cursor:pointer;font:inherit;text-decoration:none}
.pk .chips button:hover,.pk .links a:hover{background:color-mix(in srgb,var(--c) 20%,transparent)}
.pk .links{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.pk .quote{font-size:clamp(20px,4.5cqw,34px);line-height:1.3;color:#fff;border-left:3px solid var(--warn);padding:6px 16px;margin:10px 0;animation:pkIn .6s both}
.pk .qr{display:block;margin:12px auto;background:#fff;padding:10px;max-width:min(320px,80%)}
.pk p{margin:6px 0}
.pk .note{opacity:.6;font-size:13px;margin-top:12px}
.pk .pkmap{width:100%;min-height:260px;border:1px solid color-mix(in srgb,var(--c) 40%,transparent);margin-top:8px;background:#02070d}
.pkpin{position:relative;width:100%;height:100%}.pkpin i{position:absolute;inset:30%;border-radius:50%;background:var(--pc,#ffb347);box-shadow:0 0 14px var(--pc,#ffb347),0 0 4px #fff}
.pkpin b{position:absolute;inset:0;border-radius:50%;border:2px solid var(--pc,#ffb347);opacity:0;animation:pkPulse 2.4s ease-out infinite}.pkpin b+b{animation-delay:.8s}.pkpin b+b+b{animation-delay:1.6s}
.leaflet-tooltip.pklabel{background:rgba(2,12,20,.85);border:1px solid var(--c);color:#fff;font:600 12px Rajdhani,sans-serif;letter-spacing:.04em;box-shadow:0 0 10px color-mix(in srgb,var(--c) 50%,transparent);padding:2px 7px}
.leaflet-tooltip.pklabel:before{display:none}.leaflet-popup-content-wrapper,.leaflet-popup-tip{background:rgba(2,12,20,.92)!important;color:#dff!important;border:1px solid var(--c)}
.pkroute{stroke-dasharray:8 10;animation:pkDash 1.2s linear infinite}
.pk .gauge{display:block;margin:6px auto;width:min(220px,60%)}.pk .gauge circle.v{transition:stroke-dashoffset 1.4s cubic-bezier(.2,.8,.2,1);filter:drop-shadow(0 0 6px currentColor)}
@keyframes pkPulse{0%{transform:scale(.3);opacity:.9}100%{transform:scale(1.6);opacity:0}}
@keyframes pkDash{to{stroke-dashoffset:-36}}
@keyframes pkIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@keyframes pkGrow{from{transform:scaleX(0)}}
@keyframes pkDraw{from{stroke-dashoffset:3000}}`;
  document.head.append(s);
}

const d = (i, step = .05) => `style="animation-delay:${(i * step).toFixed(2)}s"`;
const num = (n, dp) => { const v = Number(n); if (!isFinite(v)) return String(n ?? '—'); return v.toLocaleString(undefined, { maximumFractionDigits: dp ?? (Math.abs(v) < 10 ? 2 : Math.abs(v) < 1000 ? 1 : 0) }) };

// Small HTML builders. All text is escaped; pass raw HTML only through `html` fields.
const ui = {
  h: (t, sub) => `<h3>${esc(t)}</h3>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}`,
  p: t => `<p>${esc(t)}</p>`,
  note: t => `<p class="note">${esc(t)}</p>`,
  big: (v, small, cls = '') => `<div class="big ${cls}">${esc(v)}${small ? `<small>${esc(small)}</small>` : ''}</div>`,
  quote: (t, by) => `<div class="quote">${esc(t)}${by ? `<br><small style="font-size:.55em;color:var(--c2)">— ${esc(by)}</small>` : ''}</div>`,
  kv: pairs => `<div class="kv">${pairs.filter(p => p && p[1] != null && p[1] !== '').map(([a, b], i) => `<div ${d(i)}><b>${esc(a)}</b><span>${esc(b)}</span></div>`).join('')}</div>`,
  list: items => `<div class="list">${items.map((x, i) => { const inner = `${x.img ? `<img src="${esc(x.img)}" alt="" loading="lazy">` : ''}<div class="t"><b>${esc(x.title)}</b>${x.sub ? `<span>${esc(x.sub)}</span>` : ''}</div>${x.meta != null ? `<div class="m">${esc(x.meta)}</div>` : ''}`;
    return x.href ? `<a class="row" href="${esc(x.href)}" target="_blank" rel="noopener" ${d(i)}>${inner}</a>` : x.run ? `<button type="button" class="row" data-run="${esc(x.run)}" ${d(i)} style="font:inherit;text-align:left;cursor:pointer;border-top:0;border-right:0;border-bottom:0;animation-delay:${(i * .05).toFixed(2)}s">${inner}</button>` : `<div class="row" ${d(i)}>${inner}</div>` }).join('')}</div>`,
  table: (head, rows) => `<table><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr ${d(i, .03)}>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`,
  grid: items => `<div class="grid">${items.map((x, i) => `<figure ${d(i)}>${x.href ? `<a href="${esc(x.href)}" target="_blank" rel="noopener">` : ''}<img src="${esc(x.src)}" alt="${esc(x.caption || '')}" loading="lazy">${x.href ? '</a>' : ''}${x.caption ? `<figcaption>${esc(x.caption)}</figcaption>` : ''}</figure>`).join('')}</div>`,
  img: (src, alt = '') => `<img class="hero" src="${esc(src)}" alt="${esc(alt)}">`,
  bars: items => { const max = Math.max(...items.map(x => Math.abs(+x.value) || 0), 1); return `<div class="bars">${items.map((x, i) => `<div><span>${esc(x.label)}</span><i style="width:${(Math.abs(+x.value) / max * 100).toFixed(1)}%;animation-delay:${(i * .06).toFixed(2)}s"></i><b>${esc(x.show ?? num(x.value))}</b></div>`).join('')}</div>` },
  spark: (vals, labels) => { vals = vals.map(Number).filter(isFinite); if (vals.length < 2) return ''; const mn = Math.min(...vals), mx = Math.max(...vals), r = mx - mn || 1, w = 600, h = 120;
    const pts = vals.map((v, i) => [(i / (vals.length - 1) * w).toFixed(1), (h - 6 - (v - mn) / r * (h - 12)).toFixed(1)]);
    const l = 'M' + pts.map(p => p.join(',')).join('L');
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><path class="a" d="${l}L${w},${h}L0,${h}Z"/><path class="l" d="${l}"/></svg>${labels ? `<div style="display:flex;justify-content:space-between;font-size:12px;opacity:.7"><span>${esc(labels[0])}</span><span>${esc(labels[1])}</span></div>` : ''}` },
  // Animated ring gauge: value out of max, colour by level (or pass a CSS colour).
  gauge: (value, max, label, color) => { const v = Math.max(0, Math.min(1, (+value || 0) / (max || 100))), r = 52, c = 2 * Math.PI * r, col = color || (v < .34 ? '#7dffb0' : v < .67 ? '#ffd166' : '#ff6b6b');
    return `<svg class="gauge" viewBox="0 0 140 140" style="color:${col}"><circle cx="70" cy="70" r="${r}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="12"/><circle class="v" cx="70" cy="70" r="${r}" fill="none" stroke="currentColor" stroke-width="12" stroke-linecap="round" transform="rotate(-90 70 70)" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${c.toFixed(1)}" data-to="${(c * (1 - v)).toFixed(1)}"/><text x="70" y="72" text-anchor="middle" fill="#fff" font-family="Orbitron,sans-serif" font-size="26" font-weight="700">${esc(num(value, 0))}</text><text x="70" y="94" text-anchor="middle" fill="currentColor" font-family="Rajdhani,sans-serif" font-size="12">${esc(label || '')}</text></svg>` },
  chips: phrases => `<div class="chips">${phrases.map(p => `<button type="button" data-run="${esc(p)}">${esc(p)}</button>`).join('')}</div>`,
  links: pairs => `<div class="links">${pairs.map(([t, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)} ↗</a>`).join('')}</div>`,
  qr: (data, size = 300) => `<img class="qr" alt="QR code" src="https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(data)}">`,
};

async function fetchT(url, opts = {}, ms = 10000) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
  try { return await fetch(url, { ...opts, signal: ac.signal }) } catch (e) { throw new Error(e.name === 'AbortError' ? 'the source took too long to answer' : 'the source is unreachable') } finally { clearTimeout(t) }
}

export const k = {
  esc, ui, num,
  // Network: cached JSON/text with a timeout. ttl in seconds (default 60).
  async get(url, { ttl = 60, headers } = {}) {
    const c = cache.get(url); if (c && c.until > Date.now()) return c.v;
    const r = await fetchT(url, headers ? { headers } : {}); if (!r.ok) throw new Error('the source answered ' + r.status);
    const v = await r.json(); cache.set(url, { v, until: Date.now() + ttl * 1000 }); return v;
  },
  async text(url, { ttl = 60 } = {}) {
    const c = cache.get('t:' + url); if (c && c.until > Date.now()) return c.v;
    const r = await fetchT(url); if (!r.ok) throw new Error('the source answered ' + r.status);
    const v = await r.text(); cache.set('t:' + url, { v, until: Date.now() + ttl * 1000 }); return v;
  },
  // Show a panel. Returns the panel body element. kind groups panels for "close the X".
  panel(title, html, kind = 'skill') {
    style();
    const wb = J().holo(String(title).toUpperCase(), `<div class="pk">${html}</div>`, kind);
    wb.addEventListener('click', e => { const b = e.target.closest('[data-run]'); if (b) J().run(b.dataset.run, true) });
    requestAnimationFrame(() => setTimeout(() => wb.querySelectorAll('circle[data-to]').forEach(c => c.style.strokeDashoffset = c.dataset.to), 60));
    return wb;
  },
  say: (t, o) => J().say(t, o),
  status(s) { J().setStatus && J().setStatus(s); J().setMode && J().setMode('think') },
  run: (p) => J().run(p, true),
  name: () => (J().name ? J().name() : 'sir'),
  lib: (src, css) => J().lib(src, css),
  map: (place, sat) => J().showMap(place, sat),
  globe: (lat, lng, label) => J().showGlobe(null, { lat, lng, label }, true),
  pick: a => a[Math.random() * a.length | 0],
  cap: s => String(s || '').replace(/\b\w/g, c => c.toUpperCase()),
  strip: h => String(h || '').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'),
  store: {
    get(key, def) { try { return JSON.parse(localStorage.getItem('jarvis.pk.' + key)) ?? def } catch { return def } },
    set(key, v) { try { localStorage.setItem('jarvis.pk.' + key, JSON.stringify(v)) } catch {} },
  },
  // A live map panel with pulsing markers and floating labels.
  // points: [{lat, lon, label, info (html allowed: build it with k.esc), color, size (0.5-3)}]
  // o: {html (above map), after (below map), height, zoom, sat, lines: [[{lat,lon},{lat,lon}],...] animated routes, kind}
  async mapPoints(title, points, o = {}) {
    const pts = (points || []).filter(p => isFinite(+p.lat) && isFinite(+p.lon));
    const wb = this.panel(title, (o.html || '') + `<div class="pkmap" style="height:${o.height || '56vh'}"></div>` + (o.after || ''), o.kind || 'map');
    if (typeof window === 'undefined' || !window.document) return wb;
    await this.lib('https://unpkg.com/leaflet@1.9.4/dist/leaflet.js', 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css');
    const el = wb.querySelector('.pkmap'), L = window.L;
    const map = L.map(el, { zoomControl: false, attributionControl: true, worldCopyJump: true });
    const esri = n => `https://server.arcgisonline.com/ArcGIS/rest/services/${n}/MapServer/tile/{z}/{y}/{x}`;
    if (o.sat) { L.tileLayer(esri('World_Imagery'), { maxZoom: 19, attribution: 'Esri, Maxar' }).addTo(map) }
    else { L.tileLayer(esri('Canvas/World_Dark_Gray_Base'), { maxZoom: 16, attribution: 'Esri' }).addTo(map); L.tileLayer(esri('Canvas/World_Dark_Gray_Reference'), { maxZoom: 16 }).addTo(map) }
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    const theme = getComputedStyle(document.documentElement).getPropertyValue('--warn').trim() || '#ffb347';
    const markers = pts.map((p, i) => {
      const s = Math.round(26 * Math.max(.5, Math.min(3, p.size || 1)));
      const icon = L.divIcon({ className: '', html: `<div class="pkpin" style="--pc:${p.color || theme};animation:pkIn .5s ${(i * .04).toFixed(2)}s both"><b></b><b></b><b></b><i></i></div>`, iconSize: [s, s], iconAnchor: [s / 2, s / 2] });
      const m = L.marker([+p.lat, +p.lon], { icon }).addTo(map);
      if (p.label) m.bindTooltip(esc(p.label), { permanent: pts.length <= (o.labels ?? 12), direction: 'top', offset: [0, -s / 2], className: 'pklabel' });
      if (p.info) m.bindPopup(p.info);
      return m;
    });
    for (const line of o.lines || []) L.polyline(line.map(q => [+q.lat, +q.lon]), { color: theme, weight: 3, opacity: .9, className: 'pkroute' }).addTo(map);
    const fit = () => { map.invalidateSize(); if (pts.length > 1) map.fitBounds(L.latLngBounds(pts.map(p => [+p.lat, +p.lon])).pad(.25), { maxZoom: o.zoom || 14, animate: true }); else if (pts.length) map.flyTo([+pts[0].lat, +pts[0].lon], o.zoom || 11, { duration: 2 }); else map.setView([20, 0], 2) };
    map.setView([20, 0], 2); setTimeout(fit, 450);
    new ResizeObserver(() => map.invalidateSize()).observe(el);
    wb._map = map; wb._markers = markers; return wb;
  },
  // Place name -> {lat, lon, name, country, cc, tz}. Open-Meteo geocoder (fast, CORS-friendly).
  async geocode(q) {
    const g = await k.get('https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name=' + encodeURIComponent(q), { ttl: 86400 });
    const r = g.results && g.results[0]; if (!r) throw new Error('nowhere');
    return { lat: r.latitude, lon: r.longitude, name: r.name, country: r.country, cc: r.country_code, tz: r.timezone, admin: r.admin1 };
  },
  // Where the user is: browser location if already allowed, else IP-based.
  async here() {
    const p = await new Promise(ok => { if (!navigator.geolocation) return ok(null); navigator.geolocation.getCurrentPosition(ok, () => ok(null), { timeout: 4000, maximumAge: 6e5 }) });
    if (p) return { lat: p.coords.latitude, lon: p.coords.longitude, name: 'your location' };
    const g = await k.get('https://get.geojs.io/v1/ip/geo.json', { ttl: 3600 });
    return { lat: +g.latitude, lon: +g.longitude, name: g.city || g.country, cc: g.country_code, tz: g.timezone };
  },
};
export default k;
