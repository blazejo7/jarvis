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

  // Legible visuals: labels over maps and globes sit on solid plates, Inter type, numbered markers.
  const st = document.createElement('style');
  st.textContent = `
.mk2{position:relative;width:var(--s);height:var(--s);--mc:rgba(var(--a-rgb),1)}
.mk2 i{position:absolute;inset:0;border-radius:50%;border:1px solid var(--mc);opacity:0}
.mk2.pulse i{animation:quake 2.4s var(--d) infinite cubic-bezier(.1,.6,.3,1)}
.mk2.pulse i:nth-child(2){animation-delay:calc(var(--d) + 1.2s)}
.mk2 b{position:absolute;left:50%;top:50%;width:24px;height:24px;margin:-12px 0 0 -12px;border-radius:50%;background:var(--mc);color:#fff;display:grid;place-items:center;font:600 12.5px/1 var(--hp-font);box-shadow:0 0 0 2px rgba(3,13,26,.9),0 2px 10px rgba(0,0,0,.6)}
.mk2 b:empty{width:12px;height:12px;margin:-6px 0 0 -6px}
.mk2 span{position:absolute;left:50%;bottom:calc(50% + 18px);transform:translateX(-50%);white-space:nowrap;max-width:200px;overflow:hidden;text-overflow:ellipsis;font:600 13px/1.25 var(--hp-font);color:var(--hp-hi);background:var(--hp-plate);border:.5px solid var(--hp-line);border-radius:7px;padding:4px 9px;box-shadow:0 4px 16px rgba(0,0,0,.5);pointer-events:none;transition:opacity .25s}
.mk2 span.off{opacity:0}
.mapinfo.hp-plate{left:12px;bottom:12px;max-width:min(360px,calc(100% - 70px));padding:12px 14px;border-radius:12px;display:grid;gap:8px;font:400 14px/1.35 var(--hp-font);color:var(--hp-ink);border-width:.5px}
.mapinfo ol{list-style:none;margin:0;padding:0;display:grid;gap:5px}
.mapinfo li{display:grid;grid-template-columns:22px minmax(0,1fr);gap:9px;align-items:center}
.mapinfo li b{width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font:600 12px/1 var(--hp-font);color:#fff;background:var(--mc,rgba(var(--a-rgb),1))}
.mapinfo li span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--hp-hi);font-weight:500}
.mapinfo .lg{display:flex;flex-wrap:wrap;gap:4px 14px;font:500 12.5px/1.3 var(--hp-font);color:var(--hp-dim)}
.mapinfo .lg span{display:flex;gap:6px;align-items:center}.mapinfo .lg i{width:9px;height:9px;border-radius:50%}
.mapinfo em{font:500 12.5px/1.35 var(--hp-font);font-style:normal;color:var(--hp-dim)}
.mapinfo ol+.lg,.mapinfo ol+em,.mapinfo .lg+em{padding-top:8px;border-top:.5px solid var(--hp-line)}
.gl-pin{width:0;height:0;pointer-events:none}
.gl-tag{position:absolute;left:0;top:0;transform:translate(-50%,calc(-100% - 12px));pointer-events:none;display:flex;align-items:center;gap:7px;padding:4px 10px 4px 5px;border-radius:999px;white-space:nowrap;font:600 13px/1.2 var(--hp-font);color:var(--hp-hi);background:var(--hp-plate);border:.5px solid var(--hp-line);box-shadow:0 4px 16px rgba(0,0,0,.5);transition:opacity .3s}
.gl-tag b{width:20px;height:20px;border-radius:50%;display:grid;place-items:center;font:600 11.5px/1 var(--hp-font);color:#fff;background:var(--mc,rgba(var(--a-rgb),1))}
.st2{padding:clamp(16px,3cqw,30px);box-sizing:border-box;min-height:100%}
.st2 h2{margin:0 0 clamp(14px,2.5cqh,24px)}
.st2-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:clamp(14px,2.4cqw,28px)}
.st2-grid>div{position:relative;display:grid;align-content:start;gap:4px;padding:14px 0 0;border-top:.5px solid rgba(var(--c-rgb),.45);animation:in .5s calc(var(--i)*.08s) both;min-width:0}
.st2-grid>div::before{content:'';position:absolute;left:0;top:-1px;width:28px;height:2px;background:rgba(var(--c-rgb),1)}
.st2-l{font:500 13px/1.35 var(--hp-font);color:var(--hp-dim);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.st2-v{display:flex;align-items:baseline;gap:8px;min-width:0}
.st2-v b{font:300 clamp(36px,5.2cqw,54px)/1.05 var(--hp-font);letter-spacing:-.02em;color:var(--hp-hi);font-variant-numeric:tabular-nums;white-space:nowrap}
.st2-v em{font:500 15px/1.2 var(--hp-font);font-style:normal;color:var(--hp-dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.st2-d{font:600 13px/1.3 var(--hp-font);font-variant-numeric:tabular-nums}
.st2-d.up{color:#5fe3a1}.st2-d.dn{color:#ff8a8a}
.st2 svg{display:block;width:100%;height:40px;margin-top:8px;overflow:visible}
.st2 svg path.l{fill:none;stroke:rgba(var(--c2-rgb),.95);stroke-width:1.5;vector-effect:non-scaling-stroke;stroke-linejoin:round;stroke-dasharray:400;stroke-dashoffset:400;animation:draw 1.6s .3s forwards}
.st2 svg path.a{fill:rgba(var(--c-rgb),.12)}
@container (max-width:520px){.st2-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:20px 16px}.st2-v{flex-wrap:wrap;row-gap:0}.st2-v b{font-size:34px}}`;
  document.head.append(st);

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
      const numbered = pts.length > 1 && pts.length <= 20;
      pts.forEach((p, i) => {
        const v = Math.max(0, Math.min(10, num(p.value) ?? 3)), s = Math.round(26 + v * 4), col = p.color || '';
        const lbl = p.label ? String(p.label).slice(0, 34) : '';
        const html = `<div class="mk2${p.pulse === false ? '' : ' pulse'}" style="--s:${s}px;--d:${(i % 7) * .23}s;${col ? `--mc:${esc(col)}` : ''}"><i></i><i></i><b>${numbered ? i + 1 : ''}</b>${lbl ? `<span data-r="${(10 - v) * 100 + i}">${esc(lbl)}</span>` : ''}</div>`;
        const m = L.marker([+p.lat, +p.lon], { icon: L.divIcon({ className: 'mkw', html, iconSize: [s, s], iconAnchor: [s / 2, s / 2] }), riseOnHover: true, zIndexOffset: Math.round(v * 100) + (pts.length - i) });
        if (p.info || p.label) m.bindPopup(`<b>${esc(p.label || '')}</b>${p.info ? `<br>${esc(p.info).replace(/\n/g, '<br>')}` : ''}`);
        m.addTo(layer);
      });
      (data.lines || []).forEach(l => L.polyline([l.from, l.to], { color: css('--c2') || '#9ff', weight: 2, opacity: .8, dashArray: '6 8', className: 'flow' }).addTo(layer));
      const key = numbered && pts.some(p => p.label) ? `<ol>${pts.slice(0, 6).map((p, i) => `<li style="${p.color ? `--mc:${esc(p.color)}` : ''}"><b>${i + 1}</b><span>${esc(p.label || '')}</span></li>`).join('')}${pts.length > 6 ? `<li><b style="background:none;color:var(--hp-dim)">+</b><span style="color:var(--hp-dim)">${pts.length - 6} more on the map</span></li>` : ''}</ol>` : '';
      info.innerHTML = key + (data.legend ? `<div class="lg">${data.legend.map(x => `<span><i style="background:${esc(x.color)}"></i>${esc(x.label)}</span>`).join('')}</div>` : '') + (data.summary ? `<em>${esc(data.summary)}</em>` : '');
      info.classList.add('hp-plate');
      info.hidden = !info.innerHTML;
      if (!data.center && pts.length) {
        if (pts.length === 1) map.flyTo([pts[0].lat, pts[0].lon], data.zoom || 9, { duration: 2.2 });
        else map.flyToBounds(L.latLngBounds(pts.map(p => [p.lat, p.lon])), { duration: 2.2, maxZoom: data.zoom || 8, paddingTopLeft: [50, 60], paddingBottomRight: [50, (info.hidden ? 0 : info.offsetHeight) + 50] });
      }
      return pts;
    };
    setTimeout(() => {
      map.invalidateSize(); const pts = draw(d); setTimeout(declutter, 50);
      // tour: fly to the most important points in turn, opening their info
      if (d.tour && pts.length > 1) {
        const top = [...pts].sort((a, b) => (b.value || 0) - (a.value || 0)).slice(0, Math.min(5, +d.tour || 3)); let k = 0, tm;
        const hop = () => { if (!map._loaded || k >= top.length) { if (k >= top.length) map.flyToBounds(L.latLngBounds(pts.map(p => [p.lat, p.lon])).pad(.15), { duration: 2 }); return } const p = top[k++]; map.flyTo([p.lat, p.lon], 6, { duration: 2.4 }); UI.caption(p.label + (p.info ? ' · ' + String(p.info).split('\n')[0] : '')); tm = setTimeout(hop, 4200) };
        tm = setTimeout(hop, 2600); h.cleanup.push(() => clearTimeout(tm)); map.on('mousedown touchstart', () => clearTimeout(tm));
      }
    }, 450);
    // hide marker labels that would overlap a stronger one or the key plate; the numbered key still names them
    const declutter = () => {
      const taken = [...box.querySelectorAll('.mk2 b')].map(e => e.getBoundingClientRect()); if (!info.hidden) taken.push(info.getBoundingClientRect());
      [...box.querySelectorAll('.mk2 span')].map(el => (el.classList.remove('off'), el)).sort((a, b) => a.dataset.r - b.dataset.r).forEach(el => {
        const r = el.getBoundingClientRect(), bx = box.getBoundingClientRect();
        const hit = r.left < bx.left + 4 || r.right > bx.right - 4 || r.top < bx.top + 4 || taken.some(o => r.left < o.right + 4 && r.right > o.left - 4 && r.top < o.bottom + 3 && r.bottom > o.top - 3);
        if (hit) el.classList.add('off'); else taken.push(r);
      });
    };
    map.on('moveend zoomend', declutter); const ro2 = new ResizeObserver(() => setTimeout(declutter, 60)); ro2.observe(box); h.cleanup.push(() => ro2.disconnect());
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
      .htmlElementsData(pts.filter(p => p.label).slice(0, 12)).htmlLat('lat').htmlLng('lon').htmlAltitude(p => .03 + (num(p.value) || 1) * .02)
      .htmlElement(p => { const el = document.createElement('div'), n = pts.filter(q => q.label).indexOf(p) + 1; el.className = 'gl-pin'; el.innerHTML = `<div class="gl-tag" data-n="${n}"${p.color ? ` style="--mc:${esc(p.color)}"` : ''}><b>${n}</b>${esc(String(p.label).slice(0, 28))}</div>`; return el });
    if (typeof g.htmlElementVisibilityModifier === 'function') g.htmlElementVisibilityModifier((el, vis) => { el.dataset.vis = vis ? 1 : 0 });
    // keep tags apart: the earlier (more important) tag wins, overlapping ones fade out
    const sep = setInterval(() => {
      const taken = [], bx = box.getBoundingClientRect();
      [...box.querySelectorAll('.gl-tag')].sort((a, b) => a.dataset.n - b.dataset.n).forEach(el => {
        el.style.marginLeft = '0px'; let r = el.getBoundingClientRect();
        const dx = r.left < bx.left + 6 ? bx.left + 6 - r.left : r.right > bx.right - 6 ? bx.right - 6 - r.right : 0; // nudge inside the panel
        if (dx) { el.style.marginLeft = dx + 'px'; r = el.getBoundingClientRect() }
        const hit = el.parentNode.dataset.vis === '0' || Math.abs(dx) > r.width * .8 || r.top < bx.top + 2 || r.bottom > bx.bottom - 2 || taken.some(o => r.left < o.right + 4 && r.right > o.left - 4 && r.top < o.bottom + 2 && r.bottom > o.top - 2);
        el.style.opacity = hit ? 0 : 1; if (!hit) taken.push(r);
      });
    }, 250);
    h.cleanup.push(() => clearInterval(sep));
    g.controls().autoRotate = !d.focus; g.controls().autoRotateSpeed = .5;
    const ro = new ResizeObserver(() => g.width(box.clientWidth).height(box.clientHeight)); ro.observe(box);
    h.cleanup.push(() => { ro.disconnect(); g.pauseAnimation(); g._destructor && g._destructor() });
    // a tall phone panel needs the camera further out so the whole globe (and its tags) stay in view
    const tall = () => Math.max(1, box.clientHeight / Math.max(1, box.clientWidth) * .8);
    g.pointOfView({ lat: 20, lng: 0, altitude: 3.2 }); setTimeout(() => g.pointOfView(d.focus ? { lat: d.focus[0], lng: d.focus[1], altitude: 1.3 * tall() } : { altitude: 2.2 * tall() }, 2200), 100);
    const named = pts.filter(p => p.label).slice(0, 12);
    if (named.length > 1) {
      const k = document.createElement('div'); k.className = 'mapinfo hp-plate';
      k.innerHTML = `<ol>${named.slice(0, 6).map((p, i) => `<li style="${p.color ? `--mc:${esc(p.color)}` : ''}"><b>${i + 1}</b><span>${esc(String(p.label).slice(0, 40))}</span></li>`).join('')}</ol>${d.summary ? `<em>${esc(d.summary)}</em>` : ''}`;
      b.append(k);
    }
    h.globe = g;
  });

  /* ---------- stats ---------- */
  UI.registerPanel('stats', (b, d) => {
    b.innerHTML = `<div class="st2">${d.title ? `<h2 class="hp-title hp-own-title">${esc(d.title)}</h2>` : ''}<div class="st2-grid">${(d.items || []).map((x, i) => {
      const sp = (x.spark || []).map(Number).filter(Number.isFinite); let path = '';
      if (sp.length > 1) { const mn = Math.min(...sp), mx = Math.max(...sp); path = sp.map((v, k) => `${k ? 'L' : 'M'}${(k / (sp.length - 1) * 100).toFixed(1)},${(36 - (v - mn) / (mx - mn || 1) * 32).toFixed(1)}`).join('') }
      const dl = num(x.delta);
      return `<div style="--i:${i}"><span class="st2-l">${esc(x.label)}</span><div class="st2-v"><b data-v="${esc(x.value)}">${esc(x.value)}</b>${x.unit ? `<em>${esc(x.unit)}</em>` : ''}</div>${dl != null ? `<span class="st2-d ${dl >= 0 ? 'up' : 'dn'}">${dl >= 0 ? '▲' : '▼'} ${Math.abs(dl)}%</span>` : ''}${path ? `<svg viewBox="0 0 100 40" preserveAspectRatio="none"><path class="a" d="${path}L100,40L0,40Z"/><path class="l" d="${path}"/></svg>` : ''}</div>`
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
