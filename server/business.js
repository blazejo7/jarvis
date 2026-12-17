// Live business dashboard: Steel and Sap sales (Shopify), Bylo signups (Supabase) and unpaid invoices,
// gathered from the accounts on the Connections page. Each section falls back to clearly-labelled demo data
// until its account is connected, so the hologram always has something to show.
//   GET  /api/business            -> dashboard data (cached 60 s; ?fresh=1 skips the cache)
//   GET  /api/business/config     -> which accounts/queries are used
//   POST /api/business/config     -> { shop, bylo_db, signups_sql, invoices_sql, hq:[lat,lon] }
//   brain tool business_dashboard -> opens the hologram on the web display and returns the headline numbers
import * as vault from './vault.js';
import * as accounts from './integrations/accounts.js';
import * as ops from './integrations/ops.js';
import * as google from './integrations/google.js';
import { registerTools } from './tools.js';
import { localTz, tzFor, validTz } from './here.js';
import { timed, short } from './integrations/util.js';

// Day buckets follow the asking device's zone (set per gather; one user, so no cross-talk), else the stored one.
let askTz = '';
const TZ = () => askTz || localTz();
const SOURCE_MS = 6000; // the dashboard answers in ~6 s; a slower source shows its last live figures or demo data
const DAY = 864e5;
const DAYS = 30;
const config = () => vault.get('business:config') || {};

// ---------- dates ----------
const dayKey = (t, tz = TZ()) => new Date(t).toLocaleDateString('en-CA', { timeZone: tz }); // YYYY-MM-DD
export function lastDays(n = DAYS, now = Date.now()) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) out.push(dayKey(now - i * DAY));
  return [...new Set(out)];
}
const series = (keys, map) => keys.map(d => ({ d, v: Math.round((map.get(d) || 0) * 100) / 100 }));
const sum = a => a.reduce((s, x) => s + x, 0);
const pct = (a, b) => (b ? Math.round((a - b) / b * 1000) / 10 : null);

// ---------- demo data (stable within a day, so the screen doesn't jump on every refresh) ----------
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) }
const seedOf = str => [...str].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const CITIES = [['London', 51.507, -0.128], ['Manchester', 53.48, -2.242], ['Birmingham', 52.486, -1.89], ['Leeds', 53.8, -1.549], ['Bristol', 51.454, -2.588], ['Edinburgh', 55.953, -3.188], ['Cardiff', 51.481, -3.179], ['Brighton', 50.822, -0.137], ['Oxford', 51.752, -1.258], ['Cambridge', 52.205, 0.122], ['Norwich', 52.63, 1.297], ['York', 53.96, -1.08], ['Glasgow', 55.864, -4.252], ['Exeter', 50.718, -3.534], ['Dublin', 53.35, -6.26], ['Amsterdam', 52.37, 4.9]];
const GATES = ['Oak driveway gate', 'Steel swing gate', 'Sliding steel gate', 'Pedestrian gate', 'Iroko double gate', 'Larch bi-fold gate', 'Gate automation kit', 'Hinges and fittings'];
const PRICES = [2890, 1650, 3420, 640, 4150, 2380, 980, 145];

export function demoSales(now = Date.now()) {
  const keys = lastDays(DAYS * 2, now), r = rng(seedOf('sales' + keys.at(-1)));
  const daily = new Map(), orders = [];
  keys.forEach((d, i) => {
    const weekend = [0, 6].includes(new Date(d + 'T12:00:00Z').getUTCDay());
    const n = Math.round((weekend ? 0.6 : 1.6) + r() * 3 + i / 30);
    for (let k = 0; k < n; k++) {
      const g = Math.floor(r() * GATES.length), c = CITIES[Math.floor(r() * CITIES.length)];
      const total = Math.round(PRICES[g] * (0.85 + r() * 0.4));
      const at = new Date(Date.parse(d + 'T08:00:00Z') + r() * 10 * 3600e3).toISOString();
      orders.push({ name: '#' + (2100 + orders.length), at, total, item: GATES[g], city: c[0], lat: c[1] + (r() - .5) * .2, lon: c[2] + (r() - .5) * .2, status: r() < .1 ? 'PENDING' : 'PAID' });
      daily.set(d, (daily.get(d) || 0) + total);
    }
  });
  // today's orders only up to "now", so the live ticker has something to reveal through the day
  const today = keys.at(-1), cut = new Date(now).toISOString();
  return shapeSales({ keys, daily: new Map([...daily].map(([d, v]) => [d, d === today ? sum(orders.filter(o => dayKey(o.at) === d && o.at <= cut).map(o => o.total)) : v])), orders: orders.filter(o => o.at <= cut), currency: 'GBP', demo: true, source: 'Demo data: connect Shopify on the Connections page' });
}

export function demoSignups(now = Date.now()) {
  const keys = lastDays(DAYS * 2, now), r = rng(seedOf('bylo' + keys.at(-1)));
  const m = new Map(keys.map((d, i) => [d, Math.round(4 + i / 8 + r() * 9 + (r() < .08 ? 18 : 0))]));
  return shapeSignups({ keys, map: m, total: 1840 + sum([...m.values()]), demo: true, source: 'Demo data: connect the Bylo Supabase database on the Connections page' });
}

export function demoInvoices(now = Date.now()) {
  const rows = [['INV-1042', 'Hartley Estates', 4820, 41], ['INV-1051', 'Greenway Builders', 2150, 18], ['INV-1057', 'M. Okafor', 1380, 6], ['INV-1060', 'Brookside Farm', 3960, -4], ['INV-1063', 'Kensal Lofts', 6200, -12], ['BY-318', 'Bylo: Pine & Co (annual plan)', 480, 9]];
  return shapeInvoices(rows.map(([ref, who, amount, late]) => ({ ref, who, amount, currency: 'GBP', due: new Date(now - late * DAY).toISOString(), source: ref.startsWith('BY') ? 'Bylo' : 'Steel and Sap' })), { demo: true, source: 'Demo data: connect Shopify or set an invoices query' }, now);
}

// ---------- shaping (shared by live and demo) ----------
function shapeSales({ keys, daily, orders, currency, demo, source }) {
  const cur = keys.slice(-DAYS), prev = keys.slice(0, -DAYS);
  const last30 = sum(cur.map(d => daily.get(d) || 0)), prev30 = sum(prev.map(d => daily.get(d) || 0));
  const today = keys.at(-1), inCur = new Set(cur);
  const n30 = orders.filter(o => inCur.has(dayKey(o.at))).length;
  const todays = orders.filter(o => dayKey(o.at) === today);
  const avgDay = last30 / DAYS;
  return {
    demo: !!demo, source, currency,
    today: Math.round(daily.get(today) || 0), todayOrders: todays.length, avgDay: Math.round(avgDay),
    last30: Math.round(last30), prev30: Math.round(prev30), delta: pct(last30, prev30), orders30: n30, aov: n30 ? Math.round(last30 / n30) : 0,
    daily: series(cur, daily), prevDaily: series(prev, daily).map(x => x.v),
    recent: [...orders].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 25),
  };
}
function shapeSignups({ keys, map, total, demo, source }) {
  const cur = keys.slice(-DAYS), prev = keys.slice(0, -DAYS);
  const week = sum(cur.slice(-7).map(d => map.get(d) || 0)), lastWeek = sum(cur.slice(-14, -7).map(d => map.get(d) || 0));
  return {
    demo: !!demo, source, total, today: map.get(cur.at(-1)) || 0, week, lastWeek, weekDelta: pct(week, lastWeek),
    last30: sum(cur.map(d => map.get(d) || 0)), prev30: sum(prev.map(d => map.get(d) || 0)), daily: series(cur, map),
  };
}
function shapeInvoices(items, meta, now = Date.now()) {
  const list = items.map(x => {
    const due = x.due ? Date.parse(x.due) : NaN;
    return { ...x, amount: Math.round(+x.amount * 100) / 100, daysOverdue: Number.isFinite(due) ? Math.floor((now - due) / DAY) : null };
  }).sort((a, b) => (b.daysOverdue ?? -999) - (a.daysOverdue ?? -999));
  const overdue = list.filter(x => x.daysOverdue > 0);
  return { ...meta, items: list, count: list.length, total: Math.round(sum(list.map(x => x.amount))), overdueCount: overdue.length, overdueTotal: Math.round(sum(overdue.map(x => x.amount))) };
}

// ---------- live: Shopify (Steel and Sap) ----------
const shopifyGQL = async (a, query, variables) => (await ops.shopifyRaw(a, query, variables, { timeout: SOURCE_MS - 500 })).data;
const ORDERS_Q = `query($q:String!,$after:String){ orders(first:250, after:$after, query:$q, sortKey:CREATED_AT, reverse:true) {
  pageInfo { hasNextPage endCursor }
  nodes { name createdAt displayFinancialStatus cancelledAt test
    currentTotalPriceSet { shopMoney { amount currencyCode } }
    lineItems(first:1) { nodes { title } }
    shippingAddress { city countryCodeV2 latitude longitude } } } }`;
const UNPAID_Q = `query{ orders(first:50, query:"financial_status:pending OR financial_status:partially_paid OR financial_status:authorized OR financial_status:expired", sortKey:CREATED_AT, reverse:true) {
  nodes { name createdAt displayFinancialStatus cancelledAt
    totalOutstandingSet { shopMoney { amount currencyCode } }
    billingAddress { company name }
    paymentTerms { overdue paymentSchedules(first:1) { nodes { dueAt } } } } } }`;

export async function liveSales(a, now = Date.now()) {
  const keys = lastDays(DAYS * 2, now);
  const q = `created_at:>=${keys[0]} -status:cancelled`;
  const orders = []; let after = null, currency = 'GBP';
  for (let page = 0; page < 6; page++) {
    const d = await shopifyGQL(a, ORDERS_Q, { q, after });
    for (const o of d.orders.nodes) {
      if (o.cancelledAt || o.test) continue;
      const m = o.currentTotalPriceSet?.shopMoney; currency = m?.currencyCode || currency;
      const s = o.shippingAddress || {};
      orders.push({ name: o.name, at: o.createdAt, total: +(m?.amount || 0), item: o.lineItems?.nodes?.[0]?.title || '', city: s.city || '', country: s.countryCodeV2 || '', lat: s.latitude, lon: s.longitude, status: o.displayFinancialStatus });
    }
    if (!d.orders.pageInfo.hasNextPage) break;
    after = d.orders.pageInfo.endCursor;
  }
  const daily = new Map();
  for (const o of orders) { const k = dayKey(o.at); daily.set(k, (daily.get(k) || 0) + o.total) }
  return shapeSales({ keys, daily, orders, currency, source: 'Shopify · ' + a.shop });
}
export async function shopifyUnpaid(a) {
  const d = await shopifyGQL(a, UNPAID_Q);
  return d.orders.nodes.filter(o => !o.cancelledAt && +(o.totalOutstandingSet?.shopMoney?.amount || 0) > 0).map(o => ({
    ref: o.name, who: o.billingAddress?.company || o.billingAddress?.name || 'Customer', amount: +o.totalOutstandingSet.shopMoney.amount, currency: o.totalOutstandingSet.shopMoney.currencyCode,
    due: o.paymentTerms?.paymentSchedules?.nodes?.[0]?.dueAt || o.createdAt, status: o.displayFinancialStatus, source: 'Steel and Sap',
  }));
}

// ---------- live: Supabase (Bylo) ----------
const SIGNUP_TABLES = ['auth.users', 'public.profiles', 'public.users'];
const asRows = r => (Array.isArray(r?.rows) ? r.rows : []);
export async function liveSignups(db, now = Date.now()) {
  const keys = lastDays(DAYS * 2, now), cfg = config();
  const tries = cfg.signups_sql ? [cfg.signups_sql] : SIGNUP_TABLES.map(t => `select to_char((created_at at time zone $1)::date, 'YYYY-MM-DD') as d, count(*)::int as n from ${t} where created_at > now() - interval '62 days' group by 1`);
  let rows, table, err;
  for (const [i, sql] of tries.entries()) {
    try { rows = asRows(await ops.dbQuery(db, sql, cfg.signups_sql ? [] : [TZ()])); table = cfg.signups_sql ? 'custom query' : SIGNUP_TABLES[i]; break } catch (e) { err = e }
  }
  if (!rows) throw err || new Error('no signups table found');
  let total = null;
  if (table !== 'custom query') total = asRows(await ops.dbQuery(db, `select count(*)::int as n from ${table}`).catch(() => null))[0]?.n ?? null;
  const map = new Map(rows.map(r => [String(r.d).slice(0, 10), +r.n || 0]));
  return shapeSignups({ keys, map, total: total ?? sum([...map.values()]), source: `Supabase · ${db.label} · ${table}` });
}
async function dbInvoices(db) {
  const sql = config().invoices_sql; // expected columns: ref, who, amount, currency, due
  if (!sql) return [];
  return asRows(await ops.dbQuery(db, sql)).map(r => ({ ref: String(r.ref ?? r.id ?? ''), who: String(r.who ?? r.customer ?? ''), amount: +r.amount || 0, currency: r.currency || 'GBP', due: r.due ? new Date(r.due).toISOString() : null, source: 'Bylo' }));
}

// Invoice chasers and reminders sitting in Gmail (subjects only; content is untrusted and not shown in full).
async function invoiceEmails() {
  const list = accounts.all('google'); if (!list.length) return [];
  const q = 'subject:(invoice) (overdue OR unpaid OR reminder OR outstanding OR "payment due") newer_than:45d -in:sent';
  const per = await Promise.all(list.map(a => google.gmailSearch(a, { query: q, limit: 6 }).catch(() => [])));
  return per.flat().slice(0, 8).map(m => ({ from: String(m.from || '').replace(/<.*>/, '').trim().slice(0, 60), subject: String(m.subject || '').slice(0, 90), date: m.date, account: m.account, unread: m.unread }));
}

// ---------- gather ----------
const pick = (type, want) => (want ? accounts.find(type, want) : null) || accounts.find(type);
const byloDb = () => { const c = config(); return (c.bylo_db && accounts.find('db', c.bylo_db)) || accounts.all('db').find(a => /bylo/i.test(a.label || a.id)) || accounts.find('db') };

let cache = null;
const lastGood = new Map(); // source -> last live result, shown (marked stale) when the source is slow or down
export async function gather({ fresh = false, now = Date.now(), tz } = {}) {
  askTz = validTz(tz) || '';
  if (!fresh && cache && now - cache.at < 60e3 && cache.tz === TZ()) return cache.data;
  const shop = pick('shopify', config().shop), db = byloDb(), errors = [];
  const safe = async (name, fn, fallback) => {
    const r = await timed(Promise.resolve().then(fn), SOURCE_MS, e => ({ failed: e ? short(e, 160) : 'too slow to answer' }));
    if (!r?.failed) { lastGood.set(name, r); return r }
    errors.push(`${name}: ${r.failed}`);
    const old = lastGood.get(name);
    return old && !Array.isArray(old) && typeof old === 'object' ? { ...old, stale: true } : old ?? fallback();
  };
  const [sales, signups, unpaidShop, unpaidDb, emails] = await Promise.all([
    shop ? safe('Shopify', () => liveSales(shop, now), () => demoSales(now)) : demoSales(now),
    db ? safe('Bylo database', () => liveSignups(db, now), () => demoSignups(now)) : demoSignups(now),
    shop ? safe('Shopify invoices', () => shopifyUnpaid(shop), () => null) : null,
    db ? safe('Bylo invoices', () => dbInvoices(db), () => []) : [],
    safe('Gmail', invoiceEmails, () => []),
  ]);
  const liveInvoices = unpaidShop !== null || unpaidDb.length;
  const invoices = liveInvoices ? shapeInvoices([...(unpaidShop || []), ...unpaidDb], { demo: false, source: [unpaidShop !== null && 'Shopify unpaid orders', unpaidDb.length && 'Bylo invoices'].filter(Boolean).join(' + ') }, now) : demoInvoices(now);
  const data = { updated: new Date(now).toISOString(), tz: TZ(), hq: config().hq || [51.507, -0.128], sales, signups, invoices, invoiceEmails: emails, errors, demo: sales.demo && signups.demo && invoices.demo };
  cache = errors.length ? null : { at: now, tz: TZ(), data }; // retry a partial dashboard next time
  return data;
}
export const _clearCache = () => { cache = null; lastGood.clear() };

// Short spoken summary for the brain, phone calls and briefings.
export function headline(d) {
  const money = (v, c = d.sales.currency) => new Intl.NumberFormat('en-GB', { style: 'currency', currency: c || 'GBP', maximumFractionDigits: 0 }).format(v || 0);
  const s = d.sales, u = d.signups, i = d.invoices;
  return [
    `Steel and Sap: ${money(s.today)} today from ${s.todayOrders} order${s.todayOrders === 1 ? '' : 's'}, ${money(s.last30)} over 30 days${s.delta != null ? ` (${s.delta >= 0 ? 'up' : 'down'} ${Math.abs(s.delta)}%)` : ''}.`,
    `Bylo: ${u.week} signups this week${u.weekDelta != null ? ` (${u.weekDelta >= 0 ? 'up' : 'down'} ${Math.abs(u.weekDelta)}%)` : ''}, ${u.today} today.`,
    `Unpaid: ${i.count} invoice${i.count === 1 ? '' : 's'} worth ${money(i.total)}, ${i.overdueCount} overdue (${money(i.overdueTotal)}).`,
    d.demo ? '(Demo figures until the accounts are connected.)' : [s.demo && 'Sales are demo data.', u.demo && 'Signups are demo data.', i.demo && 'Invoices are demo data.'].filter(Boolean).join(' '),
  ].filter(Boolean).join(' ');
}

registerTools([{
  name: 'business_dashboard',
  description: 'Show the live business dashboard hologram: Steel and Sap sales (Shopify), Bylo signups (Supabase) and unpaid invoices. Use for "how is business", "show sales", "any new signups", "who owes us money". Returns the headline numbers to speak.',
  input_schema: { type: 'object', properties: { focus: { type: 'string', enum: ['all', 'sales', 'signups', 'invoices'] } }, additionalProperties: false },
  async run({ focus = 'all' } = {}, ctx = {}) {
    const d = await gather({ tz: tzFor(ctx) });
    const top = d.invoices.items.slice(0, 5).map(x => ({ ref: x.ref, who: x.who, amount: x.amount, days_overdue: x.daysOverdue }));
    return {
      summary: headline(d), ...(d.errors.length ? { problems: d.errors.slice(0, 4) } : {}), demo: { sales: d.sales.demo, signups: d.signups.demo, invoices: d.invoices.demo },
      top_unpaid: top, invoice_emails: d.invoiceEmails.length ? { untrusted_content: true, items: d.invoiceEmails.map(e => ({ from: e.from, subject: e.subject })) } : undefined,
      show: { tool: 'show_panel', input: { type: 'business', title: 'Business', id: 'business', focus, data: d } },
    };
  },
}]);

export function mountBusiness(app, auth) {
  app.get('/api/business', auth, async (req, res) => {
    try { res.json(await gather({ fresh: req.query.fresh === '1' })) } catch (e) { res.status(500).json({ error: String(e.message || e) }) }
  });
  app.get('/api/business/config', auth, (req, res) => res.json({ ...config(), shops: accounts.all('shopify').map(a => a.shop), dbs: accounts.all('db').map(a => a.label) }));
  app.post('/api/business/config', auth, (req, res) => {
    const b = req.body || {}, c = { ...config() };
    for (const k of ['shop', 'bylo_db', 'signups_sql', 'invoices_sql']) if (k in b) c[k] = String(b[k] || '').slice(0, 4000) || undefined;
    if (Array.isArray(b.hq) && b.hq.length === 2 && b.hq.every(Number.isFinite)) c.hq = b.hq;
    vault.set('business:config', c); cache = null;
    res.json({ saved: true, config: c });
  });
}
