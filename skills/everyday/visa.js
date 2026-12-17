// Visa / stay panel ('visa'): a big ring of the stay sweeping round to the days used, days left counting up in the
// middle, and a timeline underneath: entry, today (pulsing), the 90-day report window, the extension option and
// the leave-by date, all labelled. Voice while open: "when's my 90 day report", "can I extend", "how many days left".
(() => {
  const J = window.J, UI = window.JarvisUI, EV = window.EV; if (!J || !UI || !EV) return;
  const esc = EV.esc;
  const css = document.createElement('style');
  css.textContent = `
.vz-top{display:flex;gap:6%;align-items:center;flex:0 0 auto}
.vz-ring{position:relative;flex:0 0 auto}
.vz-mid{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.vz-mid .ev-big{font-size:clamp(44px,8vw,78px)}
.vz-facts{display:grid;grid-template-columns:auto 1fr;gap:8px 16px;align-items:baseline;min-width:0}
.vz-facts dt{font:400 10px var(--evf);letter-spacing:.22em;text-transform:uppercase;color:rgba(var(--c-rgb),1);animation:evin .6s both;animation-delay:calc(var(--i)*.08s + .3s)}
.vz-facts dd{margin:0;font:300 16px/1.3 var(--evf);color:#fff;animation:evin .6s both;animation-delay:calc(var(--i)*.08s + .35s)}
.vz-facts dd small{display:block;font:300 12px var(--evf);color:rgba(var(--c2-rgb),.7)}
.vz-tl{flex:0 0 auto;position:relative;margin-top:auto}
.vz-tl svg{display:block;overflow:visible}
.vz-tl text{font-family:Inter,system-ui,sans-serif}
.vz-today{animation:evpulse 1.4s infinite}
.vz-halo{transform-box:fill-box;transform-origin:center;animation:vzhalo 2s infinite}
.vz-warn{color:rgba(var(--a-rgb),1);text-shadow:0 0 12px rgba(var(--a-rgb),.8)}
.vz-narrow .vz-top{flex-direction:column;gap:14px}
.vz-narrow .vz-facts{display:none}
.vz-narrow .vz-top{flex:1 1 auto;justify-content:center}
@keyframes vzhalo{from{transform:scale(.4);opacity:1}to{transform:scale(2.4);opacity:0}}`;
  document.head.append(css);

  const DAY = 86400e3, t = s => Date.parse(s + 'T00:00:00Z');
  const short = s => new Date(t(s)).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' });
  let cur = null;

  function timeline(d, w) {
    const narrow = w < 560, W = Math.max(280, w), H = 196, y = 98, pad = narrow ? 34 : 60;
    const start = t(d.entry), leave = t(d.leave_by), end = d.extension ? t(d.extension.new_leave_by) : leave;
    let last = Math.max(end, d.report90 ? t(d.report90.closes) : 0, leave);
    const x = ms => pad + (ms - start) / Math.max(DAY, last - start) * (W - pad * 2);
    const today = t(d.today), tx = Math.min(x(last), Math.max(pad, x(today)));
    const C = 'rgba(var(--c-rgb),', A = 'rgba(var(--a-rgb),';
    // Labels: each wants a side (above/below); a crowded side flips it, then pushes it a tier further out.
    const marks = [];
    const want = (lx, up, title, sub, col, delay) => marks.push({ lx, up, title, sub, col, delay });
    const anc = lx => lx < pad + 40 ? 'start' : lx > W - pad - 40 ? 'end' : 'middle';
    let band = '', ext = '';
    want(x(start), true, 'Entered', short(d.entry), C + '1)', .2);
    want(tx, false, 'Today', `day ${d.days_used}`, '#fff', .6);
    want(x(leave), true, 'Leave by', short(d.leave_by), A + '1)', .8);
    if (d.report90) {
      const a = x(t(d.report90.opens)), b = x(t(d.report90.closes)), due = x(t(d.report90.due));
      band = `<rect x="${a}" y="${y - 7}" width="${Math.max(3, b - a)}" height="14" fill="${C}.22)" stroke="${C}.7)" stroke-width=".5" style="animation:evin .8s both 1s"/>`;
      want(due, false, d.report90.only_if_extended ? '90-day (if extended)' : '90-day report', `${short(d.report90.opens)} – ${short(d.report90.closes)}`, C + '1)', 1);
    }
    if (d.extension) {
      ext = `<line x1="${x(leave)}" x2="${x(end)}" y1="${y}" y2="${y}" stroke="${C}.8)" stroke-width="1.5" stroke-dasharray="4 5" style="animation:evin .8s both 1.4s"/>
        <circle cx="${x(end)}" cy="${y}" r="3.5" fill="none" stroke="${C}1)" style="animation:evin .6s both 1.5s"/>`;
      want(x(end), true, `+${d.extension.days}d extension`, short(d.extension.new_leave_by), C + '.9)', 1.5);
    }
    const placed = [];
    const labels = marks.map(m => {
      const a = anc(m.lx), wd = Math.max(m.title.length * 7.6, m.sub.length * 7.2) + 10;
      const l = a === 'start' ? m.lx : a === 'end' ? m.lx - wd : m.lx - wd / 2, r = l + wd;
      const free = (up, tier) => !placed.some(p => p.up === up && p.tier === tier && p.l < r && l < p.r);
      let up = m.up, tier = 0;
      if (!free(up, 0)) { if (free(!up, 0)) up = !up; else { tier = 1; if (!free(up, 1)) up = !up } }
      placed.push({ l, r, up, tier });
      const s = up ? -1 : 1, stem = 20 + tier * 34, ty = y + s * (stem + (up ? 18 : 16)), sy = y + s * (stem + (up ? 4 : 32));
      return `<g style="animation:evin .6s both ${m.delay}s"><line x1="${m.lx}" x2="${m.lx}" y1="${y}" y2="${y + s * stem}" stroke="${m.col}" stroke-width=".5"/>
        <text x="${m.lx}" y="${ty}" text-anchor="${a}" fill="${m.col}" style="font-size:10px;letter-spacing:.2em">${esc(m.title.toUpperCase())}</text>
        <text x="${m.lx}" y="${sy}" text-anchor="${a}" fill="#fff" style="font-size:13px;font-weight:300">${esc(m.sub)}</text></g>`;
    });
    const pathLen = Math.max(1, x(leave) - pad);
    return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
      <line x1="${pad}" x2="${x(leave)}" y1="${y}" y2="${y}" stroke="${C}.25)" stroke-width="1"/>
      <line x1="${pad}" x2="${tx}" y1="${y}" y2="${y}" stroke="${C}1)" stroke-width="2" class="ev-glow" stroke-dasharray="${pathLen}" stroke-dashoffset="${pathLen}" style="animation:evdraw 1.6s cubic-bezier(.3,.7,.2,1) forwards;--len:${pathLen}"/>
      ${band}${ext}
      <circle cx="${pad}" cy="${y}" r="3.5" fill="${C}1)"/>
      <circle cx="${x(leave)}" cy="${y}" r="5" fill="${A}1)" style="filter:drop-shadow(0 0 6px ${A}1))"/>
      <circle cx="${tx}" cy="${y}" r="6" fill="none" stroke="#fff" class="vz-halo"/><circle cx="${tx}" cy="${y}" r="5" fill="#fff" class="vz-today" style="filter:drop-shadow(0 0 8px #fff)"/>
      ${labels.join('')}</svg>`;
  }

  UI.registerPanel('visa', (b, d, h) => {
    const narrow = (b.clientWidth || innerWidth) < 640, size = narrow ? 200 : 260;
    const frac = d.days_allowed ? d.days_used / d.days_allowed : 0;
    const warn = d.overstay || d.days_left <= 7;
    const facts = [
      ['Visa', esc(d.visa_type) + (d.extended ? ' <small>extended</small>' : '')],
      ['Entered', esc(d.entry_nice)],
      ['Leave by', `<span class="${warn ? 'vz-warn' : ''}">${esc(d.leave_by_nice)}</span>`],
      ...(d.report90 ? [['90-day report', `${esc(new Date(t(d.report90.due)).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'long' }))}<small>${d.report90.open_now ? 'window open now' : `window ${short(d.report90.opens)} – ${short(d.report90.closes)}`}${d.report90.only_if_extended ? ' · only if you extend' : ''}</small>`]] : []),
      ...(d.extension ? [['Extension', `+${d.extension.days} days → ${esc(d.extension.new_leave_by_nice)}<small>${esc(d.extension.where || '')}</small>`]] : []),
    ];
    b.innerHTML = `<div class="ev${narrow ? ' vz-narrow' : ''}">
      <div><div class="ev-k">${esc(d.country)} · stay</div><div class="ev-h">${d.overstay ? `<span class="vz-warn">${d.overstay} days over your stay</span>` : `Leave by ${esc(d.leave_by_nice)}`}</div></div>
      <div class="vz-top"><div class="vz-ring">${EV.ring(frac, { size, stroke: 3, col: warn ? 'var(--a-rgb)' : 'var(--c-rgb)' })}
        <div class="vz-mid"><div class="ev-big${warn ? ' vz-warn' : ''}" data-n>0</div><div class="ev-k">days left</div><div class="ev-sub" style="font-size:12px">${d.days_used} of ${d.days_allowed} used</div></div></div>
        <dl class="vz-facts">${facts.map(([k, v], i) => `<dt style="--i:${i}">${k}</dt><dd style="--i:${i}">${v}</dd>`).join('')}</dl></div>
      <div class="vz-tl"></div>
      <div class="ev-foot">Say <b>when's my 90-day report</b> · <b>can I extend</b> · rules change, check with immigration</div></div>`;
    EV.sweep(b); EV.countUp(b.querySelector('[data-n]'), d.days_left, { ms: 1400 });
    const tl = b.querySelector('.vz-tl'), root = b.firstChild; let lastW = 0;
    const draw = () => { root.classList.toggle('vz-narrow', b.clientWidth < 640); const w = Math.round(tl.clientWidth || b.clientWidth); if (Math.abs(w - lastW) < 20) return; lastW = w; tl.innerHTML = timeline(d, w) };
    draw(); const ro = new ResizeObserver(draw); ro.observe(b);
    h.cleanup.push(() => { ro.disconnect(); if (cur?.h === h) cur = null });
    cur = { d, h };
  }, { safe: true });

  /* ---------- voice follow-ups while the panel is open ---------- */
  const open = () => !!(cur && document.body.contains(cur.h.body));
  const whenOpen = re => ({ [Symbol.match]: s => open() ? String(s).toLowerCase().match(re) : null });
  J.addIntent(whenOpen(/\b(90|ninety)[- ]day\b|\breport\b/), () => { const d = cur.d; cur.h.touch?.(); return J.say(d.report90 ? `Your 90-day report is due ${d.report90.due_nice}. You can do it from ${short(d.report90.opens)} to ${short(d.report90.closes)}${d.report90.only_if_extended ? ', but only if you extend' : ''}.` : `You don't need a 90-day report on this stay.`) });
  J.addIntent(whenOpen(/\b(extend|extension|longer)\b/), () => { const d = cur.d; cur.h.touch?.(); return J.say(d.extension ? `Yes, you can add ${d.extension.days} days at ${d.extension.where}, which takes you to ${d.extension.new_leave_by_nice}. Go before ${short(d.leave_by)}.` : d.extended ? `You've already had your extension.` : `There's no standard extension on this one.`) });
  J.addIntent(whenOpen(/\b(how many days|days left|when do i (have to )?leave|leave by)\b/), () => { cur.h.touch?.(); return J.say(cur.d.say) });
})();
