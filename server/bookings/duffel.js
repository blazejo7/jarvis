// Real bookings through Duffel (duffel.com): flights are self-serve; hotels ("Stays") need Duffel to
// switch them on. Paid from the Duffel balance Szymon tops up, so spending is capped by that too.
// Token: vault 'bookings:duffel' {token} or env DUFFEL_ACCESS_TOKEN. Traveller details: vault
// 'bookings:traveller' {given_name, family_name, born_on, gender, title, email, phone_number}.
import * as vault from '../vault.js';

const API = 'https://api.duffel.com';
const safeGet = k => { try { return vault.get(k) } catch { return undefined } };
export const token = () => safeGet('bookings:duffel')?.token || process.env.DUFFEL_ACCESS_TOKEN || '';
export const traveller = () => safeGet('bookings:traveller') || null;
export const ready = () => !!token();
export const staysReady = () => ready() && (safeGet('bookings:duffel')?.stays || process.env.DUFFEL_STAYS === '1');
export const isTest = () => token().startsWith('duffel_test');

async function call(method, p, body, ms = 25000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(API + p, {
      method, signal: ac.signal,
      headers: { authorization: 'Bearer ' + token(), 'duffel-version': 'v2', 'content-type': 'application/json', accept: 'application/json' },
      body: body ? JSON.stringify({ data: body }) : undefined,
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error('Duffel: ' + (j.errors?.[0]?.message || 'HTTP ' + r.status));
    return j.data;
  } finally { clearTimeout(t) }
}

const hm = iso => (iso || '').slice(11, 16);

export async function searchFlights({ from, to, date, return_date, adults = 1, cabin = 'economy' }) {
  const slices = [{ origin: from.toUpperCase(), destination: to.toUpperCase(), departure_date: date }];
  if (return_date) slices.push({ origin: to.toUpperCase(), destination: from.toUpperCase(), departure_date: return_date });
  const d = await call('POST', '/air/offer_requests?return_offers=true&supplier_timeout=15000', {
    slices, passengers: Array.from({ length: adults }, () => ({ type: 'adult' })), cabin_class: cabin,
  });
  return (d.offers || [])
    .sort((a, b) => Number(a.total_amount) - Number(b.total_amount))
    .slice(0, 5)
    .map(o => {
      const legs = o.slices.map(s => {
        const segs = s.segments || [];
        return `${s.origin.iata_code} ${hm(segs[0]?.departing_at)} to ${s.destination.iata_code} ${hm(segs.at(-1)?.arriving_at)}, ${segs.length - 1 ? segs.length - 1 + ' stop' : 'direct'}`;
      });
      return {
        provider: 'duffel', kind: 'flight', amount: Number(o.total_amount), currency: o.total_currency,
        summary: `${o.owner?.name || 'Flight'} ${legs.join('; ')} for ${o.total_amount} ${o.total_currency}`,
        data: { offer_id: o.id, passengers: d.passengers.map(p => p.id) },
      };
    });
}

export async function bookFlight(q) {
  const t = traveller();
  if (!t) throw new Error('I need your traveller details (name, date of birth, email, phone) saved first.');
  // Re-check the live price: if it moved, stop and ask again rather than pay a different amount.
  const offer = await call('GET', '/air/offers/' + q.data.offer_id);
  if (Number(offer.total_amount) !== q.amount || offer.total_currency !== q.currency)
    throw new Error(`The price changed to ${offer.total_amount} ${offer.total_currency}. Nothing was booked; search again to confirm the new price.`);
  if (q.data.passengers.length > 1) throw new Error('Only bookings for one traveller are supported so far.');
  const order = await call('POST', '/air/orders', {
    type: 'instant', selected_offers: [q.data.offer_id],
    payments: [{ type: 'balance', currency: q.currency, amount: String(offer.total_amount) }],
    passengers: [{ id: q.data.passengers[0], given_name: t.given_name, family_name: t.family_name, born_on: t.born_on, gender: t.gender, title: t.title, email: t.email, phone_number: t.phone_number }],
  });
  return { reference: order.booking_reference, order_id: order.id, amount: order.total_amount, currency: order.total_currency };
}

export async function searchStays({ lat, lng, check_in, check_out, adults = 1, rooms = 1 }) {
  const s = await call('POST', '/stays/search', {
    rooms, check_in_date: check_in, check_out_date: check_out, guests: Array.from({ length: adults }, () => ({ type: 'adult' })),
    location: { radius: 3, geographic_coordinates: { latitude: lat, longitude: lng } },
  });
  return (s.results || [])
    .sort((a, b) => Number(a.cheapest_rate_total_amount) - Number(b.cheapest_rate_total_amount))
    .slice(0, 5)
    .map(r => ({
      provider: 'duffel', kind: 'stay', amount: Number(r.cheapest_rate_total_amount), currency: r.cheapest_rate_currency,
      summary: `${r.accommodation?.name} (${r.accommodation?.rating ?? '?'} stars), ${check_in} to ${check_out}, from ${r.cheapest_rate_total_amount} ${r.cheapest_rate_currency}`,
      data: { search_result_id: r.id },
    }));
}

export async function bookStay(q) {
  const t = traveller();
  if (!t) throw new Error('I need your traveller details (name, date of birth, email, phone) saved first.');
  const res = await call('POST', `/stays/search_results/${q.data.search_result_id}/actions/fetch_all_rates`);
  const rates = (res.accommodation?.rooms || []).flatMap(r => r.rates || []).sort((a, b) => Number(a.total_amount) - Number(b.total_amount));
  const rate = rates[0];
  if (!rate) throw new Error('No rooms left at that hotel.');
  const quote = await call('POST', '/stays/quotes', { rate_id: rate.id });
  if (Number(quote.total_amount) > q.amount || quote.total_currency !== q.currency)
    throw new Error(`The cheapest room is now ${quote.total_amount} ${quote.total_currency}. Nothing was booked; search again to confirm the new price.`);
  const b = await call('POST', '/stays/bookings', {
    quote_id: quote.id, email: t.email, phone_number: t.phone_number,
    guests: [{ given_name: t.given_name, family_name: t.family_name, born_on: t.born_on }],
  });
  return { reference: b.reference, booking_id: b.id, amount: quote.total_amount, currency: quote.total_currency };
}
