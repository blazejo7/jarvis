// Connected accounts: Google (Gmail + Calendar), Railway, Vercel, Shopify, databases (Supabase), other HTTP APIs.
// Each account is one encrypted vault entry "account:<id>". Secrets never leave the server:
// public() strips them before anything is shown to the UI or the model.
import crypto from 'node:crypto';
import * as vault from '../vault.js';

export const TYPES = ['google', 'railway', 'vercel', 'shopify', 'db', 'http'];
const SECRET_KEYS = ['password', 'refresh_token', 'access_token', 'token', 'private_key', 'passphrase', 'url_secret', 'headers', 'client_secret'];

const slug = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

export function all(type) {
  return vault.values('account:').filter(a => !type || a.type === type);
}
export function find(type, ref) {
  const list = all(type);
  if (!ref) return list[0];
  const r = String(ref).toLowerCase();
  return list.find(a => a.id === r) || list.find(a => (a.label || '').toLowerCase() === r) || list.find(a => (a.address || '').toLowerCase() === r)
    || list.find(a => (a.label || '').toLowerCase().includes(r) || (a.address || '').toLowerCase().includes(r) || (a.shop || '').toLowerCase().includes(r));
}
export function need(type, ref) {
  const a = find(type, ref);
  if (!a) {
    const names = all(type).map(x => x.label || x.id);
    throw new Error(names.length ? `No ${type} account matching "${ref}". Known: ${names.join(', ')}` : `No ${type} account connected yet. the user can add one on the Connections page (/connections.html).`);
  }
  return a;
}

export function publicView(a) {
  const out = {};
  for (const [k, v] of Object.entries(a)) {
    if (SECRET_KEYS.includes(k)) out[k] = v ? '••••' : '';
    else if (k === 'url' && typeof v === 'string') out[k] = v.replace(/\/\/([^:/@]+):[^@]+@/, '//$1:••••@');
    else out[k] = v;
  }
  return out;
}

export function save(input) {
  if (!TYPES.includes(input.type)) throw new Error('type must be one of ' + TYPES.join(', '));
  const a = { ...input };
  if (a.type === 'vercel' && !a.token) throw new Error('token is required (Vercel access token)');
  if (a.type === 'railway' && !a.token) throw new Error('token is required (Railway account or workspace token)');
  if (a.type === 'shopify') {
    a.shop = String(a.shop || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    if (!/^[a-z0-9-]+\.myshopify\.com$/i.test(a.shop)) throw new Error('shop must look like your-store.myshopify.com');
    if (!a.token) throw new Error('token is required (Admin API access token from a custom app)');
  }
  if (a.type === 'http') { const u = new URL(a.base_url); if (u.protocol !== 'https:' && !/^(localhost|127\.)/.test(u.hostname)) throw new Error('base_url must be https'); }
  if (a.type === 'db' && !/^(postgres(ql)?|mysql):\/\//.test(a.url || '')) throw new Error('url must be postgres:// or mysql://');
  a.label ||= a.address || a.shop || a.base_url || a.type;
  a.id = slug(a.id) || `${a.type}-${slug(a.label) || crypto.randomBytes(3).toString('hex')}`;
  // Keep existing secrets when the UI sends "••••" placeholders back.
  const old = vault.get('account:' + a.id);
  if (old) for (const k of SECRET_KEYS) if (a[k] === '••••' || a[k] === undefined) a[k] = old[k];
  a.updated = new Date().toISOString();
  vault.set('account:' + a.id, a);
  return publicView(a);
}
export const remove = id => vault.del('account:' + id);
export const update = (id, patch) => { const a = vault.get('account:' + id); if (a) vault.set('account:' + id, { ...a, ...patch }); };
