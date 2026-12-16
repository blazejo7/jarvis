// Speech engine for the desktop app. Electron's Chromium has no Google speech service, so the
// web UI's SpeechRecognition would fail. This replaces it (see preload.cjs) with:
//   1. a tiny offline Vosk recogniser that only listens for the word "Jarvis" (runs on this computer,
//      nothing leaves the machine until you say the wake word), and
//   2. once it hears "Jarvis", the utterance is transcribed by your Jarvis server (/api/stt, Whisper
//      on Groq) for accuracy, or by the offline Vosk model when the server has no speech key.
// It feeds the web UI the same events Chrome's recogniser would, so index.html needs no changes.
const RATE = 16000;
const WAKE = /\b(jarvis|jervis|jarvas|travis)\b/i; // Whisper sometimes hears "Travis"
const GRAMMAR = JSON.stringify(['jarvis', 'hey jarvis', 'okay jarvis', 'ok jarvis', '[unk]']);
const BASE = 'jarvis-app://app/';
const bridge = () => window.jarvisDesktop || {};

let engine = null; // Promise<engine>
const live = new Set(); // SpeechRecognition instances that are started
let commandUntil = 0; // after a bare "Jarvis", or a click on the orb, the next utterance is a command
let sttOffUntil = 0;

const status = s => { try { bridge().status?.(s) } catch {} };

function loadScript(src) {
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('could not load ' + src)); document.head.append(s) });
}

async function boot() {
  status('Loading the offline wake-word model…');
  if (!window.Vosk) await loadScript(BASE + 'vendor/vosk.js');
  const blob = await (await fetch(BASE + 'assets/model.tar.gz')).blob();
  const model = new window.Vosk.Model(URL.createObjectURL(blob), -1);
  await new Promise((res, rej) => { model.on('load', m => (m.result ? res() : rej(new Error('model failed to load')))); model.on('error', m => rej(new Error(m.error))) });

  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
  const ctx = new AudioContext({ sampleRate: RATE });
  const src = ctx.createMediaStreamSource(stream);
  const proc = ctx.createScriptProcessor(2048, 1, 1); // 128 ms chunks
  const sink = ctx.createGain(); sink.gain.value = 0;
  src.connect(proc); proc.connect(sink); sink.connect(ctx.destination);

  const e = { model, ctx, stream, chunks: [], voiced: 0, hits: 0, floor: 0.004, busy: Promise.resolve() };
  const newWakeRec = () => {
    const r = new model.KaldiRecognizer(RATE, GRAMMAR);
    r.on('partialresult', m => {
      if (/jarvis/.test(m.result.partial)) { if (++e.hits === 2) { bridge().wake?.(); interim('Jarvis…') } }
    });
    r.on('result', m => utteranceEnded(e, m.result.text || ''));
    return r;
  };
  e.wakeRec = newWakeRec();

  proc.onaudioprocess = ev => {
    if (!live.size) { e.chunks = []; e.voiced = 0; e.hits = 0; return }
    const x = new Float32Array(ev.inputBuffer.getChannelData(0));
    let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i];
    const rms = Math.sqrt(s / x.length);
    if (rms > Math.max(0.012, e.floor * 3)) e.voiced++; else e.floor = e.floor * 0.95 + rms * 0.05;
    e.chunks.push(x);
    if (e.chunks.length > 120) e.chunks.splice(0, e.chunks.length - 120); // keep the last ~15 s
    e.wakeRec.acceptWaveformFloat(x, RATE);
  };
  if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
  status('Listening for "Jarvis"');
  return e;
}

function interim(text) { for (const r of live) r._emit(text, false) }

function utteranceEnded(e, grammarText) {
  const audio = concat(e.chunks), voiced = e.voiced, hits = e.hits;
  e.chunks = []; e.voiced = 0; e.hits = 0;
  const heardName = /jarvis/.test(grammarText);
  const isWake = heardName || hits >= 2;
  const isCommand = Date.now() < commandUntil;
  if ((!isWake && !isCommand) || voiced < 2 || !live.size) return;
  if (isWake) bridge().wake?.();
  // Transcribe one utterance at a time, in order.
  e.busy = e.busy.then(async () => {
    let text = await transcribe(e, audio).catch(() => null);
    if (text === null) return;
    text = text.trim().replace(/^[.,!?\s]+/, '');
    if (isWake && !isCommand && !WAKE.test(text)) {
      if (!heardName && text) return; // only a faint partial match, and the transcript has no "Jarvis": not for us
      text = 'Jarvis ' + text;
    }
    text = text.replace(/\btravis\b/i, 'Jarvis');
    if (!text) return;
    commandUntil = 0;
    if (appCommand(text)) return;
    // A bare "Jarvis": the UI answers "Yes?" and the next thing said is the command.
    if (!text.replace(WAKE, '').replace(/[^a-z0-9]/gi, '')) commandUntil = Date.now() + 15000;
    console.debug('[jarvis-desktop] heard:', text);
    for (const r of [...live]) r._emit(text, true);
  });
}

// A few things only the app can do, said out loud: "Jarvis, hide", "Jarvis, stay on top"...
function appCommand(text) {
  const t = text.replace(WAKE, '').replace(/^[\s,.!?]+|[\s.!?]+$/g, '').toLowerCase();
  const act = /^(please )?(hide|minimi[sz]e|go away|dismiss|go to the background|that'?s all|that will be all)( yourself| now| for now| please)?$/.test(t) ? 'hide'
    : /^(stay|keep|be|pin)( yourself)?( always)? (on top|in front)/.test(t) ? 'pin'
    : /^(stop|don'?t|no longer) (staying|stay|keeping|being)?\s*(on top|in front)/.test(t) ? 'unpin'
    : /^(open|show)( the| your)? (app |desktop )?settings$/.test(t) ? 'settings' : '';
  if (!act) return false;
  const line = { hide: 'Very well. Just say my name.', pin: 'I will stay on top.', unpin: 'Done.', settings: 'Opening my settings.' }[act];
  try { window.J?.say?.(line) } catch {}
  setTimeout(() => bridge().command?.(act), act === 'hide' ? 1400 : 0);
  return true;
}

async function transcribe(e, audio) {
  if (Date.now() > sttOffUntil) {
    try {
      const tok = localStorage.getItem('jarvis.serverToken') || '';
      const r = await fetch('/api/stt', { method: 'POST', headers: { 'content-type': 'audio/wav', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: wav(audio), signal: AbortSignal.timeout(12000) });
      if (r.ok) return (await r.json()).text || '';
      if (r.status === 503 || r.status === 404 || r.status === 401) sttOffUntil = Date.now() + 10 * 60000;
    } catch { sttOffUntil = Date.now() + 60000 }
  }
  // Offline fallback: run the full Vosk model over the same audio.
  return new Promise(res => {
    const r = new e.model.KaldiRecognizer(RATE);
    const t = setTimeout(() => res(''), 8000);
    r.on('result', m => { clearTimeout(t); res(m.result.text || ''); try { r.remove?.() } catch {} });
    for (let i = 0; i < audio.length; i += 4096) r.acceptWaveformFloat(audio.slice(i, i + 4096), RATE);
    r.retrieveFinalResult();
  });
}

function concat(chunks) {
  const out = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
  let o = 0; for (const c of chunks) { out.set(c, o); o += c.length }
  return out;
}

function wav(f32) {
  const b = new ArrayBuffer(44 + f32.length * 2), v = new DataView(b);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)) };
  str(0, 'RIFF'); v.setUint32(4, 36 + f32.length * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, f32.length * 2, true);
  for (let i = 0; i < f32.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, f32[i])) * 0x7fff, true);
  return new Blob([b], { type: 'audio/wav' });
}

/** The page clicked the orb, pressed space or the global hotkey: treat the next utterance as a command. */
export function expectCommand() { commandUntil = Date.now() + 12000 }

/** Called by the SpeechRecognition stand-in (preload.cjs) when the page starts listening. */
export async function attach(r) {
  try {
    engine ||= boot().catch(err => { engine = null; throw err });
    const e = await engine;
    if (r._stopped) return;
    if (!r.continuous) expectCommand();
    live.add(r);
    if (e.ctx.state === 'suspended') e.ctx.resume().catch(() => {});
    r._fire('start');
  } catch (err) {
    const denied = /denied|permission|NotAllowed/i.test(String(err && (err.name + err.message)));
    status(denied ? 'Microphone blocked' : 'Wake word unavailable: ' + (err.message || err));
    r._fire('error', { error: denied ? 'not-allowed' : 'audio-capture', message: String(err.message || err) });
    r._fire('end');
  }
}
export function detach(r) { live.delete(r) }
window.addEventListener('jarvis:listen', expectCommand);
