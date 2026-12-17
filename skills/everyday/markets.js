// Market panel ('market', from the brain tool market_quote in server/everyday/markets.js): the price counting up,
// the move in green or scarlet, a line chart drawing in with a glowing endpoint and the range's high / low
// hairlines; for 2-4 symbols a comparison in % change with labelled lines.
// While it is open: "show the year", "past week", "today", "five years", "compare with Microsoft", "add gold".
(() => {
  const J = window.J, UI = window.JarvisUI, EV = window.EV; if (!J || !UI || !EV) return;
  const esc = EV.esc;
  const tok = () => { try { return localStorage.getItem('jarvis.serverToken') || '' } catch { return '' } };
  const api = async (path, body) => {
    const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok() }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'HTTP ' + r.status), { status: r.status }); return j;
  };

  const css = document.createElement('style');
  css.textContent = `
.mq{gap:6px;padding-bottom:34px}
.mq-top{display:flex;justify-content:space-between;align-items:flex-end;gap:18px;flex-wrap:wrap;animation:evin .7s both}
.mq-px{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap}
.mq-cur{font:300 14px var(--evf);letter-spacing:.12em;color:rgba(var(--c-rgb),1)}
.mq-ch{font:300 18px/1.3 var(--evf);font-variant-numeric:tabular-nums;display:flex;gap:14px;align-items:baseline;flex-wrap:wrap;margin-top:6px}
.mq-ch small{font:400 10px var(--evf);letter-spacing:.22em;text-transform:uppercase;color:rgba(var(--c2-rgb),.6)}
.mq-tri{display:inline-block;font-size:.7em;margin-right:4px;transform:translateY(-1px)}
.mq-rg{display:flex;gap:4px;flex-wrap:wrap}
.mq-rg span{font:400 10px var(--evf);letter-spacing:.16em;padding:4px 7px;color:rgba(var(--c2-rgb),.5);border:0;background:none;box-shadow:none;transition:all .4s}
.mq-rg span.on{color:#fff;box-shadow:inset 0 -1px 0 rgba(var(--a-rgb),1);text-shadow:0 0 8px rgba(var(--c-rgb),.9)}
.mq-chart{position:relative;flex:1;min-height:140px}
.mq-chart svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.mq-chart text{font-family:Inter,system-ui,sans-serif}
.mq-legend{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:4px 18px}
.mq-lg{display:grid;grid-template-columns:auto 1fr;gap:0 10px;align-items:baseline;padding:8px 0;border-top:.5px solid rgba(var(--c-rgb),.22);animation:evin .6s both;animation-delay:calc(.6s + var(--i)*.12s)}
.mq-lg i{width:14px;height:2px;border-radius:2px;background:rgba(var(--lc),1);box-shadow:0 0 8px rgba(var(--lc),1);transform:translateY(-4px)}
.mq-lg b{font:400 13px var(--evf);color:#fff}
.mq-lg>span{grid-column:2;font:300 20px/1.2 var(--evf);font-variant-numeric:tabular-nums}
.mq-lg small{grid-column:2;font:400 10.5px var(--evf);letter-spacing:.06em;color:rgba(var(--c2-rgb),.6)}
.mq-dot{animation:evin .4s both 1.5s}
.mq-halo{transform-box:fill-box;transform-origin:center;animation:mqhalo 2.2s ease-out infinite 1.6s;opacity:0}
.mq-hair{opacity:0;animation:mqfade .8s forwards 1.1s}
.mq-busy .mq-chart{animation:evpulse 1s infinite}
.mq-ghost path{stroke-dasharray:6 8;animation:mqdash 1s linear infinite}
.mq.narrow .ev-big{font-size:40px}
.mq.narrow .mq-ch{font-size:15px}
.mq.narrow .mq-top{gap:10px}
@keyframes mqhalo{0%{transform:scale(1);opacity:.8}100%{transform:scale(4.5);opacity:0}}
@keyframes mqfade{to{opacity:1}}
@keyframes mqdash{to{stroke-dashoffset:-28}}`;
  document.head.append(css);

  const RANGES = [['1d', '1D'], ['5d', '5D'], ['1mo', '1M'], ['6mo', '6M'], ['ytd', 'YTD'], ['1y', '1Y'], ['5y', '5Y']];
  const SYM = { GBP: '£', USD: '$', EUR: '€', THB: '฿', JPY: '¥', PLN: 'zł', INR: '₹' };
  const dpOf = v => Math.abs(v) >= 1000 ? 2 : Math.abs(v) >= 1 ? 2 : 4;
  const dpFx = (q, v) => q.kind === 'fx' ? (Math.abs(v) >= 100 ? 2 : 4) : dpOf(v);
  const fmt = (v, dp) => Number(v).toLocaleString('en-GB', { minimumFractionDigits: dp, maximumFractionDigits: dp });
  const pre = q => q.kind === 'index' || q.kind === 'fx' ? '' : (SYM[q.currency] || '');
  const post = q => q.kind === 'index' ? '' : q.kind === 'fx' ? '' : SYM[q.currency] ? '' : ' ' + (q.currency || '');
  const price = (q, v) => pre(q) + fmt(v, dpFx(q, v)) + post(q);
  const pct = p => (p >= 0 ? '+' : '−') + Math.abs(p).toFixed(Math.abs(p) < 10 ? 2 : 1) + '%';
  const cls = p => p >= 0 ? 'ev-up' : 'ev-down';
  const tri = p => `<span class="mq-tri">${p >= 0 ? '▲' : '▼'}</span>`;
  const tLabel = (t, range) => { const d = new Date(t); return range === '1d' ? d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : range === '5d' ? d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' }) : /^(5y|10y|max|2y)$/.test(range) ? d.toLocaleDateString('en-GB', { month: 'short', year: '2-digit' }) : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) };

  // The chart, drawn at the element's real size so labels stay crisp. Single: price, hi/lo hairlines. Several: % change.
  function chart(el, d, cols, animate = true) {
    const W = Math.max(200, el.clientWidth), H = Math.max(120, el.clientHeight), multi = d.quotes.length > 1;
    const padR = multi ? Math.min(150, W * .26) : Math.min(96, W * .2), padT = 14, padB = 22, iw = W - padR, ih = H - padT - padB;
    const lines = d.quotes.map(q => { const s = q.series || []; const b = s[0]?.[1] || q.base || 1; return s.map(([t, v]) => [t, multi ? (v / b - 1) * 100 : v]) }).filter(s => s.length > 1);
    if (!lines.length) { el.innerHTML = '<div class="ev-sub" style="padding-top:30px">No chart for this range.</div>'; return }
    const ts = lines.flat().map(p => p[0]), vs = lines.flat().map(p => p[1]);
    const t0 = Math.min(...ts), t1 = Math.max(...ts); let lo = Math.min(...vs), hi = Math.max(...vs); if (multi) { lo = Math.min(lo, 0); hi = Math.max(hi, 0) }
    const pad = (hi - lo) * .08 || Math.abs(hi) * .01 || 1; lo -= pad; hi += pad;
    const X = t => (t1 > t0 ? (t - t0) / (t1 - t0) : 1) * iw, Y = v => padT + (1 - (v - lo) / (hi - lo)) * ih;
    const id = 'mk' + Math.random().toString(36).slice(2, 7), A = animate ? '' : ' style="animation:none;stroke-dashoffset:0;opacity:1"';
    let svg = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs>${cols.map((c, i) => `<linearGradient id="${id}f${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(${c},.28)"/><stop offset="1" stop-color="rgba(${c},0)"/></linearGradient>`).join('')}
      <filter id="${id}g" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`;
    // faint grid: four hairlines
    for (let k = 1; k < 4; k++) svg += `<line x1="0" x2="${iw}" y1="${padT + ih * k / 4}" y2="${padT + ih * k / 4}" stroke="rgba(${cols[0]},.07)" stroke-width=".5"/>`;
    const txt = (x, y, s, { anchor = 'start', col = 'rgba(var(--c2-rgb),.6)', size = 10, weight = 400, ls = '.08em', cl = '' } = {}) => `<text x="${x}" y="${y}" text-anchor="${anchor}" fill="${col}" class="${cl}" style="font-size:${size}px;font-weight:${weight};letter-spacing:${ls}">${esc(s)}</text>`;
    if (multi) {
      svg += `<line x1="0" x2="${iw}" y1="${Y(0)}" y2="${Y(0)}" stroke="rgba(${cols[0]},.45)" stroke-width=".5" stroke-dasharray="3 5"/>` + txt(4, Y(0) - 5, '0%', { size: 9 });
    } else {
      const q = d.quotes[0], hiV = Math.max(...vs), loV = Math.min(...vs);
      for (const [v, lab] of [[hiV, 'HIGH'], [loV, 'LOW']]) svg += `<g class="mq-hair"${animate ? '' : ' style="animation:none;opacity:1"'}><line x1="0" x2="${iw + 6}" y1="${Y(v)}" y2="${Y(v)}" stroke="rgba(${cols[0]},.4)" stroke-width=".5" stroke-dasharray="2 4"/>${txt(iw + 10, Y(v) - 2, lab, { size: 8.5, ls: '.22em', col: 'rgba(var(--c-rgb),.9)' })}${txt(iw + 10, Y(v) + 10, price(q, v), { size: 11, col: 'rgba(255,255,255,.85)', ls: '0' })}</g>`;
    }
    lines.forEach((s, i) => {
      const c = cols[i % cols.length], pts = s.map(([t, v]) => [X(t), Y(v)]);
      const dd = pts.map((p, j) => (j ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
      const delay = animate ? `animation-delay:${i * .25}s` : 'animation:none;stroke-dashoffset:0';
      if (!multi) svg += `<path d="${dd}L${pts.at(-1)[0]} ${padT + ih}L0 ${padT + ih}Z" fill="url(#${id}f${i})" style="${animate ? 'animation:evin 1.2s both .6s' : ''}"/>`;
      svg += `<path d="${dd}" fill="none" stroke="rgba(${c},1)" stroke-width="${multi ? 1.6 : 2}" stroke-linejoin="round" filter="url(#${id}g)" class="ev-draw" pathLength="2000" style="${delay}"/>`;
      const [ex, ey] = pts.at(-1);
      svg += `<circle cx="${ex}" cy="${ey}" r="3" fill="rgba(${c},1)" class="mq-halo" style="${animate ? `animation-delay:${1.6 + i * .25}s` : ''}"/><circle cx="${ex}" cy="${ey}" r="3.6" fill="#fff" class="mq-dot" filter="url(#${id}g)"${A}/>`;
    });
    if (multi) { // end labels, nudged apart so they never overlap
      const labs = d.quotes.map((q, i) => ({ q, i, y: Y(lines[i]?.at(-1)?.[1] ?? 0) })).filter(l => lines[l.i]).sort((a, b) => a.y - b.y);
      for (let k = 1; k < labs.length; k++) if (labs[k].y - labs[k - 1].y < 28) labs[k].y = labs[k - 1].y + 28;
      const over = labs.length ? labs.at(-1).y - (padT + ih) : 0; if (over > 0) labs.forEach(l => l.y -= over);
      labs.forEach(l => { const c = cols[l.i % cols.length], p = l.q.pct; svg += `<g class="mq-hair"${animate ? ` style="animation-delay:${1.4 + l.i * .25}s"` : ' style="animation:none;opacity:1"'}>${txt(iw + 12, l.y - 2, l.q.name.length > 18 ? l.q.name.slice(0, 17) + '…' : l.q.name, { size: 11, col: `rgba(${c},1)`, ls: '.02em', weight: 500 })}${txt(iw + 12, l.y + 12, pct(p), { size: 12, col: p >= 0 ? '#5fe3a1' : 'rgba(var(--a-rgb),1)', ls: '0', weight: 300 })}</g>` });
    }
    // time axis: start, middle, end
    [[t0, 'start'], [(t0 + t1) / 2, 'middle'], [t1, 'end']].forEach(([t, a]) => { svg += txt(a === 'start' ? 0 : a === 'end' ? iw : iw / 2, H - 4, tLabel(t, d.range), { anchor: a, size: 9.5 }) });
    el.innerHTML = svg + '</svg>';
  }

  let cur = null; // { d, h, root }
  const open = () => !!(cur && cur.d && cur.h.body && document.body.contains(cur.h.body));
  UI.registerPanel('market', (b, d, h) => {
    const qs = d.quotes || []; if (!qs.length) { b.innerHTML = `<div class="ev"><div class="ev-sub">${esc(d.error || 'No prices.')}</div></div>`; return }
    const multi = qs.length > 1, q = qs[0];
    const C = EV.rgb('--c-rgb'), A = EV.rgb('--a-rgb'), C2 = EV.rgb('--c2-rgb');
    const cols = multi ? [C, A, C2, '255,255,255'] : [C];
    const kindL = { fx: 'Currency', crypto: 'Crypto', index: 'Index', commodity: 'Commodity', etf: 'ETF', stock: 'Share', fund: 'Fund' };
    const rangeBar = `<div class="mq-rg">${RANGES.map(([k, l]) => `<span class="${k === d.range ? 'on' : ''}">${l}</span>`).join('')}</div>`;
    const top = multi
      ? `<div><div class="ev-k">Compare · ${esc(d.when || '')}</div><div class="ev-h">${esc(d.title)}</div></div>${rangeBar}`
      : `<div><div class="ev-k">${esc(kindL[q.kind] || 'Market')}${q.exchange && q.kind !== 'fx' ? ' · ' + esc(q.exchange) : ''} · ${esc(q.symbol)}</div><div class="ev-h">${esc(q.name)}</div>
          <div class="mq-px" style="margin-top:8px"><span class="ev-big mq-p">${esc(price(q, q.base))}</span>${q.kind === 'fx' ? `<span class="mq-cur">${esc(q.currency)} per ${esc(q.symbol.slice(0, 3))}</span>` : ''}</div>
          <div class="mq-ch"><span class="${cls(q.pct)}">${tri(q.pct)}${esc((q.change >= 0 ? '+' : '−') + fmt(Math.abs(q.change), dpFx(q, q.price)))} · ${pct(q.pct)}</span><small>${esc(d.when || '')}</small>${q.dayPct != null ? `<span class="${cls(q.dayPct)}" style="font-size:.8em">${pct(q.dayPct)}</span><small>today</small>` : ''}</div></div>${rangeBar}`;
    b.innerHTML = `<div class="ev mq"><div class="mq-top">${top}</div><div class="mq-chart"></div>
      ${multi ? `<div class="mq-legend">${qs.map((x, i) => `<div class="mq-lg" style="--i:${i};--lc:${cols[i % cols.length]}"><i></i><b>${esc(x.name)}</b><span>${esc(price(x, x.price))}</span><small class="${cls(x.pct)}">${tri(x.pct)}${pct(x.pct)} ${esc(d.when || '')}</small></div>`).join('')}</div>` : ''}
      <div class="ev-foot">${d.missing?.length ? `Couldn't find <b>${esc(d.missing.join(', '))}</b> · ` : ''}Say <b>show the year</b> · <b>past week</b> · <b>compare with …</b></div></div>`;
    const root = b.firstChild, el = root.querySelector('.mq-chart');
    if (!multi) EV.countUp(root.querySelector('.mq-p'), q.price, { from: q.base, dp: dpFx(q, q.price), prefix: pre(q), suffix: post(q), ms: 1400 });
    let first = true, lastW = 0;
    const fit = () => { root.classList.toggle('narrow', !EV.wide(root)); const w = el.clientWidth; if (Math.abs(w - lastW) < 8 && !first) return; lastW = w; chart(el, d, cols, first); first = false };
    const ro = new ResizeObserver(() => requestAnimationFrame(fit)); ro.observe(root);
    h.cleanup.push(() => { ro.disconnect(); if (cur?.h === h) cur = null });
    cur = { d, h, root };
    requestAnimationFrame(fit);
  }, { safe: true });

  /* ---------- voice ---------- */
  const RANGE_WORDS = [[/\b(today|day|intraday)\b/, '1d'], [/\b(week|5 days|five days|seven days)\b/, '5d'], [/\b(year to date|ytd|this year|so far this year)\b/, 'ytd'], [/\b(three|3) months?\b|\bquarter\b/, '3mo'], [/\b(six|6) months?\b|half (a )?year/, '6mo'], [/\b(ten|10) years?\b|decade/, '10y'], [/\b(five|5) years?\b/, '5y'], [/\b(two|2) years?\b/, '2y'], [/\ball time\b|\bmax(imum)?\b|\bever\b/, 'max'], [/\b(year|12 months)\b/, '1y'], [/\bmonth\b|30 days/, '1mo']];
  const rangeOf = t => (RANGE_WORDS.find(([re]) => re.test(t)) || [])[1];
  async function refresh(symbols, range, say = true) {
    if (!open()) return;
    cur.root.classList.add('mq-busy'); cur.h.touch?.();
    try {
      const d = await api('api/everyday/markets', { symbols, range });
      cur?.h.update(d);
      return say ? J.say(d.say) : null;
    } catch (e) {
      cur?.root?.classList.remove('mq-busy');
      return J.say(e.status === 401 ? 'Link this device to my server first.' : `I couldn't get that: ${e.message}.`);
    }
  }
  const whenOpen = re => ({ [Symbol.match]: t => open() ? String(t).toLowerCase().trim().replace(/[.!?]+$/, '').match(re) : null });
  // Later intents are tried first: the range words win over "and …" / "just …".
  // "compare (it) with Microsoft", "against the FTSE", "add gold", "versus bitcoin", "and Nvidia"
  J.addIntent(whenOpen(/^(?:compare (?:it |that |this )?(?:with|to|against)|(?:put it |stack it )?(?:against|versus|vs\.?)|add|and (?:also )?|plus)\s+(?:the )?(.+?)(?: too| as well| please)?$/), m => {
    const add = m[1].split(/,|\band\b/).map(s => s.trim()).filter(Boolean);
    const base = cur.d.asked?.length ? cur.d.asked : cur.d.quotes.map(q => q.symbol);
    const list = [...base, ...add].filter((s, i, a) => a.findIndex(x => x.toLowerCase() === s.toLowerCase()) === i).slice(-4);
    return refresh(list, cur.d.range);
  });
  // "just Tesla", "only gold", "drop the comparison"
  J.addIntent(whenOpen(/^(?:just|only|back to) (?:the )?(.+?)(?: on its own| alone)?$/), m => refresh([m[1]], cur.d.range));
  // "show the year", "past week", "over five years", "what about today", "year to date"
  J.addIntent(whenOpen(/^(?:(?:show|give|zoom out to|zoom in to|go to|switch to)(?: me)?|what about|how about|and|over|for|across)?\s*(?:the |a )?(?:past |last |this |whole |full )?(today|day|intraday|week|five days|5 days|month|30 days|three months|3 months|quarter|six months|6 months|half a year|year to date|ytd|year|12 months|two years|2 years|five years|5 years|ten years|10 years|decade|all time|max)(?: chart| view| range)?$/), m => {
    const r = rangeOf(m[1]) || rangeOf(m[0]); if (!r) return;
    return refresh(cur.d.asked || cur.d.quotes.map(q => q.symbol), r);
  });
})();
