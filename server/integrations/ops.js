// the user's business systems: Railway (apps), Supabase/Postgres (data), Shopify (shop), any HTTP API.
// Reads run freely; anything that changes something goes through approval (tools.js).
import pg from 'pg';
import * as accounts from './accounts.js';

const clip = (v, n = 12000) => { const s = typeof v === 'string' ? v : JSON.stringify(v); return s.length > n ? s.slice(0, n) + ' …[truncated]' : v };

// GraphQL with a strict split: queries are reads, mutations are side effects.
// Anything that might not be a pure query counts as a change (false positives just ask first).
export const isMutation = q => /\b(mutation|subscription)\b/i.test(String(q).replace(/#[^\n]*/g, '').replace(/"(?:[^"\\]|\\.)*"/g, '""'));
async function gql(url, headers, query, variables) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify({ query, variables: variables || {} }), signal: AbortSignal.timeout(20000) });
  const j = await r.json().catch(() => ({ errors: [{ message: 'HTTP ' + r.status }] }));
  if (j.errors?.length && !j.data) throw new Error(j.errors.map(e => e.message).join('; ').slice(0, 500));
  return clip(j);
}

// ---- Railway (public GraphQL API v2) ----
export const railway = (a, query, variables) => gql('https://backboard.railway.com/graphql/v2', { authorization: 'Bearer ' + a.token }, query, variables);
export const RAILWAY_OVERVIEW = `query { projects { edges { node { id name services { edges { node { id name } } } environments { edges { node { id name } } } } } } }`;
export const RAILWAY_DEPLOYS = `query($first:Int){ deployments(first:$first) { edges { node { id status createdAt url staticUrl service { name } environment { name } } } } }`;

// ---- Vercel REST API ----
export async function vercel(a, { method = 'GET', path, body }) {
  const url = new URL(String(path).replace(/^\/*/, '/'), 'https://api.vercel.com');
  if (url.origin !== 'https://api.vercel.com') throw new Error('Path must stay on api.vercel.com');
  if (a.team_id && !url.searchParams.has('teamId')) url.searchParams.set('teamId', a.team_id);
  const r = await fetch(url, { method, headers: { authorization: 'Bearer ' + a.token, 'content-type': 'application/json' }, body: body && method !== 'GET' ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000) });
  const text = await r.text();
  let data; try { data = JSON.parse(text) } catch { data = text }
  if (!r.ok) throw new Error(`Vercel ${r.status}: ${data?.error?.message || String(text).slice(0, 200)}`);
  return clip(data);
}

// ---- Shopify Admin GraphQL ----
export const SHOPIFY_VERSION = process.env.SHOPIFY_API_VERSION || '2026-10';
export const shopify = async (a, query, variables) => gql(`https://${a.shop}/admin/api/${SHOPIFY_VERSION}/graphql.json`, { 'x-shopify-access-token': await accounts.shopifyToken(a) }, query, variables);

// ---- Postgres (Supabase) ----
const pools = new Map();
function pool(a) {
  if (!pools.has(a.id)) {
    const ssl = /supabase|sslmode=require/.test(a.url) ? { rejectUnauthorized: false } : undefined;
    pools.set(a.id, new pg.Pool({ connectionString: a.url, ssl, max: 2, idleTimeoutMillis: 30000, connectionTimeoutMillis: 10000 }));
  }
  return pools.get(a.id);
}
// Reads run inside a READ ONLY transaction, so even a sneaky write is refused by Postgres itself.
export async function dbQuery(a, sql, params = []) {
  const c = await pool(a).connect();
  try {
    await c.query('BEGIN READ ONLY');
    await c.query("SET LOCAL statement_timeout = '15s'");
    const r = await c.query(sql, params);
    await c.query('ROLLBACK');
    return { rows: clip((r.rows || []).slice(0, 200), 15000), rowCount: r.rowCount, truncated: (r.rows || []).length > 200 };
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    if (/read-only transaction/i.test(e.message)) throw new Error('That statement changes data. Use db_execute, which asks the user first.');
    throw e;
  } finally { c.release() }
}
export async function dbExecute(a, sql, params = []) {
  const c = await pool(a).connect();
  try {
    await c.query('BEGIN');
    await c.query("SET LOCAL statement_timeout = '30s'");
    const r = await c.query(sql, params);
    await c.query('COMMIT');
    return { rowCount: r.rowCount, rows: clip((r.rows || []).slice(0, 50), 5000) };
  } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e }
  finally { c.release() }
}

// ---- Generic HTTP API ----
// The path must stay on the account's own origin, so the model can't send its headers elsewhere.
export async function http(a, { method = 'GET', path = '/', body }) {
  const base = new URL(a.base_url);
  const url = new URL(path.replace(/^\/*/, ''), base.href.endsWith('/') ? base.href : base.href + '/');
  if (url.origin !== base.origin) throw new Error('Path must stay on ' + base.origin);
  const r = await fetch(url, { method, headers: { 'content-type': 'application/json', ...(a.headers || {}) }, body: body && method !== 'GET' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined, signal: AbortSignal.timeout(20000) });
  const text = await r.text();
  let data; try { data = JSON.parse(text) } catch { data = text }
  return { status: r.status, data: clip(data) };
}
