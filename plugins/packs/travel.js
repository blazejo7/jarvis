// Travel: airports, flight and road distances, jet lag, plugs, tipping, emergency numbers, packing,
// best time to visit, and live London transport (TfL). Local tables plus keyless CORS APIs:
// api.tfl.gov.uk, router.project-osrm.org, Open-Meteo geocoder.
export const category = 'travel';
const enc = encodeURIComponent;
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/^the /, '').replace(/[^a-z0-9 '&-]/g, ' ').replace(/\s+/g, ' ').trim();
const listSay = a => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const RAD = Math.PI / 180;
const gc = (a, b) => { const dLat = (b.lat - a.lat) * RAD, dLon = (b.lon - a.lon) * RAD, h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2; return 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(h))) };
const hm = h => { const t = Math.round(h * 60); return Math.floor(t / 60) ? `${Math.floor(t / 60)}h ${String(t % 60).padStart(2, '0')}m` : `${t} min` };
const hmSay = h => { const t = Math.round(h * 4) / 4, H = Math.floor(t), M = Math.round((t - H) * 60); return H ? `${H} hour${H > 1 ? 's' : ''}${M ? ' ' + M + ' minutes' : ''}` : `${M || 15} minutes` };
const n0 = v => Math.round(v).toLocaleString('en-GB');
const TFL = 'https://api.tfl.gov.uk/';
// Map helpers: pin colours, escaped popup html, great-circle arc with unwrapped longitudes (no jump across the map).
const COL = { gold: '#ffd166', cyan: '#4dd0ff', green: '#7dffb0', red: '#ff6b6b', amber: '#ffb347', violet: '#c792ff' };
const pinInfo = (k, title, rows = [], img) => (img ? `<img src="${k.esc(img)}" alt="" style="width:56px;display:block;margin-bottom:4px">` : '') + `<b>${k.esc(title)}</b>` + rows.filter(r => r && r[1] != null && r[1] !== '').map(([a, b]) => `<br><small style="opacity:.7">${k.esc(a)}</small> ${k.esc(b)}`).join('');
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
// TfL line colours.
const LCOL = { bakerloo: '#b36305', central: '#e32017', circle: '#ffd300', district: '#00782a', 'hammersmith-city': '#f3a9bb', jubilee: '#a0a5a9', metropolitan: '#9b0056', northern: '#d0d0d0', piccadilly: '#3355dd', victoria: '#0098d4', 'waterloo-city': '#95cdba', elizabeth: '#6950a1', dlr: '#00a4a7', liberty: '#61686b', lioness: '#ffa600', mildmay: '#006fe6', suffragette: '#18a95d', weaver: '#9b0058', windrush: '#dc241f', 'london-overground': '#ee7c0e' };
const lcol = id => LCOL[String(id || '').toLowerCase().replace(/ & /g, '-').replace(/ line$/, '').replace(/ /g, '-')] || COL.cyan;
const sevCol = sev => sev >= 10 ? COL.green : sev >= 7 ? COL.amber : COL.red;

// ---------- Airports: code|name|city|country code|lat|lon ----------
const AP = `ATL|Hartsfield-Jackson|Atlanta|US|33.64|-84.43
DFW|Dallas/Fort Worth|Dallas|US|32.90|-97.04
DEN|Denver|Denver|US|39.86|-104.67
ORD|O'Hare|Chicago|US|41.98|-87.90
MDW|Midway|Chicago|US|41.79|-87.75
LAX|Los Angeles|Los Angeles|US|33.94|-118.41
JFK|John F. Kennedy|New York|US|40.64|-73.78
EWR|Newark Liberty|New York|US|40.69|-74.17
LGA|LaGuardia|New York|US|40.78|-73.87
LAS|Harry Reid|Las Vegas|US|36.08|-115.15
MCO|Orlando|Orlando|US|28.43|-81.31
MIA|Miami|Miami|US|25.80|-80.29
FLL|Fort Lauderdale-Hollywood|Fort Lauderdale|US|26.07|-80.15
CLT|Charlotte Douglas|Charlotte|US|35.21|-80.94
SEA|Seattle-Tacoma|Seattle|US|47.45|-122.31
PHX|Phoenix Sky Harbor|Phoenix|US|33.43|-112.01
SFO|San Francisco|San Francisco|US|37.62|-122.38
IAH|George Bush Intercontinental|Houston|US|29.99|-95.34
BOS|Logan|Boston|US|42.36|-71.01
MSP|Minneapolis-Saint Paul|Minneapolis|US|44.88|-93.22
DTW|Detroit Metropolitan|Detroit|US|42.21|-83.35
PHL|Philadelphia|Philadelphia|US|39.87|-75.24
SLC|Salt Lake City|Salt Lake City|US|40.79|-111.98
BWI|Baltimore/Washington|Baltimore|US|39.18|-76.67
IAD|Washington Dulles|Washington|US|38.95|-77.46
DCA|Reagan National|Washington|US|38.85|-77.04
SAN|San Diego|San Diego|US|32.73|-117.19
TPA|Tampa|Tampa|US|27.98|-82.53
HNL|Daniel K. Inouye|Honolulu|US|21.32|-157.92
AUS|Austin-Bergstrom|Austin|US|30.20|-97.67
BNA|Nashville|Nashville|US|36.12|-86.68
PDX|Portland|Portland|US|45.59|-122.60
MSY|Louis Armstrong|New Orleans|US|29.99|-90.26
ANC|Ted Stevens|Anchorage|US|61.17|-150.00
YYZ|Toronto Pearson|Toronto|CA|43.68|-79.63
YVR|Vancouver|Vancouver|CA|49.19|-123.18
YUL|Montreal-Trudeau|Montreal|CA|45.47|-73.74
YYC|Calgary|Calgary|CA|51.13|-114.01
MEX|Mexico City|Mexico City|MX|19.44|-99.07
CUN|Cancun|Cancun|MX|21.04|-86.87
GDL|Guadalajara|Guadalajara|MX|20.52|-103.31
GRU|Guarulhos|Sao Paulo|BR|-23.43|-46.47
GIG|Galeao|Rio de Janeiro|BR|-22.81|-43.25
BSB|Brasilia|Brasilia|BR|-15.87|-47.92
EZE|Ezeiza|Buenos Aires|AR|-34.82|-58.54
SCL|Arturo Merino Benitez|Santiago|CL|-33.39|-70.79
LIM|Jorge Chavez|Lima|PE|-12.02|-77.11
BOG|El Dorado|Bogota|CO|4.70|-74.15
PTY|Tocumen|Panama City|PA|9.07|-79.38
UIO|Mariscal Sucre|Quito|EC|-0.13|-78.36
HAV|Jose Marti|Havana|CU|22.99|-82.41
SJO|Juan Santamaria|San Jose|CR|9.99|-84.21
MBJ|Sangster|Montego Bay|JM|18.50|-77.91
PUJ|Punta Cana|Punta Cana|DO|18.57|-68.36
SJU|Luis Munoz Marin|San Juan|PR|18.44|-66.00
LHR|Heathrow|London|GB|51.47|-0.45
LGW|Gatwick|London|GB|51.15|-0.19
STN|Stansted|London|GB|51.89|0.24
LTN|Luton|London|GB|51.87|-0.37
LCY|London City|London|GB|51.50|0.05
MAN|Manchester|Manchester|GB|53.35|-2.27
EDI|Edinburgh|Edinburgh|GB|55.95|-3.37
BHX|Birmingham|Birmingham|GB|52.45|-1.74
GLA|Glasgow|Glasgow|GB|55.87|-4.43
BRS|Bristol|Bristol|GB|51.38|-2.72
DUB|Dublin|Dublin|IE|53.43|-6.25
CDG|Charles de Gaulle|Paris|FR|49.01|2.55
ORY|Orly|Paris|FR|48.72|2.38
NCE|Nice Cote d'Azur|Nice|FR|43.66|7.22
LYS|Lyon-Saint Exupery|Lyon|FR|45.73|5.08
MRS|Marseille Provence|Marseille|FR|43.44|5.22
AMS|Schiphol|Amsterdam|NL|52.31|4.76
FRA|Frankfurt|Frankfurt|DE|50.04|8.56
MUC|Munich|Munich|DE|48.35|11.79
BER|Berlin Brandenburg|Berlin|DE|52.37|13.50
DUS|Dusseldorf|Dusseldorf|DE|51.29|6.77
HAM|Hamburg|Hamburg|DE|53.63|9.99
MAD|Madrid-Barajas|Madrid|ES|40.49|-3.57
BCN|Barcelona-El Prat|Barcelona|ES|41.30|2.08
PMI|Palma de Mallorca|Palma|ES|39.55|2.74
AGP|Malaga-Costa del Sol|Malaga|ES|36.67|-4.50
ALC|Alicante-Elche|Alicante|ES|38.28|-0.56
TFS|Tenerife South|Tenerife|ES|28.04|-16.57
LPA|Gran Canaria|Las Palmas|ES|27.93|-15.39
IBZ|Ibiza|Ibiza|ES|38.87|1.37
LIS|Humberto Delgado|Lisbon|PT|38.77|-9.13
OPO|Francisco Sa Carneiro|Porto|PT|41.24|-8.68
FAO|Faro|Faro|PT|37.02|-7.97
FCO|Fiumicino|Rome|IT|41.80|12.25
MXP|Malpensa|Milan|IT|45.63|8.72
LIN|Linate|Milan|IT|45.45|9.28
BGY|Bergamo|Milan|IT|45.67|9.70
VCE|Marco Polo|Venice|IT|45.51|12.35
NAP|Naples|Naples|IT|40.89|14.29
FLR|Peretola|Florence|IT|43.81|11.20
PSA|Galileo Galilei|Pisa|IT|43.68|10.39
BLQ|Guglielmo Marconi|Bologna|IT|44.53|11.29
ZRH|Zurich|Zurich|CH|47.46|8.55
GVA|Geneva|Geneva|CH|46.24|6.11
VIE|Vienna|Vienna|AT|48.11|16.57
BRU|Brussels|Brussels|BE|50.90|4.48
CPH|Copenhagen|Copenhagen|DK|55.62|12.66
ARN|Arlanda|Stockholm|SE|59.65|17.92
OSL|Gardermoen|Oslo|NO|60.19|11.10
HEL|Helsinki-Vantaa|Helsinki|FI|60.32|24.96
KEF|Keflavik|Reykjavik|IS|63.98|-22.61
WAW|Chopin|Warsaw|PL|52.17|20.97
KRK|Krakow|Krakow|PL|50.08|19.78
PRG|Vaclav Havel|Prague|CZ|50.10|14.26
BUD|Ferenc Liszt|Budapest|HU|47.43|19.26
OTP|Henri Coanda|Bucharest|RO|44.57|26.08
SOF|Sofia|Sofia|BG|42.70|23.41
ATH|Athens|Athens|GR|37.94|23.94
HER|Heraklion|Crete|GR|35.34|25.18
IST|Istanbul|Istanbul|TR|41.26|28.74
SAW|Sabiha Gokcen|Istanbul|TR|40.90|29.31
AYT|Antalya|Antalya|TR|36.90|30.80
SVO|Sheremetyevo|Moscow|RU|55.97|37.41
BEG|Nikola Tesla|Belgrade|RS|44.82|20.29
ZAG|Zagreb|Zagreb|HR|45.74|16.07
DBV|Dubrovnik|Dubrovnik|HR|42.56|18.27
SPU|Split|Split|HR|43.54|16.30
LCA|Larnaca|Larnaca|CY|34.88|33.63
MLA|Malta|Valletta|MT|35.86|14.48
RIX|Riga|Riga|LV|56.92|23.97
VNO|Vilnius|Vilnius|LT|54.63|25.29
TLL|Tallinn|Tallinn|EE|59.41|24.83
LJU|Ljubljana|Ljubljana|SI|46.22|14.46
TBS|Tbilisi|Tbilisi|GE|41.67|44.95
GYD|Heydar Aliyev|Baku|AZ|40.47|50.05
DXB|Dubai International|Dubai|AE|25.25|55.36
AUH|Zayed International|Abu Dhabi|AE|24.43|54.65
DOH|Hamad|Doha|QA|25.27|51.61
RUH|King Khalid|Riyadh|SA|24.96|46.70
JED|King Abdulaziz|Jeddah|SA|21.68|39.16
TLV|Ben Gurion|Tel Aviv|IL|32.01|34.89
AMM|Queen Alia|Amman|JO|31.72|35.99
BAH|Bahrain|Manama|BH|26.27|50.63
MCT|Muscat|Muscat|OM|23.59|58.28
CAI|Cairo|Cairo|EG|30.12|31.41
CMN|Mohammed V|Casablanca|MA|33.37|-7.59
RAK|Menara|Marrakesh|MA|31.61|-8.04
JNB|O. R. Tambo|Johannesburg|ZA|-26.14|28.25
CPT|Cape Town|Cape Town|ZA|-33.97|18.60
NBO|Jomo Kenyatta|Nairobi|KE|-1.32|36.93
ADD|Bole|Addis Ababa|ET|8.98|38.80
LOS|Murtala Muhammed|Lagos|NG|6.58|3.32
ACC|Kotoka|Accra|GH|5.61|-0.17
DAR|Julius Nyerere|Dar es Salaam|TZ|-6.88|39.20
ZNZ|Abeid Amani Karume|Zanzibar|TZ|-6.22|39.22
MRU|Sir Seewoosagur Ramgoolam|Mauritius|MU|-20.43|57.68
SEZ|Seychelles|Mahe|SC|-4.67|55.52
DEL|Indira Gandhi|Delhi|IN|28.56|77.10
BOM|Chhatrapati Shivaji Maharaj|Mumbai|IN|19.09|72.87
BLR|Kempegowda|Bangalore|IN|13.20|77.71
MAA|Chennai|Chennai|IN|12.99|80.17
HYD|Rajiv Gandhi|Hyderabad|IN|17.24|78.43
CCU|Netaji Subhas Chandra Bose|Kolkata|IN|22.65|88.45
GOI|Dabolim|Goa|IN|15.38|73.83
CMB|Bandaranaike|Colombo|LK|7.18|79.88
MLE|Velana|Male|MV|4.19|73.53
KTM|Tribhuvan|Kathmandu|NP|27.70|85.36
DAC|Hazrat Shahjalal|Dhaka|BD|23.84|90.40
KHI|Jinnah|Karachi|PK|24.91|67.16
BKK|Suvarnabhumi|Bangkok|TH|13.69|100.75
DMK|Don Mueang|Bangkok|TH|13.91|100.61
HKT|Phuket|Phuket|TH|8.11|98.31
CNX|Chiang Mai|Chiang Mai|TH|18.77|98.96
USM|Samui|Koh Samui|TH|9.55|100.06
SIN|Changi|Singapore|SG|1.36|103.99
KUL|Kuala Lumpur|Kuala Lumpur|MY|2.75|101.71
CGK|Soekarno-Hatta|Jakarta|ID|-6.13|106.66
DPS|Ngurah Rai|Bali|ID|-8.75|115.17
MNL|Ninoy Aquino|Manila|PH|14.51|121.02
CEB|Mactan-Cebu|Cebu|PH|10.31|123.98
SGN|Tan Son Nhat|Ho Chi Minh City|VN|10.82|106.66
HAN|Noi Bai|Hanoi|VN|21.22|105.81
DAD|Da Nang|Da Nang|VN|16.04|108.20
RGN|Yangon|Yangon|MM|16.91|96.13
HKG|Hong Kong|Hong Kong|HK|22.31|113.91
MFM|Macau|Macau|MO|22.15|113.59
TPE|Taoyuan|Taipei|TW|25.08|121.23
PEK|Beijing Capital|Beijing|CN|40.08|116.58
PKX|Beijing Daxing|Beijing|CN|39.51|116.41
PVG|Pudong|Shanghai|CN|31.14|121.81
SHA|Hongqiao|Shanghai|CN|31.20|121.34
CAN|Baiyun|Guangzhou|CN|23.39|113.30
SZX|Bao'an|Shenzhen|CN|22.64|113.81
CTU|Shuangliu|Chengdu|CN|30.58|103.95
CKG|Jiangbei|Chongqing|CN|29.72|106.64
XIY|Xianyang|Xi'an|CN|34.45|108.75
HND|Haneda|Tokyo|JP|35.55|139.78
NRT|Narita|Tokyo|JP|35.77|140.39
KIX|Kansai|Osaka|JP|34.43|135.24
CTS|New Chitose|Sapporo|JP|42.78|141.69
FUK|Fukuoka|Fukuoka|JP|33.59|130.45
OKA|Naha|Okinawa|JP|26.20|127.65
ICN|Incheon|Seoul|KR|37.46|126.44
GMP|Gimpo|Seoul|KR|37.56|126.79
PUS|Gimhae|Busan|KR|35.18|128.94
CJU|Jeju|Jeju|KR|33.51|126.49
SYD|Kingsford Smith|Sydney|AU|-33.95|151.18
MEL|Tullamarine|Melbourne|AU|-37.67|144.84
BNE|Brisbane|Brisbane|AU|-27.38|153.12
PER|Perth|Perth|AU|-31.94|115.97
ADL|Adelaide|Adelaide|AU|-34.95|138.53
OOL|Gold Coast|Gold Coast|AU|-28.16|153.50
CNS|Cairns|Cairns|AU|-16.88|145.75
AKL|Auckland|Auckland|NZ|-37.01|174.79
CHC|Christchurch|Christchurch|NZ|-43.49|172.53
WLG|Wellington|Wellington|NZ|-41.33|174.81
ZQN|Queenstown|Queenstown|NZ|-45.02|168.74
NAN|Nadi|Nadi|FJ|-17.76|177.44
PPT|Faa'a|Papeete|PF|-17.55|-149.61
ALA|Almaty|Almaty|KZ|43.35|77.04
TAS|Islam Karimov|Tashkent|UZ|41.26|69.28`.split('\n').map(l => { const [code, name, city, cc, lat, lon] = l.split('|'); return { code, name, city, cc, lat: +lat, lon: +lon } });
const CITY_ALIAS = { nyc: 'new york', 'new york city': 'new york', la: 'los angeles', sf: 'san francisco', 'san fran': 'san francisco', vegas: 'las vegas', rio: 'rio de janeiro', 'sao paulo': 'sao paulo', bombay: 'mumbai', calcutta: 'kolkata', saigon: 'ho chi minh city', peking: 'beijing', bengaluru: 'bangalore', reykjavík: 'reykjavik', marrakech: 'marrakesh' };
const apCode = q => { q = norm(q).replace(/ (?:international )?airport$/, ''); return q.length === 3 && AP.find(a => a.code.toLowerCase() === q) };
function airportsFor(q) {
  const c = apCode(q); if (c) return [c];
  let n = norm(q).replace(/ (?:international )?airports?$/, '').replace(/^(?:the )/, ''); n = CITY_ALIAS[n] || n;
  const byCity = AP.filter(a => norm(a.city) === n); if (byCity.length) return byCity;
  return AP.filter(a => n.length > 3 && (norm(a.name).includes(n) || norm(a.name + ' ' + a.city).includes(n)));
}
// A trip endpoint: an airport code, a city with an airport, or any geocodable place.
async function endpoint(k, q) {
  const a = airportsFor(q)[0];
  if (a) return { lat: a.lat, lon: a.lon, name: a.city, code: a.code, ap: a };
  const g = await k.geocode(q);
  return { lat: g.lat, lon: g.lon, name: g.name, tz: g.tz };
}
const CC_NAME = { US: 'United States', CA: 'Canada', MX: 'Mexico', BR: 'Brazil', AR: 'Argentina', CL: 'Chile', PE: 'Peru', CO: 'Colombia', PA: 'Panama', EC: 'Ecuador', CU: 'Cuba', CR: 'Costa Rica', JM: 'Jamaica', DO: 'Dominican Republic', PR: 'Puerto Rico', GB: 'United Kingdom', IE: 'Ireland', FR: 'France', NL: 'Netherlands', DE: 'Germany', ES: 'Spain', PT: 'Portugal', IT: 'Italy', CH: 'Switzerland', AT: 'Austria', BE: 'Belgium', DK: 'Denmark', SE: 'Sweden', NO: 'Norway', FI: 'Finland', IS: 'Iceland', PL: 'Poland', CZ: 'Czechia', HU: 'Hungary', RO: 'Romania', BG: 'Bulgaria', GR: 'Greece', TR: 'Türkiye', RU: 'Russia', RS: 'Serbia', HR: 'Croatia', CY: 'Cyprus', MT: 'Malta', LV: 'Latvia', LT: 'Lithuania', EE: 'Estonia', SI: 'Slovenia', GE: 'Georgia', AZ: 'Azerbaijan', AE: 'United Arab Emirates', QA: 'Qatar', SA: 'Saudi Arabia', IL: 'Israel', JO: 'Jordan', BH: 'Bahrain', OM: 'Oman', EG: 'Egypt', MA: 'Morocco', ZA: 'South Africa', KE: 'Kenya', ET: 'Ethiopia', NG: 'Nigeria', GH: 'Ghana', TZ: 'Tanzania', MU: 'Mauritius', SC: 'Seychelles', IN: 'India', LK: 'Sri Lanka', MV: 'Maldives', NP: 'Nepal', BD: 'Bangladesh', PK: 'Pakistan', TH: 'Thailand', SG: 'Singapore', MY: 'Malaysia', ID: 'Indonesia', PH: 'Philippines', VN: 'Vietnam', MM: 'Myanmar', HK: 'Hong Kong', MO: 'Macau', TW: 'Taiwan', CN: 'China', JP: 'Japan', KR: 'South Korea', AU: 'Australia', NZ: 'New Zealand', FJ: 'Fiji', PF: 'French Polynesia', KZ: 'Kazakhstan', UZ: 'Uzbekistan' };

// ---------- Country travel facts: cc|name|plugs|volts|hz|tipping|emergency|tap water ----------
const TC = `US|United States|A, B|120|60|15 to 20 percent in restaurants and for taxis, a dollar or two per drink and per bag|911|safe
CA|Canada|A, B|120|60|15 to 20 percent in restaurants, 10 to 15 percent for taxis|911|safe
MX|Mexico|A, B|127|60|10 to 15 percent in restaurants; tip baggers and guides in pesos|911|not safe, drink bottled
BR|Brazil|C, N|127 / 220|60|10 percent service is usually on the bill already|190 police · 192 ambulance · 193 fire|not safe, drink filtered or bottled
AR|Argentina|C, I|220|50|10 percent in restaurants, in cash|911 police · 107 ambulance · 100 fire|safe in most cities
CL|Chile|C, L|220|50|10 percent, usually suggested on the bill|133 police · 131 ambulance · 132 fire|mostly safe
PE|Peru|A, C|220|60|10 percent in restaurants|105 police · 106 ambulance · 116 fire|not safe, drink bottled
CO|Colombia|A, B|110|60|10 percent, often added as "propina voluntaria"|123|safe in Bogota and Medellin, bottled elsewhere
CR|Costa Rica|A, B|120|60|10 percent service is included by law; extra is optional|911|mostly safe
CU|Cuba|A, B, C, L|110 / 220|60|10 percent, in cash, much appreciated|106 police · 104 ambulance · 105 fire|not safe, drink bottled
JM|Jamaica|A, B|110|50|10 to 15 percent unless service is included|119 police · 110 ambulance and fire|mostly safe in resorts
DO|Dominican Republic|A, B|120|60|10 percent is added; another 10 percent for good service|911|not safe, drink bottled
PA|Panama|A, B|120|60|10 percent|911|safe in Panama City
EC|Ecuador|A, B|120|60|10 percent service is often included|911|not safe, drink bottled
UY|Uruguay|C, F, I, L|220|50|10 percent|911|safe
GB|United Kingdom|G|230|50|10 to 12.5 percent in restaurants if no service charge; round up taxis|999 or 112|safe
IE|Ireland|G|230|50|10 to 15 percent in restaurants|112 or 999|safe
FR|France|C, E|230|50|service is included; round up or leave a few euros|112 · 15 ambulance · 17 police · 18 fire|safe
DE|Germany|C, F|230|50|round up or add 5 to 10 percent, said aloud when paying|112 · 110 police|safe
NL|Netherlands|C, F|230|50|round up, or 5 to 10 percent for good service|112|safe
BE|Belgium|C, E|230|50|service included; round up|112|safe
LU|Luxembourg|C, F|230|50|service included; round up|112|safe
ES|Spain|C, F|230|50|optional; round up or leave 5 to 10 percent|112|safe
PT|Portugal|C, F|230|50|5 to 10 percent in restaurants|112|safe
IT|Italy|C, F, L|230|50|a cover charge is common; round up or leave a euro or two|112|safe
CH|Switzerland|C, J|230|50|service included; round up|112 · 117 police · 144 ambulance|safe, excellent
AT|Austria|C, F|230|50|round up 5 to 10 percent|112|safe
DK|Denmark|C, E, F, K|230|50|service included; tipping optional|112|safe
SE|Sweden|C, F|230|50|service included; round up for good service|112|safe
NO|Norway|C, F|230|50|service included; round up optional|112|safe
FI|Finland|C, F|230|50|not expected|112|safe
IS|Iceland|C, F|230|50|not expected; service is included|112|safe, excellent
PL|Poland|C, E|230|50|10 percent in restaurants|112|safe
CZ|Czechia|C, E|230|50|10 percent, round up in pubs|112|safe
SK|Slovakia|C, E|230|50|5 to 10 percent|112|safe
HU|Hungary|C, F|230|50|10 to 15 percent unless service is on the bill|112|safe
RO|Romania|C, F|230|50|10 percent|112|safe in cities
BG|Bulgaria|C, F|230|50|10 percent|112|mostly safe
GR|Greece|C, F|230|50|5 to 10 percent, or round up|112|safe on the mainland, bottled on many islands
TR|Türkiye|C, F|230|50|5 to 10 percent in restaurants|112|bottled water is recommended
CY|Cyprus|G|230|50|10 percent if service is not included|112|safe
MT|Malta|G|230|50|5 to 10 percent|112|safe but most drink bottled
HR|Croatia|C, F|230|50|10 percent for good service|112|safe
SI|Slovenia|C, F|230|50|round up or 10 percent|112|safe
RS|Serbia|C, F|230|50|10 percent|192 police · 194 ambulance · 193 fire|safe in cities
AL|Albania|C, F|230|50|10 percent|112|not safe, drink bottled
ME|Montenegro|C, F|230|50|10 percent|112|mostly safe
EE|Estonia|C, F|230|50|5 to 10 percent|112|safe
LV|Latvia|C, F|230|50|10 percent|112|safe
LT|Lithuania|C, F|230|50|5 to 10 percent|112|safe
UA|Ukraine|C, F|230|50|10 percent|112|not safe, drink bottled
RU|Russia|C, F|230|50|10 percent|112|not safe, drink bottled
GE|Georgia|C, F|220|50|10 percent, often added|112|mostly safe in Tbilisi
MA|Morocco|C, E|220|50|10 percent in restaurants, small change for services|19 police · 15 ambulance and fire|not safe, drink bottled
TN|Tunisia|C, E|230|50|10 percent|197 police · 190 ambulance · 198 fire|not safe, drink bottled
EG|Egypt|C, F|220|50|10 to 15 percent, plus small tips for most services|122 police · 123 ambulance · 180 fire|not safe, drink bottled
ZA|South Africa|C, D, M, N|230|50|10 to 15 percent; tip car guards and petrol attendants|10111 police · 10177 ambulance · 112 from mobiles|safe in major cities
KE|Kenya|G|240|50|10 percent; tip safari guides separately|999 or 112|not safe, drink bottled
TZ|Tanzania|D, G|230|50|10 percent; tip safari guides separately|112|not safe, drink bottled
NG|Nigeria|D, G|230|50|10 percent|112|not safe, drink bottled
GH|Ghana|D, G|230|50|10 percent|191 police · 193 ambulance · 192 fire|not safe, drink bottled
ET|Ethiopia|C, E, F, L|220|50|10 percent|991 police · 907 ambulance|not safe, drink bottled
MU|Mauritius|C, G|230|50|10 percent|999 police · 114 ambulance|safe in most areas, bottled is common
SC|Seychelles|G|240|50|service is usually included|999|mostly safe
AE|United Arab Emirates|G|230|50|10 to 15 percent where service is not included|999 police · 998 ambulance · 997 fire|safe, though most drink bottled
QA|Qatar|D, G|240|50|10 percent|999|safe, though most drink bottled
SA|Saudi Arabia|G|230|60|10 percent|911|safe, though most drink bottled
OM|Oman|G|240|50|10 percent|9999|safe, though most drink bottled
IL|Israel|C, H|230|50|12 to 15 percent|100 police · 101 ambulance · 102 fire|safe
JO|Jordan|B, C, D, F, G, J|230|50|10 percent|911|not safe, drink bottled
IN|India|C, D, M|230|50|10 percent in restaurants unless service is charged|112|not safe, drink bottled
LK|Sri Lanka|D, G, M|230|50|10 percent|119 police · 1990 ambulance|not safe, drink bottled
MV|Maldives|C, D, G, J, K, L|230|50|10 percent service is added; extra for staff is welcome|119 police · 102 ambulance|drink bottled or desalinated
NP|Nepal|C, D, M|230|50|10 percent; tip trekking guides and porters|100 police · 102 ambulance|not safe, drink purified
PK|Pakistan|C, D|230|50|10 percent|15 police · 1122 ambulance|not safe, drink bottled
BD|Bangladesh|C, D, G, K|220|50|5 to 10 percent|999|not safe, drink bottled
TH|Thailand|A, B, C, O|230|50|round up; 10 percent in restaurants is generous|191 police · 1669 ambulance · 1155 tourist police|not safe, drink bottled
VN|Vietnam|A, C, D|220|50|5 to 10 percent in tourist areas|113 police · 115 ambulance · 114 fire|not safe, drink bottled
KH|Cambodia|A, C, G|230|50|a dollar or two, or 10 percent|117 police · 119 ambulance · 118 fire|not safe, drink bottled
LA|Laos|A, B, C, E, F|230|50|small tips are appreciated|191 police · 195 ambulance|not safe, drink bottled
MM|Myanmar|C, D, F, G|230|50|small tips are appreciated|199|not safe, drink bottled
MY|Malaysia|G|240|50|10 percent service charge is often added|999|boil or drink bottled
SG|Singapore|G|230|50|not expected; 10 percent service is on bills|999 police · 995 ambulance and fire|safe
ID|Indonesia|C, F|230|50|5 to 10 percent|112 · 110 police · 118 ambulance|not safe, drink bottled
PH|Philippines|A, B, C|220|60|10 percent|911|not safe, drink bottled
CN|China|A, C, I|220|50|not customary|110 police · 120 ambulance · 119 fire|not safe, drink boiled or bottled
HK|Hong Kong|G|220|50|10 percent service charge is usually added|999|meets standards, but most boil it
TW|Taiwan|A, B|110|60|not expected; service is often added|110 police · 119 ambulance and fire|boil before drinking
JP|Japan|A, B|100|50 / 60|never tip; it can cause offence|110 police · 119 ambulance and fire|safe
KR|South Korea|C, F|220|60|not expected|112 police · 119 ambulance and fire|safe, though locals drink filtered
AU|Australia|I|230|50|not expected; 10 percent for great service|000, or 112 from mobiles|safe
NZ|New Zealand|I|230|50|not expected|111|safe
FJ|Fiji|I|240|50|not expected|911 · 917 police|drink bottled outside resorts
KZ|Kazakhstan|C, F|220|50|10 percent|112|not safe, drink bottled`.split('\n').map(l => { const [cc, name, plugs, v, hz, tip, sos, water] = l.split('|'); return { cc, name, plugs, v, hz, tip, sos, water } });
const C_ALIAS = { usa: 'US', us: 'US', america: 'US', 'united states of america': 'US', 'the states': 'US', uk: 'GB', britain: 'GB', 'great britain': 'GB', england: 'GB', scotland: 'GB', wales: 'GB', 'northern ireland': 'GB', london: 'GB', holland: 'NL', 'czech republic': 'CZ', turkey: 'TR', turkiye: 'TR', uae: 'AE', dubai: 'AE', 'abu dhabi': 'AE', korea: 'KR', bali: 'ID', burma: 'MM', 'hong kong': 'HK', paris: 'FR', rome: 'IT', tokyo: 'JP', bangkok: 'TH', phuket: 'TH', 'new york': 'US', tenerife: 'ES', mallorca: 'ES', majorca: 'ES', ibiza: 'ES', crete: 'GR', zanzibar: 'TZ' };
const LEFT = new Set('GB IE MT CY IN PK BD LK NP BT MV JP TH MY SG BN ID TL PG AU NZ FJ WS TO SB KI NR TV ZA ZW ZM MW MZ TZ KE UG BW NA LS SZ MU SC JM BS BB TT GY SR AG DM GD KN LC VC MO HK IM JE GG VG VI KY BM FK MS AI TC SH CK NU NF CX CC PN'.split(' '));
function tcountry(q) {
  const n = norm(q), cc = C_ALIAS[n];
  return TC.find(c => c.cc === cc) || TC.find(c => norm(c.name) === n) || TC.find(c => n.length > 3 && norm(c.name).startsWith(n));
}
const needCountry = q => { const c = tcountry(q); if (!c) throw new Error(`I don't have travel notes for ${q} yet`); return c };
const the = n => /^(United|Netherlands|Philippines|Maldives|Seychelles|Dominican|Czech|Bahamas)/.test(n) ? 'the ' + n : n;
const flag = cc => `https://flagcdn.com/w160/${cc.toLowerCase()}.png`;
const PLUG_INFO = { A: 'two flat pins', B: 'two flat pins plus earth', C: 'two round pins (Europlug)', D: 'three large round pins', E: 'two round pins, earth pin in socket', F: 'Schuko, two round pins with side clips', G: 'three rectangular pins (British)', H: 'three pins in a V', I: 'two angled flat pins plus earth', J: 'Swiss three round pins', K: 'Danish three pins', L: 'Italian three round pins in a row', M: 'large three round pins', N: 'Brazilian three round pins', O: 'Thai three round pins' };

const SPEED = `GB|United Kingdom|30 mph (48 km/h)|60 mph (97 km/h) on single carriageways, 70 mph on dual|70 mph (113 km/h)|mph
IE|Ireland|50 km/h|80 km/h regional, 100 km/h national roads|120 km/h|kmh
FR|France|50 km/h|80 km/h, 90 on some roads|130 km/h, 110 in rain|kmh
DE|Germany|50 km/h|100 km/h|no general limit, 130 km/h advised|kmh
NL|Netherlands|50 km/h|80 km/h|100 km/h by day, up to 130 at night|kmh
BE|Belgium|50 km/h, 30 in Brussels|70 to 90 km/h|120 km/h|kmh
ES|Spain|50 km/h, 30 on single-lane streets|90 km/h|120 km/h|kmh
PT|Portugal|50 km/h|90 km/h|120 km/h|kmh
IT|Italy|50 km/h|90 km/h|130 km/h, 110 in rain|kmh
CH|Switzerland|50 km/h|80 km/h|120 km/h|kmh
AT|Austria|50 km/h|100 km/h|130 km/h|kmh
DK|Denmark|50 km/h|80 km/h|130 km/h|kmh
SE|Sweden|50 km/h|70 to 90 km/h|110 to 120 km/h|kmh
NO|Norway|50 km/h|80 km/h|90 to 110 km/h|kmh
FI|Finland|50 km/h|80 km/h|120 km/h in summer, 100 in winter|kmh
IS|Iceland|50 km/h|80 km/h on gravel, 90 on paved|90 km/h|kmh
PL|Poland|50 km/h|90 km/h|140 km/h|kmh
CZ|Czechia|50 km/h|90 km/h|130 km/h|kmh
HU|Hungary|50 km/h|90 km/h|130 km/h|kmh
GR|Greece|50 km/h|90 km/h|130 km/h|kmh
HR|Croatia|50 km/h|90 km/h|130 km/h|kmh
TR|Türkiye|50 km/h|90 km/h|120 km/h, 140 on some motorways|kmh
US|United States|25 to 35 mph|55 to 65 mph|65 to 85 mph, set by each state|mph
CA|Canada|50 km/h|80 km/h|100 to 110 km/h|kmh
MX|Mexico|40 to 60 km/h|80 to 90 km/h|110 km/h|kmh
AU|Australia|50 km/h|100 km/h|110 km/h, 130 in parts of the Northern Territory|kmh
NZ|New Zealand|50 km/h|100 km/h|100 to 110 km/h|kmh
JP|Japan|40 to 60 km/h|60 km/h|100 to 120 km/h|kmh
TH|Thailand|80 km/h|90 km/h|120 km/h|kmh
ZA|South Africa|60 km/h|100 km/h|120 km/h|kmh
AE|United Arab Emirates|60 to 80 km/h|100 km/h|120 to 140 km/h|kmh`.split('\n').map(l => { const [cc, name, town, rural, motorway, unit] = l.split('|'); return { cc, name, town, rural, motorway, unit } });
// ---------- Best time to visit: key|name|best months|why|avoid ----------
const BT = `japan|Japan|late March to May, and October to November|cherry blossom in spring and fiery maples in autumn, with mild weather|the humid rainy season in June and the August heat
thailand|Thailand|November to February|the cool, dry season with sunny beaches|April's heat and the September to October monsoon peak
bali|Bali|April to October|the dry season with calm seas|the wettest months, December to February
iceland|Iceland|June to August for midnight sun, or September to March for the northern lights|long days for road trips, or dark skies for auroras|nothing really; just pack for weather
italy|Italy|April to June and September to October|warm days without the summer crowds|August, when it is hot, packed and many locals are on holiday
rome|Rome|April to May and late September to October|pleasant warmth for walking the ruins|the sweltering August heat
paris|Paris|April to June and September to October|blossoms or golden light, and lively café terraces|August, when many locals close up shop
london|London|May to September|long days and park weather|the short, grey days of January and February
new york|New York|April to June and September to early November|comfortable temperatures and autumn colours|humid July and August, and the icy depths of January
spain|Spain|April to June and September to October|warm and sunny without the inland furnace|July and August in Seville and Madrid
barcelona|Barcelona|May to June and September|beach weather with fewer crowds|August crowds
portugal|Portugal|April to June and September to October|warm, bright and uncrowded|peak August on the Algarve
lisbon|Lisbon|March to May and September to October|mild sunshine for the hills|the hottest weeks of August
greece|Greece|May to June and September to early October|warm seas with fewer ferries packed|the meltemi winds and crowds of August
santorini|Santorini|May to June and September to October|warm sea and gentler sunsets crowds|cruise-ship crowds in July and August
croatia|Croatia|May to June and September|warm Adriatic and quieter old towns|peak August in Dubrovnik and Split
turkey|Türkiye|April to May and September to November|mild weather for Istanbul and Cappadocia|the scorching summer inland
egypt|Egypt|October to April|cooler days for temples and pyramids|the blazing summer months
morocco|Morocco|March to May and September to November|warm days, cool nights, desert trips in comfort|high summer inland
marrakesh|Marrakesh|March to May and October to November|comfortable for the souks|July and August, often above 40 degrees
dubai|Dubai|November to March|sunny and warm, perfect for beaches and outdoor dining|June to September, extremely hot
maldives|the Maldives|November to April|the dry north-east monsoon with clear water|the wetter south-west monsoon, May to October
sri lanka|Sri Lanka|December to March for the south and west, April to September for the east coast|two monsoons mean somewhere is always dry|the west coast in May and June
india|India|October to March|cooler, dry weather across most of the country|the June to September monsoon and the pre-monsoon heat
nepal|Nepal|October to November and March to April|clear mountain views for trekking|the monsoon, June to September
vietnam|Vietnam|February to April and August to October|it varies by region; spring suits the whole country|typhoon season on the central coast, October to November
cambodia|Cambodia|November to March|cool and dry for Angkor Wat|the hot April and the wet season
singapore|Singapore|February to April|slightly drier and sunnier|November to January, the wettest months
hong kong|Hong Kong|October to December|clear skies and comfortable temperatures|humid summer with typhoon risk
china|China|April to May and September to October|mild weather for the Great Wall and cities|Golden Week in early October and the Lunar New Year travel rush
south korea|South Korea|April to May and September to November|cherry blossoms or autumn foliage|the monsoon in July and freezing January
australia|Australia|September to November and March to May|pleasant across most regions|the far north's wet season, November to April
sydney|Sydney|September to November and March to May|warm and sunny, ideal for the harbour|the busy school holidays over Christmas
new zealand|New Zealand|December to March for summer, June to August for skiing|long days for hiking or snow on the Southern Alps|nothing really; weather changes fast
fiji|Fiji|May to October|the dry, cooler season|the cyclone season, November to April
south africa|South Africa|May to September for safaris, November to March for Cape Town|dry bush for game viewing, or summer on the Cape|winter rain in Cape Town
kenya|Kenya|July to October|the Great Migration in the Masai Mara|the long rains of April and May
tanzania|Tanzania|June to October|dry season safaris and the migration in the north|the long rains, March to May
mauritius|Mauritius|May to December|dry and warm with lower humidity|cyclone risk, January to March
mexico|Mexico|December to April|dry season with sunny coasts|hurricane season on the Caribbean side, August to October
cancun|Cancún|December to April|sunny, dry beach weather|hurricane season, especially September and October
peru|Peru|May to September|the dry season for Machu Picchu and the Andes|February, when the Inca Trail is closed
brazil|Brazil|December to March for beaches, May to September for the Amazon and Pantanal|summer sun or wildlife in the dry season|Carnival prices if you are not there for Carnival
argentina|Argentina|October to April|spring and summer for Buenos Aires and Patagonia|Patagonian winter, June to August
costa rica|Costa Rica|December to April|the dry season for beaches and rainforests|the wettest months, September and October
cuba|Cuba|November to April|dry and warm|hurricane season, August to October
canada|Canada|June to September, or December to March for skiing|summer lakes and Rockies, or winter sports|the muddy shoulder season in April
california|California|April to October|sunshine statewide|wildfire smoke can affect late summer
hawaii|Hawaii|April to May and September to October|good weather and lower prices|the busy Christmas and summer holidays
norway|Norway|June to August for fjords, or late September to March for the northern lights|midnight sun or auroras|the dark, wet November
switzerland|Switzerland|June to September for hiking, December to March for skiing|alpine meadows or deep snow|the drizzly shoulder seasons
amsterdam|Amsterdam|April to May and September|tulips in spring, calmer canals in early autumn|the very busy King's Day weekend unless you want the party
prague|Prague|April to May and September to October|mild weather for the Old Town|the crowds of July and August
scotland|Scotland|May to September|long days for the Highlands|the midges of July and August on the west coast
ireland|Ireland|May to September|longest days and the mildest weather|short, wet winter days`.split('\n').map(l => { const [key, name, when, why, avoid] = l.split('|'); return { key, name, when, why, avoid } });

// ---------- Packing lists ----------
const ESS = ['Passport and visas', 'Tickets and booking confirmations', 'Travel insurance details', 'Bank cards and some local cash', 'Phone and charger', 'Plug adapter', 'Medication and prescriptions', 'Toiletries', 'Underwear and socks', 'Sleepwear'];
const PACK = {
  beach: ['Swimwear (two sets)', 'Sun cream SPF 30+', 'After-sun', 'Sunglasses', 'Sun hat', 'Flip-flops or sandals', 'Beach towel or sarong', 'Light cotton clothes', 'Insect repellent', 'Reusable water bottle', 'Waterproof phone pouch', 'A good book'],
  ski: ['Ski jacket and trousers', 'Thermal base layers', 'Fleece mid-layer', 'Ski socks', 'Gloves and liner gloves', 'Goggles', 'Helmet', 'Neck warmer and hat', 'Lip balm with SPF', 'High-SPF sun cream', 'Hand warmers', 'Après-ski boots'],
  business: ['Suits or smart outfits', 'Shirts or blouses', 'Formal shoes', 'Belt and ties', 'Laptop and charger', 'Business cards', 'Notebook and pen', 'Presentation on a USB stick', 'Portable battery', 'Noise-cancelling headphones', 'Garment bag', 'Smart-casual evening outfit'],
  camping: ['Tent, poles and pegs', 'Sleeping bag', 'Sleeping mat', 'Head torch and spare batteries', 'Camping stove and fuel', 'Lighter or matches', 'Cookware and utensils', 'Water filter or tablets', 'First aid kit', 'Waterproof jacket', 'Warm layers', 'Bin bags', 'Multi-tool'],
  hiking: ['Broken-in walking boots', 'Hiking socks', 'Waterproof jacket and trousers', 'Daypack', 'Map, compass or offline maps', 'Water bottle or bladder', 'Snacks and lunch', 'First aid kit and blister plasters', 'Sun cream and hat', 'Warm layer', 'Head torch', 'Whistle'],
  city: ['Comfortable walking shoes', 'Day bag', 'Smart outfit for dinner', 'Light layers', 'Compact umbrella', 'Portable battery', 'Offline maps downloaded', 'Reusable water bottle', 'Guidebook or saved list of sights'],
  winter: ['Warm coat', 'Thermal layers', 'Jumpers', 'Hat, scarf and gloves', 'Waterproof boots', 'Wool socks', 'Lip balm', 'Moisturiser', 'Hand warmers'],
  backpacking: ['Backpack with rain cover', 'Packing cubes', 'Quick-dry towel', 'Padlock', 'Microfibre clothes', 'Flip-flops for showers', 'Earplugs and eye mask', 'Universal adapter', 'Copies of documents', 'Water purification', 'First aid kit', 'Laundry bag', 'Head torch'],
  family: ['Nappies and wipes', 'Baby food and snacks', 'Bottles and formula', 'Spare clothes for each child', 'Favourite toys and comforter', 'Tablet with downloaded shows', 'Child-safe sun cream', 'Calpol or children\'s medicine', 'Pushchair or carrier', 'Car seat if hiring a car', 'Wet bags', 'Plasters'],
  festival: ['Tent and sleeping bag', 'Wellies', 'Rain poncho', 'Wet wipes', 'Hand sanitiser', 'Toilet roll', 'Portable battery', 'Earplugs', 'Bum bag', 'Sun cream and hat', 'Head torch', 'Camping chair', 'Glitter'],
  cruise: ['Formal-night outfit', 'Swimwear', 'Light layers for evenings at sea', 'Seasickness remedies', 'Lanyard for cruise card', 'Day bag for excursions', 'Sun cream', 'Binoculars', 'Reusable water bottle'],
};
const PACK_KEYS = [[/beach|sun|island|tropical|summer|seaside|caribbean|resort/, 'beach'], [/ski|snowboard|slope/, 'ski'], [/business|work|conference|meeting/, 'business'], [/camp/, 'camping'], [/hik|trek|walking/, 'hiking'], [/city|weekend|short break|city break/, 'city'], [/winter|cold|snow|arctic|christmas market/, 'winter'], [/backpack|gap year|interrail/, 'backpacking'], [/baby|kids|child|family|toddler/, 'family'], [/festival|glastonbury/, 'festival'], [/cruise/, 'cruise']];

// ---------- Cabin bag allowances (free personal item / cabin bag, cm and kg) ----------
const BAGS = `ryanair|Ryanair|40 x 30 x 20 cm under the seat, free|55 x 40 x 20 cm, 10 kg, with Priority or a paid seat bundle
easyjet|easyJet|45 x 36 x 20 cm under the seat, free|56 x 45 x 25 cm, 15 kg, with Up Front, Extra Legroom or Plus
wizz air|Wizz Air|40 x 30 x 20 cm, free|55 x 40 x 23 cm, 10 kg, with Wizz Priority
jet2|Jet2|personal item included with a hold bag only; check your booking|56 x 45 x 25 cm, 10 kg, included
british airways|British Airways|40 x 30 x 15 cm handbag or laptop bag|56 x 45 x 25 cm, 23 kg, included
virgin atlantic|Virgin Atlantic|personal item that fits under the seat|56 x 36 x 23 cm, 10 kg (Economy Light and Classic)
lufthansa|Lufthansa|40 x 30 x 10 cm|55 x 40 x 23 cm, 8 kg, included except on Economy Light short-haul
air france|Air France|40 x 30 x 15 cm|55 x 35 x 25 cm, 12 kg combined, included
klm|KLM|40 x 30 x 15 cm|55 x 35 x 25 cm, 12 kg combined, included
emirates|Emirates|small bag such as a laptop case|55 x 38 x 20 cm, 7 kg in Economy
qatar airways|Qatar Airways|small personal item|50 x 37 x 25 cm, 7 kg in Economy
etihad|Etihad|small personal item|56 x 36 x 23 cm, 7 kg in Economy
american airlines|American Airlines|45 x 35 x 20 cm|56 x 36 x 23 cm, no weight limit on most routes
delta|Delta|personal item that fits under the seat|56 x 35 x 23 cm, included except Basic Economy on some routes
united|United|43 x 25 x 22 cm|56 x 35 x 22 cm, not included on Basic Economy
southwest|Southwest|41 x 34 x 20 cm|61 x 41 x 25 cm, included
vueling|Vueling|40 x 20 x 30 cm, free|55 x 40 x 20 cm, 10 kg, on Optima and higher fares
singapore airlines|Singapore Airlines|small personal item|115 cm total, 7 kg in Economy
qantas|Qantas|small personal item|115 cm total, two pieces up to 14 kg in Economy
air asia|AirAsia|40 x 30 x 10 cm|56 x 36 x 23 cm, 7 kg combined
turkish airlines|Turkish Airlines|40 x 30 x 15 cm|55 x 40 x 23 cm, 8 kg in Economy`.split('\n').map(l => { const [key, name, item, cabin] = l.split('|'); return { key, name, item, cabin } });

// ---------- London helpers ----------
const LINES = { bakerloo: 'bakerloo', central: 'central', circle: 'circle', district: 'district', 'hammersmith and city': 'hammersmith-city', 'hammersmith & city': 'hammersmith-city', 'hammersmith': 'hammersmith-city', jubilee: 'jubilee', metropolitan: 'metropolitan', northern: 'northern', piccadilly: 'piccadilly', victoria: 'victoria', 'waterloo and city': 'waterloo-city', 'waterloo & city': 'waterloo-city', elizabeth: 'elizabeth', dlr: 'dlr', liberty: 'liberty', lioness: 'lioness', mildmay: 'mildmay', suffragette: 'suffragette', weaver: 'weaver', windrush: 'windrush' };
const LINE_RE = Object.keys(LINES).sort((a, b) => b.length - a.length).join('|');
const HERE = /^(?:me|here|my location|where i am|us)$/;
async function londonPlace(k, q) {
  if (HERE.test(q)) { const h = await k.here(); return { lat: h.lat, lon: h.lon, name: 'your location', here: true } }
  const s = await k.get(TFL + 'StopPoint/Search/' + enc(q), { ttl: 86400 });
  const m = (s.matches || []).find(x => x.lat);
  if (m) return { lat: m.lat, lon: m.lon, name: m.name };
  // Landmarks: Nominatim inside Greater London, then Photon.
  try {
    const r = await k.get('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&viewbox=-0.51,51.69,0.33,51.28&bounded=1&q=' + enc(q), { ttl: 604800 });
    if (r && r[0]) return { lat: +r[0].lat, lon: +r[0].lon, name: r[0].name || q };
  } catch {}
  const f = (await k.get('https://photon.komoot.io/api/?limit=1&lang=en&bbox=-0.51,51.28,0.33,51.69&q=' + enc(q), { ttl: 604800 })).features?.[0];
  if (!f) throw new Error('nowhere');
  return { lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], name: f.properties.name || q };
}
const mins = s => s < 60 ? 'due' : Math.round(s / 60) + ' min';

// OSRM road route between two geocoded places.
async function route(k, qa, qb) {
  const here = async q => { if (HERE.test(q)) { const h = await k.here(); return { lat: h.lat, lon: h.lon, name: 'your location' } } return endpointPlace(k, q) };
  const [a, b] = await Promise.all([here(qa), here(qb)]);
  const d = await k.get(`https://router.project-osrm.org/route/v1/driving/${a.lon.toFixed(5)},${a.lat.toFixed(5)};${b.lon.toFixed(5)},${b.lat.toFixed(5)}?overview=simplified&geometries=geojson`, { ttl: 86400 });
  if (d.code !== 'Ok' || !d.routes || !d.routes[0]) throw new Error(`I couldn't find a road route from ${a.name} to ${b.name}`);
  const path = (d.routes[0].geometry?.coordinates || []).map(([lon, lat]) => ({ lat, lon }));
  return { a, b, km: d.routes[0].distance / 1000, h: d.routes[0].duration / 3600, path: path.length > 1 ? path : [a, b] };
}
async function endpointPlace(k, q) { const g = await k.geocode(q); return { lat: g.lat, lon: g.lon, name: g.name, country: g.country } }
const tzOffset = (tz, d = new Date()) => { const s = (new Intl.DateTimeFormat('en-GB', { timeZone: tz, timeZoneName: 'shortOffset' }).formatToParts(d).find(x => x.type === 'timeZoneName') || {}).value || 'GMT'; const m = s.match(/GMT([+-])(\d+)(?::(\d+))?/); return m ? (m[1] === '-' ? -1 : 1) * (+m[2] + (+m[3] || 0) / 60) : 0 };
const localTime = tz => new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', weekday: 'short' }).format(new Date());
const hrs = h => { const a = Math.abs(h); return `${Number.isInteger(a) ? a : a.toFixed(1).replace(/\.0$/, '')} hour${a === 1 ? '' : 's'}` };

// Coloured status tiles, one per line: line-colour bar, name, status lit green/amber/red (pulsing when disrupted).
function lineTiles(k, rows) {
  return `<style>.tfl{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:8px;margin:12px 0}.tfl div{position:relative;padding:8px 10px 8px 16px;background:color-mix(in srgb,var(--lc) 14%,rgba(2,12,20,.7));border:1px solid color-mix(in srgb,var(--lc) 55%,transparent);animation:pkIn .45s both}.tfl div:before{content:'';position:absolute;left:0;top:0;bottom:0;width:6px;background:var(--lc);box-shadow:0 0 12px var(--lc)}.tfl b{display:block;color:#fff;font:700 15px Orbitron,sans-serif;letter-spacing:.04em}.tfl span{display:inline-flex;align-items:center;gap:6px;color:var(--sc);font-weight:600}.tfl span:before{content:'';width:9px;height:9px;border-radius:50%;background:var(--sc);box-shadow:0 0 8px var(--sc)}.tfl .bad span:before{animation:tflBlink 1s ease-in-out infinite}.tfl small{display:block;opacity:.75;font-size:12px;margin-top:4px;line-height:1.25}@keyframes tflBlink{50%{opacity:.2;transform:scale(1.6)}}</style><div class="tfl">` +
    rows.map((r, i) => `<div class="${r.sev < 10 ? 'bad' : ''}" style="--lc:${lcol(r.id)};--sc:${sevCol(r.sev)};animation-delay:${(i * .04).toFixed(2)}s"><b>${k.esc(r.name)}</b><span>${k.esc(r.st)}</span>${r.why ? `<small>${k.esc(r.why.slice(0, 140))}</small>` : ''}</div>`).join('') + '</div>';
}

export const skills = [
  {
    id: 'tv_airport', name: 'Airport info', desc: 'Name, city, country and location of an airport by IATA code or city.',
    re: /^(?:airport (?:code )?([a-z]{3})|(?:what|which) airport is ([a-z]{3})|([a-z]{3}) airport (?:code|info|details)|airports? (?:in|for|serving) (?:the )?(.+)|(.+?) airport (?:info|information|details))$/,
    examples: ['airport lhr', 'which airport is bkk', 'airports in london', 'heathrow airport info'],
    async run(m, k) {
      const q = m[1] || m[2] || m[3] || m[4] || m[5], list = airportsFor(q);
      if (!list.length) throw new Error(`I don't know an airport for ${q}`);
      const a = list[0], cn = CC_NAME[a.cc] || a.cc;
      await k.mapPoints('AIRPORT · ' + (list.length > 1 ? a.city : a.code), list.map((x, i) => ({ lat: x.lat, lon: x.lon, label: `✈ ${x.code} · ${x.name}`, info: pinInfo(k, `${x.code} · ${x.name}`, [['City', x.city], ['Country', CC_NAME[x.cc] || x.cc], ['Position', `${x.lat.toFixed(2)}, ${x.lon.toFixed(2)}`]], flag(x.cc)), color: i ? COL.cyan : COL.gold, size: i ? 1.1 : 1.5 })),
        { kind: 'travel', zoom: list.length > 1 ? 10 : 11, sat: list.length === 1, height: '44vh', html: k.ui.h(list.length > 1 ? `${a.city} airports` : `${a.code} · ${a.name}`, `${a.city}, ${cn}`) + (list.length > 1 ? '' : k.ui.big(a.code, a.name)),
          after: (list.length > 1 ? k.ui.list(list.map(x => ({ title: `${x.code} · ${x.name}`, sub: `${x.city}, ${CC_NAME[x.cc] || x.cc}`, img: flag(x.cc), run: 'airport ' + x.code.toLowerCase() }))) : k.ui.kv([['City', a.city], ['Country', cn], ['Latitude', a.lat.toFixed(2)], ['Longitude', a.lon.toFixed(2)]])) +
          k.ui.chips([`flight time from ${a.code.toLowerCase()} to ${a.code === 'JFK' ? 'lhr' : 'jfk'}`, `plug type in ${cn.toLowerCase()}`]) });
      return k.say(list.length > 1 ? `${a.city} has ${list.length} major airports: ${listSay(list.map(x => x.name))}.` : `${a.code.split('').join(' ')} is ${a.name} airport, serving ${a.city}, ${cn}.`);
    },
  },
  {
    id: 'tv_nearest_airport', name: 'Nearest airport', desc: 'The closest major airports to you or to any place.',
    re: /^(?:the |what(?:'s| is) the |find the )?(?:nearest|closest) (?:major )?airports?(?: (?:to|near) (?:the )?(.+))?$|^airports? near (me|here)$/,
    examples: ['nearest airport', 'closest airport to florence', 'airports near me'],
    async run(m, k) {
      const q = m[1] || m[2] || 'me';
      const p = HERE.test(q) ? { ...(await k.here()), name: 'you' } : await k.geocode(q);
      const near = AP.map(a => ({ ...a, d: gc(p, a) })).sort((x, y) => x.d - y.d).slice(0, 5);
      const me = { lat: p.lat, lon: p.lon, label: p.name === 'you' ? 'You' : p.name, info: pinInfo(k, p.name === 'you' ? 'Your location' : p.name), color: COL.cyan, size: 1.2 };
      await k.mapPoints('NEAREST AIRPORTS', [me, ...near.map((a, i) => ({ lat: a.lat, lon: a.lon, label: `✈ ${a.code} · ${n0(a.d)} km`, info: pinInfo(k, `${a.code} · ${a.name}`, [['City', a.city], ['Country', CC_NAME[a.cc] || a.cc], ['Distance', n0(a.d) + ' km']], flag(a.cc)), color: i ? COL.violet : COL.gold, size: i ? 1 : 1.5 }))],
        { kind: 'travel', zoom: 9, height: '46vh', lines: [[me, near[0]]], html: k.ui.h(`Major airports near ${p.name === 'you' ? 'you' : p.name}`, 'Straight-line distance'), after: k.ui.list(near.map(a => ({ title: `${a.code} · ${a.name}`, sub: `${a.city}, ${CC_NAME[a.cc] || a.cc}`, meta: n0(a.d) + ' km', run: 'airport ' + a.code.toLowerCase() }))) });
      return k.say(`The nearest major airport to ${p.name === 'you' ? 'you' : p.name} is ${near[0].name} in ${near[0].city}, about ${n0(near[0].d)} kilometres away.`);
    },
  },
  {
    id: 'tv_flight', name: 'Flight distance and time', desc: 'Great-circle distance and estimated flight time between two airports or cities.',
    re: /^(?:the )?(?:flight|flying) (?:distance|time|duration) (?:from|between) (.+?) (?:to|and) (.+)$|^how long (?:is (?:the|a) flight|does it take to fly|to fly|is it to fly) from (.+?) to (.+)$/,
    examples: ['flight time from lhr to jfk', 'flight distance from london to sydney', 'how long is the flight from paris to tokyo'],
    async run(m, k) {
      const qa = m[1] || m[3], qb = m[2] || m[4]; k.status('PLOTTING ROUTE');
      const [a, b] = await Promise.all([endpoint(k, qa), endpoint(k, qb)]);
      const km = gc(a, b), h = km / 820 + 0.5, nonstop = km < 15500;
      const lbl = x => x.code ? `${x.code} ${x.name}` : x.name;
      const arc = gcArc(a, b), bb = arc[arc.length - 1];
      await k.mapPoints('FLIGHT · ' + (a.code || a.name) + ' → ' + (b.code || b.name), [
        { lat: a.lat, lon: a.lon, label: '🛫 ' + lbl(a), info: pinInfo(k, lbl(a), [['Departs', a.ap ? a.ap.name : a.name]]), color: COL.cyan, size: 1.3 },
        { lat: bb.lat, lon: bb.lon, label: `🛬 ${lbl(b)} · ${hm(h)}`, info: pinInfo(k, lbl(b), [['Arrives', b.ap ? b.ap.name : b.name], ['Distance', n0(km) + ' km'], ['Flight ≈', hm(h)]]), color: COL.gold, size: 1.5 },
      ], { kind: 'travel', zoom: 7, height: '44vh', lines: [arc], html: k.ui.h(`${lbl(a)} → ${lbl(b)}`, 'Great-circle route') + k.ui.big(hm(h), 'block time ≈'), after:
        k.ui.kv([['Distance', n0(km) + ' km'], ['Miles', n0(km * 0.621371)], ['Nautical miles', n0(km / 1.852)], ['Haul', km < 1500 ? 'Short' : km < 4000 ? 'Medium' : 'Long'], ['Non-stop?', nonstop ? 'possible' : 'needs a stop'], ['CO₂ per seat ≈', n0(km * (km < 1500 ? 0.15 : 0.1)) + ' kg']]) +
        k.ui.chips([`jet lag tips from ${a.name.toLowerCase()} to ${b.name.toLowerCase()}`, `time difference between ${a.name.toLowerCase()} and ${b.name.toLowerCase()}`]) });
      return k.say(`${a.name} to ${b.name} is ${n0(km)} kilometres, roughly ${hmSay(h)} in the air${nonstop ? '' : ', with a stop on the way'}.`);
    },
  },
  {
    id: 'tv_jetlag', name: 'Jet lag planner', desc: 'Time-zone shift and a jet lag plan for a trip.',
    re: /^(?:jet ?lag(?: tips| advice| help| plan)?|how bad (?:is|will) (?:the )?jet ?lag(?: be)?|how to (?:avoid|beat) jet ?lag)(?: (?:for|flying|when flying|going))?(?: from (.+?) to (.+))?$/,
    examples: ['jet lag tips from london to tokyo', 'how bad is jet lag from new york to paris', 'jet lag tips'],
    async run(m, k) {
      let shift = null, a, b;
      if (m[1]) {
        const tzOf = async q => { const ap = airportsFor(q)[0]; const g = await k.geocode(ap ? ap.city : q); return g };
        [a, b] = await Promise.all([tzOf(m[1]), tzOf(m[2])]);
        shift = tzOffset(b.tz) - tzOffset(a.tz);
      }
      const east = shift > 0, days = shift == null ? null : Math.ceil(Math.abs(shift) / (east ? 1 : 1.5));
      const tips = shift == null ? ['Shift your bedtime an hour a day for a few days before you go', 'Set your watch to destination time as you board', 'Get bright daylight in the morning at your destination if you flew east, in the evening if you flew west', 'Drink water; go easy on alcohol and caffeine in flight', 'Nap no more than 20 minutes on arrival day', 'Melatonin at the new bedtime can help; ask a pharmacist']
        : Math.abs(shift) < 3 ? ['Barely any jet lag: just switch to local time on arrival', 'Get outside in daylight on day one', 'Keep normal meal times']
        : east ? ['Flying east is harder: you must sleep earlier than your body wants', `For 3 days before, go to bed an hour earlier each night`, 'Seek morning daylight at your destination; avoid bright light late in the evening', 'Sleep on the plane if it is night-time at your destination', 'Avoid caffeine after midday local time', 'A low dose of melatonin at local bedtime can help']
        : ['Flying west is easier: you are stretching your day', 'Stay up until at least 9 pm local time on arrival', 'Get late-afternoon and evening daylight', 'Stay awake on the plane if it is daytime at your destination', 'A short morning walk helps you wake up at the right time'];
      const sub = shift == null ? 'General advice' : `${a.name} → ${b.name}: clocks ${shift === 0 ? 'stay the same' : (east ? 'jump forward ' : 'go back ') + hrs(shift)}`;
      const plan = k.ui.list(tips.map((t, i) => ({ title: t, meta: i + 1 })));
      if (shift == null) k.panel('JET LAG', k.ui.h('Jet lag plan', sub) + plan, 'travel');
      else {
        const arc = gcArc(a, b), bb = arc[arc.length - 1];
        await k.mapPoints('JET LAG', [
          { lat: a.lat, lon: a.lon, label: `${a.name} · ${localTime(a.tz)}`, info: pinInfo(k, a.name, [['Local time', localTime(a.tz)], ['Zone', a.tz]]), color: COL.cyan, size: 1.3 },
          { lat: bb.lat, lon: bb.lon, label: `${b.name} · ${localTime(b.tz)}`, info: pinInfo(k, b.name, [['Local time', localTime(b.tz)], ['Zone', b.tz], ['Shift', (shift > 0 ? '+' : '') + shift + ' h']]), color: COL.gold, size: 1.5 },
        ], { kind: 'travel', zoom: 6, height: '36vh', lines: [arc], html: k.ui.h('Jet lag plan', sub) + k.ui.gauge(Math.abs(shift), 12, `hours ${shift === 0 ? 'shift' : east ? 'east' : 'west'}`) + k.ui.kv([['Time shift', (shift > 0 ? '+' : '') + shift + ' h'], ['Direction', shift === 0 ? 'none' : east ? 'Eastward' : 'Westward'], ['Recovery ≈', days ? days + ' day' + (days > 1 ? 's' : '') : 'none']]), after: plan });
      }
      if (shift == null) return k.say('My best advice: shift your sleep before you go, and chase the daylight at your destination.');
      if (Math.abs(shift) < 3) return k.say(`Only ${hrs(shift)} of difference, so jet lag should be mild.`);
      return k.say(`${b.name} is ${hrs(shift)} ${east ? 'ahead of' : 'behind'} ${a.name}. Expect about ${days} days to adjust; ${east ? 'get morning light and turn in early' : 'stay up until local bedtime and get evening light'}.`);
    },
  },
  {
    id: 'tv_plug', name: 'Plug type and voltage', desc: 'Socket types, voltage and frequency for 90 countries, and whether you need an adapter.',
    re: /^(?:what )?(?:plugs?|plug types?|power plugs?|sockets?|socket types?|adapters?|power adapters?|travel adapters?|voltage|electricity)(?: do i need| does (?:it|.+?) use| is used| are used| do they use)? (?:in|for) (?:the )?(.+)$/,
    examples: ['plug type in japan', 'what plug do i need for italy', 'voltage in the usa', 'travel adapter for thailand'],
    async run(m, k) {
      const c = needCountry(m[1]), types = c.plugs.split(', '), uk = types.includes('G'), volt = parseInt(c.v) || 230;
      k.panel('PLUGS · ' + c.name, k.ui.h(c.name, 'Sockets and mains power') + k.ui.kv([['Plug types', c.plugs], ['Voltage', c.v + ' V'], ['Frequency', c.hz + ' Hz']]) + k.ui.list(types.map(t => ({ title: 'Type ' + t, sub: PLUG_INFO[t] }))) +
        k.ui.note(volt < 200 ? 'Low-voltage country: check that chargers say 100–240 V. Most phone and laptop chargers do; hair dryers often don\'t.' : 'Most modern chargers handle 100–240 V; you only need an adapter.'), 'travel');
      return k.say(`${c.name} uses type ${listSay(types)} plugs at ${c.v.replace(' / ', ' or ')} volts.${uk ? ' British plugs fit.' : ' Bring an adapter if your plugs are British.'}`);
    },
  },
  {
    id: 'tv_tipping', name: 'Tipping customs', desc: 'How much to tip in restaurants, taxis and hotels by country.',
    re: /^(?:tipping|tipping customs|tipping etiquette|tipping culture|tipping rules) (?:in|for) (?:the )?(.+)$|^(?:do (?:you|i|people) tip|should i tip|how much (?:should i |do you |do i |to )?tip) in (?:the )?(.+)$/,
    examples: ['tipping in the usa', 'do you tip in japan', 'how much to tip in france'],
    async run(m, k) {
      const c = needCountry(m[1] || m[2]);
      k.panel('TIPPING · ' + c.name, k.ui.h(c.name, 'Tipping customs') + k.ui.img(flag(c.cc).replace('w160', 'w320'), c.name) + k.ui.quote(c.tip.charAt(0).toUpperCase() + c.tip.slice(1) + '.') + k.ui.note('Customs vary by venue; check the bill for a service charge first.'), 'travel');
      return k.say(`In ${the(c.name)}: ${c.tip}.`);
    },
  },
  {
    id: 'tv_emergency', name: 'Emergency numbers', desc: 'Police, ambulance and fire numbers by country.',
    re: /^(?:the |what(?:'s| is) the )?(?:emergency|police|ambulance|fire(?: brigade| department)?) (?:phone )?(?:number|numbers) (?:in|for) (?:the )?(.+)$|^(?:who|what number) do (?:i|you) call in an emergency in (?:the )?(.+)$/,
    examples: ['emergency number in spain', 'ambulance number in japan', 'what number do i call in an emergency in thailand'],
    async run(m, k) {
      const c = needCountry(m[1] || m[2]), parts = c.sos.split(' · ');
      k.panel('EMERGENCY · ' + c.name, k.ui.h(c.name, 'Emergency numbers') + k.ui.big(parts[0].split(' ')[0], parts[0].split(' ').slice(1).join(' ') || 'all services') + (parts.length > 1 ? k.ui.kv(parts.slice(1).map(p => { const [n, ...w] = p.split(' '); return [w.join(' ') || 'also', n] })) : '') + k.ui.note('112 also connects from most mobile phones in Europe and many other countries.'), 'travel');
      return k.say(`In ${the(c.name)}, dial ${c.sos.replace(/ · /g, ', ').replace(/(\d)(?=\d)/g, '$1 ')}.`);
    },
  },
  {
    id: 'tv_water', name: 'Tap water safety', desc: 'Whether tap water is safe to drink in a country.',
    re: /^(?:is (?:the )?(?:tap )?water (?:safe|ok|okay|drinkable|fine)(?: to drink)? in|can (?:i|you) drink (?:the )?(?:tap )?water in|tap water (?:in|safety in)) (?:the )?(.+)$/,
    examples: ['is the water safe to drink in mexico', 'can i drink the tap water in spain', 'tap water in thailand'],
    async run(m, k) {
      const c = needCountry(m[1]), ok = /^safe/.test(c.water);
      k.panel('TAP WATER · ' + c.name, k.ui.h(c.name, 'Drinking water') + k.ui.big(ok ? 'SAFE' : 'CAUTION', '', ok ? 'up' : 'down') + k.ui.p(c.water.charAt(0).toUpperCase() + c.water.slice(1) + '.') + k.ui.note('General guidance only; follow local advice, especially in rural areas.'), 'travel');
      return k.say(`Tap water in ${the(c.name)}: ${c.water}.`);
    },
  },
  {
    id: 'tv_drive_side', name: 'Driving side', desc: 'Which side of the road a country drives on.',
    re: /^(?:which|what) side of the road do (?:they|people|you|i) drive on in (?:the )?(.+)$|^do (?:they|people|you) drive on the (?:left|right)(?: side)?(?: of the road)? in (?:the )?(.+)$|^driving side (?:in|of|for) (?:the )?(.+)$/,
    examples: ['which side of the road do they drive on in japan', 'do they drive on the left in india', 'driving side in australia'],
    async run(m, k) {
      const q = m[1] || m[2] || m[3]; let c = tcountry(q), cc = c && c.cc, name = c && c.name;
      if (!cc) { const g = await k.geocode(q); cc = (g.cc || '').toUpperCase(); name = g.country || g.name }
      const left = LEFT.has(cc);
      k.panel('DRIVING · ' + name, k.ui.h(name, 'Traffic drives on the') + k.ui.big(left ? 'LEFT' : 'RIGHT') + k.ui.img(flag(cc).replace('w160', 'w320'), name) + k.ui.note(left ? 'About a third of the world drives on the left, mostly former British territories plus Japan, Thailand and Indonesia.' : 'Most of the world drives on the right.'), 'travel');
      return k.say(`In ${the(name)} they drive on the ${left ? 'left' : 'right'}.`);
    },
  },
  {
    id: 'tv_speed_limit', name: 'Speed limits', desc: 'Town, open-road and motorway speed limits in 31 countries.',
    re: /^(?:the )?(?:speed limits?|motorway speed limits?|highway speed limits?|how fast can (?:i|you) drive) (?:in|on the motorways? in|for) (?:the )?(.+)$/,
    examples: ['speed limit in germany', 'motorway speed limit in france', 'how fast can you drive in the usa'],
    async run(m, k) {
      const t = tcountry(m[1]), sp = t && SPEED.find(x => x.cc === t.cc) || SPEED.find(x => norm(x.name) === norm(m[1]));
      if (!sp) throw new Error(`I don't have speed limits for ${m[1]} yet`);
      k.panel('SPEED LIMITS · ' + sp.name, k.ui.h(sp.name, 'Default limits for cars; signs always win') + k.ui.kv([['Towns', sp.town], ['Open road', sp.rural], ['Motorway', sp.motorway]]) + k.ui.img(flag(sp.cc).replace('w160', 'w320'), sp.name) + k.ui.note(`Speeds are posted in ${sp.unit === 'mph' ? 'miles' : 'kilometres'} per hour. They drive on the ${LEFT.has(sp.cc) ? 'left' : 'right'}.`), 'travel');
      const say = x => x.replace(/ km\/h/g, ' kilometres an hour').replace(/ mph/g, ' miles an hour').replace(/ \(\d+ kilometres an hour\)/g, '');
      return k.say(`In ${the(sp.name)}: ${say(sp.town.split(',')[0])} in towns, ${say(sp.rural.split(',')[0])} on open roads, and ${say(sp.motorway.split(',')[0])} on motorways.`);
    },
  },
  {
    id: 'tv_country_brief', name: 'Travel essentials for a country', desc: 'Plugs, tipping, emergency number, tap water, driving side and best time to visit, on one card.',
    re: /^travel (?:essentials|info|information|brief|briefing|advice|cheat sheet) (?:for|on|about) (?:the )?(.+)$|^(?:i'?m|we'?re) (?:travelling|traveling) to (?:the )?(.+?)(?: next week| next month| soon| tomorrow)?$/,
    examples: ['travel essentials for japan', 'travel briefing for italy', "i'm travelling to thailand next week"],
    async run(m, k) {
      const c = needCountry(m[1] || m[2]), bt = BT.find(x => norm(x.name) === norm(c.name) || x.key === norm(m[1] || m[2]));
      k.panel('TRAVEL BRIEF · ' + c.name, k.ui.h(c.name, 'Travel essentials') + k.ui.kv([['Plugs', `${c.plugs} · ${c.v} V`], ['Emergency', c.sos.split(' · ')[0]], ['Drive on the', LEFT.has(c.cc) ? 'left' : 'right'], ['Tap water', c.water.split(',')[0]]]) +
        k.ui.p('Tipping: ' + c.tip + '.') + (bt ? k.ui.p(`Best time: ${bt.when}.`) : '') + k.ui.chips([`packing list for ${bt && /beach|island/.test(bt.why) ? 'a beach holiday' : 'a city break'}`, `emergency number in ${c.name.toLowerCase()}`, `country profile of ${c.name.toLowerCase()}`]), 'travel');
      return k.say(`For ${the(c.name)}: type ${c.plugs.replace(/, /g, ' or ')} plugs, emergency number ${c.sos.split(' · ')[0].replace(/(\d)(?=\d)/g, '$1 ')}, and they drive on the ${LEFT.has(c.cc) ? 'left' : 'right'}. Tap water is ${c.water.split(',')[0]}.`);
    },
  },
  {
    id: 'tv_best_time', name: 'Best time to visit', desc: 'The best months to visit 55 popular destinations, and when to avoid.',
    re: /^(?:when(?:'s| is) )?(?:the )?best (?:time|month|months|season) (?:of (?:the )?year )?to (?:visit|go to|travel to|go) (?:the )?(.+)$|^when should (?:i|we) (?:visit|go to|travel to) (?:the )?(.+)$/,
    examples: ['best time to visit japan', 'when should i go to bali', 'best time of year to visit iceland'],
    async run(m, k) {
      const q = norm(m[1] || m[2]), d = BT.find(x => x.key === q || norm(x.name) === q) || BT.find(x => q.length > 3 && (x.key.startsWith(q) || q.includes(x.key)));
      if (!d) throw new Error(`I have no seasonal notes for ${m[1] || m[2]} yet`);
      k.panel('BEST TIME · ' + d.name, k.ui.h(k.cap(d.name.replace(/^the /, '')), 'Best time to visit') + k.ui.big(d.when.split(',')[0].split(' and ')[0]) + k.ui.kv([['Go', d.when], ['Why', d.why], ['Avoid', d.avoid]]) + k.ui.chips([`weather in ${d.key}`, `travel essentials for ${d.key}`]), 'travel');
      return k.say(`The best time for ${d.name} is ${d.when}: ${d.why}.`);
    },
  },
  {
    id: 'tv_packing', name: 'Packing checklist', desc: 'A tickable packing list for beach, ski, business, camping, hiking, city, winter, backpacking, family, festival or cruise trips.',
    re: /^(?:(?:make|give me|create) (?:me )?(?:a |my )?)?(?:packing (?:list|checklist)|what (?:to|should i) pack)(?: for (?:a |an |my |the )?(beach|sun|summer|island|ski|skiing|snowboarding|business|work|conference|camping|hiking|trekking|walking|city|winter|backpacking|family|baby|festival|cruise)(?: holiday| trip| vacation| break| weekend)?)?$/,
    examples: ['packing list for a beach holiday', 'what should i pack for a ski trip', 'packing checklist for camping', 'packing list'],
    async run(m, k) {
      const t = (m[1] || '').trim(), type = (PACK_KEYS.find(([r]) => r.test(t)) || [, 'city'])[1];
      const items = [...PACK[type], ...ESS], key = 'pack.' + type, done = k.store.get(key, []);
      const html = k.ui.h(`Packing list · ${type}`, `${items.length} items · tap to tick off`) + `<div class="list">${items.map((x, i) => `<label class="row" style="cursor:pointer;animation-delay:${(i * 0.03).toFixed(2)}s"><input type="checkbox" data-i="${i}" ${done.includes(i) ? 'checked' : ''} style="width:20px;height:20px;accent-color:var(--c)"><div class="t"><b>${k.esc(x)}</b></div></label>`).join('')}</div>` +
        k.ui.chips(Object.keys(PACK).filter(x => x !== type).slice(0, 6).map(x => 'packing list for ' + x));
      const wb = k.panel('PACKING · ' + type, html, 'travel');
      wb.querySelectorAll('input[data-i]').forEach(b => b.addEventListener('change', () => { const s = new Set(k.store.get(key, [])); b.checked ? s.add(+b.dataset.i) : s.delete(+b.dataset.i); k.store.set(key, [...s]) }));
      return k.say(`Here's a ${type} packing list of ${items.length} items. ${k.pick(['Passport first, always.', 'Tick them off as you go.'])}`);
    },
  },
  {
    id: 'tv_cabin_bag', name: 'Cabin bag allowance', desc: 'Hand-luggage sizes and weights for 21 airlines.',
    re: new RegExp(`^(?:the )?(?:cabin bag|hand luggage|carry[- ]on|cabin luggage|hand baggage)(?: size| allowance| limit| rules)? (?:for|on|with) (${BAGS.map(b => b.key).join('|')})$|^how big can my (?:cabin bag|hand luggage|carry[- ]on) be on (${BAGS.map(b => b.key).join('|')})$`),
    examples: ['cabin bag size for ryanair', 'hand luggage allowance on easyjet', 'how big can my carry on be on british airways'],
    async run(m, k) {
      const b = BAGS.find(x => x.key === (m[1] || m[2]));
      k.panel('CABIN BAG · ' + b.name, k.ui.h(b.name, 'Hand-luggage allowance') + k.ui.kv([['Free personal item', b.item], ['Cabin bag', b.cabin]]) + k.ui.note('Allowances change often and depend on fare; check your booking before you fly.'), 'travel');
      return k.say(`On ${b.name}, your under-seat item is ${b.item.replace(/ x /g, ' by ').replace(/ cm/, ' centimetres')}. A cabin bag is ${b.cabin.replace(/ x /g, ' by ').replace(/ cm/, ' centimetres').replace(/ kg/, ' kilos')}.`);
    },
  },
  {
    id: 'tv_tube_status', name: 'London tube status', desc: 'Live status of every Underground, Elizabeth line, DLR and Overground line (TfL).',
    re: new RegExp(`^(?:(?:london )?(?:tube|underground)(?: line)? (?:status|update|service)|(?:is|are) there (?:any )?(?:delays|problems|disruptions) on the (?:tube|underground)|how(?:'s| is) the (?:tube|underground)(?: today| running| looking)?|(?:any )?(?:tube|underground) (?:delays|problems|disruptions)|(?:london )?transport status|(?:status of |how(?:'s| is) )?the (${LINE_RE}) line(?: status| running| today)?|is the (${LINE_RE}) line (?:running|ok|okay|working|delayed)|(${LINE_RE}) line status)$`),
    examples: ['tube status', 'is the central line running', 'how is the tube today', 'northern line status'],
    async run(m, k) {
      const one = m[1] || m[2] || m[3]; k.status('CONTACTING TFL');
      const d = await k.get(TFL + 'Line/Mode/tube,elizabeth-line,dlr,overground/Status', { ttl: 60 });
      const rows = d.map(l => ({ name: l.name, id: l.id, st: l.lineStatuses[0]?.statusSeverityDescription || 'Unknown', sev: l.lineStatuses[0]?.statusSeverity ?? 10, why: (l.lineStatuses[0]?.reason || '').replace(/^.*?:\s*/, '') }));
      if (one) {
        const id = LINES[one], l = rows.find(r => r.id === id);
        if (!l) throw new Error(`TfL didn't report on the ${one} line`);
        k.panel('TFL · ' + l.name, k.ui.h(l.name + (/line|dlr/i.test(l.name) ? '' : ' line'), 'Live from TfL') + k.ui.gauge(Math.max(0, Math.min(10, l.sev)), 10, 'service level', sevCol(l.sev)) + k.ui.big(l.st, '', l.sev >= 10 ? 'up' : 'down') + lineTiles(k, [l]) + (l.why ? k.ui.p(l.why) : ''), 'travel');
        return k.say(l.sev >= 10 ? `The ${l.name} line has a good service.` : `The ${l.name} line has ${l.st.toLowerCase()}. ${l.why.split('.')[0]}.`);
      }
      const bad = rows.filter(r => r.sev < 10);
      k.panel('TFL · LINE STATUS', k.ui.h('London rail status', bad.length ? `${bad.length} line${bad.length > 1 ? 's' : ''} with problems` : 'Good service on all lines') + k.ui.gauge(rows.length - bad.length, rows.length, 'lines good', bad.length ? (bad.length > 3 ? COL.red : COL.amber) : COL.green) + lineTiles(k, rows.sort((a, b) => a.sev - b.sev)), 'travel');
      return k.say(bad.length ? `${bad.length === 1 ? 'One problem' : bad.length + ' lines have problems'}: ${listSay(bad.slice(0, 4).map(r => `${r.name}, ${r.st.toLowerCase()}`))}. Everything else is running well.` : 'Good service on every line, sir. A rare treat.');
    },
  },
  {
    id: 'tv_tube_arrivals', name: 'Tube departures', desc: 'Live Underground departures from a London station (TfL).',
    re: /^(?:tube|underground|train) (?:arrivals|departures|times) (?:at|for|from) (.+?)(?: station)?$|^when(?:'s| is) the next (?:tube|underground train|train) (?:at|from) (.+?)(?: station)?$/,
    examples: ['tube departures from bank', 'tube arrivals at oxford circus', "when's the next tube from king's cross"],
    async run(m, k) {
      const q = m[1] || m[2]; k.status('CONTACTING TFL');
      const s = await k.get(TFL + 'StopPoint/Search/' + enc(q) + '?modes=tube', { ttl: 86400 });
      const st = (s.matches || [])[0]; if (!st) throw new Error(`I can't find a tube station called ${q}`);
      let ids = [st.id];
      if (/^HUB/.test(st.id)) { const h = await k.get(TFL + 'StopPoint/' + st.id, { ttl: 86400 }); ids = (h.children || []).filter(c => /^940GZZLU/.test(c.naptanId)).map(c => c.naptanId) }
      const arr = (await Promise.all(ids.slice(0, 3).map(id => k.get(TFL + 'StopPoint/' + id + '/Arrivals', { ttl: 30 })))).flat().sort((a, b) => a.timeToStation - b.timeToStation);
      if (!arr.length) return k.say(`No departures are showing at ${st.name} right now.`);
      const name = st.name.replace(/ Underground Station$/, '');
      const f = arr[0], lines = [...new Set(arr.map(a => a.lineName))];
      const board = `<div class="list">${arr.slice(0, 10).map((a, i) => `<div class="row" style="border-left:4px solid ${lcol(a.lineId || a.lineName)};animation-delay:${(i * .05).toFixed(2)}s"><div class="t"><b>${k.esc((a.towards || a.destinationName || '').replace(/ Underground Station$/, ''))}</b><span>${k.esc(a.lineName)} · ${k.esc((a.platformName || '').replace(/ - Platform /, ' · '))}</span></div><div class="m" style="color:${a.timeToStation < 120 ? COL.green : 'var(--warn)'}">${k.esc(mins(a.timeToStation))}</div></div>`).join('')}</div>`;
      await k.mapPoints('TUBE · ' + name, st.lat != null ? [{ lat: st.lat, lon: st.lon, label: `🚇 ${name} · next ${mins(f.timeToStation)}`, info: pinInfo(k, name, [['Lines', lines.join(', ')], ['Next', `${f.lineName} to ${(f.towards || f.destinationName || '').replace(/ Underground Station$/, '')}, ${mins(f.timeToStation)}`]]), color: lcol(f.lineId || f.lineName), size: 1.6 }] : [],
        { kind: 'travel', zoom: 16, height: '32vh', html: k.ui.h(name, 'Live departures · ' + lines.join(', ')) + k.ui.gauge(Math.round(f.timeToStation / 60), 15, 'min to next train', f.timeToStation < 120 ? COL.green : COL.amber) + board,
          after: k.ui.table(['Line', 'To', 'Platform', 'Due'], arr.slice(0, 14).map(a => [a.lineName, (a.towards || a.destinationName || '').replace(/ Underground Station$/, ''), (a.platformName || '').replace(/ - Platform /, ' · '), mins(a.timeToStation)])) });
      return k.say(`Next from ${name}: ${f.lineName} line towards ${(f.towards || f.destinationName || '').replace(/ Underground Station$/, '')}, ${f.timeToStation < 60 ? 'due now' : 'in ' + mins(f.timeToStation).replace('min', 'minutes')}.`);
    },
  },
  {
    id: 'tv_bus', name: 'London bus arrivals', desc: 'Live London bus arrivals at a stop or area (TfL).',
    re: /^(?:bus|buses|bus stop) (?:arrivals|departures|times|due) (?:at|from|for|near) (?:the )?(.+)$|^when(?:'s| is) the next bus (?:at|from) (?:the )?(.+)$|^(?:london )?buses (?:at|from) (?:the )?(.+)$/,
    examples: ['bus arrivals at oxford circus', "when's the next bus from trafalgar square", 'buses at victoria station'],
    async run(m, k) {
      const q = m[1] || m[2] || m[3]; k.status('CONTACTING TFL');
      const s = await k.get(TFL + 'StopPoint/Search/' + enc(q) + '?modes=bus', { ttl: 86400 });
      const ms = (s.matches || []).slice(0, 3); if (!ms.length) throw new Error(`I can't find a London bus stop at ${q}`);
      const ids = new Set(), pos = {};
      const walk = n => { if (n.stopType === 'NaptanPublicBusCoachTram') { ids.add(n.naptanId); if (n.lat != null) pos[n.naptanId] = { lat: n.lat, lon: n.lon, letter: n.stopLetter || n.indicator, name: n.commonName } } (n.children || []).forEach(walk) };
      for (const x of ms) { if (/^490\d/.test(x.id)) { ids.add(x.id); if (x.lat != null) pos[x.id] = { lat: x.lat, lon: x.lon, name: x.name } } else walk(await k.get(TFL + 'StopPoint/' + x.id, { ttl: 86400 })) }
      const list = [...ids].slice(0, 6);
      if (!list.length) throw new Error(`no bus stops found at ${q}`);
      const arr = (await Promise.all(list.map(id => k.get(TFL + 'StopPoint/' + id + '/Arrivals', { ttl: 30 }).catch(() => [])))).flat().sort((a, b) => a.timeToStation - b.timeToStation);
      if (!arr.length) return k.say(`No buses are showing at ${ms[0].name} right now.`);
      const f = arr[0];
      const pts = list.filter(id => pos[id]).map(id => { const here = arr.filter(a => a.naptanId === id), nx = here[0], st = pos[id];
        return { lat: st.lat, lon: st.lon, label: `🚌 ${st.letter ? 'Stop ' + st.letter : st.name}${nx ? ` · ${nx.lineName} ${mins(nx.timeToStation)}` : ''}`, info: pinInfo(k, `${st.name}${st.letter ? ' (' + st.letter + ')' : ''}`, here.slice(0, 6).map(a => [a.lineName + ' → ' + a.destinationName, mins(a.timeToStation)])), color: nx && nx.timeToStation < 180 ? COL.green : nx ? COL.gold : COL.cyan, size: nx === f ? 1.6 : 1.1 } });
      const board = k.ui.list(arr.slice(0, 8).map(a => ({ title: `${a.lineName} → ${a.destinationName}`, sub: 'Stop ' + (a.platformName || a.stationName), meta: mins(a.timeToStation) })));
      await k.mapPoints('BUSES · ' + ms[0].name, pts, { kind: 'travel', zoom: 17, height: '38vh', html: k.ui.h(ms[0].name.replace(/\s+\/\s+/, ' / '), `Live arrivals at ${list.length} stop${list.length > 1 ? 's' : ''}`) + k.ui.gauge(Math.round(f.timeToStation / 60), 15, 'min to next bus', f.timeToStation < 120 ? COL.green : COL.amber) + board,
        after: k.ui.table(['Bus', 'To', 'Stop', 'Due'], arr.slice(0, 16).map(a => [a.lineName, a.destinationName, a.platformName || a.stationName, mins(a.timeToStation)])) });
      return k.say(`The next bus is the ${f.lineName} to ${f.destinationName}, ${f.timeToStation < 60 ? 'due now' : 'in ' + mins(f.timeToStation).replace('min', 'minutes')}, from stop ${f.platformName || f.stationName}.`);
    },
  },
  {
    id: 'tv_bikes', name: 'Santander bikes nearby', desc: 'London cycle hire docking stations near you or a place, with live bikes and spaces (TfL).',
    re: /^(?:santander |boris |tfl |hire |rental |london |cycle hire )?(?:bikes?|cycles?|bike docks?|docking stations?|bike points?|bike stations?) (?:near|around|at|by) (?:the )?(.+)$/,
    examples: ['santander bikes near me', 'boris bikes near waterloo', 'bike docks near the british museum'],
    async run(m, k) {
      const p = await londonPlace(k, m[1]); k.status('CONTACTING TFL');
      if (!(p.lat > 51.25 && p.lat < 51.75 && p.lon > -0.6 && p.lon < 0.35)) return k.say(`Santander Cycles only runs in London, and ${p.here ? 'you seem to be elsewhere' : p.name + ' is outside it'}. Try: boris bikes near Waterloo.`);
      const d = await k.get(`${TFL}Place?type=BikePoint&lat=${p.lat.toFixed(5)}&lon=${p.lon.toFixed(5)}&radius=600`, { ttl: 60 });
      const prop = (x, key) => +((x.additionalProperties || []).find(a => a.key === key) || {}).value || 0;
      const list = (d.places || []).map(x => ({ name: x.commonName, dist: x.distance, lat: x.lat, lon: x.lon, bikes: prop(x, 'NbBikes'), e: prop(x, 'NbEBikes'), free: prop(x, 'NbEmptyDocks') })).sort((a, b) => a.dist - b.dist).slice(0, 10);
      if (!list.length) return k.say(`I see no cycle hire docks within 600 metres of ${p.name}. The scheme only covers central London.`);
      const best = list.find(x => x.bikes > 0), tb = list.reduce((s, x) => s + x.bikes, 0), td = list.reduce((s, x) => s + x.bikes + x.free, 0);
      const pts = [{ lat: p.lat, lon: p.lon, label: p.here ? 'You' : p.name, info: pinInfo(k, p.name), color: COL.violet, size: 1 },
        ...list.map(x => ({ lat: x.lat, lon: x.lon, label: `🚲 ${x.bikes}${x.e ? ` (${x.e}⚡)` : ''} · ${x.name.split(',')[0]}`, info: pinInfo(k, x.name, [['Bikes', x.bikes], ['E-bikes', x.e], ['Free docks', x.free], ['Distance', Math.round(x.dist) + ' m']]), color: x.bikes === 0 ? COL.red : x.bikes < 3 ? COL.amber : COL.green, size: .6 + Math.min(2.2, x.bikes / 8) }))];
      await k.mapPoints('CYCLE HIRE · ' + p.name, pts, { kind: 'travel', zoom: 16, height: '46vh', html: k.ui.h(`Bikes near ${p.name}`, 'Live from TfL Santander Cycles') + k.ui.gauge(tb, td || 1, 'bikes docked nearby', COL.green),
        after: k.ui.list(list.map(x => ({ title: x.name, sub: `${x.bikes} bikes${x.e ? ` (${x.e} electric)` : ''} · ${x.free} free docks`, meta: Math.round(x.dist) + ' m' }))) });
      return k.say(best ? `The nearest dock with bikes is ${best.name}, ${Math.round(best.dist)} metres away, with ${best.bikes} available.` : 'Every nearby dock is empty at the moment, I\'m afraid.');
    },
  },
  {
    id: 'tv_drive', name: 'Driving distance and time', desc: 'Road distance and driving time between two places (OSRM).',
    re: /^(?:the )?(?:driving|road|drive) (?:distance|time|route|duration) (?:from|between) (.+?) (?:to|and) (.+)$|^how long (?:does it take |will it take |is it )?to drive from (.+?) to (.+)$|^how far is it to drive from (.+?) to (.+)$/,
    examples: ['driving distance from london to manchester', 'how long to drive from paris to lyon', 'how far is it to drive from berlin to munich'],
    async run(m, k) {
      k.status('ROUTING');
      const { a, b, km, h, path } = await route(k, m[1] || m[3] || m[5], m[2] || m[4] || m[6]);
      const breaks = Math.floor(h / 2);
      await k.mapPoints('DRIVE · ' + a.name + ' → ' + b.name, [
        { lat: a.lat, lon: a.lon, label: '🚗 ' + a.name, info: pinInfo(k, a.name, [['Start', a.country]]), color: COL.cyan, size: 1.3 },
        { lat: b.lat, lon: b.lon, label: `🏁 ${b.name} · ${hm(h)}`, info: pinInfo(k, b.name, [['Distance', n0(km) + ' km'], ['Driving', hm(h)]]), color: COL.gold, size: 1.5 },
      ], { kind: 'travel', zoom: 12, height: '44vh', lines: [path], html: k.ui.h(`${a.name} → ${b.name}`, 'Fastest road route, no traffic') + k.ui.big(hm(h), 'driving'), after: k.ui.kv([['Distance', n0(km) + ' km'], ['Miles', n0(km * 0.621371)], ['With breaks ≈', hm(h + breaks * 0.25)], ['Average', n0(km / h) + ' km/h'], ['Fuel at 7 L/100 km', Math.round(km * 0.07) + ' L']]) + k.ui.chips([`fuel cost for ${Math.round(km)} km`, `how far is ${b.name.toLowerCase()} from ${a.name.toLowerCase()}`]) });
      return k.say(`${a.name} to ${b.name} is ${n0(km)} kilometres by road, about ${hmSay(h)} without traffic${breaks ? ', more with a break or two' : ''}.`);
    },
  },
  {
    id: 'tv_fuel_cost', name: 'Fuel cost calculator', desc: 'Fuel needed and cost for a trip, by distance or by route, with your consumption and fuel price.',
    re: /^(?:the )?(?:fuel|petrol|gas|diesel) cost (?:for|of) (?:a |driving )?(\d+(?:\.\d+)?) ?(km|kilometres|kilometers|miles?)(?: trip| journey| drive)?(?: at (\d+(?:\.\d+)?) ?(l|litres|liters|mpg)(?:\/| per )?(?:100 ?km)?)?(?: (?:and|at) (\d+(?:\.\d+)?) (?:a|per) (?:litre|liter))?$|^(?:the )?(?:fuel|petrol|gas|diesel) cost (?:from|between) (.+?) (?:to|and) (.+)$|^how much (?:fuel|petrol|diesel) (?:do i need |will i need |to drive )?(?:for|from) (.+?) to (.+)$/,
    examples: ['fuel cost for 300 km', 'petrol cost for 200 miles at 45 mpg', 'fuel cost from london to edinburgh', 'fuel cost for 500 km at 6 l per 100km and 1.7 per litre'],
    async run(m, k) {
      let km, a, b, path;
      if (m[1]) km = +m[1] * (/^mile/.test(m[2]) ? 1.609344 : 1);
      else { const r = await route(k, m[6] || m[8], m[7] || m[9]); km = r.km; a = r.a; b = r.b; path = r.path }
      let l100 = k.store.get('fuel.l100', 7);
      if (m[3]) l100 = m[4] === 'mpg' ? 282.481 / +m[3] : +m[3];
      const price = m[5] ? +m[5] : k.store.get('fuel.price', 1.5);
      if (m[3]) k.store.set('fuel.l100', l100); if (m[5]) k.store.set('fuel.price', price);
      const litres = km * l100 / 100, cost = litres * price;
      const html = k.ui.h(a ? `${a.name} → ${b.name}` : `${n0(km)} km trip`, `${l100.toFixed(1)} L/100 km (${(282.481 / l100).toFixed(0)} mpg) at ${price.toFixed(2)} per litre`) + k.ui.big(cost.toFixed(2), 'one way') + k.ui.gauge(litres, 55, `L · ${(litres / 55).toFixed(1)} tanks of 55 L`, litres > 55 ? COL.amber : COL.green) +
        k.ui.kv([['Distance', n0(km) + ' km'], ['Fuel', litres.toFixed(1) + ' L'], ['Return trip', (cost * 2).toFixed(2)], ['Per 100 km', (l100 * price).toFixed(2)]]) + k.ui.note('Say "fuel cost for 300 km at 6 l per 100km and 1.65 per litre" to set your own car and price; I\'ll remember them.');
      if (a) await k.mapPoints('FUEL COST', [{ lat: a.lat, lon: a.lon, label: '⛽ ' + a.name, color: COL.cyan, size: 1.2 }, { lat: b.lat, lon: b.lon, label: `🏁 ${b.name} · ${cost.toFixed(2)}`, info: pinInfo(k, b.name, [['Distance', n0(km) + ' km'], ['Fuel', litres.toFixed(1) + ' L'], ['Cost', cost.toFixed(2)]]), color: COL.gold, size: 1.4 }], { kind: 'travel', zoom: 12, height: '36vh', lines: [path], html });
      else k.panel('FUEL COST', html, 'travel');
      return k.say(`That's about ${litres.toFixed(0)} litres of fuel, costing roughly ${cost.toFixed(2)} at ${price.toFixed(2)} a litre${a ? ` for the ${n0(km)} kilometres from ${a.name} to ${b.name}` : ''}.`);
    },
  },
];
export default skills;
