// Parcel panel ('parcel'): a journey line from origin to destination with the checkpoints lighting up in order and
// a glowing dot travelling to the current stage, the ETA big, and the tracking events with times. Several parcels
// ("where are my parcels") stack as mini-journeys. Voice while open: "open the tracking page", "open number two",
// "what's the latest", "when's it arriving".
(() => {
  const J = window.J, UI = window.JarvisUI, EV = window.EV; if (!J || !UI || !EV) return;
  const esc = EV.esc;
  const css = document.createElement('style');
  css.textContent = `
.pc-j{position:relative;flex:0 0 auto}
.pc-j svg{width:100%;overflow:visible;display:block}
.pc-j text{font-family:Inter,system-ui,sans-serif}
.pc-dot{filter:drop-shadow(0 0 8px rgba(var(--a-rgb),1)) drop-shadow(0 0 3px #fff)}
.pc-halo{transform-box:fill-box;transform-origin:center;animation:pchalo 1.8s infinite}
.pc-ck{opacity:.3;transition:opacity .4s,fill .4s}
.pc-ck.on{opacity:1}
.pc-hd{display:flex;justify-content:space-between;align-items:flex-end;gap:18px;flex-wrap:wrap}
.pc-eta{text-align:right}
.pc-ev{display:grid;grid-template-columns:minmax(78px,auto) 1fr;gap:3px 16px;padding:8px 0;border-bottom:.5px solid rgba(var(--c-rgb),.2);animation:evin .6s both;animation-delay:calc(var(--i)*.07s + .8s)}
.pc-ev time{font:400 11px var(--evf);letter-spacing:.06em;color:rgba(var(--c-rgb),1);white-space:nowrap}
.pc-ev b{font:400 14px/1.3 var(--evf);color:#fff}
.pc-ev small{display:block;font:300 12px var(--evf);color:rgba(var(--c2-rgb),.7)}
.pc-ev:first-child b{color:rgba(var(--a-rgb),1);text-shadow:0 0 10px rgba(var(--a-rgb),.6)}
.pc-mini{padding:8px 0 4px;border-bottom:.5px solid rgba(var(--c-rgb),.18);animation:evin .6s both;animation-delay:calc(var(--i)*.12s)}
.pc-mini .pc-row{display:grid;grid-template-columns:auto 1fr auto;gap:12px;align-items:baseline}
.pc-mini b{font:400 15px var(--evf);color:#fff}
.pc-mini small{font:400 11px var(--evf);letter-spacing:.06em;color:rgba(var(--c-rgb),1)}
.pc-mini .pc-when{font:200 20px var(--evf);color:#fff;text-shadow:0 0 12px rgba(var(--c-rgb),.8)}
@keyframes pchalo{from{transform:scale(.5);opacity:1}to{transform:scale(2.6);opacity:0}}`;
  document.head.append(css);

  const STAGES = ['Label created', 'In transit', 'Local depot', 'Out for delivery', 'Delivered'];
  const when = s => { const t = Date.parse(s); if (!isFinite(t)) return esc(s || ''); const d = new Date(t); return /T\d|\d:\d/.test(s) ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) };
  const etaBig = e => { const t = Date.parse(e); if (!e) return ''; if (!isFinite(t) || !/^\d{4}-/.test(e)) return esc(e); const days = Math.round((new Date(e + 'T12:00').setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400e3); return days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : days > 1 && days < 7 ? new Date(t).toLocaleDateString('en-GB', { weekday: 'long' }) : new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) };

  // One journey line. mini = compact (no checkpoint labels except ends).
  let uid = 0;
  function journey(p, w, { mini = false, delay = 0 } = {}) {
    const W = Math.max(280, w), H = mini ? 46 : 112, y = mini ? 22 : 56, pad = mini ? 8 : 24, n = STAGES.length;
    const x = i => pad + i / (n - 1) * (W - pad * 2), st = Math.max(0, Math.min(4, p.stage | 0)), id = 'pc' + (++uid);
    const problem = /fail|problem|exception|attempt/i.test(p.status || ''), A = 'rgba(var(--a-rgb),1)', C = 'rgba(var(--c-rgb),';
    const dur = .5 + st * .45; // the dot's travel time; checkpoints light up as it passes
    const narrow = W < 520;
    const cks = STAGES.map((s, i) => {
      const on = i <= st, at = delay + (st ? i / st : 0) * dur;
      const lab = mini ? '' : `<text x="${x(i)}" y="${y + 30}" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}" fill="${on ? '#fff' : C + '.55)'}" style="font-size:${narrow ? 9.5 : 11}px;letter-spacing:.04em;font-weight:300;animation:evin .5s both ${on ? at : .4}s">${esc(narrow ? s.replace('Out for delivery', 'Out today').replace('Label created', 'Label') : s)}</text>`;
      return `<circle cx="${x(i)}" cy="${y}" r="${mini ? 3 : 4.5}" class="pc-ck" fill="${on ? (i === st ? A : C + '1)') : 'none'}" stroke="${C}1)" stroke-width=".8" style="${on ? `animation:pcon .3s forwards ${at}s` : ''}"/>${lab}`;
    }).join('');
    const ends = mini ? '' : `${p.origin ? `<text x="${pad}" y="${y - 18}" fill="rgba(var(--c-rgb),1)" style="font-size:10px;letter-spacing:.22em">FROM ${esc(String(p.origin).toUpperCase())}</text>` : ''}${p.destination ? `<text x="${W - pad}" y="${y - 18}" text-anchor="end" fill="rgba(var(--c-rgb),1)" style="font-size:10px;letter-spacing:.22em">TO ${esc(String(p.destination).toUpperCase())}</text>` : ''}`;
    return `<svg viewBox="0 0 ${W} ${H}" height="${H}"><style>@keyframes pcon{to{opacity:1}}</style>
      <line x1="${pad}" x2="${W - pad}" y1="${y}" y2="${y}" stroke="${C}.22)" stroke-width="1" stroke-dasharray="2 5"/>
      <line x1="${pad}" x2="${x(st)}" y1="${y}" y2="${y}" stroke="${problem ? A : C + '1)'}" stroke-width="${mini ? 1.5 : 2}" class="ev-glow" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"><animate attributeName="stroke-dashoffset" from="1" to="0" begin="${delay}s" dur="${dur}s" fill="freeze" calcMode="spline" keySplines=".3 .7 .2 1"/></line>
      ${cks}${ends}
      <g><animateTransform attributeName="transform" type="translate" from="${pad} 0" to="${x(st)} 0" begin="${delay}s" dur="${dur}s" fill="freeze" calcMode="spline" keySplines=".3 .7 .2 1"/>
        <circle cx="0" cy="${y}" r="${mini ? 5 : 7}" fill="none" stroke="${A}" class="pc-halo" style="animation-delay:${delay + dur}s"/>
        <circle cx="0" cy="${y}" r="${mini ? 3.5 : 5}" fill="#fff" class="pc-dot" id="${id}"/></g></svg>`;
  }

  let cur = null;
  UI.registerPanel('parcel', (b, d, h) => {
    const list = d.parcels || [];
    const one = list.length === 1 ? list[0] : null;
    b.innerHTML = one ? `<div class="ev">
        <div class="pc-hd"><div><div class="ev-k">${esc(one.carrier_name || 'Parcel')} · ${esc(one.number)}</div><div class="ev-h">${esc(d.title || one.label || 'Your parcel')}</div><div class="ev-sub">${esc(one.status || '')}</div></div>
          <div class="pc-eta">${one.delivered ? `<div class="ev-big">Delivered</div>` : one.eta ? `<div class="ev-k">Arriving</div><div class="ev-big">${etaBig(one.eta)}</div>` : `<div class="ev-k">Arriving</div><div class="ev-sub">no date yet</div>`}</div></div>
        <div class="pc-j" data-j="0"></div>
        <div class="ev-scroll">${(one.events || []).length ? one.events.map((e, i) => `<div class="pc-ev" style="--i:${i}"><time>${when(e.time)}</time><div><b>${esc(e.text)}</b>${e.place ? `<small>${esc(e.place)}</small>` : ''}</div></div>`).join('') : `<div class="ev-sub" style="animation:evin .6s both .6s">${one.source === 'link' ? "I couldn't read the tracking myself. Say \"open the tracking page\" to see it on the carrier's site." : 'No scans yet.'}</div>`}</div>
        <div class="ev-foot">Say <b>open the tracking page</b>${one.source === '17track' ? ' · via 17TRACK' : one.source === 'web' ? ' · read from the web' : ''}</div></div>`
      : `<div class="ev"><div><div class="ev-k">${list.length} parcels · ${list.filter(p => !p.delivered).length} on the way</div><div class="ev-h">${esc(d.title || 'Your parcels')}</div></div>
        <div class="ev-scroll">${list.map((p, i) => `<div class="pc-mini" style="--i:${i}"><div class="pc-row"><span class="ev-n">${i + 1}</span><div><b>${esc(p.label || p.carrier_name)}</b> <small>${esc(p.carrier_name)} · ${esc(p.status || '')}</small></div><span class="pc-when">${p.delivered ? '✓' : etaBig(p.eta) || '—'}</span></div><div class="pc-j" data-j="${i}" data-mini="1"></div></div>`).join('')}</div>
        <div class="ev-foot">Say <b>open number one</b> · <b>what's the latest on number two</b></div></div>`;
    let lastW = 0;
    const draw = () => {
      const w = Math.round(b.querySelector('.pc-j')?.clientWidth || b.clientWidth); if (Math.abs(w - lastW) < 20) return;
      const first = !lastW; lastW = w;
      b.querySelectorAll('.pc-j').forEach(el => { const i = +el.dataset.j; el.innerHTML = journey(list[i], w, { mini: !!el.dataset.mini, delay: first ? .3 + i * .15 : 0 }) });
    };
    draw(); const ro = new ResizeObserver(draw); ro.observe(b);
    h.cleanup.push(() => { ro.disconnect(); if (cur?.h === h) cur = null });
    cur = { d, h };
  }, { safe: true });

  /* ---------- voice follow-ups while it is open ---------- */
  const N = { one: 1, first: 1, two: 2, second: 2, three: 3, third: 3, four: 4, fourth: 4, five: 5, fifth: 5, six: 6, sixth: 6, last: -1 };
  const pick = t => { const ps = cur.d.parcels || []; const m = String(t).match(/\b(\d|one|two|three|four|five|six|first|second|third|fourth|fifth|sixth|last)\b/); if (m) { const v = /\d/.test(m[1]) ? +m[1] : N[m[1]]; return ps[v === -1 ? ps.length - 1 : v - 1] } return ps.find(p => p.label && t.includes(p.label.toLowerCase())) || ps[0] };
  const open = () => !!(cur && document.body.contains(cur.h.body));
  const whenOpen = re => ({ [Symbol.match]: t => open() ? String(t).toLowerCase().match(re) : null });
  J.addIntent(whenOpen(/^(?:open|show(?: me)?|go to)\b.*\b(?:tracking|track|page|link|it|number|one|two|three|four|five|six|first|second|third|last|\d)\b.*$/), m => {
    const p = pick(m[0]); const u = p && UI.safeUrl(p.url); cur.h.touch?.();
    if (!u) return J.say("I haven't got a link for that one.");
    window.open(u, '_blank', 'noopener'); return J.say(`Opening the ${p.carrier_name} tracking page.`);
  });
  J.addIntent(whenOpen(/\b(latest|where is it|where'?s it|when'?s it (?:arriving|coming|due)|when will it (?:arrive|come)|eta|status)\b/), m => {
    const p = pick(m.input || m[0]); cur.h.touch?.(); if (!p) return;
    const e = p.events?.[0];
    return J.say(`${p.label || 'It'}'s ${p.status}${e ? `, last scan ${e.place ? 'at ' + e.place : ''} ${e.text ? '(' + e.text.toLowerCase() + ')' : ''}` : ''}${p.eta && !p.delivered ? `. Due ${etaBig(p.eta).toLowerCase() === 'today' || etaBig(p.eta).toLowerCase() === 'tomorrow' ? etaBig(p.eta).toLowerCase() : etaBig(p.eta)}` : ''}.`.replace(/\s+/g, ' '));
  });
})();
