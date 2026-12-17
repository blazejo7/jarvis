// Bookings: taxis, restaurants, hotels, flights, and phoning a business to book.
// Searches run straight away. Anything that spends money or acts for Szymon (booking_confirm,
// call_to_book) is a side-effect tool, so the shared approval gate asks him first, in his words.
import { registerTools } from '../tools.js';
import * as vault from '../vault.js';
import { geocode, recallPlace } from './geo.js';
import { nearOf } from '../here.js';
import { rideOptions } from './rides.js';
import { hotelLinks, restaurantLinks, flightLinks } from './links.js';
import * as duffel from './duffel.js';
import * as ledger from './ledger.js';
import { bridgeOnline } from './device.js';
import { mountCaller, placeCall, callerReady, textMe, E164 } from './caller.js';

const S = { type: 'string' };
const I = { type: 'integer' };
const obj = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, required, additionalProperties: false });
const DATE = { type: 'string', description: 'YYYY-MM-DD' };
// Hard ceiling per booking, in the quote's currency, on top of asking Szymon every time.
const MAX = () => Number(process.env.BOOKING_MAX_AMOUNT || 1500);

// "the second one" / "there" after find_places -> that pick's exact coordinates, so the ride goes to the right door.
const pickOf = (to, ctx) => { const p = recallPlace(ctx?.sessionId, to); return p && p.lat != null ? { name: p.name, address: [p.name, p.address].filter(Boolean).join(', '), lat: p.lat, lng: p.lon, country: p.cc || '' } : null };

const offer = quotes => quotes.map(q => ledger.publicQuote(ledger.addQuote(q)));

export const BOOKING_TOOLS = [
  {
    name: 'ride_options',
    description: 'Get a taxi or ride (Uber, Bolt, Grab). Finds both places, the route, and opens the ride apps with the trip filled in on screen; the user confirms the price in the app. Use for "book me a taxi/Uber/Grab to X". to can be the number of a find_places pick ("2").',
    input_schema: obj({ from: { type: 'string', description: 'Pickup place, or "here" for current location' }, to: S, app: { type: 'string', description: 'uber, bolt, grab, or empty for the best apps in that country' } }),
    async run(input, ctx = {}) {
      const r = await rideOptions(input, nearOf(ctx), pickOf(input.to, ctx));
      // On a phone call there is no screen, so text the links instead.
      if (ctx.channel === 'phone') r.texted = await textMe(`Jarvis: ride to ${r.destination.split(',')[0]}\n` + r.options.map(o => `${o.name}: ${o.url}`).join('\n')).catch(() => false);
      return { ...r, show: { tool: 'booking_options', input: { title: `Ride to ${r.destination.split(',')[0]}`, subtitle: r.trip ? `${r.trip.km} km, about ${r.trip.minutes} min` : '', options: r.options } } };
    },
  },
  {
    name: 'restaurant_options',
    description: 'Find a restaurant table: looks up the restaurant (phone number if known) and shows OpenTable and Maps with the search filled in. If it has a phone number and the user wants Jarvis to book, use call_to_book next.',
    input_schema: obj({ restaurant: { type: 'string', description: 'Restaurant name, or a cuisine' }, place: { type: 'string', description: 'Area or city' }, date: DATE, time: { type: 'string', description: 'HH:MM, 24h' }, people: I }),
    async run(input, ctx = {}) {
      let found = null;
      const near = nearOf(ctx);
      if (!input.place && !near && ctx?.where?.city) input = { ...input, place: ctx.where.city }; // links need an area
      if (input.restaurant) found = await geocode([input.restaurant, input.place].filter(Boolean).join(', '), near).catch(() => null);
      const options = restaurantLinks(input);
      if (found?.website) options.unshift({ name: 'Restaurant website', url: found.website });
      return {
        restaurant: found && { name: found.name, address: found.address, phone: found.phone || null, lat: found.lat, lon: found.lng },
        can_call: !!(found?.phone && callerReady()),
        options,
        show: { tool: 'booking_options', input: { title: found?.name || 'Find a table', subtitle: [input.date, input.time, input.people && input.people + ' people'].filter(Boolean).join(', '), options } },
      };
    },
  },
  {
    name: 'hotel_options',
    description: 'Find a hotel. Shows Booking.com, Airbnb and Google Hotels searches, and, when direct hotel booking is switched on, priced rooms that Jarvis can book (returns quote ids for booking_confirm).',
    input_schema: obj({ place: S, check_in: DATE, check_out: DATE, adults: I }),
    async run(input) {
      const options = hotelLinks(input);
      let quotes = [];
      if (duffel.staysReady()) {
        const p = await geocode(input.place);
        quotes = offer(await duffel.searchStays({ ...p, ...input }).catch(e => [{ error: e.message }]).then(r => r.filter(x => !x.error)));
      }
      return { bookable: quotes, options, show: { tool: 'booking_options', input: { title: `Stay in ${input.place}`, subtitle: `${input.check_in} to ${input.check_out}`, options, quotes } } };
    },
  },
  {
    name: 'flight_search',
    description: 'Search flights. Uses IATA airport or city codes (LHR, LON, BKK). When direct booking is connected, returns the five cheapest priced offers with quote ids for booking_confirm; otherwise opens Google Flights.',
    input_schema: obj({ from: S, to: S, date: DATE, return_date: { type: 'string', description: 'YYYY-MM-DD or empty for one way' }, adults: I, cabin: { type: 'string', enum: ['economy', 'premium_economy', 'business', 'first'] } }),
    async run(input) {
      const options = flightLinks(input);
      const quotes = duffel.ready() ? offer(await duffel.searchFlights({ ...input, return_date: input.return_date || undefined })) : [];
      return {
        bookable: quotes, options, test_mode: duffel.ready() && duffel.isTest(),
        show: { tool: 'booking_options', input: { title: `${input.from.toUpperCase()} to ${input.to.toUpperCase()}`, subtitle: input.date + (input.return_date ? ' return ' + input.return_date : ''), options, quotes } },
      };
    },
  },
  {
    name: 'booking_confirm',
    sideEffect: true,
    description: 'Book one priced option (flight or hotel) by its quote id from flight_search or hotel_options. Spends money: the user is asked to confirm the exact price first.',
    input_schema: obj({ quote_id: S }),
    preview: ({ quote_id }) => {
      const q = ledger.getQuote(quote_id);
      return { summary: `book ${q.summary}, paid from your Duffel balance${duffel.isTest() ? ' (test mode, no real money)' : ''}`, details: ledger.publicQuote(q) };
    },
    async run({ quote_id }) {
      const q = ledger.getQuote(quote_id);
      if (q.amount > MAX()) throw new Error(`That is over the ${MAX()} ${q.currency} booking limit, so I did not book it.`);
      const result = q.kind === 'flight' ? await duffel.bookFlight(q) : await duffel.bookStay(q);
      const b = ledger.record({ kind: q.kind, provider: q.provider, status: 'booked', summary: q.summary, ...result, test: duffel.isTest() });
      return { booked: true, booking_id: b.id, ...result, say: `Booked. Reference ${result.reference}, ${result.amount} ${result.currency}${duffel.isTest() ? ', in test mode' : ''}.` };
    },
    enabled: () => duffel.ready(),
  },
  {
    name: 'call_to_book',
    sideEffect: true,
    description: 'Phone a business (restaurant, hotel, salon, garage...) from Jarvis\'s number and make a booking by voice, then text the user the outcome. Needs the number in international format. Write the request fully: what, date, time, how many, name.',
    input_schema: obj({ business: S, phone: { type: 'string', description: 'E.164, e.g. +442071234567' }, request: { type: 'string', description: 'e.g. "a table for 2 on Friday 19 December at 19:30 under the name Szymon"' }, share_number: { type: 'boolean', description: 'Give them the user\'s mobile as the callback number' } }),
    preview: ({ business, phone, request, share_number }) => ({ summary: `phone ${business} on ${phone} and ask for ${request}${share_number ? ', giving them your mobile number' : ''}` }),
    run: input => placeCall(input),
    enabled: () => callerReady(),
  },
  {
    name: 'booking_status',
    description: 'List recent bookings and booking calls with their status and outcome (e.g. "did the restaurant confirm?").',
    input_schema: obj({}),
    run: () => ({ bookings: ledger.list(10).map(({ transcript, ...b }) => b) }),
  },
];

const TRAVELLER_FIELDS = ['given_name', 'family_name', 'born_on', 'gender', 'title', 'email', 'phone_number'];

export function mountBookings(app, auth) {
  registerTools(BOOKING_TOOLS);
  mountCaller(app);
  app.get('/api/bookings', auth, (req, res) => res.json({
    bookings: ledger.list(50),
    ready: { rides: true, links: true, flights: duffel.ready(), hotels: duffel.staysReady(), calls: callerReady(), traveller: !!duffel.traveller(), test_mode: duffel.ready() && duffel.isTest() },
  }));
  // Booking settings live in the encrypted vault: Duffel token and traveller details for tickets.
  app.post('/api/bookings/settings', auth, (req, res) => {
    const { duffel_token, stays, traveller } = req.body || {};
    try {
      if (duffel_token !== undefined || stays !== undefined) {
        const cur = vault.get('bookings:duffel') || {};
        if (duffel_token !== undefined && !/^duffel_(test|live)_[A-Za-z0-9_-]+$/.test(duffel_token)) return res.status(400).json({ error: 'That does not look like a Duffel access token.' });
        vault.set('bookings:duffel', { ...cur, ...(duffel_token !== undefined && { token: duffel_token }), ...(stays !== undefined && { stays: !!stays }) });
      }
      if (traveller) {
        const t = Object.fromEntries(TRAVELLER_FIELDS.map(k => [k, String(traveller[k] || '').trim()]));
        if (TRAVELLER_FIELDS.some(k => !t[k])) return res.status(400).json({ error: 'Traveller needs: ' + TRAVELLER_FIELDS.join(', ') });
        if (!E164.test(t.phone_number) || !/^\d{4}-\d{2}-\d{2}$/.test(t.born_on)) return res.status(400).json({ error: 'Phone must be like +44..., birth date YYYY-MM-DD.' });
        vault.set('bookings:traveller', t);
      }
      res.json({ ok: true, flights: duffel.ready(), hotels: duffel.staysReady(), traveller: !!duffel.traveller() });
    } catch (e) { res.status(500).json({ error: e.message }) }
  });
}

export function bookingsPrompt() {
  const can = ['taxis (opens Uber, Bolt or Grab with the trip filled in)', 'restaurant and hotel searches'];
  if (duffel.ready()) can.push('booking flights' + (duffel.staysReady() ? ' and hotels' : '') + ' for real with booking_confirm' + (duffel.isTest() ? ' (TEST MODE: say no real money is spent)' : ''));
  if (callerReady()) can.push('phoning businesses to book with call_to_book');
  if (bridgeOnline()) can.push('actually ordering in Grab, Uber, Bolt and other apps on the spare phone with phone_app_task (prefer this over links when the user wants it booked for them)');
  return `Bookings: ${can.join('; ')}. Always search first and tell the user the price; never say something is booked until a tool says booked.`;
}
