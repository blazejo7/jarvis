// Connected accounts: Google (Gmail + Calendar), Railway, Vercel, Shopify, databases (Supabase), other HTTP APIs.
// Each account is one encrypted vault entry "account:<id>". Secrets never leave the server:
// public() strips them before anything is shown to the UI or the model.
import crypto from 'node:crypto';
import * as vault from '../vault.js';

export const TYPES = ['google', 'railway', 'vercel', 'shopify', 'db', 'http'];
const SECRET_KEYS = ['password', 'refresh_token', 'access_token', 'token', 'private_key', 'passphrase', 'url_secret', 'headers', 'client_secret'];

const slug = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

export function all(type) {
  const saved = vault.values('account:');
  const env = envAccounts().filter(e => !saved.some(a => a.type === e.type && (a.id === e.id || (e.shop && a.shop === e.shop))));
  return [...saved, ...env].filter(a => !type || a.type === type);
}

// Accounts from Railway Variables, so secrets can live there instead of the Connections page:
//   SHOPIFY_STORE + SHOPIFY_ADMIN_TOKEN (optional SHOPIFY_LABEL; a second store with the _2 suffix),
//   RAILWAY_API_TOKEN, VERCEL_TOKEN (+ VERCEL_TEAM_ID), and <NAME>_DATABASE_URL or SUPABASE_URL_<NAME> for each database (e.g. SUPABASE_URL_BYLO).
// Google keeps using GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET plus the one-time sign-in on the Connections page.
export function envAccounts(env = process.env) {
  const out = [];
  const pick = (names, sfx) => { for (const n of names) if (env[n + sfx]) return String(env[n + sfx]).trim(); return '' };
  for (const sfx of ['', '_2', '_3']) {
    const store = pick(['SHOPIFY_STORE', 'SHOPIFY_STORE_DOMAIN', 'SHOPIFY_SHOP', 'SHOPIFY_SHOP_DOMAIN', 'SHOPIFY_DOMAIN', 'SHOPIFY_STORE_URL'], sfx);
    const token = pick(['SHOPIFY_ADMIN_TOKEN', 'SHOPIFY_ACCESS_TOKEN', 'SHOPIFY_ADMIN_API_ACCESS_TOKEN'], sfx);
    const client_id = pick(['SHOPIFY_CLIENT_ID', 'SHOPIFY_API_KEY'], sfx), client_secret = pick(['SHOPIFY_CLIENT_SECRET', 'SHOPIFY_API_SECRET', 'SHOPIFY_API_SECRET_KEY'], sfx);
    if (!store || !(token || (client_id && client_secret))) continue;
    let shop = store.replace(/^https?:\/\//, '').replace(/\/.*$/, '').toLowerCase();
    if (!shop.includes('.')) shop += '.myshopify.com';
    // An admin token is used as is; a Dev Dashboard app's client ID + secret get a 24 h token by the client credentials grant.
    out.push({ type: 'shopify', id: 'env-shopify' + sfx.replace('_', '-'), label: env['SHOPIFY_LABEL' + sfx] || shop, shop, ...(token ? { token } : { client_id, client_secret }), source: 'env' });
  }
  if (env.RAILWAY_API_TOKEN) out.push({ type: 'railway', id: 'env-railway', label: 'Railway', token: env.RAILWAY_API_TOKEN, source: 'env' });
  if (env.VERCEL_TOKEN) out.push({ type: 'vercel', id: 'env-vercel', label: 'Vercel', token: env.VERCEL_TOKEN, ...(env.VERCEL_TEAM_ID ? { team_id: env.VERCEL_TEAM_ID } : {}), source: 'env' });
  for (const [k, v] of Object.entries(env)) {
    const m = k.match(/^([A-Z0-9]+(?:_[A-Z0-9]+)*)_DATABASE_URL$/) || k.match(/^(?:SUPABASE|DATABASE|DB|POSTGRES)_URL_([A-Z0-9_]+)$/);
    if (!m || !/^(postgres(ql)?|mysql):\/\//.test(v || '')) continue;
    const name = m[1].toLowerCase().replace(/_/g, ' ');
    out.push({ type: 'db', id: 'env-' + slug(name), label: name.replace(/\b\w/g, c => c.toUpperCase()), url: v, source: 'env' });
  }
  return out;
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
export const update = (id, patch) => { const a = vault.get('account:' + id); if (a) vault.set('account:' + id, { ...a, ...patch }); }; // env accounts are read-only

// Shopify Admin token for an account: a stored admin token, or one fetched with the app's client credentials
// (Dev Dashboard apps in the same organization as the store). Those last 24 hours and are re-fetched a minute early.
const shopTokens = new Map(), shopFetching = new Map();
export const dropShopifyToken = a => shopTokens.delete(a.shop); // after a 401: the cached grant was revoked early
export async function shopifyToken(a) {
  if (a.token) return a.token;
  if (!a.client_id || !a.client_secret) throw new Error('Shopify account has no admin token or client credentials.');
  const hit = shopTokens.get(a.shop);
  if (hit && hit.until > Date.now()) return hit.token;
  if (shopFetching.has(a.shop)) return shopFetching.get(a.shop); // brief + dashboard ask at once: one grant, not three
  const p = (async () => {
    let r;
    try { r = await fetch(`https://${a.shop}/admin/oauth/access_token`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'client_credentials', client_id: a.client_id, client_secret: a.client_secret }), signal: AbortSignal.timeout(8000) }) }
    catch (e) { throw new Error(`Couldn't reach Shopify (${a.shop}) for a token: ${e.name === 'TimeoutError' ? 'timed out' : e.message}.`) }
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token) throw new Error(`Shopify refused the app's client credentials (${j.error || 'HTTP ' + r.status}${j.error === 'shop_not_permitted' ? ': the app and the store must be in the same Shopify organization' : ''}).`);
    shopTokens.set(a.shop, { token: j.access_token, until: Date.now() + Math.max(60, (+j.expires_in || 86399) - 60) * 1000 });
    return j.access_token;
  })().finally(() => shopFetching.delete(a.shop));
  shopFetching.set(a.shop, p);
  return p;
}
export const _resetShopTokens = () => { shopTokens.clear(); shopFetching.clear() };
