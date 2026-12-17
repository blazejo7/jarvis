// Shared look for the everyday panels (skills/everyday/*.js): borderless hologram, hairlines, Inter light,
// edges that fade into the background, theme colours from the CSS variables (--c-rgb main, --c2-rgb soft text,
// --a-rgb accent, --bg-rgb background). Everything is voice-first: nothing here needs a tap.
// window.EV = { esc, rgb, countUp, ring, spark, ago, money, css, wide }
(() => {
  const UI = window.JarvisUI; if (!UI) return;
  const esc = UI.esc;
  const rgb = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || '120,200,255';
  const css = document.createElement('style');
  css.textContent = `
.ev{--evf:Inter,"Helvetica Neue",system-ui,sans-serif;position:absolute;inset:0;font-family:var(--evf);color:rgba(var(--c2-rgb),.95);overflow:hidden;padding:34px 7% 44px;display:flex;flex-direction:column;gap:12px;
  -webkit-mask:linear-gradient(transparent,#000 22px,#000 calc(100% - 34px),transparent);mask:linear-gradient(transparent,#000 22px,#000 calc(100% - 34px),transparent)}
.ev-k{font:400 10px var(--evf);letter-spacing:.26em;text-transform:uppercase;color:rgba(var(--c-rgb),1)}
.ev-h{font:300 24px/1.15 var(--evf);letter-spacing:.01em;color:#fff;text-shadow:0 0 14px rgba(var(--c-rgb),.8);margin:2px 0 0}
.ev-big{font:200 clamp(38px,7vw,72px)/1 var(--evf);color:#fff;text-shadow:0 0 22px rgba(var(--c-rgb),.9);font-variant-numeric:tabular-nums}
.ev-sub{font:300 14px/1.4 var(--evf);color:rgba(var(--c2-rgb),.85)}
.ev-acc{color:rgba(var(--a-rgb),1)}
.ev-up{color:#5fe3a1}.ev-down{color:rgba(var(--a-rgb),1)}
.ev-line{border-bottom:.5px solid rgba(var(--c-rgb),.25)}
.ev-scroll{overflow:auto;scrollbar-width:none;flex:1;min-height:0}.ev-scroll::-webkit-scrollbar{display:none}
.ev-row{display:grid;grid-template-columns:auto 1fr auto;gap:4px 14px;align-items:baseline;padding:10px 0;border-bottom:.5px solid rgba(var(--c-rgb),.22);animation:evin .6s both;animation-delay:calc(var(--i,0)*.07s)}
.ev-row b{font:500 15px/1.3 var(--evf);color:#fff}
.ev-row small{font:400 11px var(--evf);letter-spacing:.05em;color:rgba(var(--c-rgb),1)}
.ev-n{font:200 22px/1 var(--evf);color:rgba(var(--c-rgb),1);text-shadow:0 0 10px rgba(var(--c-rgb),.7);min-width:1.4em}
.ev-foot{font:400 10px var(--evf);letter-spacing:.2em;text-transform:uppercase;color:rgba(var(--c2-rgb),.55)}
.ev-foot b{color:rgba(var(--c-rgb),1);font-weight:500}
.ev a{color:inherit;text-decoration:none}
.ev-glow{filter:drop-shadow(0 0 6px rgba(var(--c-rgb),.9))}
.ev-draw{stroke-dasharray:var(--len,2000);stroke-dashoffset:var(--len,2000);animation:evdraw 1.6s cubic-bezier(.3,.7,.2,1) forwards}
@keyframes evin{from{opacity:0;transform:translateY(10px);filter:blur(4px)}}
@keyframes evdraw{to{stroke-dashoffset:0}}
@keyframes evpulse{0%,100%{opacity:.55}50%{opacity:1}}`;
  document.head.append(css);

  // Animate a number into an element: countUp(el, 1234.5, { dp: 2, prefix: '£' })
  function countUp(el, to, { dp = 0, prefix = '', suffix = '', ms = 1100, from = 0 } = {}) {
    if (!el) return; const t0 = performance.now(), f = n => prefix + Number(n).toLocaleString('en-GB', { minimumFractionDigits: dp, maximumFractionDigits: dp }) + suffix;
    const step = t => { const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3); el.textContent = f(from + (to - from) * e); if (k < 1 && el.isConnected) requestAnimationFrame(step) };
    requestAnimationFrame(step);
  }
  // SVG progress ring (0..1), returns markup. Animates in from empty.
  const ring = (frac, { size = 180, stroke = 3, col = 'var(--c-rgb)', label = '', sub = '' } = {}) => {
    const r = (size - stroke * 2) / 2 - 6, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, frac));
    return `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" class="ev-glow" style="overflow:visible"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="rgba(${col},.15)" stroke-width="${stroke}"/>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="rgba(${col},1)" stroke-width="${stroke}" stroke-linecap="round" transform="rotate(-90 ${size / 2} ${size / 2})" stroke-dasharray="${c}" stroke-dashoffset="${c}" style="transition:stroke-dashoffset 1.6s cubic-bezier(.3,.7,.2,1)" data-to="${c * (1 - f)}"/>
      ${label ? `<text x="50%" y="48%" text-anchor="middle" dominant-baseline="middle" fill="#fff" style="font:200 ${size / 5}px Inter,system-ui">${esc(label)}</text>` : ''}${sub ? `<text x="50%" y="66%" text-anchor="middle" fill="rgba(${col},1)" style="font:400 ${Math.max(9, size / 18)}px Inter,system-ui;letter-spacing:.2em">${esc(String(sub).toUpperCase())}</text>` : ''}</svg>`;
  };
  // Call after inserting ring() markup so the arcs sweep in.
  const sweep = root => requestAnimationFrame(() => requestAnimationFrame(() => root.querySelectorAll('circle[data-to]').forEach(c => c.style.strokeDashoffset = c.dataset.to)));
  // Sparkline / line chart path, drawn in. values: numbers. Returns SVG markup.
  function spark(values, { w = 600, h = 160, col = 'var(--c-rgb)', fill = true } = {}) {
    const v = (values || []).filter(x => isFinite(x)); if (v.length < 2) return '';
    const lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1;
    const pts = v.map((y, i) => [i / (v.length - 1) * w, h - 8 - (y - lo) / span * (h - 16)]);
    const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
    const id = 'g' + Math.random().toString(36).slice(2, 8);
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="width:100%;height:100%;overflow:visible"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(${col},.35)"/><stop offset="1" stop-color="rgba(${col},0)"/></linearGradient></defs>
      ${fill ? `<path d="${d}L${w} ${h}L0 ${h}Z" fill="url(#${id})" style="animation:evin 1.2s both .5s"/>` : ''}<path d="${d}" fill="none" stroke="rgba(${col},1)" stroke-width="2" vector-effect="non-scaling-stroke" class="ev-draw ev-glow" pathLength="2000"/>
      <circle cx="${pts.at(-1)[0]}" cy="${pts.at(-1)[1]}" r="4" fill="#fff" style="animation:evpulse 1.6s infinite,evin .4s both 1.5s"/></svg>`;
  }
  const ago = t => { const s = (Date.now() - new Date(t)) / 1000; if (!isFinite(s)) return ''; return s < 3600 ? Math.max(1, Math.round(s / 60)) + 'm ago' : s < 86400 ? Math.round(s / 3600) + 'h ago' : Math.round(s / 86400) + 'd ago' };
  const SYM = { GBP: '£', USD: '$', EUR: '€', THB: '฿', PLN: 'zł ', JPY: '¥' };
  const money = (n, cur = 'GBP', dp = 2) => (SYM[cur] || cur + ' ') + Number(n).toLocaleString('en-GB', { minimumFractionDigits: dp, maximumFractionDigits: dp });
  // True when the panel is roomy (laptop) rather than a phone column.
  const wide = el => (el?.clientWidth || innerWidth) >= 640;
  window.EV = { esc, rgb, countUp, ring, sweep, spark, ago, money, wide };
})();
