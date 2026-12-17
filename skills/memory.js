// Memory hologram: a live 3D constellation of everyone and everything Jarvis remembers.
// You sit at the core; Steel and Sap, Bylo and Personal are glowing hubs; people, suppliers,
// customers and places orbit their hub, linked to whoever their facts mention. Labels are always
// visible. Tap (or say a name) to fly to someone and open their dossier.
// Also: a small "memory spark" above the orb whenever Jarvis recalls or learns something.
(() => {
  const J = window.J, UI = window.JarvisUI; if (!J || !UI) return;
  const { esc, say } = J;
  const tok = () => { try { return localStorage.getItem('jarvis.serverToken') || '' } catch { return '' } };
  const api = (p, o = {}) => fetch('api/' + p, { ...o, cache: 'no-store', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok(), ...(o.headers || {}) } });

  const KIND = {
    person: ['#ff6b7f', 'PERSON'], family: ['#ffb3c7', 'FAMILY'], friend: ['#ff9ab0', 'FRIEND'], supplier: ['#ffb347', 'SUPPLIER'],
    customer: ['#5df2c9', 'CUSTOMER'], staff: ['#ffd27a', 'TEAM'], company: ['#8ab4ff', 'COMPANY'], place: ['#c7a0ff', 'PLACE'],
    preference: ['#ffffff', 'YOU'], other: ['#d0c4c8', 'OTHER'],
  };
  const GROUP_COL = { 'Steel and Sap': '#ff8a3d', Bylo: '#6fd3ff', Personal: '#ff5d8f', You: '#ffffff' };
  const gcol = g => GROUP_COL[g] || ['#b48cff', '#7dffb0', '#ffe066', '#ff7ad9'][[...g].reduce((s, c) => s + c.charCodeAt(0), 0) % 4];
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})` };
  const ago = iso => { if (!iso) return 'a while ago'; const m = (Date.now() - Date.parse(iso)) / 6e4; return m < 60 ? 'just now' : m < 1440 ? Math.round(m / 60) + 'h ago' : m < 2880 ? 'yesterday' : m < 86400 ? Math.round(m / 1440) + ' days ago' : Math.round(m / 43200) + ' months ago' };
  const fresh = iso => iso && Date.now() - Date.parse(iso) < 2 * 864e5;
  const FONT = `Inter,'Helvetica Neue',system-ui,-apple-system,'Segoe UI',sans-serif`;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const css = document.createElement('style');
  css.textContent = `
.mem{position:absolute;inset:0;overflow:hidden;touch-action:none;user-select:none;font-family:var(--hp-font)}
.mem canvas{position:absolute;inset:0;width:100%;height:100%;cursor:grab}
.mem canvas:active{cursor:grabbing}
.mem-hud{position:absolute;left:0;right:0;margin:0 auto;width:fit-content;max-width:calc(100% - 20px);box-sizing:border-box;top:14px;display:flex;align-items:baseline;gap:4px 22px;padding:8px 18px;white-space:nowrap;pointer-events:none;
  background:var(--hp-plate-soft);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);border:.5px solid var(--hp-line);border-radius:999px;font:600 11px/1 var(--hp-font);letter-spacing:.14em;color:var(--hp-dim)}
.mem-hud b{font:500 22px/1 var(--hp-font);letter-spacing:0;color:var(--hp-hi);margin-right:7px;font-variant-numeric:tabular-nums}
.mem-legend{position:absolute;left:0;right:0;margin:0 auto;width:fit-content;box-sizing:border-box;bottom:18px;display:flex;flex-wrap:wrap;justify-content:center;gap:6px 16px;max-width:min(720px,calc(100% - 60px));padding:9px 18px;pointer-events:none;
  background:var(--hp-plate-soft);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);border:.5px solid var(--hp-line);border-radius:14px;font:600 11px/1.2 var(--hp-font);letter-spacing:.1em;color:var(--hp-ink)}
.mem-legend:empty{display:none}.mem-legend span{white-space:nowrap}.mem-legend span.off{opacity:.35}
.mem-legend span em{font-style:normal;font-weight:500;color:var(--hp-dim);margin-left:5px;letter-spacing:0}
.mem-legend i{display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:7px;vertical-align:0;background:var(--k);box-shadow:0 0 6px var(--k)}
.mem-dossier{position:absolute;right:4%;top:84px;max-height:calc(100% - 180px);width:min(360px,38%);box-sizing:border-box;padding:22px 24px 20px;overflow-y:auto;scrollbar-width:thin;
  background:var(--hp-plate);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);border:.5px solid var(--hp-line);border-left:2px solid var(--k);border-radius:14px;box-shadow:0 14px 44px rgba(0,0,0,.5);
  transform:translateX(30px);opacity:0;pointer-events:none;transition:opacity .45s,transform .45s var(--ease,ease)}
.mem-dossier.on{opacity:1;transform:none;pointer-events:auto}
.mem-dossier small{display:block;font:600 11px/1.3 var(--hp-font);letter-spacing:.16em;color:var(--hp-dim)}
.mem-dossier small i{display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:8px;background:var(--k);vertical-align:1px}
.mem-dossier h2{margin:8px 0 6px;font:600 clamp(21px,1.8vw,26px)/1.2 var(--hp-font);letter-spacing:-.01em;color:var(--hp-hi)}
.mem-dossier .aka{font:400 14px/1.4 var(--hp-font);color:var(--hp-ink);margin-bottom:4px}
.mem-dossier .meta{font:500 12.5px/1.4 var(--hp-font);color:var(--hp-dim);margin-bottom:10px}
.mem-dossier ul{list-style:none;margin:0;padding:0}
.mem-dossier li{position:relative;padding:10px 0 10px 16px;border-top:.5px solid rgba(var(--c-rgb),.16);font:400 15px/1.45 var(--hp-font);color:var(--hp-ink);animation:memIn .5s both;animation-delay:calc(var(--i)*60ms)}
.mem-dossier li:before{content:'';position:absolute;left:0;top:18px;width:5px;height:5px;border-radius:50%;background:var(--k)}
.mem-dossier li em{display:block;font:500 12.5px/1.4 var(--hp-font);font-style:normal;color:var(--hp-dim);margin-top:3px}
.mem-dossier h4{margin:16px 0 6px;font:600 11px/1.3 var(--hp-font);letter-spacing:.16em;color:var(--hp-dim)}
.mem-dossier .links{font:400 15px/1.55 var(--hp-font);color:var(--hp-ink)}
.mem-empty{position:absolute;inset:0;display:grid;place-items:center;text-align:center;padding:30px;pointer-events:none}
.mem-empty>div{max-width:440px;padding:22px 26px;background:var(--hp-plate);border:.5px solid var(--hp-line);border-radius:14px;font:400 15px/1.5 var(--hp-font);color:var(--hp-ink)}
.mem-empty b{display:block;font:600 11px/1.3 var(--hp-font);letter-spacing:.18em;margin-bottom:10px;color:rgba(var(--c2-rgb),1)}
@keyframes memIn{from{opacity:0;transform:translateX(12px)}to{opacity:1;transform:none}}
.mem.narrow .mem-dossier{left:10px;right:10px;top:auto;bottom:10px;width:auto;max-height:58%;padding:18px 18px 14px;border-left:.5px solid var(--hp-line);border-top:2px solid var(--k);transform:translateY(30px)}
.mem.narrow .mem-dossier.on{transform:none}
.mem.narrow .mem-legend{max-width:calc(100% - 20px);bottom:10px;gap:6px 14px;padding:8px 12px}
.mem.narrow .mem-hud{top:6px;gap:4px 16px;padding:7px 14px}.mem.narrow .mem-hud b{font-size:19px;margin-right:5px}.mem.narrow .mem-hud .today{display:none}
.mem.narrow .mem-dossier.on~.mem-legend,.mem.narrow .mem-legend:has(~.mem-dossier.on){opacity:0}.mem-hud,.mem-legend{transition:opacity .4s}
#memspark{position:fixed;z-index:9999;pointer-events:none;transform:translate(-50%,-100%);text-align:center;padding:8px 16px;border-radius:12px;background:var(--hp-plate);border:.5px solid var(--hp-line);
  font:600 11px/1.3 var(--hp-font);letter-spacing:.18em;color:rgba(var(--c2-rgb),1);opacity:0;transition:opacity .6s,transform 2.6s ease-out;white-space:nowrap}
#memspark.on{opacity:1;transform:translate(-50%,calc(-100% - 14px))}
#memspark span{display:block;margin-top:4px;font:500 15px/1.3 var(--hp-font);letter-spacing:0;color:var(--hp-hi);max-width:70vw;overflow:hidden;text-overflow:ellipsis}
@media(prefers-reduced-motion:reduce){.mem-dossier li{animation:none}#memspark{transition:opacity .3s}}`;
  document.head.append(css);

  let current = null; // the open panel's controller

  /* ---------- the hologram panel ---------- */
  UI.registerPanel('memory', async (b, d, h) => {
    b.innerHTML = `<div class="mem"><canvas></canvas><div class="mem-hud"></div><div class="mem-legend"></div><div class="mem-dossier" role="region" aria-live="polite"></div></div>`;
    const root = b.firstChild, cv = root.querySelector('canvas'), ctx = cv.getContext('2d');
    const hud = root.querySelector('.mem-hud'), legend = root.querySelector('.mem-legend'), dos = root.querySelector('.mem-dossier');
    let data = d.graph || null;
    if (!data) {
      if (!tok()) { root.insertAdjacentHTML('beforeend', `<div class="mem-empty"><div><b>MEMORY OFFLINE</b>Long-term memory lives on your Jarvis server. Add the server token in settings.</div></div>`); return }
      try { const r = await api('people'); if (!r.ok) throw new Error('HTTP ' + r.status); data = await r.json(); if (!Array.isArray(data?.nodes)) data = { nodes: [], groups: [] } }
      catch (e) { root.insertAdjacentHTML('beforeend', `<div class="mem-empty"><div><b>MEMORY UNREACHABLE</b>${esc(e.message)}</div></div>`); return }
    }

    let W = 0, H = 0, dpr = 1, nodes = [], byId = {}, links = [], hidden = new Set(), sel = null, hover = null;
    const cam = { yaw: 0.4, pitch: -0.32, zoom: 1, ty: 0.4, tp: -0.32, tz: 1, spin: !reduced };
    const stars = Array.from({ length: 140 }, () => ({ x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: Math.random(), p: Math.random() * 6 }));

    function build(g) {
      const prev = Object.fromEntries(nodes.map(n => [n.id, n]));
      nodes = []; byId = {}; links = [];
      const me = g.nodes.find(n => n.id === 'me') || { id: 'me', name: 'You', kind: 'preference', facts: [] };
      const add = n => { nodes.push(n); byId[n.id] = n; return n };
      add({ ...me, hub: 'core', x: 0, y: 0, z: 0, r: 15, col: '#ffffff' });
      const groups = [...new Set([...(g.groups || []), ...g.nodes.filter(n => n.id !== 'me').map(n => n.group || 'Personal')])];
      const order = ['Steel and Sap', 'Bylo', 'Personal']; groups.sort((a, b) => ((order.indexOf(a) + 1) || 9) - ((order.indexOf(b) + 1) || 9));
      groups.forEach((gname, gi) => {
        const a = gi / groups.length * Math.PI * 2 + 0.3, R = 210;
        const hub = add({ id: 'g:' + gname, name: gname, hub: 'group', x: Math.cos(a) * R, y: Math.sin(gi * 2.1) * 40, z: Math.sin(a) * R, r: 10, col: gcol(gname), facts: [] });
        links.push({ a: 'me', b: hub.id, kind: 'core' });
        const members = g.nodes.filter(n => n.id !== 'me' && (n.group || 'Personal') === gname);
        const shell = 85 + Math.sqrt(members.length) * 34;
        members.forEach((m, i) => { // fibonacci sphere around the hub
          const k = members.length, yy = k === 1 ? 0 : 1 - (i / (k - 1)) * 2, rad = Math.sqrt(1 - yy * yy), th = i * 2.39996;
          const weight = Math.min(1, (m.facts.length + (m.mentions || 0)) / 12);
          add({ ...m, x: hub.x + Math.cos(th) * rad * shell, y: hub.y + yy * shell * 0.8, z: hub.z + Math.sin(th) * rad * shell, r: 4.5 + weight * 6, col: (KIND[m.kind] || KIND.other)[0], born: prev[m.id] ? 0 : performance.now() });
          links.push({ a: hub.id, b: m.id, kind: 'group' });
        });
      });
      for (const l of g.links || []) if (byId[l.a] && byId[l.b]) links.push({ ...l, kind: 'rel', ph: Math.random() });
      counts = {}; for (const n of g.nodes) if (n.id !== 'me') counts[n.kind] = (counts[n.kind] || 0) + 1;
      const people = g.nodes.filter(n => n.id !== 'me').length, factsN = g.nodes.reduce((s, n) => s + n.facts.length, 0), today = g.nodes.reduce((s, n) => s + n.facts.filter(f => f.at && Date.now() - Date.parse(f.at) < 864e5).length, 0);
      hud.innerHTML = `<span><b>${people}</b>REMEMBERED</span><span><b>${factsN}</b>FACTS</span><span><b>${groups.length}</b>WORLDS</span>${today ? `<span class="today"><b>${today}</b>LEARNED TODAY</span>` : ''}`;
      drawLegend();
      if (!people) root.querySelector('.mem-empty') || root.insertAdjacentHTML('beforeend', `<div class="mem-empty"><div><b>NOBODY YET</b>Tell me about the people in your life: "my accountant is Priya", "Dave supplies our box section".</div></div>`);
      else root.querySelector('.mem-empty')?.remove();
    }

    let counts = {};
    function drawLegend() { legend.innerHTML = Object.keys(counts).sort().map(k => `<span class="${hidden.has(k) ? 'off' : ''}" style="--k:${(KIND[k] || KIND.other)[0]}"><i></i>${(KIND[k] || KIND.other)[1]}<em>${counts[k]}</em></span>`).join('') }
    function project(n) {
      const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
      let x = n.x * cy - n.z * sy, z = n.x * sy + n.z * cy, y = n.y;
      const y2 = y * cp - z * sp; z = y * sp + z * cp; y = y2;
      const f = 620 / Math.max(120, 620 + z) * cam.zoom * (W < 620 ? Math.min(W * 1.1, Z.h * 0.95) : Math.min(Z.w * 0.66, Z.h * 1.15)) / 520;
      return { sx: Z.cx + x * f, sy: Z.cy + y * f, s: f, z };
    }
    // free area for the constellation (between the HUD, the legend and an open dossier) and the zones labels avoid
    const Z = { cx: 0, cy: 0, h: 1, w: 1, list: [], plate: 'rgba(3,13,26,.86)', t: 0 };
    function zones() {
      // layout boxes, not getBoundingClientRect: the window scales in with a transform while it opens
      const rel = e => [e.offsetLeft, e.offsetTop, e.offsetWidth, e.offsetHeight];
      const narrow = root.classList.contains('narrow'), dOn = dos.classList.contains('on');
      const hb = rel(hud), lb = rel(legend), db = dOn ? rel(dos) : null, legOn = getComputedStyle(legend).opacity > .1;
      const top = hb[1] + hb[3] + 8, bottom = narrow && db ? db[1] - 8 : lb[1] - 8;
      const right = !narrow && db ? db[0] - 12 : W;
      Z.tx = right / 2; Z.ty = (top + bottom) / 2; Z.th = Math.max(120, bottom - top); Z.tw = right;
      if (!Z.ready) { Z.ready = 1; Z.cx = Z.tx; Z.cy = Z.ty; Z.h = Z.th; Z.w = Z.tw }
      Z.list = [hb, ...(legOn ? [lb] : []), ...(db ? [db] : [])];
      Z.plate = getComputedStyle(document.documentElement).getPropertyValue('--hp-plate').trim() || Z.plate;
    }

    function resize() { dpr = Math.min(2, devicePixelRatio || 1); W = root.clientWidth; H = root.clientHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); root.classList.toggle('narrow', W < 620); Z.t = 0 }
    const ro = new ResizeObserver(resize); ro.observe(root); resize();

    function visible(n) { return n.hub || !hidden.has(n.kind) }
    let raf = 0, t0 = performance.now();
    function frame(now) {
      raf = requestAnimationFrame(frame);
      const t = (now - t0) / 1000;
      if (now - Z.t > 250) { Z.t = now; zones() }
      Z.cx += (Z.tx - Z.cx) * 0.08; Z.cy += (Z.ty - Z.cy) * 0.08; Z.h += (Z.th - Z.h) * 0.08; Z.w += (Z.tw - Z.w) * 0.08;
      if (cam.spin && !drag) cam.ty += 0.0016;
      cam.yaw += (cam.ty - cam.yaw) * 0.08; cam.pitch += (cam.tp - cam.pitch) * 0.08; cam.zoom += (cam.tz - cam.zoom) * 0.08;
      ctx.clearRect(0, 0, W, H);
      // drifting star dust
      for (const s of stars) { const a = 0.15 + 0.35 * (0.5 + 0.5 * Math.sin(t * 0.8 + s.p)); ctx.fillStyle = `rgba(255,220,225,${a * s.z})`; ctx.fillRect((s.x * 0.5 + 0.5) * W + Math.sin(t * 0.05 + s.p) * 8, (s.y * 0.5 + 0.5) * H, 1.2, 1.2) }
      for (const n of nodes) n.p = project(n);
      const focusSet = sel ? new Set([sel.id, ...links.filter(l => l.a === sel.id || l.b === sel.id).flatMap(l => [l.a, l.b])]) : null;
      // links
      for (const l of links) {
        const A = byId[l.a], B = byId[l.b]; if (!A || !B || !visible(A) || !visible(B)) continue;
        const lit = focusSet && focusSet.has(A.id) && focusSet.has(B.id), dim = focusSet && !lit;
        const col = l.kind === 'rel' ? '#ffffff' : (l.kind === 'core' ? B.col : A.col);
        const depth = Math.max(0.25, Math.min(1, 1 - (A.p.z + B.p.z) / 900));
        ctx.lineWidth = l.kind === 'core' ? 0.9 : l.kind === 'rel' ? 0.8 : 0.5;
        ctx.strokeStyle = rgba(col, (dim ? 0.05 : lit ? 0.75 : l.kind === 'rel' ? 0.35 : 0.22) * depth);
        ctx.beginPath();
        if (l.kind === 'rel') { const mx = (A.p.sx + B.p.sx) / 2, my = (A.p.sy + B.p.sy) / 2 - 40 * A.p.s; ctx.moveTo(A.p.sx, A.p.sy); ctx.quadraticCurveTo(mx, my, B.p.sx, B.p.sy) }
        else { ctx.moveTo(A.p.sx, A.p.sy); ctx.lineTo(B.p.sx, B.p.sy) }
        ctx.stroke();
        // data pulses travelling along the line
        if (!reduced && !dim) {
          const k = ((t * (l.kind === 'core' ? 0.25 : 0.4) + (l.ph ?? (A.x + B.z) * 0.001)) % 1 + 1) % 1;
          let px, py;
          if (l.kind === 'rel') { const mx = (A.p.sx + B.p.sx) / 2, my = (A.p.sy + B.p.sy) / 2 - 40 * A.p.s; px = (1 - k) ** 2 * A.p.sx + 2 * (1 - k) * k * mx + k * k * B.p.sx; py = (1 - k) ** 2 * A.p.sy + 2 * (1 - k) * k * my + k * k * B.p.sy }
          else { px = A.p.sx + (B.p.sx - A.p.sx) * k; py = A.p.sy + (B.p.sy - A.p.sy) * k }
          ctx.fillStyle = rgba(col, 0.9 * depth); ctx.beginPath(); ctx.arc(px, py, l.kind === 'core' ? 2.2 : 1.5, 0, 7); ctx.fill();
        }
      }
      // nodes, back to front, then labels with simple collision avoidance
      const order = nodes.filter(visible).sort((a, b) => b.p.z - a.p.z);
      const boxes = [];
      for (const n of order) {
        const { sx, sy, s, z } = n.p;
        const dim = focusSet && !focusSet.has(n.id);
        const grow = n.born ? Math.max(0.05, Math.min(1, (now - n.born) / 900)) : 1;
        const r = n.r * s * grow * (n === hover ? 1.35 : 1) * (n === sel ? 1.5 : 1);
        const depth = Math.max(0.3, Math.min(1, 1 - z / 700));
        const a = (dim ? 0.18 : 1) * depth;
        const breathe = reduced ? 1 : 1 + 0.12 * Math.sin(t * 2 + n.x);
        const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 3.2 * breathe);
        g.addColorStop(0, rgba(n.col, 0.95 * a)); g.addColorStop(0.28, rgba(n.col, 0.4 * a)); g.addColorStop(1, rgba(n.col, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, r * 3.2 * breathe, 0, 7); ctx.fill();
        ctx.fillStyle = rgba('#ffffff', 0.9 * a); ctx.beginPath(); ctx.arc(sx, sy, Math.max(1.5, r * 0.45), 0, 7); ctx.fill();
        if (n.hub === 'core' || n.hub === 'group') { // slow orbiting ring on hubs
          ctx.strokeStyle = rgba(n.col, 0.45 * a); ctx.lineWidth = 1; ctx.beginPath(); ctx.lineWidth = 0.6; ctx.ellipse(sx, sy, r * 2.4, r * 0.9, reduced ? 0.3 : t * 0.4, 0, 7); ctx.stroke();
        }
        if (!n.hub && fresh(n.last) && !reduced) { // recently mentioned: sonar ping
          const k = ((t * 0.6 + n.z * 0.01) % 1 + 1) % 1; ctx.strokeStyle = rgba(n.col, (1 - k) * 0.7 * a); ctx.lineWidth = 0.7; ctx.beginPath(); ctx.arc(sx, sy, r * (1.5 + k * 4), 0, 7); ctx.stroke();
        }
        n.hit = { sx, sy, r: Math.max(14, r * 2) };
      }
      // labels on small dark plates so they read over the glow; hubs and the selection win, then front to back.
      // Nothing is drawn under the HUD, the legend or the open dossier.
      const zl = Z.list, lab = [...order].reverse();
      lab.sort((p, q) => (q.hub || q === sel || q === hover ? 1 : 0) - (p.hub || p === sel || p === hover ? 1 : 0));
      for (const n of lab) {
        if (nodes.length < 2) break;
        if (focusSet && !focusSet.has(n.id) && !n.hub) continue;
        const { sx, sy, s, z } = n.p;
        const fs = Math.round((n.hub === 'core' ? 14 : n.hub ? 12.5 : 14) * Math.max(0.95, Math.min(W < 620 ? 1.05 : 1.2, s)));
        const label = n.hub ? (n.name || 'You').toUpperCase() : n.name;
        const kind = n.hub ? '' : (KIND[n.kind] || KIND.other)[1] + (n.facts.length ? ' · ' + n.facts.length : '');
        const fk = 11;
        ctx.font = `${n.hub ? '600' : '500'} ${fs}px ${FONT}`; if (n.hub) ctx.letterSpacing = '1.5px';
        const w = ctx.measureText(label).width; ctx.letterSpacing = '0px';
        ctx.font = `600 ${fk}px ${FONT}`; const wk = kind ? ctx.measureText(kind).width : 0;
        const bw = Math.max(w, wk) + 14, bh = fs + 10 + (kind ? fk + 4 : 0);
        const m = Math.max(8, W * 0.035), bx = Math.max(m, Math.min(W - bw - m, sx - bw / 2)), by = sy - n.r * s * 2.2 - bh - 2;
        const box = [bx, by, bw, bh];
        const hit = o => box[0] < o[0] + o[2] && o[0] < box[0] + box[2] && box[1] < o[1] + o[3] && o[1] < box[1] + box[3];
        if (zl.some(hit) || by < 0) continue;
        if (boxes.some(hit)) continue;
        boxes.push(box);
        const a = Math.max(0.55, Math.min(1, 1.15 - z / 700)) * (focusSet && !focusSet.has(n.id) ? 0.6 : 1);
        ctx.globalAlpha = a * 0.92; ctx.fillStyle = Z.plate; ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 7); ctx.fill();
        ctx.globalAlpha = a * (n === sel ? 0.9 : 0.4); ctx.strokeStyle = n.col; ctx.lineWidth = 0.6; ctx.stroke();
        ctx.globalAlpha = a; ctx.textBaseline = 'alphabetic';
        ctx.font = `${n.hub ? '600' : '500'} ${fs}px ${FONT}`; if (n.hub) ctx.letterSpacing = '1.5px';
        ctx.fillStyle = '#fff'; ctx.fillText(label, bx + (bw - w) / 2, by + 5 + fs * 0.88); ctx.letterSpacing = '0px';
        if (kind) { ctx.font = `600 ${fk}px ${FONT}`; ctx.fillStyle = rgba(n.col, 1); ctx.fillText(kind, bx + (bw - wk) / 2, by + 5 + fs + 3 + fk * 0.9) }
        ctx.globalAlpha = 1;
      }
    }
    raf = requestAnimationFrame(frame);

    /* dossier */
    function open(n) {
      sel = n; cam.spin = false;
      if (!n) { dos.classList.remove('on'); cam.tz = 1; cam.spin = !reduced; return }
      // turn the constellation so this node faces you, and lean in
      cam.ty = Math.atan2(n.x, n.z) + Math.PI; while (cam.ty - cam.yaw > Math.PI) cam.ty -= Math.PI * 2; while (cam.yaw - cam.ty > Math.PI) cam.ty += Math.PI * 2;
      cam.tz = n.hub ? 1.15 : 1.45;
      const k = n.col;
      const rel = links.filter(l => l.kind === 'rel' && (l.a === n.id || l.b === n.id)).map(l => byId[l.a === n.id ? l.b : l.a]).filter(Boolean);
      const members = n.hub === 'group' ? nodes.filter(m => !m.hub && (m.group || 'Personal') === n.name) : [];
      const tag = n.hub === 'core' ? 'YOU' : n.hub ? 'WORLD' : `${(KIND[n.kind] || KIND.other)[1]}${n.group ? ' · ' + n.group.toUpperCase() : ''}`;
      dos.style.setProperty('--k', k);
      dos.innerHTML = `<small><i></i>${esc(tag)}</small><h2>${esc(n.hub === 'core' ? 'What I know about you' : n.name)}</h2>
        ${n.aliases?.length ? `<div class="aka">also ${esc(n.aliases.join(', '))}</div>` : ''}
        ${n.hub ? '' : `<div class="meta">${n.mentions ? `mentioned ${n.mentions}× · ` : ''}last ${esc(ago(n.last))}</div>`}
        ${n.facts?.length ? `<ul>${n.facts.slice().reverse().map((f, i) => `<li style="--i:${i}">${esc(f.text)}<em>${f.at ? esc(ago(f.at)) + (f.source === 'learned' ? ' · picked up in conversation' : '') : 'saved earlier'}</em></li>`).join('')}</ul>` : n.hub ? '' : '<div class="meta">No details yet.</div>'}
        ${members.length ? `<h4>${members.length} HERE</h4><div class="links">${members.map(m => esc(m.name)).join(' · ')}</div>` : ''}
        ${rel.length ? `<h4>CONNECTED TO</h4><div class="links">${rel.map(m => esc(m.name)).join(' · ')}</div>` : ''}`;
      dos.classList.add('on');
    }

    /* interaction: drag to rotate, wheel/pinch to zoom, tap to select */
    let drag = null, pinch = 0;
    const pick = (x, y) => { let best = null, bd = 1e9; for (const n of nodes) { if (!n.hit || !visible(n)) continue; const dd = Math.hypot(n.hit.sx - x, n.hit.sy - y); if (dd < n.hit.r && dd < bd) { bd = dd; best = n } } return best };
    const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] };
    const pts = new Map();
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, pos(e)); if (pts.size === 1) { const [x, y] = pos(e); drag = { x, y, yaw: cam.ty, pitch: cam.tp, moved: false } } else { drag = null; const [a, b2] = [...pts.values()]; pinch = Math.hypot(a[0] - b2[0], a[1] - b2[1]) } });
    cv.addEventListener('pointermove', e => {
      const [x, y] = pos(e);
      if (pts.has(e.pointerId)) pts.set(e.pointerId, [x, y]);
      if (pts.size === 2 && pinch) { const [a, b2] = [...pts.values()]; const d2 = Math.hypot(a[0] - b2[0], a[1] - b2[1]); cam.tz = Math.max(0.5, Math.min(3, cam.tz * d2 / pinch)); pinch = d2; return }
      if (drag) { const dx = x - drag.x, dy = y - drag.y; if (Math.abs(dx) + Math.abs(dy) > 5) drag.moved = true; cam.ty = drag.yaw + dx * 0.006; cam.tp = Math.max(-1.2, Math.min(1.2, drag.pitch + dy * 0.004)); cam.spin = false }
      else { hover = pick(x, y); cv.style.cursor = hover ? 'pointer' : '' }
    });
    const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = 0; if (drag && !drag.moved) { const [x, y] = pos(e); const n = pick(x, y); open(n && n !== sel ? n : null) } drag = null };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', e => { e.preventDefault(); cam.tz = Math.max(0.5, Math.min(3, cam.tz * (e.deltaY > 0 ? 0.9 : 1.1))) }, { passive: false });
    root.tabIndex = 0;
    root.addEventListener('keydown', e => { if (e.key === 'Escape') open(null); if (e.key === 'ArrowLeft') cam.ty -= 0.3; if (e.key === 'ArrowRight') cam.ty += 0.3 });

    async function refresh(keepId) {
      try { const r = await api('people'); const g = r.ok ? await r.json() : null; if (Array.isArray(g?.nodes)) { build(g); const n = keepId && byId[keepId]; if (n) open(n); else if (sel) open(byId[sel.id] || null) } } catch {}
    }
    function focus(q) {
      if (!q) return open(null);
      const s = String(q).toLowerCase();
      const n = byId[q] || nodes.find(x => x.name?.toLowerCase() === s) || nodes.find(x => (x.aliases || []).some(a => a.toLowerCase() === s)) || nodes.find(x => x.name?.toLowerCase().includes(s));
      if (n) open(n);
      return n;
    }
    function flash(ids) { for (const id of ids) { const n = byId[id]; if (n) { n.last = new Date().toISOString(); n.born = performance.now() } } }

    build(data);
    // Everything here can be done by voice (see the intents below); touch is optional.
    function filter(kinds) { hidden = new Set(kinds ? Object.keys(KIND).filter(k => !kinds.includes(k)) : []); drawLegend(); open(null) }
    function zoom(f) { cam.tz = Math.max(0.5, Math.min(3, cam.tz * f)) }
    function turn(a) { cam.spin = false; cam.ty += a }
    current = { focus, refresh, flash, filter, zoom, turn, spin: on => { cam.spin = on && !reduced }, back: () => { filter(null); cam.tz = 1 }, id: h.id };
    if (d.focus) setTimeout(() => focus(d.focus), 400);
    h.cleanup.push(() => { cancelAnimationFrame(raf); ro.disconnect(); if (current?.id === h.id) current = null });
  });

  function show(focus = '') {
    if (current) { current.refresh(); if (focus) setTimeout(() => current?.focus(focus), 300); UI.focus?.(current.id); return }
    UI.open({ type: 'memory', id: 'memory', kind: 'memory', title: 'Memory', size: 'focus', focus });
  }
  window.JarvisMemory = { show };

  /* ---------- memory spark above the orb ---------- */
  const spark = document.createElement('div'); spark.id = 'memspark'; spark.setAttribute('aria-hidden', 'true'); document.body.append(spark);
  let sparkT;
  function sparkle(head, line) {
    const o = document.querySelector('#orbwrap canvas, #orbwrap'); const r = o?.getBoundingClientRect();
    if (!r || !r.width) return;
    spark.style.left = (r.left + r.width / 2) + 'px'; spark.style.top = Math.max(40, r.top + r.height * 0.12) + 'px';
    spark.innerHTML = `◈ ${esc(head)}${line ? `<span>${esc(line)}</span>` : ''}`;
    spark.classList.remove('on'); void spark.offsetWidth; spark.classList.add('on');
    clearTimeout(sparkT); sparkT = setTimeout(() => spark.classList.remove('on'), 3800);
  }
  addEventListener('jarvis:recall', e => {
    const it = e.detail.items || []; if (!it.length) return;
    sparkle('RECALLED', it.map(x => x.name).join(' · '));
    current?.flash(it.map(x => x.id));
  });
  addEventListener('jarvis:learned', e => {
    const it = e.detail.items || []; if (!it.length) return;
    sparkle('REMEMBERED', it.map(x => x.name).join(' · '));
    current?.refresh();
  });


  // Hands-free control of the open hologram. Without it open, the words go to the brain as normal.
  const KINDWORD = { suppliers: ['supplier'], customers: ['customer'], clients: ['customer'], family: ['family'], friends: ['friend'], team: ['staff'], staff: ['staff'], companies: ['company'], places: ['place'], people: ['person', 'family', 'friend', 'staff', 'customer', 'supplier'] };
  const passOn = m => window.brain?.ready() ? window.brain.ask(m[0]) : say('The memory hologram is not open.');
  J.addIntent(/^(?:show|just show|only show|filter(?: to)?)(?: me)?(?: my| the| only| just)* (suppliers|customers|clients|family|friends|team|staff|companies|places)(?: only)?$/, m => {
    if (!current) { show(''); setTimeout(() => current?.filter(KINDWORD[m[1]]), 700) } else current.filter(KINDWORD[m[1]]);
    return say(`Your ${m[1]}.`);
  });
  J.addIntent(/^(?:show|open)(?: me)?(?: the| my)? (steel and sap|steel & sap|bylo|personal|personal life) (?:people|memory|contacts|network|world)$/, m => {
    const g = /steel/.test(m[1]) ? 'Steel and Sap' : /bylo/.test(m[1]) ? 'Bylo' : 'Personal';
    show('g:' + g); return say(`${g}, as I know it.`);
  });
  J.addIntent(/^(?:show everyone|show everything|show all(?: of them)?|reset (?:the )?(?:view|memory))$/, m => { if (!current) return passOn(m); current.back(); return say('Everyone.') });
  J.addIntent(/^zoom (in|out)(?: a bit| more)?$/, m => { if (!current) return passOn(m); current.zoom(m[1] === 'in' ? 1.35 : 0.75); return say(m[1] === 'in' ? 'Closer.' : 'Pulling back.') });
  J.addIntent(/^(?:turn|rotate|spin) (left|right|around)$/, m => { if (!current) return passOn(m); current.turn(m[1] === 'left' ? -0.8 : m[1] === 'right' ? 0.8 : Math.PI); return say('Turning.') });
  J.addIntent(/^(stop|start|keep) (?:spinning|rotating|turning)$/, m => { if (!current) return passOn(m); current.spin(m[1] !== 'stop'); return say(m[1] === 'stop' ? 'Holding still.' : 'Rotating.') });
  J.addIntent(/^who(?:'s| is) connected to (.+)$/, m => { show(m[1].replace(/^(?:my |our |the )/, '')); return say(`Here's who links to ${m[1]}.`) });

  /* ---------- voice commands (instant, no model needed) ---------- */
  J.addIntent(/^(?:show|open)(?: me)?(?: your| my| the)? (?:memory|memories|memory bank|contacts|people|network)$|^who do you know$|^what do you remember$/, () => {
    show(''); return say(tok() ? 'Here is everyone I remember.' : 'My long-term memory lives on your Jarvis server. Add the token in settings.');
  });
  J.addIntent(/^what do you (?:know|remember) about me$/, async () => {
    show('me'); return say('Here is what I know about you.');
  });
  J.addIntent(/^(?:what do you (?:know|remember) about|what have you got on|show me what you know about|open (?:the |your )?(?:file|dossier) on) (.+?)$/, async m => {
    const q = m[1].replace(/^(?:my |our |the )/, '');
    if (tok()) {
      try {
        const r = await api('people?q=' + encodeURIComponent(q)); const j = r.ok ? await r.json() : {};
        const e = j.exact || j.results?.[0];
        if (e) {
          show(e.id);
          const top = e.facts.slice(-3).reverse().map(f => f.text.replace(/\.$/, '')).join('. ');
          return say(top ? `${e.name}. ${top}.` : `I know of ${e.name}, but nothing more yet.`);
        }
      } catch {}
    }
    return window.brain?.ready() ? window.brain.ask(m[0]) : say(`I don't have anything on ${q} yet. Tell me and I'll remember.`);
  });
})();
