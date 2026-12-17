// Taxis. Uber, Bolt and Grab do not let personal apps order rides through an API (Uber's ride
// API is partner-only), so Jarvis does the work up to the final tap: it finds both places, works
// out the route, picks the apps that operate in that country, and opens each app with the
// destination already filled in. The price is confirmed by Szymon inside the app.
import { geocode, route } from './geo.js';

// Which apps to offer, by country (ISO code). Default covers most of Europe.
export const BY_COUNTRY = {
  TH: ['grab', 'bolt'], SG: ['grab'], MY: ['grab'], ID: ['grab'], VN: ['grab'], PH: ['grab'], KH: ['grab'], MM: ['grab'],
  GB: ['uber', 'bolt'], US: ['uber'], AE: ['uber'], PL: ['uber', 'bolt'],
};
export const DEFAULT_RIDES = ['uber', 'bolt'];
const NAMES = { uber: 'Uber', bolt: 'Bolt', grab: 'Grab' };

const loc = p => p && { latitude: p.lat, longitude: p.lng, addressLine1: p.name, addressLine2: p.address };

// verified: true means the link format is documented by the company itself.
export function rideLink(app, pickup, drop) {
  if (app === 'uber') {
    // Documented universal link (developer.uber.com/docs/deep-linking): opens the app, or m.uber.com.
    const q = new URLSearchParams();
    if (pickup) q.set('pickup', JSON.stringify(loc(pickup)));
    q.set('drop[0]', JSON.stringify(loc(drop)));
    return { app, name: NAMES.uber, url: 'https://m.uber.com/looking?' + q, verified: true };
  }
  if (app === 'bolt') {
    // Bolt publishes no deep-link spec; this community format pre-fills the destination where supported.
    const q = new URLSearchParams({ destination_lat: drop.lat, destination_lng: drop.lng, destination_name: drop.name });
    if (pickup) { q.set('pickup_lat', pickup.lat); q.set('pickup_lng', pickup.lng) }
    return { app, name: NAMES.bolt, url: 'bolt://r?' + q, fallback: 'https://bolt.eu/en/', verified: false };
  }
  if (app === 'grab') {
    // grab://open?screenType=BOOKING is used in Grab's own links; the drop-off fields are best effort.
    const q = new URLSearchParams({ screenType: 'BOOKING', dropOffLatitude: drop.lat, dropOffLongitude: drop.lng, dropOffAddress: drop.name });
    if (pickup) { q.set('pickUpLatitude', pickup.lat); q.set('pickUpLongitude', pickup.lng) }
    return { app, name: NAMES.grab, url: 'grab://open?' + q, fallback: 'https://www.grab.com/', verified: false };
  }
  throw new Error('Unknown ride app ' + app);
}

const HERE = /^(here|my location|current location|me|where i am|)$/i;

// near: the device's live position {lat, lon}. "here" becomes that point (so the trip can be priced and timed),
// and both ends are looked up near it, so "Khao Soi Khun Yai" is the one down the road, not one abroad.
export async function rideOptions({ from, to, app }, near = null, known = null) {
  const drop = known || await geocode(to, near);
  const here = HERE.test(String(from || '').trim());
  const pickup = here ? (near ? { lat: +near.lat, lng: +near.lon, name: 'Current location', address: 'your current location', country: '' } : null) : await geocode(from, near);
  const country = pickup?.country || drop.country || '';
  const apps = app && NAMES[app.toLowerCase()] ? [app.toLowerCase()] : (BY_COUNTRY[country] || DEFAULT_RIDES);
  const trip = pickup ? await route(pickup, drop) : null;
  return {
    pickup: pickup ? pickup.address : 'your current location', destination: drop.address, country,
    trip, // { km, minutes } or null
    options: apps.map(a => rideLink(a, pickup, drop)),
    note: 'Ride apps do not allow ordering through an API, so Jarvis opens the app with the trip filled in and Szymon confirms the price there.',
  };
}
