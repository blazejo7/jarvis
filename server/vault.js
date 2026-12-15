// Encrypted secrets vault. Passwords, app passwords, OAuth refresh tokens, SSH keys and
// database URLs for the user's accounts live here, never in the repo or in chat history.
// File: <DATA_DIR>/vault.enc, AES-256-GCM. The key comes from JARVIS_VAULT_KEY (preferred)
// or, if that is unset, is derived from JARVIS_TOKEN. Both are host env vars, not on the volume,
// so a copy of the data volume alone cannot be decrypted.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const DIR = process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || './data';
const FILE = process.env.VAULT_FILE || path.join(DIR, 'vault.enc');

function key() {
  const secret = process.env.JARVIS_VAULT_KEY || process.env.JARVIS_TOKEN;
  if (!secret) throw new Error('Set JARVIS_VAULT_KEY (or JARVIS_TOKEN) on the server to use the vault.');
  return crypto.scryptSync(secret, 'jarvis-vault-v1', 32);
}

export function encrypt(obj, k = key()) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', k, iv);
  const body = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return JSON.stringify({ v: 1, iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: body.toString('base64') });
}
export function decrypt(text, k = key()) {
  const { iv, tag, data } = JSON.parse(text);
  const d = crypto.createDecipheriv('aes-256-gcm', k, Buffer.from(iv, 'base64'));
  d.setAuthTag(Buffer.from(tag, 'base64'));
  return JSON.parse(Buffer.concat([d.update(Buffer.from(data, 'base64')), d.final()]).toString('utf8'));
}

let cache = null;
function load() {
  if (cache) return cache;
  try { cache = decrypt(fs.readFileSync(FILE, 'utf8')) }
  catch (e) {
    if (e.code !== 'ENOENT') console.error('Vault could not be opened (wrong key?):', e.message);
    cache = { secrets: {} };
    if (e.code !== 'ENOENT') cache.locked = true; // never overwrite a vault we failed to read
  }
  return cache;
}
function save() {
  const v = load();
  if (v.locked) throw new Error('Vault is locked: the key changed. Restore the old JARVIS_VAULT_KEY.');
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, encrypt({ secrets: v.secrets }), { mode: 0o600 });
  fs.renameSync(tmp, FILE);
}

export const get = name => load().secrets[name]?.value;
export function set(name, value) {
  load().secrets[name] = { value, updated: new Date().toISOString() };
  save();
}
export function del(name) {
  const had = name in load().secrets;
  delete load().secrets[name];
  if (had) save();
  return had;
}
export const list = (prefix = '') => Object.entries(load().secrets).filter(([k]) => k.startsWith(prefix)).map(([k, v]) => ({ name: k, updated: v.updated }));
export const values = (prefix = '') => Object.entries(load().secrets).filter(([k]) => k.startsWith(prefix)).map(([, v]) => v.value);
export const status = () => ({ ready: !!(process.env.JARVIS_VAULT_KEY || process.env.JARVIS_TOKEN), locked: !!load().locked, count: Object.keys(load().secrets).length });
export function _reset() { cache = null } // tests
