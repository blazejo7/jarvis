// Money (server/everyday/money.js, tool convert_money): the two amounts side by side with money flowing between
// them, the result counting up, and the 30-day rate drawing in with the best and worst of the month marked.
// While it is open: "and 10,000?", "what about 50 quid", "the other way", "what's the rate".
(() => {
  const J = window.J, UI = window.JarvisUI, EV = window.EV; if (!J || !UI || !EV) return;
  const esc = EV.esc;
  const tok = () => { try { return localStorage.getItem('jarvis.serverToken') || '' } catch { return '' } };
  const css = document.createElement('style');
  css.textContent = `
.fxp{padding-top:30px;padding-bottom:38px}
.fxp{gap:10px}
.fxp-pair{position:relative;display:grid;grid-template-columns:1fr 1.1fr 1.3fr;align-items:center;gap:8px;min-height:120px}
.fxp.narrow .fxp-pair{grid-template-columns:1fr;grid-template-rows:auto 70px auto;text-align:center}
.fxp-a small,.fxp-b small{display:block;font:400 10px var(--evf);letter-spacing:.26em;text-transform:uppercase;color:rgba(var(--c-rgb),1);margin-bottom:4px}
.fxp-a .v{font:200 clamp(26px,4vw,44px)/1 var(--evf);color:rgba(var(--c2-rgb),.95);font-variant-numeric:tabular-nums;animation:evin .6s both}
.fxp-b{text-align:right}.fxp.narrow .fxp-b{text-align:center}
.fxp-b .ev-big{font-size:clamp(40px,6.4vw,74px);animation:evin .6s both .15s}
.fxp-flow{position:relative;height:100%;min-height:60px}
.fxp-flow canvas{position:absolute;inset:0;width:100%;height:100%;-webkit-mask:linear-gradient(90deg,transparent,#000 18%,#000 82%,transparent);mask:linear-gradient(90deg,transparent,#000 18%,#000 82%,transparent)}
.fxp.narrow .fxp-flow canvas{-webkit-mask:linear-gradient(transparent,#000 20%,#000 80%,transparent);mask:linear-gradient(transparent,#000 20%,#000 80%,transparent)}
.fxp-rate{font:300 13px var(--evf);color:rgba(var(--c2-rgb),.85);display:flex;gap:18px;flex-wrap:wrap;align-items:baseline;animation:evin .6s both .35s}
.fxp-rate b{font:400 15px var(--evf);color:#fff}
.fxp-ch{position:relative;flex:1;min-height:110px;max-height:230px;margin:22px 0 22px}
.fxp-ch>svg{position:absolute;inset:0}
.fxp-m{position:absolute;transform:translate(-50%,-50%);pointer-events:none;animation:evin .6s both 1.5s}
.fxp-m i{display:block;width:9px;height:9px;border-radius:50%;margin:auto}
.fxp-m span{position:absolute;left:50%;transform:translateX(-50%);white-space:nowrap;font:400 10px var(--evf);letter-spacing:.12em;text-transform:uppercase}
.fxp-m.hi i{background:#5fe3a1;box-shadow:0 0 0 4px rgba(95,227,161,.18),0 0 12px #5fe3a1}.fxp-m.hi span{bottom:14px;color:#5fe3a1}
.fxp-m.lo i{background:rgba(var(--a-rgb),1);box-shadow:0 0 0 4px rgba(var(--a-rgb),.18),0 0 12px rgba(var(--a-rgb),1)}.fxp-m.lo span{top:14px;color:rgba(var(--a-rgb),1)}
.fxp-m.edge-l span{left:0;transform:none}.fxp-m.edge-r span{left:auto;right:0;transform:none}
.fxp-axis{display:flex;justify-content:space-between}
.fxp-wait{flex:1;display:grid;place-items:center;font:400 10px var(--evf);letter-spacing:.24em;text-transform:uppercase;color:rgba(var(--c2-rgb),.5);animation:evpulse 1.4s infinite}`;
  document.head.append(css);

  const NAME = { GBP: ['pound', 'pounds'], THB: ['baht', 'baht'], USD: ['dollar', 'dollars'], EUR: ['euro', 'euros'], PLN: ['złoty', 'złoty'], JPY: ['yen', 'yen'], AUD: ['Australian dollar', 'Australian dollars'] };
  const SYM = { GBP: '£', USD: '$', EUR: '€', JPY: '¥' };
  const WORDS = { baht: 'THB', pound: 'GBP', pounds: 'GBP', quid: 'GBP', sterling: 'GBP', dollar: 'USD', dollars: 'USD', bucks: 'USD', euro: 'EUR', euros: 'EUR', zloty: 'PLN', yen: 'JPY' };
  const dpOf = (n, c) => (['JPY', 'KRW', 'VND', 'IDR'].includes(c) || Math.abs(n) >= 1000) ? 0 : 2;
  const fmt = (n, c, dp = dpOf(n, c)) => EV.money(n, c, dp);
  const sayAmt = (n, c) => { const dp = dpOf(n, c), t = Number(n).toLocaleString('en-GB', { minimumFractionDigits: dp, maximumFractionDigits: dp }); return SYM[c] ? SYM[c] + t : `${t} ${(NAME[c] || [c, c])[n === 1 ? 0 : 1]}` };
  const day = s => { const d = new Date(s + 'T12:00:00Z'); return isFinite(d) ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '' };
  const rp = r => r >= 100 ? r.toFixed(1) : r >= 1 ? r.toFixed(2) : r.toPrecision(3);

  /* ---------- particle stream between the two amounts ---------- */
  function stream(cv, vertical) {
    const ctx = cv.getContext('2d'), C = EV.rgb('--c-rgb'), A = EV.rgb('--a-rgb'); let w = 0, h = 0, raf = 0, ps = [];
    const size = () => { const r = cv.getBoundingClientRect(), k = devicePixelRatio || 1; w = r.width; h = r.height; cv.width = w * k; cv.height = h * k; ctx.setTransform(k, 0, 0, k, 0, 0) };
    const spawn = () => ({ t: 0, v: .004 + Math.random() * .008, o: (Math.random() - .5) * .7, r: .8 + Math.random() * 2, hot: Math.random() < .14, ph: Math.random() * 6 });
    for (let i = 0; i < 120; i++) { const p = spawn(); p.t = Math.random(); ps.push(p) }
    const tick = () => {
      if (!cv.isConnected) return; if (!w) size();
      ctx.clearRect(0, 0, w, h);
      const L = vertical ? h : w, S = vertical ? w : h;
      for (const p of ps) {
        p.t += p.v; if (p.t > 1) Object.assign(p, spawn());
        const along = p.t * L, across = S / 2 + Math.sin(p.t * Math.PI) * p.o * S * .9 * Math.sin(p.t * 6 + p.ph) * .5 + p.o * S * .25 * Math.sin(p.t * Math.PI);
        const x = vertical ? across : along, y = vertical ? along : across, a = Math.sin(p.t * Math.PI);
        ctx.beginPath(); ctx.fillStyle = `rgba(${p.hot ? A : C},${(.35 + .65 * a).toFixed(2)})`; ctx.shadowColor = `rgba(${p.hot ? A : C},1)`; ctx.shadowBlur = 8;
        ctx.arc(x, y, p.r * (.6 + a * .6), 0, 7); ctx.fill();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return { stop: () => cancelAnimationFrame(raf), size };
  }

  /* ---------- 30-day chart with best/worst markers ---------- */
  function chart(el, d) {
    const today = new Date().toISOString().slice(0, 10);
    const pts = (d.history || []).filter(p => isFinite(p[1])); if (!pts.length || pts.at(-1)[0] !== today) pts.push([today, d.rate]);
    if (pts.length < 3) { el.innerHTML = `<div class="fxp-wait">${d.history_pending ? 'Drawing the month' : 'No history for this pair'}</div>`; return }
    const vs = pts.map(p => p[1]), lo = Math.min(...vs), hi = Math.max(...vs), span = hi - lo || 1, H = 160;
    const pos = i => ({ x: i / (pts.length - 1) * 100, y: (H - 8 - (vs[i] - lo) / span * (H - 16)) / H * 100 });
    const iHi = vs.indexOf(hi), iLo = vs.indexOf(lo);
    const mk = (i, cls, lab) => { const p = pos(i); return `<div class="fxp-m ${cls}${p.x < 12 ? ' edge-l' : p.x > 88 ? ' edge-r' : ''}" style="left:${p.x}%;top:${p.y}%"><i></i><span>${lab} ${rp(vs[i])} · ${day(pts[i][0])}</span></div>` };
    el.innerHTML = EV.spark(vs, { w: 600, h: H }) + (hi > lo ? mk(iHi, 'hi', 'Best') + mk(iLo, 'lo', 'Worst') : '');
  }

  let cur = null;
  UI.registerPanel('fx', (b, d, h) => {
    const rate = +d.rate, amt = +d.amount || 1, res = amt * rate;
    b.innerHTML = `<div class="ev fxp"><div class="ev-k">Exchange · live</div>
      <div class="fxp-pair"><div class="fxp-a"><small>${esc(d.from)}</small><div class="v">${esc(fmt(amt, d.from))}</div></div>
        <div class="fxp-flow"><canvas></canvas></div>
        <div class="fxp-b"><small>${esc(d.to)}</small><div class="ev-big">${esc(fmt(0, d.to))}</div></div></div>
      <div class="fxp-rate"><span>1 ${esc(d.from)} = <b>${esc(rp(rate))}</b> ${esc(d.to)}</span><span>1 ${esc(d.to)} = <b>${esc(rp(1 / rate))}</b> ${esc(d.from)}</span>${d.at ? `<span>updated ${esc(EV.ago(d.at))}</span>` : ''}</div>
      <div class="fxp-ch"></div>
      <div class="ev-foot fxp-axis"><span>30 days</span><span>Say <b>and 10,000?</b> · <b>the other way</b></span><span>today</span></div></div>`;
    const root = b.firstChild, cv = root.querySelector('canvas'), big = root.querySelector('.ev-big');
    EV.countUp(big, res, { dp: dpOf(res, d.to), prefix: EV.money(0, d.to, 0).replace(/[\d.,]+$/, ''), ms: 1300, from: cur?.h === h && cur.d.to === d.to ? cur.last || 0 : 0 });
    let s = null;
    // The result is the hero: as big as its column allows, whatever the number of digits.
    const size = () => { const col = big.parentElement.clientWidth; if (col < 40) return; const len = EV.money(res, d.to, dpOf(res, d.to)).length; big.style.fontSize = Math.max(28, Math.min(root.classList.contains('narrow') ? 64 : 76, col / (len * .6))) + 'px' };
    const fit = () => { const n = !EV.wide(root); size(); const changed = root.classList.contains('narrow') !== n || !s; root.classList.toggle('narrow', n); if (changed) { s?.stop(); s = stream(cv, n) } else s.size() };
    const ro = new ResizeObserver(fit); ro.observe(root); fit();
    chart(root.querySelector('.fxp-ch'), d);
    cur = { d, h, root, last: res };
    h.cleanup.push(() => { ro.disconnect(); s?.stop(); if (cur?.h === h) cur = null });
    if (d.history_pending && tok()) fetch(`api/everyday/money/history?from=${encodeURIComponent(d.from)}&to=${encodeURIComponent(d.to)}`, { headers: { authorization: 'Bearer ' + tok() } })
      .then(r => r.json()).then(j => { if (cur?.h === h && j.history?.length) h.update({ history: j.history, history_pending: false }) }).catch(() => {});
  }, { safe: true });

  // Month context, today included: higher rate = more for your money.
  const mood = d => { const vs = [...(d.history || []).map(p => p[1]), d.rate]; if (vs.length < 3) return ''; const lo = Math.min(...vs), hi = Math.max(...vs); if (hi <= lo) return ''; const k = (d.rate - lo) / (hi - lo); return k > .85 ? ' Near the best rate this month.' : k < .15 ? ' Near the weakest rate this month.' : '' };
  function redo(next) {
    const d = { ...cur.d, ...next }; d.result = d.amount * d.rate;
    d.say = `${sayAmt(d.amount, d.from)} is about ${sayAmt(d.result, d.to)}.`;
    cur.h.setTitle?.(`${d.from} → ${d.to}`);
    cur.h.update(d);
    return J.say(d.say + (next.from ? mood(d) : ''));
  }
  const mult = w => ({ k: 1e3, grand: 1e3, thousand: 1e3, million: 1e6, m: 1e6, mil: 1e6, hundred: 100 }[w] || 1);
  const WN = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twenty: 20, fifty: 50, hundred: 100 };
  const open = () => !!(cur && document.body.contains(cur.h.body));
  const whenOpen = re => ({ [Symbol.match]: t => open() ? String(t).toLowerCase().trim().replace(/[?.!]+$/, '').match(re) : null });
  J.addIntent(whenOpen(/^(?:and|what about|how about|what'?s|and what about|ok and|now)?\s*[£$€฿]?\s*(\d[\d,]*(?:\.\d+)?|a|one|two|three|four|five|six|seven|eight|nine|ten|twenty|fifty|hundred)\s*(k|grand|thousand|million|mil|m|hundred)?\s*(baht|pounds?|quid|sterling|dollars?|bucks|euros?|zloty|yen|[a-z]{3})?(?: then| instead)?$/), m => {
    const n = (/^\d/.test(m[1]) ? parseFloat(m[1].replace(/,/g, '')) : WN[m[1]]) * mult(m[2]);
    if (!isFinite(n) || n <= 0) return null;
    const c = m[3] ? (WORDS[m[3]] || WORDS[m[3].replace(/s$/, '')] || m[3].toUpperCase()) : '';
    const d = cur.d;
    if (c && c === d.to) return redo({ amount: n, from: d.to, to: d.from, rate: 1 / d.rate, history: (d.history || []).map(p => [p[0], 1 / p[1]]) });
    if (c && c !== d.from) return window.brain?.ready() ? window.brain.ask(`convert ${n} ${c} to ${d.to}`) : J.say("I can only flip between these two for now.");
    return redo({ amount: n });
  });
  J.addIntent(whenOpen(/^(?:(?:and |now |do it |what about )?the other way(?: round| around)?|(?:flip|reverse|swap) it(?: round| around)?|other way round|the reverse|vice versa)(?: please)?$/), () => {
    const d = cur.d; return redo({ amount: d.amount, from: d.to, to: d.from, rate: 1 / d.rate, history: (d.history || []).map(p => [p[0], 1 / p[1]]) });
  });
  J.addIntent(whenOpen(/^(?:what'?s |and )?the rate(?: today| now)?$|^(?:is (?:it|that|this) a )?good rate$|^is now a good time(?: to (?:change|swap|exchange|convert))?(?: money)?$/), () => {
    const d = cur.d, strong = d.rate >= 1 ? [d.from, d.to, d.rate] : [d.to, d.from, 1 / d.rate]; cur.h.touch?.();
    return J.say(`A ${(NAME[strong[0]] || [strong[0]])[0]} gets you ${sayAmt(+strong[2].toFixed(2), strong[1])}.${mood(d) || ' About average for the month.'}`);
  });

  J.money = { test: { sayAmt, rp } };
})();
