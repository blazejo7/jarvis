// Gate designer: "design a pair of 3.6 by 1.8 metre driveway gates with spear tops in anthracite".
// Jarvis builds the gate as a 3D hologram (posts rise, frame draws in, bars drop into place), swings it
// open, labels every part and prices it like a Steel and Sap quote. Follow-ups change the live design:
// "make it sliding", "add ball tops", "in white", "with automation", "make it 4 metres", "open the gates",
// "show it for real" (powder-coat colours) and "hologram view". Rates: "set labour rate to 45".
// The model and pricing live in skills/gate/model.js (shared with tests).
(() => {
  const J = window.J, UI = window.JarvisUI; if (!J || !UI) return;
  const { esc, say } = J;
  const BASE = document.currentScript?.src || location.href;
  const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.min.js';
  let M = null, T = null, cur = null;
  const load = async () => { M = M || await import(new URL('gate/model.js', BASE).href); T = T || await import(THREE_URL) };
  const rates = () => { try { return JSON.parse(localStorage.getItem('jarvis.gateRates')) || {} } catch { return {} } };
  const gbp = n => '£' + Math.round(n).toLocaleString('en-GB');
  const m2 = mm => (mm / 1000).toFixed(2).replace(/\.?0+$/, '');

  const css = document.createElement('style');
  css.textContent = `
.gz{position:absolute;inset:0;overflow:hidden;--gq:min(400px,36%);font-family:var(--hp-font)}
.gz-3d{position:absolute;inset:0}
.gz-3d canvas{display:block;width:100%!important;height:100%!important;cursor:grab}
.gz-3d canvas:active{cursor:grabbing}
.gz-tags{position:absolute;inset:0;pointer-events:none}
.gz-tag{position:absolute;left:0;top:0;transform:translate(-50%,-100%);display:flex;flex-direction:column;align-items:center;opacity:0;transition:opacity .6s}
.gz-tag.on{opacity:1}
.gz-tag span{display:block;padding:5px 9px 6px;text-align:center;background:var(--hp-plate);border:.5px solid var(--hp-line);border-radius:8px;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}
.gz-tag b{display:block;font:600 12px/1.25 var(--hp-font);letter-spacing:.08em;color:var(--hp-hi);white-space:nowrap}
.gz-tag small{display:block;font:500 12px/1.3 var(--hp-font);color:var(--hp-dim);white-space:nowrap}
.gz-tag i{width:1px;height:20px;background:linear-gradient(rgba(var(--c2-rgb),.9),transparent)}
.gz-tag.dim{transform:translate(-50%,-50%)}.gz-tag.dim i{display:none}
.gz-tag.dim b{font-size:14px;letter-spacing:.02em;font-variant-numeric:tabular-nums}
.gz-q{position:absolute;right:0;top:0;bottom:0;width:var(--gq);padding:24px 26px 20px;box-sizing:border-box;overflow-y:auto;scrollbar-width:none;display:flex;flex-direction:column;
  background:var(--hp-plate);border-left:.5px solid var(--hp-line);font:400 14px/1.4 var(--hp-font);color:var(--hp-ink)}
.gz-q>*{flex:none}
.gz-head{margin:0 0 16px}
.gz-head .hp-kicker{display:block;margin-bottom:6px}
.gz-head p{margin:0;font:400 15px/1.45 var(--hp-font);color:var(--hp-ink)}
.gz-sum{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;padding:4px 0 14px;border-bottom:.5px solid var(--hp-line);margin-bottom:12px}
.gz-total{font:300 clamp(36px,4.2cqw,50px)/1 var(--hp-font);letter-spacing:-.01em;color:var(--hp-hi);font-variant-numeric:tabular-nums}
.gz-total small{display:block;margin-top:8px;font:600 11px/1 var(--hp-font);letter-spacing:.16em;color:var(--hp-dim)}
.gz-facts{text-align:right;font:500 12.5px/1.55 var(--hp-font);color:var(--hp-dim);white-space:nowrap}
.gz-facts b{font-weight:600;color:var(--hp-ink)}
.gz-q h4{margin:6px 0 4px;font:600 11px/1.3 var(--hp-font);text-transform:uppercase;letter-spacing:.16em;color:var(--hp-dim)}
.gz-row{display:flex;justify-content:space-between;align-items:baseline;gap:10px;padding:7px 0;border-bottom:.5px solid rgba(var(--c-rgb),.16);opacity:0;transform:translateX(14px);animation:gzIn .5s forwards;font:400 15px/1.35 var(--hp-font);color:var(--hp-ink)}
.gz-row span{display:flex;align-items:center;min-width:0}
.gz-row span i{flex:none;width:8px;height:8px;border-radius:2px;margin-right:10px}
.gz-row em{font:500 15px/1.35 var(--hp-font);font-style:normal;color:var(--hp-hi);font-variant-numeric:tabular-nums}
.gz-row.sub{border-bottom:0;padding:5px 0;font-size:14px;color:var(--hp-dim)}.gz-row.sub em{font-size:14px;color:var(--hp-ink)}
.gz-bar{height:2px;display:flex;margin:6px 0 14px;border-radius:2px;overflow:hidden}
.gz-bar i{display:block;height:100%;transform-origin:left;animation:gzGrow 1.1s both}
.gz-note{font:500 12.5px/1.5 var(--hp-font);color:var(--hp-dim);margin:12px 0 0}
.gz-bom{margin:2px 0 0;padding:0;list-style:none;font:400 13.5px/1.4 var(--hp-font);color:var(--hp-ink)}
.gz-bom li{display:flex;justify-content:space-between;gap:12px;padding:4px 0}.gz-bom li span:first-child{flex:1;min-width:0}.gz-bom li span:last-child{flex:none;color:var(--hp-dim);white-space:nowrap;font-variant-numeric:tabular-nums}
.gz-say{margin-top:14px;padding-top:12px;border-top:.5px solid rgba(var(--c-rgb),.16);font:400 13px/1.6 var(--hp-font);color:var(--hp-dim)}
.gz-say b{font-weight:500;color:var(--hp-ink)}
.gz-scan{position:absolute;left:0;right:var(--gq);height:1px;bottom:0;background:linear-gradient(90deg,transparent,rgba(var(--c2-rgb),.9),transparent);box-shadow:0 0 14px rgba(var(--c-rgb),.8);pointer-events:none;animation:gzScan 2.6s ease-in-out forwards}
@keyframes gzIn{to{opacity:1;transform:none}}
@keyframes gzGrow{from{transform:scaleX(0)}}
@keyframes gzScan{0%{bottom:4%;opacity:0}10%{opacity:1}90%{opacity:1}100%{bottom:92%;opacity:0}}
.gz.narrow{--gq:100%}
.gz.narrow .gz-3d,.gz.narrow .gz-tags{bottom:50%}
.gz.narrow .gz-q{top:50%;width:100%;padding:16px 18px 18px;border-left:0;border-top:.5px solid var(--hp-line);border-radius:14px 14px 0 0}
.gz.narrow .gz-head{margin-bottom:10px}
.gz.narrow .gz-total{font-size:38px}
.gz.narrow .gz-scan{right:0}
.gz.narrow .gz-tag span{padding:4px 7px 5px}
.gz.narrow .gz-tag b{font-size:11px;letter-spacing:.04em}.gz.narrow .gz-tag small{font-size:11px}.gz.narrow .gz-tag.dim b{font-size:13px}
@media(prefers-reduced-motion:reduce){.gz-row,.gz-bar i{animation:none;opacity:1;transform:none}.gz-scan{display:none}}`;
  document.head.append(css);

  /* ---------- hologram shader ---------- */
  const HOLO_V = `varying vec3 vN;varying vec3 vV;varying vec3 vW;
void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}`;
  const HOLO_F = `uniform vec3 uC;uniform vec3 uC2;uniform float uT;uniform float uA;uniform float uSweep;varying vec3 vN;varying vec3 vV;varying vec3 vW;
void main(){float f=pow(1.-abs(dot(normalize(vN),vV)),2.2);
float scan=.5+.5*sin(vW.y*90.-uT*5.);
float band=smoothstep(.18,0.,abs(vW.y-uSweep));
float flick=.94+.06*sin(uT*37.+vW.x*3.);
vec3 c=mix(uC,uC2,f*.8+band*.6);
float a=(.16+f*.75+scan*.07+band*.8)*uA*flick;
gl_FragColor=vec4(c*(1.+band*1.5),a);}`;
  const GROUND_F = `uniform vec3 uC;uniform float uT;varying vec3 vW;varying vec3 vN;varying vec3 vV;
void main(){vec2 p=vW.xz;float r=length(p);
float rings=smoothstep(.035,0.,abs(fract(r*2.)-.5)*2.-.92);
float ang=atan(p.y,p.x);float spokes=smoothstep(.02,0.,abs(fract(ang/6.2832*36.)-.5)*2.-.95)*step(.4,r);
float grid=max(rings*.6,spokes*.35);
float pulse=smoothstep(.05,0.,abs(r-mod(uT*1.2,9.)))*(1.-mod(uT*1.2,9.)/9.)*.45;
float fade=smoothstep(7.5,1.,r);
gl_FragColor=vec4(uC*(1.2+pulse*2.),(grid*.55+pulse*.7+.05*fade)*fade);}`;

  /* ---------- renderer ---------- */
  function scene3d(root, spec, built) {
    const THREE = T, box = root.querySelector('.gz-3d'), tagsEl = root.querySelector('.gz-tags');
    const cs = getComputedStyle(document.documentElement);
    const rgb = v => (cs.getPropertyValue(v).trim() || '214,18,46').split(',').map(x => +x / 255);
    const C = new THREE.Color(...rgb('--c-rgb')), C2 = new THREE.Color(...rgb('--c2-rgb'));
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.setClearColor(0, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    box.append(renderer.domElement);
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, 1, 0.05, 200);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x221111, 1.4));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(4, 8, 6); scene.add(sun);
    const rim = new THREE.DirectionalLight(0xff6070, 1.2); rim.position.set(-6, 3, -4); scene.add(rim);

    const U = { uC: { value: C }, uC2: { value: C2 }, uT: { value: 0 }, uA: { value: 1 }, uSweep: { value: -1 } };
    const holoMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: HOLO_V, fragmentShader: HOLO_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const edgeMat = new THREE.LineBasicMaterial({ color: C2, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false });
    const col = M.COLOURS[spec.colour]?.hex || '#141414';
    const real = {
      steel: new THREE.MeshStandardMaterial({ color: col, metalness: spec.colour === 'galvanised' ? .8 : .35, roughness: spec.colour === 'galvanised' ? .35 : .5 }),
      timber: new THREE.MeshStandardMaterial({ color: '#9b6a40', metalness: 0, roughness: .78 }),
      hw: new THREE.MeshStandardMaterial({ color: '#2a2a2a', metalness: .8, roughness: .3 }),
    };
    const mm = v => v / 1000;

    // ground: polar grid that fades out, with a pulse ring
    const ground = new THREE.Mesh(new THREE.CircleGeometry(8, 96), new THREE.ShaderMaterial({ uniforms: U, vertexShader: HOLO_V, fragmentShader: GROUND_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    ground.rotation.x = -Math.PI / 2; scene.add(ground);

    // parts
    const gate = new THREE.Group(); scene.add(gate);
    const pivots = [], meshes = [];
    const leafGroup = li => {
      if (pivots[li]) return pivots[li];
      const g = new THREE.Group(); g.userData.li = li;
      const leafParts = built.parts.filter(p => p.leaf === li && p.k !== 'motor');
      if (spec.type === 'sliding') g.userData.hx = 0;
      else { const xs = leafParts.filter(p => p.k === 'stile').map(p => p.p[0]); g.userData.hx = li === 0 ? Math.min(...xs) - built.frame.a / 2 : Math.max(...xs) + built.frame.a / 2 }
      g.position.x = mm(g.userData.hx); gate.add(g); return pivots[li] = g;
    };
    for (const p of built.parts) {
      let geo;
      if (p.g === 'box') geo = new THREE.BoxGeometry(mm(p.s[0]), mm(p.s[1]), mm(p.s[2]));
      else if (p.g === 'cyl') geo = new THREE.CylinderGeometry(mm(p.s[0] / 2), mm(p.s[0] / 2), mm(p.s[1]), 14);
      else if (p.g === 'cone') { geo = new THREE.ConeGeometry(mm(p.s[0] / 2), mm(p.s[1]), 4); geo.rotateY(Math.PI / 4) }
      else if (p.g === 'sphere') geo = new THREE.SphereGeometry(mm(p.s[0] / 2), 14, 10);
      else if (p.g === 'tube') geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.pts.map(q => new THREE.Vector3(mm(q[0]), mm(q[1]), mm(q[2])))), 48, mm(p.s[0] / 2), 4, false);
      if (p.rot === 'z' && p.k === 'wheel') geo.rotateX(Math.PI / 2);
      if (p.k === 'motor' && p.g === 'cyl') geo.rotateZ(Math.PI / 2);
      const mesh = new THREE.Mesh(geo, holoMat); mesh.userData.part = p;
      if (p.g !== 'tube' && p.g !== 'sphere') { const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), edgeMat); mesh.add(e) }
      const parent = p.leaf >= 0 && p.k !== 'motor' ? leafGroup(p.leaf) : gate;
      const off = parent === gate ? 0 : parent.userData.hx;
      if (p.g === 'tube') mesh.position.set(mm(-off), 0, 0); else mesh.position.set(mm(p.p[0] - off), mm(p.p[1]), mm(p.p[2]));
      mesh.userData.y = mesh.position.y; mesh.scale.setScalar(.0001);
      parent.add(mesh); meshes.push(mesh);
    }

    // dimension lines on the ground in front of the gate
    const dimMat = new THREE.LineBasicMaterial({ color: C2, transparent: true, opacity: .9 });
    const line = pts => { const g = new THREE.BufferGeometry().setFromPoints(pts.map(q => new THREE.Vector3(...q))); const l = new THREE.Line(g, dimMat); scene.add(l); return l };
    const Wm = mm(spec.W), Hm = mm(spec.H), zf = .45;
    line([[-Wm / 2, .01, zf], [Wm / 2, .01, zf]]); line([[-Wm / 2, .01, zf - .08], [-Wm / 2, .01, zf + .08]]); line([[Wm / 2, .01, zf - .08], [Wm / 2, .01, zf + .08]]);
    const xL = -Wm / 2 - mm(built.post.a) - .25; line([[xL, 0, 0], [xL, Hm, 0]]); line([[xL - .06, 0, 0], [xL + .06, 0, 0]]); line([[xL - .06, Hm, 0], [xL + .06, Hm, 0]]);
    // swing arcs or slide run-back, so you can see the space the gate needs
    const sweepMat = new THREE.LineDashedMaterial({ color: C, dashSize: .08, gapSize: .06, transparent: true, opacity: .8 });
    if (spec.type === 'sliding') {
      const lw = mm(built.leafW), x1 = Wm / 2 - lw, pts = [[x1 - lw, .01, -.12], [x1, .01, -.12], [x1, .01, .12], [x1 - lw, .01, .12], [x1 - lw, .01, -.12]].map(q => new THREE.Vector3(...q));
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), sweepMat); l.computeLineDistances(); scene.add(l);
    } else for (const g of pivots) {
      const r = mm(built.leafW), hx = mm(g.userData.hx), s = g.userData.li === 0 ? 1 : -1, pts = [];
      for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI / 2; pts.push(new THREE.Vector3(hx + s * r * Math.cos(a), .01, -r * Math.sin(a))) }
      pts.push(new THREE.Vector3(hx, .01, 0));
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), sweepMat); l.computeLineDistances(); scene.add(l);
    }

    // labels pinned to 3D points
    const fp = built.parts.filter(p => p.k === 'stile' && p.leaf === 0).sort((a, b) => b.p[0] - a.p[0])[0], inf = built.parts.filter(p => /^(bar|slat|board|wire)$/.test(p.k) && p.leaf === spec.leaves - 1), bp = inf[Math.floor(inf.length * .45)];
    const fins = built.parts.filter(p => p.k === 'finial' && p.leaf === 0), fin = fins[Math.floor(fins.length * .6)], mot = built.parts.find(p => p.k === 'motor'), pst = built.parts.find(p => p.k === 'post');
    const infillTxt = { bars: `${spec.barSize} mm bars @ ≤${spec.gap}`, slats: spec.infill === 'timber' ? '95 × 20 cedar slats' : '100 × 3 steel slats', boards: spec.infill === 'timber' ? '120 × 20 timber boards' : '150 × 3 steel boards', mesh: '50 × 50 weld mesh' }[spec.style];
    const tags = [
      { at: [0, 0, zf], cls: 'dim', t: `${m2(spec.W)} m`, s: 'OPENING', d: 1.2 },
      { at: [xL - .02, Hm / 2, 0], cls: 'dim', t: `${m2(spec.H)} m`, d: 1.3 },
      fp && { leaf: 1, at: [mm(fp.p[0]), mm(spec.H) * .72, 0], t: `${built.frame.a} × ${built.frame.a} FRAME`, s: `box section, ${built.frame.t} mm wall`, d: 1.6 },
      bp && { leaf: 1, at: [mm(bp.p[0]), bp.k === 'bar' ? Hm * .5 : mm(bp.p[1]), .02], t: infillTxt.toUpperCase(), d: 2.4 },
      fin && { leaf: 1, at: [mm(fin.p[0]), mm(fin.p[1]) + .06, 0], t: spec.finials === 'ball' ? 'BALL TOPS' : 'SPEAR TOPS', s: `${built.finials} cast finials`, d: 3.2 },
      mot && { at: [mm(mot.p[0]), mm(mot.p[1]) + .25, mm(mot.p[2])], t: 'AUTOMATION', s: spec.type === 'sliding' ? 'sliding motor + track' : 'ram kit, 2 remotes', d: 3.6 },
    ].filter(Boolean);
    tagsEl.innerHTML = tags.map(t => `<div class="gz-tag ${t.cls || ''}"><span><b>${esc(t.t)}</b>${t.s ? `<small>${esc(t.s)}</small>` : ''}</span><i></i></div>`).join('');
    const tagEls = [...tagsEl.children];

    // camera orbit: drag to turn, wheel or pinch to zoom, gentle sway when idle
    const target = new THREE.Vector3(0, Hm * .48, 0);
    let spinFull = false, theta = .38, phi = 1.32, dist = Math.max(Wm * (spec.type === 'sliding' ? 1.9 : 1.55), Hm * 2.3, 3.2), sway = true, drag = null;
    const cv = renderer.domElement;
    cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, t: theta, p: phi }; sway = false; cv.setPointerCapture(e.pointerId) });
    cv.addEventListener('pointermove', e => { if (!drag) return; theta = drag.t - (e.clientX - drag.x) * .008; phi = Math.max(.35, Math.min(1.55, drag.p - (e.clientY - drag.y) * .006)) });
    cv.addEventListener('pointerup', () => { drag = null });
    cv.addEventListener('wheel', e => { e.preventDefault(); dist = Math.max(1.5, Math.min(30, dist * (1 + Math.sign(e.deltaY) * .08))) }, { passive: false });

    // state
    let mode = 'holo', open = 0, openTo = 0, auto = true, t0 = performance.now(), raf = 0, last = t0;
    const setMode = m => { mode = m; for (const me of meshes) { const p = me.userData.part; me.material = m === 'holo' ? holoMat : real[p.mat] || real.steel; me.children[0] && (me.children[0].visible = m === 'holo') } ground.visible = true };
    // keep the gate centred in the space left of the quote column
    const size = () => { const r = { width: box.clientWidth, height: box.clientHeight }; if (!r.width || !r.height) return; /* layout size: the window scales in with a transform */ renderer.setSize(r.width, r.height, false); camera.aspect = r.width / r.height; const q = root.classList.contains('narrow') ? 0 : (root.querySelector('.gz-q')?.offsetWidth || 0); if (q) camera.setViewOffset(r.width, r.height, q / 2, 0, r.width, r.height); else camera.clearViewOffset(); camera.updateProjectionMatrix() };
    const ro = new ResizeObserver(size); ro.observe(box); size();
    const ease = x => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3), back = x => { x = Math.min(1, Math.max(0, x)); const c = 1.7; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2) };
    const v = new THREE.Vector3(), qEl = root.querySelector('.gz-q');
    function frame(now) {
      raf = requestAnimationFrame(frame);
      const t = (now - t0) / 1000, dt = Math.min(.05, (now - last) / 1000); last = now;
      U.uT.value = t; U.uSweep.value = t < 3.2 ? -0.2 + (Hm + .6) * t / 3 : -9;
      // assembly: parts scale in by their order (posts, frame, rails, infill, finials, hardware)
      for (const me of meshes) { const d = .25 + me.userData.part.order * .32, k = back((t - d) / .55); me.scale.setScalar(Math.max(.0001, k)); me.position.y = me.userData.y + (1 - ease((t - d) / .55)) * .35 }
      // auto demo: open after assembly, then close
      const build = 3.9;
      if (auto) openTo = t > build + 1 && t < build + 6 ? 1 : 0;
      if (auto && t > build + 8) auto = false;
      open += (openTo - open) * Math.min(1, dt * 2.2);
      pivots.forEach(g => { if (spec.type === 'sliding') g.position.x = mm(g.userData.hx) - open * Wm; else g.rotation.y = (g.userData.li === 0 ? 1 : -1) * open * Math.PI * .45 });
      if (spinFull && sway) theta += dt * .45; else if (sway) theta = .38 + Math.sin(t * .22) * .38;
      const d = dist * (1 + open * (spec.type === 'sliding' ? .7 : .18)), th = theta * (1 - open * .55); // step back and face the opening while it swings
      if (spec.type === 'sliding') target.x = -open * Wm * .8;
      camera.position.set(target.x + d * Math.sin(phi) * Math.sin(th), target.y + d * Math.cos(phi), target.z + d * Math.sin(phi) * Math.cos(th));
      camera.lookAt(target);
      renderer.render(scene, camera);
      // labels
      const W = cv.clientWidth, H = cv.clientHeight;
      const qw = root.classList.contains('narrow') ? 0 : (qEl?.offsetWidth || 0);
      tags.forEach((tg, i) => { const el = tagEls[i]; v.set(...tg.at).project(camera); const vis = t > tg.d && !(tg.leaf && open > .12) && v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05; el.classList.toggle('on', vis); const hw = (el.offsetWidth || 0) / 2 + 6, px = Math.max(hw, Math.min(W - hw - qw, (v.x + 1) / 2 * W)); el.style.transform = `translate(${px.toFixed(1)}px,${((1 - v.y) / 2 * H).toFixed(1)}px) translate(-50%,${tg.cls === 'dim' ? '-50%' : '-100%'})` });
    }
    raf = requestAnimationFrame(frame);
    const api = {
      open() { auto = false; openTo = 1 }, close() { auto = false; openTo = 0 }, toggle() { auto = false; openTo = openTo ? 0 : 1; return openTo },
      mode(m) { setMode(m || (mode === 'holo' ? 'real' : 'holo')); return mode }, spin(on) { sway = on ?? !sway; return sway },
      turn() { spinFull = true }, zoom(k) { dist = Math.max(1.5, Math.min(30, dist * k)) },
      dispose() { cancelAnimationFrame(raf); ro.disconnect(); renderer.dispose(); scene.traverse(o => { o.geometry?.dispose?.() }); Object.values(real).forEach(m => m.dispose()); holoMat.dispose(); edgeMat.dispose() },
    };
    return api;
  }

  /* ---------- panel ---------- */
  function quoteHTML(spec, built, q) {
    const PAL = { steel: 'rgba(var(--c-rgb),1)', timber: '#c98a55', hardware: '#9aa3ab', motor: '#ffd166', markup: 'rgba(var(--c2-rgb),1)', labour: '#ff7a59', coating: '#e05a9b', install: '#8fb3ff' };
    const rows = q.lines.map((l, i) => `<div class="gz-row" style="animation-delay:${(1.2 + i * .12).toFixed(2)}s"><span><i style="background:${PAL[l.k]}"></i>${esc(l.label)}</span><em>${gbp(l.v)}</em></div>`).join('');
    const bar = `<div class="gz-bar">${q.lines.map((l, i) => `<i style="width:${(l.v / q.net * 100).toFixed(2)}%;background:${PAL[l.k]};animation-delay:${(1.2 + i * .1).toFixed(2)}s"></i>`).join('')}</div>`;
    const chips = [spec.type === 'sliding' ? 'make it swing gates' : 'make it sliding', spec.finials ? 'remove the finials' : spec.style === 'bars' ? 'add spear tops' : 'make it vertical bars', spec.top === 'flat' ? 'arched top' : 'flat top', spec.colour === 'black' ? 'in anthracite grey' : 'in black', spec.automation ? 'without automation' : 'with automation', spec.style === 'slats' ? 'close boarded' : 'horizontal cedar slats'];
    const d = (1.3 + q.lines.length * .12);
    return `<div class="gz-sum"><div class="gz-total"><span data-count="${q.total}">£0</span><small>TOTAL INC VAT</small></div>
<div class="gz-facts"><b>${gbp(q.total / 2)}</b> deposit<br><b>${esc(q.leadWeeks)}</b> weeks lead<br>${Math.round(built.kg)} kg · ${built.area.toFixed(1)} m² coated</div></div>
<h4>Estimate · Steel and Sap</h4>${rows}
<div class="gz-row sub" style="animation-delay:${d.toFixed(2)}s"><span>Net</span><em>${gbp(q.net)}</em></div>
<div class="gz-row sub" style="animation-delay:${(d + .1).toFixed(2)}s"><span>VAT ${q.rates.vat}%</span><em>${gbp(q.vat)}</em></div>
${bar}<h4>Cut list</h4>
<ul class="gz-bom">${built.bom.map(b => `<li><span>${esc(b.item)}</span><span>${esc(b.qty)}</span></li>`).join('')}</ul>
<div class="gz-note">Rates: steel £${q.rates.steelPerKg}/kg · labour £${q.rates.labourPerHour}/h · coating £${q.rates.coatPerM2}/m² · ${q.rates.markup}% markup</div>
<div class="gz-say">Try saying ${['open the gates', ...chips.slice(0, 3)].map(c => `<b>“${esc(c)}”</b>`).join(', ')}</div>`;
  }

  async function show(spec, { speak = true } = {}) {
    await load();
    const built = M.build(spec), q = M.quote(spec, built, rates());
    const title = `GATE · ${m2(spec.W)} × ${m2(spec.H)} M`;
    const kind = (spec.type === 'sliding' ? 'Sliding ' : spec.leaves > 1 ? 'Pair of ' : 'Single ') + (spec.use === 'pedestrian' ? 'pedestrian gate' : spec.leaves > 1 && spec.type !== 'sliding' ? 'driveway gates' : 'driveway gate');
    const html = `<div class="gz"><div class="gz-3d"></div><div class="gz-tags"></div><div class="gz-scan"></div>

<div class="gz-q"><div class="gz-head"><span class="hp-kicker">${esc(kind)}</span><p>${esc(M.describe(spec))}</p></div>${quoteHTML(spec, built, q)}</div></div>`;
    let h = cur && UI.get?.(cur.id);
    if (h && h.el?.isConnected) { cur.view?.dispose(); h.update(html); h.el.querySelector('.ttl') && (h.el.querySelector('.ttl').textContent = title) }
    else { h = UI.open({ type: 'html', html, title, kind: 'gate', size: 'focus' }); }
    const root = h.body.querySelector('.gz');
    const narrow = () => root.classList.toggle('narrow', root.clientWidth < 640 || innerWidth < 760);
    narrow(); new ResizeObserver(narrow).observe(root);
    const view = scene3d(root, spec, built);
    cur = { id: h.id, spec, view, q, built };
    h.cleanup?.push(() => { view.dispose(); if (cur && cur.view === view) cur = null });
    // count-up total
    const tot = root.querySelector('[data-count]'), end = +tot.dataset.count, s0 = performance.now() + 1500;
    const tick = n => { const k = Math.min(1, Math.max(0, (n - s0) / 1400)); tot.textContent = gbp(end * (1 - Math.pow(1 - k, 3))); if (k < 1 && tot.isConnected) requestAnimationFrame(tick) }; requestAnimationFrame(tick);
    if (!speak) return;
    const what = spec.type === 'sliding' ? `${m2(spec.W)} metre sliding gate` : spec.leaves > 1 ? `pair of ${m2(spec.W)} by ${m2(spec.H)} metre gates` : `${m2(spec.W)} by ${m2(spec.H)} metre gate`;
    return say(`Here's your ${what}. Roughly ${Math.round(built.kg)} kilos of steel, and I'd estimate ${Math.round(q.total).toLocaleString('en-GB')} pounds including VAT, fitted.`);
  }

  async function design(text) { J.setStatus?.('DESIGNING GATE'); J.setMode?.('think'); await load(); return show(M.parse(text || 'driveway gates')) }
  async function change(text) { await load(); const before = cur.spec, spec = M.parse(text, before); if (JSON.stringify(spec) === JSON.stringify(before)) return say("I didn't catch what to change. Try: make it sliding, add spear tops, or in white."); await show(spec, { speak: false }); return say(`Done. Now ${Math.round(cur.q.total).toLocaleString('en-GB')} pounds including VAT.`) }
  const live = () => cur && UI.get?.(cur.id)?.el?.isConnected;

  // Phrases. Gate-sized calculator skills (weight, coating, leaf widths, picket spacing) stay with the business pack.
  const NOT = '(?!.*\\b(?:weigh|weight|heavy|powder coat area|paint estimate|how much paint|coating|leaf widths?|picket spacing|logo|website|seo|email|flyer|instagram|facebook|tiktok|caption|advert|ads?|blog)\\b)';
  J.addIntent(new RegExp('^' + NOT + '(?:(?:can you |could you |please )?(?:design|draw|render|visuali[sz]e|model|sketch|mock ?up|build|make|create|show)(?: me| us)?(?: what)?(?: an?| the| my| our| some)? (?:.*\\b)?gates?\\b.*|(?:quote|price|estimate|cost)(?: me)?(?: up)?(?: for| on| of)? (?:.*\\b)?gates?\\b.*|how much (?:for|is|would|will|does|are) (?:.*\\b)?gates?\\b.*|.*\\bgates?\\b.*\\b(?:in 3d|3d)\\b.*|(?:open (?:the )?)?gate (?:designer|visuali[sz]er|configurator|builder))$'), m => design(m[0]));
  // Follow-ups only match while the designer is on screen, so "make it louder" etc. still reach everything else.
  const when = re => ({ [Symbol.match]: t => live() ? String(t).match(re) : null });
  J.addIntent(when(/^(?:open|close|shut) (?:the |them|it)?\s*(?:gates?)?$/), m => { /^open/.test(m[0]) ? cur.view.open() : cur.view.close(); return say(/^open/.test(m[0]) ? 'Opening.' : 'Closing.') });
  J.addIntent(when(/^(?:show (?:it|them|me) )?(?:in )?(?:real|realistic|real finish|real colou?rs?|for real|actual colou?rs?|the finish|hologram|holo)(?: view| mode| finish)?$/), m => { cur.view.mode(/holo/.test(m[0]) ? 'holo' : 'real'); return say(/holo/.test(m[0]) ? 'Hologram view.' : 'Showing the powder-coated finish.') });
  J.addIntent(when(/^(?:(?:rotate|turn|spin|swing round) (?:it|them|the gates?)?.*|(?:stop|hold) (?:it|turning|rotating|spinning|moving|still)|keep (?:it )?still)$/), m => { const on = !/stop|hold|still/.test(m[0]); cur.view.spin(on); if (on) cur.view.turn(); return say(on ? 'Turning.' : 'Holding still.') });
  J.addIntent(when(/^zoom (in|out)|^(closer|further|move back|get closer|show (?:me )?the detail)$/), m => { cur.view.zoom(/in|closer|detail/.test(m[0]) ? .7 : 1.4); return say(/in|closer|detail/.test(m[0]) ? 'Closer.' : 'Pulling back.') });
  J.addIntent(when(/^(?:make (?:it|them)|change (?:it|them)(?: to)?|now|can you make (?:it|them)|switch (?:it |them )?to|try|go|add|put|remove|without|with|in|instead|use) (.+)$/), m => change(m[0]));
  J.addIntent(when(/^(?:arched|flat|concave|bow) top$|^(?:close boarded|horizontal (?:cedar |timber )?slats|vertical bars|sliding|swing gates|single gate|a pair)$/), m => change(m[0]));
  J.addIntent(/^(?:set|change|update|use) (?:the |my |our )?(?:gate )?(?:labou?r|steel|timber|powder ?coat(?:ing)?|coating|install(?:ation)?|fitting|mark ?up|galvani[sz]ing|hinges?|locks?|finials?|motor|automation|sliding kit)(?: rate| price| cost| per \w+)?s?(?: to| at| of)? £?\d.*$/, async m => {
    await load(); const r = M.rateFromText(m[0]); if (!r) return say('Which rate? Labour, steel, timber, powder coat, installation or markup.');
    const all = { ...rates(), [r.key]: r.value }; localStorage.setItem('jarvis.gateRates', JSON.stringify(all));
    if (live()) await show(cur.spec, { speak: false });
    return say(`Saved. ${r.key.replace(/([A-Z])/g, ' $1').toLowerCase()} is now ${r.value}.`);
  });
  J.addTry('Design a pair of driveway gates with spear tops');
  J.gate = { design, change, show: s => show(s), get current() { return cur?.spec }, get view() { return cur?.view } };
})();
