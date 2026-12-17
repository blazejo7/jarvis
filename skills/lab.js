// Jarvis's lab: occasional-use power tools, each opening an animated panel.
//  - "run python" / "python: work out compound interest"  -> Pyodide (MPL-2.0) runs real Python in the browser
//  - "diagram how a gate opener works"                     -> Mermaid (MIT) diagram that draws itself
//  - "plot sin x" / "graph x squared"                      -> function-plot (MIT), zoomable, animated trace
//  - "record my screen" / "stop recording"                 -> MediaRecorder, with a REC badge and download
//  - "play something to focus to" / "stop the music"       -> Tone.js (MIT) generative ambient + live ring
(() => {
  const J = window.J; if (!J) return;
  const { esc, say, holo } = J;
  const tok = () => { try { return localStorage.getItem('jarvis.serverToken') || '' } catch { return '' } };
  const api = (p, body) => fetch('api/' + p, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok() }, body: JSON.stringify(body) })
    .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status); return j });
  const make = (kind, prompt) => api('lab/make', { kind, prompt });
  const gone = (el, fn) => { const t = setInterval(() => { if (!el.isConnected) { clearInterval(t); fn() } }, 800) };

  const css = document.createElement('style');
  css.textContent = `
.lab{display:flex;flex-direction:column;height:100%;min-height:260px;gap:12px;padding:clamp(12px,2.2cqw,22px);box-sizing:border-box;font-family:var(--hp-font)}
.lab textarea{flex:1 1 45%;min-height:120px;background:var(--hp-plate);color:var(--hp-ink);border:.5px solid var(--hp-line);border-radius:10px;font:14px/1.55 ui-monospace,"SF Mono",Menlo,Consolas,monospace;padding:12px 14px;resize:none;outline:none}
.lab pre{flex:1 1 40%;margin:0;overflow:auto;background:var(--hp-plate);border:.5px solid var(--hp-line);border-left:2px solid rgba(var(--c-rgb),1);border-radius:10px;padding:12px 14px;font:14px/1.55 ui-monospace,"SF Mono",Menlo,Consolas,monospace;color:var(--hp-hi);white-space:pre-wrap}
.lab .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.lab button,.amb button{background:transparent;border:.5px solid rgba(var(--c-rgb),.7);border-radius:8px;color:var(--hp-hi);font:600 12.5px/1 var(--hp-font);letter-spacing:.04em;padding:8px 14px;cursor:pointer}
.lab button:hover,.amb button:hover{background:rgba(var(--c-rgb),.14)}
.lab .st{font:600 11.5px/1.3 var(--hp-font);letter-spacing:.14em;text-transform:uppercase;color:rgba(var(--c-rgb),1)}
.lab .st:empty{display:none}
.lab .row.dg{justify-content:flex-end}
.lab img{max-width:100%;background:#fff;margin-top:8px;border-radius:6px}
.mmd{flex:1;min-height:0;display:flex;overflow:auto;scrollbar-width:thin}
.mmd>svg{flex:1;width:100%;height:100%;max-width:none!important;margin:auto}
.mmd>.st{margin:auto}
.mmd svg .node,.mmd svg .edgeLabel,.mmd svg .cluster{animation:in .5s both}
.mmd svg .edgePaths path,.mmd svg .flowchart-link,.mmd svg marker{animation:fadein .8s .2s both}
.mmd svg .edgeLabel,.mmd svg .edgeLabel p,.mmd svg .labelBkg{background:var(--hp-plate)!important;color:var(--hp-hi)!important;border-radius:4px}
.fplot{flex:1;min-height:240px;position:relative}
.fplot .function-plot .line{stroke-width:2.5;stroke-dasharray:20000;stroke-dashoffset:20000;animation:draw 2.4s ease forwards}
.fplot text,.fplot .tick text{fill:var(--hp-dim)!important;font:500 12.5px var(--hp-font)!important}
.fplot .axis path,.fplot .axis line{stroke:rgba(var(--c-rgb),.45)}
.fplot .grid .tick line{stroke:rgba(var(--c-rgb),.12)!important}
.fkey{position:absolute;right:14px;top:12px;display:grid;gap:6px;padding:10px 14px;font:500 15px/1.3 var(--hp-font);color:var(--hp-hi);pointer-events:none}
.fkey span{display:flex;align-items:center;gap:10px;white-space:nowrap}
.fkey i{width:18px;height:2.5px;border-radius:2px;background:var(--k)}
.fkey code{font:500 15px/1.3 ui-monospace,"SF Mono",Menlo,monospace}
#recbadge{position:fixed;top:10px;right:10px;z-index:99;background:#c0122a;color:#fff;font:600 13px/1 var(--hp-font);letter-spacing:.06em;padding:8px 14px;border-radius:14px;animation:blink 1s steps(2) infinite;cursor:pointer}
.amb{position:relative;height:100%;min-height:240px;display:flex;align-items:center;justify-content:center;font-family:var(--hp-font)}.amb canvas{width:100%;height:100%}
.amb .row{position:absolute;bottom:14px;left:14px;right:14px;display:flex;align-items:center;gap:12px;padding:10px 14px}
.amb .row>div{flex:1}.amb .row b{font:600 15px/1.3 var(--hp-font);color:var(--hp-hi)}.amb .row small{font:500 12.5px/1.3 var(--hp-font);color:var(--hp-dim);flex:1}`;
  document.head.append(css);

  /* ---- Python ---- */
  let pyodide;
  async function py() {
    if (pyodide) return pyodide;
    await J.lib('https://cdn.jsdelivr.net/pyodide/v0.27.7/full/pyodide.js');
    pyodide = await loadPyodide();
    return pyodide;
  }
  async function runPy(code, out) {
    out.textContent = ''; const add = t => { out.append(t + '\n'); out.scrollTop = 1e9 };
    const p = await py();
    p.setStdout({ batched: add }); p.setStderr({ batched: t => add('⚠ ' + t) });
    await p.loadPackagesFromImports(code, { messageCallback: m => add('· ' + m) });
    if (/matplotlib/.test(code)) {
      await p.runPythonAsync(`import matplotlib\nmatplotlib.use('Agg')\nimport matplotlib.pyplot as _plt\n_imgs=[]\ndef _show(*a,**k):\n    import io,base64\n    b=io.BytesIO(); _plt.savefig(b,format='png',dpi=110,bbox_inches='tight'); _plt.close('all'); _imgs.append(base64.b64encode(b.getvalue()).decode())\n_plt.show=_show`);
    }
    const t0 = performance.now();
    const r = await p.runPythonAsync(code);
    if (r !== undefined && r !== null) add(String(r));
    if (/matplotlib/.test(code)) for (const b64 of p.globals.get('_imgs').toJs()) { const i = document.createElement('img'); i.src = 'data:image/png;base64,' + b64; out.append(i) }
    add(`— done in ${Math.round(performance.now() - t0)} ms`);
  }
  async function python(task) {
    const body = holo('PYTHON LAB', `<div class="lab"><div class="row"><span class="st">Python 3 · runs in your browser</span></div><textarea spellcheck="false" placeholder="# write Python here, or say: python, work out..."></textarea><div class="row"><button data-a="run">▶ Run</button><button data-a="clear">Clear</button><span class="st" data-s></span></div><pre></pre></div>`, 'python');
    const ta = body.querySelector('textarea'), out = body.querySelector('pre'), st = body.querySelector('[data-s]');
    const go = async () => { st.textContent = pyodide ? 'Running' : 'Loading Python…'; try { await runPy(ta.value, out); st.textContent = 'Done' } catch (e) { out.append('\n' + String(e.message || e).split('\n').slice(-6).join('\n')); st.textContent = 'Error' } };
    body.querySelector('[data-a=run]').onclick = go;
    body.querySelector('[data-a=clear]').onclick = () => { out.textContent = '' };
    py().catch(() => {}); // warm up while the code is written
    if (!task) { ta.value = 'import math\nprint("Hello from Jarvis", math.pi)'; return say('Python lab is open. Type code and press run, or tell me what to work out.') }
    st.textContent = 'Writing code…'; J.setMode('think');
    try { ta.value = (await make('python', task)).code } catch (e) { st.textContent = ''; return say('I need the server brain to write code: ' + e.message) }
    await go();
    const lines = out.textContent.split('\n').filter(l => l && !/^[·—⚠]/.test(l));
    return say(lines.length ? 'Done. ' + lines.slice(-2).join('. ').slice(0, 220) : 'Done. The result is on screen.');
  }

  /* ---- Diagrams ---- */
  async function diagram(topic) {
    const body = holo('DIAGRAM · ' + topic.toUpperCase().slice(0, 40), `<div class="lab"><div class="mmd"><span class="st">Drafting diagram…</span></div><div class="row dg"><button data-a="svg">Save SVG</button><span class="st" data-s></span></div></div>`, 'diagram');
    const box = body.querySelector('.mmd'); J.setMode('think');
    let code;
    try { code = (await make('mermaid', topic)).code } catch (e) { box.textContent = ''; return say('I need the server brain to draw diagrams: ' + e.message) }
    const { default: mermaid } = await import('https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs');
    const c = getComputedStyle(document.documentElement).getPropertyValue('--c').trim() || '#4fd8ff';
    mermaid.initialize({ startOnLoad: false, theme: 'base', securityLevel: 'strict', themeVariables: { darkMode: true, background: 'transparent', primaryColor: '#071f36', primaryBorderColor: c, primaryTextColor: '#ffffff', lineColor: c, secondaryColor: '#061a2e', tertiaryColor: '#03101e', edgeLabelBackground: '#030d1a', fontFamily: 'Inter, system-ui, sans-serif', fontSize: '15px' }, flowchart: { padding: 10, nodeSpacing: 28, rankSpacing: 34, diagramPadding: 6, useMaxWidth: false } });
    // render top-down and left-to-right and keep whichever fits the panel at the larger scale (bigger text)
    const fit = svg => { const v = (svg.match(/viewBox="([^"]+)"/) || [])[1]?.split(/\s+/).map(Number); return v ? Math.min(box.clientWidth / v[2], box.clientHeight / v[3]) : 0 };
    try {
      let { svg } = await mermaid.render('mmd' + Date.now(), code);
      const alt = /^\s*(?:flowchart|graph)\s+(?:TD|TB)\b/m.test(code) ? code.replace(/^(\s*(?:flowchart|graph))\s+(?:TD|TB)\b/m, '$1 LR') : null;
      if (alt) { const b = await mermaid.render('mmd' + Date.now() + 'b', alt).catch(() => null); if (b && fit(b.svg) > fit(svg) * 1.05) svg = b.svg }
      box.innerHTML = svg;
      // size it ourselves: always fit the width; fit the height too unless that would shrink text under ~12px
      // (then it scrolls); never blow it up past 1.4x
      const el = box.querySelector('svg'), vb = el?.viewBox?.baseVal;
      if (vb && vb.width) { const kw = box.clientWidth / vb.width, k = Math.min(1.4, kw, Math.max(.78, fit(svg))); el.style.width = vb.width * k + 'px'; el.style.height = vb.height * k + 'px'; el.style.flex = 'none' }
    }
    catch (e) { box.innerHTML = `<pre>${esc(code)}</pre>`; return say('The diagram came out malformed. Try rephrasing it.') }
    body.querySelector('[data-a=svg]').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([box.innerHTML], { type: 'image/svg+xml' })); a.download = 'jarvis-diagram.svg'; a.click() };
    return say(`Here's the diagram of ${topic}.`);
  }

  /* ---- Plots ---- */
  const spoken = s => s.toLowerCase()
    .replace(/\b(y|f\(x\)) ?(=|equals)\s*/g, '').replace(/\bsquared\b/g, '^2').replace(/\bcubed\b/g, '^3')
    .replace(/\bto the power of\b/g, '^').replace(/\bsine\b/g, 'sin').replace(/\bcosine\b/g, 'cos').replace(/\btangent\b/g, 'tan')
    .replace(/\bsquare root of\b/g, 'sqrt').replace(/\btimes\b/g, '*').replace(/\bdivided by\b|\bover\b/g, '/').replace(/\bplus\b/g, '+').replace(/\bminus\b/g, '-')
    .replace(/\b(sin|cos|tan|sqrt|log|exp|abs) ([a-z0-9.]+)/g, '$1($2)').trim();
  const looksMath = s => /^[\sx0-9+\-*/^().,a-z]*$/.test(s) && /x/.test(s) && !/\b(?!sin|cos|tan|sqrt|log|exp|abs|x)[a-z]{2,}\b/.test(s);
  // Fit the y axis to the curves (plain JS evaluation of simple expressions; falls back to the library default).
  function yRange(fns, [a, b]) {
    try {
      let lo = Infinity, hi = -Infinity;
      for (const fn of fns) {
        const js = fn.replace(/\^/g, '**').replace(/\b(sin|cos|tan|asin|acos|atan|sqrt|log|exp|abs|floor|ceil|round|min|max)\b/g, 'Math.$1').replace(/\bpi\b/g, 'Math.PI').replace(/(\d)(x|\()/g, '$1*$2');
        if (/[^\sx0-9+\-*/().,A-Za-z]/.test(js) || (js.match(/[A-Za-z_]+/g) || []).some(w => !/^(x|Math|PI|sin|cos|tan|asin|acos|atan|sqrt|log|exp|abs|floor|ceil|round|min|max)$/.test(w))) return null;
        const f = new Function('x', 'return ' + js);
        for (let i = 0; i <= 400; i++) { const y = f(a + (b - a) * i / 400); if (Number.isFinite(y)) { lo = Math.min(lo, y); hi = Math.max(hi, y) } }
      }
      if (!Number.isFinite(lo) || !Number.isFinite(hi)) return null;
      if (hi - lo < 1e-9) { lo -= 1; hi += 1 }
      const pad = (hi - lo) * .15; return [lo - pad, hi + pad];
    } catch { return null }
  }
  async function plot(what) {
    let fns = what.split(/\s*(?:,| and | vs | versus )\s*/).map(spoken), x = [-10, 10];
    if (!fns.every(looksMath)) {
      try { const j = await make('plot', what); fns = j.fns || []; if (Array.isArray(j.x)) x = j.x } catch (e) { return say("I couldn't turn that into a graph: " + e.message) }
    }
    await J.lib('https://cdn.jsdelivr.net/npm/d3@3.5.17/d3.min.js');
    await J.lib('https://cdn.jsdelivr.net/npm/function-plot@1.25.1/dist/function-plot.js');
    const body = holo('PLOT · ' + fns.join(', ').slice(0, 40), `<div class="lab"><div class="fplot"></div></div>`, 'plot');
    const box = body.querySelector('.fplot'), cs = getComputedStyle(document.documentElement);
    const colors = [cs.getPropertyValue('--c2').trim() || '#bef8ff', cs.getPropertyValue('--warn').trim() || '#ff6a3d', '#ffd23d', '#7dff8a'];
    const key = `<div class="fkey hp-plate">${fns.map((fn, i) => `<span style="--k:${colors[i % 4]}"><i></i><code>y = ${esc(fn)}</code></span>`).join('')}</div>`;
    const draw = () => {
      box.innerHTML = '';
      try { functionPlot({ target: box, width: box.clientWidth, height: Math.max(240, box.clientHeight), grid: true, xAxis: { domain: x }, ...(yRange(fns, x) ? { yAxis: { domain: yRange(fns, x) } } : {}), data: fns.map((fn, i) => ({ fn, color: colors[i % 4], graphType: 'polyline' })) }); box.insertAdjacentHTML('beforeend', key) }
      catch (e) { box.textContent = 'Could not plot: ' + e.message }
    };
    setTimeout(draw, 350);
    const ro = new ResizeObserver(() => draw()); ro.observe(box); gone(box, () => ro.disconnect());
    return say(`Plotting ${fns.join(' and ')}.`);
  }

  /* ---- Screen recording ---- */
  let rec;
  async function recordScreen() {
    if (rec) return say('Already recording. Say stop recording when done.');
    if (!navigator.mediaDevices?.getDisplayMedia) return say("This device can't record its screen from the browser.");
    let stream;
    try { stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: true }) } catch { return say('Recording cancelled.') }
    const chunks = [], type = ['video/webm;codecs=vp9', 'video/webm', 'video/mp4'].find(t => MediaRecorder.isTypeSupported(t));
    rec = new MediaRecorder(stream, { mimeType: type });
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    const started = Date.now();
    const badge = document.createElement('div'); badge.id = 'recbadge'; badge.title = 'Stop recording'; badge.onclick = () => stopRecording(); document.body.append(badge);
    const tick = setInterval(() => { const s = Math.round((Date.now() - started) / 1000); badge.textContent = `● REC ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }, 500);
    stream.getVideoTracks()[0].onended = () => stopRecording();
    rec.onstop = () => {
      clearInterval(tick); badge.remove(); stream.getTracks().forEach(t => t.stop());
      const blob = new Blob(chunks, { type: rec.mimeType }), url = URL.createObjectURL(blob), ext = rec.mimeType.includes('mp4') ? 'mp4' : 'webm';
      const name = `jarvis-recording-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.${ext}`;
      holo('RECORDING · ' + Math.round(blob.size / 1e6 * 10) / 10 + ' MB', `<div class="lab"><video src="${url}" controls style="width:100%;flex:1;background:#000"></video><div class="row"><a href="${url}" download="${name}"><button>⇩ SAVE</button></a></div></div>`, 'recording');
      rec = null; say('Recording stopped. Saved on screen.');
    };
    rec.start(1000);
    return say('Recording the screen. Say stop recording, or tap the red badge.');
  }
  function stopRecording() { if (!rec) return say('Nothing is recording.'); rec.stop() }

  /* ---- Ambient music ---- */
  let amb;
  async function ambient(mood = 'focus') {
    if (amb) stopMusic(true);
    await J.lib('https://cdn.jsdelivr.net/npm/tone@15.1.22/build/Tone.js');
    await Tone.start();
    const scales = { focus: ['C4', 'D4', 'E4', 'G4', 'A4', 'C5', 'D5'], calm: ['A3', 'C4', 'D4', 'E4', 'G4', 'A4'], energy: ['E4', 'G4', 'A4', 'B4', 'D5', 'E5'], dark: ['C4', 'D#4', 'F4', 'G4', 'A#4', 'C5'] };
    const notes = scales[mood] || scales.focus;
    const an = new Tone.Analyser('fft', 64);
    const rev = new Tone.Reverb({ decay: 9, wet: .55 }).toDestination(); rev.connect(an);
    const pad = new Tone.PolySynth(Tone.AMSynth, { envelope: { attack: 2.5, release: 5 }, volume: -18 }).connect(rev);
    const bell = new Tone.FMSynth({ modulationIndex: 6, envelope: { attack: .01, decay: 1.4, sustain: 0, release: 2 }, volume: -22 }).connect(rev);
    const bass = new Tone.MonoSynth({ oscillator: { type: 'sine' }, envelope: { attack: 1, release: 4 }, volume: -20 }).connect(rev);
    Tone.Transport.bpm.value = mood === 'energy' ? 92 : 64;
    const chords = [[0, 2, 4], [1, 3, 5], [2, 4, 6], [0, 3, 5]];
    let ci = 0;
    const loops = [
      new Tone.Loop(t => { const c = chords[ci++ % chords.length]; pad.triggerAttackRelease(c.map(i => Tone.Frequency(notes[i % notes.length]).transpose(-12)), '2m', t); bass.triggerAttackRelease(Tone.Frequency(notes[c[0]]).transpose(-24), '1m', t) }, '2m').start(0),
      new Tone.Loop(t => { if (Math.random() < .6) bell.triggerAttackRelease(notes[Math.random() * notes.length | 0], '8n', t + Math.random() * .2) }, '4n').start('1m'),
    ];
    Tone.Transport.start();
    const body = holo('AMBIENT · ' + mood.toUpperCase(), `<div class="amb"><canvas></canvas><div class="row hp-plate"><div><b>${esc(mood[0].toUpperCase() + mood.slice(1))} music</b><br><small>Generated live · say “stop the music” to end</small></div><button data-a="stop">■ Stop</button></div></div>`, 'music');
    const cv = body.querySelector('canvas'), g = cv.getContext('2d');
    body.querySelector('[data-a=stop]').onclick = () => stopMusic();
    let raf;
    const drawRing = () => {
      const w = cv.width = cv.clientWidth * devicePixelRatio, h = cv.height = cv.clientHeight * devicePixelRatio, r0 = Math.min(w, h) * .22;
      const v = an.getValue(), col = getComputedStyle(document.documentElement).getPropertyValue('--c').trim() || '#4fd8ff';
      g.clearRect(0, 0, w, h); g.strokeStyle = col; g.shadowColor = col; g.shadowBlur = 18 * devicePixelRatio; g.lineWidth = 2 * devicePixelRatio;
      g.beginPath();
      for (let i = 0; i <= v.length * 2; i++) { const k = i < v.length ? i : 2 * v.length - 1 - Math.min(i, 2 * v.length - 1), a = i / (v.length * 2) * Math.PI * 2 - Math.PI / 2, m = Math.max(0, (v[k] + 110) / 80), r = r0 + m * r0 * .9; g.lineTo(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r) }
      g.closePath(); g.stroke();
      g.globalAlpha = .25; g.beginPath(); g.arc(w / 2, h / 2, r0 * .8, 0, 7); g.stroke(); g.globalAlpha = 1;
      raf = requestAnimationFrame(drawRing);
    };
    drawRing();
    amb = { stop: () => { cancelAnimationFrame(raf); Tone.Transport.stop(); Tone.Transport.cancel(); loops.forEach(l => l.dispose()); [pad, bell, bass, rev, an].forEach(n => n.dispose()) }, body };
    gone(body, () => { if (amb && amb.body === body) stopMusic(true) });
    return say(`Generating ${mood} music.`);
  }
  function stopMusic(quiet) { if (!amb) return quiet ? undefined : say('No music playing.'); amb.stop(); amb = null; if (!quiet) { J.closeHolo('music'); return say('Music off.') } }

  const q = '\\??$';
  const R = s => new RegExp('^' + s + q);
  J.addIntent(R('(?:open (?:the )?)?python(?: lab| console)?|run (?:some )?python'), () => python());
  J.addIntent(R('(?:python|use python to|write (?:a )?python (?:script )?(?:to|that))[,:]? (.+)'), m => python(m[1]));
  J.addIntent(R('(?:draw (?:me )?)?(?:a )?(?:diagram|flowchart|flow chart|mind ?map)(?: of| for| showing| on)? (.+)|diagram (.+)'), m => diagram(m[1] || m[2]));
  J.addIntent(R('(?:plot|graph|draw the graph of|chart the function)(?: the function)? (.+)'), m => plot(m[1]));
  J.addIntent(R('(?:start )?(?:record|recording) (?:my |the )?screen|screen ?record(?:ing)?'), () => recordScreen());
  J.addIntent(R('stop (?:the )?(?:screen )?recording'), () => stopRecording());
  J.addIntent(R('play (?:me )?(?:something|some music|music) (?:to |for )?(focus|calm|relax|energy|dark)?(?: to| music)?|(?:play )?(?:ambient|focus|background) music'), m => ambient({ relax: 'calm' }[m[1]] || m[1] || 'focus'));
  J.addIntent(R('(?:stop|pause|kill) (?:the )?music|music off'), () => stopMusic());
  J.addTry?.('Plot sin x and cos x');
  J.addTry?.('Diagram how a sliding gate opener works');
  J.addTry?.('Play something to focus to');
  Object.assign(J, { python, diagram, plot, recordScreen, ambient });
})();
