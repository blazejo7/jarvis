// the user's business systems: Railway (apps), Supabase/Postgres (data), Shopify (shop), any HTTP API.
// Reads run freely; anything that changes something goes through approval (tools.js).
import pg from 'pg';
import * as accounts from './accounts.js';
import { fitJSON } from './util.js';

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
// Stable versions ship quarterly (Jan/Apr/Jul/Oct) and each is supported for 12 months; 2026-10 is current until 2027-01.
export const SHOPIFY_VERSION = process.env.SHOPIFY_API_VERSION || '2026-10';
const SHOP_WHY = { 401: 'the access token was rejected; check the app is installed and its token or client secret', 402: 'the store is frozen (unpaid Shopify bill)', 403: 'the app lacks the permission (scope) for this', 404: `store not found, or API version ${SHOPIFY_VERSION} is unsupported`, 423: 'the store is locked' };
const errList = j => (Array.isArray(j?.errors) ? j.errors : j?.errors ? [{ message: String(j.errors) }] : []); // REST-style bodies send a string
const throttled = j => errList(j).some(e => e?.extensions?.code === 'THROTTLED');
// Full result for code that reads it (brief, dashboard). Throws one short human reason; a 429 / THROTTLED cost
// limit waits for the bucket (capped at 2 s) and retries once; a 401 on a client-credentials token re-grants once.
export async function shopifyRaw(a, query, variables, { timeout = 10000, _retry = 0 } = {}) {
  let r;
  try { r = await fetch(`https://${a.shop}/admin/api/${SHOPIFY_VERSION}/graphql.json`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-shopify-access-token': await accounts.shopifyToken(a) }, body: JSON.stringify({ query, variables: variables || {} }), signal: AbortSignal.timeout(timeout) }) }
  catch (e) { throw new Error(e.name === 'TimeoutError' ? `Shopify (${a.shop}) took too long to answer.` : `Couldn't reach Shopify (${a.shop}): ${e.message}`) }
  const j = await r.json().catch(() => null);
  if ((r.status === 429 || throttled(j)) && !_retry) {
    const t = j?.extensions?.cost, secs = +r.headers.get('retry-after') || (t ? (t.requestedQueryCost - t.throttleStatus?.currentlyAvailable) / (t.throttleStatus?.restoreRate || 50) : 1);
    await new Promise(res => setTimeout(res, Math.min(2000, Math.max(250, (Number.isFinite(secs) ? secs : 1) * 1000))));
    return shopifyRaw(a, query, variables, { timeout, _retry: 1 });
  }
  if (r.status === 401 && !_retry && !a.token) { accounts.dropShopifyToken(a); return shopifyRaw(a, query, variables, { timeout, _retry: 1 }) }
  if (r.status === 429 || throttled(j)) throw new Error('Shopify is rate-limiting right now; try again in a few seconds.');
  if (!r.ok) throw new Error(`Shopify ${r.status}: ${SHOP_WHY[r.status] || String(errList(j)[0]?.message || 'request failed').slice(0, 160)}`);
  if (!j) throw new Error('Shopify sent back something that is not JSON.');
  if (errList(j).length && !j.data) throw new Error('Shopify: ' + errList(j).map(e => e.message).join('; ').slice(0, 300));
  return j;
}
// Mutation payloads report refusals as userErrors with a 200; surface them so nothing reads as done when it wasn't.
export function userErrors(data) {
  const out = [];
  for (const v of Object.values(data || {})) for (const e of (v && Array.isArray(v.userErrors) ? v.userErrors : [])) out.push([].concat(e.field || []).join('.') + (e.field ? ': ' : '') + e.message);
  return out;
}
// For the shopify_graphql tool: data only (no cost extensions), fitted under the brain's result cap.
export async function shopify(a, query, variables) {
  const j = await shopifyRaw(a, query, variables);
  const ue = userErrors(j.data);
  return { ...(ue.length ? { error: 'Shopify refused: ' + ue.join('; ').slice(0, 300), userErrors: ue } : {}), ...(errList(j).length ? { warnings: errList(j).map(e => String(e.message).slice(0, 200)).slice(0, 3) } : {}), data: fitJSON(j.data, 4500) };
}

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
