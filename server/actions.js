// Action log: every tool Jarvis runs, redacted, newest last.
import fs from 'node:fs';
import path from 'node:path';
import { redact } from './safety.js';

const FILE = path.join(process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || './data', 'actions.json');
let log = [];
try { log = JSON.parse(fs.readFileSync(FILE, 'utf8')) } catch {}
let timer;
export function logAction({ channel, tool, args, result }) {
  log.push({ at: new Date().toISOString(), channel, tool, args: redact(args)?.slice(0, 500), result: redact(result)?.slice(0, 500) });
  log = log.slice(-2000);
  clearTimeout(timer);
  timer = setTimeout(() => { try { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(log)) } catch {} }, 300);
}
export const actions = (n = 100) => log.slice(-n);
