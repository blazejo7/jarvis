// Smart home hologram: a live floor plan of the house. Lights throw coloured glow into their rooms,
// the gate slides, blinds roll, fans spin, the thermostat ring fills, locks snap shut.
// Tap any device to toggle it. Talks to Home Assistant through the Jarvis server (HA_URL + HA_TOKEN);
// until that is connected, or with no server at all, a demo house runs right here in the browser.
//   "show my home" · "turn off the living room lights" · "dim the bedroom to 20%" · "make the floor lamp purple"
//   "set the heating to 21" · "open the gate" · "lock the front door" · "movie mode" · "good night house" · "I'm leaving"
(() => {
  const J = window.J, UI = window.JarvisUI; if (!J || !UI) return;
  const { esc, say } = J;
  const NS = 'http://www.w3.org/2000/svg';
  let core; const loadCore = () => core || (core = import(new URL('skills/home-core.mjs', document.baseURI).href));
  const tok = () => { try { return localStorage.getItem('jarvis.serverToken') || '' } catch { return '' } };
  const rgb = c => `rgb(${(c || [255, 200, 140]).join(',')})`;
  const cap = s => String(s || '').replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase());

  /* ---------- data: server (Home Assistant or its demo) or a local demo ---------- */
  let source = null, local = null;
  async function localHome() {
    const c = await loadCore();
    if (!local) {
      local = c.demoHome();
      try { for (const s of JSON.parse(localStorage.getItem('jarvis.homeDemo') || '[]')) c.applyPatch(local, s.id, s) } catch {}
    }
    return { ...local, summary: c.summary(local), mode: 'demo' };
  }
  const saveLocal = () => { try { localStorage.setItem('jarvis.homeDemo', JSON.stringify(local.devices.map(({ id, state, attrs }) => ({ id, state, attrs })))) } catch {} };
  async function server(path, body) {
    const r = await fetch('api/' + path, { method: body ? 'POST' : 'GET', cache: 'no-store', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok() }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, ...j };
  }
  async function getHome() {
    if (source !== 'local' && tok()) {
      try { const r = await server('home'); if (r.ok && r.devices) { source = 'server'; return r } } catch {}
    }
    source = 'local'; return localHome();
  }
  async function localAct({ id, target, action, value }) {
    const c = await loadCore(), h = local || (await localHome(), local);
    const devs = id ? h.devices.filter(x => x.id === id) : c.resolve(h, target || '');
    if (!devs.length) return { error: `I couldn't find "${target}" in the house.` };
    const changed = [];
    for (const d of devs) { const p = c.plan(d, action, value); if (p) { c.applyPatch(h, d.id, p.patch); changed.push({ id: d.id, name: d.name, state: d.state }) } }
    saveLocal();
    return changed.length ? { ok: true, changed, mode: 'demo' } : { error: `${devs.map(x => x.name).join(', ')} can't ${action}.` };
  }
  async function act(cmd) {
    if (source === 'server' || (source == null && tok())) {
      try { const r = await server('home/act', cmd); if (r.status !== 401 && r.status !== 404) return r } catch {}
    }
    source = 'local'; return localAct(cmd);
  }
  async function runScene(name) {
    if (source === 'server' || (source == null && tok())) {
      try { const r = await server('home/scene', { scene: name }); if (r.status !== 401 && r.status !== 404) return r } catch {}
    }
    source = 'local';
    const c = await loadCore(); await localHome();
    const id = c.SCENES[name] ? name : c.sceneId(name);
    if (!id) return { error: 'No scene called ' + name };
    const changed = [];
    for (const [d, a, v] of c.sceneSteps(local, id)) { const p = c.plan(d, a, v); c.applyPatch(local, d.id, p.patch); changed.push({ id: d.id, name: d.name }) }
    saveLocal();
    return { ok: true, scene: c.SCENES[id].name, changed };
  }

  /* ---------- look ---------- */
  const css = document.createElement('style');
  css.textContent = `
.hm{position:relative;height:100%;min-height:300px;box-sizing:border-box;padding:1% 6% 2%;display:flex;flex-direction:column;container-type:inline-size;--ok:#5df2c9;--warn:#ffb340;font-family:var(--hp-font)}
.hm text{font-family:var(--hp-font);paint-order:stroke;stroke:var(--hp-plate);stroke-width:3.5px;stroke-linejoin:round}
.hm svg.plan{flex:1;width:100%;min-height:0;overflow:visible;touch-action:manipulation}
.hm .scan{fill:url(#hm-scan);animation:hmscan 6s linear infinite;pointer-events:none}
@keyframes hmscan{from{transform:translateY(-120px)}to{transform:translateY(780px)}}
.hm .wall{fill:url(#hm-grid);stroke:var(--c);stroke-width:1;stroke-opacity:.8;stroke-dasharray:2400;stroke-dashoffset:2400;animation:hmdraw 1.6s ease forwards;}
.hm .rm.out .wall{stroke-dasharray:10 8;animation:hmin .9s both;stroke-opacity:.6}
.hm .rm.focus .wall{stroke-width:1.6;stroke-opacity:1;filter:drop-shadow(0 0 10px var(--c))}
@keyframes hmdraw{to{stroke-dashoffset:0}}@keyframes hmin{from{opacity:0}}
.hm .rn{font-weight:600;font-size:14px;letter-spacing:.14em;fill:var(--hp-hi);text-transform:uppercase}
.hm .rt{font-weight:500;font-size:15px;fill:var(--hp-dim);font-variant-numeric:tabular-nums}
.hm .glow{mix-blend-mode:screen;transition:opacity .9s ease;pointer-events:none}
.hm .dv{cursor:pointer;animation:hmin .6s both}
.hm .dv text{text-anchor:middle;pointer-events:none}
.hm .dn{font-weight:500;font-size:16px;fill:var(--hp-ink)}
.hm .ds{font-weight:600;font-size:13px;letter-spacing:.08em;fill:var(--hp-dim)}
.hm .dv.on .ds{fill:rgba(var(--c2-rgb),1)}
.hm .hit{fill:transparent}
.hm .ico{stroke:var(--c);stroke-width:1.1;fill:rgba(0,0,0,.35);transition:fill .5s,stroke .5s}
.hm .dv:hover .ico{filter:drop-shadow(0 0 8px var(--c))}
.hm .bulb{transition:fill .6s,filter .6s}.hm .dv.on .bulb{filter:drop-shadow(0 0 10px var(--lc))}
.hm .rays{opacity:0;transition:opacity .6s;stroke:var(--lc);stroke-width:1;transform-origin:0 -4px}
.hm .dv.on .rays{opacity:.9;animation:hmspin 9s linear infinite}
.hm .blades{transform-origin:0 0}.hm .dv.on .blades{animation:hmspin var(--spd,1s) linear infinite}
@keyframes hmspin{to{transform:rotate(360deg)}}
.hm .slats{transition:transform 1.4s cubic-bezier(.6,0,.3,1);transform-origin:0 -16px}
.hm .leaf{transition:transform 3s cubic-bezier(.5,0,.3,1)}
.hm .gatebar{stroke:#fff;stroke-opacity:.8;stroke-width:1.1}
.hm .dv.on .gatebar{stroke:var(--warn)}
.hm .shackle{fill:none;stroke-width:1.6;transition:transform .45s cubic-bezier(.4,1.6,.5,1),stroke .4s;stroke:var(--ok)}
.hm .dv.unl .shackle{transform:translateY(-7px);stroke:var(--warn)}
.hm .dv.unl .lockbody{stroke:var(--warn)}
.hm .screen{fill:#05070a;transition:fill .6s}.hm .dv.on .screen{fill:url(#hm-tv);animation:hmflick 2.2s infinite}
@keyframes hmflick{0%,100%{opacity:1}45%{opacity:.82}50%{opacity:.95}70%{opacity:.88}}
.hm .arc{fill:none;stroke-width:2.5;stroke-linecap:round;transition:stroke-dashoffset 1.2s ease,stroke .5s;transform:rotate(135deg)}
.hm .ring{fill:none;stroke-width:1;stroke:rgba(255,255,255,.18);transform:rotate(135deg)}
.hm .cur{font-weight:500;font-size:16px;fill:var(--hp-hi);text-anchor:middle;font-variant-numeric:tabular-nums;stroke:none}
.hm .heat{fill:none;stroke:var(--warn);stroke-width:.8;opacity:0}
.hm .dv.heating .heat{animation:hmpulse 2s ease-out infinite}
.hm .dv.heating .heat:nth-of-type(2){animation-delay:1s}
@keyframes hmpulse{0%{opacity:.9;r:30}100%{opacity:0;r:52}}
.hm .val{font-weight:400;font-size:24px;fill:var(--hp-hi);font-variant-numeric:tabular-nums}
.hm .radar{fill:none;stroke:var(--warn);stroke-width:.8;opacity:0}
.hm .dv.on .radar{animation:hmpulse 1.4s ease-out infinite}
.hm .rip{fill:none;stroke:#fff;stroke-width:1;animation:hmrip 1.2s ease-out forwards;pointer-events:none}
@keyframes hmrip{from{r:8;opacity:1}to{r:90;opacity:0}}
.hm .ask .ds{fill:var(--warn);opacity:1;animation:blink 1s steps(2) infinite}
.hm-bar{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 20px;padding:12px 4px 2px;border-top:.5px solid var(--hp-line);margin-top:8px}
.hm-bar .mode{font:600 11px/1.3 var(--hp-font);letter-spacing:.14em;color:var(--warn)}.hm-bar .mode.live{color:var(--ok)}
.hm-bar .sum{flex:1 1 300px;font:400 15px/1.45 var(--hp-font);color:var(--hp-ink)}
.hm-bar .say{font:400 12.5px/1.4 var(--hp-font);color:var(--hp-dim)}
.hm.narrow{height:auto;min-height:0;padding:0 2px 8px}
.hm.narrow svg.plan{flex:none;height:auto}
.hm.narrow .hm-bar{order:-1;display:block;margin:0 0 8px;padding:0 4px 10px;border-top:0;border-bottom:.5px solid var(--hp-line)}
.hm.narrow .hm-bar .mode{margin-right:8px}
.hm.narrow .hm-bar .say{display:none}
.hm.narrow text{stroke-width:5px}
.hm.narrow .rn{font-size:21px}.hm.narrow .dn{font-size:23px}.hm.narrow .ds{font-size:20px;letter-spacing:.05em}.hm.narrow .rt{font-size:22px}
@media(prefers-reduced-motion:reduce){.hm .scan,.hm .dv.on .rays,.hm .dv.on .blades{animation:none}}`;
  document.head.append(css);

  /* ---------- floor plan ---------- */
  // Each icon is drawn around (0,0); paint() moves its live parts.
  const ICONS = {
    light: () => `<g class="rays">${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<line x1="0" y1="-21" x2="0" y2="-27" transform="rotate(${a} 0 -4)"/>`).join('')}</g><circle class="bulb ico" cx="0" cy="-4" r="12"/><rect class="ico" x="-6" y="9" width="12" height="7" rx="2"/>`,
    switch: () => `<rect class="ico pl" x="-15" y="-17" width="30" height="30" rx="7"/><circle cx="-5" cy="-2" r="2.6" fill="var(--c)"/><circle cx="5" cy="-2" r="2.6" fill="var(--c)"/>`,
    input_boolean: () => ICONS.switch(),
    fan: () => `<circle class="ico" r="18"/><g class="blades">${[0, 120, 240].map(a => `<path d="M0 0 C 4 -6, 4 -14, 0 -16 C -5 -14, -5 -6, 0 0" fill="var(--c2,#fff)" transform="rotate(${a})"/>`).join('')}</g><circle r="3" fill="var(--c)"/>`,
    climate: () => `<circle class="heat" r="30"/><circle class="heat" r="30"/><circle class="ring" r="26" stroke-dasharray="122.5 200"/><circle class="arc" r="26" stroke-dasharray="122.5 200"/><text class="cur" y="7">--</text>`,
    cover: d => d.attrs?.gate || /gate|garage/i.test(d.name) ?
      `<line class="gatebar" x1="-50" y1="12" x2="50" y2="12" stroke-opacity=".35"/><rect class="ico" x="-54" y="-22" width="6" height="36"/><rect class="ico" x="48" y="-22" width="6" height="36"/><g class="leaf l">${[-42, -34, -26, -18, -10].map(x => `<line class="gatebar" x1="${x}" y1="-16" x2="${x}" y2="12"/>`).join('')}<line class="gatebar" x1="-46" y1="-16" x2="-4" y2="-16"/><line class="gatebar" x1="-46" y1="10" x2="-4" y2="10"/></g><g class="leaf r">${[10, 18, 26, 34, 42].map(x => `<line class="gatebar" x1="${x}" y1="-16" x2="${x}" y2="12"/>`).join('')}<line class="gatebar" x1="4" y1="-16" x2="46" y2="-16"/><line class="gatebar" x1="4" y1="10" x2="46" y2="10"/></g>` :
      `<rect class="ico" x="-20" y="-18" width="40" height="34"/><g class="slats">${[-12, -6, 0, 6, 12].map(y => `<line x1="-18" x2="18" y1="${y}" y2="${y}" stroke="#fff" stroke-opacity=".75" stroke-width="1.2"/>`).join('')}</g><line x1="-22" x2="22" y1="-18" y2="-18" stroke="var(--c)" stroke-width="1.6"/>`,
    lock: () => `<path class="shackle" d="M-9 -4 V-12 a9 9 0 0 1 18 0 V-4"/><rect class="ico lockbody" x="-14" y="-5" width="28" height="22" rx="4"/><circle cx="0" cy="5" r="3" fill="var(--c2,#fff)"/>`,
    media_player: () => `<rect class="ico" x="-26" y="-20" width="52" height="32" rx="3"/><rect class="screen" x="-22" y="-16" width="44" height="24"/><line x1="-10" x2="10" y1="17" y2="17" stroke="var(--c)" stroke-width="1.2"/>`,
    sensor: d => `<text class="val" y="4">${esc(d.state)}${esc(d.attrs?.unit || '')}</text>`,
    binary_sensor: () => `<circle class="radar" r="18"/><circle class="radar" r="18" style="animation-delay:.7s"/><circle class="ico" r="9"/>`,
    vacuum: () => `<circle class="ico" r="16"/><circle r="5" fill="var(--c)"/>`,
  };
  const stateText = d => {
    const a = d.attrs || {};
    switch (d.domain) {
      case 'light': return d.state === 'on' ? `ON · ${a.brightness ?? 100}%` : 'OFF';
      case 'climate': return d.state === 'off' ? 'HEATING OFF' : `SET ${a.target ?? '--'}° · ${String(a.action || d.state).toUpperCase()}`;
      case 'cover': return d.state === 'open' && a.position > 0 && a.position < 100 ? `OPEN ${a.position}%` : String(d.state).toUpperCase();
      case 'lock': return String(d.state).toUpperCase();
      case 'sensor': return '';
      case 'binary_sensor': return d.state === 'on' ? (a.kind === 'motion' ? 'MOVEMENT' : 'OPEN') : (a.kind === 'motion' ? 'CLEAR' : 'CLOSED');
      case 'media_player': return d.state === 'off' ? 'OFF' : (a.title ? String(a.title).slice(0, 18).toUpperCase() : 'ON');
      default: return String(d.state).toUpperCase();
    }
  };
  const isOn = d => ['on', 'open', 'playing', 'heat', 'cool', 'auto', 'heat_cool', 'cleaning', 'unlocked'].includes(d.state);

  function placeDevices(room, devs, narrow) {
    const top = narrow ? 52 : 48, pad = narrow ? 8 : 14;
    const W = room.w - pad * 2, H = room.h - top - pad, n = devs.length;
    const cols = narrow ? Math.min(n, room.w > 400 ? 4 : 2) : Math.max(1, Math.min(n, Math.round(Math.sqrt(n * W / Math.max(H, 1)))));
    const rows = Math.ceil(n / cols);
    return devs.map((d, i) => ({ d, cw: W / cols, x: room.x + pad + W * ((i % cols) + .5) / cols, y: room.y + top + H * (Math.floor(i / cols) + .5) / rows - (narrow ? 14 : 10) }));
  }

  function build(root, home, c, narrow) {
    const W = narrow ? 600 : c.ROOM_W;
    let rooms = home.rooms;
    if (narrow) rooms = layoutNarrow(home, W);
    else if (rooms.some(r => r.x == null)) rooms = c.autoLayout(home.rooms, home.devices);
    const svg = root.querySelector('svg.plan');
    const H = Math.max(...rooms.map(r => r.y + r.h), 100);
    svg.setAttribute('viewBox', `-12 -12 ${W + 24} ${H + 24}`);
    svg.style.aspectRatio = narrow ? `${W + 24} / ${H + 24}` : '';
    const tempOf = r => home.devices.find(x => x.room === r.id && x.domain === 'sensor' && x.attrs?.kind === 'temperature') || home.devices.find(x => x.room === r.id && x.domain === 'climate');
    let html = `<defs>
      <pattern id="hm-grid" width="24" height="24" patternUnits="userSpaceOnUse"><rect width="24" height="24" fill="rgba(0,0,0,.35)"/><path d="M24 0H0V24" fill="none" stroke="var(--c)" stroke-opacity=".07"/></pattern>
      <linearGradient id="hm-scan" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--c)" stop-opacity="0"/><stop offset=".5" stop-color="var(--c)" stop-opacity=".14"/><stop offset="1" stop-color="var(--c)" stop-opacity="0"/></linearGradient>
      <linearGradient id="hm-tv" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a7bff"/><stop offset=".5" stop-color="#b14bff"/><stop offset="1" stop-color="#ff4d6d"/></linearGradient>
      ${rooms.map(r => `<clipPath id="hm-clip-${esc(r.id)}"><rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"/></clipPath>`).join('')}
      ${home.devices.filter(d => d.domain === 'light').map(d => `<radialGradient id="hm-g-${cssId(d.id)}"><stop offset="0" stop-opacity=".75"/><stop offset=".45" stop-opacity=".22"/><stop offset="1" stop-opacity="0"/></radialGradient>`).join('')}
    </defs>`;
    html += rooms.map((r, i) => { const t = tempOf(r); const tv = t ? (t.domain === 'climate' ? t.attrs.current : t.state) : null;
      return `<g class="rm${r.outdoor ? ' out' : ''}" data-room="${esc(r.id)}"><rect class="wall" x="${r.x + 3}" y="${r.y + 3}" width="${r.w - 6}" height="${r.h - 6}" style="animation-delay:${i * .12}s"/><text class="rn" x="${r.x + 16}" y="${r.y + (narrow ? 36 : 30)}">${esc(r.name)}</text>${tv != null ? `<text class="rt" data-temp="${esc(t.id)}" x="${r.x + r.w - 14}" y="${r.y + (narrow ? 36 : 30)}" text-anchor="end">${esc(tv)}°</text>` : ''}</g>` }).join('');
    const placed = rooms.flatMap(r => placeDevices(r, home.devices.filter(d => d.room === r.id && !(narrow && dupTemp(home, d))), narrow));
    html += placed.filter(p => p.d.domain === 'light').map(p => { const room = rooms.find(r => r.id === p.d.room); const rad = Math.max(room.w, room.h) * .62;
      return `<circle class="glow" data-glow="${esc(p.d.id)}" cx="${p.x}" cy="${p.y}" r="${rad}" fill="url(#hm-g-${cssId(p.d.id)})" clip-path="url(#hm-clip-${esc(room.id)})"/>` }).join('');
    html += `<rect class="scan" x="-12" y="0" width="${W + 24}" height="120"/>`;
    const s = narrow ? 1.1 : 1;
    html += placed.map((p, i) => `<g class="dv dv-${p.d.domain}" data-id="${esc(p.d.id)}" transform="translate(${p.x} ${p.y})" style="animation-delay:${.6 + i * .04}s" role="button" tabindex="0" aria-label="${esc(p.d.name)}"><rect class="hit" x="-56" y="-34" width="112" height="${narrow ? 130 : 100}"/><g transform="scale(${s})">${(ICONS[p.d.domain] || ICONS.vacuum)(p.d)}</g>${label(p, narrow)}</g>`).join('');
    svg.innerHTML = html;
    root._pos = Object.fromEntries(placed.map(p => [p.d.id, [p.x, p.y]]));
  }
  const cssId = id => id.replace(/[^a-z0-9_-]/gi, '_');
  // Greedy word wrap for SVG labels: at most two lines, so names never run into the next device.
  function wrap(t, max) {
    const words = String(t).split(' '), out = [''];
    for (const w of words) { const l = out[out.length - 1]; if (l && (l + ' ' + w).length > max && out.length < 2) out.push(w); else out[out.length - 1] = l ? l + ' ' + w : w }
    return out;
  }
  // Name (one or two lines) and a state line under the icon. The state's line count is fixed at build time.
  function label(p, narrow) {
    const fs = narrow ? 23 : 16, lh = fs * 1.12, y0 = narrow ? 44 : 40;
    const lines = wrap(p.d.name, Math.max(6, Math.floor(p.cw / (fs * .56))));
    const name = `<text class="dn" y="${y0}">${lines.map((l, i) => `<tspan x="0" dy="${i ? lh : 0}">${esc(l)}</tspan>`).join('')}</text>`;
    return name + `<text class="ds" y="${y0 + (lines.length - 1) * lh + (narrow ? 24 : 19)}" data-max="${Math.max(6, Math.floor(p.cw / ((narrow ? 20 : 13) * .7)))}" data-lh="${narrow ? 23 : 16}"></text>`;
  }
  function setState(g, txt) {
    const el = g.querySelector('.ds'), max = +el.dataset.max || 99, lh = +el.dataset.lh || 16;
    const parts = txt.length > max && txt.includes(' · ') ? txt.split(' · ') : [txt];
    el.innerHTML = parts.map((l, i) => `<tspan x="0" dy="${i ? lh : 0}">${esc(l)}</tspan>`).join('');
  }
  // Phones: two rooms per row, each row as tall as its busiest room needs.
  // On phones a room's temperature sensor is already shown in the room header, so it doesn't get its own tile.
  const dupTemp = (home, d) => d.domain === 'sensor' && d.attrs?.kind === 'temperature' && home.devices.find(x => x.room === d.room && x.domain === 'sensor' && x.attrs?.kind === 'temperature') === d;
  function layoutNarrow(home, W) {
    const list = home.rooms.filter(r => home.devices.some(x => x.room === r.id));
    const count = r => home.devices.filter(x => x.room === r.id && !dupTemp(home, x)).length;
    const out = []; let y = 0;
    for (let i = 0; i < list.length; i += 2) {
      const pair = list.slice(i, i + 2), h = 60 + 140 * Math.max(...pair.map(r => Math.ceil(count(r) / 2)));
      pair.forEach((r, j) => out.push({ ...r, x: pair.length === 1 ? 0 : j * W / 2, y, w: pair.length === 1 ? W : W / 2, h }));
      y += h;
    }
    return out;
  }

  function paint(root, home) {
    const prev = root._prev || {};
    for (const d of home.devices) {
      const g = root.querySelector(`.dv[data-id="${CSS.escape(d.id)}"]`); if (!g) continue;
      const a = d.attrs || {}, on = isOn(d);
      g.classList.toggle('on', on && d.domain !== 'lock');
      setState(g, stateText(d));
      if (d.domain === 'light') {
        const col = rgb(a.color), b = (a.brightness ?? 100) / 100;
        g.style.setProperty('--lc', col);
        g.querySelector('.bulb').style.fill = on ? col : '';
        const glow = root.querySelector(`[data-glow="${CSS.escape(d.id)}"]`);
        if (glow) glow.style.opacity = on ? .25 + .75 * b : 0;
        root.querySelectorAll(`#hm-g-${cssId(d.id)} stop`).forEach(s => s.setAttribute('stop-color', col));
      }
      if (d.domain === 'fan') g.style.setProperty('--spd', (1.6 - (a.speed ?? 50) / 80).toFixed(2) + 's');
      if (d.domain === 'cover') {
        const pos = a.position ?? (d.state === 'open' ? 100 : 0);
        const sl = g.querySelector('.slats'); if (sl) sl.style.transform = `scaleY(${Math.max(.08, 1 - pos / 100)})`;
        const l = g.querySelector('.leaf.l'), r = g.querySelector('.leaf.r');
        if (l) { l.style.transform = `translateX(${-pos * .44}px)`; r.style.transform = `translateX(${pos * .44}px)` }
      }
      if (d.domain === 'lock') g.classList.toggle('unl', d.state !== 'locked');
      if (d.domain === 'climate') {
        const t = a.target ?? 20, cur = a.current;
        const arc = g.querySelector('.arc'); const frac = Math.max(0, Math.min(1, (t - 10) / 20));
        arc.style.strokeDashoffset = 122.5 * (1 - frac); arc.style.stroke = d.state === 'off' ? 'rgba(255,255,255,.3)' : (a.action === 'heating' ? 'var(--warn)' : 'var(--ok)');
        g.querySelector('.cur').textContent = cur != null ? `${(+cur).toFixed(1)}°` : '--';
        g.classList.toggle('heating', a.action === 'heating' && d.state !== 'off');
      }
      if (d.domain === 'sensor') { const v = g.querySelector('.val'); if (v) v.textContent = `${d.state}${a.unit || ''}`; const rt = root.querySelector(`[data-temp="${CSS.escape(d.id)}"]`); if (rt) rt.textContent = `${d.state}°` }
      if (d.domain === 'climate') { const rt = root.querySelector(`[data-temp="${CSS.escape(d.id)}"]`); if (rt && a.current != null) rt.textContent = `${a.current}°` }
      const key = d.state + JSON.stringify(a.position ?? '') + (a.brightness ?? '') + (a.target ?? '') + (a.color || '');
      if (prev[d.id] != null && prev[d.id] !== key && d.domain !== 'binary_sensor' && d.domain !== 'sensor') ripple(root, d.id);
      prev[d.id] = key;
    }
    root._prev = prev;
    const bar = root.querySelector('.sum'); if (bar) bar.textContent = home.summary || '';
  }
  function ripple(root, id) {
    const p = root._pos?.[id]; if (!p) return;
    const c = document.createElementNS(NS, 'circle'); c.setAttribute('class', 'rip'); c.setAttribute('cx', p[0]); c.setAttribute('cy', p[1]); c.setAttribute('r', 8);
    root.querySelector('svg.plan').append(c); setTimeout(() => c.remove(), 1300);
  }

  /* ---------- the panel ---------- */
  let view = null; // { root, handle, home, timer }
  UI.registerPanel('home', async (body, spec, handle) => {
    const c = await loadCore();
    body.innerHTML = `<div class="hm"><svg class="plan" xmlns="${NS}" preserveAspectRatio="xMidYMid meet"></svg><div class="hm-bar"><span class="mode"></span><span class="sum"></span><span class="say">Say “movie mode”, “good night house” or “I’m leaving”</span></div></div>`;
    const root = body.firstChild;
    const v = view = { root, handle, c, home: spec.home, narrow: null };
    const render = () => { v.narrow = root.clientWidth < 560; root.classList.toggle('narrow', v.narrow); build(root, v.home, c, v.narrow); root._prev = null; paint(root, v.home); focusRoom(spec.room); (spec.highlight || []).forEach(id => setTimeout(() => ripple(root, id), 900)) };
    const ro = new ResizeObserver(() => { const n = root.clientWidth < 560; if (n !== v.narrow) render() });
    ro.observe(root); render();
    setMode(v.home);
    root.addEventListener('click', e => {
      const g = e.target.closest('.dv'); if (g) tap(g);
    });
    root.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.closest?.('.dv')) { e.preventDefault(); tap(e.target.closest('.dv')) } });
    // Live: re-read real states every 4 s; demo: let the heating drift and the motion sensor twitch.
    v.timer = setInterval(async () => {
      if (!root.isConnected) return;
      if (source === 'server') { try { const h = await server('home'); if (h.ok && h.devices) refresh(h) } catch {} }
      else if (local) { c.tickDemo(local, 4); saveLocal(); refresh({ ...local, summary: c.summary(local), mode: 'demo' }) }
    }, 4000);
    handle.cleanup.push(() => { clearInterval(v.timer); ro.disconnect(); if (view === v) view = null });
  });
  function setMode(h) {
    const m = view?.root.querySelector('.mode'); if (!m) return;
    const live = h.mode === 'live';
    m.className = 'mode' + (live ? ' live' : ''); m.textContent = live ? '● LIVE · HOME ASSISTANT' : (h.error ? '◌ DEMO · HA UNREACHABLE' : '◌ DEMO HOUSE');
    m.title = live ? '' : 'Add HA_URL and HA_TOKEN to the Jarvis server to control your real home.';
    view.handle.setTitle(live ? 'HOME · LIVE' : 'HOME · DEMO');
  }
  function refresh(h) {
    if (!view) return;
    const same = h.devices.length === view.home.devices.length && h.devices.every((d, i) => d.id === view.home.devices[i].id);
    view.home = h; setMode(h);
    if (same) paint(view.root, h); else { build(view.root, h, view.c, view.narrow); view.root._prev = null; paint(view.root, h) }
  }
  function focusRoom(room) {
    if (!view) return;
    view.root.querySelectorAll('.rm').forEach(g => g.classList.toggle('focus', !!room && g.querySelector('.rn').textContent.toLowerCase().includes(String(room).toLowerCase())));
    // phones scroll the plan: bring the room that was asked about into view
    if (room && view.narrow) view.root.querySelector('.rm.focus')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  const pending = {};
  async function tap(g) {
    const id = g.dataset.id, dev = view?.home.devices.find(d => d.id === id); if (!dev) return;
    if (dev.domain === 'sensor' || dev.domain === 'binary_sensor') return;
    const c = await loadCore();
    const action = dev.domain === 'lock' ? (dev.state === 'locked' ? 'unlock' : 'lock') : dev.domain === 'cover' ? (dev.state === 'closed' || !dev.attrs?.position ? 'open' : 'close') : 'toggle';
    const risky = c.RISKY(action, [dev]);
    const live = view.home.mode === 'live';
    if (risky && live && !pending[id]) { pending[id] = setTimeout(() => { delete pending[id]; g.classList.remove('ask'); paint(view.root, view.home) }, 4000); g.classList.add('ask'); setState(g, `TAP AGAIN · TO ${action.toUpperCase()}`); return }
    clearTimeout(pending[id]); delete pending[id]; g.classList.remove('ask');
    J.sfx?.click?.();
    const r = await act({ id, action, confirm: true });
    if (r.error) return say(r.error);
    await update();
  }
  async function update(extra = {}) {
    const h = await getHome();
    if (view?.root.isConnected) { refresh(h); if (extra.room) focusRoom(extra.room); (extra.highlight || []).forEach(id => ripple(view.root, id)) }
    else show({ ...extra, home: h });
    return h;
  }
  async function show(input = {}) {
    if (view?.root.isConnected) { view.handle.focus?.(); return update({ room: input.room, highlight: input.highlight }) }
    const h = input.home || await getHome();
    UI.open({ type: 'home', id: 'home', kind: 'home', title: h.mode === 'live' ? 'HOME · LIVE' : 'HOME · DEMO', size: 'focus', home: h, room: input.room, highlight: input.highlight });
    return h;
  }

  /* ---------- speaking ---------- */
  const VERB = { on: 'on', off: 'off', dim: 'set', color: 'changed', set_temp: 'set', open: 'opening', close: 'closing', lock: 'locked', unlock: 'unlocked', toggle: 'switched' };
  async function command(cmd) {
    if (cmd.scene) {
      const r = await runScene(cmd.scene);
      if (r.error) return say(r.error);
      await show({ highlight: (r.changed || []).map(x => x.id) });
      return say(`${r.scene}. ${r.changed?.length ? r.changed.length + ' devices adjusted' : 'Done'}.`);
    }
    const r = await act(cmd);
    if (r.status === 409 && r.confirm) { await show(); if (window.brain?.ready?.()) return window.brain.ask(cmd.raw || `${cmd.action} the ${cmd.target}`); return say(`For safety I need the server brain to confirm that one with you, sir.`) }
    if (r.error) { await show(); return say(r.error) }
    await show({ highlight: r.changed.map(x => x.id) });
    const names = r.changed.map(x => x.name.toLowerCase());
    const what = names.length > 3 ? `${names.length} devices` : names.join(' and ');
    const extra = cmd.action === 'dim' ? ` to ${cmd.value} percent` : cmd.action === 'set_temp' ? ` to ${cmd.value} degrees` : cmd.action === 'color' ? ` to ${cmd.value}` : '';
    return say(`${cap(what)} ${VERB[cmd.action] || 'done'}${extra}.`);
  }

  /* ---------- phrases ---------- */
  const THINGS = "(?:lights?|lamps?|bulbs?|lighting|heating|thermostat|temperature|radiators?|boiler|gates?|garage(?: door)?|blinds?|curtains?|shutters?|(?:front |back )?door|locks?|tv|telly|television|speakers?|fans?|plugs?|sockets?|kettle|coffee(?: machine)?|printer|everything)";
  J.addIntent(new RegExp(`^(?!(?:close|shut|open|clear) (?:it|that|everything|all)$)(?:turn|switch|put|dim|set|brighten|make|open|close|shut|lock|unlock)\\b.*\\b${THINGS}\\b.*$`), async m => {
    const c = await loadCore(); const cmd = c.parseCommand(m[0]); if (cmd) cmd.raw = m[0];
    if (!cmd) return say("I didn't catch which device, sir. Try: turn off the living room lights.");
    return command(cmd);
  });
  J.addIntent(/^(?:make it|heat (?:the house|it|the home) to) \d+(?:\.\d+)? ?(?:degrees?|c)?$/, async m => command((await loadCore()).parseCommand(m[0])));
  J.addIntent(/^(?:(?:activate |start |run |set )?(?:movie|cinema|film|good ?night|bed ?time|morning|focus|away|night) (?:mode|scene)|movie time|i'?m home|i am home|i'?m leaving|i am leaving|good ?night house|lights out|lock up|everything off)$/, async m => {
    if (/^lock up$/.test(m[0])) return command({ action: 'lock', target: 'door' });
    return command({ scene: (await loadCore()).sceneId(m[0].replace(/'/g, ' ')) || 'alloff' });
  });
  J.addIntent(/^(?:show (?:me )?|open )?(?:my |the )?(?:smart )?(?:home|house)(?: status| control| controls| dashboard| plan| floor ?plan)?$|^smart home$|^(?:what'?s|what is) (?:on|happening) (?:at|in the) (?:home|house)$|^is (?:the |my )?(?:front )?door locked$|^is (?:the |my )?gate (?:open|closed|shut)$|^how (?:warm|hot|cold) is it (?:inside|in the house|at home)$|^(?:show (?:me )?)?(?:the )?(living room|kitchen|bedroom|office|hallway|driveway|garden)$/, async m => {
    const h = await show({ room: m[1] });
    return say(h.mode === 'live' ? h.summary : `This is the demo house until Home Assistant is connected. ${h.summary}`);
  });
  ['Show my home', 'Movie mode', 'Open the gate'].reverse().forEach(t => J.addTry(t));

  J.home = { show, command, act, scene: runScene, get: getHome };
})();
