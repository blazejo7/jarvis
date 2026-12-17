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
  // tag text: "Rat Islands, Aleutian Islands, Alaska" -> "Rat Islands, Alaska"
  const brief = p => { const s = short(p), a = s.split(/,\s*/); return s.length > 26 && a.length > 2 ? a[0] + ', ' + a[a.length - 1] : s.length > 32 ? s.slice(0, 31) + '…' : s };

  const css = document.createElement('style');
  css.textContent = `
.qk{position:absolute;inset:0;font-family:var(--hp-font)}
.qk .fill{position:absolute;inset:0}
.qk-side{position:absolute;left:12px;top:12px;bottom:12px;width:min(320px,40%);z-index:1000;display:flex;flex-direction:column;overflow:hidden}
.qk-head{padding:16px 18px 12px;border-bottom:.5px solid var(--hp-line)}
.qk-head .hp-title{margin:4px 0 10px}
.qk-sum{display:grid;grid-template-columns:repeat(4,auto);justify-content:space-between;gap:4px 12px;margin:0}
.qk-sum div{display:grid;gap:1px;min-width:0}
.qk-sum dd{margin:0;font:600 16px/1.2 var(--hp-font);color:var(--hp-hi);font-variant-numeric:tabular-nums;white-space:nowrap}
.qk-sum dt{font:500 12px/1.2 var(--hp-font);color:var(--hp-dim);white-space:nowrap}
.qk-list{flex:1;min-height:0;overflow-y:auto;scrollbar-width:thin;padding:4px 0}
.qk-list button{display:grid;grid-template-columns:50px minmax(0,1fr);gap:12px;align-items:center;width:100%;text-align:left;background:none;border:0;border-left:2px solid transparent;padding:8px 16px 8px 14px;cursor:pointer;min-height:50px;font-family:var(--hp-font);color:var(--hp-ink)}
.qk-list button+button{box-shadow:inset 0 .5px 0 rgba(var(--c-rgb),.16)}
.qk-list button:hover,.qk-list button.on{background:rgba(var(--c-rgb),.12);border-left-color:var(--qc)}
.qk-mag{display:grid;place-items:center;height:32px;border-radius:8px;font:600 16px/1 var(--hp-font);font-variant-numeric:tabular-nums;color:var(--qc);background:color-mix(in srgb,var(--qc) 14%,transparent);box-shadow:inset 0 0 0 .5px var(--qc)}
.qk-list button>span{display:grid;gap:2px;min-width:0}
.qk-list button>span b{font:500 14.5px/1.3 var(--hp-font);color:var(--hp-hi);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.qk-list small{font:500 12.5px/1.3 var(--hp-font);color:var(--hp-dim)}
.qk-ts{display:inline-block;vertical-align:1px;margin-left:6px;padding:1px 6px;border-radius:4px;background:#e0283a;color:#fff;font:600 11px/1.4 var(--hp-font);letter-spacing:.02em}
.qk-legend{position:absolute;right:12px;top:12px;z-index:1000;display:flex;gap:12px;align-items:center;padding:8px 12px;border-radius:10px;font:500 12.5px/1 var(--hp-font);color:var(--hp-ink)}
.qk-legend span{display:flex;align-items:center;gap:5px;white-space:nowrap}
.qk-legend i{display:inline-block;width:9px;height:9px;border-radius:50%}
.qtag{pointer-events:auto;cursor:pointer;width:0;height:0;position:relative}
.qtag .tg{position:absolute;left:0;top:0;transform:translate(-50%,calc(-100% - 8px));display:flex;flex-direction:column;align-items:center;transition:opacity .3s}
.qtag .box{background:var(--hp-plate);border:.5px solid var(--hp-line);border-left:2px solid var(--qc);border-radius:8px;box-shadow:0 6px 20px rgba(0,0,0,.55);padding:5px 10px 6px;white-space:nowrap;font:600 13px/1.3 var(--hp-font);color:var(--hp-hi);transition:transform .3s}
.qtag .box b{font:600 14px/1 var(--hp-font);color:var(--qc);margin-right:6px;font-variant-numeric:tabular-nums}
.qtag .box small{display:block;font:500 12px/1.35 var(--hp-font);color:var(--hp-dim)}
.qtag .stem{width:1px;height:18px;background:linear-gradient(var(--qc),transparent)}
.qtag.on .box{transform:scale(1.08)}
.qpin{position:relative;width:0;height:0}
.qpin i{position:absolute;left:0;top:0;border:1px solid var(--qc);border-radius:50%;transform:translate(-50%,-50%) scale(.1);animation:qwave 2.4s ease-out infinite;opacity:0}
.qpin i:nth-child(2){animation-delay:.8s}.qpin i:nth-child(3){animation-delay:1.6s}
.qpin s{position:absolute;left:0;top:0;width:9px;height:9px;border-radius:50%;background:var(--qc);box-shadow:0 0 0 1.5px rgba(3,13,26,.9),0 0 10px var(--qc);transform:translate(-50%,-50%)}
@keyframes qwave{0%{transform:translate(-50%,-50%) scale(.1);opacity:1}100%{transform:translate(-50%,-50%) scale(1);opacity:0}}
.leaflet-tooltip.qtip{background:var(--hp-plate);color:var(--hp-hi);border:.5px solid var(--hp-line);border-left:2px solid var(--qc);border-radius:8px;box-shadow:0 6px 20px rgba(0,0,0,.55);font:600 13px/1.3 var(--hp-font);padding:5px 10px 6px}
.leaflet-tooltip.qtip b{font:600 14px/1 var(--hp-font);color:var(--qc);margin-right:6px}
.leaflet-tooltip.qtip small{display:block;font:500 12px/1.35 var(--hp-font);color:var(--hp-dim)}
.leaflet-tooltip.qtip:before{border-top-color:var(--hp-plate)}
.qk.narrow .qk-side{top:auto;left:10px;right:10px;bottom:10px;width:auto;max-height:min(46%,330px)}
.qk.narrow .qk-head{padding:12px 14px 10px}
.qk.narrow .qk-head .hp-title{font-size:19px;margin:2px 0 8px}
.qk.narrow .qk-sum dd{font-size:15px}
.qk.narrow .qk-list button{min-height:46px;padding:6px 14px 6px 12px;grid-template-columns:46px minmax(0,1fr)}
.qk.narrow .qk-legend{left:10px;right:auto;top:10px;gap:10px;padding:7px 10px}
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
  const tsu = x => x.tsunami ? '<span class="qk-ts">Tsunami alert</span>' : '';
  const tagHTML = x => `<div class="tg"><div class="box"><b>M${x.mag}</b>${esc(brief(x.place))}<small>${ago(x.time)} · ${x.depth} km deep${tsu(x)}</small></div><div class="stem"></div></div>`;
  const chrome = (q, title) => `<div class="qk"><div class="fill"></div>
    <div class="qk-legend hp-plate"><span><i style="background:#5df2c9"></i>under 4</span><span><i style="background:#ffd23f"></i>4+</span><span><i style="background:#ff7a1a"></i>5+</span><span><i style="background:#ff2d3d"></i>6+</span></div>
    <div class="qk-side hp-plate"><div class="qk-head"><span class="hp-kicker">Earthquakes · USGS live</span><h2 class="hp-title hp-own-title">${esc(title)}</h2>
      <dl class="qk-sum"><div><dd>${q.length}</dd><dt>quakes</dt></div><div><dd>M${q[0].mag}</dd><dt>strongest</dt></div><div><dd>${Math.max(...q.map(x => x.depth))} km</dd><dt>deepest</dt></div><div><dd>${ago(Math.max(...q.map(x => x.time))).replace(' ago', '')}</dd><dt>since latest</dt></div></dl></div>
    <div class="qk-list">${q.map((x, i) => `<button type="button" data-i="${i}" style="--qc:${col(x.mag)}"><i class="qk-mag">${x.mag}</i><span><b>${esc(short(x.place))}</b><small>${ago(x.time)} · ${x.depth} km deep${tsu(x)}</small></span></button>`).join('')}</div></div></div>`;
  // rectangles of the plates, relative to the visual, so tags can stay clear of them
  const plates = (root, box) => { const b = box.getBoundingClientRect(); return [...root.querySelectorAll('.qk-side,.qk-legend')].map(el => { const r = el.getBoundingClientRect(); return [r.left - b.left, r.top - b.top, r.right - b.left, r.bottom - b.top] }) };

  function layout(root) {
    const fit = () => root.classList.toggle('narrow', root.clientWidth < 620);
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
    if (typeof g.htmlElementVisibilityModifier === 'function') g.htmlElementVisibilityModifier((el, vis) => { el.dataset.vis = vis ? 1 : 0 });
    // tags never sit under the list or legend, off the edge, or on top of each other (the focused / stronger one wins)
    const sep = setInterval(() => {
      if (!root.isConnected) return clearInterval(sep);
      const b = box.getBoundingClientRect(), taken = plates(root, box);
      [...labelled].sort((a, c) => (c._el?.classList.contains('on') ? 1 : 0) - (a._el?.classList.contains('on') ? 1 : 0) || c.mag - a.mag).forEach(x => {
        const tg = x._el?.querySelector('.tg'); if (!tg) return;
        const r0 = tg.getBoundingClientRect(), r = [r0.left - b.left, r0.top - b.top, r0.right - b.left, r0.bottom - b.top];
        const hit = x._el.dataset.vis === '0' || r[0] < 4 || r[1] < 4 || r[2] > b.width - 4 || r[3] > b.height - 4 || taken.some(o => r[0] < o[2] + 4 && r[2] > o[0] - 4 && r[1] < o[3] + 4 && r[3] > o[1] - 4);
        tg.style.opacity = hit ? 0 : 1; if (!hit) taken.push(r);
      });
    }, 250);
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
      const tip = `<b>M${x.mag}</b>${esc(brief(x.place))}<small>${ago(x.time)} · ${x.depth} km deep${tsu(x)}</small>`;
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
      const W = box.clientWidth, H = box.clientHeight, taken = plates(root, box);
      const lr = root.querySelector('.qk-side').getBoundingClientRect(), br = box.getBoundingClientRect(), L0 = narrow() ? 0 : lr.right - br.left, B0 = narrow() ? lr.top - br.top : H;
      const max = narrow() ? 5 : 10; let n = 0;
      q.forEach((x, i) => {
        const t = markers[i].getTooltip(), el = t.getElement(); if (!el) return;
        el.style.display = ''; const p = map.latLngToContainerPoint([x.lat, x.lng]), w = el.offsetWidth || 220, h = el.offsetHeight || 46;
        const r = [p.x - w / 2, p.y - h - 14, p.x + w / 2, p.y - 6];
        const ok = i === picked || (n < max && r[0] > L0 + 4 && r[2] < W - 4 && r[1] > 4 && p.y < B0 - 8 && !taken.some(o => r[0] < o[2] && r[2] > o[0] && r[1] < o[3] && r[3] > o[1]));
        if (ok) { taken.push(r); n++ }
        el.style.display = ok ? '' : 'none'; if (ok) t.update(); // Leaflet placed it while hidden (width 0): re-centre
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
      const list = root.querySelector('.qk-side'), pad = narrow() ? { paddingTopLeft: [20, 50], paddingBottomRight: [20, list.offsetHeight + 70] } : { paddingTopLeft: [list.offsetWidth + 30, 50], paddingBottomRight: [30, 60] };
      if (q.length > 1) map.flyToBounds(L.latLngBounds(q.map(x => [x.lat, x.lng])), { duration: 1.8, maxZoom: 6, ...pad });
    }, 400);
  }

  async function quakes({ range = 'day', region = null, view = 'globe' } = {}) {
    J.setStatus('SEISMIC FEED'); J.setMode('think');
    const q = await load(region && range === 'day' ? 'week' : range, region);
    const span = { day: 'last 24 hours', week: 'past week', month: 'past month, significant only' }[region && range === 'day' ? 'week' : range];
    if (!q.length) return say(region ? `No recorded earthquakes near ${region} in the ${span}.` : 'No recorded earthquakes right now.');
    const title = (region ? region.replace(/\b\w/g, c => c.toUpperCase()) + ', ' : '') + span.replace(/^./, c => c.toUpperCase());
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
