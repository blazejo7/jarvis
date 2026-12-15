// Long-term memory shared by every device and the phone line.
// A small JSON file is enough for one person; swap for a database later.
import fs from 'node:fs';
import path from 'node:path';
import { redact } from './safety.js';

const FILE = process.env.MEMORY_FILE || path.join(process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || './data', 'memory.json');
const empty = () => ({ facts: [], log: [], kv: {} });
let mem = empty();
try { mem = { ...empty(), ...JSON.parse(fs.readFileSync(FILE, 'utf8')) } } catch {}

let timer;
function save() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(mem, null, 1));
  }, 200);
}

export function remember(fact) {
  const f = String(fact).trim().slice(0, 300);
  if (f && !mem.facts.includes(f)) { mem.facts.push(f); mem.facts = mem.facts.slice(-200); save() }
  return mem.facts.length;
}
export function forget(match) {
  const before = mem.facts.length;
  mem.facts = mem.facts.filter(f => !f.toLowerCase().includes(String(match).toLowerCase()));
  save();
  return before - mem.facts.length;
}
export const facts = () => mem.facts.slice();
export function logEvent(kind, text) {
  mem.log.push({ at: new Date().toISOString(), kind, text: redact(String(text)).slice(0, 500) });
  mem.log = mem.log.slice(-500);
  save();
}
export const recent = (n = 20) => mem.log.slice(-n);
export const DATA_DIR = path.dirname(FILE);

// Small key-value store for router stats, learned escalations, Telegram pairing, reminders.
export const kv = {
  get: k => mem.kv[k],
  set: (k, v) => { mem.kv[k] = v; save() },
};
