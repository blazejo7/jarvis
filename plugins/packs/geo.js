// Geography: countries, places, postcodes, distances and what's nearby.
// Sources (keyless, CORS): mledoze/countries via jsDelivr, World Bank population, flagcdn,
// zippopotam.us, Open-Meteo elevation + geocoder, Wikipedia geosearch, Overpass (Nominatim, Photon fallbacks), BigDataCloud reverse geocoding.
export const category = 'geography';

const CURL = 'https://cdn.jsdelivr.net/gh/mledoze/countries@master/dist/countries.json';
const WB = 'https://api.worldbank.org/v2/country/all/indicator/SP.POP.TOTL?format=json&mrnev=1&per_page=400';
const NOM = 'https://nominatim.openstreetmap.org/';
const WIKI_H = { 'Api-User-Agent': 'Jarvis/1.0 (browser voice assistant)' };
const enc = encodeURIComponent;
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/^the /, '').replace(/[^a-z0-9 '-]/g, ' ').replace(/\s+/g, ' ').trim();

// Country names for the compare regex (lowercase, accents stripped).
const CN = 'saint_vincent_and_the_grenadines central_african_republic bosnia_and_herzegovina saint_kitts_and_nevis sao_tome_and_principe united_arab_emirates trinidad_and_tobago antigua_and_barbuda the_united_kingdom dominican_republic equatorial_guinea the_united_states papua_new_guinea marshall_islands the_netherlands north_macedonia the_philippines solomon_islands united_kingdom czech_republic united_states great_britain liechtenstein guinea-bissau sierra_leone saudi_arabia turkmenistan vatican_city burkina_faso south_africa philippines timor-leste ivory_coast new_zealand el_salvador switzerland south_korea afghanistan north_korea netherlands saint_lucia south_sudan uzbekistan cape_verde east_timor micronesia kyrgyzstan seychelles tajikistan luxembourg madagascar azerbaijan montenegro mozambique mauritania costa_rica san_marino kazakhstan bangladesh hong_kong macedonia venezuela indonesia australia singapore lithuania guatemala sri_lanka swaziland palestine argentina nicaragua mauritius dr_congo cambodia paraguay portugal malaysia kiribati slovenia thailand botswana pakistan mongolia zimbabwe suriname scotland dominica cameroon ethiopia maldives djibouti barbados tanzania honduras colombia bulgaria slovakia eswatini georgia the_usa lebanon bolivia grenada holland england morocco albania lesotho nigeria moldova vatican armenia america tunisia comoros finland britain czechia ukraine myanmar algeria hungary vanuatu croatia somalia bahrain bahamas austria estonia iceland ireland uruguay turkiye germany eritrea namibia burundi romania ecuador denmark liberia belgium the_uae jamaica senegal belarus vietnam andorra bhutan malawi serbia rwanda panama poland israel the_uk kosovo france jordan gambia mexico belize tuvalu cyprus brunei zambia taiwan monaco turkey guinea angola latvia brazil sweden greece norway canada the_us guyana kuwait uganda russia congo qatar chile india nepal italy samoa niger kenya syria benin malta burma ghana gabon yemen japan korea china sudan nauru palau egypt wales haiti spain libya tonga fiji laos peru togo chad oman cuba mali iran iraq drc uae usa uk'.split(' ').map(s => s.replace(/_/g, ' ')).join('|');

const ALIAS = { usa: 'USA', us: 'USA', america: 'USA', 'united states of america': 'USA', uk: 'GBR', britain: 'GBR', 'great britain': 'GBR', england: 'GBR', scotland: 'GBR', wales: 'GBR', 'northern ireland': 'GBR', holland: 'NLD', 'czech republic': 'CZE', turkey: 'TUR', burma: 'MMR', korea: 'KOR', uae: 'ARE', emirates: 'ARE', 'ivory coast': 'CIV', "cote d'ivoire": 'CIV', 'east timor': 'TLS', swaziland: 'SWZ', macedonia: 'MKD', vatican: 'VAT', drc: 'COD', 'democratic republic of the congo': 'COD', 'republic of the congo': 'COG', 'south korea': 'KOR', 'north korea': 'PRK', russia: 'RUS', persia: 'IRN', ceylon: 'LKA' };
// Countries that drive on the left (ISO alpha-2).
const LEFT = new Set('GB IE MT CY IN PK BD LK NP BT MV JP TH MY SG BN ID TL PG AU NZ FJ WS TO SB KI NR TV ZA ZW ZM MW MZ TZ KE UG BW NA LS SZ MU SC JM BS BB TT GY SR AG DM GD KN LC VC MO HK IM JE GG VG VI KY BM FK MS AI TC SH CK NU NF CX CC PN'.split(' '));

let CP = null, PP = null;
const countries = k => CP || (CP = k.get(CURL, { ttl: 604800 }).catch(e => { CP = null; throw e }));
const pops = k => PP || (PP = k.get(WB, { ttl: 604800 }).then(d => { const m = {}; for (const r of d[1] || []) if (r.value != null) m[r.countryiso3code] = { v: r.value, y: r.date }; return m }).catch(e => { PP = null; throw e }));

async function findCountry(k, q, quiet) {
  const list = await countries(k), n = norm(q);
  const code = ALIAS[n] || ALIAS[String(q).toLowerCase().trim()];
  let c = code && list.find(x => x.cca3 === code);
  c = c || list.find(x => norm(x.name.common) === n || norm(x.name.official) === n || x.altSpellings.some(a => a.length > 3 && norm(a) === n));
  c = c || list.find(x => x.independent && norm(x.name.common).startsWith(n) && n.length > 3) || list.find(x => n.length > 4 && norm(x.name.common).includes(n));
  if (!c && !quiet) throw new Error(`I don't recognise ${q} as a country`);
  return c;
}
const fmtBig = n => { n = +n; if (!isFinite(n)) return 'unknown'; return n >= 1e9 ? (n / 1e9).toFixed(2).replace(/\.?0+$/, '') + ' billion' : n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + ' million' : n >= 1e4 ? Math.round(n / 1e3) + ' thousand' : Math.round(n).toLocaleString('en-GB') };
const area = a => Math.round(a).toLocaleString('en-GB') + ' km²';
const flagUrl = (c, w = 640) => `https://flagcdn.com/w${w}/${c.cca2.toLowerCase()}.png`;
const langs = c => Object.values(c.languages || {});
const currs = c => Object.entries(c.currencies || {}).map(([code, v]) => `${v.name} (${code}${v.symbol ? ', ' + v.symbol : ''})`);
const calling = c => (c.callingCodes && c.callingCodes.length ? c.callingCodes : [(c.idd?.root || '') + ((c.idd?.suffixes || []).length === 1 ? c.idd.suffixes[0] : '')]).slice(0, 3).join(', ');
const listSay = a => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const nm = c => c.name.common;

// Haversine distance in km and initial bearing.
const RAD = Math.PI / 180;
function gc(a, b) {
  const dLat = (b.lat - a.lat) * RAD, dLon = (b.lon - a.lon) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
  const km = 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(h)));
  const y = Math.sin(dLon) * Math.cos(b.lat * RAD), x = Math.cos(a.lat * RAD) * Math.sin(b.lat * RAD) - Math.sin(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.cos(dLon);
  return { km, brg: (Math.atan2(y, x) / RAD + 360) % 360 };
}
// Points along the great circle from a to b, longitudes unwrapped so the line never jumps across the map.
function gcArc(a, b, n = 64) {
  const p1 = [a.lat * RAD, a.lon * RAD], p2 = [b.lat * RAD, b.lon * RAD];
  const d = 2 * Math.asin(Math.min(1, Math.sqrt(Math.sin((p2[0] - p1[0]) / 2) ** 2 + Math.cos(p1[0]) * Math.cos(p2[0]) * Math.sin((p2[1] - p1[1]) / 2) ** 2)));
  if (!d) return [{ lat: a.lat, lon: a.lon }, { lat: b.lat, lon: b.lon }];
  const out = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n, A = Math.sin((1 - f) * d) / Math.sin(d), B = Math.sin(f * d) / Math.sin(d);
    const x = A * Math.cos(p1[0]) * Math.cos(p1[1]) + B * Math.cos(p2[0]) * Math.cos(p2[1]), y = A * Math.cos(p1[0]) * Math.sin(p1[1]) + B * Math.cos(p2[0]) * Math.sin(p2[1]), z = A * Math.sin(p1[0]) + B * Math.sin(p2[0]);
    let lon = Math.atan2(y, x) / RAD; const lat = Math.atan2(z, Math.hypot(x, y)) / RAD;
    if (out.length) { const prev = out[out.length - 1].lon; while (lon - prev > 180) lon -= 360; while (lon - prev < -180) lon += 360 }
    out.push({ lat, lon });
  }
  return out;
}
const compass = b => ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(b / 45) % 8];
const fmtDist = m => m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1) + ' km';
const hm = h => { const t = Math.round(h * 60); return Math.floor(t / 60) ? `${Math.floor(t / 60)}h ${String(t % 60).padStart(2, '0')}m` : `${t} min` };
const hmSay = h => { const t = Math.round(h * 4) / 4, H = Math.floor(t), M = Math.round((t - H) * 60); return H ? `${H} hour${H > 1 ? 's' : ''}${M ? ' ' + M + ' minutes' : ''}` : `${M || 15} minutes` };

// Any place: "me"/"here" -> user's location; cities via Open-Meteo; landmarks and addresses via Nominatim.
const HERE = /^(?:me|here|my location|where i am|my position|us)$/;
async function place(k, q) {
  q = String(q).trim().replace(/^the /, '');
  if (HERE.test(q)) { const h = await k.here(); return { ...h, here: true } }
  // 1. Open-Meteo for towns, cities and regions only (it also knows odd features with famous names).
  try {
    const g = await k.get('https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name=' + enc(q), { ttl: 604800 });
    const r = g.results && g.results[0];
    if (r && (/^(PPLA|PPLC|ADM|PCL)/.test(r.feature_code || '') || r.population >= 5000)) return { lat: r.latitude, lon: r.longitude, name: r.name, country: r.country, cc: r.country_code, tz: r.timezone, admin: r.admin1 };
  } catch {}
  // 2. Nominatim for landmarks and addresses.
  try {
    const r = await k.get(NOM + 'search?format=jsonv2&addressdetails=1&limit=1&q=' + enc(q), { ttl: 604800 });
    if (r && r[0]) return { lat: +r[0].lat, lon: +r[0].lon, name: r[0].name || r[0].display_name.split(',')[0], country: r[0].address?.country, cc: (r[0].address?.country_code || '').toUpperCase(), admin: r[0].address?.state };
  } catch {}
  // 3. Photon (Komoot), same OpenStreetMap data.
  const f = (await k.get('https://photon.komoot.io/api/?limit=1&lang=en&q=' + enc(q), { ttl: 604800 })).features?.[0];
  if (!f) throw new Error('nowhere');
  return { lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], name: f.properties.name || q, country: f.properties.country, cc: f.properties.countrycode, admin: f.properties.state };
}
// Reverse geocode via BigDataCloud's free client endpoint: {city, locality, country, region, ocean}.
async function reverse(k, lat, lon) {
  const d = await k.get(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&localityLanguage=en`, { ttl: 86400 });
  const inf = d.localityInfo?.informative || [], ocean = inf.find(x => /ocean|sea\b/i.test(x.name || ''));
  return { city: d.city, locality: d.locality, country: (d.countryName || '').replace(' of Great Britain and Northern Ireland', '').replace(' of America', '').replace(/ \(the\)$/, ''), region: d.principalSubdivision, postcode: d.postcode, ocean: ocean && ocean.name, continent: d.continent, cc: d.countryCode };
}
const label = p => p.here ? 'your location' : p.name + (p.country && p.country !== p.name ? ', ' + p.country : '');

// Map helpers: popup html (escaped), pin colours, capital position, a flag-and-name block.
const COL = { gold: '#ffd166', cyan: '#4dd0ff', green: '#7dffb0', red: '#ff6b6b', violet: '#c792ff' };
const pinInfo = (k, title, rows = [], img) => (img ? `<img src="${k.esc(img)}" alt="" style="width:64px;display:block;margin-bottom:4px">` : '') + `<b>${k.esc(title)}</b>` + rows.filter(r => r && r[1] != null && r[1] !== '').map(([a, b]) => `<br><small style="opacity:.7">${k.esc(a)}</small> ${k.esc(b)}`).join('');
async function capPos(k, c) {
  const cap = (c.capital || [])[0];
  if (cap) try {
    const g = await k.get(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&countryCode=${c.cca2}&name=${enc(cap)}`, { ttl: 604800 });
    const r = g.results && g.results[0]; if (r) return { lat: r.latitude, lon: r.longitude, name: cap };
  } catch {}
  return c.latlng ? { lat: c.latlng[0], lon: c.latlng[1], name: cap || nm(c) } : null;
}
const countryPin = (k, c, P, extra = {}) => c.latlng && ({ lat: c.latlng[0], lon: c.latlng[1], label: `${c.flag || ''} ${nm(c)}`.trim(), info: pinInfo(k, nm(c), [['Capital', (c.capital || [])[0]], ['Population', P && P[c.cca3] ? fmtBig(P[c.cca3].v) : ''], ['Area', area(c.area)]], flagUrl(c, 160)), ...extra });

function profileHtml(k, c, pop, extra = '') {
  return k.ui.h(`${c.flag || ''} ${nm(c)}`.trim(), `${c.name.official} · ${c.subregion || c.region}`) + k.ui.kv([
    ['Capital', (c.capital || []).join(', ') || 'none'], ['Population', pop ? fmtBig(pop.v) + ` (${pop.y})` : 'n/a'], ['Area', area(c.area)],
    ['Languages', langs(c).join(', ')], ['Currency', currs(c).join(', ')], ['Calling code', calling(c)],
    ['Drives on the', LEFT.has(c.cca2) ? 'left' : 'right'], ['Internet', (c.tld || []).join(' ')], ['Landlocked', c.landlocked ? 'yes' : 'no'],
  ]) + extra;
}
async function showCountry(k, c) {
  const P = await pops(k).catch(() => ({})), pop = P[c.cca3];
  const L = await countries(k), nb = (c.borders || []).map(b => L.find(x => x.cca3 === b)).filter(Boolean);
  const cp = await capPos(k, c), pts = [];
  if (cp) pts.push({ lat: cp.lat, lon: cp.lon, label: '★ ' + cp.name, info: pinInfo(k, cp.name, [['Capital of', nm(c)], ['Population', pop ? fmtBig(pop.v) : ''], ['Area', area(c.area)]], flagUrl(c, 160)), color: COL.gold, size: 1.7 });
  nb.forEach(x => { const p = countryPin(k, x, P, { color: COL.cyan, size: .9 }); if (p) pts.push(p) });
  await k.mapPoints('COUNTRY · ' + nm(c), pts, { kind: 'geo', zoom: 6, height: '46vh', html: profileHtml(k, c, pop),
    after: k.ui.img(flagUrl(c), 'Flag of ' + nm(c)) + (nb.length ? k.ui.p('Neighbours: ' + nb.map(nm).join(', ')) : k.ui.p('No land borders.')) + k.ui.chips([`population of ${nm(c).toLowerCase()}`, `languages spoken in ${nm(c).toLowerCase()}`, `neighbours of ${nm(c).toLowerCase()}`]) });
  const cap = (c.capital || [])[0];
  return k.say(`${nm(c)}${cap ? `, capital ${cap}` : ''}: ${pop ? 'about ' + fmtBig(pop.v) + ' people' : 'population unknown'} across ${area(c.area).replace('km²', 'square kilometres')}. They speak ${listSay(langs(c).slice(0, 3)) || 'various languages'} and drive on the ${LEFT.has(c.cca2) ? 'left' : 'right'}.`);
}

const REGIONS = {
  africa: c => c.region === 'Africa', europe: c => c.region === 'Europe', asia: c => c.region === 'Asia', oceania: c => c.region === 'Oceania',
  americas: c => c.region === 'Americas', 'the americas': c => c.region === 'Americas', 'south america': c => c.subregion === 'South America',
  'north america': c => c.region === 'Americas' && c.subregion !== 'South America', 'central america': c => c.subregion === 'Central America',
  'the caribbean': c => c.subregion === 'Caribbean', caribbean: c => c.subregion === 'Caribbean', 'the middle east': c => c.subregion === 'Western Asia', 'middle east': c => c.subregion === 'Western Asia',
  'southeast asia': c => c.subregion === 'South-Eastern Asia', 'south east asia': c => c.subregion === 'South-Eastern Asia', 'east asia': c => c.subregion === 'Eastern Asia',
  'south asia': c => c.subregion === 'Southern Asia', 'central asia': c => c.subregion === 'Central Asia', 'western europe': c => c.subregion === 'Western Europe',
  'eastern europe': c => c.subregion === 'Eastern Europe' || c.subregion === 'Southeast Europe', 'northern europe': c => c.subregion === 'Northern Europe', 'southern europe': c => c.subregion === 'Southern Europe',
  'west africa': c => c.subregion === 'Western Africa', 'east africa': c => c.subregion === 'Eastern Africa', 'north africa': c => c.subregion === 'Northern Africa', 'southern africa': c => c.subregion === 'Southern Africa',
  'the world': () => true, world: () => true,
};
const RG = Object.keys(REGIONS).sort((a, b) => b.length - a.length).join('|');

// Points of interest: phrase -> [OSM key, value, plural label].
const POI = [
  [/^(?:cafes?|cafés?|coffee shops?|coffee)$/, 'amenity', 'cafe', 'cafes'], [/^(?:restaurants?|places to eat)$/, 'amenity', 'restaurant', 'restaurants'],
  [/^pubs?$/, 'amenity', 'pub', 'pubs'], [/^bars?$/, 'amenity', 'bar', 'bars'], [/^(?:petrol|gas|fuel) stations?$/, 'amenity', 'fuel', 'petrol stations'],
  [/^(?:atms?|cash machines?|cashpoints?)$/, 'amenity', 'atm', 'cash machines'], [/^hospitals?$/, 'amenity', 'hospital', 'hospitals'],
  [/^(?:pharmac(?:y|ies)|chemists?|drugstores?)$/, 'amenity', 'pharmacy', 'pharmacies'], [/^supermarkets?$/, 'shop', 'supermarket', 'supermarkets'],
  [/^banks?$/, 'amenity', 'bank', 'banks'], [/^post offices?$/, 'amenity', 'post_office', 'post offices'], [/^(?:car parks?|parking)$/, 'amenity', 'parking', 'car parks'],
  [/^(?:toilets?|public toilets?)$/, 'amenity', 'toilets', 'toilets'], [/^(?:ev chargers?|charging stations?)$/, 'amenity', 'charging_station', 'charging points'],
];
const CATS = '(cafes?|cafés?|coffee shops?|coffee|restaurants?|places to eat|pubs?|bars?|petrol stations?|gas stations?|fuel stations?|atms?|cash machines?|cashpoints?|hospitals?|pharmac(?:y|ies)|chemists?|drugstores?|supermarkets?|banks?|post offices?|car parks?|parking|public toilets?|toilets?|ev chargers?|charging stations?)';

async function pois(k, p, key, val) {
  const R = 1500;
  try {
    const q = `[out:json][timeout:15];nwr(around:${R},${p.lat.toFixed(4)},${p.lon.toFixed(4)})[${key}=${val}];out center 30;`;
    const d = await k.get('https://overpass-api.de/api/interpreter?data=' + enc(q), { ttl: 3600 });
    return (d.elements || []).map(e => ({ name: e.tags?.name, lat: e.lat ?? e.center?.lat, lon: e.lon ?? e.center?.lon, tags: e.tags || {} })).filter(e => e.lat != null);
  } catch {
    // Fallback: Nominatim bounded search (~2 km box).
    const dl = 0.02, dn = dl / Math.cos(p.lat * RAD);
    const box = [p.lon - dn, p.lat + dl, p.lon + dn, p.lat - dl].map(v => v.toFixed(4)).join(',');
    try {
      const r = await k.get(`${NOM}search?format=jsonv2&addressdetails=1&bounded=1&limit=25&viewbox=${box}&` + (key === 'amenity' ? 'amenity=' + enc(val.replace('_', ' ')) : 'q=' + enc(val)), { ttl: 3600 });
      return r.map(e => ({ name: e.name, lat: +e.lat, lon: +e.lon, tags: { 'addr:street': e.address?.road, 'addr:housenumber': e.address?.house_number } }));
    } catch {
      // Last resort: Photon, biased to the spot and filtered to the tag.
      const d = await k.get(`https://photon.komoot.io/api/?limit=30&lang=en&lat=${p.lat.toFixed(4)}&lon=${p.lon.toFixed(4)}&osm_tag=${key}:${val}&q=${enc(val.replace('_', ' '))}`, { ttl: 3600 });
      return (d.features || []).map(f => ({ name: f.properties.name, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], tags: { 'addr:street': f.properties.street, 'addr:housenumber': f.properties.housenumber } })).filter(e => gc(p, e).km < 5);
    }
  }
}

export const skills = [
  {
    id: 'geo_country', name: 'Country profile', desc: 'Flag, capital, population, area, languages, currency, neighbours, driving side and calling code of any country.',
    re: /^(?:(?:give me |show )?(?:a )?country (?:profile|facts|info|information|report)(?: for| of| on| about)? (.+)|(?:facts|info|information) (?:about|on) the country(?: of)? (.+)|(.+?) country (?:profile|facts)|tell me about the country(?: of)? (.+))$/,
    examples: ['country profile of peru', 'japan country profile', 'kenya country facts', 'country facts for iceland'],
    async run(m, k) { k.status('CONSULTING THE ATLAS'); return showCountry(k, await findCountry(k, m[1] || m[2] || m[3] || m[4])) },
  },
  {
    id: 'geo_capital', name: 'Capital of a country', desc: 'The capital city of any country.',
    re: /^(?:the )?capital(?: city)? of (?:the )?(.+)$|^(?:which|what) city is the capital of (?:the )?(.+)$/,
    examples: ['capital of peru', 'the capital of australia', 'which city is the capital of canada'],
    async run(m, k) {
      const c = await findCountry(k, m[1] || m[2]), cap = (c.capital || [])[0];
      if (!cap) return k.say(`${nm(c)} has no official capital, I'm afraid.`);
      const cp = await capPos(k, c);
      await k.mapPoints('CAPITAL · ' + nm(c), cp ? [{ lat: cp.lat, lon: cp.lon, label: '★ ' + cap, info: pinInfo(k, cap, [['Capital of', nm(c)], ['Coordinates', `${cp.lat.toFixed(3)}, ${cp.lon.toFixed(3)}`]], flagUrl(c, 160)), color: COL.gold, size: 1.8 }] : [],
        { kind: 'geo', zoom: 10, html: k.ui.h(cap, `Capital of ${nm(c)} ${c.flag || ''}`) + k.ui.big(cap), after: k.ui.img(flagUrl(c, 320), nm(c)) + k.ui.chips([`country profile of ${nm(c).toLowerCase()}`, `population of ${cap.toLowerCase()}`, `time zone of ${cap.toLowerCase()}`]) });
      return k.say(`The capital of ${nm(c)} is ${listSay(c.capital)}.`);
    },
  },
  {
    id: 'geo_population', name: 'Population', desc: 'Population of a country (World Bank) or a city.',
    re: /^(?:the |current )?population of (?:the )?(.+)$|^how many people live in (?:the )?(.+)$/,
    examples: ['population of brazil', 'how many people live in japan', 'population of tokyo'],
    async run(m, k) {
      const q = m[1] || m[2]; k.status('COUNTING HEADS');
      const c = await findCountry(k, q, true);
      if (c) {
        const P = await pops(k), p = P[c.cca3]; if (!p) throw new Error(`I have no population figure for ${nm(c)}`);
        const L = await countries(k), rank = L.filter(x => P[x.cca3] && x.independent && P[x.cca3].v > p.v).length + 1;
        const html = k.ui.h(nm(c), 'World Bank estimate, ' + p.y) + k.ui.big(fmtBig(p.v), 'people') + k.ui.kv([['Exact', Math.round(p.v).toLocaleString('en-GB')], ['World rank', '#' + rank], ['Density', Math.round(p.v / c.area) + ' / km²'], ['Area', area(c.area)]]);
        const pin = countryPin(k, c, P, { color: COL.gold, size: Math.min(3, Math.max(.8, Math.log10(p.v) - 5.5)) });
        await k.mapPoints('POPULATION · ' + nm(c), pin ? [pin] : [], { kind: 'geo', zoom: 5, height: '40vh', html, after: k.ui.chips(['most populous countries', `country profile of ${nm(c).toLowerCase()}`]) });
        return k.say(`${nm(c)} has about ${fmtBig(p.v)} people, ranking number ${rank} in the world.`);
      }
      const g = await k.get('https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name=' + enc(q), { ttl: 604800 });
      const r = g.results && g.results[0]; if (!r || !r.population) throw new Error(`I couldn't find a population for ${q}`);
      await k.mapPoints('POPULATION · ' + r.name, [{ lat: r.latitude, lon: r.longitude, label: `${r.name} · ${fmtBig(r.population)}`, info: pinInfo(k, r.name, [['Population', r.population.toLocaleString('en-GB')], ['Region', r.admin1], ['Country', r.country]]), color: COL.gold, size: Math.min(3, Math.max(.8, Math.log10(r.population) - 4)) }],
        { kind: 'geo', zoom: 10, height: '42vh', html: k.ui.h(r.name, [r.admin1, r.country].filter(Boolean).join(', ')) + k.ui.big(fmtBig(r.population), 'people') + k.ui.kv([['Exact', r.population.toLocaleString('en-GB')], ['Elevation', r.elevation != null ? Math.round(r.elevation) + ' m' : ''], ['Time zone', r.timezone]]) });
      return k.say(`${r.name}, ${r.country}, has roughly ${fmtBig(r.population)} people.`);
    },
  },
  {
    id: 'geo_flag', name: 'Flag of a country', desc: 'Shows a country\'s flag.',
    re: /^(?:display |the )?flag (?:of|for) (?:the )?(.+)$|^what does the flag of (?:the )?(.+?) look like$|^what does the (.+?) flag look like$/,
    examples: ['flag of brazil', 'what does the flag of nepal look like', 'what does the japanese flag look like'],
    async run(m, k) {
      let q = m[1] || m[2] || m[3];
      const L = await countries(k);
      const byDemonym = L.find(c => Object.values(c.demonyms || {}).some(d => norm(d.m) === norm(q) || norm(d.f) === norm(q)));
      const c = byDemonym || await findCountry(k, q);
      k.panel('FLAG · ' + nm(c), k.ui.h(`${c.flag || ''} ${nm(c)}`, c.name.official) + k.ui.img(flagUrl(c, 1280), 'Flag of ' + nm(c)) + k.ui.links([['SVG', `https://flagcdn.com/${c.cca2.toLowerCase()}.svg`]]), 'geo');
      return k.say(`Here is the flag of ${nm(c)}.`);
    },
  },
  {
    id: 'geo_currency', name: 'Currency of a country', desc: 'Which currency a country uses.',
    re: /^(?:the )?(?:currency|money) (?:of|in|used in) (?:the )?(.+)$|^what (?:currency|money) (?:is used|do they use|does (?:the )?(?:.+?) use) in (?:the )?(.+)$|^what currency does (?:the )?(.+?) use$/,
    examples: ['currency of japan', 'what currency is used in thailand', 'what currency does sweden use'],
    async run(m, k) {
      const c = await findCountry(k, m[1] || m[2] || m[3]), cu = Object.entries(c.currencies || {});
      if (!cu.length) return k.say(`${nm(c)} has no currency of its own.`);
      k.panel('CURRENCY · ' + nm(c), k.ui.h(nm(c), 'Official currency') + k.ui.kv(cu.flatMap(([code, v]) => [['Name', v.name], ['Code', code], ['Symbol', v.symbol || '—']])) + k.ui.chips([`100 ${cu[0][0].toLowerCase()} to gbp`, `country profile of ${nm(c).toLowerCase()}`]), 'geo');
      return k.say(`${nm(c)} uses the ${listSay(cu.map(([code, v]) => `${v.name}, code ${code}`))}.`);
    },
  },
  {
    id: 'geo_languages', name: 'Languages of a country', desc: 'Official languages spoken in a country.',
    re: /^(?:the |official )*languages? (?:spoken in|of) (?:the )?(.+)$|^what languages? (?:is |are )?(?:spoken|do they speak|do people speak) in (?:the )?(.+)$/,
    examples: ['languages spoken in switzerland', 'what language do they speak in brazil', 'official languages of india'],
    async run(m, k) {
      const c = await findCountry(k, m[1] || m[2]), l = langs(c);
      k.panel('LANGUAGES · ' + nm(c), k.ui.h(nm(c), `${l.length} official language${l.length === 1 ? '' : 's'}`) + k.ui.list(l.map(x => ({ title: x }))) + k.ui.chips([`country profile of ${nm(c).toLowerCase()}`]), 'geo');
      return k.say(l.length === 1 ? `In ${nm(c)} the official language is ${l[0]}.` : `${nm(c)} has ${l.length} official languages: ${listSay(l.slice(0, 6))}.`);
    },
  },
  {
    id: 'geo_neighbours', name: 'Neighbouring countries', desc: 'Countries that share a land border.',
    re: /^(?:(?:which|what) countries (?:border|neighbou?r|are next to)|(?:the )?neighbou?ring countries of|(?:the )?neighbou?rs of|countries (?:bordering|that border|next to)) (?:the )?(.+)$/,
    examples: ['neighbours of germany', 'which countries border brazil', 'countries bordering china'],
    async run(m, k) {
      const c = await findCountry(k, m[1]), L = await countries(k), nb = (c.borders || []).map(b => L.find(x => x.cca3 === b)).filter(Boolean);
      const P = await pops(k).catch(() => ({})), home = countryPin(k, c, P, { color: COL.gold, size: 1.7 });
      if (!nb.length) { await k.mapPoints('NEIGHBOURS · ' + nm(c), home ? [home] : [], { kind: 'geo', zoom: 6, html: k.ui.h(nm(c), 'No land borders'), after: k.ui.img(flagUrl(c, 320)) }); return k.say(`${nm(c)} has no land borders at all.`) }
      const pts = [home, ...nb.map(x => countryPin(k, x, P, { color: COL.cyan }))].filter(Boolean);
      await k.mapPoints('NEIGHBOURS · ' + nm(c), pts, { kind: 'geo', zoom: 6, html: k.ui.h(nm(c), `${nb.length} land neighbour${nb.length > 1 ? 's' : ''}`), lines: home ? nb.filter(x => x.latlng).map(x => [home, { lat: x.latlng[0], lon: x.latlng[1] }]) : [],
        after: k.ui.list(nb.map(x => ({ title: `${x.flag || ''} ${nm(x)}`, sub: (x.capital || [])[0], img: flagUrl(x, 160), run: 'country profile of ' + nm(x).toLowerCase() }))) });
      return k.say(`${nm(c)} borders ${nb.length} countr${nb.length > 1 ? 'ies' : 'y'}: ${listSay(nb.map(nm).slice(0, 8))}${nb.length > 8 ? ', among others' : ''}.`);
    },
  },
  {
    id: 'geo_calling_code', name: 'Calling code', desc: 'International dialling code of a country.',
    re: /^(?:the |what(?:'s| is) the )?(?:international )?(?:calling|dialling|dialing|telephone|country calling) code (?:of|for) (?:the )?(.+)$|^how do i (?:call|dial|ring) (?:the )?(.+?) from abroad$/,
    examples: ['calling code for france', 'dialling code of brazil', 'how do i call japan from abroad'],
    async run(m, k) {
      const c = await findCountry(k, m[1] || m[2]), code = calling(c);
      k.panel('CALLING CODE · ' + nm(c), k.ui.h(`${c.flag || ''} ${nm(c)}`, 'International dialling code') + k.ui.big(code) + k.ui.note('From most countries dial 00 or + first, then this code, then the number without its leading zero.'), 'geo');
      return k.say(`The dialling code for ${nm(c)} is ${code.replace(/\+/g, 'plus ')}.`);
    },
  },
  {
    id: 'geo_compare', name: 'Compare two countries', desc: 'Side-by-side comparison of two countries with bars.',
    re: new RegExp(`^compare (?:the countries )?(${CN}) (?:and|with|to|vs|versus) (${CN})$|^(${CN}) (?:vs|versus) (${CN})$`),
    examples: ['compare france and germany', 'japan vs south korea', 'compare the uk with italy'],
    async run(m, k) {
      const a = await findCountry(k, m[1] || m[3]), b = await findCountry(k, m[2] || m[4]), P = await pops(k).catch(() => ({}));
      const pa = P[a.cca3]?.v, pb = P[b.cca3]?.v;
      const html = k.ui.h(`${nm(a)} vs ${nm(b)}`, `${a.flag || ''}  ${b.flag || ''}`) + k.ui.grid([{ src: flagUrl(a, 320), caption: nm(a) }, { src: flagUrl(b, 320), caption: nm(b) }]) +
        k.ui.p('Population') + k.ui.bars([{ label: nm(a), value: pa || 0, show: fmtBig(pa) }, { label: nm(b), value: pb || 0, show: fmtBig(pb) }]) +
        k.ui.p('Area') + k.ui.bars([{ label: nm(a), value: a.area, show: area(a.area) }, { label: nm(b), value: b.area, show: area(b.area) }]) +
        k.ui.p('People per km²') + k.ui.bars([{ label: nm(a), value: pa / a.area || 0, show: Math.round(pa / a.area) }, { label: nm(b), value: pb / b.area || 0, show: Math.round(pb / b.area) }]) +
        k.ui.table(['', nm(a), nm(b)], [['Capital', (a.capital || [])[0] || '—', (b.capital || [])[0] || '—'], ['Languages', langs(a).join(', '), langs(b).join(', ')], ['Currency', Object.keys(a.currencies || {}).join(', '), Object.keys(b.currencies || {}).join(', ')], ['Drives on', LEFT.has(a.cca2) ? 'left' : 'right', LEFT.has(b.cca2) ? 'left' : 'right'], ['Neighbours', (a.borders || []).length, (b.borders || []).length]]);
      const [ca, cb] = await Promise.all([capPos(k, a), capPos(k, b)]);
      const cpin = (c, p, col) => p && { lat: p.lat, lon: p.lon, label: `${c.flag || ''} ${nm(c)} · ${p.name}`.trim(), info: pinInfo(k, nm(c), [['Capital', p.name], ['Population', P[c.cca3] ? fmtBig(P[c.cca3].v) : ''], ['Area', area(c.area)], ['Languages', langs(c).slice(0, 3).join(', ')]], flagUrl(c, 160)), color: col, size: Math.min(2.6, Math.max(.9, Math.log10(c.area) - 3.3)) };
      const pts = [cpin(a, ca, COL.gold), cpin(b, cb, COL.cyan)].filter(Boolean);
      await k.mapPoints('COMPARE · ' + nm(a) + ' / ' + nm(b), pts, { kind: 'geo', zoom: 6, height: '40vh', lines: pts.length === 2 ? [pts] : [], html: html.slice(0, html.indexOf('<p>Population')), after: html.slice(html.indexOf('<p>Population')) });
      const big = a.area > b.area ? [a, b] : [b, a], ratio = big[0].area / big[1].area;
      return k.say(`${nm(big[0])} is ${ratio >= 1.95 ? 'about ' + Math.round(ratio) + ' times' : Math.round((ratio - 1) * 100) + ' percent'} larger than ${nm(big[1])}${pa && pb ? `, and ${pa > pb ? nm(a) : nm(b)} has more people` : ''}.`);
    },
  },
  {
    id: 'geo_ranking', name: 'Biggest, smallest and most populous countries', desc: 'Country rankings by area or population, worldwide or by region.',
    re: new RegExp(`^(?:what are |list |rank )?(?:the )?(?:(?:top|ten|10) )?(biggest|largest|smallest|most populous|most populated|least populous|least populated) countries(?: by (?:area|size|population))?(?: (?:in|of) (${RG}))?(?: by (?:area|size|population))?$|^countries with the (most|fewest) people(?: (?:in|of) (${RG}))?$`),
    examples: ['biggest countries in the world', 'most populous countries', 'smallest countries in europe', 'countries with the most people in africa'],
    async run(m, k) {
      const kind = m[1] || (m[3] === 'most' ? 'most populous' : 'least populous'), reg = m[2] || m[4] || 'world';
      const byPop = /popul/.test(kind), asc = /smallest|least/.test(kind);
      const L = (await countries(k)).filter(c => c.independent && REGIONS[reg](c)), P = byPop ? await pops(k) : {};
      const val = c => byPop ? P[c.cca3]?.v : c.area;
      const top = L.filter(c => val(c) != null).sort((x, y) => asc ? val(x) - val(y) : val(y) - val(x)).slice(0, 10);
      const where = reg === 'world' || reg === 'the world' ? 'in the world' : 'in ' + k.cap(reg.replace(/^the /, ''));
      const title = `${k.cap(kind)} countries ${where}`;
      const vmax = Math.max(...top.map(val)), vmin = Math.min(...top.map(val));
      const pts = top.map((c, i) => countryPin(k, c, byPop ? P : null, { label: `#${i + 1} ${c.flag || ''} ${nm(c)}`, color: i === 0 ? COL.gold : COL.cyan, size: .7 + 1.8 * (Math.log(val(c)) - Math.log(vmin || 1)) / ((Math.log(vmax) - Math.log(vmin || 1)) || 1) })).filter(Boolean);
      await k.mapPoints(title, pts, { kind: 'geo', zoom: 5, height: '44vh', html: k.ui.h(title, byPop ? 'Population, World Bank' : 'Area in km²'), after: k.ui.bars(top.map(c => ({ label: `${c.flag || ''} ${nm(c)}`, value: val(c), show: byPop ? fmtBig(val(c)) : area(val(c)) }))) + k.ui.chips(top.slice(0, 3).map(c => 'country profile of ' + nm(c).toLowerCase())) });
      return k.say(`The ${kind} ${where} ${top.length > 2 ? `are ${nm(top[0])}, ${nm(top[1])} and ${nm(top[2])}` : 'is ' + nm(top[0])}.`);
    },
  },
  {
    id: 'geo_region', name: 'Countries in a region', desc: 'Lists the countries of a continent or region.',
    re: new RegExp(`^(?:list |name )?(?:all )?(?:the )?countries (?:in|of) (${RG})$|^how many countries (?:are )?(?:there )?in (${RG})$`),
    examples: ['countries in south america', 'how many countries are in africa', 'list the countries of the middle east'],
    async run(m, k) {
      const reg = m[1] || m[2], L = (await countries(k)).filter(c => c.independent && REGIONS[reg](c)).sort((a, b) => nm(a).localeCompare(nm(b)));
      const R = k.cap(reg.replace(/^the /, ''));
      await k.mapPoints('COUNTRIES · ' + R, L.map(c => countryPin(k, c, null, { color: COL.cyan, size: Math.min(2, Math.max(.6, Math.log10(c.area) - 4)) })).filter(Boolean), { kind: 'geo', zoom: 5, height: '44vh', html: k.ui.h(R, `${L.length} sovereign countries`), after: k.ui.list(L.map(c => ({ title: `${c.flag || ''} ${nm(c)}`, sub: (c.capital || [])[0], img: flagUrl(c, 160), run: 'country profile of ' + nm(c).toLowerCase() }))) });
      return k.say(`There are ${L.length} sovereign countries in ${R}, from ${nm(L[0])} to ${nm(L[L.length - 1])}.`);
    },
  },
  {
    id: 'geo_landlocked', name: 'Landlocked countries', desc: 'Countries with no coastline.',
    re: new RegExp(`^(?:list |which are )?(?:the )?landlocked countries(?: (?:in|of) (${RG}))?$|^is (?:the )?(.+?) landlocked$`),
    examples: ['landlocked countries', 'landlocked countries in africa', 'is bolivia landlocked'],
    async run(m, k) {
      if (m[2]) { const c = await findCountry(k, m[2]); const pin = countryPin(k, c, null, { color: c.landlocked ? COL.red : COL.green, size: 1.6 }); await k.mapPoints('LANDLOCKED? · ' + nm(c), pin ? [pin] : [], { kind: 'geo', zoom: 5, height: '42vh', html: k.ui.h(nm(c), c.subregion) + k.ui.big(c.landlocked ? 'YES' : 'NO', '', c.landlocked ? 'down' : 'up'), after: k.ui.img(flagUrl(c, 320)) }); return k.say(c.landlocked ? `Yes, ${nm(c)} is landlocked.` : `No, ${nm(c)} has a coastline.`) }
      const reg = m[1] || 'world', L = (await countries(k)).filter(c => c.independent && c.landlocked && REGIONS[reg](c)).sort((a, b) => b.area - a.area);
      await k.mapPoints('LANDLOCKED COUNTRIES', L.map(c => countryPin(k, c, null, { color: COL.red, size: Math.min(2, Math.max(.6, Math.log10(c.area) - 4)) })).filter(Boolean), { kind: 'geo', zoom: 5, height: '44vh', html: k.ui.h('Landlocked countries', `${L.length} ${reg === 'world' ? 'worldwide' : 'in ' + k.cap(reg)}, largest first`), after: k.ui.list(L.map(c => ({ title: `${c.flag || ''} ${nm(c)}`, sub: c.subregion, meta: area(c.area), run: 'country profile of ' + nm(c).toLowerCase() }))) });
      return k.say(`There are ${L.length} landlocked countries ${reg === 'world' ? 'in the world' : 'in ' + k.cap(reg)}. The largest is ${nm(L[0])}.`);
    },
  },
  {
    id: 'geo_random_country', name: 'Random country', desc: 'Profile of a randomly chosen country.',
    re: /^(?:(?:pick|give me|tell me about|teach me about) )?(?:a )?random country$|^country of the day$/,
    examples: ['random country', 'pick a random country', 'country of the day'],
    async run(m, k) { const L = (await countries(k)).filter(c => c.independent); return showCountry(k, /day/.test(m[0]) ? L[Math.floor(Date.now() / 864e5) % L.length] : k.pick(L)) },
  },
  {
    id: 'geo_us_zip', name: 'US zip code', desc: 'Town, state and coordinates for a US zip code.',
    re: /^(?:us |look up |lookup |check )?(?:the )?zip ?code (\d{5})$|^(?:which town|what town|where) has (?:the )?zip ?code (\d{5})$/,
    examples: ['zip code 90210', 'zip code 10001', 'which town has zip code 60601'],
    async run(m, k) {
      const z = m[1] || m[2];
      const d = await k.get('https://api.zippopotam.us/us/' + z, { ttl: 604800 }).catch(() => { throw new Error(`${z} isn't a US zip code I know`) });
      const p = d.places[0];
      await k.mapPoints('ZIP CODE · ' + z, d.places.map((x, i) => ({ lat: +x.latitude, lon: +x.longitude, label: `${x['place name']} · ${z}`, info: pinInfo(k, x['place name'], [['ZIP', z], ['State', x.state], ['Coordinates', `${(+x.latitude).toFixed(3)}, ${(+x.longitude).toFixed(3)}`]]), color: i ? COL.cyan : COL.gold, size: i ? 1 : 1.6 })),
        { kind: 'geo', zoom: 12, height: '46vh', html: k.ui.h(`${p['place name']}, ${p['state abbreviation']}`, `ZIP ${z} · ${p.state}`), after: k.ui.list(d.places.map(x => ({ title: x['place name'], sub: x.state, meta: `${(+x.latitude).toFixed(3)}, ${(+x.longitude).toFixed(3)}` }))) });
      return k.say(`Zip code ${z.split('').join(' ')} is ${p['place name']}, ${p.state}.`);
    },
  },
  {
    id: 'geo_elevation', name: 'Elevation', desc: 'Height above sea level of any place.',
    re: /^(?:the )?(?:elevation|altitude|height above sea level) (?:of|at|in|for) (?:the )?(.+)$|^how high above sea level is (?:the )?(.+)$|^(?:what(?:'s| is) )?(?:my|the) (?:elevation|altitude) here$/,
    examples: ['elevation of denver', 'altitude of quito', 'how high above sea level is mexico city'],
    async run(m, k) {
      const p = await place(k, m[1] || m[2] || 'here');
      const d = await k.get(`https://api.open-meteo.com/v1/elevation?latitude=${p.lat.toFixed(4)}&longitude=${p.lon.toFixed(4)}`, { ttl: 604800 });
      const e = d.elevation && d.elevation[0]; if (e == null) throw new Error('no elevation data there');
      await k.mapPoints('ELEVATION · ' + p.name, [{ lat: p.lat, lon: p.lon, label: `${p.name} · ${Math.round(e).toLocaleString('en-GB')} m`, info: pinInfo(k, label(p), [['Elevation', Math.round(e).toLocaleString('en-GB') + ' m'], ['Feet', Math.round(e * 3.28084).toLocaleString('en-GB')]]), color: e < 0 ? COL.cyan : e > 2000 ? COL.red : COL.gold, size: 1.5 }],
        { kind: 'geo', zoom: 11, sat: true, height: '40vh', html: k.ui.h(label(p), 'Height above sea level') + k.ui.big(Math.round(e).toLocaleString('en-GB'), 'metres', e < 0 ? 'down' : '') + k.ui.gauge(Math.max(0, Math.round(e)), 8849, 'metres vs Everest', e > 2000 ? COL.red : COL.gold) + k.ui.kv([['Feet', Math.round(e * 3.28084).toLocaleString('en-GB')], ['Air pressure', '≈ ' + Math.round(1013.25 * Math.pow(1 - 2.25577e-5 * Math.max(e, -400), 5.25588)) + ' hPa'], ['Boiling point', '≈ ' + (100 - e / 300).toFixed(1) + ' °C']]) });
      return k.say(e < 0 ? `${p.name} sits ${Math.round(-e)} metres below sea level.` : `${p.here ? 'You are' : p.name + ' is'} about ${Math.round(e).toLocaleString('en-GB')} metres above sea level, or ${Math.round(e * 3.28084).toLocaleString('en-GB')} feet.`);
    },
  },
  {
    id: 'geo_distance', name: 'Distance between places', desc: 'Great-circle distance in km and miles with a flight-time estimate.',
    re: /^(?:the )?(?:straight line |as the crow flies )?distance (?:between|from) (.+?) (?:and|to) (.+?)(?: as the crow flies)?$|^how far is (?!it |the (?:earth|sun|moon)\b|(?:the )?(?:mars|venus|jupiter|saturn|mercury|pluto)\b)(.+?) from (?!(?:the )?(?:earth|sun|moon|mars|venus|jupiter|saturn|mercury|pluto)\b)(.+?)(?: as the crow flies)?$|^how far (?:is it )?from (.+?) to (.+?)(?: as the crow flies)?$/,
    examples: ['how far is paris from london', 'distance between tokyo and sydney', 'how far is it from new york to los angeles', 'how far is rome from here'],
    async run(m, k) {
      const qa = m[1] || m[4] || m[5], qb = m[2] || m[3] || m[6];
      k.status('MEASURING');
      let [a, b] = await Promise.all([place(k, qa), place(k, qb)]);
      if (b.here) [a, b] = [b, a];
      const { km, brg } = gc(a, b), mi = km * 0.621371, fly = km / 800 + 0.5;
      const arc = gcArc(a, b), bb = arc[arc.length - 1];
      await k.mapPoints('DISTANCE · ' + a.name + ' → ' + b.name, [
        { lat: a.lat, lon: a.lon, label: a.here ? 'You' : a.name, info: pinInfo(k, label(a), [['Coordinates', `${a.lat.toFixed(3)}, ${a.lon.toFixed(3)}`]]), color: COL.cyan, size: 1.3 },
        { lat: bb.lat, lon: bb.lon, label: `${b.here ? 'You' : b.name} · ${Math.round(km).toLocaleString('en-GB')} km`, info: pinInfo(k, label(b), [['Distance', Math.round(km).toLocaleString('en-GB') + ' km'], ['Heading', Math.round(brg) + '° ' + compass(brg)]]), color: COL.gold, size: 1.5 },
      ], { kind: 'geo', zoom: 10, height: '42vh', lines: [arc], html: k.ui.h(`${label(a)} → ${label(b)}`, 'Great-circle distance, as the crow flies') + k.ui.big(Math.round(km).toLocaleString('en-GB'), 'km'), after:
        k.ui.kv([['Miles', Math.round(mi).toLocaleString('en-GB')], ['Nautical miles', Math.round(km / 1.852).toLocaleString('en-GB')], ['Flight time ≈', km > 150 ? hm(fly) : 'n/a'], ['Heading', Math.round(brg) + '° ' + compass(brg)], ['Driving 90 km/h ≈', hm(km * 1.25 / 90)], ['Walking ≈', km < 400 ? hm(km * 1.2 / 5) : Math.round(km * 1.2 / 5 / 8) + ' days']]) +
        k.ui.chips([`driving distance from ${qa} to ${qb}`, `time zone of ${b.name.toLowerCase()}`]) });
      return k.say(`${b.name} is ${Math.round(km).toLocaleString('en-GB')} kilometres, or ${Math.round(mi).toLocaleString('en-GB')} miles, from ${a.here ? 'you' : a.name} as the crow flies${km > 150 ? `. Roughly ${hmSay(fly)} by air` : ''}.`);
    },
  },
  {
    id: 'geo_nearby', name: 'Landmarks nearby', desc: 'Notable places and landmarks near you or near a place, from Wikipedia.',
    re: /^(?:what(?:'s| is) (?:near|around|nearby|close to) (me|here|us)|(?:nearby|local) (?:landmarks|sights|attractions|places of interest)|(?:landmarks|sights|attractions|places of interest|things to see|interesting places) (?:near|around|close to|in) (?:the )?(.+))$/,
    examples: ["what's near me", 'nearby landmarks', 'landmarks near the colosseum', 'things to see near edinburgh'],
    async run(m, k) {
      const p = await place(k, m[2] || 'here'); k.status('SCANNING THE AREA');
      let pages;
      try {
        const d = await k.get(`https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=geosearch&ggscoord=${p.lat.toFixed(4)}%7C${p.lon.toFixed(4)}&ggsradius=10000&ggslimit=20&prop=pageimages%7Ccoordinates%7Cdescription&piprop=thumbnail&pithumbsize=160&pilimit=20&colimit=20`, { ttl: 3600, headers: WIKI_H });
        pages = Object.values(d.query?.pages || {}).map(x => ({ ...x, lat: x.coordinates?.[0].lat, lon: x.coordinates?.[0].lon, href: 'https://en.wikipedia.org/?curid=' + x.pageid, dist: x.coordinates ? gc(p, { lat: x.coordinates[0].lat, lon: x.coordinates[0].lon }).km * 1000 : 0 }));
      } catch {
        // Wikipedia busy: fall back to OpenStreetMap tourist attractions.
        pages = (await pois(k, p, 'tourism', 'attraction')).filter(e => e.name).map(e => ({ title: e.name, lat: e.lat, lon: e.lon, description: e.tags.tourism || 'attraction', dist: gc(p, e).km * 1000, href: `https://www.openstreetmap.org/?mlat=${e.lat}&mlon=${e.lon}#map=18/${e.lat}/${e.lon}` }));
      }
      pages.sort((a, b) => a.dist - b.dist);
      if (!pages.length) { await k.mapPoints('NEARBY · ' + p.name, [{ lat: p.lat, lon: p.lon, label: p.here ? 'You' : p.name, color: COL.cyan }], { kind: 'geo', zoom: 14, height: '40vh', html: k.ui.h(`Around ${label(p)}`, 'Nothing notable found nearby'), after: k.ui.chips(['coffee shops near me', 'where am i']) }); return k.say(`I found nothing of note near ${label(p)}, I'm afraid.`) }
      const pts = [{ lat: p.lat, lon: p.lon, label: p.here ? 'You' : p.name, info: pinInfo(k, label(p)), color: COL.cyan, size: 1.2 },
        ...pages.filter(x => x.lat != null).map((x, i) => ({ lat: x.lat, lon: x.lon, label: x.title, info: pinInfo(k, x.title, [['', x.description], ['Distance', fmtDist(x.dist)]], x.thumbnail?.source) + `<br><a href="${k.esc(x.href)}" target="_blank" rel="noopener">Read more ↗</a>`, color: i < 3 ? COL.gold : COL.violet, size: i < 3 ? 1.3 : .9 }))];
      await k.mapPoints('NEARBY · ' + p.name, pts, { kind: 'geo', zoom: 15, height: '50vh', html: k.ui.h(`Around ${label(p)}`, `${pages.length} notable places nearby`), after: k.ui.list(pages.map(x => ({ title: x.title, sub: x.description, img: x.thumbnail?.source, meta: fmtDist(x.dist), href: x.href }))) });
      return k.say(`The nearest notable spots to ${p.here ? 'you' : p.name} are ${listSay(pages.slice(0, 3).map(x => x.title))}.`);
    },
  },
  {
    id: 'geo_places', name: 'Find places nearby', desc: 'Cafes, restaurants, pubs, petrol stations, ATMs, hospitals, pharmacies, supermarkets and more near you or a place (OpenStreetMap).',
    re: new RegExp(`^(?:find |list |are there any |any )?(?:me )?(?:(?:the|a|an|some) )?(?:(?:nearest|closest) ${CATS}(?: (?:to|near) (?:the )?(.+))?|${CATS} (?:near|around|close to|in) (?:the )?(.+)|${CATS} (?:nearby|close by|around here))$`),
    examples: ['coffee shops near me', 'nearest pharmacy', 'restaurants near the eiffel tower', 'atms nearby', 'nearest petrol station'],
    async run(m, k) {
      const cat = m[1] || m[3] || m[5], where = m[2] || m[4] || 'here';
      const [, key, val, plural] = POI.find(([r]) => r.test(cat));
      const p = await place(k, where); k.status('SEARCHING OPENSTREETMAP');
      const all = (await pois(k, p, key, val)).map(e => ({ ...e, dist: gc(p, e).km * 1000 }));
      const list = all.sort((a, b) => a.dist - b.dist).slice(0, 15);
      if (!list.length) { await k.mapPoints(plural.toUpperCase() + ' · ' + p.name, [{ lat: p.lat, lon: p.lon, label: p.here ? 'You' : p.name, color: COL.cyan }], { kind: 'geo', zoom: 14, height: '40vh', html: k.ui.h(`${k.cap(plural)} near ${label(p)}`, 'None found within a mile or so') }); return k.say(`I couldn't find any ${plural} within a mile or so of ${label(p)}.`) }
      const named = list.filter(x => x.name);
      const what = k.cap(plural.replace(/s$/, '').replace(/ie$/, 'y').replace(/che$/, 'ch'));
      const pts = [{ lat: p.lat, lon: p.lon, label: p.here ? 'You' : p.name, info: pinInfo(k, label(p)), color: COL.cyan, size: 1.2 },
        ...list.map((x, i) => ({ lat: x.lat, lon: x.lon, label: `${x.name || what} · ${fmtDist(x.dist)}`, info: pinInfo(k, x.name || what, [['Address', [x.tags['addr:housenumber'], x.tags['addr:street']].filter(Boolean).join(' ')], ['Hours', x.tags.opening_hours], ['Phone', x.tags.phone], ['Distance', fmtDist(x.dist)]]), color: i ? COL.gold : COL.green, size: i ? 1 : 1.5 }))];
      await k.mapPoints(plural.toUpperCase() + ' · ' + p.name, pts, { kind: 'geo', zoom: 16, height: '50vh', html: k.ui.h(`${k.cap(plural)} near ${label(p)}`, `${list.length} found, nearest first`), after: k.ui.list(list.map(x => ({ title: x.name || k.cap(plural.replace(/s$/, '')), sub: [x.tags['addr:housenumber'], x.tags['addr:street'], x.tags.opening_hours].filter(Boolean).join(' · '), meta: fmtDist(x.dist), href: `https://www.openstreetmap.org/?mlat=${x.lat}&mlon=${x.lon}#map=18/${x.lat}/${x.lon}` }))) + k.ui.note('Data © OpenStreetMap contributors') });
      const f = named[0] || list[0];
      return k.say(`The nearest is ${f.name || 'unnamed'}, ${fmtDist(f.dist).replace('km', 'kilometres').replace(' m', ' metres')} away. I've listed ${list.length} ${plural}.`);
    },
  },
  {
    id: 'geo_where_am_i', name: 'Where am I', desc: 'Your current address, coordinates and area.',
    re: /^(?:where am i(?: right now| now)?|what(?:'s| is) my (?:current )?(?:location|address|position)|my (?:current )?location|what (?:town|city|street) am i in)$/,
    examples: ['where am i', "what's my location", 'what city am i in'],
    async run(m, k) {
      const h = await k.here(); k.status('TRIANGULATING');
      const [b, r] = await Promise.all([reverse(k, h.lat, h.lon).catch(() => ({})), k.get(`${NOM}reverse?format=jsonv2&zoom=18&addressdetails=1&lat=${h.lat.toFixed(5)}&lon=${h.lon.toFixed(5)}`, { ttl: 600 }).catch(() => ({}))]);
      if (!b.country && !r.address && !h.name) throw new Error('I can\'t pin down your address just now');
      const a = r.address || {}, town = a.city || a.town || a.village || b.city || b.locality || h.name, area = a.suburb || a.neighbourhood || (b.locality !== town ? b.locality : '');
      await k.mapPoints('LOCATION', [{ lat: h.lat, lon: h.lon, label: '◉ You · ' + (town || 'here'), info: pinInfo(k, town || 'Your location', [['Street', [a.house_number, a.road].filter(Boolean).join(' ')], ['Area', area], ['Postcode', a.postcode || b.postcode], ['Coordinates', `${h.lat.toFixed(4)}, ${h.lon.toFixed(4)}`]]), color: COL.cyan, size: 1.8 }],
        { kind: 'geo', zoom: 16, sat: true, height: '46vh', html: k.ui.h(town || 'Your location', r.display_name || [area, town, b.region, b.country].filter(Boolean).join(', ')), after: k.ui.kv([['Street', [a.house_number, a.road].filter(Boolean).join(' ')], ['Area', area], ['City', town], ['Region', b.region], ['Postcode', a.postcode || b.postcode], ['Country', a.country || b.country], ['Coordinates', `${h.lat.toFixed(4)}, ${h.lon.toFixed(4)}`]]) + k.ui.chips(["what's near me", 'coffee shops near me', 'my elevation here']) });
      return k.say(`You appear to be ${a.road ? 'on ' + a.road + ', ' : 'in '}${area && area !== town ? area + ', ' : ''}${town}${(a.country || b.country) ? ', ' + (a.country || b.country) : ''}.`);
    },
  },
  {
    id: 'geo_coordinates', name: 'Coordinates of a place', desc: 'Latitude and longitude of any place.',
    re: /^(?:the )?(?:gps )?(?:coordinates|co-ordinates|coords|lat long|latitude and longitude|lat and long) (?:of|for) (?:the )?(.+)$/,
    examples: ['coordinates of the eiffel tower', 'gps coordinates for tokyo', 'latitude and longitude of cape town'],
    async run(m, k) {
      const p = await place(k, m[1]);
      const dms = (v, pos, neg) => { const a = Math.abs(v), d = Math.floor(a), mm = Math.floor((a - d) * 60), s = ((a - d - mm / 60) * 3600).toFixed(1); return `${d}°${mm}′${s}″${v >= 0 ? pos : neg}` };
      await k.mapPoints('COORDINATES · ' + p.name, [{ lat: p.lat, lon: p.lon, label: `${p.name} · ${p.lat.toFixed(4)}, ${p.lon.toFixed(4)}`, info: pinInfo(k, label(p), [['Latitude', dms(p.lat, 'N', 'S')], ['Longitude', dms(p.lon, 'E', 'W')]]), color: COL.gold, size: 1.6 }],
        { kind: 'geo', zoom: 15, sat: true, height: '44vh', html: k.ui.h(label(p), 'WGS84') + k.ui.big(`${p.lat.toFixed(4)}, ${p.lon.toFixed(4)}`), after: k.ui.kv([['Latitude', dms(p.lat, 'N', 'S')], ['Longitude', dms(p.lon, 'E', 'W')], ['Hemisphere', (p.lat >= 0 ? 'Northern' : 'Southern') + ' / ' + (p.lon >= 0 ? 'Eastern' : 'Western')]]) + k.ui.links([['OpenStreetMap', `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=14/${p.lat}/${p.lon}`]]) });
      return k.say(`${p.name} is at ${Math.abs(p.lat).toFixed(2)} degrees ${p.lat >= 0 ? 'north' : 'south'}, ${Math.abs(p.lon).toFixed(2)} degrees ${p.lon >= 0 ? 'east' : 'west'}.`);
    },
  },
  {
    id: 'geo_antipode', name: 'Antipode', desc: 'The exact opposite point on the planet from any place.',
    re: /^(?:the )?antipodes? (?:of|for) (?:the )?(.+)$|^what(?:'s| is) on the (?:other|opposite) side of the world from (?:the )?(.+)$|^if i dug (?:straight )?through the planet from (.+?) where would i (?:end up|come out)$/,
    examples: ['antipode of madrid', "what's on the other side of the world from london", 'antipode of me'],
    async run(m, k) {
      const p = await place(k, m[1] || m[2] || m[3]);
      const a = { lat: -p.lat, lon: p.lon > 0 ? p.lon - 180 : p.lon + 180 };
      const r = await reverse(k, a.lat, a.lon).catch(() => ({}));
      const lon = a.lon, guess = Math.abs(a.lat) > 60 ? (a.lat > 0 ? 'the Arctic Ocean' : 'the Southern Ocean') : lon > 20 && lon < 147 && a.lat < 30 ? 'the Indian Ocean' : lon >= -70 && lon <= 20 ? 'the Atlantic Ocean' : 'the Pacific Ocean';
      const ocean = r.ocean ? 'the ' + r.ocean.replace(/^the /i, '') : guess;
      const land = r.country ? [r.locality || r.city, r.region, r.country].filter((x, i, arr) => x && arr.indexOf(x) === i).join(', ') : null;
      await k.mapPoints('ANTIPODE · ' + p.name, [
        { lat: p.lat, lon: p.lon, label: p.here ? 'You' : p.name, info: pinInfo(k, label(p), [['Coordinates', `${p.lat.toFixed(3)}, ${p.lon.toFixed(3)}`]]), color: COL.cyan, size: 1.4 },
        { lat: a.lat, lon: a.lon, label: '⟲ ' + (land ? (r.locality || r.city || r.country) : ocean), info: pinInfo(k, 'Antipode of ' + p.name, [['Coordinates', `${a.lat.toFixed(3)}, ${a.lon.toFixed(3)}`], ['You surface in', land || ocean]]), color: COL.gold, size: 1.8 },
      ], { kind: 'geo', zoom: 3, height: '44vh', html: k.ui.h(`Opposite ${label(p)}`, 'Straight through the centre of the Earth, 12,742 km'), after: k.ui.kv([['From', `${p.lat.toFixed(3)}, ${p.lon.toFixed(3)}`], ['Antipode', `${a.lat.toFixed(3)}, ${a.lon.toFixed(3)}`], ['You surface in', land || ocean]]) });
      return k.say(land ? `Dig straight through from ${p.here ? 'here' : p.name} and you'd emerge in ${land}.` : `Dig straight through from ${p.here ? 'here' : p.name} and you'd surface in ${ocean}. Bring a snorkel.`);
    },
  },
  {
    id: 'geo_timezone', name: 'Time zone of a place', desc: 'Time zone, UTC offset and local time anywhere.',
    re: /^(?:the |what(?:'s| is) the )?time ?zone (?:of|for|in) (?:the )?(.+)$|^which time ?zone is (?:the )?(.+?) in$/,
    examples: ['time zone of tokyo', 'timezone in sydney', 'which time zone is denver in'],
    async run(m, k) {
      const p = await place(k, m[1] || m[2]);
      let tz = p.tz;
      if (!tz) { const f = await k.get(`https://api.open-meteo.com/v1/forecast?latitude=${p.lat.toFixed(3)}&longitude=${p.lon.toFixed(3)}&timezone=auto&forecast_days=1&daily=sunrise`, { ttl: 604800 }); tz = f.timezone }
      const now = new Date(), part = o => new Intl.DateTimeFormat('en-GB', { timeZone: tz, ...o }).format(now);
      const off = (new Intl.DateTimeFormat('en-GB', { timeZone: tz, timeZoneName: 'shortOffset' }).formatToParts(now).find(x => x.type === 'timeZoneName') || {}).value || 'UTC';
      const local = part({ hour: '2-digit', minute: '2-digit' }), day = part({ weekday: 'long', day: 'numeric', month: 'long' });
      await k.mapPoints('TIME ZONE · ' + p.name, [{ lat: p.lat, lon: p.lon, label: `${p.name} · ${local}`, info: pinInfo(k, label(p), [['Local time', local], ['Zone', tz], ['Offset', off.replace('GMT', 'UTC')]]), color: COL.gold, size: 1.5 }],
        { kind: 'geo', zoom: 5, height: '38vh', html: k.ui.h(label(p), tz) + k.ui.big(local, off), after: k.ui.kv([['Zone', tz], ['Offset', off.replace('GMT', 'UTC')], ['Date there', day]]) });
      return k.say(`${p.name} keeps ${off === 'GMT' ? 'UTC' : off.replace('GMT', 'UTC ').replace('+', 'plus ').replace('-', 'minus ')}, in the ${tz.split('/').pop().replace(/_/g, ' ')} zone. It's ${local} there now.`);
    },
  },
  {
    id: 'geo_country_of', name: 'Which country is a place in', desc: 'Finds the country and region a town or landmark is in.',
    re: /^(?:which|what) country is (?:the )?(.+?) in$|^(?:which|what) country (?:has|contains) (?:the )?(.+)$/,
    examples: ['which country is timbuktu in', 'what country is bruges in', 'which country has the atacama desert'],
    async run(m, k) {
      const p = await place(k, m[1] || m[2]);
      if (!p.country) throw new Error(`I found ${p.name} but not its country`);
      const c = await findCountry(k, p.country, true);
      await k.mapPoints('LOCATION · ' + p.name, [{ lat: p.lat, lon: p.lon, label: `${p.name} · ${p.country}`, info: pinInfo(k, p.name, [['Region', p.admin], ['Country', p.country]], c && flagUrl(c, 160)), color: COL.gold, size: 1.6 }],
        { kind: 'geo', zoom: 6, height: '42vh', html: k.ui.h(p.name, [p.admin, p.country].filter(Boolean).join(', ')) + k.ui.kv([['Country', p.country], ['Region', p.admin], ['Coordinates', `${p.lat.toFixed(3)}, ${p.lon.toFixed(3)}`]]), after: (c ? k.ui.img(flagUrl(c, 320), p.country) + k.ui.chips(['country profile of ' + nm(c).toLowerCase()]) : '') });
      return k.say(`${p.name} is in ${p.admin ? p.admin + ', ' : ''}${p.country}.`);
    },
  },
];
export default skills;
