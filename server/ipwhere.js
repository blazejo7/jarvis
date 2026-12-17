// Where is the person asking, when the device can't say? Szymon's Windows clock is set to London while he is in
// Chiang Mai, and a GPS fix arrives without a time zone, so the device's own report can be wrong or thin.
// The request's IP (Railway passes it in x-forwarded-for) gives the country, a rough position and, most usefully,
// the real time zone. Used only to fill gaps: a device position always wins; the IP's zone replaces the device
// clock's zone when the two places agree (within ~400 km) or when the device sent no position at all.
const cache = new Map(); // ip -> { at, geo }
const isPrivate = ip => !ip || /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1|fc|fd|fe80)/i.test(ip);
const km = (a, b) => { const r = Math.PI / 180, d = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(d)) };

export async function ipGeo(ip, fetcher = fetch) {
  ip = String(ip || '').replace(/^::ffff:/, '');
  if (isPrivate(ip)) return null;
  const hit = cache.get(ip); if (hit && Date.now() - hit.at < 3600e3) return hit.geo;
  let geo = null;
  try {
    const r = await fetcher(`https://get.geojs.io/v1/ip/geo/${encodeURIComponent(ip)}.json`, { signal: AbortSignal.timeout(1500), headers: { 'user-agent': 'Jarvis/1.0' } });
    if (r.ok) { const g = await r.json(); if (isFinite(+g.latitude) && g.timezone) geo = { lat: +g.latitude, lon: +g.longitude, tz: g.timezone, city: g.city || '', cc: g.country_code || '' } }
  } catch {}
  cache.set(ip, { at: Date.now(), geo }); if (cache.size > 500) cache.delete(cache.keys().next().value);
  return geo;
}

/** Fill req.body.where from the IP, without overriding a real device position. */
export function fillWhere(where, geo) {
  if (!geo) return where;
  const w = { ...(where && typeof where === 'object' ? where : {}) };
  const hasPos = w.lat != null && w.lat !== '' && isFinite(+w.lat) && isFinite(+w.lon) && (+w.lat || +w.lon);
  if (!hasPos) {
    Object.assign(w, { lat: geo.lat, lon: geo.lon, approx: true });
    if (geo.tz) w.tz = geo.tz;
    if (!w.city && geo.city) w.city = geo.city;
  } else if (geo.tz && geo.tz !== w.tz && km({ lat: +w.lat, lon: +w.lon }, geo) < 400) w.tz = geo.tz;
  return w;
}

export function whereMiddleware(req, res, next) {
  const b = req.body;
  if (req.method !== 'POST' || !b || typeof b !== 'object' || !('where' in b || 'text' in b)) return next();
  ipGeo(req.ip).then(geo => { b.where = fillWhere(b.where, geo); next() }, () => next());
}
