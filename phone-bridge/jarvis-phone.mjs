#!/usr/bin/env node
// Jarvis phone bridge: lets Jarvis use real apps (Grab, Uber, Bolt...) on a spare phone.
// Runs on any computer next to the phone (or a Raspberry Pi). No npm install needed: Node 20+ only.
//
//   Android: USB or wireless debugging + `adb` (Android platform-tools).
//   iPhone:  a Mac running WebDriverAgent (Xcode); set PLATFORM=ios and WDA_URL. Experimental.
//
//   JARVIS_URL=https://your-jarvis.up.railway.app JARVIS_TOKEN=... node jarvis-phone.mjs
//
// The bridge only carries out single taps and swipes that the Jarvis server chooses. The server
// refuses any tap that books or pays until Szymon approves the price, so the bridge never decides.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
const URL_ = (process.env.JARVIS_URL || '').replace(/\/$/, '');
const TOKEN = process.env.JARVIS_TOKEN || '';
const PLATFORM = (process.env.PLATFORM || 'android').toLowerCase();
const SERIAL = process.env.ANDROID_SERIAL || '';
const WDA = (process.env.WDA_URL || 'http://localhost:8100').replace(/\/$/, '');

const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toLocaleTimeString(), ...a);

async function api(path, body) {
  const r = await fetch(URL_ + path, {
    method: body ? 'POST' : 'GET',
    headers: { authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
  return r.json();
}

// ---------------- Android (adb) ----------------
const adb = (args, opts = {}) => run('adb', [...(SERIAL ? ['-s', SERIAL] : []), ...args], { maxBuffer: 32 << 20, ...opts });
const q = s => "'" + String(s).replace(/'/g, "'\\''") + "'"; // quote for the device shell

export function parseUI(xml) {
  const out = [];
  for (const m of xml.matchAll(/<node\b([^>]*?)\/?>/g)) {
    const a = {};
    for (const [, k, v] of m[1].matchAll(/([\w-]+)="([^"]*)"/g)) a[k] = v.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#10;/g, ' ');
    const b = (a.bounds || '').match(/\[(\d+),(\d+)\]\[(\d+),(\d+)\]/);
    if (!b) continue;
    const box = b.slice(1).map(Number);
    if (box[2] - box[0] < 4 || box[3] - box[1] < 4) continue;
    const click = a.clickable === 'true', edit = /EditText/.test(a.class || '');
    if (!a.text && !a['content-desc'] && !click && !edit) continue;
    out.push({ text: (a.text || '').slice(0, 80), desc: (a['content-desc'] || '').slice(0, 80), id: a['resource-id'] || '', click, edit, b: box, cx: (box[0] + box[2]) >> 1, cy: (box[1] + box[3]) >> 1 });
  }
  return out;
}

const android = {
  async info() { const { stdout } = await adb(['shell', 'getprop', 'ro.product.model']); return stdout.trim() },
  async size() { const { stdout } = await adb(['shell', 'wm', 'size']); const m = stdout.match(/(\d+)x(\d+)\s*$/m); return { width: +m[1], height: +m[2] } },
  async capture() {
    const [{ stdout: png }, ui, size] = await Promise.all([
      adb(['exec-out', 'screencap', '-p'], { encoding: 'buffer' }),
      adb(['exec-out', 'uiautomator', 'dump', '/dev/tty']).then(r => parseUI(r.stdout)).catch(() => []),
      android.size(),
    ]);
    return { image: png.toString('base64'), ui, ...size };
  },
  wake: () => adb(['shell', 'input', 'keyevent', '224']),
  launch: pkg => adb(['shell', 'monkey', '-p', pkg, '-c', 'android.intent.category.LAUNCHER', '1']),
  openUrl: url => adb(['shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', q(url)]),
  tap: (x, y) => adb(['shell', 'input', 'tap', String(Math.round(x)), String(Math.round(y))]),
  type: text => adb(['shell', 'input', 'text', q(String(text).replace(/ /g, '%s'))]),
  back: () => adb(['shell', 'input', 'keyevent', '4']),
  async swipe(dir) {
    const { width: w, height: h } = await android.size();
    const [x1, y1, x2, y2] = { up: [w / 2, h * .7, w / 2, h * .3], down: [w / 2, h * .3, w / 2, h * .7], left: [w * .8, h / 2, w * .2, h / 2], right: [w * .2, h / 2, w * .8, h / 2] }[dir];
    return adb(['shell', 'input', 'swipe', ...[x1, y1, x2, y2].map(v => String(Math.round(v))), '300']);
  },
};

// ---------------- iPhone (WebDriverAgent) ----------------
let sid = '', scale = 1;
async function wda(method, path, body) {
  const r = await fetch(WDA + path, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`WDA ${path}: ${j.value?.message || r.status}`);
  return j;
}
const s = p => `/session/${sid}${p}`;
function flatten(n, out = []) {
  if (!n) return out;
  const r = n.rect || {};
  const label = n.label || n.name || n.value || '';
  if ((label || /Button|TextField|Cell/.test(n.type || '')) && r.width > 2 && r.height > 2 && n.isVisible !== '0') {
    const box = [r.x, r.y, r.x + r.width, r.y + r.height].map(v => Math.round(v * scale));
    out.push({ text: String(label).slice(0, 80), desc: '', id: n.type || '', click: /Button|Cell|Link/.test(n.type || ''), edit: /TextField|SecureTextField/.test(n.type || ''), b: box, cx: (box[0] + box[2]) >> 1, cy: (box[1] + box[3]) >> 1 });
  }
  for (const c of n.children || []) flatten(c, out);
  return out;
}
const ios = {
  async info() { const st = await wda('GET', '/status'); const j = await wda('POST', '/session', { capabilities: {} }); sid = j.sessionId || j.value?.sessionId; return 'iPhone ' + (st.value?.os?.version || '') },
  async capture() {
    const [shot, src, win] = await Promise.all([wda('GET', '/screenshot'), wda('GET', s('/source?format=json')), wda('GET', s('/window/size'))]);
    const png = Buffer.from(shot.value, 'base64');
    const width = png.readUInt32BE(16), height = png.readUInt32BE(20);
    scale = width / win.value.width;
    return { image: shot.value, ui: flatten(src.value), width, height };
  },
  wake: () => wda('POST', '/wda/unlock').catch(() => {}),
  launch: bundleId => wda('POST', s('/wda/apps/launch'), { bundleId }),
  openUrl: url => wda('POST', s('/url'), { url }),
  tap: (x, y) => wda('POST', s('/wda/tap'), { x: x / scale, y: y / scale }).catch(() => wda('POST', s('/wda/tap/0'), { x: x / scale, y: y / scale })),
  type: text => wda('POST', s('/wda/keys'), { value: [...String(text)] }),
  back: async () => { const w = (await wda('GET', s('/window/size'))).value; return wda('POST', s('/wda/dragfromtoforduration'), { fromX: 3, fromY: w.height / 2, toX: w.width * .7, toY: w.height / 2, duration: .2 }) },
  async swipe(dir) {
    const { width: w, height: h } = (await wda('GET', s('/window/size'))).value;
    const [fromX, fromY, toX, toY] = { up: [w / 2, h * .7, w / 2, h * .3], down: [w / 2, h * .3, w / 2, h * .7], left: [w * .8, h / 2, w * .2, h / 2], right: [w * .2, h / 2, w * .8, h / 2] }[dir];
    return wda('POST', s('/wda/dragfromtoforduration'), { fromX, fromY, toX, toY, duration: .3 });
  },
};

const phone = PLATFORM === 'ios' ? ios : android;

async function doTask(task) {
  log(`Task ${task.id}: ${task.app}`);
  await phone.wake().catch(() => {});
  if (task.start_url) await phone.openUrl(task.start_url).catch(e => log('deep link failed, opening app:', e.message));
  if (!task.start_url && task.package) await phone.launch(task.package).catch(e => log('launch failed:', e.message));
  await sleep(3500);
  for (;;) {
    const screen = await phone.capture();
    const act = await api(`/api/device/tasks/${task.id}/step`, screen);
    if (act.error) log('server:', act.error);
    if (act.name === 'stop') { log(`Task ${task.id} ${act.status}`); return }
    log('→', act.name, JSON.stringify(act.input || {}));
    const i = act.input || {};
    if (act.name === 'tap_xy') await phone.tap(i.x, i.y);
    else if (act.name === 'type') await phone.type(i.text);
    else if (act.name === 'swipe') await phone.swipe(i.direction);
    else if (act.name === 'back') await phone.back();
    else if (act.name === 'wait') { await sleep(Math.min(10, Math.max(0, i.seconds || 0)) * 1000); continue }
    await sleep(1200); // let the app react, and keep a human pace
  }
}

async function main() {
  if (!URL_ || !TOKEN) { console.error('Set JARVIS_URL and JARVIS_TOKEN.'); process.exit(1) }
  const model = await phone.info().catch(e => { console.error(PLATFORM === 'ios' ? 'Cannot reach WebDriverAgent at ' + WDA : 'No phone found. Plug it in, allow USB debugging, and check `adb devices`.', '\n', e.message); process.exit(1) });
  log(`Jarvis phone bridge online: ${model} (${PLATFORM}) -> ${URL_}`);
  for (;;) {
    try {
      const { task } = await api(`/api/device/next?platform=${PLATFORM}&model=${encodeURIComponent(model)}`);
      if (task) await doTask(task).catch(e => { log('task error:', e.message); return api(`/api/device/tasks/${task.id}/cancel`, {}).catch(() => {}) });
    } catch (e) { log('server unreachable:', e.message); await sleep(5000) }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main();
