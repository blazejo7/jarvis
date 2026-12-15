// Booking links for things with no open booking API: restaurants, hotels, flights.
// Each link opens the real site with the search already filled in.
const enc = encodeURIComponent;

export function hotelLinks({ place, check_in, check_out, adults = 2, rooms = 1 }) {
  const q = new URLSearchParams({ ss: place, checkin: check_in, checkout: check_out, group_adults: adults, no_rooms: rooms, group_children: 0 });
  const a = new URLSearchParams({ checkin: check_in, checkout: check_out, adults });
  return [
    { name: 'Booking.com', url: 'https://www.booking.com/searchresults.html?' + q },
    { name: 'Airbnb', url: `https://www.airbnb.com/s/${enc(place)}/homes?` + a },
    { name: 'Google Hotels', url: `https://www.google.com/travel/search?q=${enc(`hotels in ${place} ${check_in} to ${check_out}`)}` },
  ];
}

export function restaurantLinks({ restaurant, place, date, time, people = 2 }) {
  const what = [restaurant, place].filter(Boolean).join(' ');
  const dt = date && time ? `${date}T${time}` : '';
  const ot = new URLSearchParams({ covers: people, term: what }); if (dt) ot.set('dateTime', dt);
  return [
    { name: 'OpenTable', url: 'https://www.opentable.com/s?' + ot },
    { name: 'Google Maps', url: 'https://www.google.com/maps/search/' + enc(what || 'restaurants') },
  ];
}

export function flightLinks({ from, to, date, return_date }) {
  const q = `Flights from ${from} to ${to} on ${date}${return_date ? ' returning ' + return_date : ' one way'}`;
  return [{ name: 'Google Flights', url: 'https://www.google.com/travel/flights?q=' + enc(q) }];
}
