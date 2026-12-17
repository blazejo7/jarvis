// Everyday life, by voice: "a good place for food", "bars for tonight", "brunch tomorrow in Shoreditch",
// "what's on this weekend", "plan my evening", "date night ideas", "a good barber near me", "order a curry",
// "directions to Dishoom", "how long to walk to the station".
// Picks come from the server (Claude searches the web, server/life.js); they land on a live hologram map with
// numbered pins and ranked cards. While it is open: "take me to number two", "tell me about the first one",
// "something cheaper", "closer", "more options", "book number one", "show me on the map".
(() => {
  const J = window.J, UI = window.JarvisUI; if (!J || !UI) return;
  const esc = UI.esc;
  const tok = () => { try { return localStorage.getItem('jarvis.serverToken') || '' } catch { return '' } };
  const api = async (path, body) => {
    const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok() }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'HTTP ' + r.status), { status: r.status }); return j;
  };
  const getJSON = async (u, ms = 8000) => { const r = await fetch(u, { signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json() };

  /* ---------- where am I (never blocks: real GPS only if already allowed, else a rough IP fix) ---------- */
  let here = null, hereAt = 0;
  async function locate() {
    if (here && Date.now() - hereAt < 10 * 60e3) return here;
    let ok = false;
    try { ok = (await navigator.permissions?.query({ name: 'geolocation' }))?.state !== 'denied' } catch { ok = !!navigator.geolocation }
    const gps = ok && navigator.geolocation ? await new Promise(res => navigator.geolocation.getCurrentPosition(p => res({ lat: p.coords.latitude, lon: p.coords.longitude, tz: here?.tz || '', gps: true }), () => res(null), { timeout: 5000, maximumAge: 6e5 })) : null;
    if (gps) { here = gps; hereAt = Date.now(); return here }
    // IP location (VPNs aside, it's right far more often than the device clock, which travellers leave on home time).
    try { const g = await getJSON('https://get.geojs.io/v1/ip/geo.json', 4000); here = { lat: +g.latitude, lon: +g.longitude, city: g.city, tz: g.timezone || '', gps: false }; hereAt = Date.now() } catch {}
    return here;
  }
  // tz = the local time zone where you actually are (it beats the device clock's zone when you travel).
  const cached = () => here ? { lat: here.lat, lon: here.lon, ...(here.tz ? { tz: here.tz } : {}), ...(here.city ? { city: here.city } : {}) } : {};
  locate(); // warm up quietly

  /* ---------- styles: borderless hologram, thin lines, light type ---------- */
  const css = document.createElement('style');
  css.textContent = `
.lf{--lff:var(--hp-font,Inter,system-ui,sans-serif);position:absolute;inset:0;font-family:var(--lff);color:var(--hp-ink);overflow:hidden}
.lf-map{position:absolute;inset:0;background:transparent}
.lf-hd{position:absolute;left:20px;top:16px;z-index:500;pointer-events:none;max-width:min(560px,calc(100% - 440px));padding:12px 16px 13px}
.lf-hd span{display:block;font:600 11px/1.3 var(--lff);letter-spacing:.18em;text-transform:uppercase;color:rgba(var(--c-rgb),1);margin-bottom:4px}
.lf-hd b{display:block;font:600 var(--hp-t-title,22px)/1.22 var(--lff);color:#fff}
.lf-list{position:absolute;right:16px;top:16px;bottom:16px;width:min(400px,38%);z-index:500;overflow:auto;scrollbar-width:none;display:flex;flex-direction:column;padding:6px 0}
.lf-list::-webkit-scrollbar{display:none}
.lf-c{position:relative;display:grid;grid-template-columns:34px 1fr;gap:3px 12px;padding:14px 18px 14px 14px;border-bottom:.5px solid var(--hp-line,rgba(var(--c-rgb),.25));cursor:pointer;animation:lfin .6s var(--ease,ease) both;animation-delay:calc(var(--i)*.08s);transition:background .3s}
.lf-c:last-of-type{border-bottom:0}
.lf-c:hover,.lf-c.on{background:linear-gradient(90deg,rgba(var(--c-rgb),.16),transparent)}
.lf-c.on::before{content:"";position:absolute;left:0;top:12%;bottom:12%;width:2px;background:rgba(var(--a-rgb),1);box-shadow:0 0 10px rgba(var(--a-rgb),1)}
.lf-n{grid-row:span 4;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;font:600 14px/1 var(--lff);color:#fff;background:rgba(var(--c-rgb),.22);border:1px solid rgba(var(--c-rgb),.9)}
.lf-c:first-child .lf-n{background:rgba(var(--a-rgb),.28);border-color:rgba(var(--a-rgb),1)}
.lf-c h4{margin:0;font:600 16px/1.3 var(--lff);color:#fff}
.lf-tag{font:500 12.5px/1.4 var(--lff);color:var(--hp-dim)}
.lf-m{font:500 12.5px/1.4 var(--lff);color:rgba(var(--c2-rgb),1);display:flex;gap:4px 12px;flex-wrap:wrap}
.lf-m i{font-style:normal;color:rgba(var(--a-rgb),1)}
.lf-w{font:400 14.5px/1.45 var(--lff);color:var(--hp-ink);margin-top:2px}
.lf-t{grid-row:span 4;font:600 15px/1.2 var(--lff);color:rgba(var(--a-rgb),1)}
.lf-foot{position:absolute;left:20px;bottom:16px;z-index:500;font:500 12.5px var(--lff);color:var(--hp-dim);pointer-events:none;padding:8px 14px}
.lf-foot b{color:#fff;font-weight:600}
.lf-links{display:flex;gap:8px;flex-wrap:wrap;margin:10px 14px}
.lf-links a,.lf-links button{font:500 13px var(--lff);color:#fff;background:rgba(var(--c-rgb),.14);border:.5px solid rgba(var(--c-rgb),.6);border-radius:999px;padding:6px 12px;cursor:pointer;text-decoration:none}
.lf-pin{position:relative;width:var(--s);height:var(--s)}
.lf-pin b{position:absolute;inset:0;border-radius:50%;display:grid;place-items:center;font:700 calc(var(--s)*.5)/1 Inter,system-ui,sans-serif;color:#fff;background:rgba(var(--pc),.9);border:1.5px solid #fff;box-shadow:0 0 0 3px rgba(0,0,0,.45),0 0 16px rgba(var(--pc),.9)}
.lf-pin i{position:absolute;inset:-35%;border-radius:50%;border:1px solid rgba(var(--pc),.8);animation:lfring 2.4s infinite;animation-delay:var(--d);pointer-events:none}
.lf-pin i+i{animation-delay:calc(var(--d) + 1.2s)}
.lf-pin span{position:absolute;left:50%;bottom:calc(100% + 8px);transform:translateX(-50%);white-space:nowrap;max-width:240px;overflow:hidden;text-overflow:ellipsis;font:600 12.5px Inter,system-ui,sans-serif;color:#fff;background:var(--hp-plate,rgba(3,13,26,.88));border:.5px solid rgba(var(--pc),.7);border-radius:8px;padding:4px 9px;pointer-events:none;opacity:0;transition:opacity .3s}
.lf-pin.hot span,.lf-pin:hover span,.lf-me span{opacity:1}
.lf-me b{background:#fff;border-color:rgba(var(--c-rgb),1);box-shadow:0 0 0 3px rgba(0,0,0,.45),0 0 14px #fff}
.lf-me i{border-color:rgba(255,255,255,.7)}
.lf-me span{font-size:11px;padding:2px 7px}
.lf-route{stroke-dasharray:8 10;animation:lfdash 1.2s linear infinite;filter:drop-shadow(0 0 4px rgba(var(--a-rgb),1))}
.lf-radar{position:absolute;left:35%;top:52%;width:min(60vmin,480px);aspect-ratio:1;transform:translate(-50%,-50%);z-index:450;pointer-events:none;border-radius:50%;border:.5px solid rgba(var(--c-rgb),.4);background:conic-gradient(from 0deg,rgba(var(--c-rgb),.35),transparent 28%);animation:lfspin 2.2s linear infinite;-webkit-mask:radial-gradient(circle,#000 60%,transparent 71%);mask:radial-gradient(circle,#000 60%,transparent 71%)}
.lf-radar::after{content:"";position:absolute;inset:25%;border-radius:50%;border:.5px solid rgba(var(--c-rgb),.35)}
.lf-ghost{height:86px;margin:0 14px;border-bottom:.5px solid rgba(var(--c-rgb),.18);background:linear-gradient(90deg,transparent,rgba(var(--c-rgb),.14),transparent);background-size:200% 100%;animation:lfshim 1.4s infinite;animation-delay:calc(var(--i)*.15s)}
.lf-big{position:absolute;right:16px;top:16px;z-index:500;text-align:right;pointer-events:none;padding:16px 20px;min-width:200px}
.lf-big div{font:300 46px/1 var(--lff);color:#fff;font-variant-numeric:tabular-nums}
.lf-big small{display:block;font:500 12.5px var(--lff);color:var(--hp-dim);margin:6px 0 14px}
.lf-big small:last-child{margin-bottom:0}
.lf-big .alt{font-size:28px;color:rgba(var(--c2-rgb),1);font-weight:400}
.lf-acts{position:absolute;right:16px;bottom:16px;z-index:500;justify-content:flex-end;max-width:60%}
.lf-acts.lf-links{margin:0}
.lf.narrow .lf-hd{left:10px;right:10px;top:10px;max-width:none;padding:10px 14px}
.lf.narrow .lf-hd b{font-size:18px}
.lf.narrow .lf-list{left:10px;right:10px;width:auto;top:auto;bottom:10px;height:52%}
.lf.narrow .lf-radar{left:50%;top:32%}
.lf.narrow .lf-foot{display:none}
.lf.narrow .lf-big{top:auto;bottom:62px;left:10px;right:10px;text-align:left;padding:12px 16px;min-width:0;display:grid;grid-template-columns:auto auto;grid-auto-flow:column;grid-template-rows:auto auto;column-gap:22px;align-items:end;justify-content:start}
.lf.narrow .lf-big div{font-size:32px}.lf.narrow .lf-big .alt{font-size:32px;font-weight:300;color:#fff}
.lf.narrow .lf-big small{margin:4px 0 0}
.lf.narrow .lf-acts{left:10px;right:10px;bottom:10px;max-width:none;justify-content:flex-start;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}
.lf.narrow .lf-acts a{flex:none}
@keyframes lfin{from{opacity:0;transform:translateX(18px);filter:blur(4px)}}
@keyframes lfring{from{transform:scale(.3);opacity:1}to{transform:scale(1.4);opacity:0}}
@keyframes lfdash{to{stroke-dashoffset:-36}}
@keyframes lfspin{to{transform:translate(-50%,-50%) rotate(360deg)}}
@keyframes lfshim{from{background-position:200% 0}to{background-position:-200% 0}}`;
  document.head.append(css);

  /* ---------- map helpers ---------- */
  const rgb = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || '120,200,255';
  async function leaflet() { await UI.lib('https://unpkg.com/leaflet@1.9.4/dist/leaflet.js', 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'); return window.L }
  function baseMap(L, el, center) {
    const map = L.map(el, { zoomControl: false, attributionControl: false, zoomSnap: .25 }).setView(center ? [center.lat, center.lon] : [51.51, -0.12], 13);
    const esri = n => `https://server.arcgisonline.com/ArcGIS/rest/services/${n}/MapServer/tile/{z}/{y}/{x}`;
    L.tileLayer(esri('Canvas/World_Dark_Gray_Base'), { maxZoom: 16 }).addTo(map); L.tileLayer(esri('Canvas/World_Dark_Gray_Reference'), { maxZoom: 16 }).addTo(map);
    return map;
  }
  const pinIcon = (L, { n, label, col, size = 18, hot, me, d = 0 }) => L.divIcon({ className: '', iconSize: [size, size], iconAnchor: [size / 2, size / 2],
    html: `<div class="lf-pin${hot ? ' hot' : ''}${me ? ' lf-me' : ''}" style="--s:${size}px;--pc:${col};--d:${d}s"><i></i>${n === 1 || hot ? '<i></i>' : ''}<b>${n || ''}</b>${label ? `<span>${esc(label)}</span>` : ''}</div>` });

  /* ---------- the places panel ---------- */
  let cur = null; // { d, map, markers, cards, h }
  const stars = r => r ? `★ ${esc(r)}` : '';
  const dist = k => k == null ? '' : k < 1 ? Math.round(k * 1000) + ' m' : k.toFixed(1) + ' km';
  const walk = k => k == null ? '' : Math.max(1, Math.round(k * 1000 / 80)) + ' min walk';
  UI.registerPanel('places', async (b, d, h) => {
    b.innerHTML = `<div class="lf"><div class="lf-map"></div><div class="lf-hd hp-plate hp-own-title"><span>${esc(d.mode === 'plan' ? 'Your plan' : d.mode === 'takeaway' ? 'Takeaway' : 'Picks')}${d.area ? ' · ' + esc(d.area) : ''}</span><b>${esc(d.title || d.what || '')}</b></div><div class="lf-list hp-plate"></div><div class="lf-foot hp-plate-soft"></div></div>`;
    const root = b.firstChild, list = root.querySelector('.lf-list'), foot = root.querySelector('.lf-foot');
    const fit = () => root.classList.toggle('narrow', root.clientWidth < 640); const ro = new ResizeObserver(fit); ro.observe(root); fit();
    const L = await leaflet(); const map = baseMap(L, root.querySelector('.lf-map'), d.center);
    h.cleanup.push(() => { ro.disconnect(); map.remove(); if (cur?.h === h) cur = null });
    const C = rgb('--c-rgb'), A = rgb('--a-rgb');
    if (d.here) L.marker([d.here.lat, d.here.lon], { icon: pinIcon(L, { label: 'You', col: '255,255,255', size: 12, me: true }), interactive: false }).addTo(map);
    if (d.loading) {
      root.insertAdjacentHTML('beforeend', '<div class="lf-radar"></div>');
      list.innerHTML = [0, 1, 2, 3].map(i => `<div class="lf-ghost" style="--i:${i}"></div>`).join('');
      foot.innerHTML = `Scanning <b>${esc(d.area || 'nearby')}</b>`;
      cur = { d, map, markers: [], cards: [], h }; return;
    }
    const pts = (d.places || []).filter(p => p.lat != null);
    const markers = {};
    pts.forEach((p, i) => { markers[p.n] = L.marker([p.lat, p.lon], { icon: pinIcon(L, { n: p.n, label: p.name, col: i ? C : A, size: i ? 24 : 28, d: (i * .3) % 1.2 }), riseOnHover: true }).addTo(map).on('click', () => focusOn(p.n)) });
    if (d.mode === 'plan' && pts.length > 1) L.polyline(pts.map(p => [p.lat, p.lon]), { color: `rgb(${A})`, weight: 2, opacity: .9, className: 'lf-route' }).addTo(map);
    list.innerHTML = (d.places || []).map((p, i) => `<div class="lf-c" data-n="${p.n}" style="--i:${i}">${d.mode === 'plan' && p.time ? `<div class="lf-t">${esc(p.time)}</div>` : `<div class="lf-n">${p.n}</div>`}
      <h4>${esc(p.name)}</h4>${p.tag ? `<div class="lf-tag">${esc(p.tag)}</div>` : ''}
      <div class="lf-m">${p.price ? `<span>${esc(p.price)}</span>` : ''}${p.rating ? `<i>${stars(p.rating)}</i>` : ''}${p.km != null ? `<span>${dist(p.km)} · ${walk(p.km)}</span>` : ''}${d.mode !== 'plan' && p.time ? `<span>${esc(p.time)}</span>` : ''}</div>
      <div class="lf-w">${esc(p.why || '')}</div></div>`).join('')
      + (d.delivery?.length ? `<div class="lf-links">${d.delivery.map(x => `<a href="${esc(UI.safeUrl(x.url))}" target="_blank" rel="noopener">${esc(x.name)} ↗</a>`).join('')}</div>` : '');
    list.querySelectorAll('.lf-c').forEach(c => c.onclick = () => focusOn(+c.dataset.n));
    foot.innerHTML = d.mode === 'plan' ? 'Say <b>take me to the first stop</b>' : 'Say <b>take me to number one</b> · <b>something cheaper</b> · <b>more</b>';
    const all = [...pts.map(p => [p.lat, p.lon]), ...(d.here ? [[d.here.lat, d.here.lon]] : [])];
    setTimeout(() => { map.invalidateSize(); if (all.length > 1) map.flyToBounds(L.latLngBounds(all).pad(.3), { duration: 1.8, maxZoom: 16, paddingTopLeft: [20, root.classList.contains('narrow') ? 90 : 110], paddingBottomRight: root.classList.contains('narrow') ? [0, root.clientHeight * .52] : [Math.min(420, root.clientWidth * .4), 0] }); else if (all.length) map.flyTo(all[0], 15, { duration: 1.8 }) }, 300);
    cur = { d, map, markers, h, cards: list, at: Date.now() };
  }, { safe: true });

  function focusOn(n, speak) {
    if (!cur?.d?.places) return null;
    const p = cur.d.places.find(x => x.n === n); if (!p) return null;
    cur.cards.querySelectorAll('.lf-c').forEach(c => c.classList.toggle('on', +c.dataset.n === n));
    Object.entries(cur.markers || {}).forEach(([k, m]) => { const el = m.getElement?.()?.querySelector('.lf-pin'); if (el) el.classList.toggle('hot', +k === n); if (+k === n) m.setZIndexOffset(1000); else m.setZIndexOffset(0) });
    cur.cards.querySelector(`.lf-c[data-n="${n}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    if (p.lat != null) cur.map.flyTo([p.lat, p.lon], 16, { duration: 1.4 });
    cur.h.touch?.();
    if (speak) J.say(`${p.name}. ${p.why}${p.price ? '. ' + priceSay(p.price) : ''}${p.km != null ? `. It's a ${Math.max(1, Math.round(p.km * 1000 / 80))} minute walk away.` : '.'}`);
    return p;
  }
  const priceSay = p => ({ 1: 'Cheap', 2: 'Mid-priced', 3: 'Pricey', 4: 'Very pricey' }[String(p).replace(/[^£$€฿]/g, '').length] || '') + (String(p).length > 1 ? '' : '');

  /* ---------- asking ---------- */
  let last = null;
  async function find(what, { mode = 'picks', area = '' } = {}) {
    if (!tok()) {
      // No brain link: nearest places from OpenStreetMap still work.
      const cat = /drink|bar|pub|cocktail|beer|wine/.test(what) ? 'bars' : /coffee|cafe|café/.test(what) ? 'coffee shops' : 'restaurants';
      return J.run(`${cat} near ${area || 'me'}`, true);
    }
    const loc = area ? null : await Promise.race([locate(), new Promise(r => setTimeout(() => r(here), 1500))]);
    last = { what, mode, area };
    const h = UI.open({ type: 'places', id: 'places', kind: 'places', title: what, loading: true, mode, area: area || loc?.city || 'nearby', what, here: loc ? { lat: loc.lat, lon: loc.lon } : null, center: loc ? { lat: loc.lat, lon: loc.lon } : null });
    J.filler();
    J.setStatus?.('SCOUTING'); J.setMode?.('think');
    try {
      const d = await api('api/life/places', { what, mode, area, near: loc ? { lat: loc.lat, lon: loc.lon } : null, home: loc?.city || '', tz: Intl.DateTimeFormat().resolvedOptions().timeZone });
      h.update({ ...d, loading: false });
      return J.say(d.say || `Here's what I found, ${J.name()}.`);
    } catch (e) {
      h.close?.();
      return J.say(e.status === 401 ? 'My server needs this device linked first. Say link this device.' : `I couldn't search just now: ${e.message}.`);
    }
  }

  /* ---------- directions ---------- */
  const fmtMin = m => m < 60 ? `${Math.round(m)} min` : `${Math.floor(m / 60)} h ${Math.round(m % 60)} min`;
  const sayMin = m => m < 60 ? `${Math.max(1, Math.round(m))} minute${Math.round(m) === 1 ? '' : 's'}` : `${Math.floor(m / 60)} hour${m >= 120 ? 's' : ''} ${Math.round(m % 60)} minutes`;
  async function osrm(profile, a, b) {
    const host = profile === 'foot' ? 'https://routing.openstreetmap.de/routed-foot' : 'https://routing.openstreetmap.de/routed-car';
    const j = await getJSON(`${host}/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}?overview=full&geometries=geojson`, 8000);
    const r = j.routes?.[0]; if (!r) throw new Error('no route');
    return { min: r.duration / 60, km: r.distance / 1000, path: r.geometry.coordinates.map(c => [c[1], c[0]]) };
  }
  async function placeFor(q, near) {
    const bias = near ? `&lat=${near.lat}&lon=${near.lon}` : '';
    const g = await getJSON(`https://photon.komoot.io/api/?limit=1${bias}&q=${encodeURIComponent(q)}`);
    const f = g.features?.[0]; if (!f) throw new Error('nowhere');
    const pr = f.properties; return { lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], name: pr.name || q, address: [pr.street && (pr.housenumber ? pr.housenumber + ' ' : '') + pr.street, pr.city].filter(Boolean).join(', '), cc: (pr.countrycode || '').toUpperCase() };
  }
  UI.registerPanel('route', async (b, d, h) => {
    b.innerHTML = `<div class="lf"><div class="lf-map"></div><div class="lf-hd hp-plate hp-own-title"><span>Directions</span><b>${esc(d.to.name)}</b></div><div class="lf-big hp-plate"></div><div class="lf-acts lf-links"></div></div>`;
    const root = b.firstChild, big = root.querySelector('.lf-big'), acts = root.querySelector('.lf-acts');
    const fit = () => root.classList.toggle('narrow', root.clientWidth < 640); const ro = new ResizeObserver(fit); ro.observe(root); fit();
    const L = await leaflet(); const map = baseMap(L, root.querySelector('.lf-map'), d.to);
    h.cleanup.push(() => { ro.disconnect(); map.remove() });
    const C = rgb('--c-rgb'), A = rgb('--a-rgb');
    L.marker([d.from.lat, d.from.lon], { icon: pinIcon(L, { label: 'You', col: '255,255,255', size: 12, me: true }) }).addTo(map);
    L.marker([d.to.lat, d.to.lon], { icon: pinIcon(L, { label: d.to.name, col: A, size: 22, hot: true }) }).addTo(map);
    const line = d.walk?.path || d.drive?.path || [[d.from.lat, d.from.lon], [d.to.lat, d.to.lon]];
    L.polyline(line, { color: `rgb(${A})`, weight: 3, opacity: .95, className: 'lf-route' }).addTo(map);
    big.innerHTML = (d.walk ? `<div>${fmtMin(d.walk.min)}</div><small>walking · ${d.walk.km.toFixed(1)} km</small>` : '') + (d.drive ? `<div class="${d.walk ? 'alt' : ''}">${fmtMin(d.drive.min)}</div><small>by car / taxi · ${d.drive.km.toFixed(1)} km</small>` : '');
    const gmaps = mode => `https://www.google.com/maps/dir/?api=1&origin=${d.from.lat},${d.from.lon}&destination=${encodeURIComponent(d.to.name + ' ' + (d.to.address || ''))}&travelmode=${mode}`;
    acts.innerHTML = (d.rides || []).map(r => `<a href="${esc(r.url)}" data-fb="${esc(r.fallback || '')}">${esc(r.name)} ↗</a>`).join('') + `<a href="${esc(gmaps('transit'))}" target="_blank" rel="noopener">Public transport ↗</a><a href="${esc(gmaps('walking'))}" target="_blank" rel="noopener">Navigate ↗</a>`;
    acts.querySelectorAll('a[data-fb]').forEach(a => a.onclick = e => { if (/^https?:/.test(a.href)) return; e.preventDefault(); location.href = a.href; const fb = a.dataset.fb; if (fb) setTimeout(() => { if (!document.hidden) window.open(fb, '_blank', 'noopener') }, 1500) });
    setTimeout(() => { map.invalidateSize(); map.flyToBounds(L.latLngBounds(line).pad(.35), { duration: 1.6, maxZoom: 17, paddingTopLeft: [0, 40], paddingBottomRight: root.classList.contains('narrow') ? [0, 120] : [root.clientWidth * .3, 0] }) }, 300);
  }, { safe: true });

  async function directions(dest) {
    const from = await Promise.race([locate(), new Promise(r => setTimeout(() => r(here), 2500))]);
    if (!from) return J.say("I can't tell where you are right now, so I can't route you.");
    const to = dest.lat != null ? dest : await placeFor(dest.name, from).catch(() => null);
    if (!to) return J.say(`I couldn't find ${dest.name} on the map.`);
    const crow = Math.hypot((to.lat - from.lat) * 111, (to.lon - from.lon) * 111 * Math.cos(from.lat * Math.PI / 180));
    if (crow > 300) return (showMap0 || J.showMap)(to.name); // another city: just fly there
    J.setStatus?.('ROUTING'); J.setMode?.('think');
    const [walkR, driveR, rides] = await Promise.all([
      crow < 8 ? osrm('foot', from, to).catch(() => null) : null,
      osrm('car', from, to).catch(() => null),
      tok() ? api('api/life/rides', { place: to, from, cc: to.cc || cur?.d?.cc || '' }).then(r => r.options).catch(() => []) : [],
    ]);
    UI.open({ type: 'route', id: 'route', kind: 'route', title: 'To ' + to.name, from, to, walk: walkR, drive: driveR, rides });
    const parts = [];
    if (walkR) parts.push(`a ${sayMin(walkR.min).replace(/minutes?/, 'minute').replace(/hours/, 'hour')} walk`);
    if (driveR) parts.push(`${walkR ? 'or ' : ''}${sayMin(driveR.min)} by car`);
    const ride = rides.length ? ` ${rides.map(r => r.name).join(' and ')} ${rides.length > 1 ? 'are' : 'is'} up with the destination filled in.` : '';
    return J.say(parts.length ? `${to.name} is ${parts.join(', ')}.${ride}` : `I've put ${to.name} on the map.${ride}`);
  }

  /* ---------- voice ---------- */
  const ORD = { one: 1, first: 1, '1st': 1, top: 1, two: 2, second: 2, '2nd': 2, three: 3, third: 3, '3rd': 3, four: 4, fourth: 4, '4th': 4, five: 5, fifth: 5, '5th': 5, six: 6, sixth: 6, '6th': 6, last: -1 };
  const pickN = t => { if (!cur?.d?.places) return null; const m = t.match(/\b(\d|one|two|three|four|five|six|first|second|third|fourth|fifth|sixth|1st|2nd|3rd|4th|5th|6th|top|last)\b/); if (m) { const v = /^\d$/.test(m[1]) ? +m[1] : ORD[m[1]]; return v === -1 ? cur.d.places.length : v } const byName = cur.d.places.find(p => t.includes(p.name.toLowerCase().split(/[ ,(]/)[0])); return byName?.n || null };
  const open = () => !!(cur && cur.d && !cur.d.loading && document.body.contains(cur.h.body));
  const whenOpen = re => ({ [Symbol.match]: t => open() ? String(t).match(re) : null });

  // Directions anywhere: "directions to the british museum", "how long to walk to kings cross".
  J.addIntent(/^(?:directions|navigate|route me|give me directions) to (.+)$|^how (?:do i|can i|would i|to) get to (.+?)(?: from here)?$|^how long (?:does it take |will it take |is it )?to (?:walk|get|cycle) to (.+?)(?: from here)?$|^how far is (?:it to )?(.+?) from here$|^take me to (.+)$/, m => directions({ name: m.slice(1).find(Boolean) }));

  // The everyday asks. Anything shaped like a recommendation goes to the scout.
  const FOOD = "food|eat|eats|dinner|lunch|breakfast|brunch|restaurants?|a bite|grub|a meal|curry|pizza|sushi|burgers?|thai|indian|italian|chinese|japanese|korean|mexican|vietnamese|vegan|vegetarian|steak|seafood|street food|noodles|ramen|tapas|dim sum|kebab|fish and chips|sunday roast|a roast|dessert|cake|ice cream";
  const DRINK = 'drinks?|a drink|a pint|pubs?|bars?|cocktails?|cocktail bars?|rooftop bars?|wine bars?|beer|craft beer|a nightcap';
  const OUT = "coffee|a coffee|cafes?|cafés?|things to do|stuff to do|something to do|what to do|activities|events?|gigs?|concerts?|live music|comedy|clubs?|nightlife|clubbing|a night out|markets?|museums?|galleries|exhibitions?|parks?|walks?|day trips?|date (?:night|ideas|spots?)|a date|kids activities|somewhere (?:for|to take) the kids|shows?|theatre|cinema|films? on|spa|a massage|massage|gyms?|barbers?|a haircut|hairdressers?|nail salons?|hotels?|somewhere to stay|places to stay|a work spot|somewhere to work|co-?working|shops?|shopping|bakery|bakeries|butchers?|florists?|dentists?|vets?|mechanics?|car wash";
  const ANY = `(?:${FOOD}|${DRINK}|${OUT})`;
  const RECO = new RegExp(`^(?:(?:can you |could you |please )?(?:give|find|show|get|suggest|recommend|pick)(?: me| us)?|(?:i|we) (?:need|want|fancy)|(?:i'?m|we'?re) (?:looking for|after|craving|hungry for|in the mood for)|where(?:'s| is| are| can| should| do)? (?:i|we|a|the|some|there)?(?: (?:get|go|find|grab|have|eat))?|any(?:thing| good| decent| nice)?|what(?:'s| are)(?: some| the)?(?: good| best| nice)?|suggestions? for|ideas? for|recommendations? for|recommend|best|good|nice|decent|top|somewhere|a place|places)\\b.*\\b${ANY}\\b.*$|^${ANY}\\b.*\\b(?:near(?: me| here| by)?|nearby|around here|tonight|today|this weekend|tomorrow|in [a-z ]+|recommendations?|ideas|suggestions)\\??$|^(?:what'?s on|what is on|what'?s happening|what is happening|anything (?:on|happening))(?! (?:my|your|the calendar|at (?:home|the house)))\\b.*\\b(?:tonight|today|tomorrow|this (?:weekend|week|evening|afternoon)|in [a-z ]+|near(?: me| here)?|around(?: here)?)\\??$|^(?:i'?m|we'?re) (?:hungry|starving|thirsty|bored)\\b.*$|^where (?:should|can|shall) (?:i|we) (?:eat|go|drink|go out|have dinner|have lunch|get food)\\b.*$`);
  const PLAN = /^(?:plan|organi[sz]e|sort out|put together|map out)(?: me| us)? (?:an? |my |our |the )?(?:evening|night|night out|day out|day trip|date|date night|weekend|afternoon out|saturday|sunday|friday night|saturday night|itinerary|trip)\b.*$|^(?:what should (?:i|we) do (?:tonight|today|this weekend|this evening|tomorrow))\b.*$/;
  const TAKEAWAY = /^(?:order|get|i want|i fancy|let'?s get)(?: me| us)?(?: a| some)? (?:takeaway|take-?away|take ?out|delivery|food delivered|food to the (?:house|flat|office))\b.*$|^order (?:a |some )?(?:curry|pizza|sushi|chinese|thai|indian|burger|burgers|kebab|food|dinner|lunch)\b.*$|^(?:what should i|what shall we) order\b.*$|\b(?:delivered|delivery|takeaway|take-?away)\b.*\b(?:near|tonight|now|me)\b/;
  const areaOf = t => { const m = t.match(/\b(?:in|around|near|by) ((?!me\b|here\b|us\b|the area\b|town\b)[a-z][a-z .'-]{2,40}?)(?: (?:tonight|today|tomorrow|this weekend|this evening|for .+|with .+|that .+|which .+))?\??$/); return m ? m[1].trim() : '' };
  J.addIntent(TAKEAWAY, m => find(m.input, { mode: 'takeaway', area: areaOf(m.input) }));
  J.addIntent(PLAN, m => find(m.input, { mode: 'plan', area: areaOf(m.input) }));
  J.addIntent(RECO, m => find(m.input, { mode: 'picks', area: areaOf(m.input) }));

  // Follow-ups while the picks are on screen (added last, so they are tried first).
  J.addIntent(whenOpen(/^(?:take me|get me|directions|navigate|route me|how do i get|how long(?: is it)?(?: to (?:walk|get|drive))?|go|let'?s go|lets go)(?: to| there)?\b(.*)$/), m => { const n = pickN(m[1] || '') || (/\bthere\b|^\s*$/.test(m[1] || '') && cur.d.places.find(p => p.n === +(cur.cards.querySelector('.lf-c.on')?.dataset.n || 1))?.n); const p = n && focusOn(n); return p ? directions(p) : directions({ name: (m[1] || '').trim() }) });
  J.addIntent(whenOpen(/^(?:tell me (?:more )?about|more (?:about|on)|what(?:'s| is| about)|show me|zoom (?:in )?(?:on|to)|focus on)\s+(?:the )?(?:number )?(.+?)(?: one| place| option| stop)?\??$/), m => { const n = pickN(m[1]); return n ? focusOn(n, true) : (window.brain?.ready() ? window.brain.ask(m.input) : J.say("I'm not sure which one you mean.")) });
  J.addIntent(whenOpen(/^(?:number )?(one|two|three|four|five|six|\d)$|^(?:the )?(first|second|third|fourth|fifth|sixth|last)(?: one)?$/), m => focusOn(pickN(m[0]), true));
  J.addIntent(whenOpen(/^(?:something |somewhere |anything )?(cheaper|closer|nearer|fancier|posher|quieter|livelier|more casual|different|else)(?: please)?$|^(?:more|other) (?:options|places|ideas)$|^(?:show me )?more$|^none of (?:those|these)$/), m => { const mod = m[1] || 'different'; return find(`${last?.what || cur.d.what}, but ${mod === 'else' || mod === 'different' || !m[1] ? 'different places from: ' + cur.d.places.map(p => p.name).join(', ') : mod}`, { mode: cur.d.mode, area: last?.area || '' }) });
  J.addIntent(whenOpen(/^book (?:a table (?:at|for) )?(?:the )?(?:number )?(.+?)(?: for (.+))?$/), m => { const p = cur.d.places.find(x => x.n === pickN(m[1])); return window.brain?.ready() ? window.brain.ask(`Book a table at ${p ? p.name + ', ' + p.address : m[1]}${m[2] ? ' for ' + m[2] : ''}`) : J.say('Booking needs my brain linked.') });

  // One map at a time: while picks or a route are on screen, a separate "show map" for the same ask (the brain
  // often calls show_map alongside a search) would just duplicate it. Keep the picks map instead.
  const routeOpen = () => !!UI.get?.('route');
  const showMap0 = J.showMap;
  if (showMap0) J.showMap = (place, sat) => (!sat && ((open() && Date.now() - (cur.at || 0) < 180e3) || routeOpen())) ? (cur?.h?.touch?.(), null) : showMap0(place, sat);
  J.life = { find, directions, focusOn, locate, cached, test: { RECO, PLAN, TAKEAWAY, areaOf } };
})();
