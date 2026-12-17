// Price check panel ('prices'): horizontal bars racing out to each shop's price, the cheapest glowing in the
// accent and labelled, store names, the price in both currencies and a verdict line ("UK is £42 cheaper").
// Voice while open: "open the cheapest", "open number two", "open Amazon", "what about in the UK",
// "which is cheapest".
(() => {
  const J = window.J, UI = window.JarvisUI, EV = window.EV; if (!J || !UI || !EV) return;
  const esc = EV.esc;
  const css = document.createElement('style');
  css.textContent = `
.pr-verdict{font:200 clamp(22px,3.6vw,34px)/1.15 var(--evf);color:#fff;text-shadow:0 0 16px rgba(var(--a-rgb),.7);animation:evin .8s both 1.6s}
.pr-list{display:flex;flex-direction:column;gap:14px;padding:4px 0 10px}
.pr-o{display:grid;grid-template-columns:26px minmax(0,1fr) auto;gap:2px 12px;align-items:center;animation:evin .6s both;animation-delay:calc(var(--i)*.09s)}
.pr-o .ev-n{font-size:18px;grid-row:span 2}
.pr-name{font:400 15px var(--evf);color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pr-name small{font:300 12px var(--evf);color:rgba(var(--c2-rgb),.7);margin-left:8px}
.pr-p{text-align:right;font:300 18px var(--evf);color:#fff;font-variant-numeric:tabular-nums;white-space:nowrap}
.pr-p small{display:block;font:400 11px var(--evf);letter-spacing:.04em;color:rgba(var(--c-rgb),1)}
.pr-track{grid-column:2/4;position:relative;height:8px;-webkit-mask:linear-gradient(90deg,#000 80%,transparent);mask:linear-gradient(90deg,#000 80%,transparent)}
.pr-track::before{content:"";position:absolute;left:0;right:0;top:50%;border-top:.5px solid rgba(var(--c-rgb),.18)}
.pr-bar{position:absolute;left:0;top:2px;height:4px;width:0;border-radius:2px;background:linear-gradient(90deg,rgba(var(--c-rgb),.15),rgba(var(--c-rgb),1));box-shadow:0 0 10px rgba(var(--c-rgb),.6);transition:width 1.5s cubic-bezier(.25,.8,.2,1)}
.pr-bar::after{content:"";position:absolute;right:-3px;top:-3px;width:10px;height:10px;border-radius:50%;background:#fff;box-shadow:0 0 10px rgba(var(--c-rgb),1)}
.pr-o.best .pr-bar{background:linear-gradient(90deg,rgba(var(--a-rgb),.15),rgba(var(--a-rgb),1));box-shadow:0 0 16px rgba(var(--a-rgb),.9)}
.pr-o.best .pr-bar::after{box-shadow:0 0 14px rgba(var(--a-rgb),1);animation:evpulse 1.4s infinite 1.6s}
.pr-o.best .pr-name{text-shadow:0 0 12px rgba(var(--a-rgb),.8)}
.pr-tag{font:500 9px var(--evf);letter-spacing:.24em;text-transform:uppercase;color:rgba(var(--a-rgb),1);margin-left:10px;animation:evin .5s both 1.5s}
.pr-out{opacity:.5}
.pr-out .pr-name small::after{content:" · out of stock"}`;
  document.head.append(css);

  const tok = () => { try { return localStorage.getItem('jarvis.serverToken') || '' } catch { return '' } };
  const srv = () => { try { return window.brain?.server?.() || '' } catch { return '' } };
  let cur = null;

  UI.registerPanel('prices', (b, d, h) => {
    const offers = d.offers || [], local = d.local || 'GBP';
    const gs = offers.map(o => o.gbp).filter(g => g > 0), max = Math.max(...gs, 1), base = Math.min(...gs, max) * .75; // a baseline so close prices still race visibly apart
    const cheap = offers.find(o => o.n === d.cheapest) || offers[0];
    const second = (o, cur) => cur === 'GBP' ? (local !== 'GBP' && o.local != null ? EV.money(o.local, local, 0) : '') : (o.gbp != null ? EV.money(o.gbp, 'GBP', 0) : '');
    b.innerHTML = `<div class="ev">
      <div><div class="ev-k">Price check · ${esc(d.where || '')}</div><div class="ev-h">${esc(d.product || d.title || '')}</div></div>
      <div class="ev-scroll"><div class="pr-list">${offers.map((o, i) => `<div class="pr-o${o === cheap ? ' best' : ''}${o.in_stock === false ? ' pr-out' : ''}" style="--i:${i}">
        <span class="ev-n">${o.n}</span>
        <div class="pr-name">${esc(o.store)}${o === cheap ? '<span class="pr-tag">cheapest</span>' : ''}<small>${esc([o.region, o.note].filter(Boolean).join(' · '))}</small></div>
        <div class="pr-p"><span data-p="${i}">${EV.money(0, o.currency, 0)}</span><small>${esc(second(o, o.currency))}</small></div>
        <div class="pr-track"><div class="pr-bar" data-w="${o.gbp ? 20 + 80 * (o.gbp - base) / Math.max(1, max - base) : 0}"></div></div></div>`).join('')}</div></div>
      ${d.verdict ? `<div class="pr-verdict">${esc(d.verdict)}</div>` : ''}
      <div class="ev-foot">Say <b>open the cheapest</b> · <b>open number two</b> · <b>what about in the UK</b></div></div>`;
    requestAnimationFrame(() => requestAnimationFrame(() => b.querySelectorAll('.pr-bar').forEach((el, i) => { el.style.transitionDelay = (i * .12 + .2) + 's'; el.style.width = el.dataset.w + '%' })));
    offers.forEach((o, i) => setTimeout(() => { EV.countUp(b.querySelector(`[data-p="${i}"]`), o.price, { ms: 1500 }); fmt(b, i, o) }, i * 120 + 200));
    h.cleanup.push(() => { if (cur?.h === h) cur = null });
    cur = { d, h };
  }, { safe: true });
  // countUp writes plain numbers; put the currency symbol back once the race finishes.
  const fmt = (b, i, o) => setTimeout(() => { const el = b.querySelector(`[data-p="${i}"]`); if (el) el.textContent = EV.money(o.price, o.currency, o.price >= 1000 ? 0 : o.currency === 'GBP' || o.currency === 'USD' || o.currency === 'EUR' ? 2 : 0) }, 1550);

  /* ---------- voice follow-ups while it is open ---------- */
  const N = { one: 1, first: 1, two: 2, second: 2, three: 3, third: 3, four: 4, fourth: 4, five: 5, fifth: 5, six: 6, sixth: 6 };
  const open = () => !!(cur && document.body.contains(cur.h.body));
  const whenOpen = re => ({ [Symbol.match]: t => open() ? String(t).toLowerCase().match(re) : null });
  function pick(t) {
    const os = cur.d.offers || [];
    if (/cheapest|best|lowest/.test(t)) return os.find(o => o.n === cur.d.cheapest) || os[0];
    if (/dearest|most expensive|priciest/.test(t)) return os.at(-1);
    const m = t.match(/\b(\d|one|two|three|four|five|six|first|second|third|fourth|fifth|sixth|last)\b/);
    if (m) return m[1] === 'last' ? os.at(-1) : os[(/\d/.test(m[1]) ? +m[1] : N[m[1]]) - 1];
    return os.find(o => t.includes(o.store.toLowerCase().split(/[ .(]/)[0]));
  }
  J.addIntent(whenOpen(/^(?:open|show(?: me)?|go to|take me to|buy(?: it from)?|link(?: to)?)\s+(?:up\s+)?(?:the\s+)?(.+?)(?: one| link| page| offer| deal)?$/), m => {
    const o = pick(m[1]); cur.h.touch?.();
    if (!o) return J.say("I'm not sure which one you mean.");
    const u = UI.safeUrl(o.url) || 'https://www.google.com/search?q=' + encodeURIComponent(`${cur.d.product} ${o.store}`);
    window.open(u, '_blank', 'noopener');
    return J.say(`Opening ${o.store}.`);
  });
  J.addIntent(whenOpen(/^(?:which (?:one )?is |what'?s |what is )?(?:the )?(cheapest|best (?:price|deal))\??$/), () => { const o = pick('cheapest'); cur.h.touch?.(); return J.say(`${o.store}, at ${EV.money(o.price, o.currency, 0)}${o.currency !== 'GBP' && o.gbp ? `, about ${EV.money(o.gbp, 'GBP', 0)}` : ''}.${cur.d.verdict ? ' ' + cur.d.verdict + '.' : ''}`) });
  J.addIntent(whenOpen(/^(?:and |ok |okay |so )?(?:what about|how about|and in|compare(?: it)? (?:with|to)|is it cheaper)\s+(?:in |at |on |with )?(?:the )?(.+?)\??$/), async m => {
    const where = m[1].replace(/^the /, '').replace(/\b(uk)\b/, 'UK');
    if (/^(cheapest|number|one|two|three|first|second|third)\b/.test(where)) return;
    const product = cur.d.query || cur.d.product;
    if (window.brain?.ready?.()) return window.brain.ask(`Price check ${product} in ${where}`);
    J.say(`Checking ${where}.`);
    try {
      const r = await fetch(srv() + '/api/everyday/prices', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok() }, body: JSON.stringify({ product, where }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status);
      UI.show(j); J.say(j.say);
    } catch (e) { J.say("I couldn't check that: " + e.message) }
  });
})();
