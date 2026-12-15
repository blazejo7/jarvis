// the user's company to-do list (admin, taxes, accountant, couriers, suppliers...).
// Internal to Jarvis, so no approval needed to add or tick things off.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const FILE = path.join(process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || './data', 'tasks.json');
let tasks = [];
try { tasks = JSON.parse(fs.readFileSync(FILE, 'utf8')) } catch {}
const save = () => { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(tasks, null, 1)) };

export function add({ title, due, area, notes }) {
  const t = { id: crypto.randomBytes(3).toString('hex'), title: String(title).slice(0, 300), due: due || null, area: area || null, notes: notes || '', status: 'open', created: new Date().toISOString() };
  tasks.push(t); save();
  return t;
}
export function list({ status = 'open', area } = {}) {
  return tasks.filter(t => (status === 'all' || t.status === status) && (!area || (t.area || '').toLowerCase() === area.toLowerCase()))
    .sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
}
export function update({ id, status, notes, due, title }) {
  const t = tasks.find(x => x.id === id) || tasks.find(x => x.title.toLowerCase().includes(String(id).toLowerCase()));
  if (!t) return { error: 'No task matching ' + id };
  if (status) t.status = status;
  if (notes) t.notes = (t.notes ? t.notes + '\n' : '') + notes;
  if (due) t.due = due;
  if (title) t.title = title;
  t.updated = new Date().toISOString(); save();
  return t;
}
export function _reset(list = []) { tasks = list }
