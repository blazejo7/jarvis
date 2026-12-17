// Where Szymon actually is: the single source of truth for local time, city, weather, places, alarms and briefings
// (Szymon 2026-12-17: "it should just use my location to determine everything"). Every device reports where it
// is with each request (IP or GPS position, the local time zone there, the city); the latest report wins.
// TZ / HOME_CITY in Railway are only fallbacks before any device has reported.
import { kv } from './memory.js';

export const validTz = tz => { try { if (!tz) return ''; new Intl.DateTimeFormat('en-GB', { timeZone: tz }); return tz } catch { return '' } };

export function noteWhere(where = {}) {
  if (!where || typeof where !== 'object') return;
  const lat = +where.lat, lon = +where.lon, tz = validTz(where.tz), city = String(where.city || '').slice(0, 60);
  if (!isFinite(lat) || !isFinite(lon) || (!lat && !lon)) return; // only a real position counts, not just a device clock
  const prev = kv.get('here') || {};
  // A rough IP position never replaces a real fix from the last 6 hours (it can be hundreds of km out).
  if (where.approx && prev.lat != null && !prev.approx && Date.now() - (prev.at || 0) < 6 * 3600e3) return;
  const next = { lat, lon, approx: !!where.approx, tz: tz || prev.tz || '', city: city || (Math.abs(prev.lat - lat) < 0.3 && Math.abs(prev.lon - lon) < 0.3 ? prev.city : '') || '', at: Date.now() };
  if (prev.tz !== next.tz || prev.city !== next.city || Math.abs((prev.lat || 0) - lat) > 0.01 || Date.now() - (prev.at || 0) > 10 * 60e3) kv.set('here', next);
}
export const here = () => kv.get('here') || null;
export const localTz = () => here()?.tz || process.env.TZ || 'Asia/Bangkok';
export const localCity = () => here()?.city || process.env.HOME_CITY || '';
// {lat, lon} for "near me": this request's device position, else the last one any device reported, else null.
export const nearOf = ctx => { const w = ctx?.where?.lat != null ? ctx.where : here(); return w && isFinite(+w.lat) && isFinite(+w.lon) && (+w.lat || +w.lon) ? { lat: +w.lat, lon: +w.lon } : null };
// The asking device's own zone wins (it is live, even before a GPS fix has been stored), then the stored one.
export const tzFor = ctx => validTz(ctx?.where?.tz) || localTz();
