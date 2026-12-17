// Call planner panel ('callplan', server/everyday/callplan.js tool call_planner): two concentric 24-hour dials on
// one clock face (yours outside, theirs inside, lined up so a radius is one instant), each with day/night shading
// and its waking or working hours drawn as arcs, the overlap glowing in the accent between them, a live hand for
// now and both local clocks ticking in the middle. On a phone: two parallel 24h bars instead. Voice while open:
// "and for Bangkok", "what about New York", "tomorrow", "today", "what time is it there", "can I call now".
(() => {
  const J = window.J, UI = window.JarvisUI, EV = window.EV; if (!J || !UI || !EV) return;
  const esc = EV.esc;
  const tok = () => { try { return localStorage.getItem('jarvis.serverToken') || '' } catch { return '' } };
  const css = document.createElement('style');
  css.textContent = `
.cp{gap:10px}
.cp-main{flex:1 1 auto;min-height:0;display:flex;gap:5%;align-items:center}
.cp-dial{position:relative;flex:0 0 auto;height:100%;aspect-ratio:1;max-width:58%}
.cp-dial svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.cp-dial text,.cp-bars text{font-family:Inter,system-ui,sans-serif}
.cp-mid{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;pointer-events:none;gap:2px}
.cp-clk{font:200 clamp(22px,3.6vw,40px)/1 var(--evf);color:#fff;text-shadow:0 0 16px rgba(var(--c-rgb),.85);font-variant-numeric:tabular-nums;animation:evin .7s both .3s}
.cp-clk.them{font-size:clamp(18px,2.8vw,30px);color:rgba(var(--c2-rgb),.95);text-shadow:0 0 12px rgba(var(--c2-rgb),.5);animation-delay:.45s}
.cp-mid small{font:400 9px var(--evf);letter-spacing:.24em;text-transform:uppercase;color:rgba(var(--c-rgb),1);margin-bottom:6px;animation:evin .7s both .5s}
.cp-mid small.them{color:rgba(var(--c2-rgb),.7)}
.cp-side{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:10px}
.cp-st{font:300 clamp(18px,2.4vw,24px)/1.25 var(--evf);color:#fff;animation:evin .7s both .2s}
.cp-st i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:10px;vertical-align:middle;animation:evpulse 1.6s infinite}
.cp-st small{display:block;font:300 13px/1.4 var(--evf);color:rgba(var(--c2-rgb),.8);margin-top:4px}
.cp-w{display:grid;grid-template-columns:5.5em 1fr;gap:2px 12px;align-items:baseline;padding:8px 0;border-bottom:.5px solid rgba(var(--c-rgb),.2);animation:evin .6s both;animation-delay:calc(var(--i)*.08s + .5s)}
.cp-w small{font:400 9px var(--evf);letter-spacing:.22em;text-transform:uppercase;color:rgba(var(--c-rgb),1)}
.cp-w b{font:400 16px var(--evf);color:#fff}.cp-w span{grid-column:2;font:300 12px var(--evf);color:rgba(var(--c2-rgb),.75)}
.cp-w.on b{color:rgba(var(--a-rgb),1);text-shadow:0 0 10px rgba(var(--a-rgb),.7)}
.cp-w.on small{color:rgba(var(--a-rgb),1)}
.cp-none{font:300 14px var(--evf);color:rgba(var(--c2-rgb),.7)}
.cp-glow{animation:cpglow 2.4s ease-in-out infinite}
.cp-arc{stroke-dasharray:var(--l) var(--l);stroke-dashoffset:var(--l);animation:cpdraw 1.4s cubic-bezier(.3,.7,.2,1) forwards;animation-delay:var(--d,0s)}
.cp-fade{animation:evin .8s both;animation-delay:var(--d,0s)}
.cp-halo{transform-box:fill-box;transform-origin:center;animation:cphalo 2s infinite}
@keyframes cpdraw{to{stroke-dashoffset:0}}
@keyframes cpglow{0%,100%{filter:drop-shadow(0 0 3px rgba(var(--a-rgb),.7))}50%{filter:drop-shadow(0 0 11px rgba(var(--a-rgb),1))}}
@keyframes cphalo{from{transform:scale(.5);opacity:1}to{transform:scale(2.6);opacity:0}}
.cp.narrow .cp-main{flex-direction:column;align-items:stretch;gap:12px}
.cp-bars{position:relative;flex:0 0 auto;height:150px}.cp-bars svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.cp-clocks{display:flex;justify-content:space-between;gap:12px}
.cp-clocks div{display:flex;flex-direction:column}.cp-clocks div:last-child{text-align:right}
.cp-wait{opacity:.45;transition:opacity .3s}`;
  document.head.append(css);

  const C = a => `rgba(var(--c-rgb),${a})`, A = a => `rgba(var(--a-rgb),${a})`, S = a => `rgba(var(--c2-rgb),${a})`;
  /* ---------- time ---------- */
  const FMT = new Map();
  const fmtFor = tz => FMT.get(tz) || (FMT.set(tz, new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short' })), FMT.get(tz));
  const wall = (tz, ms) => { const p = {}; for (const x of fmtFor(tz).formatToParts(ms)) p[x.type] = x.value; return { date: `${p.year}-${p.month}-${p.day}`, h: +p.hour % 24, m: +p.minute, s: +p.second, mins: (+p.hour % 24) * 60 + +p.minute, wd: p.weekday, weekend: p.weekday === 'Sat' || p.weekday === 'Sun' } };
  const off = (tz, ms) => { const w = wall(tz, ms); return Math.round((Date.UTC(+w.date.slice(0, 4), +w.date.slice(5, 7) - 1, +w.date.slice(8, 10), w.h, w.m) - Math.floor(ms / 60e3) * 60e3) / 60e3) };
  const midnight = (tz, date) => { let g = Date.parse(date + 'T00:00:00Z'); for (let i = 0; i < 2; i++) g = Date.parse(date + 'T00:00:00Z') - off(tz, g) * 60e3; return g };
  const hm = (tz, ms) => { const w = wall(tz, ms); return `${String(w.h).padStart(2, '0')}:${String(w.m).padStart(2, '0')}` };
  const h12 = h => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`;
  const STEP = 15 * 60e3;

  // Availability over the dial's 24 hours (15-minute steps): who is awake/at work, and the overlap.
  function spans(d, t0) {
    const me = [], th = [], both = [], nightMe = [], nightTh = [];
    const [ms, me1] = d.me.hours, [ts, te] = d.them.hours;
    const push = (arr, i, ok) => { if (!ok) return; const l = arr.at(-1); if (l && l[1] === i) l[1] = i + 1; else arr.push([i, i + 1]) };
    for (let i = 0; i < 96; i++) {
      const t = t0 + i * STEP + STEP / 2, a = wall(d.me.tz, t), b = wall(d.them.tz, t);
      const okA = a.mins >= ms && a.mins < me1, okB = b.mins >= ts && b.mins < te && !(d.them.weekdays_only && b.weekend);
      push(me, i, okA); push(th, i, okB); push(both, i, okA && okB);
      push(nightMe, i, a.mins < 7 * 60 || a.mins >= 19 * 60); push(nightTh, i, b.mins < 7 * 60 || b.mins >= 19 * 60);
    }
    return { me, th, both, nightMe, nightTh };
  }

  /* ---------- the dial ---------- */
  const P = (cx, cy, r, a) => [cx + r * Math.cos(a * Math.PI / 180), cy + r * Math.sin(a * Math.PI / 180)];
  const ang = i => 90 + i / 96 * 360; // step index -> degrees; midnight at the bottom, midday at the top, clockwise
  const arc = (cx, cy, r, i0, i1) => { const a0 = ang(i0), a1 = ang(i1) - (i1 - i0 >= 96 ? .01 : 0), [x0, y0] = P(cx, cy, r, a0), [x1, y1] = P(cx, cy, r, a1); return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}` };
  const arcLen = (r, i0, i1) => (2 * Math.PI * r * (i1 - i0) / 96).toFixed(1);

  function dial(d, sz, t0, anim) {
    const cx = sz / 2, cy = sz / 2, R1 = sz * .405, R2 = sz * .29, band = Math.max(6, sz * .045), sp = spans(d, t0);
    const dl = x => anim ? x : 0;
    let s = '';
    // rings: faint full circles + night shading
    s += `<circle cx="${cx}" cy="${cy}" r="${R1}" fill="none" stroke="${C(.16)}" stroke-width="${band}" class="cp-fade"/><circle cx="${cx}" cy="${cy}" r="${R2}" fill="none" stroke="${S(.12)}" stroke-width="${band}" class="cp-fade"/>`;
    for (const [a, b] of sp.nightMe) s += `<path d="${arc(cx, cy, R1, a, b)}" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="${band}" class="cp-fade" style="--d:${dl(.2)}s"/>`;
    for (const [a, b] of sp.nightTh) s += `<path d="${arc(cx, cy, R2, a, b)}" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="${band}" class="cp-fade" style="--d:${dl(.2)}s"/>`;
    // waking / working arcs, drawn in
    for (const [a, b] of sp.me) s += `<path d="${arc(cx, cy, R1, a, b)}" fill="none" stroke="${C(.85)}" stroke-width="${band * .42}" stroke-linecap="round" class="${anim ? 'cp-arc' : ''}" style="--l:${arcLen(R1, a, b)};--d:.3s"/>`;
    for (const [a, b] of sp.th) s += `<path d="${arc(cx, cy, R2, a, b)}" fill="none" stroke="${S(.9)}" stroke-width="${band * .42}" stroke-linecap="round" class="${anim ? 'cp-arc' : ''}" style="--l:${arcLen(R2, a, b)};--d:.55s"/>`;
    // overlap: glowing accent band between the rings, with radial edges and a label
    for (const [a, b] of sp.both) {
      const rm = (R1 + R2) / 2, w = R1 - R2 + band * .4;
      s += `<path d="${arc(cx, cy, rm, a, b)}" fill="none" stroke="${A(.14)}" stroke-width="${w}" class="cp-fade" style="--d:${dl(1.2)}s"/>
        <path d="${arc(cx, cy, R1 + band * .2, a, b)}" fill="none" stroke="${A(1)}" stroke-width="1.4" stroke-linecap="round" class="cp-glow ${anim ? 'cp-arc' : ''}" style="--l:${arcLen(R1, a, b)};--d:1.1s"/>
        <path d="${arc(cx, cy, R2 - band * .2, a, b)}" fill="none" stroke="${A(1)}" stroke-width="1.4" stroke-linecap="round" class="cp-glow ${anim ? 'cp-arc' : ''}" style="--l:${arcLen(R2, a, b)};--d:1.1s"/>`;
      const mid = (a + b) / 2, [lx, ly] = P(cx, cy, rm, ang(mid));
      if (b - a >= 3) s += `<text x="${lx}" y="${ly + 3}" text-anchor="middle" fill="#fff" class="cp-fade" style="--d:${dl(1.6)}s;font:500 ${Math.max(8, sz * .026)}px Inter;letter-spacing:.14em">CALL</text>`;
    }
    // hour labels: mine outside every 3h, theirs inside at their own hours
    const fs = Math.max(8, sz * .028);
    for (let h = 0; h < 24; h++) {
      const i = h * 4, [x0, y0] = P(cx, cy, R1 + band * .5, ang(i)), [x1, y1] = P(cx, cy, R1 + band * .5 + (h % 3 ? 3 : 6), ang(i));
      s += `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" stroke="${C(h % 3 ? .35 : .8)}" stroke-width=".6"/>`;
      if (h % 3 === 0) { const [tx, ty] = P(cx, cy, R1 + band * .5 + fs * 1.5, ang(i)); s += `<text x="${tx}" y="${ty + fs * .35}" text-anchor="middle" fill="${C(1)}" style="font:${h % 12 ? 300 : 500} ${fs}px Inter">${h === 0 ? '12am' : h === 12 ? 'noon' : h12(h)}</text>` }
    }
    // theirs: where their whole hours fall on my dial
    const shift = ((off(d.them.tz, t0 + 12 * 3600e3) - off(d.me.tz, t0 + 12 * 3600e3)) / 60) % 24;
    for (let th = 0; th < 24; th += 3) {
      const myH = ((th - shift) % 24 + 24) % 24, i = myH * 4, [tx, ty] = P(cx, cy, R2 - band * .5 - fs * 1.3, ang(i));
      s += `<text x="${tx}" y="${ty + fs * .35}" text-anchor="middle" fill="${S(.75)}" style="font:${th % 12 ? 300 : 500} ${fs * .92}px Inter">${th === 0 ? '12am' : th === 12 ? 'noon' : h12(th)}</text>`;
    }
    // ring names
    // now hand (only on today's dial)
    if (d.focus !== 'next') s += `<g class="cp-hand"></g>`;
    return s;
  }
  function hand(d, sz, t0) {
    const i = (Date.now() - t0) / STEP; if (i < 0 || i > 96) return '';
    const cx = sz / 2, R1 = sz * .405, R2 = sz * .29, [x0, y0] = P(cx, cx, R2 * .62, ang(i)), [x1, y1] = P(cx, cx, R1 + sz * .03, ang(i)), [xb, yb] = P(cx, cx, R2, ang(i));
    return `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" stroke="#fff" stroke-width="1" opacity=".9"/><circle cx="${x1}" cy="${y1}" r="3.4" fill="#fff"/><circle cx="${x1}" cy="${y1}" r="3.4" fill="none" stroke="#fff" class="cp-halo"/><circle cx="${xb}" cy="${yb}" r="2.4" fill="${S(1)}"/>`;
  }

  /* ---------- narrow: two parallel bars ---------- */
  function bars(d, W, t0, anim) {
    const sp = spans(d, t0), lw = 0, x = i => lw + i / 96 * (W - lw), H1 = 40, H2 = 98, bh = 16, dl = v => anim ? v : 0;
    let s = '';
    const max = Math.max(8, Math.floor(W / 8.6)), fit = n => n.length > max ? n.slice(0, max - 1).trimEnd() + '…' : n; // keep long names inside the bar on phones
    const row = (y, night, on, col, name) => {
      let r = `<rect x="0" y="${y}" width="${W}" height="${bh}" rx="2" fill="${col(.1)}" class="cp-fade"/>`;
      for (const [a, b] of night) r += `<rect x="${x(a)}" y="${y}" width="${x(b) - x(a)}" height="${bh}" fill="rgba(0,0,0,.35)" class="cp-fade" style="--d:${dl(.2)}s"/>`;
      for (const [a, b] of on) r += `<rect x="${x(a)}" y="${y + bh * .3}" width="${x(b) - x(a)}" height="${bh * .4}" rx="2" fill="${col(.85)}" class="cp-fade" style="--d:${dl(.5)}s"/>`;
      return r + `<text x="0" y="${y - 6}" fill="${col(1)}" style="font:400 9px Inter;letter-spacing:.22em">${esc(fit(String(name).toUpperCase()))}</text>`;
    };
    s += row(H1, sp.nightMe, sp.me, C, d.me.label || 'You') + row(H2, sp.nightTh, sp.th, S, d.them.who ? `${d.them.who} · ${d.them.label}` : d.them.label);
    for (const [a, b] of sp.both) s += `<rect x="${x(a)}" y="${H1 - 2}" width="${x(b) - x(a)}" height="${H2 - H1 + bh + 4}" rx="3" fill="${A(.16)}" stroke="${A(1)}" stroke-width=".8" class="cp-glow cp-fade" style="--d:${dl(1)}s"/>`;
    const shift = ((off(d.them.tz, t0 + 12 * 3600e3) - off(d.me.tz, t0 + 12 * 3600e3)) / 60) % 24;
    for (let h = 0; h <= 24; h += 6) s += `<text x="${x(h * 4)}" y="${H1 + bh + 14}" text-anchor="${h === 0 ? 'start' : h === 24 ? 'end' : 'middle'}" fill="${C(1)}" style="font:300 9px Inter">${h % 24 === 0 ? '12am' : h === 12 ? 'noon' : h12(h)}</text>`;
    for (let th = 0; th < 24; th += 6) { const myH = ((th - shift) % 24 + 24) % 24; s += `<text x="${x(myH * 4)}" y="${H2 + bh + 14}" text-anchor="middle" fill="${S(.75)}" style="font:300 9px Inter">${th === 0 ? '12am' : th === 12 ? 'noon' : h12(th)}</text>` }
    if (d.focus !== 'next') s += `<g class="cp-hand"></g>`;
    return s;
  }
  const barHand = (W, t0) => { const i = (Date.now() - t0) / STEP; if (i < 0 || i > 96) return ''; const nx = i / 96 * W; return `<line x1="${nx}" x2="${nx}" y1="30" y2="122" stroke="#fff" stroke-width="1"/><circle cx="${nx}" cy="28" r="3" fill="#fff"/><circle cx="${nx}" cy="28" r="3" fill="none" stroke="#fff" class="cp-halo"/>` };

  const STC = { asleep: S(.4), early: C(.7), late: A(.8), weekend: S(.5), work: '#5fe3a1', lunch: C(1), free: '#5fe3a1', evening: C(.8) };
  const cap = s => s ? s[0].toUpperCase() + s.slice(1) : '';

  let cur = null;
  UI.registerPanel('callplan', (body, d, h) => {
    const focusNext = d.focus === 'next';
    const list = d.windows || [], firstNext = list.find(w => w.day !== 'today');
    const nextDay = firstNext?.day;
    const shown = focusNext ? list.filter(w => w.day === (list.find(w => w.day === 'tomorrow') ? 'tomorrow' : nextDay)) : list.filter(w => w.day === 'today').concat(list.filter(w => w.day === nextDay)).slice(0, 4);
    const dayMs = focusNext ? (shown[0]?.start || Date.now() + 864e5) : Date.now();
    const t0 = midnight(d.me.tz, wall(d.me.tz, dayMs).date);
    const diff = d.diff_hours, diffTxt = !diff ? 'same time as you' : `${Math.abs(diff)} hour${Math.abs(diff) === 1 ? '' : 's'} ${diff < 0 ? 'behind' : 'ahead of'} you`;
    const who = d.them.who ? cap(d.them.who.replace(/^my /i, 'your ')) : d.them.label, where = /^(UK|USA|US|UAE|Netherlands|Philippines|United Kingdom|United States)$/.test(d.them.label) ? 'the ' + d.them.label : d.them.label;
    body.innerHTML = `<div class="ev cp"><div class="ev-k">Call planner · ${esc(d.kind === 'business' ? 'working hours' : 'personal')}${d.duration ? ' · ' + d.duration + ' min' : ''}${focusNext ? ' · ' + esc(nextDay || 'tomorrow') : ''}</div>
      <div class="cp-main"><div class="cp-viz"></div>
        <div class="cp-side">
          <div class="cp-clocks"></div>
          <div class="cp-st"><i style="background:${STC[d.status?.key] || C(1)};box-shadow:0 0 10px ${STC[d.status?.key] || C(1)}"></i>${esc(who)}${d.them.who ? ` <span style="color:rgba(var(--c2-rgb),.7)">in ${esc(where)}</span>` : ''}<small>${esc(cap(d.status?.text || ''))} · ${esc(diffTxt)}</small></div>
          <div class="ev-scroll">${shown.length ? shown.map((w, i) => `<div class="cp-w${w.now ? ' on' : ''}" style="--i:${i}"><small>${esc(w.now ? 'now' : w.day)}</small><b>${esc(w.mine)}</b><span>${esc(w.theirs)} for ${esc(d.them.who ? 'them' : d.them.label)}</span></div>`).join('') : `<div class="cp-none">No overlap in your waking hours this week.</div>`}</div>
        </div></div>
      <div class="ev-foot">Say <b>and for Bangkok</b> · <b>${focusNext ? 'today' : 'tomorrow'}</b> · <b>can I call now</b></div></div>`;
    const root = body.firstChild, viz = root.querySelector('.cp-viz'), clocks = root.querySelector('.cp-clocks');
    let mode = '', first = true, sz = 0;
    const clockHtml = () => `<div><small>${esc(d.me.label)}</small><span class="cp-clk" data-tz="me"></span></div><div><small class="them">${esc(d.them.label)}</small><span class="cp-clk them" data-tz="them"></span></div>`;
    const draw = () => {
      const narrow = !EV.wide(root); root.classList.toggle('narrow', narrow);
      if (narrow) {
        const W = viz.clientWidth || root.clientWidth * .86; if (mode === 'n' + Math.round(W)) return; mode = 'n' + Math.round(W);
        viz.className = 'cp-bars'; viz.style.cssText = ''; viz.innerHTML = `<svg viewBox="0 0 ${W} 150">${bars(d, W, t0, first)}</svg>`; clocks.innerHTML = clockHtml();
      } else {
        viz.className = 'cp-dial'; const main = root.querySelector('.cp-main'); const s = Math.max(180, Math.min(main.clientHeight - 6, main.clientWidth * .55)); if (mode === 'w' + Math.round(s)) return; mode = 'w' + Math.round(s); sz = s;
        viz.style.cssText = `width:${s}px;height:${s}px`;
        viz.innerHTML = `<svg viewBox="0 0 ${s} ${s}">${dial(d, s, t0, first)}</svg><div class="cp-mid"><span class="cp-clk" data-tz="me"></span><small>${esc(d.me.label)}</small><span class="cp-clk them" data-tz="them"></span><small class="them">${esc(d.them.label)}</small></div>`;
        clocks.innerHTML = '';
      }
      first = false; tick();
    };
    const tick = () => {
      if (!root.isConnected) return; const now = Date.now();
      root.querySelectorAll('.cp-clk').forEach(el => { const tz = el.dataset.tz === 'me' ? d.me.tz : d.them.tz, w = wall(tz, now); el.textContent = hm(tz, now) + (el.dataset.tz === 'them' && w.date !== wall(d.me.tz, now).date ? (w.date > wall(d.me.tz, now).date ? ' +1' : ' −1') : '') });
      const g = root.querySelector('.cp-hand'); if (g) g.innerHTML = root.classList.contains('narrow') ? barHand(viz.clientWidth, t0) : hand(d, sz, t0);
    };
    const ro = new ResizeObserver(draw); ro.observe(root); requestAnimationFrame(draw);
    const iv = setInterval(tick, 1000);
    cur = { d, h };
    h.cleanup.push(() => { ro.disconnect(); clearInterval(iv); if (cur?.h === h) cur = null });
  }, { safe: true });

  /* ---------- voice follow-ups while open ---------- */
  const open = () => !!(cur && document.body.contains(cur.h.body));
  const whenOpen = re => ({ [Symbol.match]: t => open() ? String(t).toLowerCase().trim().replace(/[?.!]+$/, '').match(re) : null });
  async function redo(patch) {
    const d = cur.d, h = cur.h;
    const body = { who: d.them.who, place_or_tz: d.them.tz, kind: d.kind, duration_minutes: d.duration, day: d.focus === 'next' ? 'tomorrow' : 'today', ...patch, where: { tz: Intl.DateTimeFormat().resolvedOptions().timeZone } };
    h.body.firstChild?.classList.add('cp-wait');
    try {
      const r = await fetch('api/everyday/callplan', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok() }, body: JSON.stringify(body) });
      const j = await r.json(); if (!r.ok || j.error) throw new Error(j.error || 'no plan');
      h.setTitle?.(j.title); h.update(j); J.say(j.say);
    } catch (e) { h.body.firstChild?.classList.remove('cp-wait'); J.say(String(e.message || "I couldn't work that out.")) }
  }
  // "and for Bangkok", "what about New York", "and in Tokyo", "how about Warsaw instead"
  J.addIntent(whenOpen(/^(?:and |what about |how about |ok and |and what about )(?:for |in |at )?(?!(?:today|tomorrow|now|then|there|them|him|her|it|the weekend|monday|next|later|tonight)\b|a |an |the |some )([a-z][a-zà-ž .\-']{1,40}?)(?: instead| then)?$/), m => redo({ place_or_tz: m[1].trim(), who: '' }));
  // "tomorrow", "what about tomorrow", "and Monday", "today"
  J.addIntent(whenOpen(/^(?:and |what about |how about |ok )?(tomorrow|today|next working day|monday)(?: then| instead)?$/), m => { cur.h.touch?.(); return redo({ day: m[1] === 'today' ? 'today' : 'tomorrow' }) });
  J.addIntent(whenOpen(/^what(?:'s| is) the time (?:there|for (?:them|him|her))$|^what time is it (?:there|for (?:them|him|her))$/), () => { const d = cur.d; cur.h.touch?.(); const w = wall(d.them.tz, Date.now()); return J.say(`It's ${w.h % 12 || 12}${w.m ? ':' + String(w.m).padStart(2, '0') : ''}${w.h < 12 ? 'am' : 'pm'} in ${d.them.label}.`) });
  J.addIntent(whenOpen(/^(?:can|could|should) i (?:call|ring|phone) (?:them |him |her )?(?:now|right now)$|^is (?:now|it) (?:ok|okay|a good time|too late|too early)(?: to (?:call|ring))?$/), () => redo({ day: 'today' }));

  J.callplan = { test: { wall, midnight, spans } };
})();
