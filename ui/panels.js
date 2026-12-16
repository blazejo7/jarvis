/* Jarvis UI: rich visual panel types. Each one is data-only, so the server, skills and agents can open them safely.
   map   {type:'map', title, points:[{lat, lon, label, info, value, color, pulse}], lines:[{from:[lat,lon], to:[lat,lon]}],
          satellite, center:[lat,lon], zoom, tour, legend:[{label,color}]}
          value (e.g. a magnitude, 0-10) sizes the rings; pulse:true animates them; label floats above the marker.
   globe {type:'globe', title, points:[...same], arcs:[{from:[lat,lon], to:[lat,lon]}], focus:[lat,lon]}
   stats {type:'stats', title, items:[{label, value, unit, delta, spark:[numbers]}]}  big animated numbers + sparklines */
(() => {
  const UI = window.JarvisUI; if (!UI) return;
  const { esc } = UI;
  const loaded = {};
  const lib = (src, css) => {
    if (loaded[src]) return loaded[src];
    if (css) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = css; document.head.append(l) }
    return loaded[src] = new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('Could not load ' + src)); document.head.append(s) });
  };
  UI.lib = lib;
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const num = v => Number.isFinite(+v) ? +v : null;

  /* ---------- live map ---------- */
  UI.registerPanel('map', async (b, d, h) => {
    b.innerHTML = '<div class="fill lmap"></div><div class="mapinfo"></div>';
    const box = b.firstChild, info = b.querySelector('.mapinfo');
    await lib('https://unpkg.com/leaflet@1.9.4/dist/leaflet.js', 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css');
    const L = window.L;
    const map = L.map(box, { zoomControl: false, worldCopyJump: true }).setView(d.center || [20, 0], d.zoom || 2);
    const esri = n => `https://server.arcgisonline.com/ArcGIS/rest/services/${n}/MapServer/tile/{z}/{y}/{x}`;
    const dark = L.layerGroup([L.tileLayer(esri('Canvas/World_Dark_Gray_Base'), { maxZoom: 16, attribution: 'Esri' }), L.tileLayer(esri('Canvas/World_Dark_Gray_Reference'), { maxZoom: 16 })]);
    const sat = L.layerGroup([L.tileLayer(esri('World_Imagery'), { maxZoom: 19, attribution: 'Esri, Maxar' }), L.tileLayer(esri('Reference/World_Boundaries_and_Places'), { maxZoom: 19 })]);
    (d.satellite ? sat : dark).addTo(map); if (d.satellite) box.classList.add('sat');
    L.control.layers({ Tactical: dark, Satellite: sat }, null, { position: 'topright' }).addTo(map);
    map.on('baselayerchange', e => box.classList.toggle('sat', e.name === 'Satellite'));
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    const ro = new ResizeObserver(() => map.invalidateSize()); ro.observe(box);
    h.cleanup.push(() => { ro.disconnect(); map.remove() });
    const layer = L.layerGroup().addTo(map);
    const draw = data => {
      layer.clearLayers();
      const pts = (data.points || []).filter(p => num(p.lat) != null && num(p.lon) != null);
      pts.forEach((p, i) => {
        const v = Math.max(0, Math.min(10, num(p.value) ?? 3)), s = Math.round(14 + v * 7), col = p.color || '';
        const html = `<div class="mk${p.pulse === false ? '' : ' pulse'}" style="--s:${s}px;--d:${(i % 7) * .23}s;${col ? `--mc:${esc(col)}` : ''}"><i></i><i></i><i></i><b></b>${p.label ? `<span>${esc(p.label)}</span>` : ''}</div>`;
        const m = L.marker([+p.lat, +p.lon], { icon: L.divIcon({ className: 'mkw', html, iconSize: [s, s], iconAnchor: [s / 2, s / 2] }), riseOnHover: true, zIndexOffset: Math.round(v * 100) });
        if (p.info || p.label) m.bindPopup(`<b>${esc(p.label || '')}</b>${p.info ? `<br>${esc(p.info).replace(/\n/g, '<br>')}` : ''}`);
        m.addTo(layer);
      });
      (data.lines || []).forEach(l => L.polyline([l.from, l.to], { color: css('--c2') || '#9ff', weight: 2, opacity: .8, dashArray: '6 8', className: 'flow' }).addTo(layer));
      if (data.legend) info.innerHTML = data.legend.map(x => `<span><i style="background:${esc(x.color)}"></i>${esc(x.label)}</span>`).join('');
      if (data.summary) info.innerHTML += `<em>${esc(data.summary)}</em>`;
      info.hidden = !info.innerHTML;
      if (!data.center && pts.length) {
        if (pts.length === 1) map.flyTo([pts[0].lat, pts[0].lon], data.zoom || 9, { duration: 2.2 });
        else map.flyToBounds(L.latLngBounds(pts.map(p => [p.lat, p.lon])).pad(.15), { duration: 2.2, maxZoom: data.zoom || 8 });
      }
      return pts;
    };
    setTimeout(() => {
      map.invalidateSize(); const pts = draw(d);
      // tour: fly to the most important points in turn, opening their info
      if (d.tour && pts.length > 1) {
        const top = [...pts].sort((a, b) => (b.value || 0) - (a.value || 0)).slice(0, Math.min(5, +d.tour || 3)); let k = 0, tm;
        const hop = () => { if (!map._loaded || k >= top.length) { if (k >= top.length) map.flyToBounds(L.latLngBounds(pts.map(p => [p.lat, p.lon])).pad(.15), { duration: 2 }); return } const p = top[k++]; map.flyTo([p.lat, p.lon], 6, { duration: 2.4 }); UI.caption(p.label + (p.info ? ' · ' + String(p.info).split('\n')[0] : '')); tm = setTimeout(hop, 4200) };
        tm = setTimeout(hop, 2600); h.cleanup.push(() => clearTimeout(tm)); map.on('mousedown touchstart', () => clearTimeout(tm));
      }
    }, 450);
    h.map = map; h.setPoints = pts => { d.points = pts; draw({ ...d, center: d.center || [0, 0] }) };
  });

  /* ---------- globe ---------- */
  UI.registerPanel('globe', async (b, d, h) => {
    b.innerHTML = '<div class="fill"></div>'; const box = b.firstChild;
    await lib('https://cdn.jsdelivr.net/npm/globe.gl@2.34.4/dist/globe.gl.min.js');
    const c = css('--c') || '#4fd8ff', c2 = css('--c2') || '#bff', a = css('--warn') || '#ffb347';
    const pts = (d.points || []).filter(p => num(p.lat) != null && num(p.lon) != null);
    const g = window.Globe()(box).width(box.clientWidth).height(box.clientHeight).backgroundColor('rgba(0,0,0,0)')
      .globeImageUrl('https://unpkg.com/three-globe@2.41.12/example/img/earth-night.jpg')
      .bumpImageUrl('https://unpkg.com/three-globe@2.41.12/example/img/earth-topology.png')
      .atmosphereColor(c).atmosphereAltitude(.22)
      .arcsData((d.arcs || []).map(x => ({ startLat: x.from[0], startLng: x.from[1], endLat: x.to[0], endLng: x.to[1] }))).arcColor(() => [c + '22', c2]).arcDashLength(.4).arcDashGap(2).arcDashAnimateTime(() => 1500 + Math.random() * 2500).arcStroke(.6)
      .pointsData(pts).pointLat('lat').pointLng('lon').pointColor(p => p.color || a).pointAltitude(p => .02 + (num(p.value) || 1) * .02).pointRadius(p => .25 + (num(p.value) || 1) * .08)
      .ringsData(pts.filter(p => p.pulse !== false)).ringLat('lat').ringLng('lon').ringColor(p => t => `rgba(255,179,71,${1 - t})`).ringMaxRadius(p => 2 + (num(p.value) || 1) * .8).ringPropagationSpeed(2.5).ringRepeatPeriod(p => 700 + Math.random() * 900)
      .labelsData(pts.filter(p => p.label).slice(0, 40)).labelLat('lat').labelLng('lon').labelText('label').labelSize(.9).labelDotRadius(.3).labelColor(() => c2).labelResolution(2).labelAltitude(.02);
    g.controls().autoRotate = !d.focus; g.controls().autoRotateSpeed = .5;
    const ro = new ResizeObserver(() => g.width(box.clientWidth).height(box.clientHeight)); ro.observe(box);
    h.cleanup.push(() => { ro.disconnect(); g.pauseAnimation(); g._destructor && g._destructor() });
    g.pointOfView({ lat: 20, lng: 0, altitude: 3.2 }); setTimeout(() => g.pointOfView(d.focus ? { lat: d.focus[0], lng: d.focus[1], altitude: 1.3 } : { altitude: 2.2 }, 2200), 100);
    h.globe = g;
  });

  /* ---------- stats ---------- */
  UI.registerPanel('stats', (b, d) => {
    b.innerHTML = `<div class="pad"><div class="ui-stats">${(d.items || []).map((x, i) => {
      const sp = (x.spark || []).map(Number).filter(Number.isFinite); let path = '';
      if (sp.length > 1) { const mn = Math.min(...sp), mx = Math.max(...sp) || 1; path = sp.map((v, k) => `${k ? 'L' : 'M'}${(k / (sp.length - 1) * 100).toFixed(1)},${(30 - (v - mn) / (mx - mn || 1) * 28).toFixed(1)}`).join('') }
      const dl = num(x.delta);
      return `<div style="--i:${i}"><small>${esc(x.label)}</small><b data-v="${esc(x.value)}">${esc(x.value)}</b>${x.unit ? `<em>${esc(x.unit)}</em>` : ''}${dl != null ? `<span class="${dl >= 0 ? 'up' : 'dn'}">${dl >= 0 ? '▲' : '▼'} ${Math.abs(dl)}%</span>` : ''}${path ? `<svg viewBox="0 0 100 32" preserveAspectRatio="none"><path d="${path}"/></svg>` : ''}</div>`
    }).join('')}</div></div>`;
    // count-up animation for numeric values
    b.querySelectorAll('b[data-v]').forEach(el => {
      const raw = el.dataset.v.trim(); if (!/^-?[\d,]+(\.\d+)?$/.test(raw)) return; const n = parseFloat(raw.replace(/,/g, ''));
      const dec = (raw.split('.')[1] || '').length, t0 = performance.now();
      const f = now => { const k = Math.min(1, (now - t0) / 1200), e = 1 - Math.pow(1 - k, 3); el.textContent = (n * e).toLocaleString(undefined, { minimumFractionDigits: dec, maximumFractionDigits: dec }); if (k < 1) requestAnimationFrame(f) };
      requestAnimationFrame(f);
    });
  });
})();
