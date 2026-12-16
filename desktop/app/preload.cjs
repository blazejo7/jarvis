// Runs before the Jarvis web UI loads. It (1) gives the page a small bridge to the app,
// (2) puts your server token where the web UI looks for it, and (3) swaps in a SpeechRecognition
// that works inside the app (Chromium in Electron has no Google speech service): see speech.mjs.
const { contextBridge, ipcRenderer } = require('electron');

const cfg = ipcRenderer.sendSync('jarvis:page-config') || {};

contextBridge.exposeInMainWorld('jarvisDesktop', {
  version: cfg.version,
  platform: process.platform,
  wake: () => ipcRenderer.send('jarvis:wake'),
  status: s => ipcRenderer.send('jarvis:status', String(s).slice(0, 120)),
  openSettings: () => ipcRenderer.send('jarvis:settings'),
  command: c => ipcRenderer.send('jarvis:command', String(c)),
});

function install(cfg) {
  try { if (cfg.token && localStorage.getItem('jarvis.serverToken') !== cfg.token) localStorage.setItem('jarvis.serverToken', cfg.token) } catch {}
  addEventListener('DOMContentLoaded', () => document.documentElement.classList.add('jarvis-desktop'));
  if (!cfg.wakeWord) return; // keep the browser's own recogniser (it will not work; the hotkey + "/" still do)
  const engine = () => import('jarvis-app://app/speech.mjs');
  class DesktopSpeechRecognition extends EventTarget {
    constructor() { super(); this.lang = 'en-US'; this.continuous = false; this.interimResults = false; this.maxAlternatives = 1; this._stopped = false; this._on = false }
    start() { if (this._on) throw new DOMException('already started', 'InvalidStateError'); this._on = true; this._stopped = false; engine().then(m => m.attach(this)).catch(e => { this._fire('error', { error: 'audio-capture', message: String(e) }); this._end() }) }
    stop() { this._end() }
    abort() { this._end() }
    _end() { if (!this._on) return; this._on = false; this._stopped = true; engine().then(m => m.detach(this)).catch(() => {}); setTimeout(() => this._fire('end'), 0) }
    _fire(type, extra = {}) { const ev = Object.assign(new Event(type), extra); this.dispatchEvent(ev); try { this['on' + type]?.(ev) } catch (e) { console.error(e) } }
    _emit(transcript, isFinal) {
      if (!this._on || (!isFinal && !this.interimResults)) return;
      const alt = { transcript, confidence: 0.9 }, res = Object.assign([alt], { isFinal, item: i => res[i] });
      const results = Object.assign([res], { item: i => results[i] });
      this._fire('result', { resultIndex: 0, results });
      if (isFinal && !this.continuous) this._end();
    }
  }
  Object.defineProperty(window, 'SpeechRecognition', { value: DesktopSpeechRecognition, configurable: true, writable: true });
  Object.defineProperty(window, 'webkitSpeechRecognition', { value: DesktopSpeechRecognition, configurable: true, writable: true });
  // The app starts straight away: skip the "click to start" boot screen once it is on the page.
  if (cfg.autoStart) addEventListener('DOMContentLoaded', () => setTimeout(() => document.getElementById('boot')?.click(), 1600));
}

contextBridge.executeInMainWorld({ func: install, args: [{ token: cfg.token || '', wakeWord: cfg.wakeWord !== false, autoStart: true }] });
