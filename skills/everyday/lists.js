// Lists panel (type 'list'): shopping, to-do, packing, anything. The brain's list_update / list_show tools
// (server/everyday/lists.js) return the full list each time, so the panel updates live: new items glide in with a
// glow, ticked items get a drawn strike-through and sink, removed ones collapse away, a ring counts what's done.
// No list named -> every list side by side as columns.
// While it is open: "add oat milk", "tick off eggs", "remove bread", "clear the list", "show the packing list".
(() => {
  const J = window.J, UI = window.JarvisUI, EV = window.EV; if (!J || !UI || !EV) return;
  const esc = EV.esc;
  const tok = () => { try { return localStorage.getItem('jarvis.serverToken') || '' } catch { return '' } };
  const api = async body => {
    const r = await fetch('api/everyday/lists', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok() }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status); return j;
  };

  const css = document.createElement('style');
  css.textContent = `
.ls-top{display:flex;align-items:center;gap:22px}
.ls-top .ls-t{flex:1;min-width:0}
.ls-ring{position:relative;flex:none;width:96px;height:96px}
.ls-ring svg{position:absolute;inset:0}
.ls-ring b{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;font:200 32px/1 var(--evf);color:#fff;text-shadow:0 0 14px rgba(var(--c-rgb),.9)}
.ls-ring b small{font:400 8px var(--evf);letter-spacing:.24em;color:rgba(var(--c-rgb),1);margin-top:5px}
.ls-items{list-style:none;margin:0;padding:0 2px}
.ev.ls-wide .ls-items.ls-many{columns:2;column-gap:44px}
.ls-i{position:relative;display:flex;align-items:center;gap:14px;padding:11px 0;border-bottom:.5px solid rgba(var(--c-rgb),.2);break-inside:avoid;animation:evin .55s both;animation-delay:calc(var(--i,0)*.045s)}
.ls-i span{position:relative;font:300 18px/1.3 var(--evf);color:#fff;transition:color .8s,opacity .8s}
.ls-i span::after{content:"";position:absolute;left:-3px;right:-3px;top:55%;height:1px;background:rgba(var(--a-rgb),1);box-shadow:0 0 6px rgba(var(--a-rgb),.9);transform:scaleX(0);transform-origin:left}
.ls-i i{flex:none;width:14px;height:14px;border-radius:50%;border:.5px solid rgba(var(--c-rgb),.9);box-shadow:0 0 8px rgba(var(--c-rgb),.35);position:relative}
.ls-i i::after{content:"";position:absolute;left:4px;top:1px;width:4px;height:8px;border:solid rgba(var(--a-rgb),1);border-width:0 1.2px 1.2px 0;transform:rotate(45deg) scale(0);transition:transform .35s .1s}
.ls-i.ls-done{opacity:.42}
.ls-i.ls-done span{color:rgba(var(--c2-rgb),.8)}
.ls-i.ls-done span::after{transform:scaleX(1);background:rgba(var(--c2-rgb),.6);box-shadow:none}
.ls-i.ls-done i{border-color:rgba(var(--a-rgb),.6)}.ls-i.ls-done i::after{transform:rotate(45deg) scale(1)}
.ls-i.ls-new{animation:lsglide .9s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--i,0)*.12s)}
.ls-i.ls-new span{animation:lsglow 2.4s ease-out both;animation-delay:calc(var(--i,0)*.12s)}
.ls-i.ls-tick{animation:lssink 1.4s 1s both}
.ls-i.ls-tick span::after{animation:lsstrike .7s cubic-bezier(.6,0,.3,1) .25s both}
.ls-i.ls-tick i::after{transform:rotate(45deg) scale(1)}
.ls-i.ls-gone{animation:lsgone .9s .2s both;overflow:hidden}
.ls-i.ls-gone span::after{transform:scaleX(1)}
.ls-empty{font:300 15px var(--evf);color:rgba(var(--c2-rgb),.7);padding:18px 0;animation:evin .6s both}
.ls-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px 38px;align-content:start}
.ls-col{animation:evin .7s both;animation-delay:calc(var(--i,0)*.12s);-webkit-mask:linear-gradient(#000 75%,transparent);mask:linear-gradient(#000 75%,transparent);min-height:0}
.ls-col h3{display:flex;align-items:baseline;justify-content:space-between;margin:0 0 4px;padding-bottom:8px;border-bottom:.5px solid rgba(var(--c-rgb),.55);font:300 19px var(--evf);color:#fff;text-shadow:0 0 10px rgba(var(--c-rgb),.7);text-transform:capitalize}
.ls-col h3 em{font:200 26px var(--evf);font-style:normal;color:rgba(var(--c-rgb),1)}
.ls-col .ls-i{padding:7px 0}.ls-col .ls-i span{font-size:15px}
@keyframes lsglide{from{opacity:0;transform:translateX(-28px);filter:blur(6px)}60%{opacity:1}}
@keyframes lsglow{0%{text-shadow:0 0 22px rgba(var(--c-rgb),1),0 0 4px #fff}100%{text-shadow:none}}
@keyframes lsstrike{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes lssink{from{opacity:1;transform:none}to{opacity:.42;transform:translateY(4px)}}
@keyframes lsgone{from{max-height:60px;opacity:.7}to{max-height:0;opacity:0;padding:0;border-color:transparent}}`;
  document.head.append(css);

  let cur = null;
  const row = (it, k, cls = '') => `<li class="ls-i ${it.done ? 'ls-done' : ''} ${cls}" style="--i:${k}" data-id="${esc(it.id || '')}"><i></i><span>${esc(it.text)}</span></li>`;
  const countRing = (open, done) => {
    const total = open + done, f = total ? done / total : 0, r = 42, c = 2 * Math.PI * r;
    return `<div class="ls-ring"><svg viewBox="0 0 96 96" class="ev-glow"><circle cx="48" cy="48" r="${r}" fill="none" stroke="rgba(var(--c-rgb),.16)" stroke-width="1.5"/>
      <circle cx="48" cy="48" r="${r}" fill="none" stroke="rgba(var(--a-rgb),1)" stroke-width="2" stroke-linecap="round" transform="rotate(-90 48 48)" stroke-dasharray="${c}" stroke-dashoffset="${c}" style="transition:stroke-dashoffset 1.6s cubic-bezier(.3,.7,.2,1) .4s" data-to="${c * (1 - f)}"/></svg>
      <b><span class="ls-n">0</span><small>${open ? 'TO GO' : total ? 'ALL DONE' : 'EMPTY'}</small></b></div>`;
  };

  UI.registerPanel('list', (body, d, h) => {
    cur = { h, d };
    const ch = d.changed || {}, added = new Set(ch.added || []), ticked = new Set(ch.done || []);
    if (d.overview) {
      const cols = d.lists || [];
      body.innerHTML = `<div class="ev"><div><div class="ev-k">Lists</div><div class="ev-h">${cols.length ? `${cols.length} list${cols.length > 1 ? 's' : ''} on the go` : 'No lists yet'}</div></div>
        <div class="ev-scroll"><div class="ls-cols">${cols.map((c, k) => `<section class="ls-col" style="--i:${k}"><h3><span>${esc(c.list)}</span><em data-n="${c.open}">0</em></h3><ul class="ls-items">${c.items.map((it, j) => row(it, j + k * 2)).join('') || '<li class="ls-empty">All done</li>'}</ul></section>`).join('')
          || '<div class="ls-empty">Say "add milk to my shopping list" to start one.</div>'}</div></div>
        <div class="ev-foot">Say <b>show the ${esc(cols[0]?.list || 'shopping')} list</b></div></div>`;
      body.querySelectorAll('em[data-n]').forEach((e, k) => setTimeout(() => EV.countUp(e, +e.dataset.n, { ms: 800 }), 300 + k * 120));
      return;
    }
    const items = d.items || [];
    const gone = (ch.removed || []).map((text, k) => row({ text, done: true }, k, 'ls-gone')).join('');
    const list = items.map((it, k) => row(it, k, added.has(it.id) ? 'ls-new' : ticked.has(it.id) ? 'ls-tick' : '')).join('');
    body.innerHTML = `<div class="ev"><div class="ls-top"><div class="ls-t"><div class="ev-k">${esc(d.list || 'list')} list</div><div class="ev-h">${d.open ? `${d.open} thing${d.open > 1 ? 's' : ''} to ${/shop/.test(d.list) ? 'get' : /pack/.test(d.list) ? 'pack' : 'do'}` : items.length ? 'All done' : 'Empty'}</div>
        <div class="ev-sub">${d.done ? `${d.done} ticked off` : items.length ? 'Nothing ticked off yet' : 'Say "add" and the thing'}</div></div>${countRing(d.open || 0, d.done || 0)}</div>
      <div class="ev-scroll"><ul class="ls-items ${items.length > 8 ? 'ls-many' : ''}">${gone}${list}</ul>${!items.length && !gone ? '<div class="ls-empty">Nothing on this list.</div>' : ''}</div>
      <div class="ev-foot">Say <b>add</b> · <b>tick off</b> · <b>remove</b></div></div>`;
    const root = body.firstChild, fit = () => root.classList.toggle('ls-wide', EV.wide(root));
    const ro = new ResizeObserver(fit); ro.observe(root); fit(); h.cleanup.push(() => ro.disconnect());
    EV.sweep(root); EV.countUp(root.querySelector('.ls-n'), d.open || 0, { ms: 900 });
    // Scroll the first fresh item into view on long lists.
    const fresh = root.querySelector('.ls-i.ls-new, .ls-i.ls-tick'); if (fresh) setTimeout(() => fresh.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }), 200);
  }, { safe: true });

  /* ---------- voice follow-ups while the panel is open ---------- */
  const open = () => !!(cur && document.body.contains(cur.h.body));
  const whenOpen = (re, ok = () => true) => ({ [Symbol.match]: t => open() && ok() ? String(t).toLowerCase().replace(/[.!?]+$/, '').match(re) : null });
  const single = () => !cur?.d?.overview;
  async function change(body) {
    if (!tok()) return J.say('Lists live on my server. Link this device first.');
    try { const r = await api(body); if (r.show) UI.show(r.show); return J.say(r.say || 'Done.') }
    catch (e) { return J.say(`I couldn't update the list: ${e.message}.`) }
  }
  const items = s => s.split(/\s*,\s*|\s+and\s+(?!chips\b)/).map(x => x.trim()).filter(Boolean);
  const listName = () => cur.d.list || '';
  J.addIntent(whenOpen(/^(?:(?:show|open|read)(?: me)?|what'?s on|go to) (?:the |my )?(.+?) list$|^(?:show (?:me )?)?(?:all )?(?:my )?lists$/), m => change({ op: 'show', list: m[1] || '' }));
  J.addIntent(whenOpen(/^(?:clear|empty|wipe) (?:it|the list|this list|everything|the whole list)$|^start (?:it )?again$/, single), () => change({ list: listName(), clear: true }));
  J.addIntent(whenOpen(/^(?:remove|delete|take off|scrap|drop|get rid of|cross out) (.+?)(?: (?:off|from) (?:the |my |this )?list| off)?$/, single), m => change({ list: listName(), remove: items(m[1]) }));
  J.addIntent(whenOpen(/^(?:tick off|tick|check off|cross off|mark off|mark|done|i'?ve (?:done|got|bought|packed|finished)|i have (?:done|got|bought|packed|finished)|got|bought|packed|finished) (?!\d+ (?:minutes?|seconds?|hours?))(.+?)(?: (?:as )?(?:done|off|complete))?$/, single), m => change({ list: listName(), done: items(m[1]) }));
  J.addIntent(whenOpen(/^(?:add|put|plus) (?!\d+ (?:more )?(?:minutes?|mins?|seconds?|secs?|hours?)\b)(.+?)(?: (?:to|on) (?:it|the list|this list|my list|the .+? list))?$/), m => {
    const named = m.input.match(/ (?:to|on) (?:the |my )?(.+?) list$/);
    return change({ list: named ? named[1] : (cur.d.overview ? '' : listName()) || 'to-do', add: items(m[1]) });
  });
  J.everydayLists = { open, change };
})();
