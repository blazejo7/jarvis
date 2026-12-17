// Free, keyless place lookup and routes: Nominatim and Photon (OpenStreetMap) for places, the public OSRM
// routers for driving and walking. They ask for light use and a clear User-Agent; Jarvis makes a few calls per ask.
// Every call has a timeout and a second service to fall back to, and failures come back as one short human
// sentence ("the map service is busy") because the brain says tool errors out loud.
const UA = { 'user-agent': 'Jarvis-personal-assistant/0.3 (self-hosted)', 'accept-language': 'en' };
const cache = new Map();

const why = (e, host) => /abort|timeout/i.test(e?.name + e?.message) ? `${host} did not answer in time` : /HTTP (429|5\d\d)/.test(e?.message) ? `${host} is busy right now` : `${host} could not be reached`;
export async function getJSON(url, ms = 8000) {
  const host = new URL(url).host;
  try {
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(ms) });
    if (!r.ok) throw new Error(`HTTP ${r.status} from ${host}`);
    return await r.json();
  } catch (e) { const err = new Error(why(e, 'the map service')); err.cause = e; err.upstream = true; throw err }
}

// Nominatim mixes in local-script parts even in English ("Sripoom Road Soi 8, แขวงศรีวิชัย, ..."); the voice reads
// the address aloud, so keep the Latin parts when there are any. Long admin tails are trimmed for the same reason.
const tidy = a => { const parts = String(a || '').split(', '), lat = parts.filter(x => /^[\p{Script=Latin}\d\s.'’()/-]+$/u.test(x)); return (lat.length >= 2 ? lat : parts).slice(0, 5).join(', ') };
const LATLNG = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/;
const ok = p => p && isFinite(+p.lat) && isFinite(+(p.lng ?? p.lon)) && !(+p.lat === 0 && +(p.lng ?? p.lon) === 0);

async function nominatim(text, near) {
  // A viewbox around the user ranks nearby matches first without excluding far ones ("Khao Soi Khun Yai" should
  // be the one in Chiang Mai, "Heathrow" still works from anywhere).
  const box = near ? `&viewbox=${+near.lng - 0.3},${+near.lat + 0.3},${+near.lng + 0.3},${+near.lat - 0.3}` : '';
  const [hit] = await getJSON('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=1&extratags=1' + box + '&q=' + encodeURIComponent(text));
  return hit && {
    name: hit.name || text, address: tidy(hit.display_name), lat: Number(hit.lat), lng: Number(hit.lon),
    country: (hit.address?.country_code || '').toUpperCase(),
    phone: hit.extratags?.phone || hit.extratags?.['contact:phone'] || undefined,
    website: hit.extratags?.website || hit.extratags?.['contact:website'] || undefined,
  };
}
async function photon(text, near) {
  const bias = near ? `&lat=${near.lat}&lon=${near.lng}` : '';
  const f = (await getJSON(`https://photon.komoot.io/api/?limit=1&lang=en${bias}&q=${encodeURIComponent(text)}`, 7000)).features?.[0];
  if (!f) return null;
  const p = f.properties || {};
  return { name: p.name || text, address: [p.name, [p.housenumber, p.street].filter(Boolean).join(' '), p.city || p.county, p.country].filter(Boolean).join(', '), lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0], country: (p.countrycode || '').toUpperCase() };
}

/** "Big Ben" or "51.5,-0.12" -> { name, address, lat, lng, country, phone?, website? }. near {lat, lng|lon} ranks local matches first. */
export async function geocode(q, near = null) {
  const text = String(q || '').trim();
  if (!text) throw new Error('No place given.');
  const m = text.match(LATLNG);
  if (m) return { name: text, address: text, lat: Number(m[1]), lng: Number(m[2]), country: '' };
  near = ok(near) ? { lat: +near.lat, lng: +(near.lng ?? near.lon) } : null;
  const key = text.toLowerCase() + (near ? `@${near.lat.toFixed(1)},${near.lng.toFixed(1)}` : '');
  if (cache.has(key)) return cache.get(key);
  let out = null, err = null, answered = false;
  for (const look of [nominatim, photon]) {
    try { out = await look(text, near); answered = true; if (out) break } catch (e) { err = e } // Nominatim rate-limits (1/s): Photon is the spare
  }
  if (!out) throw answered || !err ? new Error(`I couldn't find "${text}" on the map.`) : err;
  cache.set(key, out);
  if (cache.size > 500) cache.delete(cache.keys().next().value);
  return out;
}

// The OSRM demo server only routes cars; the FOSSGIS one (routing.openstreetmap.de) has car and foot, so it is the
// spare for driving and the only source for walking.
const ROUTERS = {
  driving: ['https://router.project-osrm.org/route/v1/driving/', 'https://routing.openstreetmap.de/routed-car/route/v1/driving/'],
  foot: ['https://routing.openstreetmap.de/routed-foot/route/v1/foot/'],
};
/** Distance and time between two points ({lat, lng|lon}) by 'driving' or 'foot'. Returns null if no router answers. */
export async function route(a, b, profile = 'driving') {
  if (!ok(a) || !ok(b)) return null;
  const path = `${a.lng ?? a.lon},${a.lat};${b.lng ?? b.lon},${b.lat}?overview=false`;
  for (const base of ROUTERS[profile] || ROUTERS.driving) {
    try {
      const r = (await getJSON(base + path, 6000)).routes?.[0];
      if (r) return { km: Math.round(r.distance / 100) / 10, minutes: Math.max(1, Math.round(r.duration / 60)) };
    } catch {}
  }
  return null;
}

// What the user was just shown (find_places picks), per conversation, so "directions to the second one" or
// "take me there" resolves to the exact place and coordinates instead of a fresh, ambiguous search.
const shown = new Map();
export function rememberPlaces(sessionId, places, cc = '') {
  shown.set(sessionId || '_', { places: places.map(p => ({ n: p.n, name: p.name, address: p.address, lat: p.lat, lon: p.lon, cc })), at: Date.now() });
  shown.set('_', shown.get(sessionId || '_')); // the latest list, for channels without a session
  if (shown.size > 100) shown.delete(shown.keys().next().value);
}
const ORD = { first: 1, '1st': 1, one: 1, top: 1, second: 2, '2nd': 2, two: 2, third: 3, '3rd': 3, three: 3, fourth: 4, '4th': 4, four: 4, fifth: 5, '5th': 5, five: 5, sixth: 6, '6th': 6, six: 6, last: -1 };
/** "2", "#2", "number two", "the second one", "there", or a pick's name -> that place, or null. */
export function recallPlace(sessionId, text) {
  const got = shown.get(sessionId) || shown.get('_');
  const list = got && Date.now() - got.at < 3 * 3600e3 ? got.places : null; // a list from this morning is no "there"
  if (!list?.length) return null;
  const t = String(text || '').toLowerCase().trim();
  const m = t.match(/^(?:the |number |no\.? ?|#|option |pick )*(\d|first|1st|one|top|second|2nd|two|third|3rd|three|fourth|4th|four|fifth|5th|five|sixth|6th|six|last)(?: one| place| pick)?$/);
  if (m) { const n = /\d/.test(m[1]) ? +m[1] : ORD[m[1]]; return n === -1 ? list.at(-1) : list.find(p => p.n === n) || null }
  if (/^(there|that one|that place|it|the place|this one|)$/.test(t)) return list[0];
  return list.find(p => p.name && (t.includes(p.name.toLowerCase()) || t.length >= 5 && p.name.toLowerCase().startsWith(t))) || null;
}

export const _test = { LATLNG, shown };
