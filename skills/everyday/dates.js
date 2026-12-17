// Dates panel (type 'dates'): bills, renewals, birthdays and deadlines coming up, from the brain's date_add /
// dates_upcoming / date_remove tools (server/everyday/dates.js). Wide: a ring of the window with today at the top,
// every date a glowing node labelled with its name and days-until, the nearest one pulsing, and the monthly bills
// total counting up in the middle. Narrow: the same as a horizontal timeline. The list sits underneath.
// While it is open: "just bills", "birthdays only", "everything", "next 3 months", "remove Netflix".
(() => {
  const J = window.J, UI = window.JarvisUI, EV = window.EV; if (!J || !UI || !EV) return;
  const esc = EV.esc;
  const tok = () => { try { return localStorage.getItem('jarvis.serverToken') || '' } catch { return '' } };
  const api = async body => {
    const r = await fetch('api/everyday/dates', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok() }, body: JSON.stringify({ tz: Intl.DateTimeFormat().resolvedOptions().timeZone, ...body }) });
    const j = await r.json().catch(() => ({})); if (!r.ok || j.error) throw new Error(j.error || 'HTTP ' + r.status); return j;
  };
  // Kind colours from the theme only.
  const COL = { bill: ['--c-rgb', 1], birthday: ['--a-rgb', 1], renewal: ['--c2-rgb', .95], deadline: ['--a-rgb', .7], other: ['--c2-rgb', .6] };
  const col = (k, a = 1) => { const [v, s] = COL[k] || COL.other; return `rgba(var(${v}),${(s * a).toFixed(2)})` };
  const GLYPH = { bill: '≡', birthday: '✦', renewal: '↻', deadline: '◆', other: '·' };

  const css = document.createElement('style');
  css.textContent = `
.dt-top{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;flex-wrap:wrap}
.dt-viz{position:relative;flex:none;animation:evin .7s both}
.dt-viz svg{display:block;width:100%;height:auto;overflow:visible}
.dt-viz text{font-family:Inter,"Helvetica Neue",system-ui,sans-serif}
.dt-node{animation:evin .5s both;animation-delay:calc(.5s + var(--i)*.09s)}
.dt-pulse{transform-box:fill-box;transform-origin:center;animation:dtping 1.8s ease-out infinite}
.dt-just .dt-core{animation:dtflash 2.4s both}
@keyframes dtping{0%{transform:scale(1);opacity:.9}100%{transform:scale(4.2);opacity:0}}
@keyframes dtflash{0%,60%{r:9}100%{r:5}}
.dt-sweep{transition:stroke-dashoffset 1.8s cubic-bezier(.3,.7,.2,1)}
.dt-mid{text-anchor:middle}
.dt-body{display:grid;grid-template-columns:minmax(300px,1.25fr) 1fr;gap:6px 34px;flex:1;min-height:0}
.ev.dt-narrow .dt-body{grid-template-columns:1fr;grid-template-rows:auto 1fr}
.dt-list{display:flex;flex-direction:column;min-height:0}
.dt-tot{display:flex;align-items:baseline;gap:12px;flex-wrap:wrap;animation:evin .6s both .2s}
.dt-tot .ev-big{font-size:clamp(34px,5.4vw,56px)}
.dt-rows .ev-row{grid-template-columns:3.2em 1fr auto}
.dt-rows .ev-row b{font-weight:300}
.dt-rows .ev-n{font-size:20px;text-align:right}
.dt-rows .ev-n small{display:block;font:400 8.5px var(--evf);letter-spacing:.18em;color:rgba(var(--c2-rgb),.6);margin-top:3px;text-shadow:none}
.dt-rows .dt-amt{font:200 17px var(--evf);color:#fff;font-variant-numeric:tabular-nums;text-align:right}
.dt-rows .dt-amt small{display:block;font-size:10px;color:rgba(var(--c2-rgb),.6)}
.dt-rows .dt-g{display:inline-block;width:1.2em;margin-right:6px;text-align:center}
.dt-rows .ev-row.dt-soon .ev-n{color:rgba(var(--a-rgb),1);text-shadow:0 0 12px rgba(var(--a-rgb),.8)}
.dt-rows .ev-row.dt-just{animation:dtrow 2.6s both}
@keyframes dtrow{0%{opacity:0;transform:translateX(-18px)}25%{opacity:1;transform:none;text-shadow:0 0 14px rgba(var(--a-rgb),1)}100%{text-shadow:none}}
.dt-empty{flex:1;display:grid;place-items:center;text-align:center;font:300 15px/1.6 var(--evf);color:rgba(var(--c2-rgb),.8)}`;
  document.head.append(css);

  const until = d => d === 0 ? 'today' : d === 1 ? 'tmrw' : d < 60 ? d + 'd' : d < 730 ? Math.round(d / 30.4) + 'mo' : Math.round(d / 365) + 'y';
  const amt = e => e.amount ? EV.money(e.amount, e.currency || 'GBP', e.amount % 1 ? 2 : 0) : '';
  const short = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s;
  const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const DAY = 864e5, T0 = d => Date.parse(d + 'T00:00:00Z');
  // Month boundaries inside the window, as day offsets from today.
  // A month label is left out where a date's dot sits on it (the tick line stays).
  const clear = (items, off) => !(items || []).some(e => Math.abs((e.days ?? 1e9) - off) < 4);
  const months = (today, days) => { const out = [], t = new Date(T0(today)); for (let y = t.getUTCFullYear(), m = t.getUTCMonth() + 1; ; m++) { const ms = Date.UTC(y, m, 1), off = Math.round((ms - T0(today)) / DAY); if (off > days) break; out.push({ off, label: MON[new Date(ms).getUTCMonth()] + (new Date(ms).getUTCMonth() === 0 ? ' ' + new Date(ms).getUTCFullYear() : '') }) } return out };

  /* ---------- the ring (wide) ---------- */
  function ringSvg(d, items) {
    const W = 600, H = 470, cx = W / 2, cy = H / 2, R = 142, span = Math.max(d.days, 1);
    const ang = off => (-90 + Math.min(off / span, .985) * 360) * Math.PI / 180;
    const P = (off, r) => [cx + Math.cos(ang(off)) * r, cy + Math.sin(ang(off)) * r];
    const C = 2 * Math.PI * R;
    const ticks = months(d.today, span).map(m => { const [x1, y1] = P(m.off, R - 8), [x2, y2] = P(m.off, R + 8), [lx, ly] = P(m.off, R - 22); return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="rgba(var(--c-rgb),.45)" stroke-width=".5"/>${clear(items, m.off) ? `<text x="${lx.toFixed(1)}" y="${(ly + 3).toFixed(1)}" class="dt-mid" fill="rgba(var(--c2-rgb),.7)" style="font-size:11px;font-weight:500;letter-spacing:.16em">${m.label}</text>` : ''}` }).join('');
    // weekly dots on the track
    let dots = ''; for (let k = 7; k < span; k += 7) { const [x, y] = P(k, R); dots += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r=".9" fill="rgba(var(--c-rgb),.5)"/>` }
    // Labels in two columns, left and right, pushed apart so they never overlap.
    const nodes = items.slice(0, 14).map((e, i) => { const [x, y] = P(e.days, R); return { e, i, x, y, right: x >= cx - .5 && !(Math.abs(x - cx) < 1 && y > cy) } });
    for (const side of [true, false]) {
      const col = nodes.filter(n => n.right === side).sort((a, b) => a.y - b.y); let last = -1e9;
      for (const n of col) { n.ly = Math.max(n.y, last + 36); last = n.ly }
      const over = (col.at(-1)?.ly || 0) - (H - 14); if (over > 0) { let next = 1e9; for (const n of col.reverse()) { n.ly = Math.min(n.ly - over, next - 36); next = n.ly } }
    }
    const lx = side => side ? cx + R + 46 : cx - R - 46;
    const near = nodes[0];
    const node = n => { const e = n.e, c = col(e.kind), X = lx(n.right), a = n.right ? 'start' : 'end', just = d.focus && e.id === d.focus;
      return `<g class="dt-node${just ? ' dt-just' : ''}" style="--i:${n.i}">
        <polyline points="${n.x.toFixed(1)},${n.y.toFixed(1)} ${(n.right ? Math.max(n.x + 14, X - 18) : Math.min(n.x - 14, X + 18)).toFixed(1)},${n.ly.toFixed(1)} ${(X + (n.right ? -6 : 6)).toFixed(1)},${n.ly.toFixed(1)}" fill="none" stroke="${col(e.kind, .45)}" stroke-width=".5"/>
        ${n === near ? `<circle class="dt-pulse" cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="5" fill="none" stroke="${c}" stroke-width="1"/>` : ''}
        <circle class="dt-core" cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="${n === near ? 6 : 4.5}" fill="${n === near ? '#fff' : c}" style="filter:drop-shadow(0 0 6px ${c})"/>
        <text x="${X}" y="${(n.ly - 2).toFixed(1)}" text-anchor="${a}" fill="#fff" style="font-size:15px;font-weight:300">${esc(short(e.what, 20))}</text>
        <text x="${X}" y="${(n.ly + 13).toFixed(1)}" text-anchor="${a}" fill="${c}" style="font-size:10.5px;letter-spacing:.14em">${esc((e.days === 0 ? 'TODAY' : e.days === 1 ? 'TOMORROW' : 'IN ' + until(e.days).toUpperCase()) + (e.amount ? ' · ' + amt(e) : '') + (e.turns ? ' · TURNS ' + e.turns : ''))}</text></g>` };
    const swept = near ? Math.min(near.e.days / span, .985) : 0;
    return `<svg viewBox="0 0 ${W} ${H}">
      <circle cx="${cx}" cy="${cy}" r="${R + 26}" fill="none" stroke="rgba(var(--c-rgb),.12)" stroke-width=".5" stroke-dasharray="1 6"/>
      <circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="rgba(var(--c-rgb),.22)" stroke-width=".5"/>
      <circle class="dt-sweep" cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="rgba(var(--a-rgb),.85)" stroke-width="2" stroke-linecap="round" transform="rotate(-90 ${cx} ${cy})" stroke-dasharray="${C}" stroke-dashoffset="${C}" data-to="${(C * (1 - swept)).toFixed(1)}" style="filter:drop-shadow(0 0 5px rgba(var(--a-rgb),.9))"/>
      ${ticks}${dots}
      <line x1="${cx}" y1="${cy - R - 14}" x2="${cx}" y2="${cy - R + 10}" stroke="#fff" stroke-width="1"/>
      <text x="${cx}" y="${cy - R - 20}" class="dt-mid" fill="#fff" style="font-size:9px;letter-spacing:.3em">TODAY</text>
      <text x="${cx}" y="${cy - 6}" class="dt-mid dt-cval" fill="#fff" style="font-size:46px;font-weight:200">0</text>
      <text x="${cx}" y="${cy + 22}" class="dt-mid" fill="rgba(var(--c-rgb),1)" style="font-size:8.5px;letter-spacing:.24em">${esc(centreSub(d))}</text>
      ${nodes.map(node).join('')}</svg>`;
  }
  const centreSub = d => `${d.kind ? d.kind.toUpperCase() + 'S' : 'DATES'} IN ${d.days > 60 ? Math.round(d.days / 30.4) + ' MONTHS' : d.days + ' DAYS'}`;

  /* ---------- the timeline (narrow) ---------- */
  function lineSvg(d, items, W) {
    W = Math.max(280, Math.round(W)); const H = 190, y0 = 96, x0 = 14, x1 = W - 14, span = Math.max(d.days, 1);
    const X = off => x0 + Math.min(off / span, 1) * (x1 - x0);
    const ticks = months(d.today, span).map(m => `<line x1="${X(m.off).toFixed(1)}" y1="${y0 - 6}" x2="${X(m.off).toFixed(1)}" y2="${y0 + 6}" stroke="rgba(var(--c-rgb),.45)" stroke-width=".5"/>${clear(items, m.off) ? `<text x="${(X(m.off) + 3).toFixed(1)}" y="${y0 + 16}" fill="rgba(var(--c2-rgb),.7)" style="font-size:11px;font-weight:500;letter-spacing:.14em">${m.label}</text>` : ''}`).join('');
    const near = items[0];
    // Greedy label lanes above and below the line: each label takes the nearest lane where it doesn't collide.
    const lanes = { '-1': [], '1': [], '-2': [], '2': [] }, placed = [];
    for (const e of items.slice(0, 12)) {
      const x = X(e.days), name = short(e.what, 16), w = Math.max(name.length * 6.4, 34) + 8, a = x + w > W ? 'end' : 'start', l = a === 'end' ? x - w : x - 4, r = l + w;
      const L = [-1, 1, -2, 2].find(k => lanes[k].every(([p, q]) => r < p || l > q)); if (L == null) continue;
      lanes[L].push([l, r]); placed.push({ e, x, L, a, name });
    }
    const n = ({ e, x, L, a, name }, i) => { const c = col(e.kind), ly = y0 + L * 30 + (L < 0 ? -6 : 14), just = d.focus && e.id === d.focus;
      return `<g class="dt-node${just ? ' dt-just' : ''}" style="--i:${i}"><line x1="${x.toFixed(1)}" y1="${y0}" x2="${x.toFixed(1)}" y2="${(L < 0 ? ly + 16 : ly - 24).toFixed(1)}" stroke="${col(e.kind, .4)}" stroke-width=".5"/>
        ${e === near ? `<circle class="dt-pulse" cx="${x.toFixed(1)}" cy="${y0}" r="5" fill="none" stroke="${c}"/>` : ''}<circle class="dt-core" cx="${x.toFixed(1)}" cy="${y0}" r="${e === near ? 6 : 4.5}" fill="${e === near ? '#fff' : c}" style="filter:drop-shadow(0 0 6px ${c})"/>
        <text x="${(x + (a === 'start' ? -4 : 4)).toFixed(1)}" y="${(L < 0 ? ly - 4 : ly - 6).toFixed(1)}" text-anchor="${a}" fill="#fff" style="font-size:12px;font-weight:300">${esc(name)}</text>
        <text x="${(x + (a === 'start' ? -4 : 4)).toFixed(1)}" y="${(L < 0 ? ly + 8 : ly + 6).toFixed(1)}" text-anchor="${a}" fill="${c}" style="font-size:9px;letter-spacing:.12em">${esc(e.days === 0 ? 'TODAY' : until(e.days).toUpperCase())}</text></g>` };
    const len = x1 - x0;
    return `<svg viewBox="0 0 ${W} ${H}" style="-webkit-mask:linear-gradient(90deg,#000 92%,transparent);mask:linear-gradient(90deg,#000 92%,transparent)">
      <line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y0}" stroke="rgba(var(--c-rgb),.25)" stroke-width=".5"/>
      <line class="dt-sweep" x1="${x0}" y1="${y0}" x2="${x1}" y2="${y0}" stroke="rgba(var(--a-rgb),.85)" stroke-width="2" stroke-dasharray="${len}" stroke-dashoffset="${len}" data-to="${near ? (len - (X(near.days) - x0)).toFixed(1) : len}" style="filter:drop-shadow(0 0 5px rgba(var(--a-rgb),.9))"/>
      ${ticks}<text x="${x0}" y="${y0 - 10}" fill="#fff" style="font-size:8.5px;letter-spacing:.24em">NOW</text>${items.slice(0, 12).filter(e => !placed.some(p => p.e === e)).map(e => `<circle cx="${X(e.days).toFixed(1)}" cy="${y0}" r="3.5" fill="${col(e.kind)}" class="dt-node" style="--i:9"/>`).join('')}${placed.map(n).join('')}</svg>`;
  }

  let cur = null;
  UI.registerPanel('dates', (body, d, h) => {
    cur = { h, d };
    const items = d.items || [], money = d.monthly_total_gbp > 0 && (!d.kind || d.kind === 'bill');
    const win = d.days > 60 ? `next ${Math.round(d.days / 30.4)} months` : `next ${d.days} days`;
    const first = items[0];
    body.innerHTML = `<div class="ev">
      <div class="dt-top"><div><div class="ev-k">Dates · ${esc(win)}${d.kind ? ' · ' + esc(d.kind) + 's' : ''}</div>
        <div class="ev-h">${first ? `${esc(first.what)} <span class="ev-acc">${first.days === 0 ? 'today' : first.days === 1 ? 'tomorrow' : 'in ' + first.days + ' days'}</span>` : d.saved_total ? 'Nothing in this window' : 'No dates yet'}</div></div>
        ${money ? `<div class="dt-tot"><span class="ev-big dt-money">£0</span><span class="ev-sub">a month in regular bills<br><span class="ev-foot">${esc(EV.money(d.yearly_total_gbp, 'GBP', 0))} a year</span></span></div>` : ''}</div>
      ${d.saved_total ? `<div class="dt-body"><div class="dt-viz"></div>
        <div class="dt-list"><div class="ev-scroll dt-rows">${items.map((e, k) => `<div class="ev-row${e.days <= 3 ? ' dt-soon' : ''}${d.focus === e.id ? ' dt-just' : ''}" style="--i:${k}">
          <span class="ev-n">${esc(until(e.days))}<small>${esc(+e.date.slice(8) + ' ' + MON[+e.date.slice(5, 7) - 1])}</small></span>
          <div><b><span class="dt-g" style="color:${col(e.kind)}">${GLYPH[e.kind] || '·'}</span>${esc(e.what)}</b><br><small>${esc([e.kind, e.repeat !== 'none' ? e.repeat : 'one-off', e.turns ? 'turns ' + e.turns : '', e.remind_on ? 'reminder ' + e.remind_on.slice(5).split('-').reverse().join('/') : ''].filter(Boolean).join(' · '))}</small></div>
          <span class="dt-amt">${esc(amt(e))}${e.amount && e.currency && e.currency !== 'GBP' && e.gbp != null ? `<small>≈ ${esc(EV.money(e.gbp, 'GBP'))}</small>` : ''}</span></div>`).join('') || '<div class="ev-sub" style="padding:14px 0">Nothing due in this window. Say <b>next 3 months</b>.</div>'}</div></div></div>`
        : `<div class="dt-empty">Tell me a date to keep.<br>"Netflix is £10.99 on the 5th" · "Mum's birthday is 3 March"</div>`}
      <div class="ev-foot">Say <b>just bills</b> · <b>next 3 months</b> · <b>remove ${esc(short(first?.what || 'Netflix', 18))}</b></div></div>`;
    const root = body.firstChild, viz = root.querySelector('.dt-viz');
    let mode = '';
    const draw = () => {
      if (!viz) return; const narrow = !EV.wide(root); root.classList.toggle('dt-narrow', narrow);
      const m = narrow ? 'line:' + Math.round(viz.clientWidth / 40) : 'ring'; if (m === mode) return; mode = m;
      viz.innerHTML = narrow ? lineSvg(d, items, viz.clientWidth || root.clientWidth) : ringSvg(d, items);
      requestAnimationFrame(() => requestAnimationFrame(() => viz.querySelectorAll('[data-to]').forEach(c => c.style.strokeDashoffset = c.dataset.to)));
      const cv = viz.querySelector('.dt-cval');
      if (cv) EV.countUp(cv, items.length, { ms: 900 });
    };
    const ro = new ResizeObserver(draw); ro.observe(root); draw(); h.cleanup.push(() => { ro.disconnect(); if (cur?.h === h) cur = null });
    if (money) EV.countUp(root.querySelector('.dt-money'), d.monthly_total_gbp, { prefix: '£', dp: d.monthly_total_gbp >= 1000 ? 0 : 2, ms: 1400 });
  }, { safe: true });

  /* ---------- voice follow-ups while the panel is open ---------- */
  const open = () => !!(cur && document.body.contains(cur.h.body));
  const whenOpen = re => ({ [Symbol.match]: t => open() ? String(t).toLowerCase().trim().replace(/[.!?]+$/, '').match(re) : null });
  async function ask(body) {
    if (!tok()) return window.brain?.ready?.() ? window.brain.ask(body.op === 'remove' ? `remove ${body.what} from my dates` : `what ${body.kind || 'dates'} are coming up in the next ${body.days} days`) : J.say('Your dates live on my server. Link this device first.');
    try { const r = await api(body); if (r.show) UI.show(r.show.input || r.show); return J.say(r.say || 'Done.') }
    catch (e) { return J.say(`I couldn't do that: ${e.message}`) }
  }
  const KIND = { bill: 'bill', bills: 'bill', subscription: 'bill', subscriptions: 'bill', subs: 'bill', payments: 'bill', birthday: 'birthday', birthdays: 'birthday', anniversaries: 'birthday', renewal: 'renewal', renewals: 'renewal', deadline: 'deadline', deadlines: 'deadline' };
  const KRE = '(bills?|subscriptions?|subs|payments|birthdays?|anniversaries|renewals?|deadlines?)';
  const N = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, eighteen: 18 };
  const UNIT = { day: 1, week: 7, fortnight: 14, month: 30.4, year: 365 };
  J.addIntent(whenOpen(new RegExp(`^(?:(?:show(?: me)? |and |what about |now )?(?:just|only)(?: the)? ${KRE}|${KRE} only|(?:what about|and|show(?: me)?)(?: the| my)? ${KRE})$`)), m => ask({ days: cur.d.days, kind: KIND[m[1] || m[2] || m[3]] }));
  J.addIntent(whenOpen(/^(?:all|everything|all of them|show (?:me )?everything|all dates|the lot)$/), () => ask({ days: cur.d.days, kind: '' }));
  J.addIntent(whenOpen(/^(?:(?:show(?: me)?|what about|and|over|for) )?(?:the )?(?:next|coming) (?:(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|twelve|eighteen) )?(day|week|fortnight|month|year)s?$|^(?:this|rest of the) (month|year)$/), m => {
    const n = m[1] ? (/^\d/.test(m[1]) ? +m[1] : N[m[1]]) : 1, u = m[2] || m[3];
    return ask({ days: Math.round(n * UNIT[u]), kind: cur.d.kind || '' });
  });
  J.addIntent(whenOpen(/^(?:remove|delete|forget|drop|get rid of|take off|i cancelled|i've cancelled|ive cancelled|cancelled) (?:my |the )?(.+?)(?: from (?:the |my )?(?:list|dates))?(?: please)?$/), m => ask({ op: 'remove', what: m[1] }));
  J.everydayDates = { open, ask };
})();
