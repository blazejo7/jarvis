// Action log: every tool Jarvis runs, with secrets redacted (idea from OpenUltron).
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './memory.js';
import { redact } from './safety.js';

const FILE = path.join(DATA_DIR, 'actions.json');
let rows = [];
try { rows = JSON.parse(fs.readFileSync(FILE, 'utf8')) } catch {}
let timer;
const save = () => { clearTimeout(timer); timer = setTimeout(() => { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(rows)) }, 300) };

export function logAction({ channel = '', tool, args = {}, result = '' }) {
  rows.push({
    at: new Date().toISOString(), channel, tool,
    args: String(redact(args ?? {})).slice(0, 500),
    result: String(redact(result ?? '')).slice(0, 500),
  });
  if (rows.length > 2000) rows = rows.slice(-2000);
  save();
}
export const recentActions = (n = 100) => rows.slice(-Math.max(1, Math.min(n, 500))).reverse();
export const actions = (n = 100) => rows.slice(-Math.max(1, Math.min(n, 500))); // oldest first (integrations routes)
