#!/usr/bin/env node
// Jarvis desktop agent: lets Jarvis control this computer (open sites and apps, volume,
// media keys, lock, notifications, and, after you say yes, sleep/restart/shutdown).
// It dials OUT to your Jarvis server, so no ports are opened on this machine, and it only
// knows the fixed actions below: Jarvis cannot run arbitrary commands here.
//
//   node jarvis-desktop.mjs https://your-jarvis.up.railway.app YOUR_JARVIS_TOKEN
//
// (or set JARVIS_URL and JARVIS_TOKEN). Needs Node 20+. No npm install.
// Optional: jarvis-apps.json next to this file maps names to commands, e.g.
//   { "spotify": "C:/Users/me/AppData/Roaming/Spotify/Spotify.exe", "code": "code" }
import { execFile, spawn } from 'node:child_process';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const URL_ = (process.argv[2] || process.env.JARVIS_URL || '').replace(/\/$/, '');
const TOKEN = process.argv[3] || process.env.JARVIS_TOKEN || '';
if (!URL_ || !TOKEN) { console.error('Usage: node jarvis-desktop.mjs <JARVIS_URL> <JARVIS_TOKEN>'); process.exit(1) }

const P = process.platform; // win32 | darwin | linux
const here = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_APPS = {
  win32: { chrome: 'chrome', edge: 'msedge', notepad: 'notepad', calculator: 'calc', explorer: 'explorer', 'file explorer': 'explorer', spotify: 'spotify', vscode: 'code', 'vs code': 'code', word: 'winword', excel: 'excel', outlook: 'outlook', teams: 'ms-teams', paint: 'mspaint', settings: 'ms-settings:' },
  darwin: { chrome: 'Google Chrome', safari: 'Safari', finder: 'Finder', notes: 'Notes', calculator: 'Calculator', spotify: 'Spotify', music: 'Music', mail: 'Mail', calendar: 'Calendar', messages: 'Messages', vscode: 'Visual Studio Code', 'vs code': 'Visual Studio Code', terminal: 'Terminal', slack: 'Slack', whatsapp: 'WhatsApp' },
  linux: { chrome: 'google-chrome', firefox: 'firefox', files: 'nautilus', calculator: 'gnome-calculator', spotify: 'spotify', vscode: 'code', 'vs code': 'code', terminal: 'gnome-terminal' },
}[P] || {};
let APPS = DEFAULT_APPS;
try { APPS = { ...DEFAULT_APPS, ...JSON.parse(fs.readFileSync(path.join(here, 'jarvis-apps.json'), 'utf8')) } } catch {}

const run = (cmd, args = []) => new Promise((res, rej) => execFile(cmd, args, { timeout: 10000, windowsHide: true }, (e, out) => (e ? rej(e) : res(String(out).trim()))));
const detach = (cmd, args = []) => { const c = spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: true }); c.on('error', () => {}); c.unref() };
const ps = script => run('powershell', ['-NoProfile', '-NonInteractive', '-Command', script]);
const winKey = (code, times = 1) => ps(`$w=New-Object -ComObject WScript.Shell; 1..${times} | % { $w.SendKeys([char]${code}) }`);
const osa = script => run('osascript', ['-e', script]);
const appFor = name => APPS[String(name || '').toLowerCase().trim()];

const handlers = {
  async status() { return { ok: true, say: `${os.hostname()} is online, ${Math.round(os.freemem() / 1e9)} of ${Math.round(os.totalmem() / 1e9)} gigabytes of memory free.` } },
  async open_url({ target }) {
    const u = new URL(/^https?:\/\//i.test(target) ? target : 'https://' + target);
    if (!/^https?:$/.test(u.protocol)) throw new Error('Only web links.');
    if (P === 'win32') detach('rundll32', ['url.dll,FileProtocolHandler', u.href]); else detach(P === 'darwin' ? 'open' : 'xdg-open', [u.href]);
    return { ok: true, say: `Opened ${u.hostname}.` };
  },
  async open_app({ target }) {
    const app = appFor(target);
    if (!app) return { error: `I don't know an app called ${target} on this computer. Known: ${Object.keys(APPS).join(', ')}. Add it to jarvis-apps.json.` };
    if (P === 'win32') detach('cmd', ['/c', 'start', '""', app]); else if (P === 'darwin') detach('open', ['-a', app]); else detach(app);
    return { ok: true, say: `Opening ${target}.` };
  },
  async close_app({ target }) {
    const app = appFor(target);
    if (!app) return { error: `I don't know an app called ${target}.` };
    if (P === 'win32') await run('taskkill', ['/IM', path.basename(app).replace(/(\.exe)?$/i, '.exe')]);
    else if (P === 'darwin') await osa(`tell application "${app.replace(/"/g, '')}" to quit`);
    else await run('pkill', ['-x', path.basename(app)]);
    return { ok: true, say: `Closed ${target}.` };
  },
  async volume({ target }) {
    const t = String(target).toLowerCase(), n = Math.max(0, Math.min(100, parseInt(t, 10)));
    if (P === 'win32') {
      if (t === 'mute') await winKey(173); else if (t === 'up') await winKey(175, 5); else if (t === 'down') await winKey(174, 5);
      else if (!isNaN(n)) { await winKey(174, 50); await winKey(175, Math.round(n / 2)) }
    } else if (P === 'darwin') {
      if (t === 'mute') await osa('set volume output muted not (output muted of (get volume settings))');
      else await osa(t === 'up' ? 'set volume output volume ((output volume of (get volume settings)) + 10)' : t === 'down' ? 'set volume output volume ((output volume of (get volume settings)) - 10)' : `set volume output volume ${n}`);
    } else await run('pactl', ['set-sink-' + (t === 'mute' ? 'mute' : 'volume'), '@DEFAULT_SINK@', t === 'mute' ? 'toggle' : t === 'up' ? '+10%' : t === 'down' ? '-10%' : `${n}%`]);
    return { ok: true, say: t === 'mute' ? 'Muted.' : isNaN(n) ? `Volume ${t}.` : `Volume at ${n} percent.` };
  },
  async media({ target }) {
    const t = String(target).toLowerCase();
    const k = { play_pause: [179, 'playpause', 'play-pause'], next: [176, 'next track', 'next'], previous: [177, 'previous track', 'previous'] }[t];
    if (!k) return { error: 'Use play_pause, next or previous.' };
    if (P === 'win32') await winKey(k[0]); else if (P === 'darwin') await osa(`tell application "Spotify" to ${k[1]}`).catch(() => osa(`tell application "Music" to ${k[1]}`)); else await run('playerctl', [k[2]]);
    return { ok: true, say: 'Done.' };
  },
  async lock() {
    if (P === 'win32') await run('rundll32.exe', ['user32.dll,LockWorkStation']); else if (P === 'darwin') await run('pmset', ['displaysleepnow']); else await run('loginctl', ['lock-session']);
    return { ok: true, say: 'Locked.' };
  },
  async notify({ target }) {
    const msg = String(target).slice(0, 200);
    if (P === 'win32') await ps(`Add-Type -AssemblyName PresentationFramework; [void][System.Windows.MessageBox]::Show('${msg.replace(/'/g, "''")}', 'Jarvis')`).catch(() => {});
    else if (P === 'darwin') await osa(`display notification ${JSON.stringify(msg)} with title "Jarvis"`);
    else await run('notify-send', ['Jarvis', msg]);
    return { ok: true, say: 'Shown on your screen.' };
  },
  // These three only arrive after you said yes on the server's approval gate.
  async sleep() { if (P === 'win32') detach('rundll32.exe', ['powrprof.dll,SetSuspendState', '0,1,0']); else if (P === 'darwin') detach('pmset', ['sleepnow']); else detach('systemctl', ['suspend']); return { ok: true, say: 'Going to sleep.' } },
  async restart() { if (P === 'win32') detach('shutdown', ['/r', '/t', '5']); else if (P === 'darwin') detach('osascript', ['-e', 'tell app "System Events" to restart']); else detach('systemctl', ['reboot']); return { ok: true, say: 'Restarting in a few seconds.' } },
  async shutdown() { if (P === 'win32') detach('shutdown', ['/s', '/t', '5']); else if (P === 'darwin') detach('osascript', ['-e', 'tell app "System Events" to shut down']); else detach('systemctl', ['poweroff']); return { ok: true, say: 'Shutting down in a few seconds.' } },
};

const post = (p, body) => fetch(URL_ + p, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + TOKEN }, body: JSON.stringify(body), signal: AbortSignal.timeout(40000) });
console.log(`Jarvis desktop agent: connecting to ${URL_} as ${os.hostname()} (${P}). Ctrl+C to stop.`);
for (;;) {
  try {
    const r = await post('/api/desktop/poll', { platform: P, host: os.hostname(), apps: Object.keys(APPS) });
    if (r.status === 401) { console.error('Wrong JARVIS_TOKEN.'); process.exit(1) }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    for (const c of (await r.json()).commands || []) {
      let result;
      try { result = handlers[c.action] ? await handlers[c.action](c.args || {}) : { error: 'unknown action' } } catch (e) { result = { error: String(e.message || e) } }
      console.log(new Date().toLocaleTimeString(), c.action, c.args?.target || '', '->', result.say || result.error);
      await post('/api/desktop/result', { id: c.id, result }).catch(() => {});
    }
  } catch (e) { console.error('reconnecting:', e.message); await new Promise(s => setTimeout(s, 5000)) }
}
