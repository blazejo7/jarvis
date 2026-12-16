/* Jarvis craft layer: ten small, high-craft interactions, wired to the controls Jarvis really has.
   1  Toggle squash      settings switches (room context, wake word): the thumb stretches as it travels
   2  Hold to confirm    approval card: hold Approve to send an email, book or pay (release = cancel)
   3  Magnetic buttons   header, panel and dialog buttons lean toward the cursor (mouse only)
   4  Tap pill glide     colour-scheme picker and panel dock: one pill glides to what you point at
   5  Skeleton handoff   a shimmer ghost appears while Jarvis fetches, then morphs into the real panel
   6  Button to progress Approve turns into the progress bar, then a tick (or a cross)
   7  Origin-aware menu  schemes, settings and knowledge dump grow out of the button you pressed
   8  Search expand      the "/" type box grows out of a glowing dot (CSS only, ui/craft.css)
   9  Velocity tilt      dragged panels tilt with the speed of your hand and settle on a spring
   10 Liquid heart       the pin ("keep this panel") is a heart that fills with liquid
   Public: window.JarvisCraft = { hold(btn, onConfirm, {ms}), progress(btn, promise), glide(container, item, active) } */
(() => {
  const C = window.JarvisCraft = window.JarvisCraft || {};
  const $ = s => document.querySelector(s);
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mouse = matchMedia('(hover: hover) and (pointer: fine)');
  const buzz = p => { try { navigator.vibrate && navigator.vibrate(p) } catch {} };
  const EASE = 'cubic-bezier(.2,.9,.2,1)';

  // where the last press happened, so menus can grow out of it
  let press = null;
  addEventListener('pointerdown', e => { press = { x: e.clientX, y: e.clientY, t: performance.now() } }, true);
  addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && document.activeElement?.matches?.('button')) { const r = document.activeElement.getBoundingClientRect(); press = { x: r.x + r.width / 2, y: r.y + r.height / 2, t: performance.now() } } }, true);

  /* ---------- 1. toggle squash ---------- */
  function switches(root = document) {
    root.querySelectorAll('#croom,#wake,#cfgf input[type=checkbox],.tog input[type=checkbox]').forEach(i => {
      if (i.classList.contains('sw')) return;
      i.classList.add('sw'); i.setAttribute('role', 'switch');
      i.addEventListener('change', () => { i.classList.remove('sq'); void i.offsetWidth; i.classList.add('sq'); buzz(8) });
      i.addEventListener('animationend', () => i.classList.remove('sq'));
    });
  }

  /* ---------- 2. hold to confirm ---------- */
  C.hold = (btn, onConfirm, { ms = 1200, hint = 'hold to confirm' } = {}) => {
    btn.classList.add('hold'); btn.style.setProperty('--hold', ms + 'ms');
    if (hint && !btn.querySelector('small')) { const s = document.createElement('small'); s.textContent = hint; btn.append(s) }
    let t = 0, n = 0, on = false;
    const start = e => {
      if (on || btn.classList.contains('busy') || (e.button != null && e.button > 0)) return;
      on = true; btn.classList.add('holding'); buzz(10);
      n = setTimeout(() => btn.classList.add('near'), ms * .75);
      t = setTimeout(() => { on = false; btn.classList.remove('holding', 'near'); btn.classList.add('fired'); buzz([18, 40, 30]); setTimeout(() => btn.classList.remove('fired'), 600); onConfirm() }, ms);
    };
    const stop = () => { if (!on) return; on = false; clearTimeout(t); clearTimeout(n); btn.classList.remove('holding', 'near') };
    btn.addEventListener('pointerdown', e => { e.preventDefault(); try { btn.setPointerCapture(e.pointerId) } catch {} start(e) });
    btn.addEventListener('pointerup', stop); btn.addEventListener('pointercancel', stop); btn.addEventListener('lostpointercapture', stop);
    btn.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); start(e) } else if (e.repeat) e.preventDefault() });
    btn.addEventListener('keyup', e => { if (e.key === 'Enter' || e.key === ' ') stop() });
    btn.addEventListener('contextmenu', e => e.preventDefault());
    btn.addEventListener('click', e => e.preventDefault());
    return btn;
  };

  /* ---------- 6. button to progress ---------- */
  C.progress = (btn, work) => {
    const r = btn.getBoundingClientRect();
    btn.classList.add('toprog'); btn.style.width = r.width + 'px'; btn.style.height = r.height + 'px'; void btn.offsetWidth;
    btn.classList.add('busy'); btn.style.height = '8px'; btn.style.minHeight = '0'; btn.setAttribute('aria-busy', 'true');
    const end = ok => { btn.classList.remove('busy'); btn.classList.add(ok ? 'ok' : 'bad'); btn.style.width = btn.style.height = '36px'; btn.style.minWidth = '0'; btn.removeAttribute('aria-busy'); buzz(ok ? 20 : [30, 50, 30]) };
    return Promise.resolve(typeof work === 'function' ? work() : work).then(v => { end(v !== false); return v }, e => { end(false); throw e });
  };

  /* ---------- 3. magnetic buttons ---------- */
  const MAG = 'header button,.win .ctl button,#themes button,.cbtn,.jcard button,.deck .nav,#dock button';
  let magRaf = 0, mx = -1e4, my = -1e4;
  const pulled = new Set();
  function magnet() {
    magRaf = 0;
    if (!mouse.matches || still()) return;
    const now = new Set();
    document.querySelectorAll(MAG).forEach(b => {
      if (b.classList.contains('holding') || b.classList.contains('toprog')) return;
      const r = b.getBoundingClientRect(); if (!r.width) return;
      const [tx, ty] = ((b.style.translate || '0px 0px') + ' 0px').split(' ').map(v => parseFloat(v) || 0);
      const cx = r.x - tx + r.width / 2, cy = r.y - ty + r.height / 2, dx = mx - cx, dy = my - cy, reach = Math.max(r.width, r.height) / 2 + 34;
      const d = Math.hypot(dx, dy);
      if (d < reach) { const k = (1 - d / reach) * .45, lim = 8; b.classList.add('mag', 'pull'); b.style.translate = `${Math.max(-lim, Math.min(lim, dx * k)).toFixed(1)}px ${Math.max(-lim, Math.min(lim, dy * k)).toFixed(1)}px`; now.add(b) }
    });
    pulled.forEach(b => { if (!now.has(b)) { b.classList.remove('pull'); b.style.translate = '' } });
    pulled.clear(); now.forEach(b => pulled.add(b));
  }
  addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; mx = e.clientX; my = e.clientY; if (!magRaf) magRaf = requestAnimationFrame(magnet) }, { passive: true, capture: true });
  document.documentElement.addEventListener('mouseleave', () => { mx = my = -1e4; magnet() });

  /* ---------- 4. tap pill glide ---------- */
  const gliders = new Map(); // key -> last pill rect, so a re-render glides from where the pill was
  C.glide = (box, itemSel, activeSel) => {
    if (!box) return;
    const key = box.id || box.parentNode?.id || itemSel;
    box.classList.add('glider');
    const place = (to, instant) => {
      let g = box.querySelector(':scope>.glide');
      const fresh = !g;
      if (fresh) { g = document.createElement('i'); g.className = 'glide'; box.prepend(g) }
      if (!to || !to.offsetWidth) { g.style.opacity = 0; return }
      const r = { x: to.offsetLeft, y: to.offsetTop, w: to.offsetWidth, h: to.offsetHeight };
      const prev = gliders.get(key);
      if (fresh && prev && !instant) { g.classList.add('still'); Object.assign(g.style, { width: prev.w + 'px', height: prev.h + 'px', transform: `translate(${prev.x}px,${prev.y}px)` }); void g.offsetWidth; g.classList.remove('still') }
      else if (fresh || instant) g.classList.add('still');
      Object.assign(g.style, { opacity: 1, width: r.w + 'px', height: r.h + 'px', transform: `translate(${r.x}px,${r.y}px)` });
      if (g.classList.contains('still')) { void g.offsetWidth; g.classList.remove('still') }
      gliders.set(key, r);
    };
    const wire = () => {
      const items = [...box.querySelectorAll(itemSel)];
      items.forEach(it => { if (it._gl) return; it._gl = 1; it.addEventListener('pointerenter', () => place(it)); it.addEventListener('focus', () => place(it)); it.addEventListener('pointerdown', () => place(it)) });
      if (!box._glw) { box._glw = 1; box.addEventListener('pointerleave', () => place(box.querySelector(activeSel))) }
      place(box.querySelector(activeSel));
    };
    wire();
    if (!box._glmo) { box._glmo = new MutationObserver(ms => { if (ms.some(m => [...m.addedNodes].some(n => n.nodeType === 1 && !n.classList.contains('glide')))) wire() }); box._glmo.observe(box, { childList: true }) }
  };

  /* ---------- 7. origin-aware menus ---------- */
  function originAware(wrap, panelOf) {
    if (!wrap) return;
    let origin = null, closing = false;
    const panel = () => panelOf ? wrap.querySelector(panelOf) : wrap;
    const from = el => { const r = el.getBoundingClientRect(); const p = press && performance.now() - press.t < 900 ? press : { x: r.x + r.width / 2, y: r.y }; return `${(p.x - r.x).toFixed(0)}px ${(p.y - r.y).toFixed(0)}px` };
    new MutationObserver(ms => {
      const m = ms[ms.length - 1], nowHidden = wrap.hidden, was = m.oldValue !== null;
      if (closing || nowHidden === was || still()) return;
      const el = panel(); if (!el) return;
      if (!nowHidden) {
        origin = from(el); el.style.transformOrigin = origin;
        el.animate([{ transform: 'scale(.12)', opacity: 0, filter: 'blur(10px)' }, { transform: 'scale(1.015)', opacity: 1, filter: 'blur(0)', offset: .7 }, { transform: 'none', opacity: 1, filter: 'none' }], { duration: 460, easing: EASE });
        if (panelOf) wrap.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
      } else {
        closing = true; wrap.hidden = false;
        if (origin) el.style.transformOrigin = origin;
        const a = el.animate([{ transform: 'none', opacity: 1, filter: 'none' }, { transform: 'scale(.12)', opacity: 0, filter: 'blur(8px)' }], { duration: 260, easing: 'cubic-bezier(.5,0,.9,.5)', fill: 'forwards' });
        if (panelOf) wrap.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' });
        a.onfinish = () => { wrap.hidden = true; wrap.getAnimations().forEach(x => x.cancel()); a.cancel(); setTimeout(() => { closing = false }) };
      }
    }).observe(wrap, { attributes: true, attributeFilter: ['hidden'], attributeOldValue: true });
  }

  /* ---------- 9. velocity tilt ---------- */
  const tilt = new Map(); // el -> {x, w, v, a}
  let tiltRaf = 0;
  function tiltLoop() {
    tiltRaf = 0; if (still()) return;
    document.querySelectorAll('.win.drag').forEach(el => { if (!tilt.has(el)) tilt.set(el, { x: null, w: el.offsetWidth, v: 0, a: 0 }) });
    for (const [el, s] of tilt) {
      const m = /translateX\((-?[\d.]+)px\)/.exec(el.style.transform || ''), x = el.offsetLeft + (m ? +m[1] : 0), w = el.offsetWidth;
      const dragging = el.classList.contains('drag') && el.isConnected && w === s.w; // a resize keeps .drag but changes width: no tilt
      const dx = s.x == null ? 0 : x - s.x; s.x = x; s.w = w;
      s.v = s.v * .7 + (dragging ? dx : 0) * .3;
      const target = Math.max(-9, Math.min(9, s.v * .55));
      s.a += (target - s.a) * (dragging ? .25 : .14);
      if (!dragging && Math.abs(s.a) < .05) { el.style.rotate = ''; tilt.delete(el); continue }
      el.style.rotate = s.a.toFixed(2) + 'deg';
    }
    if (tilt.size) tiltRaf = requestAnimationFrame(tiltLoop);
  }
  addEventListener('pointermove', () => { if (!tiltRaf && document.querySelector('.win.drag')) tiltRaf = requestAnimationFrame(tiltLoop) }, { passive: true, capture: true });

  /* ---------- 5. skeleton handoff ---------- */
  // While Jarvis is fetching something it will show (map, search, weather, a skill), a shimmer ghost
  // fades in where the panel will appear; when the panel opens, the ghost flies to it and dissolves.
  const QUIET = /^(|THINKING|STANDBY|LISTENING|SPEAKING|ONLINE|READY)$/i;
  let ghost = null, ghostT = 0;
  function ghostRect() {
    const st = $('#stage')?.getBoundingClientRect(); if (!st || !st.width) return null;
    if (innerWidth < 760) return { x: st.x, y: st.y, w: st.width, h: st.height - 84 };
    const w = Math.min(st.width * .74, 1180); return { x: st.x + (st.width - w) / 2, y: st.y, w, h: st.height - 20 };
  }
  function showGhost() {
    if (ghost || document.body.classList.contains('has-panels') || still()) return;
    const r = ghostRect(); if (!r) return;
    ghost = document.createElement('div'); ghost.id = 'ghost'; ghost.setAttribute('aria-hidden', 'true');
    ghost.innerHTML = '<i class="h"></i><i></i><i></i><i></i><i class="b"></i>';
    Object.assign(ghost.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
    document.body.append(ghost); requestAnimationFrame(() => ghost && ghost.classList.add('on'));
  }
  function dropGhost(toEl) {
    clearTimeout(ghostT); const g = ghost; ghost = null; if (!g) return;
    if (toEl) {
      const a = g.getBoundingClientRect(), b = toEl.getBoundingClientRect();
      g.style.transformOrigin = '0 0';
      g.animate([{ transform: 'none', opacity: .8 }, { transform: `translate(${b.x - a.x}px,${b.y - a.y}px) scale(${b.width / a.width},${b.height / a.height})`, opacity: 0 }], { duration: 520, easing: EASE, fill: 'forwards' }).onfinish = () => g.remove();
    } else { g.classList.remove('on'); setTimeout(() => g.remove(), 400) }
  }
  function watchThinking() {
    const html = document.documentElement, status = $('#status');
    const check = () => {
      const busy = html.dataset.mode === 'think' && status && !QUIET.test(status.textContent.trim());
      if (busy && !ghost) { clearTimeout(ghostT); ghostT = setTimeout(showGhost, 220) }
      else if (!busy && html.dataset.mode !== 'think') { clearTimeout(ghostT); if (ghost) setTimeout(() => dropGhost(), 350) }
    };
    new MutationObserver(check).observe(html, { attributes: true, attributeFilter: ['data-mode'] });
    if (status) new MutationObserver(check).observe(status, { childList: true, characterData: true, subtree: true });
    addEventListener('jarvis:panel-open', e => {
      const el = e.detail && e.detail.el; if (!ghost || !el) return;
      requestAnimationFrame(() => requestAnimationFrame(() => dropGhost(el)));
    });
  }

  /* ---------- 10. liquid heart (pin) ---------- */
  function hearts(root) {
    root.querySelectorAll('.win .ctl [data-a=pin]').forEach(b => {
      if (b._lh) return; b._lh = 1;
      if (!b.querySelector('.lh')) b.innerHTML = '<span class="lh"><i></i></span>';
      b.title = 'Keep: never auto-close';
      b.addEventListener('click', () => { if (b.classList.contains('on')) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); buzz(12); setTimeout(() => b.classList.remove('pop'), 650) } });
    });
  }

  /* ---------- boot ---------- */
  function boot() {
    switches();
    originAware($('#themes'));
    originAware($('#cfg'), '.panel');
    originAware($('#dump'), '.panel');
    C.glide($('#themes'), 'button', 'button.on');
    const dock = $('#dock');
    if (dock) {
      const wireDock = () => { const ch = dock.querySelector('.chips'); if (ch && !ch._glw) C.glide(ch, '.dchip', '.dchip.act') };
      new MutationObserver(wireDock).observe(dock, { childList: true });
    }
    const stage = $('#stage'); if (stage) { hearts(stage); new MutationObserver(() => hearts(stage)).observe(stage, { childList: true }) }
    watchThinking();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
