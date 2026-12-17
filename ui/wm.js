/* Jarvis UI: holographic panel window manager.
   - Panels tile automatically, can be focused (big + side column), maximised, minimised to the dock,
     dragged to swap places, or switched to free-floating windows (drag + resize).
   - The orb docks to a corner while panels are open and keeps talking; drag it to any corner.
   - On phones panels become a swipeable full-screen stack.
   Public API (window.JarvisUI):
     open(spec) -> handle      spec: {type, title, kind, size:'auto'|'focus'|'max', id, ...data}
     show(spec)                same as open, but refuses raw 'html' (use for server/AI content)
     close(idOrKind?)          close one panel, every panel of a kind, or everything
     get(id), list(), focus(id), layout('tile'|'free'), registerPanel(type, render)
     slides(title, deck, opts) -> controller {next, prev, go}
     caption(text, who), on(event, fn)
   Window events (for modules that don't want to import anything):
     dispatchEvent(new CustomEvent('jarvis:open-panel', {detail: spec}))
     dispatchEvent(new CustomEvent('jarvis:close-panel', {detail: idOrKind}))
   Emits: 'open', 'close', 'focus', 'layout', 'slide' (also as window events 'jarvis:panel-open' etc.) */
(() => {
  const UI = window.JarvisUI = window.JarvisUI || {};
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('jarvis.' + k)) ?? d } catch { return d } }, set(k, v) { try { localStorage.setItem('jarvis.' + k, JSON.stringify(v)) } catch {} } };
  const safeUrl = u => { try { const x = new URL(u, location.href); return /^https?:$/.test(x.protocol) ? x.href : '' } catch { return '' } };
  UI.esc = esc; UI.safeUrl = safeUrl;

  /* ---------- events ---------- */
  const subs = {};
  UI.on = (ev, fn) => { (subs[ev] = subs[ev] || []).push(fn); return () => { subs[ev] = subs[ev].filter(f => f !== fn) } };
  const emit = (ev, d) => { (subs[ev] || []).forEach(f => { try { f(d) } catch (e) { console.error(e) } }); window.dispatchEvent(new CustomEvent('jarvis:panel-' + ev, { detail: d })) };

  /* ---------- state ---------- */
  const MAX = 6, GAP = 10, REPLACE_MS = 6000;
  // panels tidy themselves away after this long without being touched (pin one to keep it)
  let ttlMin = store.get('panelTTL', 8);
  const KIND_TTL = { browser: 3, slides: 3, python: 3, diagram: 3, plot: 3, tasks: 0, timers: 0, alarms: 0, music: 0, recording: 0, home: 2 }; // multipliers; 0 = never
  const WARN = 30000;
  const panels = []; // in layout order
  let nid = 0, zTop = 10, focusId = null, activeId = null;
  let mode = store.get('layout', 'tile');
  // presentation style: 'tile' (glass windows), 'holo' (borderless holograms around the orb),
  // 'stage' (orb aside, one big glass sheet), 'orbit' (small cards circling the orb)
  let PS = store.get('panelStyle', 'holo'); document.documentElement.dataset.ps = PS;
  let orbRect = null, orbitT = 0, orbitRaf = 0;
  let split = store.get('split', .66);
  let corner = store.get('orbCorner', 'br');
  let stage, dock, gutter, orbwrap, caption, sound = { open() {}, close() {} };
  const mobile = () => innerWidth < 760;
  const vis = () => panels.filter(p => !p.closing);

  /* ---------- renderers ---------- */
  const R = {};
  UI.registerPanel = (type, fn, opts = {}) => { R[type] = fn; if (opts.safe) SAFE.add(type) }; // safe: renders data only (escaped), so server/AI specs may open it
  const SAFE = new Set(['text', 'cards', 'image', 'browser', 'slides', 'table', 'tasks', 'list', 'map', 'globe', 'stats', 'weather']);

  R.html = (b, d) => { b.innerHTML = d.html || '' };
  const kick = (d, fb) => { const t = String(d.kicker || d.title || fb || ''); return t ? `<div class="hp-kicker ui-kick">${esc(t)}</div>` : '' };
  R.text = (b, d) => { b.innerHTML = `<div class="pad ui-text">${d.heading ? `${kick(d)}<h3 class="hp-own-title">${esc(d.heading)}</h3>` : ''}${String(d.text || '').split(/\n{2,}/).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('')}</div>` };
  R.image = (b, d) => {
    const u = safeUrl(d.src); b.innerHTML = `<figure class="ui-img"><img src="${esc(u)}" alt="${esc(d.alt || d.caption || '')}">${d.caption ? `<figcaption class="hp-plate">${esc(d.caption)}</figcaption>` : ''}</figure>`;
    const im = b.querySelector('img'); im.onerror = () => { im.replaceWith(Object.assign(document.createElement('div'), { className: 'ui-img-err hp-meta', textContent: 'The picture did not load.' })) };
  };
  R.cards = (b, d, h) => {
    b.innerHTML = `<div class="pad"><div class="ui-cards">${(d.items || []).map((it, i) => `<article style="--i:${i}" data-i="${i}" ${it.action || it.url ? 'tabindex="0" role="button"' : ''}>${it.img ? `<img src="${esc(safeUrl(it.img))}" alt="" loading="lazy" onerror="this.remove()">` : ''}<div>${it.tag ? `<small>${esc(it.tag)}</small>` : ''}<b>${esc(it.title)}</b>${it.text ? `<p>${esc(it.text)}</p>` : ''}${it.meta ? `<em>${esc(it.meta)}</em>` : ''}</div></article>`).join('')}</div></div>`;
    b.querySelectorAll('article[role=button]').forEach(a => { const it = d.items[+a.dataset.i]; const go = () => { if (it.action) emit('action', { panel: h.id, action: it.action, item: it }); else if (it.url) UI.open({ type: 'browser', url: it.url, title: it.title }) }; a.onclick = go; a.onkeydown = e => { if (e.key === 'Enter') go() } });
  };
  R.list = (b, d, h) => {
    const items = (d.items || []).map(x => typeof x === 'string' ? { title: x } : x);
    if (items.some(it => it.img || it.action || it.url)) return R.cards(b, { items }, h);
    b.innerHTML = `<div class="pad"><ol class="ui-list${d.numbered === false ? ' plain' : ''}">${items.map((it, i) => `<li style="--i:${i}"><div><b>${esc(it.title || it.label || '')}</b>${it.text ? `<span>${esc(it.text)}</span>` : ''}</div>${it.meta ? `<em>${esc(it.meta)}</em>` : ''}</li>`).join('')}</ol></div>`;
  };
  R.table = (b, d) => {
    const cols = d.columns || Object.keys((d.rows || [])[0] || {});
    const rows = (d.rows || []).map(r => cols.map((c, j) => Array.isArray(r) ? r[j] : r[c]));
    const num = cols.map((c, j) => rows.length && rows.every(r => r[j] == null || r[j] === '' || /^[-+−]?[^\d\s]{0,3}\s?[\d.,]+\s?[%a-zA-Z฿$€£¥]{0,4}$/.test(String(r[j]).trim())));
    b.innerHTML = `<div class="pad"><table class="ui-table"><thead><tr>${cols.map((c, j) => `<th${num[j] ? ' class="n"' : ''}>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr style="--i:${i}">${r.map((v, j) => `<td data-l="${esc(cols[j])}"${num[j] ? ' class="n"' : ''}>${esc(v ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  };
  // live task / agent board: update(handle, {items}) as work progresses
  R.tasks = (b, d) => {
    b.innerHTML = `<div class="pad"><ul class="ui-tasks">${(d.items || []).map((t, i) => `<li class="${esc(t.status || 'queued')}" style="--i:${i}"><i></i><div><b>${esc(t.label || t.title)}</b>${t.detail ? `<span>${esc(t.detail)}</span>` : ''}</div><small>${esc(t.status || 'queued')}</small></li>`).join('')}</ul></div>`;
  };
  R.browser = (b, d, h) => {
    let url = d.url || 'https://en.m.wikipedia.org/wiki/Special:Random'; if (!/^https?:/.test(url)) url = 'https://' + url; url = safeUrl(url);
    b.innerHTML = `<div class="browser"><form><button type="button" data-b="back" aria-label="Back">‹</button><button type="button" data-b="reload" aria-label="Reload">↻</button><input aria-label="Address" value="${esc(url)}"><a target="_blank" rel="noopener" href="${esc(url)}">open outside ↗</a></form><div class="bload"></div><iframe src="${esc(url)}" referrerpolicy="no-referrer" allow="autoplay; encrypted-media; fullscreen; clipboard-write" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-presentation"></iframe></div>`;
    const f = b.querySelector('form'), fr = b.querySelector('iframe'), a = b.querySelector('a'), hist = [url], ld = b.querySelector('.bload');
    const nav = v => { ld.classList.add('on'); fr.src = v; a.href = v; f.querySelector('input').value = v; try { h.setTitle('BROWSER · ' + new URL(v).hostname.toUpperCase()) } catch {} };
    fr.onload = () => ld.classList.remove('on'); ld.classList.add('on');
    f.onsubmit = e => { e.preventDefault(); let v = f.querySelector('input').value.trim(); if (!/^https?:/.test(v)) v = /\.[a-z]{2,}/.test(v) && !/\s/.test(v) ? 'https://' + v : 'https://en.m.wikipedia.org/w/index.php?search=' + encodeURIComponent(v); v = safeUrl(v); if (!v) return; hist.push(v); nav(v) };
    f.querySelector('[data-b=back]').onclick = () => { if (hist.length > 1) { hist.pop(); nav(hist[hist.length - 1]) } };
    f.querySelector('[data-b=reload]').onclick = () => nav(fr.src);
    h.navigate = v => { v = safeUrl(/^https?:/.test(v) ? v : 'https://' + v); if (v) { hist.push(v); nav(v) } };
  };
  R.slides = (b, d, h) => {
    const deck = (d.slides || d.deck || []).filter(Boolean);
    b.innerHTML = `<div class="deck" tabindex="0" aria-roledescription="slideshow">
      <div class="prog">${deck.map(() => '<i><b></b></i>').join('')}</div>
      ${deck.map((s, i) => { const img = safeUrl(s.img || ''); return `<section class="sl${img ? ' has-img' : ''}" aria-label="Slide ${i + 1} of ${deck.length}"><div class="ghost">${String(i + 1).padStart(2, '0')}</div><div class="sl-in">${img ? `<div class="sl-img"><img src="${esc(img)}" alt=""></div>` : ''}<div class="sl-txt"><div class="sl-k hp-kicker">${esc(d.kicker || d.title || 'BRIEFING')} · ${String(i + 1).padStart(2, '0')}</div><h3${i === 0 ? ' class="hp-own-title"' : ''}>${esc(s.h || s.title)}</h3>${s.text ? `<p>${esc(s.text)}</p>` : ''}<ul>${(s.b || s.bullets || []).map((x, j) => `<li style="--j:${j}">${esc(x)}</li>`).join('')}</ul></div></div></section>` }).join('')}
      <button type="button" class="nav prev" aria-label="Previous slide">‹</button><button type="button" class="nav next" aria-label="Next slide">›</button>
      <div class="cnt"></div></div>`;
    const el = b.firstElementChild, sl = [...el.querySelectorAll('.sl')], bars = [...el.querySelectorAll('.prog i')];
    el.querySelectorAll('.sl-img img').forEach(im => im.onerror = () => { const s = im.closest('.sl'); im.parentNode.remove(); s.classList.remove('has-img') });
    let cur = -1, timer = null;
    const go = i => {
      i = Math.max(0, Math.min(deck.length - 1, i)); if (i === cur) return; const dir = i > cur ? 1 : -1; cur = i;
      sl.forEach((s, k) => { s.classList.toggle('on', k === i); s.classList.toggle('past', k < i); s.classList.toggle('back', dir < 0 && k > i) });
      bars.forEach((x, k) => x.className = k < i ? 'done' : k === i ? 'cur' : '');
      el.querySelector('.cnt').textContent = `${i + 1} / ${deck.length}`;
      h.touch && h.touch(); emit('slide', { panel: h.id, index: i, slide: deck[i] }); if (d.onChange) d.onChange(i, deck[i]);
      if (d.autoplay) { clearTimeout(timer); if (i < deck.length - 1) timer = setTimeout(() => go(cur + 1), d.autoplay) }
    };
    const stop = () => { d.autoplay = 0; clearTimeout(timer) };
    el.querySelector('.next').onclick = e => { e.stopPropagation(); stop(); go(cur + 1) };
    el.querySelector('.prev').onclick = e => { e.stopPropagation(); stop(); go(cur - 1) };
    el.onkeydown = e => { if (e.key === 'ArrowRight' || e.key === 'PageDown') { stop(); go(cur + 1) } if (e.key === 'ArrowLeft' || e.key === 'PageUp') { stop(); go(cur - 1) } };
    let sx = null; el.addEventListener('pointerdown', e => { sx = e.clientX });
    el.addEventListener('pointerup', e => { if (sx == null || e.target.closest('button,a')) return; const dx = e.clientX - sx; sx = null; stop(); if (Math.abs(dx) > 50) go(cur + (dx < 0 ? 1 : -1)); else { const r = el.getBoundingClientRect(); go(cur + (e.clientX - r.left < r.width / 3 ? -1 : 1)) } });
    h.slides = { next: () => go(cur + 1), prev: () => go(cur - 1), go, index: () => cur, count: deck.length, stop };
    h.cleanup.push(() => { clearTimeout(timer); if (UI.activeSlides === h.slides) UI.activeSlides = null });
    UI.activeSlides = h.slides;
    requestAnimationFrame(() => go(d.start || 0));
  };

  /* ---------- panel lifecycle ---------- */
  const ICON = { browser: '◎', map: '⌖', globe: '◍', slides: '▤', search: '⌕', wx: '☁', tasks: '≣', cards: '▦', image: '▣', stats: '◔', mkt: '◔', fx: '¤', def: '¶', home: '⌂' };
  function make(spec) {
    const p = { born: Date.now(), last: Date.now(), pinned: !!spec.pinned, id: spec.id || 'p' + (++nid), kind: spec.kind || spec.type || 'panel', title: spec.title || (spec.type || 'PANEL').toUpperCase(), big: spec.size === 'focus', max: spec.size === 'max', min: false, cleanup: [], free: null, spec };
    const el = document.createElement('div'); el.className = 'win enter'; el.dataset.kind = p.kind; el.id = 'win-' + p.id;
    el.innerHTML = `<div class="top"><span class="ic">${ICON[p.kind] || '◇'}</span><span class="ttl"></span><div class="ctl"><button type="button" data-a="pin" aria-label="Pin (keep open)" title="Pin: never auto-close">⊙</button><button type="button" data-a="min" aria-label="Minimise" title="Minimise">–</button><button type="button" data-a="focus" aria-label="Focus" title="Focus">◱</button><button type="button" data-a="max" aria-label="Full screen" title="Full screen">⤢</button><button type="button" data-a="x" aria-label="Close" title="Close">✕</button></div></div><div class="life"></div><div class="wb"></div><div class="rz" aria-hidden="true"></div><i class="cb tl"></i><i class="cb br"></i>`;
    el.querySelector('.ttl').textContent = p.title;
    p.el = el; p.body = el.querySelector('.wb'); const pinB = () => el.querySelector('[data-a=pin]');
    const h = p.handle = {
      id: p.id, el, body: p.body, get kind() { return p.kind }, cleanup: p.cleanup,
      setTitle(t) { p.title = t; el.querySelector('.ttl').textContent = t; renderDock() },
      update(data) { touch(p); if (typeof data === 'string') { p.body.innerHTML = data; return h } Object.assign(p.spec, data); if (h.setPoints && data.points) { h.setPoints(data.points); return h } p.cleanup.splice(0).forEach(f => { try { f() } catch {} }); Promise.resolve((R[p.spec.type] || R.text)(p.body, p.spec, h)).catch(e => console.error(e)); return h },
      pin(v = true) { p.pinned = v; pinB().classList.toggle('on', v); touch(p); return h }, touch: () => touch(p),
      close: () => close(p.id), focus: () => focus(p.id), maximize: v => { p.max = v ?? !p.max; layout() }, minimize: () => { if (PS === 'orbit' && !p.el.classList.contains('card')) { UI.orbitForward = false; layout(); return h } p.min = true; if (activeId === p.id) activeId = null; layout() },
    };
    el.querySelector('[data-a=x]').onclick = () => close(p.id);
    pinB().classList.toggle('on', p.pinned);
    pinB().onclick = () => { h.pin(!p.pinned) };
    for (const ev of ['pointerdown', 'wheel', 'keydown', 'input']) el.addEventListener(ev, () => touch(p), { passive: true, capture: true });
    el.querySelector('[data-a=min]').onclick = () => h.minimize();
    el.querySelector('[data-a=max]').onclick = () => { p.max = !p.max; layout() };
    el.querySelector('[data-a=focus]').onclick = () => { if (focusId === p.id && p.big) { p.big = false; focusId = null } else { panels.forEach(o => o.big = false); p.big = true; focus(p.id) } layout() };
    el.querySelector('.top').ondblclick = e => { if (!e.target.closest('button')) { p.max = !p.max; layout() } };
    el.addEventListener('pointerdown', () => raise(p), true);
    el.addEventListener('click', e => { if (el.classList.contains('card')) { e.preventDefault(); e.stopPropagation(); UI.orbitForward = true; activeId = p.id; layout() } }, true);
    dragify(p); resizify(p);
    el.addEventListener('animationend', e => { if (e.animationName === 'win-in') el.classList.remove('enter') });
    return p;
  }

  function open(spec = {}) {
    if (typeof spec === 'string') spec = { type: 'text', text: spec };
    if (!spec.type) spec.type = spec.html != null ? 'html' : 'text';
    const ex = spec.id && panels.find(p => p.id === spec.id && !p.closing);
    // The screen always shows what Jarvis is talking about: a new answer replaces the panels from earlier asks
    // (pinned ones stay). Panels opened together within a few seconds (one answer, several panels) still tile.
    const replace = keep => vis().filter(o => o !== keep && !o.pinned && o.id !== spec.id && Date.now() - o.born > REPLACE_MS).forEach(o => close(o.id, true));
    if (ex) { if (spec.title) ex.handle.setTitle(spec.title); ex.min = false; replace(ex); panels.forEach(o => { if (o !== ex) o.max = false }); ex.born = Date.now(); ex.handle.update(spec); focus(ex.id); return ex.handle }
    if (PS === 'stage') vis().filter(o => !o.pinned && o.id !== spec.id).forEach(o => close(o.id, true));
    else replace(null);
    panels.forEach(o => { o.max = false; o.big = false });
    const live = vis(); if (live.length >= MAX) close(live.find(p => p.min)?.id || live[0].id, true);
    const p = make(spec); panels.push(p);
    const o = orbCenter(); stage.append(p.el);
    const fail = e => { console.error(e); p.body.innerHTML = `<div class="pad">Panel failed: ${esc(e.message)}</div>` };
    // skeleton handoff: if the renderer is still loading after a frame, shimmer until it is ready, then reveal
    let ready = false;
    const handoff = () => { ready = true; if (!p.body.classList.contains('skel')) return; p.body.classList.remove('skel'); p.body.classList.add('reveal'); setTimeout(() => p.body.classList.remove('reveal'), 700) };
    try { Promise.resolve((R[spec.type] || R.text)(p.body, spec, p.handle)).catch(fail).finally(handoff) } catch (e) { fail(e); ready = true }
    requestAnimationFrame(() => { if (!ready) p.body.classList.add('skel') });
    sound.open();
    if (p.big || p.max) focusId = p.id;
    activeId = p.id; UI.orbitForward = true; layout(true);
    // beam out of the orb
    const r = p.rect; if (r && o) { p.el.style.setProperty('--ox', (o.x - (r.x + r.w / 2)) + 'px'); p.el.style.setProperty('--oy', (o.y - (r.y + r.h / 2)) + 'px') }
    emit('open', p.handle);
    setTimeout(() => window.dispatchEvent(new Event('resize')), 650);
    return p.handle;
  }
  UI.open = open;
  UI.show = spec => { if (!spec || typeof spec !== 'object') return null; const s = { ...spec }; if (!SAFE.has(s.type)) { s.type = 'text'; s.text = s.text || ''; delete s.html } delete s.html; return open(s) };

  function close(key, quiet) {
    const ps = key == null ? vis() : vis().filter(p => p.id === key || p.kind === key);
    ps.forEach((p, i) => setTimeout(() => {
      if (p.closing) return; p.closing = true; if (!quiet && i === 0) sound.close();
      p.cleanup.forEach(f => { try { f() } catch {} }); if (p.el._cleanup) try { p.el._cleanup() } catch {}
      p.el.classList.add('out');
      if (focusId === p.id) focusId = null; if (activeId === p.id) activeId = null;
      setTimeout(() => { p.el.remove(); const k = panels.indexOf(p); if (k >= 0) panels.splice(k, 1); layout(); window.dispatchEvent(new Event('resize')) }, 320);
      emit('close', { id: p.id, kind: p.kind }); layout();
    }, i * 70));
    return ps.length;
  }
  UI.close = close;
  function touch(p) { p.last = Date.now(); if (p.el.classList.contains('expiring')) p.el.classList.remove('expiring') }
  const ttlOf = p => { if (p.pinned) return 0; if (p.spec.ttl != null) return +p.spec.ttl; const m = KIND_TTL[p.kind] ?? 1; return ttlMin * m * 60000 };
  setInterval(() => {
    const now = Date.now();
    for (const p of vis()) {
      const ttl = ttlOf(p); if (!ttl) { p.el.classList.remove('expiring'); continue }
      const left = ttl - (now - p.last);
      if (left <= 0) { emit('expire', { id: p.id, kind: p.kind }); close(p.id, true) }
      else if (left <= WARN && !p.el.classList.contains('expiring')) { p.el.style.setProperty('--left', (left / 1000).toFixed(1) + 's'); p.el.classList.add('expiring') }
    }
  }, 1000);
  /** minutes a panel may sit untouched before it closes itself; 0 = never */
  UI.autoClose = m => { if (m != null) { ttlMin = Math.max(0, +m || 0); store.set('panelTTL', ttlMin); vis().forEach(touch) } return ttlMin };
  UI.pin = (id, v = true) => { const p = panels.find(x => x.id === (id || activeId)) || vis()[vis().length - 1]; return p ? (p.handle.pin(v), p.handle) : null };
  /** the panel the user is most likely talking about: the active one, else the newest */
  UI.current = () => { const l = vis().filter(p => !p.min); return (l.find(p => p.id === activeId) || l[l.length - 1])?.handle || null };
  UI.closeCurrent = () => { const h = UI.current(); return h ? close(h.id) : 0 };
  UI.get = id => panels.find(p => p.id === id)?.handle || null;
  UI.list = () => vis().map(p => ({ id: p.id, kind: p.kind, title: p.title, min: p.min, max: p.max }));
  function focus(id) { const p = panels.find(x => x.id === id); if (!p) return; touch(p); p.min = false; activeId = id; if (p.big) focusId = id; raise(p); layout(); p.el.classList.remove('flash'); void p.el.offsetWidth; p.el.classList.add('flash'); emit('focus', p.handle) }
  UI.focus = focus;
  function raise(p) { p.el.style.zIndex = ++zTop; if (mode === 'free' || mobile()) activeId = p.id }

  /* ---------- layout ---------- */
  function area() {
    const hd = $('#app > header')?.getBoundingClientRect(), ft = $('#app > footer')?.getBoundingClientRect();
    const padL = parseFloat(getComputedStyle($('#app') || document.body).paddingLeft) || 12, padR = parseFloat(getComputedStyle($('#app') || document.body).paddingRight) || 12;
    const top = (hd ? hd.bottom : 0) + 8, bottom = (ft && ft.height ? ft.top : innerHeight) - 8;
    return { x: padL, y: top, w: innerWidth - padL - padR, h: Math.max(120, bottom - top) };
  }
  function tile(n, W, H, sp) {
    const g = GAP, out = [];
    if (n === 1) return [{ x: 0, y: 0, w: W, h: H }];
    const L = Math.round((W - g) * sp), Rw = W - g - L;
    if (n === 2) return [{ x: 0, y: 0, w: L, h: H }, { x: L + g, y: 0, w: Rw, h: H }];
    if (n === 3) return [{ x: 0, y: 0, w: L, h: H }, { x: L + g, y: 0, w: Rw, h: (H - g) / 2 }, { x: L + g, y: (H + g) / 2, w: Rw, h: (H - g) / 2 }];
    if (n === 4) { const hh = (H - g) / 2; return [{ x: 0, y: 0, w: L, h: hh }, { x: L + g, y: 0, w: Rw, h: hh }, { x: 0, y: hh + g, w: L, h: hh }, { x: L + g, y: hh + g, w: Rw, h: hh }] }
    const top = Math.ceil(n / 2), hh = (H - g) / 2;
    [top, n - top].forEach((c, row) => { const cw = (W - g * (c - 1)) / c; for (let i = 0; i < c; i++) out.push({ x: i * (cw + g), y: row * (hh + g), w: cw, h: hh }) });
    return out;
  }
  function focusLayout(n, W, H, sp) {
    const g = GAP, L = Math.round((W - g) * Math.max(sp, .7)), Rw = W - g - L, k = n - 1, hh = (H - g * (k - 1)) / k;
    const out = [{ x: 0, y: 0, w: L, h: H }]; for (let i = 0; i < k; i++) out.push({ x: L + g, y: i * (hh + g), w: Rw, h: hh }); return out;
  }
  let lastGut = null;
  function layout(fresh) {
    const live = vis(), shown = live.filter(p => !p.min), A = area(), dockH = live.length && PS === 'tile' ? (mobile() ? 46 : 42) : 0;
    const W = A.w, H = A.h - dockH;
    document.body.classList.toggle('has-panels', live.length > 0);
    document.body.classList.toggle('panel-max', shown.some(p => p.max) || (mobile() && shown.length > 0));
    stage.style.cssText = `left:${A.x}px;top:${A.y}px;width:${A.w}px;height:${A.h}px`;
    stage.dataset.mode = mobile() ? 'stack' : mode;
    let rects = new Map(), gut = null;
    const maxed = shown.find(p => p.max); orbRect = null;
    if (PS !== 'tile' && shown.length && !maxed) {
      const r = styled(PS, shown, W, H, mobile()); rects = r.rects; orbRect = r.orb;
    } else if (mobile()) {
      const act = shown.find(p => p.id === activeId) || shown[shown.length - 1]; if (act) activeId = act.id;
      shown.forEach(p => rects.set(p, { x: 0, y: 0, w: W, h: H, hidden: p !== act }));
    } else if (maxed) {
      shown.forEach(p => rects.set(p, { x: 0, y: 0, w: W, h: H, hidden: p !== maxed }));
    } else if (mode === 'free') {
      shown.forEach((p, i) => { if (!p.free) p.free = { x: .04 + (i % 5) * .05, y: .04 + (i % 5) * .06, w: p.big ? .8 : .5, h: p.big ? .8 : .6 }; rects.set(p, { x: p.free.x * W, y: p.free.y * H, w: p.free.w * W, h: p.free.h * H }) });
    } else {
      const prim = shown.find(p => p.id === focusId && p.big);
      let order = shown;
      if (prim && shown.length > 1) { order = [prim, ...shown.filter(p => p !== prim)]; focusLayout(order.length, W, H, split).forEach((r, i) => rects.set(order[i], r)); gut = Math.round((W - GAP) * Math.max(split, .7)) }
      else { tile(order.length, W, H, split).forEach((r, i) => rects.set(order[i], r)); if (order.length >= 2 && order.length <= 4) gut = Math.round((W - GAP) * split) }
    }
    for (const [p, r] of rects) {
      p.rect = r; const s = p.el.style;
      if (fresh && p.el.classList.contains('enter')) s.transition = 'none';
      s.left = r.x + 'px'; s.top = r.y + 'px'; s.width = r.w + 'px'; s.height = r.h + 'px';
      p.el.classList.toggle('bg', !!r.hidden); p.el.classList.remove('mini');
      p.el.classList.toggle('free', mode === 'free' && !mobile() && !maxed);
      p.el.classList.toggle('isfocus', p.id === focusId && p.big && !mobile());
      p.el.classList.toggle('fwd', !!r.fwd); p.el.classList.toggle('card', !!r.card);
      if (fresh) requestAnimationFrame(() => { s.transition = '' });
    }
    live.filter(p => p.min).forEach(p => p.el.classList.add('mini', 'bg'));
    gutter.hidden = gut == null || mobile() || !!maxed || mode === 'free';
    if (!gutter.hidden) gutter.style.cssText = `left:${gut + GAP / 2 - 6}px;height:${H}px`;
    renderDock(); placeOrb(); emit('layout', UI.list());
    cancelAnimationFrame(orbitRaf); if (PS === 'orbit' && orbRect) orbitLoop();
  }
  /* ---------- presentation styles ---------- */
  function styled(ps, shown, W, H, mob) {
    const rects = new Map(), act = shown.find(p => p.id === activeId) || shown[shown.length - 1];
    if (ps === 'stage') {
      // the orb steps aside; one big borderless sheet holds the latest answer
      const os = mob ? 84 : Math.min(240, W * .17), orb = mob ? { x: 4, y: 0, s: os } : { x: 10, y: (H - os) / 2, s: os };
      const sx = mob ? 0 : os + 40, sy = mob ? os * .72 : 0;
      shown.forEach(p => rects.set(p, { x: sx, y: sy, w: W - sx, h: H - sy, hidden: p !== act }));
      return { rects, orb };
    }
    if (ps === 'holo') {
      // borderless holograms fill the screen; the orb shrinks into the bottom-right corner
      const os = mob ? 74 : 112, orb = { x: W - os - (mob ? 4 : 10), y: H - os - (mob ? 4 : 6), s: os };
      if (mob) { shown.forEach(p => rects.set(p, { x: 0, y: 0, w: W, h: H - os - 10, hidden: p !== act })); return { rects, orb } }
      const list = shown.slice(-4), n = list.length, g = 16;
      let rs;
      if (n === 1) { const w = Math.min(W * .74, 1180); rs = [{ x: (W - w) / 2, y: 0, w, h: H - 20 }] }
      else if (n === 2) rs = [{ x: 0, y: 0, w: (W - g) / 2, h: H - 20 }, { x: (W + g) / 2, y: 0, w: (W - g) / 2, h: H - 20 }];
      else if (n === 3) rs = [{ x: 0, y: 0, w: W * .5 - g / 2, h: H - 20 }, { x: W * .5 + g / 2, y: 0, w: W * .5 - g / 2, h: (H - 20 - g) / 2 }, { x: W * .5 + g / 2, y: (H - 20 + g) / 2, w: W * .5 - g / 2, h: (H - 20 - g) / 2 }];
      else { const w = (W - g) / 2, h = (H - 20 - g) / 2; rs = [0, 1, 2, 3].map(i => ({ x: (i % 2) * (w + g), y: (i >> 1) * (h + g), w, h })) }
      // keep the right-hand column clear of the docked orb and its caption so text never runs under them
      const clear = H - os - 18; rs.forEach(r => { if (r.x + r.w > W - os - 20 && r.y + r.h > clear) r.h = Math.max(120, clear - r.y) });
      list.forEach((p, i) => rects.set(p, rs[i]));
      shown.filter(p => !list.includes(p)).forEach(p => rects.set(p, { x: 0, y: 0, w: 10, h: 10, hidden: true }));
      return { rects, orb };
    }
    // orbit: small glass cards circle the orb; the active one comes forward
    const os = mob ? Math.min(W * .5, 190) : Math.min(H * .46, W * .3), orb = { x: (W - os) / 2, y: (H - os) / 2 - (mob ? H * .12 : 0), s: os };
    const fw = mob ? W : Math.min(W * .62, 900), fh = mob ? H * .62 : H * .86;
    shown.forEach(p => {
      if (p === act && UI.orbitForward !== false) rects.set(p, { x: (W - fw) / 2, y: mob ? H - fh : (H - fh) / 2, w: fw, h: fh, fwd: true });
      else rects.set(p, { ...cardPos(p, shown, W, H, os, mob, orbitT), card: true });
    });
    return { rects, orb };
  }
  function cardPos(p, shown, W, H, os, mob, t) {
    const cards = shown.filter(x => x !== (shown.find(q => q.id === activeId) || shown[shown.length - 1]) || UI.orbitForward === false);
    const i = Math.max(0, cards.indexOf(p)), n = Math.max(1, cards.length);
    const cw = mob ? 128 : 230, ch = mob ? 92 : 160, rx = mob ? W * .36 : Math.min(W * .4, os * 1.35), ry = mob ? H * .2 : H * .36;
    const a = -Math.PI / 2 + i / n * Math.PI * 2 + t;
    const cy = mob ? H * .38 : H / 2;
    return { x: W / 2 + Math.cos(a) * rx - cw / 2, y: cy + Math.sin(a) * ry - ch / 2, w: cw, h: ch };
  }
  function orbitLoop() {
    let last = performance.now();
    const step = now => {
      orbitT += (now - last) / 1000 * .06; last = now;
      const shown = vis().filter(p => !p.min), A = area(), W = A.w, H = A.h, mob = mobile();
      const os = mob ? Math.min(W * .5, 190) : Math.min(H * .46, W * .3);
      for (const p of shown) if (p.el.classList.contains('card') && !p.el.classList.contains('drag')) { const r = cardPos(p, shown, W, H, os, mob, orbitT); p.rect = r; p.el.style.left = r.x + 'px'; p.el.style.top = r.y + 'px' }
      orbitRaf = requestAnimationFrame(step);
    };
    orbitRaf = requestAnimationFrame(step);
  }
  UI.panelStyle = s => { if (s && ['tile', 'holo', 'stage', 'orbit'].includes(s)) { PS = s; store.set('panelStyle', s); document.documentElement.dataset.ps = s; layout(); setTimeout(() => dispatchEvent(new Event('resize')), 600) } return PS };
  UI.layout = m => { if (m && m !== mode && (m === 'tile' || m === 'free')) { mode = m; store.set('layout', m); layout() } return mode };
  UI.relayout = () => layout();

  /* ---------- dock (taskbar of open panels) ---------- */
  function renderDock() {
    const live = vis();
    dock.hidden = !live.length;
    if (!live.length) { dock.innerHTML = ''; return }
    dock.innerHTML = `<div class="chips">${live.map(p => `<button type="button" class="dchip${p.min ? ' min' : ''}${p.id === activeId ? ' act' : ''}" data-id="${esc(p.id)}"><i>${ICON[p.kind] || '◇'}</i><span>${esc(p.title)}</span></button>`).join('')}</div>
      <div class="dctl"><button type="button" data-d="mode" title="Switch tiled / free windows">${mode === 'free' ? '▦ TILE' : '❐ FREE'}</button><button type="button" data-d="all" title="Close all panels">✕ ALL</button></div>`;
    dock.querySelectorAll('.dchip').forEach(b => b.onclick = () => focus(b.dataset.id));
    dock.querySelector('[data-d=mode]').onclick = () => UI.layout(mode === 'free' ? 'tile' : 'free');
    dock.querySelector('[data-d=all]').onclick = () => close();
  }

  /* ---------- drag: title bar moves (free) or swaps places (tiled) ---------- */
  function dragify(p) {
    const top = p.el.querySelector('.top');
    top.addEventListener('pointerdown', e => {
      if (e.target.closest('button') || e.button > 0) return;
      const sx = e.clientX, sy = e.clientY, r0 = { ...p.rect }; let moved = false;
      const mv = ev => {
        const dx = ev.clientX - sx, dy = ev.clientY - sy;
        if (!moved && Math.hypot(dx, dy) < 8) return;
        if (!moved) { moved = true; p.el.classList.add('drag'); top.setPointerCapture(e.pointerId) }
        if (mobile()) { p.el.style.transform = `translateX(${dx}px)`; return }
        p.el.style.left = r0.x + dx + 'px'; p.el.style.top = r0.y + dy + 'px';
      };
      const up = ev => {
        top.removeEventListener('pointermove', mv); top.removeEventListener('pointerup', up); top.removeEventListener('pointercancel', up);
        if (!moved) return; p.el.classList.remove('drag'); p.el.style.transform = '';
        const dx = ev.clientX - sx, dy = ev.clientY - sy, A = area();
        if (mobile()) { if (Math.abs(dx) > 70) cycle(dx < 0 ? 1 : -1); else layout(); return }
        if (mode === 'free' && !p.max) { const W = A.w, H = A.h - 42; p.free = { ...p.free, x: Math.max(-.2, Math.min(.95, (r0.x + dx) / W)), y: Math.max(0, Math.min(.92, (r0.y + dy) / H)) }; layout(); return }
        // dropped on the dock = minimise; dropped on another panel = swap
        const dr = dock.getBoundingClientRect();
        if (ev.clientY >= dr.top && ev.clientY <= dr.bottom) { p.min = true; layout(); return }
        const x = ev.clientX - A.x, y = ev.clientY - A.y;
        const t = vis().find(o => o !== p && !o.min && o.rect && !o.rect.hidden && x >= o.rect.x && x <= o.rect.x + o.rect.w && y >= o.rect.y && y <= o.rect.y + o.rect.h);
        if (t) { const a = panels.indexOf(p), b = panels.indexOf(t); panels[a] = t; panels[b] = p; if (focusId === t.id) { t.big = false; p.big = true; focusId = p.id } }
        layout(); setTimeout(() => window.dispatchEvent(new Event('resize')), 500);
      };
      top.addEventListener('pointermove', mv); top.addEventListener('pointerup', up); top.addEventListener('pointercancel', up);
    });
  }
  function resizify(p) {
    const h = p.el.querySelector('.rz');
    h.addEventListener('pointerdown', e => {
      if (mode !== 'free') return; e.preventDefault(); h.setPointerCapture(e.pointerId);
      const sx = e.clientX, sy = e.clientY, r0 = { ...p.rect }; p.el.classList.add('drag');
      const mv = ev => { p.el.style.width = Math.max(240, r0.w + ev.clientX - sx) + 'px'; p.el.style.height = Math.max(160, r0.h + ev.clientY - sy) + 'px' };
      const up = ev => { h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); p.el.classList.remove('drag'); const A = area(), W = A.w, H = A.h - 42; p.free = { ...p.free, w: Math.max(240, r0.w + ev.clientX - sx) / W, h: Math.max(160, r0.h + ev.clientY - sy) / H }; layout(); window.dispatchEvent(new Event('resize')) };
      h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up);
    });
  }
  function gutterDrag() {
    gutter.addEventListener('pointerdown', e => {
      e.preventDefault(); gutter.setPointerCapture(e.pointerId); gutter.classList.add('on'); document.body.classList.add('resizing');
      const A = area();
      const mv = ev => { split = Math.max(.25, Math.min(.82, (ev.clientX - A.x) / A.w)); layout() };
      const up = () => { gutter.removeEventListener('pointermove', mv); gutter.removeEventListener('pointerup', up); gutter.classList.remove('on'); document.body.classList.remove('resizing'); store.set('split', split); window.dispatchEvent(new Event('resize')) };
      gutter.addEventListener('pointermove', mv); gutter.addEventListener('pointerup', up);
    });
  }
  function cycle(d) { const s = vis().filter(p => !p.min); if (!s.length) return; const i = s.findIndex(p => p.id === activeId); activeId = s[(i + d + s.length) % s.length].id; layout() }
  UI.cycle = cycle;

  /* ---------- orb placement + captions ---------- */
  function orbCenter() { const r = orbwrap?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2 - (stage?.getBoundingClientRect().left || 0), y: r.top + r.height / 2 - (stage?.getBoundingClientRect().top || 0) } : null }
  function placeOrb() {
    if (!orbwrap) return;
    const docked = vis().length > 0 && !orbRect, c = $('#center');
    orbwrap.classList.toggle('docked', docked); UI.orb?.docked(docked);
    orbwrap.classList.toggle('styled', !!orbRect);
    orbwrap.dataset.corner = corner;
    if (orbRect) {
      const A = area(); Object.assign(orbwrap.style, { left: A.x + orbRect.x + 'px', top: A.y + orbRect.y + 'px', width: orbRect.s + 'px', height: orbRect.s + 'px' });
    } else if (docked) {
      const s = mobile() ? 78 : 124, A = area(), m = 14;
      const x = corner[1] === 'l' ? A.x + m : A.x + A.w - s - m, y = corner[0] === 't' ? A.y + m + 30 : A.y + A.h - s - m - (mobile() ? 46 : 42);
      Object.assign(orbwrap.style, { left: x + 'px', top: y + 'px', width: s + 'px', height: s + 'px' });
    } else if (c) {
      const r = c.getBoundingClientRect();
      Object.assign(orbwrap.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    }
  }
  function orbDrag() {
    const cv = orbwrap.querySelector('canvas');
    cv.addEventListener('pointerdown', e => {
      if (!orbwrap.classList.contains('docked')) return;
      const sx = e.clientX, sy = e.clientY, r0 = orbwrap.getBoundingClientRect(); let moved = false;
      const mv = ev => { const dx = ev.clientX - sx, dy = ev.clientY - sy; if (!moved && Math.hypot(dx, dy) < 8) return; if (!moved) { moved = true; cv.setPointerCapture(e.pointerId); orbwrap.classList.add('drag') } orbwrap.style.left = r0.left + dx + 'px'; orbwrap.style.top = r0.top + dy + 'px' };
      const up = ev => { cv.removeEventListener('pointermove', mv); cv.removeEventListener('pointerup', up); if (!moved) return; orbwrap.classList.remove('drag'); UI.orbDragged = Date.now(); corner = (ev.clientY < innerHeight / 2 ? 't' : 'b') + (ev.clientX < innerWidth / 2 ? 'l' : 'r'); store.set('orbCorner', corner); placeOrb() };
      cv.addEventListener('pointermove', mv); cv.addEventListener('pointerup', up);
    });
    // swallow the click that ends a drag, so dragging doesn't start listening
    cv.addEventListener('click', e => { if (UI.orbDragged && Date.now() - UI.orbDragged < 300) e.stopImmediatePropagation() }, true);
  }
  let capT = null;
  UI.caption = (text, who = 'j') => {
    if (!caption || !text) return;
    caption.className = 'cap on ' + who; caption.textContent = text;
    clearTimeout(capT); capT = setTimeout(() => caption.classList.remove('on'), Math.min(12000, 2500 + text.length * 60));
  };

  /* ---------- slides helper ---------- */
  UI.slides = (title, deck, opts = {}) => {
    const h = open({ type: 'slides', title: 'BRIEFING · ' + String(title).toUpperCase(), kind: 'slides', size: 'focus', slides: deck, kicker: opts.kicker || title, autoplay: opts.autoplay || 0, onChange: opts.onChange, id: opts.id });
    return h.slides;
  };

  /* ---------- init ---------- */
  UI.initWM = (opts = {}) => {
    if (opts.sound) sound = opts.sound;
    stage = document.createElement('section'); stage.id = 'stage'; stage.setAttribute('aria-live', 'polite');
    gutter = document.createElement('div'); gutter.className = 'gutter'; gutter.hidden = true; gutter.setAttribute('aria-hidden', 'true'); stage.append(gutter);
    dock = document.createElement('nav'); dock.id = 'dock'; dock.hidden = true; dock.setAttribute('aria-label', 'Open panels'); stage.append(dock);
    document.body.append(stage);
    orbwrap = opts.orbwrap || $('#orbwrap'); caption = orbwrap?.querySelector('.cap');
    if (orbwrap) orbDrag();
    gutterDrag();
    let raf = 0; const re = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => layout()) };
    addEventListener('resize', re); if (window.visualViewport) visualViewport.addEventListener('resize', re);
    new ResizeObserver(re).observe($('#center') || document.body);
    addEventListener('jarvis:open-panel', e => UI.show(e.detail));
    addEventListener('jarvis:close-panel', e => close(e.detail ?? undefined));
    layout();
  };
})();
