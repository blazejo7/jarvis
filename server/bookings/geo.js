// Free, keyless place lookup and driving routes: Nominatim (OpenStreetMap) and the public OSRM router.
// Both ask for light use and a clear User-Agent; Jarvis makes one or two calls per request.
const UA = { 'user-agent': 'Jarvis-personal-assistant/0.3 (self-hosted)', 'accept-language': 'en' };
const cache = new Map();

async function getJSON(url, ms = 8000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { headers: UA, signal: ac.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status} from ${new URL(url).host}`);
    return await r.json();
  } finally { clearTimeout(t) }
}

const LATLNG = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/;

/** "Big Ben" or "51.5,-0.12" -> { name, address, lat, lng, country, phone?, website? } */
export async function geocode(q) {
  const text = String(q || '').trim();
  if (!text) throw new Error('No place given.');
  const m = text.match(LATLNG);
  if (m) return { name: text, address: text, lat: Number(m[1]), lng: Number(m[2]), country: '' };
  if (cache.has(text.toLowerCase())) return cache.get(text.toLowerCase());
  const url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=1&extratags=1&q=' + encodeURIComponent(text);
  const [hit] = await getJSON(url);
  if (!hit) throw new Error(`I couldn't find "${text}" on the map.`);
  const out = {
    name: hit.name || text, address: hit.display_name, lat: Number(hit.lat), lng: Number(hit.lon),
    country: (hit.address?.country_code || '').toUpperCase(),
    phone: hit.extratags?.phone || hit.extratags?.['contact:phone'] || undefined,
    website: hit.extratags?.website || hit.extratags?.['contact:website'] || undefined,
  };
  cache.set(text.toLowerCase(), out);
  if (cache.size > 500) cache.delete(cache.keys().next().value);
  return out;
}

/** Driving distance and time between two geocoded points. Returns null if the router is down. */
export async function route(a, b) {
  try {
    const j = await getJSON(`https://router.project-osrm.org/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=false`, 6000);
    const r = j.routes?.[0];
    return r ? { km: Math.round(r.distance / 100) / 10, minutes: Math.round(r.duration / 60) } : null;
  } catch { return null }
}

export const _test = { LATLNG };
