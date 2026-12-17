// Everyday life: "a good place for food", "bars for tonight", "what's on this weekend", "plan my evening",
// "somewhere for brunch", "a good barber", "order takeaway". Claude searches the web for genuinely good,
// current options, every pick is put on the map, and the web app shows them as a hologram map + ranked cards
// that you follow up by voice ("take me to number two", "something cheaper", "tell me about the first one").
import Anthropic from '@anthropic-ai/sdk';
import { registerTools } from './tools.js';
import { BY_COUNTRY, DEFAULT_RIDES, rideLink } from './bookings/rides.js';
import { localTz, localCity } from './here.js';

const client = process.env.ANTHROPIC_API_KEY ? new Anthropic() : null;
const MODEL = () => process.env.LIFE_MODEL || process.env.VOICE_MODEL || 'claude-haiku-5-5';
const UA = { 'user-agent': 'Jarvis/1.0 (personal assistant)' };
const getJSON = async (url, ms = 7000) => { const r = await fetch(url, { signal: AbortSignal.timeout(ms), headers: UA }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json() };

const str = (description) => ({ type: 'string', description });
const PICKS = {
  name: 'picks', strict: true,
  description: 'Hand over your final picks. Call this once, after searching.',
  input_schema: {
    type: 'object', additionalProperties: false, required: ['title', 'say', 'places'],
    properties: {
      title: str('Short panel title, e.g. "Dinner in Soho" or "Your evening in Shoreditch"'),
      say: str('One or two short spoken sentences: the top pick and why, like a friend would say it. No lists.'),
      places: {
        type: 'array', description: 'Best first. 3-6 for picks; 3-5 stops in order for a plan.',
        items: {
          type: 'object', additionalProperties: false, required: ['name', 'tag', 'why', 'address', 'price', 'rating', 'time'],
          properties: {
            name: str('The venue or event name exactly as it is listed'),
            tag: str('2-3 words: cuisine or kind, e.g. "Bombay café", "Rooftop bar", "Live jazz"'),
            why: str('Max 14 words on what makes it good'),
            address: str('Street address with area and city, as precise as you found'),
            price: str('£, ££, £££ (or local currency symbols), or empty'),
            rating: str('Review score like "4.6" if you saw one, else empty'),
            time: str('For a plan: start time like "19:00". For events: date/time. Else empty.'),
          },
        },
      },
    },
  },
};

const PRICE = { GB: '£', TH: '฿', US: '$', PL: 'zł', EU: '€' };
async function reverse(lat, lon) {
  try {
    const g = await getJSON(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lon}&limit=1`);
    const p = g.features?.[0]?.properties || {};
    return { area: [p.district || p.locality || p.suburb, p.city || p.county].filter(Boolean).join(', '), city: p.city || p.county || '', cc: (p.countrycode || '').toUpperCase(), country: p.country || '' };
  } catch { return {} }
}
async function locate(place, near) {
  const bias = near ? `&lat=${near.lat}&lon=${near.lon}` : '';
  try {
    const g = await getJSON(`https://photon.komoot.io/api/?limit=1${bias}&q=${encodeURIComponent(place)}`);
    const f = g.features?.[0]; if (!f) return null;
    return { lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], cc: (f.properties.countrycode || '').toUpperCase() };
  } catch { return null }
}
const km = (a, b) => { const R = 6371, r = x => x * Math.PI / 180, dLa = r(b.lat - a.lat), dLo = r(b.lon - a.lon); const h = Math.sin(dLa / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)) };

// Takeaway apps by country, opened with a search for what was asked.
const DELIVERY = {
  GB: [['Deliveroo', q => 'https://deliveroo.co.uk/search?q=' + q], ['Uber Eats', q => 'https://www.ubereats.com/search?q=' + q], ['Just Eat', q => 'https://www.just-eat.co.uk/search?q=' + q]],
  TH: [['Grab Food', () => 'https://food.grab.com/th/en/'], ['LINE MAN', () => 'https://lineman.line.me/'], ['foodpanda', () => 'https://www.foodpanda.co.th/']],
  PL: [['Pyszne.pl', () => 'https://www.pyszne.pl/'], ['Uber Eats', q => 'https://www.ubereats.com/search?q=' + q], ['Glovo', () => 'https://glovoapp.com/pl/']],
};
const deliveryFor = (cc, what) => (DELIVERY[cc] || [['Uber Eats', q => 'https://www.ubereats.com/search?q=' + q]]).map(([name, u]) => ({ name, url: u(encodeURIComponent(what)) }));

const cache = new Map();
/**
 * Find good places / events, or plan an outing.
 * what: in the user's words. area: a place name, or '' for near them. mode: 'picks' | 'plan' | 'takeaway'.
 * near: {lat, lon} from the device, when known. home: fallback city.
 */
export async function findPlaces({ what, area = '', mode = 'picks', near = null, home = '', tz = '' }) {
  if (!client) throw new Error('my brain needs the Claude key to search for places');
  what = String(what || '').trim().slice(0, 200); area = String(area || '').trim().slice(0, 100);
  if (!what) throw new Error('nothing to look for');
  let center = null, where = area, cc = '';
  if (!area && near && isFinite(+near.lat) && isFinite(+near.lon)) {
    center = { lat: +near.lat, lon: +near.lon };
    const r = await reverse(center.lat, center.lon); where = r.area || r.city || home; cc = r.cc;
  }
  // No trusted position: the city from the device's time zone (Europe/London -> London), then HOME_CITY.
  const tzCity = /^(Europe|Asia|America|Africa|Australia|Pacific)\//.test(tz || '') ? tz.split('/').pop().replace(/_/g, ' ') : '';
  if (!where) where = home || localCity() || tzCity || 'London';
  if (!center) { const c = await locate(where); if (c) { center = { lat: c.lat, lon: c.lon }; cc = c.cc } }
  const key = [mode, what.toLowerCase(), where.toLowerCase()].join('|');
  const hit = cache.get(key); if (hit && hit.until > Date.now()) return hit.v;

  const now = new Date().toLocaleString('en-GB', { timeZone: tz || localTz(), weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const task = mode === 'plan'
    ? `Plan this outing: "${what}". Area: ${where}. It is ${now}. Give 3-5 stops in order with sensible start times, close enough to walk or a short ride between them, each one a well-reviewed real place that is open at that time.`
    : mode === 'takeaway'
      ? `They want takeaway or delivery: "${what}". Area: ${where}. It is ${now}. Pick 3-5 well-reviewed places nearby that deliver or do takeaway.`
      : `They asked: "${what}". Area: ${where}. It is ${now}. Find 4-6 genuinely good, currently operating options that fit (open at this time of day if it matters). Prefer places locals and recent reviews rate highly (Google, TripAdvisor, Time Out, The Infatuation, local guides), and vary them a little (price, style) unless they were specific.`;
  const messages = [{ role: 'user', content: `${task}\nSearch the web, then call picks. Use exact venue names and street addresses so they can be found on a map. Prices in the local currency (${PRICE[cc] || 'local'}).` }];
  const tools = [{ type: 'web_search_20260318', name: 'web_search', max_uses: 3 }, PICKS];
  let picks = null;
  for (let step = 0; step < 4 && !picks; step++) {
    const res = await client.messages.create({ model: MODEL(), max_tokens: 3000, output_config: { effort: 'low' }, system: 'You are Jarvis\'s local-expert scout. You find great real places quickly and hand them over with the picks tool. Never invent venues.', tools, messages });
    const call = res.content.find(b => b.type === 'tool_use' && b.name === 'picks');
    if (call) { picks = call.input; break }
    messages.push({ role: 'assistant', content: res.content });
    if (res.stop_reason !== 'pause_turn') messages.push({ role: 'user', content: 'Now call picks with what you found.' });
  }
  if (!picks?.places?.length) throw new Error('I could not find anything good for that');

  const places = (await Promise.all(picks.places.slice(0, 6).map(async (p, i) => {
    const pos = await locate(`${p.name}, ${p.address}`, center) || await locate(p.address, center);
    const out = { n: i + 1, ...p, lat: pos?.lat ?? null, lon: pos?.lon ?? null };
    if (pos && center) out.km = Math.round(km(center, pos) * 100) / 100;
    out.maps = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`${p.name} ${p.address}`);
    return out;
  })));
  // Drop map pins that landed far away (a wrong geocode), but keep the card.
  for (const p of places) if (p.km > 60) { p.lat = p.lon = null; delete p.km }
  const v = { type: 'places', id: 'places', kind: 'places', title: picks.title || what, mode, what, area: where, say: picks.say, places, here: near && center ? center : null, center, cc,
    rides: (BY_COUNTRY[cc] || DEFAULT_RIDES), delivery: mode === 'takeaway' ? deliveryFor(cc, what) : [] };
  cache.set(key, { v, until: Date.now() + 15 * 60e3 });
  if (cache.size > 200) cache.delete(cache.keys().next().value);
  return v;
}

/** Ride links to one place (the app finishes the booking; price is confirmed in the app). */
export function ridesTo(place, apps, from) {
  const drop = { lat: place.lat, lng: place.lon, name: place.name, address: place.address };
  const pick = from ? { lat: from.lat, lng: from.lon, name: 'Current location' } : null;
  return apps.map(a => { try { return rideLink(a, pick, drop) } catch { return null } }).filter(Boolean);
}

const nearOf = ctx => (ctx?.where && isFinite(+ctx.where.lat) && isFinite(+ctx.where.lon)) ? { lat: +ctx.where.lat, lon: +ctx.where.lon } : null;

registerTools([{
  name: 'find_places', strict: true,
  description: 'Recommend real places and plan outings, shown on the display as a live map with ranked picks. Use for ANY "good place to eat / for food / for drinks / for brunch / coffee / bars / restaurants / things to do / what\'s on tonight or this weekend / date night ideas / somewhere to take the kids / a good barber, gym, spa, hotel / where can I buy X", for "plan my evening / day out", and for "order takeaway / food delivery". mode: picks, plan (an ordered itinerary) or takeaway. area: a place name, or empty for near the user.',
  input_schema: { type: 'object', additionalProperties: false, required: ['what', 'area', 'mode'], properties: { what: str('What they want, in their words, with any details (cuisine, budget, vibe, who with, when)'), area: str('Place name, or empty for near the user'), mode: { type: 'string', enum: ['picks', 'plan', 'takeaway'] } } },
  async run(input, ctx) {
    const v = await findPlaces({ ...input, near: nearOf(ctx), home: ctx?.where?.city, tz: ctx?.where?.tz });
    return { show: { tool: 'show_panel', input: v }, said_for_you: v.say, picks: v.places.map(p => `${p.n}. ${p.name} (${p.tag}${p.price ? ', ' + p.price : ''}${p.km != null ? ', ' + p.km + ' km' : ''}): ${p.why}`), note: 'The map and cards are on screen. Say the said_for_you line (or your own short version) and offer to take them to one.' };
  },
}]);

export function mountLife(app, auth) {
  app.post('/api/life/places', auth, async (req, res) => {
    try {
      const b = req.body || {};
      res.json(await findPlaces({ what: b.what, area: b.area, mode: ['plan', 'takeaway'].includes(b.mode) ? b.mode : 'picks', near: b.near, home: b.home, tz: b.tz }));
    } catch (e) { res.status(e.message.includes('Claude key') ? 503 : 500).json({ error: e.message }) }
  });
  app.post('/api/life/rides', auth, (req, res) => {
    const { place, from, cc } = req.body || {};
    if (!place || !isFinite(+place.lat)) return res.status(400).json({ error: 'place with lat/lon required' });
    res.json({ options: ridesTo(place, BY_COUNTRY[cc] || DEFAULT_RIDES, from) });
  });
}
