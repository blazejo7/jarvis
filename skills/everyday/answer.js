// Structured answers (server/everyday/answer.js, tool show_answer): steps, compare, timeline, facts, checklist,
// pros_cons, ranking, each drawn in as an animated hologram. While it is open: "next", "go back", "step three",
// "read it", "start again".
(() => {
  const J = window.J, UI = window.JarvisUI, EV = window.EV; if (!J || !UI || !EV) return;
  const esc = EV.esc;
  const css = document.createElement('style');
  css.textContent = `
.an{padding-top:30px;padding-bottom:38px}
.an .ev-h{font-size:clamp(20px,3vw,28px)}
.an-st{position:relative;flex:1;min-height:0}
.an-i{animation:evin .6s both;animation-delay:calc(var(--i,0)*var(--gap,.18s) + .15s);transition:opacity .4s,filter .4s}
.an.has-on .an-i:not(.on){opacity:.45}
.an-i.on{filter:drop-shadow(0 0 10px rgba(var(--c-rgb),.7))}
.an-i b{font:400 16px/1.3 var(--evf);color:#fff;display:block}
.an-i p{margin:3px 0 0;font:300 13px/1.45 var(--evf);color:rgba(var(--c2-rgb),.85)}
.an-i small{font:400 10px var(--evf);letter-spacing:.2em;text-transform:uppercase;color:rgba(var(--c-rgb),1)}
/* steps */
.an-steps{position:relative;padding-left:46px}
.an-rail,.an-prog{position:absolute;left:15px;top:14px;width:.5px;background:rgba(var(--c-rgb),.6);transform-origin:top;box-shadow:0 0 8px rgba(var(--c-rgb),1)}
.an-rail{bottom:14px;transform:scaleY(0);animation:anrail var(--dur,1.4s) cubic-bezier(.3,.7,.2,1) .15s forwards}
.an-prog{width:2px;left:14px;height:0;background:rgba(var(--a-rgb),1);box-shadow:0 0 12px rgba(var(--a-rgb),1);transition:height .7s cubic-bezier(.3,.7,.2,1)}
@keyframes anrail{to{transform:scaleY(1)}}
.an-steps .an-i{position:relative;padding:0 0 18px}
.an-dot{position:absolute;left:-46px;top:-2px;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;font:300 13px var(--evf);color:#fff;background:rgb(var(--bg-rgb,6,12,24));box-shadow:0 0 0 .5px rgba(var(--c-rgb),.9),0 0 14px rgba(var(--c-rgb),.5)}
.an-i.on .an-dot{box-shadow:0 0 0 1px rgba(var(--a-rgb),1),0 0 20px rgba(var(--a-rgb),.9);color:rgba(var(--a-rgb),1)}
/* compare */
.an-cmp{display:grid;gap:0;align-items:stretch}
.an-cmp>div{padding:10px 10px;border-bottom:.5px solid rgba(var(--c-rgb),.2);font:300 14px/1.35 var(--evf);color:rgba(var(--c2-rgb),.95)}
.an-cmp .an-ch{font:400 11px var(--evf);letter-spacing:.2em;text-transform:uppercase;color:rgba(var(--c-rgb),1);border-bottom:.5px solid rgba(var(--c-rgb),.6)}
.an-cmp .an-rl{font:400 12px var(--evf);letter-spacing:.06em;color:rgba(var(--c-rgb),.95)}
.an-cmp .an-win{color:#fff;text-shadow:0 0 12px rgba(var(--c-rgb),1);background:linear-gradient(90deg,transparent,rgba(var(--c-rgb),.12),transparent)}
.an-cmp .an-win::after{content:" ●";font-size:8px;color:rgba(var(--a-rgb),1);vertical-align:middle}
/* timeline */
.an-tlh{position:relative;display:flex;gap:0;overflow-x:auto;scrollbar-width:none;padding:0 0 6px;height:100%;align-items:center}
.an-tlh::-webkit-scrollbar{display:none}
.an-tlh .an-line{position:absolute;left:0;right:0;top:50%;height:.5px;background:rgba(var(--c-rgb),.8);box-shadow:0 0 8px rgba(var(--c-rgb),1);transform:scaleX(0);transform-origin:left;animation:anline var(--dur,1.4s) cubic-bezier(.3,.7,.2,1) .1s forwards}
@keyframes anline{to{transform:scaleX(1)}}
.an-tlh .an-i{position:relative;flex:1 0 140px;height:100%;min-height:220px}
.an-tlh .an-node{position:absolute;left:50%;top:50%;width:11px;height:11px;margin:-5.5px;border-radius:50%;background:#fff;box-shadow:0 0 0 4px rgba(var(--c-rgb),.18),0 0 14px rgba(var(--c-rgb),1);animation:anpop .5s cubic-bezier(.3,1.6,.5,1) both;animation-delay:calc(var(--i,0)*var(--gap,.18s) + .3s)}
@keyframes anpop{from{transform:scale(0)}}
.an-tlh .an-tx{position:absolute;left:8px;right:8px;text-align:center}
.an-tlh .an-i:nth-child(even) .an-tx{bottom:calc(50% + 18px)}
.an-tlh .an-i:nth-child(odd) .an-tx{top:calc(50% + 18px)}
.an-tlh .an-tx em{display:block;font:200 22px/1.1 var(--evf);font-style:normal;color:#fff;text-shadow:0 0 12px rgba(var(--c-rgb),.9)}
.an-tlv{position:relative;padding-left:40px}
.an-tlv .an-i{position:relative;padding:0 0 16px}
.an-tlv .an-node{position:absolute;left:-30px;top:6px;width:9px;height:9px;border-radius:50%;background:#fff;box-shadow:0 0 0 4px rgba(var(--c-rgb),.18),0 0 12px rgba(var(--c-rgb),1);animation:anpop .5s cubic-bezier(.3,1.6,.5,1) both;animation-delay:calc(var(--i,0)*var(--gap,.18s) + .3s)}
.an-tlv .an-rail{left:14px}
.an-tlv em{font:200 20px/1.1 var(--evf);font-style:normal;color:#fff;text-shadow:0 0 12px rgba(var(--c-rgb),.9);display:block}
/* facts */
.an-facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:18px 28px;align-content:start}
.an-facts .an-i{padding:6px 0 12px;border-bottom:.5px solid rgba(var(--c-rgb),.22)}
.an-facts .an-v{font:200 clamp(30px,4.4vw,50px)/1.05 var(--evf);color:#fff;text-shadow:0 0 18px rgba(var(--c-rgb),.9);font-variant-numeric:tabular-nums;word-break:break-word}
.an-facts .an-v em{font-style:normal;font-size:.42em;font-weight:300;margin-left:.3em;color:rgba(var(--c-rgb),1);text-shadow:0 0 10px rgba(var(--c-rgb),.8)}
.an-facts .an-v.tx{font-size:clamp(20px,2.6vw,28px)}
/* checklist */
.an-chk .an-i{display:grid;grid-template-columns:28px 1fr;gap:12px;padding:10px 0;border-bottom:.5px solid rgba(var(--c-rgb),.2)}
.an-chk svg{width:24px;height:24px;overflow:visible}
.an-chk circle{fill:none;stroke:rgba(var(--c-rgb),.5);stroke-width:.8}
.an-chk path{fill:none;stroke:rgba(var(--c-rgb),1);stroke-width:2;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:30;stroke-dashoffset:30;filter:drop-shadow(0 0 4px rgba(var(--c-rgb),1));animation:evdraw .5s ease-out forwards;animation-delay:calc(var(--i,0)*var(--gap,.18s) + .55s)}
/* pros and cons */
.an-pc{display:grid;grid-template-columns:1fr 1fr;gap:10px 34px}
.an.narrow .an-pc{grid-template-columns:1fr}
.an-pc h5{margin:0 0 4px;font:400 11px var(--evf);letter-spacing:.24em;text-transform:uppercase;padding-bottom:8px;position:relative}
.an-pc h5::after{content:"";position:absolute;left:0;right:0;bottom:0;height:.5px;transform:scaleX(0);transform-origin:left;animation:anline 1s cubic-bezier(.3,.7,.2,1) .2s forwards}
.an-pro h5{color:#5fe3a1}.an-pro h5::after{background:#5fe3a1;box-shadow:0 0 8px #5fe3a1}
.an-con h5{color:rgba(var(--a-rgb),1)}.an-con h5::after{background:rgba(var(--a-rgb),1);box-shadow:0 0 8px rgba(var(--a-rgb),1)}
.an-pc .an-i{padding:9px 0 9px 14px;position:relative}
.an-pc .an-i::before{content:"";position:absolute;left:0;top:15px;width:5px;height:5px;border-radius:50%}
.an-pro .an-i::before{background:#5fe3a1;box-shadow:0 0 8px #5fe3a1}.an-con .an-i::before{background:rgba(var(--a-rgb),1);box-shadow:0 0 8px rgba(var(--a-rgb),1)}
/* ranking */
.an-rk .an-i{display:grid;grid-template-columns:2.2em 1fr;gap:2px 12px;padding:8px 0;align-items:center}
.an-rk .ev-n{grid-row:span 2}
.an-rk .an-l{display:flex;justify-content:space-between;gap:10px;align-items:baseline}
.an-rk .an-l span{font:200 18px var(--evf);color:#fff;font-variant-numeric:tabular-nums}
.an-bar{height:3px;background:linear-gradient(90deg,rgba(var(--c-rgb),1),rgba(var(--c-rgb),.25));box-shadow:0 0 10px rgba(var(--c-rgb),.8);border-radius:2px;width:0;transition:width 1.2s cubic-bezier(.3,.7,.2,1)}
.an-rk .an-i:first-child .an-bar{background:linear-gradient(90deg,rgba(var(--a-rgb),1),rgba(var(--a-rgb),.25));box-shadow:0 0 12px rgba(var(--a-rgb),.9)}
.an-ic{margin-right:6px}`;
  document.head.append(css);

  // "384,400 km" -> { n: 384400, dp: 0, pre: '', suf: ' km' }; "£1.2bn" -> { n: 1.2, dp: 1, pre: '£', suf: 'bn' }
  const num = v => { const m = String(v || '').match(/^\s*([^\d\-.]{0,3}?)\s*(-?\d[\d,]*(?:\.\d+)?)(.*)$/); if (!m) return null; const raw = m[2].replace(/,/g, ''); const n = parseFloat(raw); if (!isFinite(n)) return null; return { n, dp: (raw.split('.')[1] || '').length, pre: m[1], suf: m[3] } };
  let LAY = '';
  const icon = it => it.icon ? `<span class="an-ic">${esc(it.icon)}</span>` : '';
  const txt = it => `<b>${icon(it)}${esc(it.label)}</b>${it.value && !['facts', 'ranking'].includes(LAY) ? `<p>${esc(it.value)}</p>` : ''}${it.detail ? `<p>${esc(it.detail)}</p>` : ''}`;

  const R = {
    steps: (d, w) => `<div class="an-steps"><i class="an-rail" style="--dur:${.3 + d.items.length * .18}s"></i><i class="an-prog"></i>${d.items.map((it, i) => `<div class="an-i" data-i="${i}" style="--i:${i}"><span class="an-dot">${i + 1}</span>${txt(it)}</div>`).join('')}</div>`,
    checklist: d => `<div class="an-chk">${d.items.map((it, i) => `<div class="an-i" data-i="${i}" style="--i:${i}"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11"/><path d="M6.5 12.5l3.8 3.8 7.5-8.3" pathLength="30"/></svg><div>${txt(it)}</div></div>`).join('')}</div>`,
    facts: d => `<div class="an-facts">${d.items.map((it, i) => { const p = num(it.value); return `<div class="an-i" data-i="${i}" style="--i:${i}"><small>${icon(it)}${esc(it.label)}</small><div class="an-v${p ? '' : ' tx'}">${p ? `<span data-n="${p.n}" data-dp="${Math.min(p.dp, 3)}" data-pre="${esc(p.pre)}">${esc(p.pre)}0</span>${p.suf.trim() ? `<em>${esc(p.suf.trim())}</em>` : ''}` : esc(it.value)}</div>${it.detail ? `<p>${esc(it.detail)}</p>` : ''}</div>` }).join('')}</div>`,
    pros_cons: d => { const side = it => it.side || (/^\s*(con|−|-)/i.test(it.label) ? 'con' : 'pro'); const col = (s, h) => `<div class="an-${s}"><h5>${h}</h5>${d.items.map((it, i) => side(it) === s ? `<div class="an-i" data-i="${i}" style="--i:${i}">${txt(it)}</div>` : '').join('')}</div>`; return `<div class="an-pc">${col('pro', 'For')}${col('con', 'Against')}</div>` },
    ranking: d => { const ps = d.items.map(it => num(it.value)), max = Math.max(...ps.map(p => p ? Math.abs(p.n) : 0)) || 0; return `<div class="an-rk">${d.items.map((it, i) => `<div class="an-i" data-i="${i}" style="--i:${i}"><span class="ev-n">${i + 1}</span><div class="an-l"><b>${icon(it)}${esc(it.label)}</b><span>${esc(it.value || '')}</span></div><div><div class="an-bar" data-w="${max && ps[i] ? Math.max(4, Math.abs(ps[i].n) / max * 100) : Math.max(12, 100 - i * (80 / Math.max(1, d.items.length - 1)))}"></div>${it.detail ? `<p>${esc(it.detail)}</p>` : ''}</div></div>`).join('')}</div>` },
    compare: d => {
      const cols = d.columns.length ? d.columns : [...new Set(d.items.flatMap(it => (it.values || [it.value]).map((_, k) => 'Option ' + (k + 1))))];
      const head = `<div class="an-ch"></div>${cols.map(c => `<div class="an-ch">${esc(c)}</div>`).join('')}`;
      const rows = d.items.map((it, i) => { const vs = it.values?.length ? it.values : [it.value]; return `<div class="an-rl an-i" data-i="${i}" style="--i:${i}">${icon(it)}${esc(it.label)}${it.detail ? `<p>${esc(it.detail)}</p>` : ''}</div>` + cols.map((_, k) => `<div class="an-i${it.best === k ? ' an-win' : ''}" style="--i:${i}">${esc(vs[k] ?? '')}</div>`).join('') }).join('');
      return `<div class="an-cmp" style="grid-template-columns:minmax(90px,.8fr) repeat(${cols.length},1fr)">${head}${rows}</div>`;
    },
    timeline: (d, w) => w
      ? `<div class="an-tlh"><i class="an-line" style="--dur:${.3 + d.items.length * .18}s"></i>${d.items.map((it, i) => `<div class="an-i" data-i="${i}" style="--i:${i}"><i class="an-node"></i><div class="an-tx"><em>${esc(it.date || it.value || '')}</em><b>${icon(it)}${esc(it.label)}</b>${it.detail ? `<p>${esc(it.detail)}</p>` : ''}</div></div>`).join('')}</div>`
      : `<div class="an-tlv"><i class="an-rail" style="--dur:${.3 + d.items.length * .18}s"></i>${d.items.map((it, i) => `<div class="an-i" data-i="${i}" style="--i:${i}"><i class="an-node"></i><em>${esc(it.date || it.value || '')}</em><b>${icon(it)}${esc(it.label)}</b>${it.detail ? `<p>${esc(it.detail)}</p>` : ''}</div>`).join('')}</div>`,
  };
  const KICK = { steps: 'How to', compare: 'Side by side', timeline: 'Timeline', facts: 'Facts', checklist: 'Checklist', pros_cons: 'Pros and cons', ranking: 'Ranking' };

  let cur = null; // { d, h, root, i, speakTok }
  UI.registerPanel('answer', (b, d, h) => {
    d.items = Array.isArray(d.items) ? d.items : []; d.columns = Array.isArray(d.columns) ? d.columns : [];
    const layout = R[d.layout] ? d.layout : 'facts';
    b.innerHTML = `<div class="ev an"><div><div class="ev-k">${esc(KICK[layout])}</div><h2 class="ev-h">${esc(d.title || '')}</h2></div><div class="an-st ev-scroll"></div><div class="ev-foot">Say <b>next</b> · <b>go back</b> · <b>read it</b>${d.source ? ` · ${esc(d.source)}` : ''}</div></div>`;
    const root = b.firstChild, st = root.querySelector('.an-st');
    let wasWide = null; LAY = layout;
    const draw = () => {
      const w = EV.wide(root); root.classList.toggle('narrow', !w); if (w === wasWide) return; wasWide = w;
      const gap = Math.max(.08, Math.min(.22, 1.6 / Math.max(1, d.items.length)));
      st.style.setProperty('--gap', gap + 's');
      st.innerHTML = R[layout](d, w);
      st.querySelectorAll('.an-v [data-n]').forEach((el, i) => setTimeout(() => EV.countUp(el, +el.dataset.n, { dp: +el.dataset.dp, prefix: el.dataset.pre, ms: 1400 }), 250 + i * gap * 1000));
      requestAnimationFrame(() => requestAnimationFrame(() => st.querySelectorAll('.an-bar').forEach((el, i) => setTimeout(() => el.style.width = el.dataset.w + '%', 200 + i * gap * 1000))));
      if (cur?.h === h && cur.i >= 0) mark(cur.i, false);
    };
    const ro = new ResizeObserver(draw); ro.observe(root); draw();
    cur = { d: { ...d, layout }, h, root, i: -1, tok: 0 };
    h.cleanup.push(() => { ro.disconnect(); if (cur?.h === h) { cur.tok++; cur = null } });
  }, { safe: true });

  function mark(i, scroll = true) {
    const st = cur.root.querySelector('.an-st'), rows = [...st.querySelectorAll('.an-i[data-i]')];
    cur.root.classList.toggle('has-on', i >= 0);
    st.querySelectorAll('.an-i').forEach(el => el.classList.remove('on'));
    const el = rows.find(r => +r.dataset.i === i); if (!el) return;
    el.classList.add('on');
    if (cur.d.layout === 'compare') st.querySelectorAll(`.an-i[style="--i:${i}"]`).forEach(c => c.classList.add('on'));
    const prog = st.querySelector('.an-prog'); if (prog) prog.style.height = Math.max(0, el.offsetTop + 2) + 'px';
    if (scroll) el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }
  const line = it => [it.date, it.label, it.values?.length ? cur.d.columns.map((c, k) => `${c}: ${it.values[k] || 'n/a'}`).join(', ') : it.value, it.detail].filter(Boolean).join('. ').replace(/\.\./g, '.');
  function go(i) {
    if (!cur) return; const n = cur.d.items.length; if (!n) return;
    cur.tok++; cur.h.touch?.();
    if (i >= n) { mark(n - 1); return J.say(cur.d.layout === 'steps' ? "That's the last step." : "That's the last one.") }
    cur.i = Math.max(0, i); mark(cur.i);
    const it = cur.d.items[cur.i];
    return J.say((cur.d.layout === 'steps' ? `Step ${cur.i + 1}. ` : '') + line(it));
  }
  async function readAll() {
    if (!cur) return; const tok = ++cur.tok;
    for (let i = Math.max(0, cur.i); i < cur.d.items.length; i++) {
      if (!cur || cur.tok !== tok) return;
      cur.i = i; mark(i); cur.h.touch?.();
      await J.say((cur.d.layout === 'steps' ? `Step ${i + 1}. ` : '') + line(cur.d.items[i]));
    }
  }

  const ORD = { one: 1, first: 1, two: 2, second: 2, three: 3, third: 3, four: 4, fourth: 4, five: 5, fifth: 5, six: 6, sixth: 6, seven: 7, seventh: 7, eight: 8, eighth: 8, nine: 9, ninth: 9, ten: 10, tenth: 10 };
  const open = () => !!(cur && document.body.contains(cur.h.body));
  const whenOpen = re => ({ [Symbol.match]: t => open() ? String(t).toLowerCase().trim().replace(/[.!?]+$/, '').match(re) : null });
  J.addIntent(whenOpen(/^(?:ok(?:ay)? |right |and )?(?:next|next one|next step|go on|carry on|continue|what'?s next|then what|and then)(?: please)?$/), () => go(cur.i + 1));
  J.addIntent(whenOpen(/^(?:go |step )?back(?: one)?$|^previous(?: one| step)?$|^(?:go back|last one|the one before)(?: please)?$/), () => go(Math.max(0, cur.i - 1)));
  J.addIntent(whenOpen(/^(?:read (?:it|them|that|this|it all|them all|it out|them out|the (?:steps|list|lot))(?: out)?(?: to me)?|read (?:it )?all(?: out)?|go through (?:it|them)|talk me through (?:it|them))(?: please)?$/), () => { if (cur.i >= cur.d.items.length - 1) cur.i = -1; return readAll() });
  J.addIntent(whenOpen(/^(?:start (?:again|over)|from the (?:top|start)|first (?:step|one)|back to the start)$/), () => go(0));
  J.addIntent(whenOpen(/^(?:go to |what'?s |read |tell me )?(?:step|number|item|point) (\d+|one|two|three|four|five|six|seven|eight|nine|ten)$|^(?:the )?(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth) (?:step|one|item|point)$/), m => go((+(m[1] || m[2]) || ORD[m[1] || m[2]] || 1) - 1));

  J.answer = { go, readAll, test: { num } };
})();
