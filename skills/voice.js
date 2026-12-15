// Voice upgrade, as a drop-in skill (no changes to the core app):
//  1. Neural British voice: Kokoro-82M (Apache-2.0, kokoro-js) runs on the device in a Web Worker, voice bm_george.
//     It takes over window.speechSynthesis, so every part of Jarvis that speaks uses it automatically,
//     and falls back to the browser voice while the model downloads (about 90 MB, cached after the first time).
//  2. Barge-in: talk over Jarvis to interrupt him. Silero VAD (MIT, @ricky0123/vad-web) hears you start,
//     Jarvis ducks, your words go to Whisper on the server (/api/stt, Groq), and if it wasn't just his own echo
//     he stops and does what you said. Only active with the neural voice, because browser echo cancellation
//     can only remove sound the page itself plays.
// Say "neural voice on/off", "interrupt mode on/off", "voice status".
(() => {
  const J = window.J; if (!J || !('speechSynthesis' in window)) return;
  const { say, store } = J;
  const tok = () => { try { return localStorage.getItem('jarvis.serverToken') || '' } catch { return '' } };
  const KOKORO = 'https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm';
  const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';
  const VAD = 'https://cdn.jsdelivr.net/npm/@ricky0123/vad-web@0.0.29/dist/';
  const cfg = { neural: store.get('voice.neural', false), barge: store.get('voice.barge', true), voice: store.get('voice.kokoro', 'bm_george'), speed: store.get('voice.speed', 1.05) };

  /* ---------------- Kokoro in a worker ---------------- */
  let worker, engine = '', ready = false, slow = false, loading = null, nextId = 0;
  const pending = new Map();
  function boot() {
    if (loading) return loading;
    const src = `import { KokoroTTS } from '${KOKORO}';
let tts;
self.onmessage = async e => {
  const { id, text, voice, speed, init } = e.data;
  try {
    if (!tts) {
      // WebGPU (Macs, recent iPhones) is several times faster; otherwise the small quantised model on the CPU.
      let gpu = false; try { gpu = !!(self.navigator.gpu && await self.navigator.gpu.requestAdapter()) } catch {}
      try { tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', gpu ? { dtype: 'fp32', device: 'webgpu' } : { dtype: 'q8', device: 'wasm' }); self.mode = gpu ? 'webgpu' : 'wasm' }
      catch (err) { if (!gpu) throw err; tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'wasm' }); self.mode = 'wasm' }
    }
    if (init) return self.postMessage({ id, ok: true, mode: self.mode });
    const a = await tts.generate(text, { voice, speed });
    self.postMessage({ id, audio: a.audio, rate: a.sampling_rate }, [a.audio.buffer]);
  } catch (err) { self.postMessage({ id, error: String(err && err.message || err) }) }
};`;
    worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })), { type: 'module' });
    worker.onmessage = e => { const p = pending.get(e.data.id); if (!p) return; pending.delete(e.data.id); e.data.error ? p.no(new Error(e.data.error)) : p.ok(e.data) };
    const t0 = performance.now();
    loading = call({ init: true }).then(r => { ready = true; engine = r.mode; console.log(`[voice] Kokoro (${r.mode}) ready in ${Math.round(performance.now() - t0)} ms`) })
      .catch(e => { console.warn('[voice] Kokoro failed, using browser voice', e); loading = null; worker?.terminate(); worker = null });
    return loading;
  }
  const call = msg => new Promise((ok, no) => { const id = ++nextId; pending.set(id, { ok, no }); worker.postMessage({ id, ...msg }) });

  /* ---------------- take over speechSynthesis ---------------- */
  const native = { speak: speechSynthesis.speak.bind(speechSynthesis), cancel: speechSynthesis.cancel.bind(speechSynthesis) };
  let ac, gain, analyser, current = null, gen = 0;
  const audioCtx = () => {
    if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); gain = ac.createGain(); analyser = ac.createAnalyser(); analyser.fftSize = 256; gain.connect(analyser); analyser.connect(ac.destination) }
    if (ac.state === 'suspended') ac.resume(); return ac;
  };
  const clean = t => t.replace(/J\.A\.R\.V\.I\.S\./g, 'Jarvis').replace(/[*_#`>]/g, '').replace(/\s+/g, ' ').trim();
  const fire = (u, type) => { try { const ev = new Event(type); u['on' + type]?.(ev); u.dispatchEvent?.(ev) } catch {} };

  // Split so the first bit is short (fast to synthesise) and the rest streams while it plays.
  function chunks(text) {
    const parts = text.match(/[^.!?;:,]+[.!?;:,]*\s*/g) || [text], out = [];
    for (const p of parts) {
      const w = p.trim().split(/\s+/);
      for (let i = 0; i < w.length; i += 18) out.push(w.slice(i, i + 18).join(' '));
    }
    // Merge tiny fragments into the next one (except the very first, which should start fast).
    const merged = [];
    for (const c of out) { if (merged.length > 1 && merged.at(-1).split(' ').length < 4) merged[merged.length - 1] += ' ' + c; else merged.push(c) }
    return merged.filter(Boolean);
  }
  const lat = [];
  function guard(ms) {
    lat.push(ms); if (lat.length > 5) lat.shift();
    const med = [...lat].sort((a, b) => a - b)[lat.length >> 1];
    if (lat.length >= 3 && med > 1600 && !slow) { slow = true; console.warn(`[voice] neural voice too slow here (${med} ms to first sound): using the browser voice`) }
  }
  speechSynthesis.speak = function (u) {
    if (!cfg.neural || !ready || slow) return native.speak(u);
    const text = clean(u.text || ''); if (!text) { setTimeout(() => fire(u, 'end')); return }
    const my = gen, t0 = performance.now();
    const job = { u, my, srcs: [], timer: null, done: false, text, started: false };
    current = job;
    const finish = () => { if (job.done) return; job.done = true; clearInterval(job.timer); if (current === job) current = null; fire(u, 'end') };
    const speed = cfg.speed * ((u.rate || 1) / 1.03);
    (async () => {
      const ctx = audioCtx(); let at = 0, last = null;
      const list = chunks(text);
      let next = call({ text: list[0], voice: cfg.voice, speed });
      for (let i = 0; i < list.length; i++) {
        const { audio, rate } = await next;
        if (my !== gen || job.done) return;
        if (i + 1 < list.length) next = call({ text: list[i + 1], voice: cfg.voice, speed }); // synthesise ahead while this plays
        const buf = ctx.createBuffer(1, audio.length, rate); buf.copyToChannel(audio, 0);
        const src = ctx.createBufferSource(); src.buffer = buf; src.connect(gain); job.srcs.push(src);
        at = Math.max(ctx.currentTime + .02, at); src.start(at); at += buf.duration; last = src;
        if (!job.started) {
          job.started = true; gain.gain.value = 1; guard(Math.round(performance.now() - t0)); fire(u, 'start');
          // The new interface pulses the orb on word boundaries: fake them from the audio level.
          const lvl = new Uint8Array(analyser.frequencyBinCount);
          job.timer = setInterval(() => { analyser.getByteFrequencyData(lvl); if (lvl.reduce((a, b) => a + b, 0) / lvl.length > 18) fire(u, 'boundary') }, 140);
        }
      }
      if (last) last.onended = finish; else finish();
    })().catch(e => { console.warn('[voice] synth failed', e); if (my === gen && !job.done) { if (job.started) finish(); else { job.done = true; current = null; native.speak(u) } } });
  };
  speechSynthesis.cancel = function () {
    gen++;
    const j = current; current = null;
    if (j && !j.done) { j.done = true; clearInterval(j.timer); j.srcs.forEach(x => { try { x.stop() } catch {} }); setTimeout(() => fire(j.u, 'end')) }
    native.cancel();
  };
  const jarvisSpeaking = () => !!current || speechSynthesis.speaking;

  /* ---------------- barge-in ---------------- */
  let vad = null, sttOk = null, ducked = false;
  const duck = on => { ducked = on; if (gain) gain.gain.setTargetAtTime(on ? .25 : 1, ac.currentTime, .05) };
  function wav16k(f32) {
    const b = new ArrayBuffer(44 + f32.length * 2), v = new DataView(b), w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); v.setUint32(4, 36 + f32.length * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, f32.length * 2, true);
    for (let i = 0; i < f32.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, f32[i])) * 0x7fff, true);
    return new Blob([b], { type: 'audio/wav' });
  }
  async function transcribe(f32) {
    const r = await fetch('api/stt', { method: 'POST', headers: { 'content-type': 'audio/wav', authorization: 'Bearer ' + tok() }, body: wav16k(f32) });
    if (r.status === 503 || r.status === 401) { sttOk = false; return '' }
    if (!r.ok) return '';
    sttOk = true; return ((await r.json()).text || '').trim();
  }
  // Is what we heard just Jarvis's own voice leaking back in?
  const words = s => s.toLowerCase().replace(/[^a-z0-9' ]/g, ' ').split(/\s+/).filter(w => w.length > 2);
  function isEcho(heard, spoken) {
    const h = words(heard), sp = new Set(words(spoken)); if (!h.length) return true;
    return h.filter(w => sp.has(w)).length / h.length > .6;
  }
  let lastSpoken = '';
  async function startBarge() {
    if (vad || !cfg.barge) return;
    try {
      await J.lib(ORT + 'ort.wasm.min.js');
      await J.lib(VAD + 'bundle.min.js');
      vad = await window.vad.MicVAD.new({
        baseAssetPath: VAD, onnxWASMBasePath: ORT, model: 'v5',
        positiveSpeechThreshold: .75, negativeSpeechThreshold: .45, minSpeechFrames: 4, redemptionFrames: 6,
        additionalAudioConstraints: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        onSpeechStart: () => { if (jarvisSpeaking() && current) { lastSpoken = current.text; duck(true) } },
        onVADMisfire: () => ducked && duck(false),
        onSpeechEnd: async audio => {
          if (!ducked) return; // only care about speech that overlapped Jarvis talking
          const text = await transcribe(audio).catch(() => '');
          if (!text || isEcho(text, lastSpoken) || text.length < 2) return duck(false);
          duck(false); speechSynthesis.cancel();
          console.log('[voice] barge-in:', text);
          J.run(text);
        },
      });
      vad.start();
    } catch (e) { console.warn('[voice] barge-in unavailable', e); vad = null }
  }
  function stopBarge() { try { vad?.destroy?.() ?? vad?.pause() } catch {} vad = null }

  /* ---------------- switches ---------------- */
  async function neural(on) {
    cfg.neural = on; store.set('voice.neural', on);
    if (!on) { stopBarge(); return say('Back to the standard voice.') }
    slow = false; lat.length = 0;
    if (!ready) { say('Loading my neural voice. It is a large download the first time, then it is cached. I will switch over the moment it is ready.'); await boot() }
    if (!ready) { cfg.neural = false; store.set('voice.neural', false); return say("The neural voice wouldn't load on this device, so I'll stay as I am.") }
    audioCtx();
    if (cfg.barge) startBarge();
    return say('Neural voice online. Rather better, wouldn\'t you say?' + (cfg.barge ? ' You can also talk over me now to interrupt.' : ''));
  }
  function barge(on) {
    cfg.barge = on; store.set('voice.barge', on);
    if (!on) { stopBarge(); return say('Interrupt mode off.') }
    if (!cfg.neural) return say('Interrupting works with my neural voice. Say neural voice on.');
    startBarge(); return say('Interrupt mode on. Just talk over me.');
  }
  function status() {
    return say(`Voice: ${cfg.neural && ready && !slow ? `neural ${cfg.voice.replace(/^b[mf]_|^a[mf]_/, '')} on ${engine === 'webgpu' ? 'the graphics chip' : 'the processor'}` : slow ? 'browser standard, because the neural voice was too slow on this device' : 'browser standard'}. Interrupting: ${vad && !slow && cfg.neural ? 'on' : 'off'}${sttOk === false ? ', but the server has no speech-to-text key yet' : ''}.`);
  }
  const VOICES = { george: 'bm_george', fable: 'bm_fable', lewis: 'bm_lewis', daniel: 'bm_daniel', emma: 'bf_emma', isabella: 'bf_isabella', alice: 'bf_alice', lily: 'bf_lily', michael: 'am_michael', adam: 'am_adam', heart: 'af_heart' };

  const R = s => new RegExp('^' + s + '\\??$');
  J.addIntent(R('(?:turn |switch )?(?:on |use )?(?:the )?(?:neural|natural|real|better|hd) voice(?: on)?|upgrade (?:your )?voice'), () => neural(true));
  J.addIntent(R('(?:turn |switch )?(?:off )?(?:the )?(?:neural|natural|hd) voice off|(?:use )?(?:the )?(?:standard|old|browser) voice'), () => neural(false));
  J.addIntent(R('(?:turn |switch )?interrupt(?:ion)? mode (on|off)|(?:let me|allow me to) interrupt(?: you)?'), m => barge(m[1] !== 'off'));
  J.addIntent(R('voice status|what voice are you using'), () => status());
  J.addIntent(R('(?:use|switch to) (?:the )?(\\w+)(?:\'s)? voice'), m => {
    if (/^(standard|old|browser|normal)$/.test(m[1])) return neural(false);
    if (/^(neural|natural|hd|better|real)$/.test(m[1])) return neural(true);
    const v = VOICES[m[1]]; if (!v) return say('Voices I have: ' + Object.keys(VOICES).join(', ') + '.');
    cfg.voice = v; store.set('voice.kokoro', v); return cfg.neural ? say('How is this?') : neural(true);
  });

  // Returning users: bring the neural voice back quietly once the page is idle.
  if (cfg.neural) {
    const go = () => boot().then(() => { if (ready && cfg.barge) addEventListener('pointerdown', () => { audioCtx(); startBarge() }, { once: true }) });
    ('requestIdleCallback' in window) ? requestIdleCallback(go, { timeout: 4000 }) : setTimeout(go, 2000);
    addEventListener('pointerdown', () => audioCtx(), { once: true });
  }
  J.addTry?.('Neural voice on');
  Object.assign(J, { voice: { neural, barge, status, cfg } });
})();
