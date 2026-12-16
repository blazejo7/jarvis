/* Jarvis UI: colour themes + the breathing, voice-reactive WebGL orb.
   Plain script (no build step). Exposes window.JarvisUI.theme and window.JarvisUI.orb.
   Falls back to a light 2D canvas orb when WebGL is unavailable. */
(() => {
  const UI = window.JarvisUI = window.JarvisUI || {};
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('jarvis.' + k)) ?? d } catch { return d } }, set(k, v) { try { localStorage.setItem('jarvis.' + k, JSON.stringify(v)) } catch {} } };

  /* ---------------- themes ----------------
     c = primary, c2 = highlight, a = accent (listening, warnings), bg = [centre, edge] */
  const THEMES = {
    // default since 2026-12-16 (Szymon's pick): Egyptian Blue #03203D, Stone Blue #639CC5, Scarlet Red #EB2F33
    navy:        { label: 'Navy scarlet', c: [99, 156, 197], c2: [206, 228, 246], a: [235, 47, 51],  bg: ['#03203D', '#010912'] },
    redglass:    { label: 'Deep crimson', c: [214, 18, 46],  c2: [255, 150, 160], a: [255, 226, 200], bg: ['#160105', '#000000'] },
    arc:         { label: 'Arc reactor', c: [79, 216, 255],  c2: [190, 248, 255], a: [255, 179, 71],  bg: ['#06243a', '#010409'] },
    crimson:     { label: 'Mark III',    c: [255, 58, 72],   c2: [255, 196, 120], a: [255, 214, 90],  bg: ['#3a0610', '#0a0103'] },
    gold:        { label: 'Gold titan',  c: [255, 190, 50],  c2: [255, 240, 180], a: [80, 220, 255],  bg: ['#2e2006', '#070401'] },
    emerald:     { label: 'Emerald',     c: [40, 255, 170],  c2: [190, 255, 225], a: [255, 120, 200], bg: ['#05301f', '#010604'] },
    ultraviolet: { label: 'Ultraviolet', c: [170, 100, 255], c2: [228, 200, 255], a: [60, 255, 220],  bg: ['#1d0a3d', '#04010a'] },
    synthwave:   { label: 'Synthwave',   c: [255, 60, 200],  c2: [120, 240, 255], a: [255, 230, 90],  bg: ['#2a0838', '#06010c'] },
    solar:       { label: 'Solar flare', c: [255, 110, 40],  c2: [255, 220, 120], a: [255, 50, 140],  bg: ['#361204', '#0a0201'] },
    ice:         { label: 'Ice',         c: [160, 225, 255], c2: [255, 255, 255], a: [120, 160, 255], bg: ['#16283a', '#03070c'] },
    stealth:     { label: 'Stealth',     c: [200, 210, 220], c2: [255, 255, 255], a: [255, 80, 80],   bg: ['#1a1d21', '#030304'] },
  };
  const ALIASES = { navy: 'navy', egyptian: 'navy', scarlet: 'navy', stone: 'navy', default: 'navy', crimson: 'redglass', deep: 'redglass', mark: 'crimson', blue: 'arc', red: 'redglass', yellow: 'gold', green: 'emerald', purple: 'ultraviolet', violet: 'ultraviolet', pink: 'synthwave', neon: 'synthwave', orange: 'solar', white: 'ice', silver: 'stealth', grey: 'stealth', gray: 'stealth', black: 'stealth', mark: 'crimson', glass: 'redglass', 'red glass': 'redglass' };
  let current = store.get('theme', 'navy'); if (!THEMES[current]) current = 'navy';
  const hex = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
  // smooth colour transition for the orb
  const live = { c: [...THEMES[current].c], c2: [...THEMES[current].c2], a: [...THEMES[current].a] };

  function applyTheme(name) {
    name = ALIASES[name] || name; if (!THEMES[name]) return false;
    current = name; store.set('theme', name);
    const t = THEMES[name], r = document.documentElement.style;
    r.setProperty('--c', hex(t.c)); r.setProperty('--c2', hex(t.c2)); r.setProperty('--warn', hex(t.a));
    r.setProperty('--c-rgb', t.c.join(',')); r.setProperty('--c2-rgb', t.c2.join(',')); r.setProperty('--a-rgb', t.a.join(','));
    r.setProperty('--glass', `rgba(${t.c},.06)`); r.setProperty('--bg1', t.bg[0]); r.setProperty('--bg2', t.bg[1]);
    const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = t.bg[1];
    document.documentElement.dataset.theme = name;
    emit(name);
    return true;
  }
  const subs = [];
  const emit = n => { subs.forEach(f => { try { f(n) } catch {} }); window.dispatchEvent(new CustomEvent('jarvis:theme', { detail: n })) };
  UI.theme = {
    list: () => Object.entries(THEMES).map(([k, v]) => ({ id: k, label: v.label, color: hex(v.c), accent: hex(v.a) })),
    get: () => current,
    set: applyTheme,
    next() { const k = Object.keys(THEMES); return applyTheme(k[(k.indexOf(current) + 1) % k.length]) && current },
    resolve: n => (THEMES[ALIASES[n] || n] ? ALIASES[n] || n : null),
    on: f => subs.push(f),
    raw: THEMES,
  };
  applyTheme(current);

  /* ---------------- orb ---------------- */
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let canvas, gl, prog, U = {}, fallback = null;
  let mode = 'idle', energy = 0, pulse = 0, level = 0, docked = false;
  let modeFn = null, levelFn = null, mediaSpeaking = false, lastMode = '';
  const spec = new Float32Array(16), specTarget = new Float32Array(16);
  let analyser = null, freq = null;
  let scale = 1, frames = 0, acc = 0, last = performance.now(), t0 = last;

  const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const FS = `precision highp float;
uniform vec2 R;uniform float T,E,P,M,D;uniform vec3 C1,C2,C3;uniform float S[16];
vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;}vec4 mod289(vec4 x){return x-floor(x*(1./289.))*289.;}
vec4 perm(vec4 x){return mod289(((x*34.)+1.)*x);}vec4 tis(vec4 r){return 1.79284291400159-.85373472095314*r;}
float sn(vec3 v){const vec2 C=vec2(1./6.,1./3.);const vec4 Dd=vec4(0.,.5,1.,2.);
vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-Dd.yyy;i=mod289(i);
vec4 p=perm(perm(perm(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));
float n_=.142857142857;vec3 ns=n_*Dd.wyz-Dd.xzx;vec4 j=p-49.*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.*x_);
vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.-abs(x)-abs(y);vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
vec4 s0=floor(b0)*2.+1.;vec4 s1=floor(b1)*2.+1.;vec4 sh=-step(h,vec4(0.));vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
vec4 nr=tis(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));p0*=nr.x;p1*=nr.y;p2*=nr.z;p3*=nr.w;
vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.);m=m*m;
return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<3;i++){s+=a*sn(p);p=p*2.03+1.7;a*=.5;}return s;}
float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main(){
 vec2 uv=(gl_FragCoord.xy-.5*R)/min(R.x,R.y)*2.;
 float r=length(uv),a=atan(uv.y,uv.x);
 vec3 C=mix(C1,C3,step(.5,M)*step(M,1.5)*.75);
 float br=.035*sin(T*1.25)+.012*sin(T*2.9);
 float base=.40+br+E*.06+P*.05;
 float wob=sn(vec3(cos(a)*1.3,sin(a)*1.3,T*.4+E*.5))*(.018+E*.06+P*.04);
 float rad=base+wob;
 vec3 col=vec3(0.);
 float d=r-rad;
 col+=C*exp(-max(d,0.)*(6.5-E*2.5))*(.45+E*.55+P*.3);
 if(r<rad){
  float q=r/rad,z=sqrt(max(1.-q*q,0.));
  vec3 n=vec3(uv/rad,z);
  float sp=T*(.22+E*.6);
  float f1=fbm(n*1.7+vec3(0.,sp,sp*.6));
  float f2=fbm(n*3.2+vec3(f1*1.6,-sp,0.));
  vec3 inner=mix(C*.18,C2,smoothstep(-.35,.55,f2+f1*.4));
  inner+=C*pow(max(f1,0.),2.)*1.4;
  float fr=pow(1.-z,2.2);
  vec3 sc=inner*(.32+.68*z)+C*fr*1.7+vec3(1.)*pow(z,10.)*(.25+E*.6+P*.4);
  col=mix(col,sc,smoothstep(0.,.01,-d));
 }
 // voice spectrum ring
 float ang=fract((a/6.28318)+.25);float mir=abs(ang*2.-1.);
 int bin=int(floor(mir*15.99));float amp=0.;
 for(int i=0;i<16;i++){if(i==bin)amp=S[i];}
 float cell=fract(mir*16.);float bar=smoothstep(.0,.15,cell)*smoothstep(1.,.85,cell);
 float r0=rad+.06,len=.02+amp*(.16+E*.1);
 float inBar=step(r0,r)*step(r,r0+len)*bar;
 col+=mix(C,C2,(r-r0)/max(len,.001))*inBar*(.55+amp);
 // rotating segmented rings
 for(int k=0;k<3;k++){
  float fk=float(k);float rr=rad+.30+fk*.12+E*.03;float w=.0035+.002*fk;
  float dir=mod(fk,2.)*2.-1.;float segs=3.+fk*3.;
  float aa=a+T*dir*(.25+fk*.12)*(1.+E*2.);
  float seg=step(.38+fk*.08,fract(aa*segs/6.28318));
  col+=C*smoothstep(w,0.,abs(r-rr))*seg*(.55-fk*.12)*(1.-D*.5);
 }
 // tick ring
 float tr=rad+.70;float tick=step(.86,fract((a+T*.03)*60./6.28318));
 col+=C*smoothstep(.012,0.,abs(r-tr))*tick*.3*(1.-D);
 // orbiting sparks
 float ra=a+T*.15*(1.+E*3.);vec2 g=vec2(floor(ra*12.),floor(r*22.));
 float hs=h1(g);vec2 f=vec2(fract(ra*12.),fract(r*22.))-.5;
 col+=C2*step(.93,hs)*smoothstep(.16,0.,length(f*vec2(1.,1.4)))*smoothstep(.95,.5,r)*(.5+E);
 col*=1.+P*.3;
 float al=clamp(max(col.r,max(col.g,col.b)),0.,1.);
 gl_FragColor=vec4(col,al);
}`;

  function initGL() {
    gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false, powerPreference: 'high-performance' });
    if (!gl) return false;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o };
    try {
      prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    } catch (e) { console.warn('Orb shader failed, using 2D fallback', e); gl = null; return false }
    gl.useProgram(prog);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    for (const n of ['R', 'T', 'E', 'P', 'M', 'D', 'C1', 'C2', 'C3']) U[n] = gl.getUniformLocation(prog, n);
    U.S = gl.getUniformLocation(prog, 'S[0]') || gl.getUniformLocation(prog, 'S');
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); gl = null; fallback = canvas.getContext('2d') });
    return true;
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75) * scale;
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr)), h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
  }

  const MODES = { idle: 0, listen: 1, think: 2, speak: 3 };
  function step(now) {
    const dt = Math.min(.1, (now - last) / 1000); last = now;
    const t = reduced ? (now - t0) / 4000 : (now - t0) / 1000;
    if (modeFn) mode = modeFn() || 'idle';
    if (mediaSpeaking) mode = 'speak';
    if (mode !== lastMode) { lastMode = mode; document.documentElement.dataset.mode = mode }
    let mic = levelFn ? +levelFn() || 0 : 0;
    // live audio analyser (mic stream or an <audio> element)
    if (analyser) {
      analyser.getByteFrequencyData(freq); let sum = 0;
      for (let i = 0; i < 16; i++) { let v = 0; const a = Math.floor(i * freq.length / 22), b = Math.floor((i + 1) * freq.length / 22); for (let j = a; j < b; j++) v = Math.max(v, freq[j]); specTarget[i] = v / 255; sum += v }
      mic = Math.max(mic, Math.min(1, sum / 16 / 140));
    }
    level += (mic - level) * .3;
    let target;
    if (mode === 'speak') target = .5 + pulse * .4 + (analyser ? level * .6 : 0);
    else if (mode === 'listen') target = .3 + level * .9 + Math.sin(t * 5) * .05;
    else if (mode === 'think') target = .55 + Math.sin(t * 7) * .08;
    else target = .12 + Math.sin(t * 1.25) * .06;
    energy += (target - energy) * Math.min(1, dt * 6);
    pulse *= Math.pow(.02, dt);
    // spectrum: real when we have audio, synthesised from speech rhythm otherwise
    if (!analyser || (mode !== 'listen' && !mediaSpeaking)) {
      for (let i = 0; i < 16; i++) {
        let v;
        if (mode === 'speak') v = (pulse * .8 + .15) * (.5 + .5 * Math.sin(t * 11 + i * 1.7) * Math.sin(t * 4.3 + i * .6));
        else if (mode === 'think') v = Math.max(0, Math.sin(t * 6 - i * .55)) * .45;
        else if (mode === 'listen') v = level * (.6 + .4 * Math.sin(t * 9 + i));
        else v = .05 + .04 * Math.sin(t * 1.5 + i * .8);
        specTarget[i] = Math.max(0, v);
      }
    }
    for (let i = 0; i < 16; i++) spec[i] += (specTarget[i] - spec[i]) * .35;
    // colours glide between themes
    const th = THEMES[current];
    for (const k of ['c', 'c2', 'a']) for (let i = 0; i < 3; i++) live[k][i] += (th[k][i] - live[k][i]) * Math.min(1, dt * 4);
    window._vu = level;

    if (canvas.clientWidth && !document.hidden) {
      resize();
      if (gl) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(U.R, canvas.width, canvas.height); gl.uniform1f(U.T, t); gl.uniform1f(U.E, energy); gl.uniform1f(U.P, pulse);
        gl.uniform1f(U.M, MODES[mode] ?? 0); gl.uniform1f(U.D, docked ? 1 : 0);
        gl.uniform3f(U.C1, ...live.c.map(v => v / 255)); gl.uniform3f(U.C2, ...live.c2.map(v => v / 255)); gl.uniform3f(U.C3, ...live.a.map(v => v / 255));
        gl.uniform1fv(U.S, spec);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
      } else if (fallback) draw2D(t);
      // adaptive resolution keeps phones smooth
      acc += dt; frames++;
      if (frames >= 45) { const avg = acc / frames; if (avg > .024 && scale > .45) scale *= .85; else if (avg < .014 && scale < 1) scale = Math.min(1, scale * 1.08); acc = 0; frames = 0 }
    }
    requestAnimationFrame(step);
  }

  function draw2D(t) {
    const cx = fallback, w = canvas.width, h = canvas.height; cx.clearRect(0, 0, w, h);
    const c = live.c.map(Math.round).join(','), R = Math.min(w, h) * .2 * (1 + energy * .15 + pulse * .1 + Math.sin(t * 1.25) * .03);
    cx.save(); cx.translate(w / 2, h / 2);
    const g = cx.createRadialGradient(0, 0, 0, 0, 0, R * 2.2); g.addColorStop(0, '#fff'); g.addColorStop(.18, `rgba(${c},1)`); g.addColorStop(.45, `rgba(${c},.25)`); g.addColorStop(1, 'rgba(0,0,0,0)');
    cx.fillStyle = g; cx.beginPath(); cx.arc(0, 0, R * 2.2, 0, 7); cx.fill();
    cx.strokeStyle = `rgba(${c},.7)`; cx.lineWidth = 2;
    for (let k = 0; k < 3; k++) { cx.save(); cx.rotate(t * (k % 2 ? -.4 : .3)); cx.setLineDash([R * .5, R * .3]); cx.beginPath(); cx.arc(0, 0, R * (1.6 + k * .3), 0, 7); cx.stroke(); cx.restore() }
    cx.restore();
  }

  let audioCtx = null;
  const ctx = () => (audioCtx = audioCtx || window.__jarvisAC || new (window.AudioContext || window.webkitAudioContext)());

  UI.orb = {
    mount(el) {
      canvas = el;
      if (!initGL()) fallback = canvas.getContext('2d');
      requestAnimationFrame(step);
    },
    /** let the host app drive the mode ('idle'|'listen'|'think'|'speak') and a 0..1 mic level */
    bind(getMode, getLevel) { modeFn = getMode; levelFn = getLevel },
    setMode(m) { modeFn = null; mode = m },
    /** a beat: call on every spoken word for lip-sync style pulses */
    pulse(v = 1) { pulse = Math.min(1.4, pulse + v * .6) },
    energy: () => energy,
    level: () => level,
    docked: v => { docked = !!v },
    /** react to a live mic MediaStream */
    attachStream(stream) { try { const a = ctx(); analyser = a.createAnalyser(); analyser.fftSize = 128; analyser.smoothingTimeConstant = .6; a.createMediaStreamSource(stream).connect(analyser); freq = new Uint8Array(analyser.frequencyBinCount) } catch (e) { console.warn(e) } },
    /** react to an <audio>/<video> element, e.g. server-side TTS. The element keeps playing normally. */
    attachAudio(media) { try { const a = ctx(); analyser = a.createAnalyser(); analyser.fftSize = 128; const src = a.createMediaElementSource(media); src.connect(analyser); analyser.connect(a.destination); freq = new Uint8Array(analyser.frequencyBinCount); media.addEventListener('play', () => { mediaSpeaking = true }); for (const e of ['pause', 'ended']) media.addEventListener(e, () => { mediaSpeaking = false }) } catch (e) { console.warn(e) } },
    detachAudio() { analyser = null },
    isWebGL: () => !!gl,
  };
})();
