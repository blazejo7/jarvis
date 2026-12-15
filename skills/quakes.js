// Earthquakes, live from USGS. Globe or map, with shockwaves sized and coloured by magnitude,
// always-visible info tags, a clickable list, stats and an auto-tour of the strongest quakes.
(() => {
  const J = window.J; if (!J) return;
  const { holo, getJSON, esc, say } = J;

  const FEEDS = { day: '2.5_day', week: '4.5_week', month: 'significant_month' };
  const col = m => m >= 6 ? '#ff2d3d' : m >= 5 ? '#ff7a1a' : m >= 4 ? '#ffd23f' : '#5df2c9';
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})` };
  const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago` };
  const short = p => (p || 'Unknown location').replace(/^\d+\s?km\s[NSEW]{1,3}\sof\s/, '');

  const css = document.createElement('style');
  css.textContent = `
.qk{position:absolute;inset:0}
.qk .fill{position:absolute;inset:0}
.qk-list{position:absolute;left:10px;top:10px;bottom:52px;width:min(270px,42%);overflow-y:auto;background:rgba(2,12,20,.8);border:1px solid color-mix(in srgb,var(--c) 35%,transparent);z-index:1000;scrollbar-width:thin}
.qk-list button{display:grid;grid-template-columns:52px minmax(0,1fr);gap:8px;align-items:center;width:100%;text-align:left;background:none;border:0;border-bottom:1px solid color-mix(in srgb,var(--c) 15%,transparent);padding:7px 10px;cursor:pointer;min-height:44px}
.qk-list button:hover,.qk-list button.on{background:color-mix(in srgb,var(--c) 16%,transparent)}
.qk-list b{font:700 17px Orbitron;text-align:center}
.qk-list span{font-size:13px;line-height:1.25}.qk-list small{opacity:.65}
.qk-stats{position:absolute;left:10px;right:10px;bottom:8px;display:flex;flex-wrap:wrap;gap:6px 18px;font-size:13px;z-index:1000;background:rgba(2,12,20,.72);border:1px solid color-mix(in srgb,var(--c) 30%,transparent);padding:6px 12px}
.qk-stats b{font:700 15px Orbitron;color:#fff;margin-right:4px}
.qk-legend{position:absolute;right:10px;top:10px;z-index:1000;display:flex;gap:8px;font:600 11px Orbitron;background:rgba(2,12,20,.72);padding:6px 10px;border:1px solid color-mix(in srgb,var(--c) 30%,transparent)}
.qk-legend i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:4px;vertical-align:-1px}
.qtag{pointer-events:auto;cursor:pointer;transform:translate(-50%,-100%);display:flex;flex-direction:column;align-items:center;transition:opacity .3s}
.qtag .box{background:rgba(2,12,20,.88);border:1px solid var(--qc);box-shadow:0 0 14px var(--qc);padding:3px 8px;white-space:nowrap;font-size:11px;line-height:1.25;color:#e8fbff;transition:transform .3s}
.qtag .box b{font:700 15px Orbitron;color:var(--qc);margin-right:5px}
.qtag .stem{width:1px;height:26px;background:linear-gradient(var(--qc),transparent)}
.qtag.on .box{transform:scale(1.25);box-shadow:0 0 26px var(--qc)}
.qpin{position:relative;width:0;height:0}
.qpin i{position:absolute;left:0;top:0;border:2px solid var(--qc);border-radius:50%;transform:translate(-50%,-50%) scale(.1);animation:qwave 2.4s ease-out infinite;opacity:0}
.qpin i:nth-child(2){animation-delay:.8s}.qpin i:nth-child(3){animation-delay:1.6s}
.qpin s{position:absolute;left:0;top:0;width:8px;height:8px;border-radius:50%;background:var(--qc);box-shadow:0 0 10px var(--qc);transform:translate(-50%,-50%)}
@keyframes qwave{0%{transform:translate(-50%,-50%) scale(.1);opacity:1}100%{transform:translate(-50%,-50%) scale(1);opacity:0}}
.leaflet-tooltip.qtip{background:rgba(2,12,20,.9);color:#e8fbff;border:1px solid var(--qc);box-shadow:0 0 12px var(--qc);font:12px Rajdhani;padding:3px 8px}
.leaflet-tooltip.qtip b{font:700 14px Orbitron;color:var(--qc);margin-right:4px}
.leaflet-tooltip.qtip:before{border-top-color:var(--qc)}
.qk.narrow .qk-list{top:auto;left:10px;right:10px;bottom:auto;width:auto;height:auto;display:flex;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory}
.qk.narrow .qk-list button{flex:0 0 auto;width:auto;max-width:210px;border-bottom:0;border-right:1px solid color-mix(in srgb,var(--c) 15%,transparent);grid-template-columns:40px minmax(0,1fr);scroll-snap-align:start}
.qk.narrow .qk-list span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.qk.narrow .qk-stats{font-size:12px;gap:4px 12px}.qk.narrow .qk-legend{font-size:10px;gap:5px}
.qk.narrow .qtag .box{font-size:10px}.qk.narrow .qtag .box b{font-size:13px}
@media(prefers-reduced-motion:reduce){.qpin i{animation:none;opacity:.6}}`;
  document.head.append(css);

  async function load(range, region) {
    const d = await getJSON(`https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/${FEEDS[range] || FEEDS.day}.geojson`);
    let q = d.features.map(f => ({
      id: f.id, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0], depth: Math.round(f.geometry.coordinates[2]),
      mag: Math.round(f.properties.mag * 10) / 10, place: f.properties.place || 'Unknown', time: f.properties.time,
      tsunami: !!f.properties.tsunami, url: f.properties.url, felt: f.properties.felt,
    })).filter(x => x.mag != null);
    if (region) { const r = region.toLowerCase(); q = q.filter(x => x.place.toLowerCase().includes(r)) }
    return q.sort((a, b) => b.mag - a.mag);
  }

  // pick the strongest quakes for permanent labels, skipping ones crowded by a stronger neighbour
  const declutter = (q, n, deg) => { const out = []; for (const x of q) { if (out.length >= n) break; if (!out.some(o => Math.hypot(o.lat - x.lat, (o.lng - x.lng) * Math.cos(x.lat * Math.PI / 180)) < deg)) out.push(x) } return out };
  const tagHTML = x => `<div class="box"><b>M${x.mag}</b>${esc(short(x.place))}<br><small>${ago(x.time)} · ${x.depth} km deep${x.tsunami ? ' · <span style="color:#ff2d3d">TSUNAMI WATCH</span>' : ''}</small></div><div class="stem"></div>`;
  const chrome = (q, title) => `<div class="qk"><div class="fill"></div>
    <div class="qk-legend"><span><i style="background:#5df2c9"></i>&lt;4</span><span><i style="background:#ffd23f"></i>4+</span><span><i style="background:#ff7a1a"></i>5+</span><span><i style="background:#ff2d3d"></i>6+</span></div>
    <div class="qk-list">${q.map((x, i) => `<button type="button" data-i="${i}"><b style="color:${col(x.mag)}">${x.mag}</b><span>${esc(short(x.place))}<br><small>${ago(x.time)} · ${x.depth} km</small></span></button>`).join('')}</div>
    <div class="qk-stats"><span><b>${q.length}</b>quakes</span><span><b>M${q[0].mag}</b>strongest</span><span><b>${Math.max(...q.map(x => x.depth))} km</b>deepest</span><span><b>${ago(Math.max(...q.map(x => x.time)))}</b>latest</span>${q.some(x => x.tsunami) ? '<span style="color:#ff2d3d"><b>!</b>tsunami alerts</span>' : ''}</div></div>`;

  function layout(root) {
    const list = root.querySelector('.qk-list'), stats = root.querySelector('.qk-stats');
    const fit = () => { const n = root.clientWidth < 620; root.classList.toggle('narrow', n); list.style.bottom = n ? (stats.offsetHeight + 14) + 'px' : '' };
    new ResizeObserver(fit).observe(root); fit(); return () => root.classList.contains('narrow');
  }

  async function onGlobe(q, title) {
    await J.lib('https://cdn.jsdelivr.net/npm/globe.gl@2.34.4/dist/globe.gl.min.js');
    const wb = holo(title, chrome(q, title), 'globe'), root = wb.firstChild, box = root.querySelector('.fill');
    const narrow = layout(root);
    const labelled = declutter(q, narrow() ? 4 : 7, narrow() ? 22 : 14);
    const g = Globe()(box).width(box.clientWidth).height(box.clientHeight).backgroundColor('rgba(0,0,0,0)')
      .globeImageUrl('https://unpkg.com/three-globe@2.41.12/example/img/earth-night.jpg')
      .bumpImageUrl('https://unpkg.com/three-globe@2.41.12/example/img/earth-topology.png')
      .atmosphereColor(getComputedStyle(document.documentElement).getPropertyValue('--c').trim() || '#4fd8ff').atmosphereAltitude(.2)
      // seismic shockwaves: bigger, faster and redder with magnitude
      .ringsData(q).ringLat('lat').ringLng('lng')
      .ringColor(x => t => rgba(col(x.mag), Math.max(0, 1 - t) * .95)).ringAltitude(.003)
      .ringMaxRadius(x => Math.min(16, 1.2 * Math.pow(1.8, x.mag - 2.5)))
      .ringPropagationSpeed(x => 1 + x.mag / 2).ringRepeatPeriod(x => Math.max(500, 2600 - x.mag * 300))
      // epicentre columns
      .pointsData(q).pointColor(x => col(x.mag)).pointAltitude(.012).pointRadius(x => .25 + x.mag / 12).pointResolution(16)
      .pointLabel(x => `M${x.mag} · ${esc(x.place)}`)
      .onPointClick(x => focus(q.indexOf(x)))
      // always-visible info tags on the strongest quakes
      .htmlElementsData(labelled).htmlAltitude(.02)
      .htmlElement(x => { const el = document.createElement('div'); el.className = 'qtag'; el.style.setProperty('--qc', col(x.mag)); el.innerHTML = tagHTML(x); el.onclick = () => focus(q.indexOf(x)); x._el = el; return el });
    if (typeof g.htmlElementVisibilityModifier === 'function') g.htmlElementVisibilityModifier((el, vis) => { el.style.opacity = vis ? 1 : 0 });
    g.controls().autoRotate = false;
    new ResizeObserver(() => g.width(box.clientWidth).height(box.clientHeight)).observe(box);

    const btns = [...root.querySelectorAll('.qk-list button')];
    let tour, touring = true;
    function focus(i, fromTour) {
      if (!fromTour) { touring = false; clearInterval(tour) }
      const x = q[i]; if (!x) return;
      g.pointOfView({ lat: x.lat, lng: x.lng, altitude: 1.5 }, 1800);
      btns.forEach(b => b.classList.toggle('on', +b.dataset.i === i));
      btns[i]?.scrollIntoView({ block: 'nearest', inline: 'start', behavior: 'smooth' });
      if (!labelled.includes(x)) { labelled.pop(); labelled.unshift(x); g.htmlElementsData([...labelled]) }
      labelled.forEach(l => l._el?.classList.toggle('on', l === x));
    }
    btns.forEach(b => b.onclick = () => focus(+b.dataset.i));
    g.controls().addEventListener('start', () => { touring = false; clearInterval(tour) });
    g.pointOfView({ lat: q[0].lat, lng: q[0].lng, altitude: 3 });
    let k = 0; setTimeout(() => focus(0, true), 300);
    tour = setInterval(() => { if (!touring) return clearInterval(tour); k = (k + 1) % Math.min(5, q.length); focus(k, true) }, 7000);
    root.closest('.win')._cleanup = () => { clearInterval(tour); g.pauseAnimation() };
  }

  async function onMap(q, title) {
    await J.lib('https://unpkg.com/leaflet@1.9.4/dist/leaflet.js', 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css');
    const wb = holo(title, chrome(q, title), 'map'), root = wb.firstChild, box = root.querySelector('.fill');
    const narrow = layout(root);
    const map = L.map(box, { zoomControl: false, worldCopyJump: true, minZoom: 2, maxBounds: [[-80, -540], [84, 540]], maxBoundsViscosity: 1 }).setView([20, 0], 2);
    const esri = n => `https://server.arcgisonline.com/ArcGIS/rest/services/${n}/MapServer/tile/{z}/{y}/{x}`;
    L.tileLayer(esri('Canvas/World_Dark_Gray_Base'), { maxZoom: 16, attribution: 'Esri · USGS' }).addTo(map);
    L.tileLayer(esri('Canvas/World_Dark_Gray_Reference'), { maxZoom: 16 }).addTo(map);
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    const markers = q.map((x, i) => {
      const size = Math.round(Math.min(160, 14 * Math.pow(1.55, x.mag - 2)));
      const m = L.marker([x.lat, x.lng], { icon: L.divIcon({ className: '', iconSize: [0, 0], html: `<div class="qpin" style="--qc:${col(x.mag)}"><i style="width:${size}px;height:${size}px"></i><i style="width:${size}px;height:${size}px"></i><i style="width:${size}px;height:${size}px"></i><s></s></div>` }) }).addTo(map);
      const tip = `<b>M${x.mag}</b>${esc(short(x.place))}<br>${ago(x.time)} · ${x.depth} km deep`;
      m.bindTooltip(tip, { permanent: true, direction: 'top', offset: [0, -8], className: 'qtip', opacity: 1 });
      m.getTooltip().getElement?.()?.style.setProperty('--qc', col(x.mag));
      m.on('tooltipopen', e => e.tooltip.getElement().style.setProperty('--qc', col(x.mag)));
      m.on('click', () => focus(i));
      return m;
    });
    markers.forEach((m, i) => { const el = m.getTooltip()?.getElement(); if (el) el.style.setProperty('--qc', col(q[i].mag)) });
    // show permanent tags on the strongest quakes that fit on screen without overlapping each other or the panels
    let picked = -1;
    function relabel() { 
      const W = box.clientWidth, H = box.clientHeight, taken = [];
      for (const el of root.querySelectorAll('.qk-stats,.qk-legend')) { const r = el.getBoundingClientRect(), b = box.getBoundingClientRect(); taken.push([r.left - b.left, r.top - b.top, r.right - b.left, r.bottom - b.top]) }
      const lr = root.querySelector('.qk-list').getBoundingClientRect(), br = box.getBoundingClientRect(), L0 = narrow() ? 0 : lr.right - br.left, B0 = narrow() ? lr.top - br.top : H;
      const max = narrow() ? 5 : 10; let n = 0;
      q.forEach((x, i) => {
        const t = markers[i].getTooltip(), el = t.getElement(); if (!el) return;
        const p = map.latLngToContainerPoint([x.lat, x.lng]), w = Math.min(230, 60 + short(x.place).length * 5.6), h = 42;
        const r = [p.x - w / 2, p.y - h - 12, p.x + w / 2, p.y - 6];
        const ok = i === picked || (n < max && p.x > L0 + 20 && r[2] < W + 40 && r[1] > 0 && p.y < B0 && !taken.some(o => r[0] < o[2] && r[2] > o[0] && r[1] < o[3] && r[3] > o[1]));
        if (ok) { taken.push(r); n++ }
        el.style.display = ok ? '' : 'none';
      });
    }
    markers.forEach(m => { m.on('mouseover', () => { const el = m.getTooltip().getElement(); el.style.display = ''; el.style.zIndex = 9999 }); m.on('mouseout', () => { m.getTooltip().getElement().style.zIndex = ''; relabel() }) });
    map.on('moveend zoomend', relabel);
    const btns = [...root.querySelectorAll('.qk-list button')];
    function focus(i) {
      picked = i; map.flyTo([q[i].lat, q[i].lng], 6, { duration: 1.6 });
      btns.forEach(b => b.classList.toggle('on', +b.dataset.i === i)); btns[i]?.scrollIntoView({ block: 'nearest', inline: 'start', behavior: 'smooth' });
    }
    btns.forEach(b => b.onclick = () => focus(+b.dataset.i));
    new ResizeObserver(() => { map.invalidateSize(); relabel() }).observe(box);
    setTimeout(() => {
      map.invalidateSize(); relabel();
      const list = root.querySelector('.qk-list'), pad = narrow() ? { paddingTopLeft: [20, 50], paddingBottomRight: [20, list.offsetHeight + 70] } : { paddingTopLeft: [list.offsetWidth + 30, 50], paddingBottomRight: [30, 60] };
      if (q.length > 1) map.flyToBounds(L.latLngBounds(q.map(x => [x.lat, x.lng])), { duration: 1.8, maxZoom: 6, ...pad });
    }, 400);
  }

  async function quakes({ range = 'day', region = null, view = 'globe' } = {}) {
    J.setStatus('SEISMIC FEED'); J.setMode('think');
    const q = await load(region && range === 'day' ? 'week' : range, region);
    const span = { day: 'last 24 hours', week: 'past week', month: 'past month, significant only' }[region && range === 'day' ? 'week' : range];
    if (!q.length) return say(region ? `No recorded earthquakes near ${region} in the ${span}.` : 'No recorded earthquakes right now.');
    const title = `SEISMIC ACTIVITY · ${region ? region.toUpperCase() + ' · ' : ''}${span.toUpperCase()}`;
    await (view === 'map' ? onMap(q, title) : onGlobe(q, title));
    const top = q[0];
    return say(`${q.length} earthquakes in the ${span}${region ? ' near ' + region : ''}. The strongest was magnitude ${top.mag}, ${top.place}, ${ago(top.time).replace('ago', 'ago')}${top.tsunami ? ', with a tsunami alert' : ''}.`);
  }

  // Phrases: "show me earthquakes", "earthquakes this week", "earthquakes in Japan", "earthquakes on the map", "biggest earthquakes this month"
  J.addIntent(/^(?:show (?:me )?)?(?:the )?(?:recent |latest |biggest |major )?(?:earthquakes?|seismic activity|quakes)(?: (?:in|near|around) ([a-z .'-]+?))?(?: (today|this week|this month|on the map|on a map|on the globe|map))*$/, m => {
    const s = m[0];
    return quakes({
      region: m[1] && !/^(the )?(world|globe|map)$/.test(m[1]) ? m[1].trim() : null,
      range: /month|biggest|major/.test(s) ? 'month' : /week/.test(s) ? 'week' : 'day',
      view: /\bmap\b/.test(s) ? 'map' : 'globe',
    });
  });
  J.addTry('Earthquakes on the map');
  J.quakes = quakes;
})();
