// Parcel tracking: "track my parcel AB123456789GB", "where's my DPD parcel", "where are my parcels".
// The carrier is read from the number's format. Tracking comes from 17TRACK when TRACK17_API_KEY is set,
// else Claude reads the carrier's public tracking page / search results via web search and hands over a
// structured {status, eta, events}; failing both, the carrier's own tracking link. Tracked parcels live in kv.
import Anthropic from '@anthropic-ai/sdk';
import { registerTools } from '../tools.js';
import { kv } from '../memory.js';
import { localTz } from '../here.js';

const client = () => process.env.ANTHROPIC_API_KEY ? (client.c ||= new Anthropic()) : null;
const MODEL = () => process.env.LIFE_MODEL || process.env.VOICE_MODEL || 'claude-haiku-5-5';
const enc = encodeURIComponent;

// [id, name, test, tracking url]. Order matters: the most specific formats first.
const UPU = { GB: 'royalmail', TH: 'thaipost', US: 'usps', PL: 'pocztapolska', DE: 'deutschepost', CN: 'chinapost' };
export const CARRIERS = {
  royalmail: { name: 'Royal Mail', url: n => `https://www.royalmail.com/track-your-item#/tracking-results/${n}` },
  parcelforce: { name: 'Parcelforce', url: n => `https://www.parcelforce.com/track-trace?trackNumber=${n}` },
  dpd: { name: 'DPD', url: n => `https://track.dpd.co.uk/search?reference=${n}` },
  evri: { name: 'Evri', url: n => `https://www.evri.com/track/parcel/${n}` },
  dhl: { name: 'DHL', url: n => `https://www.dhl.com/gb-en/home/tracking.html?tracking-id=${n}` },
  ups: { name: 'UPS', url: n => `https://www.ups.com/track?tracknum=${n}` },
  fedex: { name: 'FedEx', url: n => `https://www.fedex.com/fedextrack/?trknbr=${n}` },
  thaipost: { name: 'Thailand Post', url: n => `https://track.thailandpost.co.th/?trackNumber=${n}` },
  kerry: { name: 'KEX (Kerry)', url: n => `https://th.kex-express.com/en/track/?track=${n}` },
  flash: { name: 'Flash Express', url: n => `https://www.flashexpress.co.th/fle/tracking?se=${n}` },
  jt: { name: 'J&T Express', url: n => `https://www.jtexpress.co.th/service/track?billcode=${n}` },
  amazon: { name: 'Amazon', url: () => 'https://www.amazon.co.uk/gp/your-account/order-history' },
  usps: { name: 'USPS', url: n => `https://tools.usps.com/go/TrackConfirmAction?tLabels=${n}` },
  pocztapolska: { name: 'Poczta Polska', url: n => `https://emonitoring.poczta-polska.pl/?numer=${n}` },
  deutschepost: { name: 'Deutsche Post', url: n => `https://www.deutschepost.de/sendung/simpleQuery.html?form.sendungsnummer=${n}` },
  chinapost: { name: 'China Post', url: n => `https://parcelsapp.com/en/tracking/${n}` },
  other: { name: 'the carrier', url: n => `https://parcelsapp.com/en/tracking/${n}` },
};
const ALIASES = [[/royal ?mail/i, 'royalmail'], [/parcel ?force/i, 'parcelforce'], [/\bdpd\b/i, 'dpd'], [/evri|hermes/i, 'evri'], [/\bdhl\b/i, 'dhl'], [/\bups\b/i, 'ups'], [/fed ?ex/i, 'fedex'], [/thai(land)? ?post|ems/i, 'thaipost'], [/kerry|kex/i, 'kerry'], [/flash/i, 'flash'], [/j ?(&|and) ?t/i, 'jt'], [/amazon/i, 'amazon'], [/usps/i, 'usps']];

/** Best guess at the carrier from the number (and an optional carrier name he said). */
export function detectCarrier(number, said = '') {
  const a = ALIASES.find(([re]) => re.test(said || '')); if (a) return a[1];
  const n = String(number || '').toUpperCase().replace(/[\s-]/g, '');
  let m;
  if (/^1Z[0-9A-Z]{16}$/.test(n)) return 'ups';
  if (/^TBA\d{9,13}$/.test(n)) return 'amazon';
  if (/^(KEX|KER|KBK|KECT|SHP)\w{6,}$/.test(n)) return 'kerry';
  if (/^TH\d{10,13}[A-Z]?$/.test(n)) return 'flash';
  if (/^(JT|JNT)\d{10,14}$/.test(n)) return 'jt';
  if ((m = n.match(/^[A-Z]{2}\d{9}([A-Z]{2})$/))) { if (m[1] === 'GB') return /^(C|P)/.test(n) && !/^(RR|RA|RB|RC|LX|LV|LY)/.test(n) ? 'parcelforce' : 'royalmail'; return UPU[m[1]] || 'other' }
  if (/^[A-Z]{2}\d{7}$/.test(n)) return 'parcelforce';
  if (/^(H|T)[0-9A-Z]{15}$/.test(n) && /\d{6,}$/.test(n)) return 'evri';
  if (/^(JJD|JVGL|GM|LX|JD)\w{8,}$/.test(n) || /^\d{10}$/.test(n)) return 'dhl';
  if (/^\d{14}$/.test(n) || /^\d{14}[A-Z]$/.test(n)) return 'dpd';
  if (/^8\d{11}$/.test(n) && /Bangkok|Asia/.test(localTz())) return 'jt';
  if (/^(\d{12}|\d{15}|\d{20}|\d{22})$/.test(n)) return 'fedex';
  return 'other';
}
export const trackUrl = (carrier, n) => (CARRIERS[carrier] || CARRIERS.other).url(enc(n));

/* ---------- 17TRACK (optional, keyed) ---------- */
const ST17 = { NotFound: 'not found yet', InfoReceived: 'label created', InTransit: 'in transit', Expired: 'expired', AvailableForPickup: 'ready to collect', OutForDelivery: 'out for delivery', DeliveryFailure: 'delivery failed', Delivered: 'delivered', Exception: 'problem' };
async function track17(number) {
  const key = process.env.TRACK17_API_KEY; if (!key) return null;
  const post = async (path, body) => { const r = await fetch('https://api.17track.net/track/v2.2/' + path, { method: 'POST', signal: AbortSignal.timeout(9000), headers: { '17token': key, 'content-type': 'application/json' }, body: JSON.stringify(body) }); if (!r.ok) throw new Error('17TRACK ' + r.status); return r.json() };
  await post('register', [{ number }]).catch(() => {});
  const j = await post('gettrackinfo', [{ number }]);
  const ti = j?.data?.accepted?.[0]?.track_info; if (!ti) return null;
  const evs = (ti.tracking?.providers?.[0]?.events || []).map(e => ({ time: e.time_iso || e.time_utc || '', place: e.location || [e.address?.city, e.address?.country].filter(Boolean).join(', '), text: e.description || '' }));
  const st = ti.latest_status?.status || '';
  return { status: ST17[st] || st.toLowerCase() || 'unknown', stage: stageOf(ST17[st] || st), eta: ti.time_metrics?.estimated_delivery_date?.from || '', events: evs, origin: ti.shipping_info?.shipper_address?.country || '', destination: ti.shipping_info?.recipient_address?.country || '', source: '17track' };
}

/* ---------- Claude web search fallback ---------- */
const s = d => ({ type: 'string', description: d });
const REPORT = { name: 'tracking', description: 'Hand over the tracking you found. Call once.', input_schema: { type: 'object', required: ['found', 'status', 'say', 'events'], properties: {
  found: { type: 'boolean', description: 'False if you could not see any tracking for this number' },
  status: s('Short status: label created, in transit, at local depot, out for delivery, delivered, ready to collect, problem'),
  eta: s('Expected delivery date YYYY-MM-DD or a short phrase, or empty'), origin: s('Origin city/country if seen'), destination: s('Destination city/country if seen'),
  say: s('One short spoken sentence on where it is and when it arrives. No lists.'),
  events: { type: 'array', description: 'Newest first, max 10', items: { type: 'object', required: ['time', 'text'], properties: { time: s('ISO date/time or as shown'), place: s('Place, if shown'), text: s('What happened') } } } } } };
async function trackWeb(number, carrier) {
  const c = client(); if (!c) return null;
  const name = CARRIERS[carrier]?.name || 'unknown carrier';
  const messages = [{ role: 'user', content: `Find the current tracking status of parcel ${number} (carrier: ${name}; tracking page ${trackUrl(carrier, number)}). Search the web, read what you can, then call tracking. Never invent events; if nothing is visible, call tracking with found=false.` }];
  const tools = [{ type: 'web_search_20260318', name: 'web_search', max_uses: 3 }, REPORT];
  for (let step = 0; step < 4; step++) {
    const res = await c.messages.create({ model: MODEL(), max_tokens: 2000, output_config: { effort: 'low' }, system: 'You are a parcel-tracking helper. Report only what tracking sources actually show.', tools, messages });
    const call = res.content.find(b => b.type === 'tool_use' && b.name === 'tracking');
    if (call) { const r = call.input; if (!r.found) return null; return { status: r.status || 'unknown', stage: stageOf(r.status), eta: r.eta || '', origin: r.origin || '', destination: r.destination || '', events: (r.events || []).slice(0, 10), say: r.say, source: 'web' } }
    messages.push({ role: 'assistant', content: res.content });
    if (res.stop_reason !== 'pause_turn') messages.push({ role: 'user', content: 'Now call tracking with what you found.' });
  }
  return null;
}

// Journey stages, 0..4: label created, collected/in transit, at local depot, out for delivery, delivered.
export const STAGES = ['Label created', 'In transit', 'Local depot', 'Out for delivery', 'Delivered'];
export function stageOf(status = '') {
  const t = String(status).toLowerCase();
  if (/deliver(ed)?$|^delivered|signed|collected by/.test(t) && !/out for|fail|attempt/.test(t)) return 4;
  if (/out for|with (the )?(driver|courier)|on (its|the) way to you/.test(t)) return 3;
  if (/depot|local|arrived at|ready to collect|pickup|collect|customs|fail|attempt|problem|exception/.test(t)) return 2;
  if (/transit|collected|picked up|dispatched|shipped|sorting|hub|departed/.test(t)) return 1;
  return 0;
}

const saved = () => kv.get('parcels') || [];
function remember(p) {
  const list = saved().filter(x => x.number !== p.number);
  list.unshift(p); kv.set('parcels', list.slice(0, 12));
}

export async function track({ number, carrier = '', label = '' }) {
  number = String(number || '').toUpperCase().replace(/[\s-]/g, '').slice(0, 40);
  if (!number) throw new Error('I need the tracking number');
  const c = CARRIERS[carrier] ? carrier : detectCarrier(number, carrier);
  const prev = saved().find(x => x.number === number) || {};
  let info = null;
  try { info = await track17(number) } catch (e) { info = null }
  if (!info) { try { info = await trackWeb(number, c) } catch (e) { info = null } }
  const p = { number, carrier: c, carrier_name: CARRIERS[c].name, label: label || prev.label || '', url: trackUrl(c, number), checked: Date.now(),
    ...(info || { status: prev.status || 'unknown', stage: prev.stage ?? 0, eta: prev.eta || '', events: prev.events || [], source: 'link' }) };
  p.delivered = p.stage === 4;
  if (!p.say) p.say = info ? `Your ${p.label || p.carrier_name} parcel is ${p.status}${p.eta && !p.delivered ? ', due ' + etaSay(p.eta) : ''}.` : `I couldn't read the tracking for that ${p.carrier_name} parcel, so I've put their tracking page up.`;
  remember(p);
  return p;
}
const etaSay = e => { const t = Date.parse(e); return isFinite(t) && /^\d{4}-/.test(e) ? new Date(t).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) : e };
const panel = (list, title) => ({ type: 'parcel', id: 'parcel', title, stages: STAGES, parcels: list.map(({ say, ...p }) => p) });

registerTools([
  {
    name: 'track_parcel',
    description: 'Track a parcel by tracking number: "track my parcel AB123456789GB", "where\'s my DPD parcel 1550...". Detects the carrier; saves it for "where are my parcels".',
    input_schema: { type: 'object', required: ['number'], properties: { number: { type: 'string' }, carrier: { type: 'string', description: 'Only if he said it' }, label: { type: 'string', description: 'What it is, e.g. "new headphones"' } } },
    async run(input) {
      try {
        const p = await track(input);
        return { say: p.say, carrier: p.carrier_name, status: p.status, eta: p.eta, latest: p.events[0]?.text, tracking_url: p.url, show: { tool: 'show_panel', input: panel([p], p.label || `${p.carrier_name} parcel`) } };
      } catch (e) { return { error: e.message } }
    },
  },
  {
    name: 'parcels',
    description: 'All his tracked parcels: "where are my parcels", "any deliveries coming". Refreshes the ones not yet delivered.',
    input_schema: { type: 'object', properties: {} },
    async run() {
      const list = saved(); if (!list.length) return { none: true, note: 'No parcels saved yet. Ask for a tracking number and call track_parcel.' };
      const fresh = await Promise.all(list.slice(0, 6).map(p => p.delivered || Date.now() - p.checked < 20 * 60e3 ? p : track(p).catch(() => p)));
      const moving = fresh.filter(p => !p.delivered);
      const say = moving.length ? `${moving.length === 1 ? 'One parcel' : moving.length + ' parcels'} on the way. ${moving.slice(0, 2).map(p => `${p.label || p.carrier_name} is ${p.status}${p.eta ? ', due ' + etaSay(p.eta) : ''}`).join('; ')}.` : 'Everything you tracked has been delivered.';
      return { say, parcels: fresh.map(p => `${p.label || p.carrier_name} (${p.number}): ${p.status}${p.eta ? ', ETA ' + p.eta : ''}`), show: { tool: 'show_panel', input: panel(fresh, 'Your parcels') } };
    },
  },
]);

export function mount(app, auth) {
  app.post('/api/everyday/parcel', auth, async (req, res) => {
    try { const p = await track(req.body || {}); res.json(panel([p], p.label || `${p.carrier_name} parcel`)) } catch (e) { res.status(400).json({ error: e.message }) }
  });
}
