// Morning brief, on screen: one hologram that assembles itself section by section while Jarvis reads it.
// Weather (live sky icon, temperature curve, rain bars), inbox (unread ring, urgent mail pulsing),
// today (timeline with a moving "now" line, events, alarms, reminders, tasks), Steel and Sap orders
// (count-up, 7-day bars, waiting-to-ship badge) and news. Data from the server's /api/brief
// (server/brief.js); without a server it still shows the weather and your day.
// Triggers: "good morning", "brief me", "morning brief", "what does my day look like", the brain's
// morning_brief tool, the wake-up alarm being stopped, and the server's own morning check-in.
(() => {
  const J = window.J, UI = window.JarvisUI; if (!J || !UI) return;
  // Clocks follow where Szymon is (the server's zone for the brief, else the live one), not the device clock,
  // which stays on London time while he travels.
  let lastTz;
  const zone = B => { for (const t of [B && B.tz, lastTz, J.tz?.()]) { try { if (t) { new Intl.DateTimeFormat('en', { timeZone: t }); return t } } catch {} } return undefined };
  const hm = (d, tz) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(d)).map(x => [x.type, x.value])); return [+p.hour % 24, +p.minute] };
  const esc = UI.esc;
  const tok = () => { try { return localStorage.getItem('jarvis.serverToken') || '' } catch { return '' } };
  const pad = n => String(n).padStart(2, '0');
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const CUR = { GBP: '£', USD: '$', EUR: '€', THB: '฿', PLN: 'zł ' };

  /* ---------------- styles ---------------- */
  const css = document.createElement('style');
  css.textContent = `
.bf{position:absolute;inset:0;overflow:auto;padding:10px clamp(16px,2.4vw,34px) 22px;color:var(--hp-ink);--bf-font:var(--hp-font);font-family:var(--bf-font);font-weight:400;font-size:15px;-webkit-font-smoothing:antialiased;font-variant-numeric:tabular-nums;scrollbar-width:none;--g:rgba(var(--c-rgb,255,60,80),1);--g2:rgba(var(--c2-rgb,255,170,180),1);--gl:rgba(var(--c-rgb,255,60,80),.35);--line:rgba(var(--c-rgb,255,60,80),.2)}
.bf::-webkit-scrollbar{display:none}
.bf-hd{display:flex;align-items:center;justify-content:center;gap:24px;margin:0 0 8px;flex-wrap:wrap}
.bf-clock{font:300 clamp(48px,4.8vw,66px)/1 var(--bf-font);letter-spacing:.02em;color:var(--hp-hi);text-shadow:0 0 28px rgba(var(--c-rgb,255,60,80),.55)}
.bf-clock i{font-style:normal;opacity:.6;animation:bfblink 1s steps(1) infinite}
@keyframes bfblink{50%{opacity:.15}}
.bf-hi{min-width:0}
.bf-hi b{display:block;font:600 clamp(19px,1.8vw,24px)/1.2 var(--bf-font);letter-spacing:.06em;color:var(--hp-hi);white-space:nowrap;overflow:hidden;width:0;animation:bftype 1.2s steps(30,end) .2s forwards}
@keyframes bftype{to{width:100%}}
.bf-hi span{display:block;font:500 13px/1.3 var(--bf-font);letter-spacing:.14em;color:var(--hp-dim);margin-top:7px}
.bf-steps{position:absolute;right:28px;top:18px;display:flex;gap:7px}
.bf-steps i{width:22px;height:1px;background:var(--gl);transition:background .4s,box-shadow .4s}
.bf-steps i.on{background:var(--g);box-shadow:0 0 10px var(--g)}
.bf-grid{display:grid;grid-template-columns:1fr 1fr 1fr;grid-template-areas:"w d d" "i o n";gap:8px 30px}
.bf-sec{position:relative;min-width:0;padding:14px 12px 8px;margin:0 -12px;border-radius:12px;opacity:0;transform:translateY(18px);filter:blur(10px);transition:opacity .8s,transform .8s cubic-bezier(.2,.8,.2,1),filter .8s,background .6s}
.bf-sec.in{opacity:1;transform:none;filter:none}
.bf.reading .bf-sec.in{opacity:.62}
.bf.reading .bf-sec.live{opacity:1;background:var(--hp-plate-soft)}
.bf-sec::before{content:"";position:absolute;left:12px;right:12px;top:0;height:1px;background:linear-gradient(90deg,var(--gl),transparent);opacity:.9}
.bf-sec.live::before{background:linear-gradient(90deg,var(--g),transparent);opacity:1}
.bf-sec.live::after{content:"";position:absolute;left:0;right:0;top:0;height:30%;border-radius:12px 12px 0 0;background:linear-gradient(180deg,rgba(var(--c-rgb,255,60,80),.1),transparent);pointer-events:none;animation:bfscan 2.6s ease-in-out infinite}
@keyframes bfscan{0%{transform:translateY(0);opacity:0}20%{opacity:1}100%{transform:translateY(200%);opacity:0}}
.bf-sec h4{margin:0 0 12px;font:600 12px/1.2 var(--bf-font);letter-spacing:.18em;color:var(--g2);display:flex;align-items:center;gap:9px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bf-sec h4::before{content:"";flex:none;width:6px;height:6px;background:var(--g);box-shadow:0 0 8px var(--g);transform:rotate(45deg)}
.bf-sec h4 small{font:500 12px var(--bf-font);letter-spacing:.04em;color:var(--hp-dim);text-transform:none}
.bf-sec.live h4::before{animation:bfpulse 1s ease-in-out infinite}
@keyframes bfpulse{50%{transform:rotate(45deg) scale(1.7);opacity:.5}}
.bf-sec[data-s=weather]{grid-area:w}.bf-sec[data-s=day]{grid-area:d}.bf-sec[data-s=inbox]{grid-area:i}.bf-sec[data-s=orders]{grid-area:o}.bf-sec[data-s=news]{grid-area:n}
.bf-big{font:300 clamp(40px,4vw,54px)/1 var(--bf-font);color:var(--hp-hi);letter-spacing:-.01em}
.bf-big small{font:500 15px var(--bf-font);color:var(--hp-dim);margin-left:4px;letter-spacing:.02em}
.bf-sub{font:400 15px/1.35 var(--bf-font);color:var(--hp-ink);margin-top:4px}
.bf-sub::first-letter{text-transform:uppercase}
.bf-wx{display:flex;align-items:center;gap:16px}
.bf-wx .wi{width:68px;height:68px;flex:none;filter:drop-shadow(0 0 10px var(--gl))}
.bf-hl{display:flex;gap:6px 16px;font:500 13px/1.3 var(--bf-font);color:var(--hp-ink);margin-top:10px;flex-wrap:wrap}
.bf-hl span{white-space:nowrap}.bf-hl i{font-style:normal;color:var(--hp-dim);margin-right:4px;font-weight:500}
.bf-cw{position:relative;height:110px;margin-top:8px}
.bf-curve{position:absolute;left:0;right:0;top:16px;width:100%;height:68px;overflow:visible}
.bf-curve .ln{fill:none;stroke:var(--g2);stroke-width:1.2;vector-effect:non-scaling-stroke;stroke-dasharray:1200;stroke-dashoffset:1200;animation:bfdraw 2.4s .5s ease-out forwards}
.bf-curve .ar{fill:url(#bfgrad);opacity:0;animation:bffade 1.4s 1.6s forwards}
.bf-curve .rn{fill:rgba(120,180,255,.6);transform-origin:bottom;transform-box:fill-box;transform:scaleY(0);animation:bfgrow .7s cubic-bezier(.2,.8,.2,1) forwards}
.bf-cw .tv,.bf-cw .tt{position:absolute;transform:translateX(-50%);white-space:nowrap;font:600 12px/1 var(--bf-font)}
.bf-cw .tv{color:var(--hp-hi);opacity:0;animation:bffade .5s forwards}
.bf-cw .tt{bottom:0;font-weight:500;color:var(--hp-dim)}
.bf-cw .tv:first-of-type,.bf-cw .tt:first-of-type{transform:none}
@keyframes bfdraw{to{stroke-dashoffset:0}}@keyframes bffade{to{opacity:1}}@keyframes bfgrow{to{transform:scaleY(1)}}
@keyframes bfpulse2{50%{opacity:.35}}
.bf-ring{display:flex;align-items:center;gap:18px}
.bf-rg{position:relative;width:92px;height:92px;flex:none}
.bf-rg svg{width:100%;height:100%;overflow:visible}
.bf-rg .tr{fill:none;stroke:var(--gl);stroke-width:1}
.bf-rg .ar2{fill:none;stroke:var(--g);stroke-width:1.6;stroke-linecap:round;filter:drop-shadow(0 0 6px var(--g));transition:stroke-dashoffset 2s cubic-bezier(.2,.8,.2,1);transform:rotate(-90deg);transform-origin:50% 50%}
.bf-rg .c{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center}
.bf-rg .c b{font:300 34px/1 var(--bf-font);color:var(--hp-hi)}
.bf-rg .c small{font:600 11px/1 var(--bf-font);letter-spacing:.14em;color:var(--hp-dim);margin-top:5px}
.bf-accts{display:flex;flex-direction:column;gap:8px;font-size:14px;min-width:0;flex:1}
.bf-accts div{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 8px;align-items:baseline}
.bf-accts span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--hp-ink)}
.bf-accts b{font-weight:600;color:var(--hp-hi)}
.bf-accts u{grid-column:1/-1;height:2px;background:var(--line);text-decoration:none;position:relative;overflow:hidden;border-radius:2px}
.bf-accts u::after{content:"";position:absolute;inset:0;width:var(--w);background:var(--g);box-shadow:0 0 6px var(--g);transform-origin:left;transform:scaleX(0);animation:bfbar 1.4s .4s cubic-bezier(.2,.8,.2,1) forwards}
.bf-accts .urg{font:600 13px var(--bf-font);color:#ff9aa3}
@keyframes bfbar{to{transform:scaleX(1)}}
.bf-rows{list-style:none;margin:12px 0 0;padding:0;display:flex;flex-direction:column}
.bf-rows li{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:10px;align-items:baseline;padding:6px 0;border-bottom:.5px solid var(--line);font:400 15px/1.35 var(--bf-font);opacity:0;transform:translateX(-14px);animation:bfslide .6s cubic-bezier(.2,.8,.2,1) forwards;animation-delay:calc(.25s + var(--i) * .12s)}
.bf-rows li:last-child{border-bottom:0}
@keyframes bfslide{to{opacity:1;transform:none}}
.bf-rows li b{font-weight:600;color:var(--hp-hi);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:11em}
.bf-rows li span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--hp-ink)}
.bf-rows li em{font:500 12.5px var(--bf-font);font-style:normal;color:var(--hp-dim);white-space:nowrap}
.bf-rows li.urgent b::before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;background:#ff3045;box-shadow:0 0 8px #ff3045;margin-right:7px;vertical-align:1px;animation:bfpulse2 1.2s infinite}
.bf-rows li.over b{color:#ff9aa3}
.bf-rows li[data-url]{cursor:pointer}.bf-rows li[data-url]:hover span{color:var(--hp-hi)}
.bf-rows.tm li b{font-variant-numeric:tabular-nums;min-width:3.1em}
.bf-tag{font:600 11px var(--bf-font);letter-spacing:.12em;color:var(--g2);white-space:nowrap;min-width:6.2em}
.bf-tl{position:relative;height:50px;margin:0 2px 2px}
.bf-tl .axis{position:absolute;left:0;right:0;top:22px;height:1px;background:linear-gradient(90deg,transparent,var(--g) 6%,var(--g) 94%,transparent);opacity:.5}
.bf-tl .tick{position:absolute;top:31px;font:500 11.5px var(--bf-font);color:var(--hp-dim);transform:translateX(-50%)}
.bf-tl .tick::before{content:"";position:absolute;left:50%;top:-8px;width:1px;height:5px;background:var(--gl)}
.bf-tl .ev{position:absolute;top:15px;height:5px;min-width:8px;background:linear-gradient(90deg,rgba(var(--c-rgb,255,60,80),.9),rgba(var(--c-rgb,255,60,80),.4));box-shadow:0 0 10px var(--gl);border-radius:3px;transform-origin:left;transform:scaleX(0);animation:bfgrowx .9s cubic-bezier(.2,.8,.2,1) forwards;animation-delay:calc(.4s + var(--i) * .15s)}
@keyframes bfgrowx{to{transform:scaleX(1)}}
.bf-tl .dia{position:absolute;top:13px;width:9px;height:9px;margin-left:-4.5px;background:var(--g2);box-shadow:0 0 8px var(--g);transform:rotate(45deg) scale(0);animation:bfpop .5s forwards;animation-delay:calc(.6s + var(--i) * .15s)}
@keyframes bfpop{to{transform:rotate(45deg) scale(1)}}
.bf-tl .now{position:absolute;top:2px;height:30px;width:1.5px;margin-left:-.75px;background:var(--hp-hi);box-shadow:0 0 10px rgba(255,255,255,.7);transition:left 1s}
.bf-tl .now::before{content:"NOW";position:absolute;top:-1px;left:6px;font:600 11px/1 var(--bf-font);letter-spacing:.12em;color:var(--hp-hi)}
.bf-cols{display:grid;grid-template-columns:1.15fr 1fr;gap:0 28px}
.bf-cols .bf-rows{margin-top:6px}
.bf-ord{display:flex;align-items:flex-end;gap:10px 22px;flex-wrap:wrap}
.bf-ord .rev{font:600 20px/1.2 var(--bf-font);color:var(--g2);margin-top:6px}
.bf-ship{font:600 12.5px/1 var(--bf-font);letter-spacing:.08em;color:#ffc2c8;padding:6px 10px;border:.5px solid rgba(255,80,95,.55);border-radius:20px;margin-bottom:4px;white-space:nowrap}
.bf-ship::before{content:"";display:inline-block;width:6px;height:6px;border-radius:50%;background:#ff3045;box-shadow:0 0 8px #ff3045;margin-right:7px;vertical-align:1px;animation:bfpulse2 1.6s infinite}
.bf-bars{display:flex;align-items:flex-end;gap:7px;height:66px;margin-top:8px}
.bf-bars div{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;min-width:0}
.bf-bars i{display:block;width:100%;height:var(--h);min-height:2px;background:linear-gradient(0deg,rgba(var(--c-rgb,255,60,80),.2),rgba(var(--c-rgb,255,60,80),.85));border-radius:2px 2px 0 0;transform-origin:bottom;transform:scaleY(0);animation:bfgrow .9s cubic-bezier(.2,.8,.2,1) forwards;animation-delay:calc(.3s + var(--i) * .08s)}
.bf-bars div.today i{background:linear-gradient(0deg,rgba(255,255,255,.25),#fff);box-shadow:0 0 12px var(--gl)}
.bf-bars b{font:600 12px var(--bf-font);margin-bottom:4px;color:var(--hp-hi);opacity:0;animation:bffade .4s forwards;animation-delay:calc(1s + var(--i) * .08s)}
.bf-bars span{font:500 11px var(--bf-font);letter-spacing:.06em;color:var(--hp-dim);margin-top:5px}
.bf-bars div.today span{color:var(--hp-hi)}
.bf-off{display:flex;align-items:center;gap:14px;font:400 15px/1.4 var(--bf-font);color:var(--hp-dim)}
.bf-off b{font-weight:600;color:var(--hp-ink)}
.bf-off svg{width:46px;height:46px;flex:none}
.bf-off circle{fill:none;stroke:var(--gl);stroke-width:1;stroke-dasharray:3 5;animation:bfspin 14s linear infinite;transform-origin:50% 50%}
@keyframes bfspin{to{transform:rotate(360deg)}}
.bf-focus{margin:16px auto 0;max-width:860px;text-align:center;font:500 clamp(16px,1.4vw,19px)/1.45 var(--bf-font);padding:12px 22px;color:var(--hp-hi);border-radius:12px;opacity:0;transform:translateY(10px);transition:opacity .8s,transform .8s,background .6s}
.bf-focus.in{opacity:1;transform:none}
.bf-focus b{font:600 12px var(--bf-font);letter-spacing:.18em;color:var(--g2);display:block;margin-bottom:6px}
.bf-focus.live{background:var(--hp-plate-soft)}
@media(max-width:900px){.bf-hd{justify-content:flex-start;gap:6px 18px}.bf-grid{grid-template-columns:minmax(0,1fr);grid-template-areas:"w" "d" "i" "o" "n";gap:18px}.bf{padding:6px 18px 40px}.bf-steps{display:none}.bf-cols{grid-template-columns:minmax(0,1fr)}.bf-hi b{white-space:normal;width:auto;animation:none}.bf-hi span{letter-spacing:.08em}.bf-clock{font-size:54px}.bf-sec{margin:0 -10px;padding:14px 10px 8px}.bf-rows li b{max-width:9em}}
`;
  document.head.append(css);

  /* ---------------- helpers ---------------- */
  function countUp(el, to, ms = 1400, fmt = n => String(n)) {
    if (!el) return; const t0 = performance.now(), from = 0;
    const step = t => { const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(Math.round(from + (to - from) * e)); if (k < 1 && el.isConnected) requestAnimationFrame(step) };
    requestAnimationFrame(step);
  }
  const off = (what, hint) => `<div class="bf-off"><svg viewBox="0 0 60 60"><circle cx="30" cy="30" r="24"/></svg><div><b>${esc(what)}</b><br>${esc(hint || '')}</div></div>`;
  const money = (n, c) => (CUR[c] || (c ? c + ' ' : '£')) + Number(n || 0).toLocaleString('en-GB');
  const short = s => String(s || '').split(/ [–—-] /)[0];

  /* ---------------- sections ---------------- */
  function weatherHTML(w) {
    if (!w || w.error) return `<h4>WEATHER</h4>${off('Weather unavailable', w?.error || '')}`;
    const H = w.hourly || [], n = H.length, W = 300, Hc = 62, VH = 90, PH = 74, TOP = 16; // curve in 0..62, rain bars below
    const tMin = Math.min(...H.map(h => h.temp)) - 1, tMax = Math.max(...H.map(h => h.temp)) + 1;
    const x = i => n > 1 ? i * W / (n - 1) : 0, y = t => 6 + (Hc - 12) * (1 - (t - tMin) / Math.max(1, tMax - tMin));
    const px = i => (x(i) / W * 100).toFixed(2) + '%', py = t => (TOP + y(t) / VH * PH);
    const line = H.map((h, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(h.temp).toFixed(1)}`).join(' ');
    const rain = H.map((h, i) => h.pop > 5 ? `<rect class="rn" x="${(x(i) - 5).toFixed(1)}" y="${(VH - h.pop * .25).toFixed(1)}" width="10" height="${(h.pop * .25).toFixed(1)}" style="animation-delay:${(.8 + i * .05).toFixed(2)}s"/>` : '').join('');
    const edge = i => i === 0 ? 'transform:none;' : i === n - 1 ? 'transform:translateX(-100%);' : '';
    const lbl = H.map((h, i) => i % 3 === 0 ? `<span class="tt" style="left:${px(i)};${edge(i)}">${esc(h.t)}</span><span class="tv" style="left:${px(i)};top:${(py(h.temp) - 17).toFixed(1)}px;${edge(i)}animation-delay:${(1 + i * .08).toFixed(2)}s">${h.temp}°</span>` : '').join('');
    return `<h4>WEATHER · ${esc(String(w.place).toUpperCase())}</h4>
      <div class="bf-wx">${UI.weatherIcon ? UI.weatherIcon(w.code, w.isDay) : ''}<div><div class="bf-big"><span data-count="${w.temp}">0</span>°<small>C</small></div><div class="bf-sub">${esc(w.desc)} · feels like ${w.feels}°</div></div></div>
      <div class="bf-hl"><span><i>High</i>${w.hi}°</span><span><i>Low</i>${w.lo}°</span><span><i>Rain</i>${w.rain}%${w.rainFrom ? ` <i>from</i>${esc(w.rainFrom)}` : ''}</span><span><i>Wind</i>${w.wind} km/h</span><span><i>Sun</i>${esc(w.sunrise || '')}–${esc(w.sunset || '')}</span></div>
      <div class="bf-cw"><svg class="bf-curve" viewBox="0 0 ${W} ${VH}" preserveAspectRatio="none" style="height:${PH}px;top:${TOP}px"><defs><linearGradient id="bfgrad" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="rgba(var(--c-rgb,255,60,80),.3)"/><stop offset="1" stop-color="rgba(var(--c-rgb,255,60,80),0)"/></linearGradient></defs>
        <path class="ar" d="${line} L${W},${Hc} L0,${Hc} Z"/><path class="ln" d="${line}"/>${rain}</svg>${lbl}
      </div>`;
  }

  function inboxHTML(i) {
    if (!i || !i.connected) return `<h4>INBOX</h4>${off('Gmail not linked', i?.hint || 'Connect the server to see your inboxes.')}`;
    const C = 2 * Math.PI * 46, max = Math.max(1, ...i.accounts.map(a => a.unread || 0));
    const frac = Math.min(1, (i.unread || 0) / 40);
    return `<h4>INBOX</h4>
      <div class="bf-ring"><div class="bf-rg"><svg viewBox="0 0 100 100"><circle class="tr" cx="50" cy="50" r="46"/><circle class="ar2" cx="50" cy="50" r="46" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${C.toFixed(1)}" data-off="${(C * (1 - Math.max(.04, frac))).toFixed(1)}"/></svg><div class="c"><b data-count="${i.unread || 0}">0</b><small>NEW TODAY</small></div></div>
        <div class="bf-accts">${i.accounts.map(a => `<div><span>${esc(a.label)}${a.error ? ' ⚠' : ''}</span><b>${a.unread || 0}${a.more ? '+' : ''}</b><u style="--w:${Math.round(100 * (a.unread || 0) / max)}%"></u></div>`).join('')}${i.urgent ? `<div><span class="urg">${i.urgent} look${i.urgent === 1 ? 's' : ''} urgent</span></div>` : ''}</div></div>
      <ul class="bf-rows">${i.top.slice(0, 3).map((m, k) => `<li class="${m.urgent ? 'urgent' : ''}" style="--i:${k}"><b>${esc(m.from)}</b><span>${esc(m.subject)}</span><em></em></li>`).join('') || '<li style="--i:0"><b>All quiet</b><span>nothing new since yesterday</span><em></em></li>'}</ul>`;
  }

  function dayHTML(d, at) {
    if (!d) return `<h4>TODAY</h4>${off('No schedule', '')}`;
    const timed = d.items.filter(x => !x.allDay);
    const hourOf = ms => { const [h, m] = hm(ms, zone()); return h + m / 60 };
    let h0 = 6, h1 = 23; for (const x of timed) { h0 = Math.min(h0, Math.floor(hourOf(x.start))); h1 = Math.max(h1, Math.ceil(hourOf(x.end || x.start))) }
    h1 = Math.min(24, h1);
    const pos = ms => Math.max(0, Math.min(100, (hourOf(ms) - h0) / (h1 - h0) * 100));
    const ticks = []; for (let h = h0; h <= h1; h += (h1 - h0 > 12 ? 3 : 2)) ticks.push(`<div class="tick" style="left:${((h - h0) / (h1 - h0) * 100).toFixed(2)}%">${pad(h % 24)}</div>`);
    const marks = timed.map((x, k) => x.kind === 'event'
      ? `<div class="ev" style="--i:${k};left:${pos(x.start).toFixed(2)}%;width:${Math.max(1, pos(x.end || x.start + 36e5) - pos(x.start)).toFixed(2)}%"></div>`
      : `<div class="dia" style="--i:${k};left:${pos(x.start).toFixed(2)}%"></div>`).join(''); // titles live in the list below, so nothing overlaps
    const list = d.items.map((x, k) => `<li style="--i:${k}"><b>${esc(x.time)}</b><span>${esc(x.title)}${x.location ? ' · ' + esc(x.location) : ''}</span><em>${x.kind === 'event' ? '' : esc(x.kind)}</em></li>`).join('');
    const tasks = d.tasks.map((t, k) => `<li class="${t.overdue ? 'over' : ''}" style="--i:${k + d.items.length}"><b>${t.overdue ? 'Overdue' : 'Due'}</b><span>${esc(t.title)}</span><em>${esc(t.area || '')}</em></li>`).join('');
    return `<h4>TODAY${d.calendar ? '' : ' <small>calendar not linked</small>'}</h4>
      <div class="bf-tl" data-h0="${h0}" data-h1="${h1}"><div class="axis"></div>${ticks.join('')}${marks}<div class="now" style="left:${pos(at || Date.now()).toFixed(2)}%"></div></div>
      <div class="bf-cols"><ul class="bf-rows tm">${list || '<li style="--i:0"><b>Clear</b><span>Nothing scheduled</span><em></em></li>'}</ul><ul class="bf-rows">${tasks || '<li style="--i:1"><b>Tasks</b><span>Nothing due</span><em></em></li>'}</ul></div>`;
  }

  function ordersHTML(o) {
    if (!o || !o.connected) return `<h4>STEEL AND SAP · ORDERS</h4>${off('Shop not linked', o?.hint || 'Connect the server to see orders.')}`;
    return o.stores.map(s => {
      if (s.error) return `<h4>${esc(String(s.label).toUpperCase())} · ORDERS</h4>${off('Shop unreachable', s.error)}`;
      const mx = Math.max(1, ...s.days.map(d => d.n));
      const dn = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
      return `<h4>${esc(String(s.label).toUpperCase())} · ORDERS</h4>
        <div class="bf-ord"><div><div class="bf-big"><span data-count="${s.new}">0</span><small>new orders · 24h</small></div><div class="rev" data-count="${s.revenue}" data-money="${esc(s.currency)}">${money(0, s.currency)}</div></div>${s.unfulfilled ? `<div class="bf-ship">${s.unfulfilled} to ship</div>` : ''}</div>
        <div class="bf-bars">${s.days.map((d, k) => `<div class="${k === s.days.length - 1 ? 'today' : ''}"><b style="--i:${k}">${d.n}</b><i style="--i:${k};--h:${Math.round(100 * d.n / mx)}%"></i><span>${dn[new Date(d.day + 'T12:00').getDay()]}</span></div>`).join('')}</div>
        <ul class="bf-rows">${s.recent.slice(0, 3).map((r, k) => `<li style="--i:${k}"><b>${esc(r.name)}</b><span>${esc(r.item)}</span><em>${money(r.total, s.currency)}</em></li>`).join('')}</ul>`;
    }).join('');
  }

  function newsHTML(n) {
    if (!n || !n.length) return `<h4>NEWS</h4>${off('No headlines', 'News needs the Jarvis server.')}`;
    return `<h4>NEWS</h4><ul class="bf-rows">${n.slice(0, 7).map((x, k) => `<li style="--i:${k}" data-url="${esc(UI.safeUrl(x.url))}"><span class="bf-tag">${esc(String(x.section).toUpperCase())}</span><span>${esc(short(x.title))}</span><em>${esc(String(x.source || '').slice(0, 14))}</em></li>`).join('')}</ul>`;
  }

  /* ---------------- the panel ---------------- */
  const ORDER = ['weather', 'inbox', 'day', 'orders', 'news'];
  UI.registerPanel('brief', (b, d, h) => {
    const B = d.brief || {};
    if (B.tz) { lastTz = B.tz; try { J.store?.set('liveTz', B.tz) } catch {} }
    const time = new Date();
    b.innerHTML = `<div class="bf">
      <header class="bf-hd hp-own-title"><div class="bf-clock">${pad(hm(time, zone(B))[0])}<i>:</i>${pad(hm(time, zone(B))[1])}</div>
        <div class="bf-hi"><b>${esc(J.hi(B.greeting || 'Good morning').toUpperCase())}</b><span>${esc(String(B.date || time.toDateString()).toUpperCase())}${B.weather?.place ? ' · ' + esc(String(B.weather.place).toUpperCase()) : ''}</span></div>
        <div class="bf-steps">${ORDER.map(s => `<i data-st="${s}"></i>`).join('')}</div></header>
      <div class="bf-grid">
        <section class="bf-sec" data-s="weather">${weatherHTML(B.weather)}</section>
        <section class="bf-sec" data-s="day">${dayHTML(B.day, B.at)}</section>
        <section class="bf-sec" data-s="inbox">${inboxHTML(B.inbox)}</section>
        <section class="bf-sec" data-s="orders">${ordersHTML(B.orders)}</section>
        <section class="bf-sec" data-s="news">${newsHTML(B.news)}</section>
      </div>
      ${B.focus ? `<div class="bf-focus" data-s="focus"><b>PRIORITY</b>${esc(B.focus.replace(/^priority today:\s*/i, ''))}</div>` : ''}
    </div>`;
    const root = b.querySelector('.bf');
    root.querySelectorAll('li[data-url]').forEach(li => li.onclick = () => { const u = li.dataset.url; if (u) window.open(u, '_blank', 'noopener') });
    // assemble: sections materialise one after another
    root.querySelectorAll('.bf-sec').forEach((s, k) => setTimeout(() => reveal(s), 250 + k * 260));
    // clock + "now" line keep moving while the brief is open
    const tl = root.querySelector('.bf-tl');
    const iv = setInterval(() => {
      if (!root.isConnected) return clearInterval(iv);
      const t = new Date(), [th, tm] = hm(t, zone(B)); root.querySelector('.bf-clock').innerHTML = `${pad(th)}<i>:</i>${pad(tm)}`;
      if (tl) { const h0 = +tl.dataset.h0, h1 = +tl.dataset.h1, x = (th + tm / 60 - h0) / (h1 - h0) * 100; tl.querySelector('.now').style.left = Math.max(0, Math.min(100, x)) + '%' }
    }, 20000);
    h.cleanup.push(() => clearInterval(iv));
    h.brief = { root, highlight: s => highlight(root, s), done: () => root.classList.remove('reading') };
  });
  function reveal(s) {
    if (s.classList.contains('in')) return;
    s.classList.add('in');
    s.querySelectorAll('[data-count]').forEach(el => { const m = el.dataset.money; countUp(el, +el.dataset.count, 1500, m != null ? n => money(n, m) : String) });
    s.querySelectorAll('.ar2[data-off]').forEach(c => requestAnimationFrame(() => c.style.strokeDashoffset = c.dataset.off));
  }
  function highlight(root, s) {
    root.classList.add('reading');
    root.querySelectorAll('.live').forEach(e => e.classList.remove('live'));
    if (!s) return;
    const el = s === 'focus' ? root.querySelector('.bf-focus') : root.querySelector(`.bf-sec[data-s="${s}"]`);
    if (el) { el.classList.add('in', 'live'); if (el.classList.contains('bf-sec')) reveal(el); if (innerWidth < 900 || el.offsetTop > root.clientHeight) el.scrollIntoView({ behavior: 'smooth', block: 'center' }) }
    root.querySelectorAll('.bf-steps i').forEach(i => i.classList.toggle('on', ORDER.indexOf(i.dataset.st) <= ORDER.indexOf(s) || s === 'focus'));
  }

  /* ---------------- playback ---------------- */
  // Everything is voice-driven: while the brief plays you can say "next", "go back", "repeat that",
  // "stop", "read my emails", "tell me more about the second story". Nothing needs a tap.
  let run = 0, lastId = '', cur = null; // cur = { h, B, steps, pos, run }
  async function play(B, { speak = true } = {}) {
    if (!B) return;
    if (B.id && B.id === lastId && Date.now() - (B.at || 0) < 60e3 && document.querySelector('.win[data-kind="brief"]')) return; // already on screen
    lastId = B.id || '';
    const me = ++run;
    const h = UI.open({ type: 'brief', id: 'brief', kind: 'brief', title: 'MORNING BRIEF', size: 'max', brief: B });
    h?.pin?.(true); // stays up while it plays, no touching needed
    if (!speak) { setTimeout(() => h?.pin?.(false), 1000); return }
    if (!window.JLive?.on?.()) await sleep(900); // live: speak at once, while the brain's answer is still being gathered
    const L = { ...(B.lines || {}) };
    L.intro = `${J.hi(B.greeting || 'Good morning')}. It's ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZone: zone(B) })}, ${B.date || ''}.`;
    const steps = ['intro', ...ORDER, 'focus'].filter(s => L[s]).map(s => ({ s, text: L[s] }));
    cur = { h, B, steps, pos: 0, run: me };
    // Live voice on: hand the whole brief over in one go so it's spoken as one flowing answer (line by line it
    // would queue separate "say this" cues that talk over each other), and move the highlight along with it.
    if (window.JLive?.on?.()) {
      J.say(steps.map(x => x.text).join(' '));
      while (cur && cur.run === me && cur.pos < steps.length && h?.brief?.root?.isConnected) {
        const { s, text } = steps[cur.pos]; h.brief.highlight(s === 'intro' ? null : s);
        await sleep(Math.min(9000, 900 + text.length * 62)); // about the pace of speech
        if (cur && cur.run === me) cur.pos++;
      }
      if (me === run) { h?.brief?.done(); h?.pin?.(false); if (cur?.run === me) cur.after = true }
      return;
    }
    while (cur && cur.run === me && cur.pos < steps.length) {
      if (!h?.brief?.root?.isConnected) break;
      const { s, text } = steps[cur.pos];
      h.brief.highlight(s === 'intro' ? null : s);
      const at = cur.pos, t0 = Date.now();
      await J.say(text);
      if (!cur || cur.run !== me) return;
      if (cur.pos !== at) continue; // "next", "go back" or "repeat" moved the cursor
      const left = Math.min(2600, 700 + text.length * 25) - (Date.now() - t0); if (left > 0) await sleep(left); // pace visuals when muted
      if (cur && cur.run === me && cur.pos === at) cur.pos++;
    }
    if (me === run) { h?.brief?.done(); h?.pin?.(false); if (cur?.run === me) cur.after = true }
  }
  const jump = d => { if (!cur || cur.after) return false; cur.pos = Math.max(0, Math.min(cur.steps.length, cur.pos + d)); try { speechSynthesis.cancel() } catch {} return true };
  const active = () => !!(cur && document.querySelector('.win[data-kind="brief"]'));
  // only claims the words while a brief is on screen, so "next" etc. still reach slides and music otherwise
  const whenBrief = re => ({ [Symbol.match]: str => (active() ? str.match(re) : null) });
  J.addIntent(whenBrief(/^(?:next|skip(?: (?:it|that|this))?|move on|carry on|go on|next one|next section)$/), () => { jump(1) });
  J.addIntent(whenBrief(/^(?:go back|back|previous|say (?:that|it) again|repeat(?: that| it)?|again|what was that)$/), m => { jump(/^(go back|back|previous)$/.test(m[0]) ? -1 : 0) });
  J.addIntent(whenBrief(/^(?:stop|enough|that'?s (?:enough|all|it)|thanks?(?: you)?|cheers|close(?: (?:it|that|the brief(?:ing)?))?|got it|ok(?:ay)?|shut up|quiet)$/), () => { run++; cur = null; try { speechSynthesis.cancel() } catch {} UI.close('brief'); return J.say('Okay.') });
  const ORD = { first: 0, '1st': 0, one: 0, second: 1, '2nd': 1, two: 1, third: 2, '3rd': 2, three: 2, fourth: 3, four: 3, fifth: 4, five: 4, last: -1, top: 0 };
  J.addIntent(whenBrief(/^(?:read(?: me)?|what are|go through) (?:my |the )?(?:e-?mails?|inbox|mail)$/), () => {
    const t = cur.B.inbox?.top || []; if (!t.length) return J.say(cur.B.inbox?.connected ? 'Nothing new since yesterday.' : 'Your Gmail is not linked yet.');
    run++; cur.after = true; cur.h?.brief?.highlight('inbox');
    return J.say(t.slice(0, 5).map((m, i) => `${i + 1}. ${m.from}: ${m.subject.replace(/^(re|fwd?):\s*/i, '')}${m.urgent ? ', flagged' : ''}.`).join(' '));
  });
  J.addIntent(whenBrief(/^(?:tell me |read me )?(?:more )?(?:about |on )?(?:the )?(first|second|third|fourth|fifth|last|top|1st|2nd|3rd|one|two|three|four|five) (?:story|headline|news(?: story)?|article)$|^(?:more on|tell me more about) (?:the )?(?:news|headline)$/), m => {
    const n = cur.B.news || []; if (!n.length) return J.say('No headlines this morning.');
    const i = m[1] ? ORD[m[1]] : 0, x = n.at(i) || n[0];
    run++; cur.after = true;
    return J.run(`tell me more about this news story: ${short(x.title)}`); // the brain looks it up
  });
  J.addIntent(whenBrief(/^(?:read(?: me)?|what are) (?:my |the |today'?s )?orders$/), () => {
    const s = (cur.B.orders?.stores || []).filter(x => !x.error); if (!s.length) return J.say('The shop is not linked yet.');
    run++; cur.after = true; cur.h?.brief?.highlight('orders');
    return J.say(s.flatMap(x => x.recent.slice(0, 4).map(r => `${r.name}, ${r.item || 'order'}, ${money(r.total, x.currency)}${r.status ? ', ' + r.status : ''}.`)).join(' ') || 'No recent orders.');
  });

  async function fetchBrief(fresh) {
    const t = tok();
    if (t) {
      try {
        const r = await fetch('api/brief?' + new URLSearchParams({ ...(fresh ? { fresh: '1' } : {}), ...(J.tz?.() ? { tz: J.tz() } : {}) }), { headers: { authorization: 'Bearer ' + t } });
        if (r.ok) return await r.json();
      } catch {}
    }
    return localBrief();
  }
  // No server: weather (Open-Meteo is keyless and CORS-friendly) and the time, nothing private.
  async function localBrief() {
    const city = J.store.get('homeCity', 'London');
    const B = { id: 'local' + Date.now(), at: Date.now(), tz: J.tz?.(), greeting: hm(Date.now(), J.tz?.())[0] < 12 ? 'Good morning' : hm(Date.now(), J.tz?.())[0] < 18 ? 'Good afternoon' : 'Good evening', date: new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: J.tz?.() }), inbox: { connected: false, hint: 'Add your Jarvis token in settings to see email.' }, orders: { connected: false, hint: 'Add your Jarvis token in settings to see orders.' }, day: { calendar: false, items: [], tasks: [] }, news: [] };
    try {
      const g = await (await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&name=' + encodeURIComponent(city))).json(), p = g.results[0];
      const w = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day&hourly=temperature_2m,precipitation_probability,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset&forecast_days=2&timezone=auto`)).json();
      const i0 = Math.max(0, w.hourly.time.findIndex(t => t >= w.current.time.slice(0, 13)));
      const hourly = w.hourly.time.slice(i0, i0 + 15).map((t, k) => ({ t: t.slice(11, 16), temp: Math.round(w.hourly.temperature_2m[i0 + k]), pop: w.hourly.precipitation_probability[i0 + k] ?? 0, code: w.hourly.weather_code[i0 + k] }));
      const desc = { 0: 'clear', 1: 'mainly clear', 2: 'partly cloudy', 3: 'overcast', 45: 'fog', 48: 'fog' }[w.current.weather_code] || (UI.weatherCat ? UI.weatherCat(w.current.weather_code) : '');
      B.weather = { place: p.name, temp: Math.round(w.current.temperature_2m), feels: Math.round(w.current.apparent_temperature), code: w.current.weather_code, isDay: !!w.current.is_day, desc, wind: Math.round(w.current.wind_speed_10m), hi: Math.round(w.daily.temperature_2m_max[0]), lo: Math.round(w.daily.temperature_2m_min[0]), rain: w.daily.precipitation_probability_max[0] ?? 0, sunrise: w.daily.sunrise[0].slice(11, 16), sunset: w.daily.sunset[0].slice(11, 16), rainFrom: hourly.find(h => h.pop >= 50)?.t || null, hourly };
      B.lines = { weather: `${p.name}: ${B.weather.temp} degrees and ${desc}, heading for ${B.weather.hi}.${B.weather.rainFrom ? ` Rain likely from ${B.weather.rainFrom}.` : ''}`, day: 'Link me to the server and I can brief you on email, orders and news as well.' };
    } catch { B.weather = { error: 'offline' } }
    return B;
  }

  async function brief(fresh) {
    if (!document.querySelector('.win[data-kind="brief"]')) J.filler?.();
    return play(await fetchBrief(fresh));
  }
  window.JarvisBrief = { play, brief };
  J.addIntent(/^(?:(?:good )?morning(?:,? jarvis)?|(?:give me |run |start |show me |read me )?(?:my |the |a |today'?s )?(?:daily |morning )?(?:brief|briefing|rundown|sitrep)(?: (?:me|please))?|brief me(?: on (?:today|my day))?|what(?:'s| is| does) (?:on )?(?:my day|today)(?: look like)?|how(?:'s| does) (?:my day|today) look(?:ing)?)\??$/, () => brief(false));
  J.addIntent(/^(?:refresh|update|re-?run) (?:my |the )?(?:morning )?brief(?:ing)?$/, () => brief(true));

  // the server's morning check-in, the brain's morning_brief tool and the alarm all land here
  window.addEventListener('jarvis:brief', e => play(e.detail?.brief || e.detail, { speak: e.detail?.speak !== false }));
})();
