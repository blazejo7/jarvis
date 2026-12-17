// Trip panel ('trip'): a dotted hologram globe turning gently with a great-circle arc from where he is to the
// destination and a plane gliding along it, the countdown ticking in big thin digits, the weather for the travel
// days as hairline icons, and tiles for time difference, currency, plug and driving side that count up, plus
// packing hints. Narrow layouts stack. Voice while open: "what's the weather there", "what should I pack",
// "how long until I go", "what time is it there", "how much is a pound there".
(() => {
  const J = window.J, UI = window.JarvisUI, EV = window.EV; if (!J || !UI || !EV) return;
  const esc = EV.esc;
  const css = document.createElement('style');
  css.textContent = `
.tp-grid{flex:1 1 auto;min-height:0;display:grid;grid-template-columns:minmax(0,46%) minmax(0,1fr);gap:0 5%;align-items:center}
.tp-globe{position:relative;width:100%;aspect-ratio:1;max-height:100%;justify-self:center;-webkit-mask:radial-gradient(circle closest-side,#000 82%,transparent 100%);mask:radial-gradient(circle closest-side,#000 82%,transparent 100%)}
.tp-globe canvas{position:absolute;inset:0;width:100%;height:100%}
.tp-right{display:flex;flex-direction:column;gap:16px;min-width:0}
.tp-cd{display:flex;gap:clamp(10px,2.2vw,26px);align-items:flex-end}
.tp-u{display:flex;flex-direction:column;align-items:center;animation:evin .6s both;animation-delay:calc(var(--i)*.08s)}
.tp-u b{font:200 clamp(38px,6.4vw,74px)/1 var(--evf);color:#fff;text-shadow:0 0 22px rgba(var(--c-rgb),.9);font-variant-numeric:tabular-nums;display:inline-block}
.tp-u b.tk{animation:tptick .45s cubic-bezier(.2,.8,.2,1)}
.tp-u small{font:400 9px var(--evf);letter-spacing:.26em;text-transform:uppercase;color:rgba(var(--c-rgb),1);margin-top:6px}
.tp-sep{font:200 clamp(30px,5vw,56px)/1 var(--evf);color:rgba(var(--c-rgb),.5);padding-bottom:18px;animation:evpulse 1s infinite}
.tp-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:12px 18px}
.tp-t{padding-top:8px;border-top:.5px solid rgba(var(--c-rgb),.3);animation:evin .6s both;animation-delay:calc(var(--i)*.09s + .4s);min-width:0}
.tp-t .ev-k{font-size:9px}
.tp-t b{display:block;font:200 24px/1.15 var(--evf);color:#fff;text-shadow:0 0 12px rgba(var(--c-rgb),.7);margin-top:4px;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tp-t small{display:block;font:300 11px/1.3 var(--evf);color:rgba(var(--c2-rgb),.7);margin-top:2px}
.tp-t .warn{color:rgba(var(--a-rgb),1)}
.tp-wx{display:flex;gap:2px;justify-content:space-between;flex:0 0 auto;padding-top:10px;border-top:.5px solid rgba(var(--c-rgb),.2)}
.tp-d{flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;gap:3px;animation:evin .6s both;animation-delay:calc(var(--i)*.07s + .6s)}
.tp-d small{font:400 9px var(--evf);letter-spacing:.2em;text-transform:uppercase;color:rgba(var(--c-rgb),1)}
.tp-d svg{width:34px;height:34px;overflow:visible}
.tp-d b{font:300 15px var(--evf);color:#fff}.tp-d i{font:300 12px var(--evf);font-style:normal;color:rgba(var(--c2-rgb),.6)}
.tp-pk{display:flex;flex-wrap:wrap;gap:6px 16px;font:300 13px var(--evf);color:rgba(var(--c2-rgb),.9)}
.tp-pk span{animation:evin .5s both;animation-delay:calc(var(--i)*.06s + .9s)}.tp-pk span:before{content:'';display:inline-block;width:4px;height:4px;border-radius:50%;background:rgba(var(--c-rgb),1);box-shadow:0 0 6px rgba(var(--c-rgb),1);margin:0 7px 2px 0}
.tp-wxk{display:flex;justify-content:space-between;align-items:baseline}
.tp-narrow .tp-grid{display:flex;flex-direction:column;gap:14px;align-items:stretch;flex:0 0 auto}
.tp-narrow .tp-globe{width:min(64vw,240px);height:min(64vw,240px);flex:0 0 auto;align-self:center}
.tp-narrow .tp-cd{justify-content:center}
.tp-narrow .tp-tiles{grid-template-columns:1fr 1fr 1fr;gap:10px 12px}.tp-narrow .tp-t b{font-size:19px}.tp-narrow .tp-u b{font-size:44px}
.tp-narrow .tp-wx{overflow:auto;scrollbar-width:none}.tp-narrow .tp-d{min-width:46px}
@keyframes tptick{from{transform:translateY(-35%);opacity:0;filter:blur(3px)}}`;
  document.head.append(css);

  /* ---------- land mask for the dotted globe (Natural Earth 110m, loaded once) ---------- */
  let landP = null;
  const LAND = 'https://cdn.jsdelivr.net/gh/nvkelso/natural-earth-vector@master/geojson/ne_110m_land.geojson';
  function landDots() {
    return landP ||= (async () => {
      let mask = null;
      try {
        const g = await (await fetch(LAND)).json();
        const W = 720, H = 360, c = document.createElement('canvas'); c.width = W; c.height = H;
        const x = c.getContext('2d'); x.fillStyle = '#fff';
        for (const f of g.features || []) {
          const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [];
          for (const p of polys) { x.beginPath(); for (const ring of p) ring.forEach(([lo, la], i) => x[i ? 'lineTo' : 'moveTo']((lo + 180) / 360 * W, (90 - la) / 180 * H)); x.fill('evenodd') }
        }
        const px = x.getImageData(0, 0, W, H).data; mask = (la, lo) => px[(Math.min(H - 1, Math.floor((90 - la) / 180 * H)) * W + Math.min(W - 1, Math.floor((lo + 180) / 360 * W))) * 4 + 3] > 100;
      } catch { landP = null }
      const pts = [], step = 2.1;
      for (let la = -82; la <= 84; la += step) {
        const dl = step / Math.max(.15, Math.cos(la * Math.PI / 180));
        for (let lo = -180; lo < 180; lo += dl) if (!mask || mask(la, lo)) pts.push(vec(la, lo));
      }
      return { pts, land: !!mask };
    })();
  }
  const R = Math.PI / 180;
  const vec = (la, lo) => [Math.cos(la * R) * Math.cos(lo * R), Math.cos(la * R) * Math.sin(lo * R), Math.sin(la * R)];
  const toLL = v => [Math.asin(Math.max(-1, Math.min(1, v[2]))) / R, Math.atan2(v[1], v[0]) / R];
  function slerp(a, b, t) {
    const d = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))); if (d < 1e-6) return a;
    const s = Math.sin(d), k1 = Math.sin((1 - t) * d) / s, k2 = Math.sin(t * d) / s;
    return [a[0] * k1 + b[0] * k2, a[1] * k1 + b[1] * k2, a[2] * k1 + b[2] * k2];
  }

  function globe(canvas, d, h) {
    const ctx = canvas.getContext('2d'), C = EV.rgb('--c-rgb'), A = EV.rgb('--a-rgb');
    const to = d.to ? vec(d.to.lat, d.to.lon) : null, from = d.from ? vec(d.from.lat, d.from.lon) : null;
    const mid = to && from ? slerp(from, to, .5) : to || from || vec(20, 0);
    const [la0, lo0] = toLL(mid);
    const ang = to && from ? Math.acos(Math.max(-1, Math.min(1, from[0] * to[0] + from[1] * to[1] + from[2] * to[2]))) : 0;
    const lift = .06 + ang / Math.PI * .22;
    let dots = null, raf = 0, t0 = performance.now();
    landDots().then(x => { dots = x });
    const draw = now => {
      if (!canvas.isConnected) return;
      const dpr = Math.min(2, devicePixelRatio || 1), CW = canvas.clientWidth, CH = canvas.clientHeight, S = Math.min(CW, CH); if (!S) { raf = requestAnimationFrame(draw); return }
      if (canvas.width !== Math.round(CW * dpr) || canvas.height !== Math.round(CH * dpr)) { canvas.width = Math.round(CW * dpr); canvas.height = Math.round(CH * dpr) }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, CW, CH);
      const el = (now - t0) / 1000, rad = S * .4, cx = CW / 2, cy = CH / 2;
      const lo = lo0 + Math.sin(el / 7) * 9, la = la0 * .85;
      const sl = Math.sin(la * R), cl = Math.cos(la * R);
      const P = (v, s = 1) => { // v: unit vector -> screen + depth
        const [pla, plo] = toLL(v), cpl = Math.cos(pla * R), dl = (plo - lo) * R;
        const x = cpl * Math.sin(dl), y = cl * Math.sin(pla * R) - sl * cpl * Math.cos(dl), z = sl * Math.sin(pla * R) + cl * cpl * Math.cos(dl);
        return [cx + x * rad * s, cy - y * rad * s, z];
      };
      const intro = Math.min(1, el / 1.2);
      // rim glow + graticule ring
      const g = ctx.createRadialGradient(cx, cy, rad * .7, cx, cy, rad * 1.12); g.addColorStop(0, `rgba(${C},0)`); g.addColorStop(.88, `rgba(${C},.16)`); g.addColorStop(1, `rgba(${C},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, rad * 1.12, 0, 7); ctx.fill();
      ctx.strokeStyle = `rgba(${C},.35)`; ctx.lineWidth = .5; ctx.beginPath(); ctx.arc(cx, cy, rad, 0, 7); ctx.stroke();
      if (dots) for (const v of dots.pts) {
        const [x, y, z] = P(v); if (z <= 0) continue;
        ctx.fillStyle = `rgba(${C},${((dots.land ? .25 : .08) + z * (dots.land ? .6 : .2)) * intro})`; const r = .6 + z * .9; ctx.fillRect(x - r / 2, y - r / 2, r, r);
      }
      // the route
      const N = 90, pts = [];
      if (to && from) for (let i = 0; i <= N; i++) { const t = i / N; pts.push(P(slerp(from, to, t), 1 + lift * Math.sin(Math.PI * t))) }
      // Bow the flight path upwards on screen so it reads as an arc even where it crosses the middle of the globe.
      if (pts.length) { const [ax, ay] = pts[0], [bx, by] = pts[N], len = Math.hypot(bx - ax, by - ay) || 1; let nx = -(by - ay) / len, ny = (bx - ax) / len; if (ny > 0) { nx = -nx; ny = -ny } pts.forEach((p, i) => { const k = Math.sin(Math.PI * i / N) * len * .16; p[0] += nx * k; p[1] += ny * k }) }
      const drawn = Math.min(1, Math.max(0, (el - .4) / 1.6));
      if (pts.length) {
        ctx.lineWidth = 1; ctx.strokeStyle = `rgba(${C},.35)`; ctx.setLineDash([2, 4]); ctx.beginPath(); pts.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](p[0], p[1])); ctx.stroke(); ctx.setLineDash([]);
        const k = Math.round(N * drawn); ctx.lineWidth = 1.6; ctx.strokeStyle = `rgba(${A},1)`; ctx.shadowColor = `rgba(${A},1)`; ctx.shadowBlur = 8;
        ctx.beginPath(); for (let i = 0; i <= k; i++) ctx[i ? 'lineTo' : 'moveTo'](pts[i][0], pts[i][1]); ctx.stroke(); ctx.shadowBlur = 0;
      }
      // pins with labels
      const pin = (v, label, col, pulse) => {
        if (!v) return; const [x, y, z] = P(v); if (z <= 0) return;
        if (pulse) { const p = (el % 2) / 2; ctx.strokeStyle = `rgba(${col},${1 - p})`; ctx.lineWidth = .8; ctx.beginPath(); ctx.arc(x, y, 4 + p * 16, 0, 7); ctx.stroke() }
        ctx.fillStyle = '#fff'; ctx.shadowColor = `rgba(${col},1)`; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
        if (label) { ctx.font = '400 10px Inter,system-ui,sans-serif'; ctx.textAlign = x > cx + rad * .55 ? 'right' : x < cx - rad * .55 ? 'left' : 'center'; ctx.fillStyle = `rgba(${col},1)`; ctx.fillText(label.toUpperCase().split('').join(String.fromCharCode(8202)), x, y + (y > cy ? 18 : -10)) }
      };
      pin(from, d.from?.name || 'You', C, false); pin(to, d.to?.name || d.destination, A, true);
      // the plane, gliding along the arc on a loop once the line is drawn
      if (pts.length && drawn >= 1) {
        const t = ((el - 2) % 6) / 6, e = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2, i = Math.min(N - 1, Math.floor(e * N));
        const [x, y] = pts[i], [x2, y2] = pts[i + 1], a = Math.atan2(y2 - y, x2 - x);
        ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = '#fff'; ctx.shadowColor = `rgba(${C},1)`; ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-5, -5); ctx.lineTo(-2, 0); ctx.lineTo(-5, 5); ctx.closePath(); ctx.fill(); ctx.restore();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    h.cleanup.push(() => cancelAnimationFrame(raf));
  }

  /* ---------- weather icons (hairline) ---------- */
  const ICON = {
    sun: '<circle cx="17" cy="17" r="6"/>' + [0, 45, 90, 135, 180, 225, 270, 315].map(a => `<line x1="17" y1="5" x2="17" y2="8" transform="rotate(${a} 17 17)"/>`).join(''),
    cloud: '<path d="M9 25h15a5 5 0 0 0 0-10 7 7 0 0 0-13.5 1.5A4.3 4.3 0 0 0 9 25z"/>',
    partly: '<circle cx="12" cy="12" r="4.5"/><path d="M11 27h14a4.5 4.5 0 0 0 0-9 6.5 6.5 0 0 0-12.4 1.4A3.9 3.9 0 0 0 11 27z"/>',
    rain: '<path d="M9 20h15a5 5 0 0 0 0-10 7 7 0 0 0-13.5 1.5A4.3 4.3 0 0 0 9 20z"/><line x1="12" y1="24" x2="10.5" y2="29"/><line x1="17" y1="24" x2="15.5" y2="29"/><line x1="22" y1="24" x2="20.5" y2="29"/>',
    storm: '<path d="M9 20h15a5 5 0 0 0 0-10 7 7 0 0 0-13.5 1.5A4.3 4.3 0 0 0 9 20z"/><path d="M18 21l-3 5h4l-3 5"/>',
    snow: '<path d="M9 20h15a5 5 0 0 0 0-10 7 7 0 0 0-13.5 1.5A4.3 4.3 0 0 0 9 20z"/><circle cx="12" cy="26" r="1"/><circle cx="17" cy="28" r="1"/><circle cx="22" cy="26" r="1"/>',
    fog: '<line x1="7" y1="13" x2="27" y2="13"/><line x1="9" y1="18" x2="25" y2="18"/><line x1="7" y1="23" x2="27" y2="23"/>',
  };
  const icon = k => `<svg viewBox="0 0 34 34" fill="none" stroke="rgba(var(--${k === 'sun' || k === 'storm' ? 'a' : 'c'}-rgb),1)" stroke-width="1" stroke-linecap="round" class="ev-glow">${ICON[k] || ICON.cloud}</svg>`;
  const wd = s => new Date(s + 'T00:00:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short' });
  const dn = s => new Date(s + 'T00:00:00Z').getUTCDate();
  const timeThere = tz => { try { return new Date().toLocaleTimeString('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit' }) } catch { return '' } };

  const flip = r => r && r.rate < 1 ? { from: r.to, to: r.from, rate: 1 / r.rate } : r;
  let cur = null;
  function render(b, d, h) {
    const narrow = !EV.wide(b);
    // Show the rate the readable way round: 1 GBP = 44.05 THB rather than 1 THB = 0.023 GBP.
    const r0 = flip(d.rates?.[0]), r1 = flip(d.rates?.[1]);
    const tiles = [
      d.diff_hours != null && ['Time there', `<span data-cu="${Math.abs(d.diff_hours)}" data-pre="${d.diff_hours > 0 ? '+' : d.diff_hours < 0 ? '−' : ''}" data-suf="h" data-dp="${Number.isInteger(d.diff_hours) ? 0 : 1}">0h</span>`, `${d.diff_hours === 0 ? 'same time' : d.diff_hours > 0 ? 'ahead' : 'behind'} · <span data-clock>${esc(timeThere(d.tz_there))}</span> now`],
      d.currency && ['Currency', r0 ? `<span data-cu="${r0.rate}" data-dp="${r0.rate < 10 ? 3 : r0.rate < 1000 ? 2 : 0}">0</span> <small style="display:inline;font-size:13px">${esc(r0.to)}</small>` : esc(d.currency), r0 ? `per 1 ${esc(r0.from)}${r1 ? ` · 1 ${esc(r1.from)} = ${(+r1.rate).toLocaleString('en-GB', { maximumFractionDigits: r1.rate < 10 ? 3 : 2 })} ${esc(r1.to)}` : ''}` : 'local currency'],
      d.plug && ['Plug', `Type ${esc(d.plug)}`, d.plug_differs ? '<span class="warn">bring an adapter</span>' : 'same as here'],
      d.drive && ['Driving', `On the ${esc(d.drive)}`, ''],
      d.flight && ['Flight', esc(d.flight), esc(d.depart_nice) + (d.depart_time ? ' · ' + esc(d.depart_time) : '')],
      d.away_days != null && ['Away', `<span data-cu="${d.away_days}">0</span> days`, d.return_nice ? 'back ' + esc(d.return_nice) : ''],
    ].filter(Boolean);
    const wx = d.weather || [];
    const cd = d.status === 'upcoming'
      ? `<div class="tp-cd">${['days', 'hrs', 'min', 'sec'].map((u, i) => `${i ? '<span class="tp-sep">:</span>' : ''}<div class="tp-u" style="--i:${i}"><b data-u="${u}">–</b><small>${u}</small></div>`).join('')}</div>`
      : `<div class="ev-big">${d.status === 'on' ? 'You\'re there' : 'Welcome back'}</div>`;
    b.innerHTML = `<div class="ev${narrow ? ' tp-narrow' : ''}">
      <div><div class="ev-k">Trip · ${esc(d.from?.name || 'here')} → ${esc(d.destination)}${d.country ? ', ' + esc(d.country) : ''}</div>
        <div class="ev-h">${d.status === 'upcoming' ? (d.days_to <= 0 ? 'Flying today' : d.days_to === 1 ? 'Flying tomorrow' : 'Flying ' + esc(d.depart_nice)) : d.status === 'on' ? `In ${esc(d.destination)}${d.return_nice ? ' until ' + esc(d.return_nice) : ''}` : 'Trip over'}</div></div>
      <div class="tp-grid"><div class="tp-globe"><canvas></canvas></div>
        <div class="tp-right">${cd}
          <div class="tp-tiles">${tiles.map(([k, v, s], i) => `<div class="tp-t" style="--i:${i}"><div class="ev-k">${k}</div><b>${v}</b>${s ? `<small>${s}</small>` : ''}</div>`).join('')}</div>
          ${wx.length ? `<div><div class="tp-wxk"><span class="ev-k">Weather in ${esc(d.destination)}</span><span class="ev-foot">${d.typical ? 'typical for these dates' : 'forecast'}</span></div>
            <div class="tp-wx">${wx.map((x, i) => `<div class="tp-d" style="--i:${i}"><small>${wd(x.date)} ${dn(x.date)}</small>${icon(x.icon)}<b>${x.hi}°</b><i>${x.lo}°</i></div>`).join('')}</div></div>` : ''}
          <div><div class="ev-k" style="margin-bottom:6px">Pack${d.packing_list != null ? ` · <span class="ev-acc">${d.packing_list} left on your packing list</span>` : ''}</div>
            <div class="tp-pk">${(d.packing || []).map((p, i) => `<span style="--i:${i}">${esc(p)}</span>`).join('')}</div></div>
        </div></div>
      <div class="ev-foot">Say <b>what's the weather there</b> · <b>what should I pack</b> · <b>what time is it there</b></div></div>`;
    globe(b.querySelector('canvas'), d, h);
    b.querySelectorAll('[data-cu]').forEach(el => EV.countUp(el, +el.dataset.cu, { dp: +(el.dataset.dp || 0), prefix: el.dataset.pre || '', suffix: el.dataset.suf || '', ms: 1400 }));
  }

  UI.registerPanel('trip', (b, d, h) => {
    render(b, d, h);
    let wasWide = EV.wide(b);
    const ro = new ResizeObserver(() => { const w = EV.wide(b); if (w !== wasWide) { wasWide = w; render(b, d, h) } });
    ro.observe(b);
    const last = {};
    const tick = () => {
      if (!b.isConnected) return;
      const ms = Math.max(0, d.depart_at - Date.now()), v = { days: Math.floor(ms / 864e5), hrs: Math.floor(ms / 36e5) % 24, min: Math.floor(ms / 6e4) % 60, sec: Math.floor(ms / 1e3) % 60 };
      for (const [u, n] of Object.entries(v)) {
        const el = b.querySelector(`[data-u="${u}"]`); if (!el) continue; const s = u === 'days' ? String(n) : String(n).padStart(2, '0');
        if (el.textContent !== s) { el.textContent = s; if (last[u] != null) { el.classList.remove('tk'); void el.offsetWidth; el.classList.add('tk') } last[u] = s }
      }
      const c = b.querySelector('[data-clock]'); if (c) c.textContent = timeThere(d.tz_there);
    };
    tick(); const iv = setInterval(tick, 1000);
    // Voice-only: on a phone column it won't all fit, so drift down to the weather and packing, then back up.
    let dir = 1, dt = setTimeout(function go() {
      const el = b.firstElementChild; if (!el?.isConnected) return; const over = el.scrollHeight - el.clientHeight;
      if (over > 8) { el.scrollTo({ top: dir > 0 ? over : 0, behavior: 'smooth' }); dir = -dir }
      dt = setTimeout(go, dir < 0 ? 8000 : 10000);
    }, 5000);
    h.cleanup.push(() => clearTimeout(dt));
    h.cleanup.push(() => { ro.disconnect(); clearInterval(iv); if (cur?.h === h) cur = null });
    cur = { d, h };
  }, { safe: true });

  /* ---------- voice follow-ups while the panel is open ---------- */
  const open = () => !!(cur && document.body.contains(cur.h.body));
  const whenOpen = re => ({ [Symbol.match]: s => open() ? String(s).toLowerCase().match(re) : null });
  const list = xs => xs.length <= 1 ? (xs[0] || '') : xs.slice(0, -1).join(', ') + ' and ' + xs.at(-1);
  // "weather" alone could mean here; it is about the trip when it says there / the trip / the destination.
  J.addIntent({ [Symbol.match]: s => { s = String(s).toLowerCase(); return open() && /\b(weather|temperature|how (?:hot|cold|warm)|rain(?:ing)?|forecast)\b/.test(s) && (/\b(there|trip|holiday)\b/.test(s) || s.includes(cur.d.destination.toLowerCase())) ? [s] : null } }, () => {
    const d = cur.d, w = d.weather || []; cur.h.touch?.();
    if (!w.length) return J.say(`I couldn't get the weather for ${d.destination}.`);
    const wet = w.filter(x => x.icon === 'rain' || x.icon === 'storm');
    const best = w.reduce((a, x) => x.hi > a.hi ? x : a, w[0]);
    return J.say(`${d.typical ? `It's usually` : 'It looks like'} ${d.lo} to ${d.hi} degrees in ${d.destination}${wet.length ? `, with rain on ${wet.length === w.length ? 'most days' : list(wet.slice(0, 3).map(x => wd(x.date)))}` : ', and mostly dry'}. Warmest is ${wd(best.date)} at ${best.hi}.${d.typical ? " It's too far out for a real forecast, so that's from last year." : ''}`);
  });
  J.addIntent(whenOpen(/\b(pack|packing|bring|take with me|need for)\b/), () => {
    const d = cur.d; cur.h.touch?.();
    const p = (d.packing || []).map(x => x.replace(/\s*\(.*\)/, '').toLowerCase());
    return J.say(`I'd bring ${list(p.slice(0, 6))}.${d.packing_list ? ` You've still got ${d.packing_list} thing${d.packing_list === 1 ? '' : 's'} on your packing list.` : ''}`);
  });
  J.addIntent(whenOpen(/\b(how long|how many (?:days|hours)|when do i (?:fly|leave|go)|countdown)\b/), () => { cur.h.touch?.(); return J.say(cur.d.say) });
  J.addIntent(whenOpen(/\bwhat(?:'s| is) the time (?:there|in)|\bwhat time is it (?:there|in)|\btime difference\b/), () => {
    const d = cur.d; cur.h.touch?.();
    return J.say(`It's ${timeThere(d.tz_there)} in ${d.destination}${d.diff_hours ? `, ${Math.abs(d.diff_hours)} hours ${d.diff_hours > 0 ? 'ahead of' : 'behind'} you` : ', same as you'}.`);
  });
  J.addIntent(whenOpen(/\b(currency|exchange rate|money there|how much is (?:a|one) (?:pound|dollar|euro|baht))\b/), () => {
    const d = cur.d, r = flip(d.rates?.[0]); cur.h.touch?.();
    return J.say(r ? `One ${r.from} gets you about ${(+r.rate).toLocaleString('en-GB', { maximumFractionDigits: r.rate < 10 ? 2 : 0 })} ${r.to} there.` : d.currency ? `They use ${d.currency}.` : "I don't know the currency there.");
  });
})();
