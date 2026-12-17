// Outdoors panel ('outdoors', server/everyday/outdoors.js tool best_time_for): when is best for the pool, a run, a
// ride, washing... One day: the hour-by-hour score as a curve drawing in over a heat strip, the best window glowing
// with its label, tiny sun / cloud / rain-drop / moon icons per hour, the AQI line, sunrise and sunset, and a
// pulsing "now". Several days: a heat grid, a row per day, each day's best window ringed and the overall best
// glowing. Voice while open: "what about tomorrow", "and Saturday", "for running instead", "this week",
// "what about in Pai", "how's the air", "will it rain".
(() => {
  const J = window.J, UI = window.JarvisUI, EV = window.EV; if (!J || !UI || !EV) return;
  const esc = EV.esc;
  const tok = () => { try { return localStorage.getItem('jarvis.serverToken') || '' } catch { return '' } };
  const css = document.createElement('style');
  css.textContent = `
.od{gap:8px}
.od-top{display:flex;align-items:flex-end;justify-content:space-between;gap:18px;flex:0 0 auto}
.od-when{font:200 clamp(28px,4.6vw,50px)/1.05 var(--evf);color:#fff;text-shadow:0 0 22px rgba(var(--c-rgb),.85);animation:evin .7s both .1s;letter-spacing:-.005em}
.od-when small{display:block;font:300 13px/1.35 var(--evf);color:rgba(var(--c2-rgb),.85);text-shadow:none;margin-top:6px;max-width:46ch}
.od-score{text-align:right;flex:0 0 auto;animation:evin .7s both .25s}
.od-score b{display:block;font:200 clamp(34px,5vw,54px)/1 var(--evf);color:rgba(var(--a-rgb),1);text-shadow:0 0 18px rgba(var(--a-rgb),.8);font-variant-numeric:tabular-nums}
.od-score span{font:400 9px var(--evf);letter-spacing:.26em;text-transform:uppercase;color:rgba(var(--c2-rgb),.6)}
.od-facts{display:flex;flex-wrap:wrap;gap:6px 20px;flex:0 0 auto}
.od-f{display:flex;align-items:center;gap:7px;font:300 13px var(--evf);color:#fff;animation:evin .6s both;animation-delay:calc(var(--i)*.07s + .35s)}
.od-f svg{width:15px;height:15px;overflow:visible;flex:0 0 auto}
.od-f small{font:400 9px var(--evf);letter-spacing:.2em;text-transform:uppercase;color:rgba(var(--c-rgb),1)}
.od-f.warn{color:rgba(var(--a-rgb),1)}
.od-ch{position:relative;flex:1 1 auto;min-height:150px}
.od-ch>svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.od-ch text{font-family:Inter,system-ui,sans-serif}
.od-cell{animation:odcell .5s both}
.od-now{animation:evpulse 1.4s infinite}
.od-halo{transform-box:fill-box;transform-origin:center;animation:odhalo 2s infinite}
.od-best{animation:odglow 2.6s ease-in-out infinite,evin .8s both 1.3s}
.od-lab{animation:evin .7s both 1.5s}
@keyframes odcell{from{opacity:0}}
@keyframes odhalo{from{transform:scale(.5);opacity:1}to{transform:scale(2.6);opacity:0}}
@keyframes odglow{0%,100%{filter:drop-shadow(0 0 3px rgba(var(--a-rgb),.6))}50%{filter:drop-shadow(0 0 10px rgba(var(--a-rgb),1))}}
.od.narrow .od-top{flex-direction:column;align-items:flex-start;gap:6px}.od.narrow .od-score{text-align:left}
.od-wait{opacity:.45;transition:opacity .3s}`;
  document.head.append(css);

  const C = a => `rgba(var(--c-rgb),${a})`, A = a => `rgba(var(--a-rgb),${a})`, S = a => `rgba(var(--c2-rgb),${a})`;
  const endOf = b => b.end > b.start ? b.end : 24;
  const h12 = hr => `${hr % 12 || 12}${hr < 12 ? 'am' : 'pm'}`;
  const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dname = (d, data) => d.word === 'today' ? 'Today' : d.word === 'tomorrow' ? 'Tmrw' : WD[new Date(d.date + 'T12:00Z').getUTCDay()] + ' ' + +d.date.slice(8);
  const aqiCol = a => a == null ? S(.6) : a <= 50 ? '#5fe3a1' : a <= 100 ? C(1) : A(1);
  const aqiWord = a => a == null ? '' : a <= 50 ? 'clean' : a <= 100 ? 'moderate' : a <= 150 ? 'hazy' : 'unhealthy';

  /* ---------- tiny weather glyphs (centred on 0,0, about 10px) ---------- */
  const g = {
    sun: (o = 1) => `<g opacity="${o}"><circle r="3" fill="${C(1)}"/>${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<line x1="0" y1="-5" x2="0" y2="-6.6" stroke="${C(1)}" stroke-width=".9" stroke-linecap="round" transform="rotate(${a})"/>`).join('')}</g>`,
    moon: (o = 1) => `<path d="M2.6 -3.8A4.4 4.4 0 1 0 3.6 3 3.6 3.6 0 1 1 2.6 -3.8Z" fill="none" stroke="${S(.8)}" stroke-width=".9" opacity="${o}"/>`,
    cloud: (o = 1) => `<path d="M-5 2.6h9.4a2.6 2.6 0 0 0 0-5.2 3.6 3.6 0 0 0-6.9-.8A2.8 2.8 0 0 0-5 2.6Z" fill="none" stroke="${S(.85)}" stroke-width=".9" stroke-linejoin="round" opacity="${o}"/>`,
    drop: (o = 1) => `<path d="M0 -5C2 -2 3.4 -.4 3.4 1.6A3.4 3.4 0 0 1-3.4 1.6C-3.4-.4-2-2 0-5Z" fill="${C(.85)}" opacity="${o}"/>`,
    haze: (o = 1) => `<g stroke="${A(.9)}" stroke-width=".9" stroke-linecap="round" opacity="${o}"><path d="M-5-2.5q2.5-2 5 0t5 0"/><path d="M-5 1q2.5-2 5 0t5 0"/><path d="M-5 4.5q2.5-2 5 0t5 0"/></g>`,
    therm: () => `<g fill="none" stroke="${C(1)}" stroke-width=".9"><path d="M-1.6 2.4V-5a1.6 1.6 0 0 1 3.2 0v7.4a3 3 0 1 1-3.2 0Z"/><circle cy="4.4" r="1.2" fill="${C(1)}"/></g>`,
    wind: () => `<g fill="none" stroke="${C(1)}" stroke-width=".9" stroke-linecap="round"><path d="M-6-2h8a2 2 0 1 0-2-2"/><path d="M-6 1.5h10a2 2 0 1 1-2 2"/></g>`,
  };
  const glyph = h => h.rain >= 30 ? g.drop(.35 + h.rain / 150) : h.day ? (h.cloud < 35 ? g.sun() : h.cloud < 75 ? g.sun(.5) + `<g transform="translate(2 2) scale(.8)">${g.cloud()}</g>` : g.cloud()) : h.cloud < 50 ? g.moon() : g.cloud(.6);
  const icon = (svg, s = 1.1) => `<svg viewBox="-8 -8 16 16"><g transform="scale(${s})">${svg}</g></svg>`;

  // Smooth path through points (Catmull-Rom as cubic Béziers).
  const smooth = p => p.map((q, i) => { if (!i) return `M${q[0].toFixed(1)} ${q[1].toFixed(1)}`; const a = p[i - 2] || p[i - 1], b = p[i - 1], c = q, d = p[i + 1] || q; return `C${(b[0] + (c[0] - a[0]) / 6).toFixed(1)} ${(b[1] + (c[1] - a[1]) / 6).toFixed(1)} ${(c[0] - (d[0] - b[0]) / 6).toFixed(1)} ${(c[1] - (d[1] - b[1]) / 6).toFixed(1)} ${c[0].toFixed(1)} ${c[1].toFixed(1)}` }).join('');

  // What the curve plots: the score, or for "will it rain" the rain chance, for "cool down" the feels-like.
  const metric = d => d.activity === 'rain' ? { v: h => h.rain, lo: 0, hi: 100, unit: '% rain', name: 'Rain chance' } : d.activity === 'cool' ? { v: h => h.feels, lo: null, hi: null, unit: '°', name: 'Feels like' } : { v: h => h.s, lo: 0, hi: 100, unit: '', name: 'Score for ' + (d.label || 'it') };

  /* ---------- one day: curve + strip ---------- */
  function dayView(d, W, H, anim) {
    const hs = d.hours || []; if (!hs.length) return '';
    const narrow = W < 520, M = metric(d), vals = hs.map(M.v);
    const lo = M.lo ?? Math.floor(Math.min(...vals) - 1), hi = M.hi ?? Math.ceil(Math.max(...vals) + 1);
    const top = 50, stripH = 9, axis = 30, ch = Math.max(60, H - top - stripH - axis - 12), cw = W / 24;
    const x = i => (i + .5) * cw, y = v => top + (1 - (v - lo) / ((hi - lo) || 1)) * ch, base = top + ch;
    const pts = hs.map((h, i) => [x(i), y(M.v(h))]);
    const line = smooth(pts), gid = 'od' + Math.random().toString(36).slice(2, 7);
    let s = `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C(.32)}"/><stop offset="1" stop-color="${C(0)}"/></linearGradient>
      <linearGradient id="${gid}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${A(.28)}"/><stop offset="1" stop-color="${A(0)}"/></linearGradient></defs>`;
    // gridlines at 25/50/75 (score) — hairline, faint
    if (M.hi === 100) for (const q of [25, 50, 75]) s += `<line x1="0" x2="${W}" y1="${y(q)}" y2="${y(q)}" stroke="${C(.1)}" stroke-width=".5"/>`;
    // night shading from sunrise/sunset
    const dd = (d.daily || []).find(z => z.date === d.focus);
    const hx = t => t ? (+t.slice(0, 2) + +t.slice(3, 5) / 60) / 24 * W : null, rx = hx(dd?.rise), sx = hx(dd?.set);
    if (rx != null && sx != null) s += `<rect x="0" y="${top}" width="${rx}" height="${ch}" fill="rgba(0,0,0,.28)"/><rect x="${sx}" y="${top}" width="${W - sx}" height="${ch}" fill="rgba(0,0,0,.28)"/><line x1="${rx}" x2="${rx}" y1="${top}" y2="${base}" stroke="${S(.25)}" stroke-width=".5"/><line x1="${sx}" x2="${sx}" y1="${top}" y2="${base}" stroke="${S(.25)}" stroke-width=".5"/>`;
    // best window: band + glowing outline + label
    const b = d.best && d.best.date === d.focus ? d.best : (d.daily || []).find(z => z.date === d.focus)?.best;
    if (b && d.activity !== 'rain') {
      const bx = b.start * cw, bw = (endOf(b) - b.start) * cw;
      s += `<rect x="${bx}" y="${top - 4}" width="${bw}" height="${ch + 4}" fill="url(#${gid}b)" style="animation:evin .8s both 1.2s"/>
        <rect x="${bx}" y="${top - 4}" width="${bw}" height="${ch + 4 + stripH + 6}" fill="none" stroke="${A(.9)}" stroke-width=".6" rx="2" class="od-best"/>`;
      const lx = Math.min(W - 6, Math.max(6, bx + bw / 2)), anc = lx < 60 ? 'start' : lx > W - 60 ? 'end' : 'middle';
      s += `<text x="${lx}" y="${top - 12}" text-anchor="${anc}" class="od-lab" fill="${A(1)}" style="font:500 10px Inter;letter-spacing:.2em">BEST · ${esc(b.when.toUpperCase())}</text>`;
    }
    if (d.activity === 'rain' && d.at) { const i = hs.findIndex(h => h.t === d.at.t); if (i >= 0) s += `<rect x="${i * cw}" y="${top - 4}" width="${cw}" height="${ch + 4}" fill="url(#${gid}b)" stroke="${A(.9)}" stroke-width=".6" class="od-best"/><text x="${x(i)}" y="${top - 12}" text-anchor="middle" class="od-lab" fill="${A(1)}" style="font:500 10px Inter;letter-spacing:.2em">${esc(h12(+d.at.t.slice(11, 13)).toUpperCase())} · ${d.at.rain}%</text>` }
    // rain bars for the rain view, else the score area + line
    if (d.activity === 'rain') hs.forEach((h, i) => { const bh = h.rain / 100 * ch; s += `<rect x="${x(i) - cw * .28}" y="${base - bh}" width="${cw * .56}" height="${bh}" fill="${C(.18 + h.rain / 160)}" rx="1" class="od-cell" style="animation-delay:${anim ? .3 + i * .03 : 0}s"/>` });
    s += `<path d="${line}L${x(hs.length - 1)} ${base}L${x(0)} ${base}Z" fill="url(#${gid})" style="animation:evin 1.2s both ${anim ? .6 : 0}s"/>
      <path d="${line}" fill="none" stroke="${C(1)}" stroke-width="1.6" class="${anim ? 'ev-draw ' : ''}ev-glow" pathLength="2000" style="--len:2000"/>`;
    // AQI line (0..200 on the same height), dashed, labelled at its right end
    const aq = hs.map((h, i) => h.aqi != null ? [x(i), top + (1 - Math.min(200, h.aqi) / 200) * ch] : null).filter(Boolean);
    if (aq.length > 3 && d.activity !== 'cool') {
      const last = hs.filter(h => h.aqi != null).at(-1);
      s += `<path d="${smooth(aq)}" fill="none" stroke="${aqiCol(Math.max(...hs.map(h => h.aqi || 0)))}" stroke-width=".8" stroke-dasharray="3 4" opacity=".8" style="animation:evin 1s both ${anim ? 1.4 : 0}s"/>
        <text x="${aq.at(-1)[0] - 2}" y="${aq.at(-1)[1] - 6}" text-anchor="end" fill="${aqiCol(last.aqi)}" style="font:400 9px Inter;letter-spacing:.16em;animation:evin .6s both ${anim ? 1.8 : 0}s">AQI ${last.aqi}</text>`;
    }
    // heat strip
    hs.forEach((h, i) => { const k = h.s / 100, hr = +h.t.slice(11, 13), inB = b && d.activity !== 'rain' && hr >= b.start && hr < endOf(b); s += `<rect x="${i * cw + .5}" y="${base + 6}" width="${cw - 1}" height="${stripH}" rx="1.5" fill="${inB ? A(.35 + k * .65) : C(.06 + k * .8)}" class="od-cell" style="animation-delay:${anim ? .2 + i * .035 : 0}s"/>` });
    // glyphs + temps
    const every = narrow ? 3 : W < 800 ? 2 : 1;
    hs.forEach((h, i) => { if (i % every) return; s += `<g transform="translate(${x(i)} ${top - 38})" class="od-cell" style="animation-delay:${anim ? .5 + i * .03 : 0}s">${glyph(h)}</g>` });
    hs.forEach((h, i) => { if (i % 3) return; s += `<text x="${x(i)}" y="${base + stripH + 20}" text-anchor="middle" fill="${S(.75)}" style="font:300 10px Inter">${h.temp}°</text>` });
    // hour axis
    for (const hr of [0, 6, 12, 18]) s += `<text x="${hr * cw + 1}" y="${base + stripH + 34}" fill="${C(1)}" style="font:400 9px Inter;letter-spacing:.18em">${hr === 0 ? '12AM' : hr === 12 ? 'MIDDAY' : h12(hr).toUpperCase()}</text>`;
    if (rx != null && !narrow) s += `<text x="${rx}" y="${base - 4}" text-anchor="middle" fill="${S(.6)}" style="font:400 8.5px Inter;letter-spacing:.12em">↑ ${esc(dd.rise)}</text>`;
    if (sx != null && !narrow) s += `<text x="${sx}" y="${base - 4}" text-anchor="middle" fill="${S(.6)}" style="font:400 8.5px Inter;letter-spacing:.12em">↓ ${esc(dd.set)}</text>`;
    // now
    if (d.focus === d.today) {
      const nd = new Date(), nowF = +String(d.now).slice(11, 13) + nd.getMinutes() / 60, nx = nowF / 24 * W, i = Math.min(hs.length - 1, Math.floor(nowF)), f = nowF - Math.floor(nowF);
      const ny = y(M.v(hs[i]) * (1 - f) + M.v(hs[Math.min(hs.length - 1, i + 1)]) * f);
      s += `<line x1="${nx}" x2="${nx}" y1="${top}" y2="${base + stripH + 6}" stroke="#fff" stroke-width=".5" stroke-dasharray="2 3" opacity=".7"/>
        <circle cx="${nx}" cy="${ny}" r="4" fill="none" stroke="#fff" class="od-halo"/><circle cx="${nx}" cy="${ny}" r="3.2" fill="#fff" class="od-now"/>
        <text x="${nx + 6}" y="${top + 10}" fill="#fff" style="font:500 9px Inter;letter-spacing:.2em">NOW</text>`;
    }
    if (!narrow) s += `<text x="${W}" y="${base + stripH + 34}" text-anchor="end" fill="${S(.5)}" style="font:400 8.5px Inter;letter-spacing:.18em">${esc(M.name.toUpperCase())}</text>`;
    return s;
  }

  /* ---------- several days: heat grid ---------- */
  function weekView(d, W, H, anim) {
    const days = (d.daily || []).slice(0, Math.max(1, d.days || 7)), byDay = {};
    for (const h of d.hours || []) (byDay[h.t.slice(0, 10)] ||= []).push(h);
    const narrow = W < 520, lw = narrow ? 72 : 84, rw = narrow ? 0 : 108, top = 30, gw = W - lw - rw, cw = gw / 24;
    const rh = Math.max(14, Math.min(40, (H - top - 18) / days.length)), gap = Math.min(6, rh * .22);
    let s = '';
    for (const hr of [0, 6, 12, 18]) s += `<text x="${lw + hr * cw}" y="${top - 12}" fill="${C(1)}" style="font:400 9px Inter;letter-spacing:.18em">${hr === 0 ? '12AM' : hr === 12 ? 'MIDDAY' : h12(hr).toUpperCase()}</text><line x1="${lw + hr * cw}" x2="${lw + hr * cw}" y1="${top - 6}" y2="${top + days.length * rh}" stroke="${C(.12)}" stroke-width=".5"/>`;
    const B = d.best;
    days.forEach((dd, r) => {
      const y0 = top + r * rh, hs = byDay[dd.date] || [], ry = y0 + gap / 2, ch = rh - gap;
      const ic = dd.aqi > 120 ? g.haze() : dd.rain >= 50 ? g.drop(.9) : dd.rain >= 25 ? g.cloud() : g.sun();
      s += `<g class="od-cell" style="animation-delay:${anim ? r * .08 : 0}s"><text x="0" y="${ry + ch / 2 + (narrow || ch < 26 ? 4 : 0)}" fill="${dd.word === 'today' ? '#fff' : S(.9)}" style="font:${dd.word === 'today' ? 600 : 400} 12px Inter">${esc(dname(dd, d))}</text>
        ${narrow || ch < 26 ? '' : `<text x="0" y="${ry + ch / 2 + 12}" fill="${S(.55)}" style="font:300 10px Inter">${dd.max ?? ''}° / ${dd.min ?? ''}°</text>`}
        <g transform="translate(${lw - 12} ${ry + ch / 2})">${ic}</g></g>`;
      hs.forEach(h => { const i = +h.t.slice(11, 13), k = h.s / 100, past = h.t < String(d.now).slice(0, 13); s += `<rect x="${lw + i * cw + .5}" y="${ry}" width="${cw - 1}" height="${ch}" rx="1.5" fill="${C(past ? .03 + k * .12 : .05 + k * .82)}" class="od-cell" style="animation-delay:${anim ? .15 + r * .08 + i * .012 : 0}s"/>` });
      if (dd.best) {
        const isB = B && B.date === dd.date, bx = lw + dd.best.start * cw, bw = (endOf(dd.best) - dd.best.start) * cw;
        s += `<rect x="${bx - 1}" y="${ry - 1.5}" width="${bw + 2}" height="${ch + 3}" rx="3" fill="${isB ? A(.18) : 'none'}" stroke="${isB ? A(1) : C(.7)}" stroke-width="${isB ? .9 : .5}" class="${isB ? 'od-best' : 'od-cell'}" style="${isB ? '' : `animation-delay:${anim ? 1 + r * .06 : 0}s`}"/>`;
        if (isB) s += `<text x="${Math.min(lw + gw - 4, Math.max(lw + 4, bx + bw / 2))}" y="${ry - 5}" text-anchor="middle" class="od-lab" fill="${A(1)}" style="font:500 9px Inter;letter-spacing:.2em">BEST</text>`;
        if (rw) s += `<text x="${W}" y="${ry + ch / 2 + 4}" text-anchor="end" fill="${isB ? A(1) : S(.8)}" class="od-cell" style="font:${isB ? 500 : 300} 11px Inter;animation-delay:${anim ? .9 + r * .06 : 0}s">${esc(dd.best.when)} · ${dd.best.score}</text>`;
      }
      if (dd.date === d.today) {
        const nd = new Date(), nx = lw + (+String(d.now).slice(11, 13) + nd.getMinutes() / 60) / 24 * gw;
        s += `<line x1="${nx}" x2="${nx}" y1="${ry - 3}" y2="${ry + ch + 3}" stroke="#fff" stroke-width="1"/><circle cx="${nx}" cy="${ry - 4}" r="3" fill="#fff" class="od-now"/><circle cx="${nx}" cy="${ry - 4}" r="3" fill="none" stroke="#fff" class="od-halo"/>`;
      }
    });
    return s;
  }

  const facts = d => {
    const b = d.best, out = [];
    if (d.activity === 'rain' && d.at) out.push([g.drop(), `${d.at.rain}%`, 'rain at ' + h12(+d.at.t.slice(11, 13)), d.at.rain >= 45], [g.therm(), `${d.at.temp}°`, 'then']);
    else if (b) {
      out.push([g.therm(), `${b.temp}°`, b.feels > b.temp + 2 ? `feels ${b.feels}°` : 'temp']);
      out.push([g.drop(), `${b.rain}%`, 'rain', b.rain >= 40]);
      if (b.aqi != null) out.push([g.haze(), `${b.aqi}`, 'AQI ' + aqiWord(b.aqi), b.aqi > 100]);
      if (b.uv >= 3) out.push([g.sun(), `${Math.round(b.uv)}`, 'UV', b.uv >= 8]);
      if (b.wind >= 12 || /ride|washing|golf|cycle/.test(d.activity)) out.push([g.wind(), `${b.wind}`, 'km/h wind', b.wind >= 30]);
    }
    return out.map(([ic, v, k, w], i) => `<div class="od-f${w ? ' warn' : ''}" style="--i:${i}">${icon(ic)}<span>${esc(v)}</span><small>${esc(k)}</small></div>`).join('');
  };
  const headline = d => {
    const b = d.best;
    if (d.activity === 'rain' || d.activity === 'cool' || !b) return esc(d.say || '');
    const cap = s => s[0].toUpperCase() + s.slice(1);
    return `${esc(cap(b.day))} <span style="color:rgba(var(--c-rgb),.9)">·</span> ${esc(b.when)}`;
  };

  let cur = null;
  UI.registerPanel('outdoors', (body, d, h) => {
    const big = d.activity !== 'rain' && d.activity !== 'cool' && d.best;
    body.innerHTML = `<div class="ev od"><div class="ev-k">${esc(d.label ? 'Best time · ' + d.label : 'Outdoors')}${d.place ? ' · ' + esc(d.place) : ''}</div>
      <div class="od-top"><div class="od-when" style="${big ? '' : 'font-size:clamp(20px,3vw,28px);font-weight:300;line-height:1.25'}">${headline(d)}${big ? `<small>${esc(d.say || '')}</small>` : ''}</div>
        ${big ? `<div class="od-score"><b>0</b><span>score / 100</span></div>` : ''}</div>
      <div class="od-facts">${facts(d)}</div>
      <div class="od-ch"><svg></svg></div>
      <div class="ev-foot">Say <b>what about tomorrow</b> · <b>for a run instead</b> · <b>${d.view === 'week' ? 'just today' : 'this week'}</b></div></div>`;
    const root = body.firstChild, ch = root.querySelector('.od-ch'), svg = ch.querySelector('svg');
    if (big) EV.countUp(root.querySelector('.od-score b'), d.best.score, { ms: 1300 });
    let first = true, lastW = 0;
    const draw = () => {
      const W = ch.clientWidth, H = ch.clientHeight; if (W < 40 || H < 40 || (Math.abs(W - lastW) < 2 && !first)) return; lastW = W;
      root.classList.toggle('narrow', !EV.wide(root));
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.innerHTML = d.view === 'week' ? weekView(d, W, H, first) : dayView(d, W, H, first);
      first = false;
    };
    const ro = new ResizeObserver(draw); ro.observe(ch); requestAnimationFrame(draw);
    // keep "now" honest while it stays open
    const tick = setInterval(() => { if (!svg.isConnected) return; lastW = 0; const f = first; first = false; draw(); first = f }, 5 * 60e3);
    cur = { d, h };
    h.cleanup.push(() => { ro.disconnect(); clearInterval(tick); if (cur?.h === h) cur = null });
  }, { safe: true });

  /* ---------- voice follow-ups while open ---------- */
  const open = () => !!(cur && document.body.contains(cur.h.body));
  const whenOpen = re => ({ [Symbol.match]: t => open() ? String(t).toLowerCase().trim().replace(/[?.!]+$/, '').match(re) : null });
  async function redo(patch, quiet) {
    const d = cur.d, h = cur.h;
    const body = { activity: d.activity, place: d.here ? '' : d.place, days: d.days || 7, day: d.view === 'day' ? d.focus : '', ...patch, where: { tz: Intl.DateTimeFormat().resolvedOptions().timeZone } };
    h.body.firstChild?.classList.add('od-wait');
    try {
      const r = await fetch('api/everyday/outdoors', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok() }, body: JSON.stringify(body) });
      const j = await r.json(); if (!r.ok || j.error) throw new Error(j.error || 'no forecast');
      h.setTitle?.(j.title); h.update(j); if (!quiet) J.say(j.say);
    } catch (e) { h.body.firstChild?.classList.remove('od-wait'); J.say(String(e.message || "I couldn't get the forecast.")) }
  }
  // "what about tomorrow", "and saturday", "tomorrow then", "the weekend"
  J.addIntent(whenOpen(/^(?:and |what about |how about |ok |so |and what about |what's |how's )?(?:it )?(?:for )?(today|tonight|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|the weekend|weekend)(?: then| instead| morning| afternoon| evening)?$/), m => redo({ day: m[1] === 'tonight' ? 'today' : /weekend/.test(m[1]) ? 'saturday' : m[1] }));
  // "for running instead", "what about a run", "and for the pool", "for a ride to pai tomorrow"
  J.addIntent(whenOpen(/^(?:and |what about |how about |ok |so |now |and what about )?(?:for |going for |to go for |to )?(?:a |the |some |go )?(pool|swim(?:ming)?|beach|run(?:ning)?|jog(?:ging)?|cycl(?:e|ing)|bike ride|bike|walk(?:ing)?|hike|motorbike(?: ride)?|ride|riding|scooter|drive|driving|washing|laundry|golf|photos?|photography)(?: instead| then)?(?: (?:to|in) ([a-z][a-z \-']+?))?(?: (today|tomorrow|this week|monday|tuesday|wednesday|thursday|friday|saturday|sunday))?(?: instead)?$/), m => redo({ activity: m[1], ...(m[2] ? { place: m[2] } : {}), ...(m[3] ? { day: m[3] === 'this week' ? '' : m[3] } : {}) }));
  J.addIntent(whenOpen(/^(?:and |what about |how about )?(?:the )?(?:whole |rest of the |this |next )?(week|7 days|seven days|few days)$|^(?:show me )?the (?:week|next few days)$/), () => redo({ day: '', days: 7 }));
  J.addIntent(whenOpen(/^(?:and |what about |how about )?(?:just )?today$|^just today$/), () => redo({ day: 'today' }));
  // "what about in Pai", "and in Chiang Rai" (needs in/at so it never swallows other phrases)
  J.addIntent(whenOpen(/^(?:and |what about |how about )(?:in|at|up in|down in|over in) (?!(?:today|tonight|tomorrow|the weekend|\d))([a-z][a-z \-']{1,40}?)(?: then| instead)?$/), m => redo({ place: m[1] }));
  J.addIntent(whenOpen(/^(?:how'?s|what'?s|is) the air(?: like| quality| ok| okay)?(?: today| now)?$|^(?:is it )?(?:smoky|hazy|polluted)(?: today| now)?$/), () => {
    const d = cur.d, hs = (d.hours || []).filter(h => h.aqi != null && h.t >= String(d.now).slice(0, 13)); cur.h.touch?.();
    if (!hs.length) return J.say("I don't have air quality for there.");
    const a = hs[0].aqi, worst = hs.slice(0, 24).reduce((m, h) => h.aqi > m.aqi ? h : m, hs[0]);
    return J.say(`AQI is ${a} right now, ${aqiWord(a)}.${worst.aqi > a + 25 ? ` It gets to ${worst.aqi} around ${h12(+worst.t.slice(11, 13))}.` : ''}`);
  });
  J.addIntent(whenOpen(/^(?:and )?(?:will|is) it (?:going to )?rain(?: (?:at|by|around) (\d{1,2}(?::\d\d)?\s*(?:am|pm)?))?(?: today| tomorrow)?$/), m => redo({ activity: 'rain', hour: m[1] || '', day: /tomorrow/.test(m.input || '') ? 'tomorrow' : '' }));

  J.outdoors = { test: { dayView, weekView, smooth } };
})();
