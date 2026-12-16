// Smart home core, shared by the server (server/home.js) and the web app (skills/home.js).
// - A demo house that behaves like real devices until Home Assistant is connected.
// - Turns "the living room lights", "the gate", "everything" into device lists.
// - Turns actions (on, off, dim, colour, heat, open, lock, scenes) into state changes
//   and into Home Assistant service calls.
// Plain ES module, no dependencies, so the browser and Node load the same file.

export const ROOM_W = 1000, ROOM_H = 640;

const DEMO_ROOMS = [
  { id: 'living', name: 'Living room', x: 0, y: 0, w: 420, h: 330 },
  { id: 'kitchen', name: 'Kitchen', x: 420, y: 0, w: 300, h: 330 },
  { id: 'office', name: 'Office', x: 720, y: 0, w: 280, h: 330 },
  { id: 'bedroom', name: 'Bedroom', x: 0, y: 330, w: 360, h: 310 },
  { id: 'hallway', name: 'Hallway', x: 360, y: 330, w: 240, h: 310 },
  { id: 'driveway', name: 'Driveway', x: 600, y: 330, w: 400, h: 310, outdoor: true },
];

const d = (id, name, room, state, attrs = {}) => ({ id, name, domain: id.split('.')[0], room, state, attrs });
const DEMO_DEVICES = [
  d('light.living_ceiling', 'Ceiling lights', 'living', 'on', { brightness: 80, color: [255, 190, 120] }),
  d('light.floor_lamp', 'Floor lamp', 'living', 'off', { brightness: 60, color: [255, 160, 90] }),
  d('media_player.tv', 'TV', 'living', 'off', { volume: 30 }),
  d('cover.living_blinds', 'Blinds', 'living', 'open', { position: 100 }),
  d('sensor.living_temp', 'Temperature', 'living', '20.8', { unit: '°C', kind: 'temperature' }),
  d('light.kitchen', 'Kitchen lights', 'kitchen', 'on', { brightness: 100, color: [235, 245, 255] }),
  d('switch.coffee', 'Coffee machine', 'kitchen', 'off'),
  d('sensor.kitchen_temp', 'Temperature', 'kitchen', '21.4', { unit: '°C', kind: 'temperature' }),
  d('light.desk_lamp', 'Desk lamp', 'office', 'on', { brightness: 65, color: [170, 210, 255] }),
  d('fan.office', 'Fan', 'office', 'off', { speed: 50 }),
  d('switch.printer', 'Printer', 'office', 'on'),
  d('light.bedroom', 'Bedroom lights', 'bedroom', 'off', { brightness: 40, color: [255, 150, 110] }),
  d('cover.bedroom_blinds', 'Blinds', 'bedroom', 'closed', { position: 0 }),
  d('sensor.bedroom_humidity', 'Humidity', 'bedroom', '48', { unit: '%', kind: 'humidity' }),
  d('climate.thermostat', 'Thermostat', 'hallway', 'heat', { current: 19.6, target: 21, action: 'heating' }),
  d('light.hallway', 'Hall light', 'hallway', 'off', { brightness: 70, color: [255, 200, 140] }),
  d('lock.front_door', 'Front door', 'hallway', 'locked'),
  d('cover.driveway_gate', 'Driveway gate', 'driveway', 'closed', { position: 0, gate: true }),
  d('light.garden', 'Garden lights', 'driveway', 'off', { brightness: 100, color: [120, 255, 200] }),
  d('binary_sensor.drive_motion', 'Motion', 'driveway', 'off', { kind: 'motion' }),
  d('sensor.outdoor_temp', 'Outside', 'driveway', '7.2', { unit: '°C', kind: 'temperature' }),
];

export function demoHome() {
  return { mode: 'demo', rooms: DEMO_ROOMS.map(r => ({ ...r })), devices: DEMO_DEVICES.map(x => ({ ...x, attrs: { ...x.attrs } })), scenes: Object.keys(SCENES).map(id => ({ id, name: SCENES[id].name })) };
}

/* ---------- naming ---------- */
const DOMAIN_WORDS = {
  light: /\b(lights?|lamps?|bulbs?|lighting)\b/,
  climate: /\b(heating|heat|thermostat|temperature|radiators?|ac|air ?con(?:ditioning)?|boiler)\b/,
  cover: /\b(gate|gates|blinds?|curtains?|shutters?|garage(?: door)?)\b/,
  lock: /\b(locks?|front door|back door|door)\b/,
  media_player: /\b(tv|telly|television|speakers?|music|sonos)\b/,
  fan: /\bfans?\b/,
  switch: /\b(plugs?|sockets?|switch(?:es)?|kettle|coffee(?: machine)?|printer)\b/,
};
export const CONTROLLABLE = new Set(['light', 'switch', 'fan', 'climate', 'cover', 'lock', 'media_player', 'input_boolean', 'vacuum', 'scene', 'script']);
const norm = s => String(s || '').toLowerCase().replace(/['’]s\b/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const STOP = new Set(['the', 'my', 'a', 'an', 'in', 'of', 'all', 'and', 'on', 'off', 'to', 'please', 'jarvis', 'room']);
const words = s => norm(s).split(' ').filter(w => w && !STOP.has(w));
export const isGate = x => x.domain === 'cover' && (x.attrs?.gate || /gate|garage/.test(norm(x.name + ' ' + x.id)));

/** Find the devices a phrase means. Returns [] when nothing fits. */
export function resolve(home, phrase) {
  const p = norm(phrase);
  const ctrl = home.devices.filter(x => CONTROLLABLE.has(x.domain) && x.domain !== 'scene' && x.domain !== 'script');
  if (!p || /^(everything|all|the house|the whole house|whole house|house|home|every ?thing in the house)$/.test(p)) return ctrl.filter(x => x.domain !== 'lock' && x.domain !== 'cover' && x.domain !== 'climate');
  // 1. a device named outright ("floor lamp", "driveway gate", "coffee machine")
  const named = ctrl.filter(x => { const n = norm(x.name); return n.length > 2 && (p === n || p.includes(n)) });
  const room = home.rooms.filter(r => p.includes(norm(r.name)) || p.includes(norm(r.id)) || (norm(r.name).split(' ')[0].length > 3 && p.split(' ').includes(norm(r.name).split(' ')[0])));
  const domains = Object.entries(DOMAIN_WORDS).filter(([, re]) => re.test(p)).map(([k]) => k);
  if (named.length) {
    const inRoom = room.length ? named.filter(x => room.some(r => r.id === x.room)) : named;
    if (inRoom.length) return inRoom;
  }
  // 2. room and/or kind ("living room lights", "the lights", "bedroom")
  let pool = ctrl;
  if (room.length) pool = pool.filter(x => room.some(r => r.id === x.room));
  if (domains.length) {
    let byKind = pool.filter(x => domains.includes(x.domain));
    if (/\bgates?\b|garage/.test(p)) byKind = byKind.filter(x => x.domain !== 'cover' || isGate(x));
    else if (/blind|curtain|shutter/.test(p)) byKind = byKind.filter(x => x.domain !== 'cover' || !isGate(x));
    if (/\bdoor\b/.test(p) && !/garage/.test(p)) { const doors = byKind.filter(x => x.domain === 'lock'); if (doors.length) byKind = doors }
    if (byKind.length) return byKind;
  }
  if (room.length && !domains.length) return pool;
  // 3. loose word overlap with device names ("coffee", "desk")
  const w = words(p);
  const scored = ctrl.map(x => ({ x, s: words(x.name + ' ' + x.id.split('.')[1].replace(/_/g, ' ')).filter(t => w.includes(t)).length })).filter(o => o.s > 0);
  const best = Math.max(0, ...scored.map(o => o.s));
  return scored.filter(o => o.s === best).map(o => o.x);
}

/* ---------- colours ---------- */
export const COLORS = {
  red: [255, 40, 40], crimson: [220, 20, 60], orange: [255, 140, 30], amber: [255, 180, 40], yellow: [255, 230, 60], gold: [255, 200, 60],
  green: [60, 255, 120], teal: [40, 220, 200], cyan: [60, 230, 255], blue: [60, 120, 255], purple: [160, 70, 255], violet: [140, 90, 255],
  pink: [255, 100, 190], magenta: [255, 60, 220], white: [240, 245, 255], warm: [255, 180, 110], 'warm white': [255, 190, 120], cool: [190, 220, 255], 'cool white': [200, 225, 255],
};

/* ---------- actions ---------- */
export const RISKY = (action, devices) => action === 'unlock' || (action === 'open' && devices.some(isGate));

/** What to do to one device. Returns { patch, service } or null when the action doesn't fit the device. */
export function plan(dev, action, value) {
  const dom = dev.domain, a = dev.attrs || {};
  const pct = v => Math.max(0, Math.min(100, Math.round(Number(v))));
  const on = s => ({ patch: { state: s }, service: [s === 'off' ? 'turn_off' : 'turn_on', {}] });
  if (action === 'toggle') {
    if (dom === 'lock') return plan(dev, dev.state === 'locked' ? 'unlock' : 'lock');
    if (dom === 'cover') return plan(dev, dev.state === 'open' || a.position > 0 ? 'close' : 'open');
    if (dom === 'climate') return plan(dev, dev.state === 'off' ? 'on' : 'off');
    return plan(dev, dev.state === 'on' || dev.state === 'playing' ? 'off' : 'on');
  }
  switch (dom) {
    case 'light':
      if (action === 'on') return { patch: { state: 'on', attrs: { ...a, brightness: a.brightness || 100 } }, service: ['turn_on', {}] };
      if (action === 'off') return on('off');
      if (action === 'dim') { const b = pct(value); return b === 0 ? on('off') : { patch: { state: 'on', attrs: { ...a, brightness: b } }, service: ['turn_on', { brightness_pct: b }] } }
      if (action === 'color') { const c = COLORS[norm(value)] || (Array.isArray(value) ? value : null); if (!c) return null; return { patch: { state: 'on', attrs: { ...a, color: c, brightness: a.brightness || 100 } }, service: ['turn_on', { rgb_color: c }] } }
      return null;
    case 'switch': case 'fan': case 'input_boolean': case 'media_player':
      if (action === 'on' || action === 'off') return on(action);
      if (action === 'dim' && dom === 'fan') return { patch: { state: 'on', attrs: { ...a, speed: pct(value) } }, service: ['set_percentage', { percentage: pct(value) }] };
      if (action === 'dim' && dom === 'media_player') return { patch: { attrs: { ...a, volume: pct(value) } }, service: ['volume_set', { volume_level: pct(value) / 100 }] };
      return null;
    case 'climate':
      if (action === 'off') return { patch: { state: 'off', attrs: { ...a, action: 'off' } }, service: ['turn_off', {}] };
      if (action === 'on') return { patch: { state: 'heat', attrs: { ...a, action: a.current < a.target ? 'heating' : 'idle' } }, service: ['turn_on', {}] };
      if (action === 'set_temp' || action === 'dim') {
        const t = Math.max(5, Math.min(30, Math.round(Number(value) * 2) / 2));
        if (!isFinite(t)) return null;
        return { patch: { state: dev.state === 'off' ? 'heat' : dev.state, attrs: { ...a, target: t, action: (a.current ?? t) < t ? 'heating' : 'idle' } }, service: ['set_temperature', { temperature: t }] };
      }
      return null;
    case 'cover':
      if (action === 'open' || action === 'on') return { patch: { state: 'open', attrs: { ...a, position: 100 } }, service: ['open_cover', {}] };
      if (action === 'close' || action === 'off') return { patch: { state: 'closed', attrs: { ...a, position: 0 } }, service: ['close_cover', {}] };
      if (action === 'dim') { const p = pct(value); return { patch: { state: p ? 'open' : 'closed', attrs: { ...a, position: p } }, service: ['set_cover_position', { position: p }] } }
      return null;
    case 'lock':
      if (action === 'lock' || action === 'close' || action === 'on') return { patch: { state: 'locked' }, service: ['lock', {}] };
      if (action === 'unlock' || action === 'open' || action === 'off') return { patch: { state: 'unlocked' }, service: ['unlock', {}] };
      return null;
    case 'vacuum':
      if (action === 'on') return { patch: { state: 'cleaning' }, service: ['start', {}] };
      if (action === 'off') return { patch: { state: 'docked' }, service: ['return_to_base', {}] };
      return null;
    case 'scene': case 'script':
      return action === 'on' ? { patch: {}, service: ['turn_on', {}] } : null;
  }
  return null;
}

/* ---------- scenes (used in demo, and in Home Assistant when it has no scene of that name) ---------- */
export const SCENES = {
  movie: { name: 'Movie night', steps: [['living room lights', 'dim', 15], ['floor lamp', 'color', 'purple'], ['tv', 'on'], ['living room blinds', 'close'], ['kitchen lights', 'off']] },
  goodnight: { name: 'Good night', steps: [['all lights', 'off'], ['tv', 'off'], ['front door', 'lock'], ['gate', 'close'], ['blinds', 'close'], ['heating', 'set_temp', 18]] },
  morning: { name: 'Morning', steps: [['blinds', 'open'], ['kitchen lights', 'on'], ['coffee machine', 'on'], ['heating', 'set_temp', 21]] },
  home: { name: "I'm home", steps: [['hall light', 'on'], ['living room lights', 'dim', 80], ['heating', 'set_temp', 21]] },
  away: { name: 'Away', steps: [['all lights', 'off'], ['tv', 'off'], ['coffee machine', 'off'], ['front door', 'lock'], ['gate', 'close'], ['heating', 'set_temp', 16]] },
  alloff: { name: 'All off', steps: [['all lights', 'off'], ['tv', 'off'], ['fan', 'off'], ['coffee machine', 'off']] },
  focus: { name: 'Focus', steps: [['desk lamp', 'color', 'cool white'], ['desk lamp', 'dim', 100], ['tv', 'off'], ['fan', 'on']] },
};
export function sceneId(text) {
  const t = norm(text);
  if (/movie|cinema|film/.test(t)) return 'movie';
  if (/good ?night|bed ?time|sleep|night mode/.test(t)) return 'goodnight';
  if (/morning|wake up/.test(t)) return 'morning';
  if (/i m home|im home|i am home|welcome|arriv/.test(t)) return 'home';
  if (/away|leaving|out|holiday|vacation/.test(t)) return 'away';
  if (/all off|everything off|lights out/.test(t)) return 'alloff';
  if (/focus|work mode|working/.test(t)) return 'focus';
  return null;
}
/** Expand a scene into concrete [device, action, value] steps against this home. */
export function sceneSteps(home, id) {
  const s = SCENES[id]; if (!s) return [];
  const out = [];
  for (const [target, action, value] of s.steps) for (const dev of resolve(home, target)) if (plan(dev, action, value)) out.push([dev, action, value]);
  return out;
}

/** Apply a change to the in-memory model (demo house, or an optimistic update of the real one). */
export function applyPatch(home, id, patch) {
  const dev = home.devices.find(x => x.id === id); if (!dev) return;
  if (patch.state !== undefined) dev.state = patch.state;
  if (patch.attrs) dev.attrs = patch.attrs;
}

/** Demo physics: thermostats drift towards their target, motion flickers. Call every few seconds. */
export function tickDemo(home, dt = 5) {
  for (const x of home.devices) {
    if (x.domain === 'climate' && x.state !== 'off') {
      const a = x.attrs, step = .015 * dt;
      a.current = Math.round((a.current + Math.max(-step, Math.min(step, a.target - a.current))) * 10) / 10;
      a.action = a.current < a.target - .05 ? 'heating' : 'idle';
    }
    if (x.domain === 'binary_sensor' && x.attrs.kind === 'motion') x.state = Math.random() < .12 ? 'on' : 'off';
  }
  return home;
}

/** Spoken summary of what is on, for "what's on at home". */
export function summary(home) {
  const on = home.devices.filter(x => (x.domain === 'light' || x.domain === 'switch' || x.domain === 'fan' || x.domain === 'media_player') && (x.state === 'on' || x.state === 'playing'));
  const lights = on.filter(x => x.domain === 'light');
  const th = home.devices.find(x => x.domain === 'climate');
  const locks = home.devices.filter(x => x.domain === 'lock');
  const gate = home.devices.find(isGate);
  const parts = [];
  parts.push(lights.length ? `${lights.length} light${lights.length > 1 ? 's' : ''} on` : 'all lights off');
  const other = on.filter(x => x.domain !== 'light');
  if (other.length) parts.push(other.map(x => x.name.toLowerCase()).join(' and ') + ' running');
  if (th) parts.push(th.state === 'off' ? 'heating off' : `${th.attrs.current ?? '?'} degrees inside, heating set to ${th.attrs.target}`);
  if (locks.length) parts.push(locks.every(x => x.state === 'locked') ? 'doors locked' : locks.filter(x => x.state !== 'locked').map(x => x.name.toLowerCase()).join(', ') + ' unlocked');
  if (gate) parts.push(`gate ${gate.state}`);
  return parts.join(', ') + '.';
}

/** Auto floor plan for real homes: rooms in rows, sized by how many devices they hold. */
export function autoLayout(rooms, devices) {
  const list = rooms.filter(r => devices.some(x => x.room === r.id));
  const n = list.length; if (!n) return [];
  const cols = Math.max(1, Math.min(4, Math.round(Math.sqrt(n * 1.6))));
  const rows = Math.ceil(n / cols), h = ROOM_H / rows;
  return list.map((r, i) => {
    const row = Math.floor(i / cols), inRow = list.slice(row * cols, row * cols + cols);
    const weight = x => 1 + devices.filter(d => d.room === x.id).length;
    const total = inRow.reduce((s, x) => s + weight(x), 0);
    const before = inRow.slice(0, inRow.indexOf(r)).reduce((s, x) => s + weight(x), 0);
    return { ...r, x: Math.round(before / total * ROOM_W), y: Math.round(row * h), w: Math.round(weight(r) / total * ROOM_W), h: Math.round(h) };
  });
}

/** Parse a spoken command into { action, target, value } (or { scene }). Returns null if it isn't a home command. */
export function parseCommand(text) {
  const t = norm(text);
  let m;
  if ((m = t.match(/^(?:activate |start |run |set )?(movie|cinema|film|good ?night|bed ?time|morning|focus|away|night) (?:mode|scene|time)$/)) || (m = t.match(/^(?:i m home|im home|i am home|i m leaving|im leaving|i am leaving|good ?night house|lights out|turn everything off|everything off)$/)))
    return { scene: sceneId(t) };
  if ((m = t.match(/^(?:turn|switch|put) (on|off) (?:the |my )?(.+)$/)) || (m = t.match(/^(?:turn|switch|put) (?:the |my )?(.+?) (on|off)$/))) {
    const [a, b] = /^(on|off)$/.test(m[1]) ? [m[1], m[2]] : [m[2], m[1]];
    return { action: a, target: b };
  }
  if ((m = t.match(/^(?:set|turn) (?:the )?(?:heating|thermostat|temperature|heat)(?: in (?:the )?.+?)? (?:to|at|up to|down to) (\d+(?:\.\d+)?)(?: degrees?| c| celsius)?$/)) || (m = t.match(/^(?:make it|heat (?:the house|it|the home) to) (\d+(?:\.\d+)?)(?: degrees?)?$/)))
    return { action: 'set_temp', target: 'heating', value: Number(m[1]) };
  if ((m = t.match(/^(?:dim|set|brighten|turn) (?:the |my )?(.+?) (?:to|at|down to|up to) (\d+)(?: ?%| percent)?$/))) return { action: 'dim', target: m[1], value: Number(m[2]) };
  if ((m = t.match(/^dim (?:the |my )?(.+)$/))) return { action: 'dim', target: m[1], value: 30 };
  if ((m = t.match(/^(?:make|turn|set) (?:the |my )?(.+?) (red|crimson|orange|amber|yellow|gold|green|teal|cyan|blue|purple|violet|pink|magenta|white|warm white|cool white|warm|cool)$/))) return { action: 'color', target: m[1], value: m[2] };
  if ((m = t.match(/^(open|close|shut) (?:the |my )?(.+)$/))) return { action: m[1] === 'shut' ? 'close' : m[1], target: m[2] };
  if ((m = t.match(/^(lock|unlock) (?:the |my )?(.+)$/))) return { action: m[1], target: m[2] };
  if ((m = t.match(/^(lock up|lock everything|lock the house|lock all the doors)$/))) return { action: 'lock', target: 'door' };
  return null;
}
