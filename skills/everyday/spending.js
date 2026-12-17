// Spending panel (type 'spending'): what he spent, by category and by day, in GBP with the local equivalent.
// From the brain's log_spend / spending_summary / undo_spend tools (server/everyday/spending.js).
// The donut sweeps in arc by arc, the total counts up, daily bars grow, latest entries slide in.
// While it is open: "today", "this week", "this month", "this year", "just food", "everything", "delete the last one".
(() => {
  const J = window.J, UI = window.JarvisUI, EV = window.EV; if (!J || !UI || !EV) return;
  const esc = EV.esc;
  const tok = () => { try { return localStorage.getItem('jarvis.serverToken') || '' } catch { return '' } };
  const api = async body => {
    const r = await fetch('api/everyday/spending', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok() }, body: JSON.stringify({ tz: Intl.DateTimeFormat().resolvedOptions().timeZone, ...body }) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status); return j;
  };
  // Category colours from the theme only: main, accent, soft, at stepped strengths.
  const COL = { food: ['--c-rgb', 1], transport: ['--a-rgb', 1], shopping: ['--c2-rgb', .95], bills: ['--c-rgb', .55], fun: ['--a-rgb', .55], health: ['--c2-rgb', .55], business: ['--c-rgb', .32], other: ['--c2-rgb', .3] };
  const col = c => { const [v, a] = COL[c] || COL.other; return `rgba(var(${v}),${a})` };
  const GLYPH = { food: '◒', transport: '➝', shopping: '◇', bills: '≡', fun: '✦', health: '✚', business: '▣', other: '·' };

  const css = document.createElement('style');
  css.textContent = `
.sp-main{display:grid;grid-template-columns:auto 1fr;gap:18px 40px;align-items:center}
.ev.sp-narrow .sp-main{grid-template-columns:1fr;justify-items:center}
.sp-donut{position:relative;width:220px;height:220px}
.ev.sp-narrow .sp-donut{width:190px;height:190px}
.sp-donut svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.sp-arc{fill:none;stroke-width:9;transition:stroke-dashoffset 1s cubic-bezier(.4,.1,.2,1);filter:drop-shadow(0 0 5px currentColor)}
.sp-mid{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.sp-mid .sp-tot{font:200 34px/1 var(--evf);color:#fff;text-shadow:0 0 18px rgba(var(--c-rgb),.9);font-variant-numeric:tabular-nums}
.sp-mid .sp-loc{font:300 13px var(--evf);color:rgba(var(--c2-rgb),.85);margin-top:6px;font-variant-numeric:tabular-nums}
.sp-mid .ev-k{font-size:8.5px;margin-top:8px}
.sp-legend{display:flex;flex-direction:column;gap:2px;min-width:0;width:100%}
.sp-lg{display:grid;grid-template-columns:12px 1fr auto auto;gap:10px;align-items:baseline;padding:6px 0;border-bottom:.5px solid rgba(var(--c-rgb),.18);animation:evin .5s both;animation-delay:calc(.35s + var(--i)*.16s)}
.sp-lg i{width:8px;height:8px;border-radius:50%;align-self:center;box-shadow:0 0 8px currentColor}
.sp-lg b{font:300 15px var(--evf);color:#fff;text-transform:capitalize}
.sp-lg small{font:400 11px var(--evf);color:rgba(var(--c-rgb),1);letter-spacing:.08em}
.sp-lg em{font:200 16px var(--evf);font-style:normal;color:rgba(var(--c2-rgb),.95);font-variant-numeric:tabular-nums;min-width:70px;text-align:right}
.sp-lg.sp-off{opacity:.3}
.sp-bars{position:relative;display:flex;align-items:flex-end;gap:3px;height:110px;-webkit-mask:linear-gradient(90deg,transparent,#000 4%,#000 96%,transparent);mask:linear-gradient(90deg,transparent,#000 4%,#000 96%,transparent)}
.sp-bar{flex:1;height:110px;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;min-width:0}
.sp-bar u{display:block;flex:none;width:min(70%,22px);height:calc(76px * var(--h) / 100);transform:scaleY(0);transform-origin:50% 100%;background:linear-gradient(rgba(var(--c-rgb),.95),rgba(var(--c-rgb),.08));box-shadow:0 0 10px rgba(var(--c-rgb),.45);border-radius:1px;transition:transform 1.1s cubic-bezier(.2,.8,.2,1);transition-delay:calc(.5s + var(--i)*.04s)}
.sp-bars.grow u{transform:none}
.sp-bar.sp-now u{background:linear-gradient(rgba(var(--a-rgb),1),rgba(var(--a-rgb),.1));box-shadow:0 0 12px rgba(var(--a-rgb),.7)}
.sp-bar s{flex:none;height:12px;line-height:12px;text-decoration:none;font:400 9px var(--evf);color:rgba(var(--c2-rgb),.6);margin-top:5px;letter-spacing:.04em;white-space:nowrap}
.sp-bar.sp-now s{color:rgba(var(--a-rgb),1)}
.sp-bar b{flex:none;height:14px;font:300 10px/14px var(--evf);color:#fff;margin-bottom:3px;visibility:hidden;white-space:nowrap}
.sp-bar.sp-lab b{visibility:visible;animation:evin .5s both 1.4s}
.sp-base{position:absolute;left:0;right:0;bottom:17px;border-bottom:.5px solid rgba(var(--c-rgb),.35)}
.sp-new{display:flex;gap:12px;align-items:baseline;font:300 14px var(--evf);color:rgba(var(--c2-rgb),.9);animation:evin .6s both}
.sp-new b{font:300 18px var(--evf);color:#fff;text-shadow:0 0 12px rgba(var(--a-rgb),.9)}
.sp-rows .ev-row b{font-weight:300}
.sp-rows .ev-row .sp-g{font:200 18px var(--evf);color:rgba(var(--c-rgb),1);min-width:1.2em;text-align:center}
.sp-rows .ev-row.sp-just{animation:spflash 2.4s both}
@keyframes spflash{0%{opacity:0;transform:translateX(-20px)}20%{opacity:1;transform:none;text-shadow:0 0 14px rgba(var(--a-rgb),1)}100%{text-shadow:none}}`;
  document.head.append(css);

  let cur = null;
  const fmt = (n, c, dp) => EV.money(n, c, dp ?? (c === 'THB' || c === 'JPY' || n >= 1000 ? 0 : 2));

  function donut(cats, focus) {
    const R = 92, C = 2 * Math.PI * R, total = cats.reduce((s, c) => s + c.gbp, 0) || 1, gap = cats.length > 1 ? 3 : 0;
    let off = 0;
    const arcs = cats.map((c, k) => {
      const len = Math.max(0, c.gbp / total * C - gap), a = `<circle class="sp-arc" data-k="${k}" cx="110" cy="110" r="${R}" style="stroke-dashoffset:${len}px;color:${col(c.name)};stroke:${col(c.name)};opacity:${focus && focus !== c.name ? .22 : 1}" stroke-dasharray="${len} ${C}" transform="rotate(${-90 + off / C * 360} 110 110)"/>`;
      off += c.gbp / total * C; return a;
    }).join('');
    return `<svg viewBox="0 0 220 220"><circle cx="110" cy="110" r="${R}" fill="none" stroke="rgba(var(--c-rgb),.1)" stroke-width="9"/><circle cx="110" cy="110" r="${R - 12}" fill="none" stroke="rgba(var(--c-rgb),.22)" stroke-width=".5"/><circle cx="110" cy="110" r="${R + 10}" fill="none" stroke="rgba(var(--c-rgb),.14)" stroke-width=".5" stroke-dasharray="1 5"/>${arcs}</svg>`;
  }

  UI.registerPanel('spending', (body, d, h) => {
    cur = { h, d };
    const cats = d.cats || [], bars = d.bars || [], latest = d.latest || [];
    const max = Math.max(...bars.map(b => b.gbp), 0.01), nowBar = bars.find(b => b.now);
    const topIdx = bars.reduce((m, b, i) => b.gbp > (bars[m]?.gbp || 0) ? i : m, 0);
    const lg = d.logged;
    body.innerHTML = `<div class="ev">
      <div><div class="ev-k">Spending · ${esc(d.label || d.period)}${d.category ? ' · ' + esc(d.category) : ''}</div>
        ${lg ? `<div class="sp-new"><span>Just logged</span><b>${esc(fmt(lg.amount, lg.currency))}</b><span>${esc(lg.what)}${lg.currency !== 'GBP' && lg.gbp != null ? ' · ' + esc(fmt(lg.gbp, 'GBP')) : ''}</span></div>` : ''}</div>
      <div class="sp-main"><div class="sp-donut">${donut(cats, d.category)}<div class="sp-mid"><div class="sp-tot">£0</div>${d.local ? `<div class="sp-loc">≈ ${esc(fmt(0, d.local.currency))}</div>` : ''}<div class="ev-k">${d.count || 0} ${d.count === 1 ? 'entry' : 'entries'}</div></div></div>
        <div class="sp-legend">${cats.map((c, k) => `<div class="sp-lg ${c.on === false ? 'sp-off' : ''}" style="--i:${k}"><i style="color:${col(c.name)};background:${col(c.name)}"></i><b>${esc(c.name)}</b><small>${c.pct}%</small><em>${esc(fmt(c.gbp, 'GBP'))}</em></div>`).join('') || '<div class="ev-sub">Nothing logged yet. Say "I spent 200 baht on lunch".</div>'}</div></div>
      ${bars.length ? `<div class="sp-bars"><div class="sp-base"></div>${bars.map((b, k) => `<div class="sp-bar ${b.now ? 'sp-now' : ''} ${(k === topIdx && b.gbp) || (b.now && b.gbp) ? 'sp-lab' : ''}" style="--i:${k}"><b>${esc(fmt(b.gbp, 'GBP', 0))}</b><u style="--h:${Math.max(b.gbp ? 3 : 0, b.gbp / max * 100).toFixed(1)}"></u><s>${esc(bars.length > 16 && k % 3 && !b.now ? '' : b.label)}</s></div>`).join('')}</div>` : ''}
      <div class="ev-scroll sp-rows">${latest.map((e, k) => `<div class="ev-row ${lg && e.id === lg.id ? 'sp-just' : ''}" style="--i:${k}"><span class="sp-g" style="color:${col(e.category)}">${GLYPH[e.category] || '·'}</span><div><b>${esc(e.what)}</b><br><small>${esc(e.category)} · ${esc(EV.ago(e.at))}${e.currency !== 'GBP' ? ' · ' + esc(fmt(e.amount, e.currency)) : ''}</small></div><span class="ev-n" style="font-size:18px">${e.gbp != null ? esc(fmt(e.gbp, 'GBP')) : esc(fmt(e.amount, e.currency))}</span></div>`).join('')}</div>
      <div class="ev-foot">Say <b>this month</b> · <b>just food</b> · <b>delete the last one</b>${nowBar ? ` · today <b>${esc(fmt(nowBar.gbp, 'GBP'))}</b>` : ''}</div></div>`;
    const root = body.firstChild, fit = () => root.classList.toggle('sp-narrow', !EV.wide(root));
    const ro = new ResizeObserver(fit); ro.observe(root); fit(); h.cleanup.push(() => ro.disconnect());
    // Arcs sweep in one after another; bars grow; numbers count up.
    const arcs = [...root.querySelectorAll('.sp-arc')];
    arcs.forEach((a, k) => setTimeout(() => { a.style.strokeDashoffset = 0 }, 250 + k * 220));
    requestAnimationFrame(() => requestAnimationFrame(() => root.querySelector('.sp-bars')?.classList.add('grow')));
    EV.countUp(root.querySelector('.sp-tot'), d.total_gbp || 0, { prefix: '£', dp: d.total_gbp >= 1000 ? 0 : 2, ms: 1400 });
    if (d.local) { const el = root.querySelector('.sp-loc'), sym = fmt(0, d.local.currency).replace(/[\d.,\s]+$/, ''); EV.countUp(el, d.local.amount, { prefix: '≈ ' + sym, ms: 1400 }) }
  }, { safe: true });

  /* ---------- voice follow-ups while the panel is open ---------- */
  const open = () => !!(cur && document.body.contains(cur.h.body));
  const whenOpen = re => ({ [Symbol.match]: t => open() ? String(t).toLowerCase().replace(/[.!?]+$/, '').match(re) : null });
  async function ask(body) {
    if (!tok()) return J.say('Spending lives on my server. Link this device first.');
    try { const r = await api(body); if (r.show) UI.show(r.show); return J.say(r.say || 'Done.') }
    catch (e) { return J.say(`I couldn't get that: ${e.message}.`) }
  }
  const CAT = '(food|transport|travel|shopping|bills|fun|health|business|other)', PER = { today: 'today', day: 'today', week: 'week', month: 'month', year: 'year' };
  const catOf = c => c === 'travel' ? 'transport' : c;
  J.addIntent(whenOpen(/^(?:(?:and |what about |how about |show(?: me)? |for |over )?(?:this |the )?(today|day|week|month|year))(?: so far)?$/), m => ask({ op: 'summary', period: PER[m[1]], category: cur.d.category || '' }));
  J.addIntent(whenOpen(new RegExp(`^(?:just|only|show(?: me)?(?: just| only)?|what about|how about|and|filter(?: by)?|on) ${CAT}(?: this (week|month|year)| today)?$|^${CAT} only$`)), m => ask({ op: 'summary', period: PER[m[2]] || cur.d.period, category: catOf(m[1] || m[3]) }));
  J.addIntent(whenOpen(/^(?:all|everything|all categories|show everything|every category|all of it)$/), () => ask({ op: 'summary', period: cur.d.period, category: '' }));
  J.addIntent(whenOpen(/^(?:delete|remove|undo|scrap|cancel|bin) (?:the |that )?(?:last|that|latest)(?: one| entry| expense| spend| thing)?$|^undo(?: that)?$|^that was wrong$/), () => ask({ op: 'undo' }));
  J.everydaySpending = { open, ask };
})();
