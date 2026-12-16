// Jarvis for Mac and Windows: an always-on window around the Jarvis web UI.
// - Lives in the tray / menu bar; closing the window only hides it.
// - Starts with your computer (on by default) and listens for "Jarvis" in the background.
// - Saying "Jarvis" brings the window to the front; global hotkey Ctrl/Cmd+Shift+J does the same.
// - Has the PC-control agent built in, so Jarvis can open apps, change volume, lock the screen...
import { app, BrowserWindow, Tray, Menu, globalShortcut, ipcMain, nativeImage, protocol, net, session, shell, safeStorage, systemPreferences, screen, Notification } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { runAgent, loadApps } from './agent.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const DEFAULT_SERVER = 'https://jarvis-production-9ac7636c.up.railway.app';
const DEFAULT_HOTKEY = 'CommandOrControl+Shift+J';
const RELEASES = 'https://github.com/blazejo7/jarvis/releases/latest';

if (!app.requestSingleInstanceLock()) app.quit();
app.setName('Jarvis');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
// Test hook (scripts/e2e.mjs): feed a WAV file as the microphone.
if (process.env.JARVIS_FAKE_MIC) { app.commandLine.appendSwitch('use-fake-device-for-media-stream'); app.commandLine.appendSwitch('use-fake-ui-for-media-stream'); app.commandLine.appendSwitch('use-file-for-fake-audio-capture', process.env.JARVIS_FAKE_MIC) }
if (process.env.JARVIS_USER_DATA) app.setPath('userData', process.env.JARVIS_USER_DATA);
protocol.registerSchemesAsPrivileged([{ scheme: 'jarvis-app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);

/* ---------- settings ---------- */
const cfgFile = () => path.join(app.getPath('userData'), 'config.json');
let cfg = { serverUrl: process.env.JARVIS_URL || DEFAULT_SERVER, hotkey: DEFAULT_HOTKEY, launchAtLogin: true, wakeWord: true, pcControl: true, alwaysOnTop: false };
function loadCfg() {
  try { cfg = { ...cfg, ...JSON.parse(fs.readFileSync(cfgFile(), 'utf8')) } } catch {}
  if (process.env.JARVIS_TOKEN && !cfg.tokenEnc && !cfg.token) setToken(process.env.JARVIS_TOKEN);
}
function saveCfg() { fs.mkdirSync(path.dirname(cfgFile()), { recursive: true }); fs.writeFileSync(cfgFile(), JSON.stringify(cfg, null, 2)) }
function getToken() {
  if (cfg.tokenEnc) { try { return safeStorage.decryptString(Buffer.from(cfg.tokenEnc, 'base64')) } catch { return '' } }
  return cfg.token || '';
}
function setToken(t) {
  delete cfg.token; delete cfg.tokenEnc;
  if (!t) return;
  if (safeStorage.isEncryptionAvailable()) cfg.tokenEnc = safeStorage.encryptString(t).toString('base64'); else cfg.token = t;
}

/* ---------- files served to the page as jarvis-app://app/... ---------- */
const FILES = {
  'speech.mjs': path.join(here, 'speech.mjs'),
  'setup.html': path.join(here, 'setup.html'),
  'offline.html': path.join(here, 'offline.html'),
  'vendor/vosk.js': () => require.resolve('vosk-browser/dist/vosk.js'),
  'assets/model.tar.gz': path.join(here, 'assets', 'model.tar.gz'),
  'icon.png': path.join(here, 'build', 'icon.png'),
};
const TYPES = { mjs: 'text/javascript', js: 'text/javascript', html: 'text/html', gz: 'application/gzip', png: 'image/png' };
function serveAppFiles() {
  protocol.handle('jarvis-app', async req => {
    const u = new URL(req.url), key = u.pathname.replace(/^\/+/, '');
    let file = u.host === 'app' ? FILES[key] : null;
    if (typeof file === 'function') file = file();
    if (!file || !fs.existsSync(file)) return new Response('not found', { status: 404 });
    const r = await net.fetch(pathToFileURL(file).href);
    return new Response(r.body, { headers: { 'content-type': TYPES[file.split('.').pop()] || 'application/octet-stream', 'access-control-allow-origin': '*', 'cache-control': 'no-cache' } });
  });
}

/* ---------- the window ---------- */
let win = null, setupWin = null, tray = null, quitting = false, statusText = 'Starting…';
const serverOrigin = () => { try { return new URL(cfg.serverUrl).origin } catch { return '' } };

function createWindow(show) {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  win = new BrowserWindow({
    width: Math.min(1280, Math.round(width * 0.8)), height: Math.min(820, Math.round(height * 0.85)), minWidth: 360, minHeight: 360,
    show: false, backgroundColor: '#000000', title: 'Jarvis', icon: path.join(here, 'build', 'icon.png'), alwaysOnTop: !!cfg.alwaysOnTop,
    titleBarStyle: 'hidden', ...(process.platform === 'darwin' ? { trafficLightPosition: { x: 14, y: 12 } } : { titleBarOverlay: { color: '#00000000', symbolColor: '#c9a9ad', height: 32 } }),
    webPreferences: { preload: path.join(here, 'preload.cjs'), contextIsolation: true, sandbox: true, backgroundThrottling: false, spellcheck: false },
  });
  win.removeMenu?.();
  win.on('close', e => { if (!quitting) { e.preventDefault(); win.hide() } });
  win.once('ready-to-show', () => { if (show) win.show() });
  win.webContents.on('dom-ready', () => {
    // A thin invisible strip to drag the window by; the page itself stays untouched.
    win.webContents.executeJavaScript(`(()=>{if(document.getElementById('jd-drag'))return;const d=document.createElement('div');d.id='jd-drag';d.style.cssText='position:fixed;top:0;left:0;right:160px;height:26px;-webkit-app-region:drag;z-index:2147483646';document.documentElement.append(d)})()`).catch(() => {});
  });
  if (process.env.JARVIS_DEBUG) {
    win.webContents.on('console-message', e => console.log('[page]', e.message));
    setInterval(() => win?.webContents.executeJavaScript(`[...document.querySelectorAll('#log p')].map(p=>p.className+': '+p.textContent).join(' | ')`).then(t => t && console.log('[log]', t)).catch(() => {}), 10000);
  }
  win.webContents.on('did-fail-load', (e, code, desc, url, isMain) => { if (isMain && code !== -3) win.loadURL('jarvis-app://app/offline.html?u=' + encodeURIComponent(cfg.serverUrl)) });
  // Links to other sites open in the normal browser.
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' } });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(serverOrigin()) && !url.startsWith('jarvis-app:')) { e.preventDefault(); shell.openExternal(url) } });
  win.loadURL(cfg.serverUrl);
}

function summon({ talk = false } = {}) {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show(); win.focus();
  if (process.platform === 'darwin') app.focus({ steal: true });
  if (talk) win.webContents.executeJavaScript(`window.dispatchEvent(new Event('jarvis:listen'));document.getElementById('boot')?.click();document.dispatchEvent(new KeyboardEvent('keydown',{key:' ',code:'Space',bubbles:true}))`).catch(() => {});
}

function hotkey() {
  globalShortcut.unregisterAll();
  const ok = cfg.hotkey && globalShortcut.register(cfg.hotkey, () => { if (win?.isVisible() && win.isFocused()) win.hide(); else summon({ talk: true }) });
  if (cfg.hotkey && !ok) statusText = `Hotkey ${cfg.hotkey} is taken by another app`;
}

function loginItem() {
  if (!app.isPackaged) return; // don't register the dev build
  app.setLoginItemSettings({ openAtLogin: !!cfg.launchAtLogin, args: ['--hidden'] });
}
const startedHidden = () => process.argv.includes('--hidden') || app.getLoginItemSettings().wasOpenedAtLogin;

/* ---------- PC control agent ---------- */
let agentStop = null, agentState = 'off';
function startAgent() {
  agentStop?.abort(); agentStop = null; agentState = 'off';
  const token = getToken();
  if (!cfg.pcControl || !token || !cfg.serverUrl) return refreshTray();
  const ac = new AbortController(); agentStop = ac;
  loadApps(path.join(app.getPath('userData'), 'jarvis-apps.json'));
  agentState = 'connecting'; refreshTray();
  runAgent({ url: cfg.serverUrl, token, signal: ac.signal, log: () => {}, onStatus: s => { agentState = s; refreshTray() } }).then(r => { if (r === 'bad-token') { agentState = 'bad-token'; refreshTray() } });
}

/* ---------- tray ---------- */
function trayIcon() {
  const f = process.platform === 'darwin' ? 'trayTemplate.png' : 'tray.png';
  const img = nativeImage.createFromPath(path.join(here, 'build', f));
  if (process.platform === 'darwin') img.setTemplateImage(true);
  return img.isEmpty() ? nativeImage.createFromPath(path.join(here, 'build', 'icon.png')).resize({ width: 18, height: 18 }) : img;
}
function refreshTray() {
  if (!tray) return;
  const key = (cfg.hotkey || '').replace('CommandOrControl', process.platform === 'darwin' ? 'Cmd' : 'Ctrl');
  const pc = { off: 'off', connecting: 'connecting…', online: 'connected', offline: 'reconnecting…', 'bad-token': 'wrong token' }[agentState] || agentState;
  tray.setToolTip(`Jarvis: ${statusText}`);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: `Jarvis ${app.getVersion()}: ${statusText}`, enabled: false },
    { type: 'separator' },
    { label: 'Show Jarvis', accelerator: cfg.hotkey || undefined, click: () => summon() },
    { label: 'Talk to Jarvis', click: () => summon({ talk: true }) },
    { type: 'separator' },
    { label: 'Listen for "Jarvis"', type: 'checkbox', checked: cfg.wakeWord, click: m => update({ wakeWord: m.checked }) },
    { label: 'Keep on top of other windows', type: 'checkbox', checked: cfg.alwaysOnTop, click: m => update({ alwaysOnTop: m.checked }) },
    { label: 'Start with my computer', type: 'checkbox', checked: cfg.launchAtLogin, click: m => update({ launchAtLogin: m.checked }) },
    { label: `Let Jarvis control this computer (${pc})`, type: 'checkbox', checked: cfg.pcControl, click: m => update({ pcControl: m.checked }) },
    { type: 'separator' },
    { label: 'Settings…', click: openSetup },
    { label: 'Reload', click: () => win?.loadURL(cfg.serverUrl) },
    ...(updateUrl ? [{ label: 'Update available: download', click: () => shell.openExternal(updateUrl) }] : []),
    { label: `Hotkey: ${key || 'none'}`, enabled: false },
    { label: 'Quit Jarvis', click: () => { quitting = true; app.quit() } },
  ]));
}

/* ---------- applying changes (tray, settings window, or voice) ---------- */
function update(patch, { reload = false } = {}) {
  const before = { ...cfg };
  if ('token' in patch) { setToken(patch.token); delete patch.token }
  Object.assign(cfg, patch); saveCfg();
  if (before.hotkey !== cfg.hotkey) hotkey();
  if (before.launchAtLogin !== cfg.launchAtLogin) loginItem();
  if (win && before.alwaysOnTop !== cfg.alwaysOnTop) win.setAlwaysOnTop(!!cfg.alwaysOnTop);
  startAgent();
  if (reload || before.wakeWord !== cfg.wakeWord || before.serverUrl !== cfg.serverUrl) win?.loadURL(cfg.serverUrl);
  refreshTray();
}

function openSetup() {
  if (setupWin) return setupWin.focus();
  setupWin = new BrowserWindow({ width: 460, height: 700, resizable: false, backgroundColor: '#050203', title: 'Jarvis settings', titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default', autoHideMenuBar: true, parent: win?.isVisible() ? win : undefined,
    webPreferences: { preload: path.join(here, 'setup-preload.cjs'), contextIsolation: true, sandbox: true } });
  setupWin.removeMenu?.();
  setupWin.on('closed', () => { setupWin = null });
  setupWin.loadURL('jarvis-app://app/setup.html');
}

/* ---------- updates ---------- */
let updateUrl = '';
async function checkUpdates() {
  if (!app.isPackaged) return;
  if (process.platform === 'win32') {
    try { const { autoUpdater } = require('electron-updater'); autoUpdater.autoDownload = true; autoUpdater.autoInstallOnAppQuit = true; await autoUpdater.checkForUpdates(); return } catch {}
  }
  // macOS builds are not signed by Apple, so they can't self-update: offer the download instead.
  try {
    const r = await net.fetch('https://api.github.com/repos/blazejo7/jarvis/releases/latest', { headers: { accept: 'application/vnd.github+json' } });
    const tag = String((await r.json()).tag_name || '').replace(/^\D+/, '');
    const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0) } return false };
    if (tag && newer(tag, app.getVersion())) { updateUrl = RELEASES; refreshTray(); if (Notification.isSupported()) new Notification({ title: 'Jarvis update ready', body: `Version ${tag} is out. Open the tray menu to download it.` }).show() }
  } catch {}
}

/* ---------- IPC ---------- */
ipcMain.on('jarvis:page-config', e => { e.returnValue = { version: app.getVersion(), token: e.sender === win?.webContents ? getToken() : '', wakeWord: cfg.wakeWord } });
ipcMain.on('jarvis:wake', e => { if (e.sender === win?.webContents && !(win.isVisible() && win.isFocused())) summon() });
ipcMain.on('jarvis:status', (e, s) => { statusText = s; if (process.env.JARVIS_DEBUG) console.log('[status]', s); refreshTray() });
ipcMain.on('jarvis:settings', () => openSetup());
ipcMain.on('jarvis:command', (e, c) => {
  if (e.sender !== win?.webContents) return;
  if (c === 'hide') win.hide();
  else if (c === 'pin') update({ alwaysOnTop: true });
  else if (c === 'unpin') update({ alwaysOnTop: false });
  else if (c === 'settings') openSetup();
});
ipcMain.handle('setup:get', e => (e.sender === setupWin?.webContents ? { serverUrl: cfg.serverUrl, hasToken: !!getToken(), hotkey: cfg.hotkey, launchAtLogin: cfg.launchAtLogin, wakeWord: cfg.wakeWord, pcControl: cfg.pcControl, platform: process.platform, version: app.getVersion() } : null));
ipcMain.handle('setup:save', async (e, v) => {
  if (e.sender !== setupWin?.webContents || !v) return { error: 'not allowed' };
  let url;
  try { url = new URL(String(v.serverUrl || '').trim()); if (!/^https?:$/.test(url.protocol)) throw 0 } catch { return { error: 'That server address does not look right.' } }
  const token = String(v.token || '').trim();
  // Check the token against the server before saving it.
  if (token) {
    try {
      const r = await net.fetch(url.origin + '/api/memory', { headers: { authorization: 'Bearer ' + token } });
      if (r.status === 401) return { error: 'The server did not accept that token.' };
    } catch { return { error: 'Could not reach that server.' } }
  }
  const hk = String(v.hotkey || '').trim();
  const patch = { serverUrl: url.origin, hotkey: hk, launchAtLogin: !!v.launchAtLogin, wakeWord: !!v.wakeWord, pcControl: !!v.pcControl };
  if (token) patch.token = token;
  update(patch, { reload: true });
  setTimeout(() => { setupWin?.close(); summon() }, 300);
  return { ok: true };
});

/* ---------- start ---------- */
app.on('second-instance', () => summon());
app.on('activate', () => summon());
app.on('before-quit', () => { quitting = true });
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => {}); // stay in the tray

app.whenReady().then(async () => {
  loadCfg();
  serveAppFiles();
  const allowed = new Set(['media', 'notifications', 'clipboard-sanitized-write', 'fullscreen', 'geolocation']);
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb, d) => cb(allowed.has(perm) && String(d?.requestingUrl || wc.getURL()).startsWith(serverOrigin())));
  session.defaultSession.setPermissionCheckHandler((wc, perm, reqOrigin) => allowed.has(perm) && String(reqOrigin || '').startsWith(serverOrigin()));
  if (process.platform === 'darwin') await systemPreferences.askForMediaAccess('microphone').catch(() => {});
  tray = new Tray(trayIcon());
  tray.on('click', () => (process.platform === 'darwin' ? null : summon()));
  hotkey(); loginItem(); refreshTray();
  createWindow(!startedHidden() && !!getToken());
  if (!getToken()) openSetup();
  startAgent();
  setTimeout(checkUpdates, 15000);
  setInterval(checkUpdates, 6 * 3600e3);
});
