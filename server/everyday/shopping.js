// Price check: "how much is a PS5 in Thailand", "cheapest AirPods Pro in the UK", "where can I buy a Dyson in
// Chiang Mai", "is it cheaper in the UK or Thailand". Claude searches the web for 3-6 real offers, each converted to
// GBP and the local currency (open.er-api.com, free), and the panel races them as bars, cheapest glowing.
import Anthropic from '@anthropic-ai/sdk';
import { registerTools } from '../tools.js';
import { localTz, localCity } from '../here.js';

const client = () => process.env.ANTHROPIC_API_KEY ? (client.c ||= new Anthropic()) : null;
const MODEL = () => process.env.LIFE_MODEL || process.env.VOICE_MODEL || 'claude-haiku-5-5';

// Where he is -> local currency, from the time zone (the device's live zone wins).
const TZ_CUR = { 'Asia/Bangkok': 'THB', 'Europe/London': 'GBP', 'Europe/Warsaw': 'PLN', 'Europe/Dublin': 'EUR', 'Europe/Paris': 'EUR', 'Europe/Berlin': 'EUR', 'Europe/Madrid': 'EUR', 'Europe/Rome': 'EUR', 'Europe/Amsterdam': 'EUR', 'Europe/Lisbon': 'EUR', 'America/New_York': 'USD', 'America/Los_Angeles': 'USD', 'America/Chicago': 'USD', 'Asia/Tokyo': 'JPY', 'Asia/Singapore': 'SGD', 'Asia/Kuala_Lumpur': 'MYR', 'Asia/Ho_Chi_Minh': 'VND', 'Asia/Dubai': 'AED', 'Australia/Sydney': 'AUD', 'Asia/Hong_Kong': 'HKD', 'Asia/Manila': 'PHP', 'Asia/Jakarta': 'IDR', 'Asia/Makassar': 'IDR' };
export const localCurrency = (tz = localTz()) => TZ_CUR[tz] || (/^Europe\//.test(tz) ? 'EUR' : /^America\//.test(tz) ? 'USD' : 'GBP');

let fx = null;
export async function rates() {
  if (fx && fx.until > Date.now()) return fx.r;
  const r = await fetch('https://open.er-api.com/v6/latest/GBP', { signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error('rates HTTP ' + r.status);
  const j = await r.json(); if (!j.rates) throw new Error('no rates');
  fx = { r: j.rates, until: Date.now() + 6 * 3600e3 }; return j.rates;
}

const s = d => ({ type: 'string', description: d });
const OFFERS = { name: 'offers', description: 'Hand over the offers you found. Call once.', input_schema: { type: 'object', required: ['product', 'say', 'offers'], properties: {
  product: s('The exact product, e.g. "Sony PlayStation 5 Slim (disc)"'),
  say: s('One or two short spoken sentences: the best price and where, like a friend. No lists.'),
  offers: { type: 'array', description: '3-6 real, current offers; cheapest first', items: { type: 'object', required: ['store', 'price', 'currency', 'region'], properties: {
    store: s('Shop name'), price: { type: 'number', description: 'Price as a number, in the listed currency' }, currency: s('ISO code, e.g. GBP, THB'),
    region: s('Country of the shop, e.g. "UK", "Thailand"'), url: s('Product page URL'), note: s('Max 8 words: condition, model variant, deal, branch location'), in_stock: { type: 'boolean' } } } } } } };

const cache = new Map();
export async function priceCheck({ product, where = '', tz = '', city = '' }) {
  const c = client(); if (!c) throw new Error('price checks need the Claude key');
  product = String(product || '').trim().slice(0, 160); where = String(where || '').trim().slice(0, 100);
  if (!product) throw new Error('what product?');
  const local = localCurrency(tz || localTz()); city = city || localCity();
  const area = where || [city, { THB: 'Thailand', GBP: 'UK', PLN: 'Poland', USD: 'USA' }[local]].filter(Boolean).join(', ') || 'UK';
  const key = (product + '|' + area + '|' + local).toLowerCase();
  const hit = cache.get(key); if (hit && hit.until > Date.now()) return hit.v;
  const compare = /\bor\b|\bvs\.?\b|versus|compare/i.test(area);
  const messages = [{ role: 'user', content: `Find current prices for "${product}" in ${area}.${compare ? ' Give offers from each place so they can be compared.' : ''} Prefer major reputable shops (official stores, big retailers, marketplaces like Amazon, Lazada, Shopee, Argos, Currys, Power Buy, Banana IT) and local branches if a city is named. New items unless asked otherwise. Search the web, then call offers with 3-6 offers. Never invent prices.` }];
  const tools = [{ type: 'web_search_20260318', name: 'web_search', max_uses: 3 }, OFFERS];
  let got = null;
  for (let step = 0; step < 4 && !got; step++) {
    const res = await c.messages.create({ model: MODEL(), max_tokens: 2500, output_config: { effort: 'low' }, system: 'You are a sharp price-comparison shopper. Report real prices you actually saw, with product page links.', tools, messages });
    const call = res.content.find(b => b.type === 'tool_use' && b.name === 'offers');
    if (call) { got = call.input; break }
    messages.push({ role: 'assistant', content: res.content });
    if (res.stop_reason !== 'pause_turn') messages.push({ role: 'user', content: 'Now call offers with what you found.' });
  }
  const raw = (got?.offers || []).filter(o => o && o.store && isFinite(+o.price) && +o.price > 0);
  if (!raw.length) throw new Error(`I couldn't find prices for ${product}`);
  let r = null; try { r = await rates() } catch { r = null }
  const toGBP = (n, cur) => cur === 'GBP' ? n : r?.[cur] ? n / r[cur] : null;
  const offers = raw.slice(0, 6).map(o => {
    const cur = String(o.currency || local).toUpperCase().slice(0, 3), price = +o.price, gbp = toGBP(price, cur);
    return { store: String(o.store).slice(0, 60), price, currency: cur, gbp: gbp == null ? null : Math.round(gbp * 100) / 100, local: gbp != null && r?.[local] ? Math.round(gbp * r[local] * 100) / 100 : (cur === local ? price : null), region: o.region || '', url: o.url || '', note: o.note || '', in_stock: o.in_stock !== false };
  }).sort((a, b) => (a.gbp ?? Infinity) - (b.gbp ?? Infinity));
  offers.forEach((o, i) => { o.n = i + 1 });
  // Verdict across regions: cheapest per region, by GBP.
  const best = {}; for (const o of offers) if (o.gbp != null && o.region && (!best[o.region] || o.gbp < best[o.region].gbp)) best[o.region] = o;
  const regions = Object.values(best).sort((a, b) => a.gbp - b.gbp);
  let verdict = '';
  if (regions.length > 1) { const d = Math.round(regions[1].gbp - regions[0].gbp); verdict = d < 2 ? `About the same in ${regions[0].region} and ${regions[1].region}` : `${regions[0].region} is £${d} cheaper` }
  else if (offers.length > 1 && offers.at(-1).gbp != null && offers[0].gbp != null) verdict = `${offers[0].store} saves you £${Math.round(offers.at(-1).gbp - offers[0].gbp)}`;
  const v = { type: 'prices', id: 'prices', title: got.product || product, product: got.product || product, query: product, where: area, local, say: got.say + (verdict && regions.length > 1 ? ` ${verdict}.` : ''), verdict, offers, cheapest: offers[0].n };
  cache.set(key, { v, until: Date.now() + 30 * 60e3 }); if (cache.size > 100) cache.delete(cache.keys().next().value);
  return v;
}

registerTools([{
  name: 'price_check',
  description: 'Compare real shop prices: "how much is a PS5 in Thailand", "cheapest AirPods Pro in the UK", "where can I buy a Dyson in Chiang Mai", "is it cheaper in the UK or Thailand". where: place(s), or empty for where he is.',
  input_schema: { type: 'object', required: ['product'], properties: { product: { type: 'string' }, where: { type: 'string', description: 'e.g. "UK", "Chiang Mai", "UK or Thailand"; empty = where he is' } } },
  async run(input, ctx) {
    try {
      const v = await priceCheck({ ...input, tz: ctx?.where?.tz, city: ctx?.where?.city });
      return { say: v.say, verdict: v.verdict, offers: v.offers.map(o => `${o.n}. ${o.store} (${o.region}): ${o.price} ${o.currency}${o.gbp != null && o.currency !== 'GBP' ? ` = £${o.gbp}` : ''}${o.in_stock ? '' : ', out of stock'}`), show: { tool: 'show_panel', input: v } };
    } catch (e) { return { error: e.message } }
  },
}]);

export function mount(app, auth) {
  app.post('/api/everyday/prices', auth, async (req, res) => {
    try { res.json(await priceCheck(req.body || {})) } catch (e) { res.status(e.message.includes('Claude key') ? 503 : 500).json({ error: e.message }) }
  });
}
