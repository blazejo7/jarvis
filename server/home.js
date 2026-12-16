// Smart home: Home Assistant when HA_URL + HA_TOKEN are set, a demo house until then.
//   GET  /api/home            -> { mode, rooms, devices, scenes, summary }
//   POST /api/home/act        -> { id | target, action, value, confirm }   (unlock / open gate need confirm: true)
//   POST /api/home/scene      -> { scene }
// Brain tools: home_status, home_control, home_scene. Each opens the hologram floor plan on screen.
// Unlocking a door or opening the gate on a real house waits for your yes (approvals).
import { demoHome, resolve, plan, applyPatch, tickDemo, summary, autoLayout, sceneId, sceneSteps, RISKY, CONTROLLABLE, SCENES } from '../skills/home-core.mjs';
import { kv } from './memory.js';
import { registerTools } from './tools.js';

const env = k => (process.env[k] || '').trim();
export const haReady = () => !!(env('HA_URL') && env('HA_TOKEN'));
const base = () => env('HA_URL').replace(/\/+$/, '');

/* ---------- demo house (state kept across restarts) ---------- */
let demo = null;
function demoState() {
  if (!demo) {
    demo = demoHome();
    const saved = kv.get('home.demo');
    if (saved) for (const s of saved) applyPatch(demo, s.id, { state: s.state, attrs: s.attrs });
  }
  return demo;
}
const saveDemo = () => kv.set('home.demo', demo.devices.map(({ id, state, attrs }) => ({ id, state, attrs })));
let lastTick = Date.now();

/* ---------- Home Assistant ---------- */
async function ha(path, body, ms = 8000) {
  const r = await fetch(base() + path, {
    method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(ms),
    headers: { authorization: 'Bearer ' + env('HA_TOKEN'), 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw new Error(`Home Assistant said HTTP ${r.status}${r.status === 401 ? ' (check HA_TOKEN)' : ''}`);
  const type = r.headers.get('content-type') || '';
  return type.includes('json') ? r.json() : r.text();
}
const AREA_TEMPLATE = "{% set ns = namespace(o=[]) %}{% for a in areas() %}{% set ns.o = ns.o + [{'id': a, 'name': area_name(a), 'e': area_entities(a) + (area_devices(a) | map('device_entities') | sum(start=[]))}] %}{% endfor %}{{ ns.o | tojson }}";
const SHOWN = new Set([...CONTROLLABLE, 'sensor', 'binary_sensor']);

/** Turn Home Assistant states into the same shape as the demo house. Exported for tests. */
export function fromHA(states, areas = []) {
  const roomOf = {};
  for (const a of areas) for (const e of a.e || []) roomOf[e] = a.id;
  const devices = [];
  for (const s of states) {
    const domain = s.entity_id.split('.')[0], at = s.attributes || {};
    if (!SHOWN.has(domain) || at.hidden || s.state === 'unavailable') continue;
    if (domain === 'sensor' && !['temperature', 'humidity', 'power', 'energy', 'battery'].includes(at.device_class)) continue;
    if (domain === 'binary_sensor' && !['motion', 'occupancy', 'door', 'window', 'opening', 'garage_door', 'smoke', 'moisture'].includes(at.device_class)) continue;
    const attrs = {};
    if (domain === 'light') { attrs.brightness = at.brightness != null ? Math.round(at.brightness / 2.55) : (s.state === 'on' ? 100 : 60); attrs.color = at.rgb_color || [255, 200, 140] }
    if (domain === 'climate') { attrs.current = at.current_temperature; attrs.target = at.temperature ?? at.target_temp_high; attrs.action = at.hvac_action || s.state }
    if (domain === 'cover') { attrs.position = at.current_position ?? (s.state === 'open' ? 100 : 0); if (at.device_class === 'gate' || at.device_class === 'garage') attrs.gate = true }
    if (domain === 'media_player') { attrs.volume = at.volume_level != null ? Math.round(at.volume_level * 100) : undefined; attrs.title = at.media_title }
    if (domain === 'fan') attrs.speed = at.percentage;
    if (domain === 'sensor' || domain === 'binary_sensor') { attrs.unit = at.unit_of_measurement; attrs.kind = at.device_class }
    devices.push({ id: s.entity_id, name: at.friendly_name || s.entity_id, domain, room: roomOf[s.entity_id] || 'other', state: s.state, attrs });
  }
  const rooms = areas.map(a => ({ id: a.id, name: a.name })).concat(devices.some(x => x.room === 'other') ? [{ id: 'other', name: 'Other' }] : []);
  const scenes = devices.filter(x => x.domain === 'scene').map(x => ({ id: x.id, name: x.name }));
  const shown = devices.filter(x => x.domain !== 'scene' && x.domain !== 'script');
  return { mode: 'live', rooms: autoLayout(rooms, shown), devices: shown, scenes, all: devices };
}

let cache = null, cacheAt = 0;
async function liveState(fresh) {
  if (!fresh && cache && Date.now() - cacheAt < 2500) return cache;
  const [states, areas] = await Promise.all([ha('/api/states'), ha('/api/template', { template: AREA_TEMPLATE }).then(t => typeof t === 'string' ? JSON.parse(t) : t).catch(() => [])]);
  cache = fromHA(states, areas); cacheAt = Date.now();
  return cache;
}

export async function getHome(fresh) {
  if (haReady()) {
    try { return await liveState(fresh) }
    catch (e) { const h = demoState(); return { ...h, error: e.message, mode: 'demo' } }
  }
  const h = demoState();
  const now = Date.now(); if (now - lastTick > 4000) { tickDemo(h, (now - lastTick) / 1000); lastTick = now }
  return h;
}

async function callService(dev, [service, data]) {
  const domain = ['switch', 'media_player', 'fan', 'input_boolean'].includes(dev.domain) && /^turn_/.test(service) ? 'homeassistant' : dev.domain;
  await ha(`/api/services/${domain}/${service}`, { entity_id: dev.id, ...data });
}

/** Run one action on a list of devices. Returns what changed, for speaking and for the panel highlight. */
async function runOn(home, devices, action, value) {
  const done = [], skipped = [];
  for (const dev of devices) {
    const p = plan(dev, action, value);
    if (!p) { skipped.push(dev.name); continue }
    if (home.mode === 'live') await callService(dev, p.service);
    applyPatch(home, dev.id, p.patch);
    done.push({ id: dev.id, name: dev.name, state: home.devices.find(x => x.id === dev.id)?.state });
  }
  if (home.mode === 'demo') saveDemo(); else cacheAt = Date.now() - 1500; // re-read real states soon
  return { done, skipped };
}

export async function act({ id, target, action, value }) {
  const home = await getHome();
  const devices = id ? home.devices.filter(x => x.id === id) : resolve(home, target || '');
  if (!devices.length) return { error: `I couldn't find "${target || id}" in the house.`, rooms: home.rooms.map(r => r.name) };
  const r = await runOn(home, devices, action, value);
  if (!r.done.length) return { error: `${devices.map(x => x.name).join(', ')} can't ${action}.` };
  return { ok: true, mode: home.mode, action, value, changed: r.done, skipped: r.skipped.length ? r.skipped : undefined };
}

export async function scene(name) {
  const home = await getHome();
  const n = String(name || '').toLowerCase();
  // A real Home Assistant scene with that name wins.
  const real = (home.all || []).find(x => (x.domain === 'scene' || x.domain === 'script') && (x.name.toLowerCase().includes(n) || x.id.includes(n.replace(/\s+/g, '_'))));
  if (real && home.mode === 'live') { await callService(real, ['turn_on', {}]); cacheAt = 0; return { ok: true, scene: real.name, mode: 'live' } }
  const id = SCENES[n] ? n : sceneId(n);
  if (!id) return { error: `No scene called ${name}. I know: ${Object.values(SCENES).map(s => s.name).join(', ')}.` };
  const changed = [];
  for (const [dev, action, value] of sceneSteps(home, id)) { const r = await runOn(home, [dev], action, value); changed.push(...r.done) }
  return { ok: true, scene: SCENES[id].name, mode: home.mode, changed };
}

// Real house only: unlocking, or opening (or toggling) a gate, garage or door waits for the user's yes.
const riskyInput = i => haReady() && (i.action === 'unlock' || ((i.action === 'open' || i.action === 'toggle') && /gate|garage|door|lock/.test(String(i.target).toLowerCase())));
const show = (input = {}) => ({ tool: 'show_home', input });

export function mountHome(app, auth) {
  app.get('/api/home', auth, async (req, res) => {
    const h = await getHome(req.query.fresh === '1');
    res.json({ mode: h.mode, error: h.error, rooms: h.rooms, devices: h.devices, scenes: h.scenes, summary: summary(h), haConfigured: haReady() });
  });
  app.post('/api/home/act', auth, async (req, res) => {
    const b = req.body || {};
    try {
      const home = await getHome();
      const devs = b.id ? home.devices.filter(x => x.id === b.id) : resolve(home, b.target || '');
      const action = b.action === 'toggle' && devs[0] ? (devs[0].domain === 'lock' ? (devs[0].state === 'locked' ? 'unlock' : 'lock') : devs[0].domain === 'cover' ? (devs[0].state === 'closed' ? 'open' : 'close') : 'toggle') : b.action;
      if (home.mode === 'live' && RISKY(action, devs) && b.confirm !== true) return res.status(409).json({ confirm: true, error: `Confirm to ${action} ${devs.map(x => x.name).join(', ')}.` });
      const out = await act({ ...b, action });
      res.status(out.error ? 400 : 200).json(out);
    } catch (e) { res.status(502).json({ error: e.message }) }
  });
  app.post('/api/home/scene', auth, async (req, res) => {
    try { const out = await scene(req.body?.scene); res.status(out.error ? 400 : 200).json(out) } catch (e) { res.status(502).json({ error: e.message }) }
  });
}

const obj = (props, req = Object.keys(props)) => ({ type: 'object', properties: props, required: req, additionalProperties: false });
registerTools([
  {
    name: 'home_status',
    description: "Show the user's smart home on screen (an animated floor plan of every room, light, lock, gate, heating and sensor) and get what is on. Use for 'show my home', 'what's on at home', 'is the door locked', 'how warm is it inside'.",
    input_schema: obj({ room: { type: 'string', description: 'Room to focus on, or empty for the whole house.' } }),
    run: async i => { const h = await getHome(true); return { mode: h.mode === 'demo' ? 'demo house (Home Assistant not connected yet)' : 'live', summary: summary(h), rooms: h.rooms.map(r => r.name), devices: h.devices.filter(x => !i.room || h.rooms.find(r => r.id === x.room)?.name.toLowerCase().includes(i.room.toLowerCase())).map(x => `${h.rooms.find(r => r.id === x.room)?.name || ''}: ${x.name} ${x.state}${x.attrs?.brightness && x.state === 'on' ? ' ' + x.attrs.brightness + '%' : ''}${x.attrs?.target ? ' target ' + x.attrs.target : ''}${x.attrs?.unit ? x.attrs.unit : ''}`).slice(0, 60), show: show({ room: i.room }) } },
  },
  {
    name: 'home_control',
    description: "Control smart home devices. target is what the user said ('living room lights', 'gate', 'front door', 'heating', 'tv', 'everything'). action: on, off, toggle, dim (value = percent, also blinds/fan/volume), color (value = colour name), set_temp (value = degrees C), open, close, lock, unlock. Unlocking doors and opening the gate need the user's approval on a real house.",
    input_schema: obj({ target: { type: 'string' }, action: { type: 'string', enum: ['on', 'off', 'toggle', 'dim', 'color', 'set_temp', 'open', 'close', 'lock', 'unlock'] }, value: { type: 'string', description: 'Percent, degrees or colour name; empty if not needed.' } }),
    sideEffect: riskyInput,
    summary: i => `${i.action} the ${i.target}`,
    run: async i => { const v = i.value === '' || i.value == null ? undefined : (isFinite(Number(i.value)) ? Number(i.value) : i.value); const out = await act({ target: i.target, action: i.action, value: v }); return { ...out, show: show({ highlight: (out.changed || []).map(x => x.id) }) } },
  },
  {
    name: 'home_scene',
    description: "Run a smart home scene: 'movie' (dim lights, TV on, blinds down), 'goodnight' (lights off, lock up, gate shut, heating 18), 'morning', 'home' (I'm home), 'away' (leaving), 'alloff', 'focus', or the name of one of the user's own Home Assistant scenes.",
    input_schema: obj({ scene: { type: 'string' } }),
    run: async i => { const out = await scene(i.scene); return { ...out, show: show({ highlight: (out.changed || []).map(x => x.id), scene: out.scene }) } },
  },
]);
