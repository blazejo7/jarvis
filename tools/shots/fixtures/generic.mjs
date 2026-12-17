// Generic renderers (ui/wm.js R.*) and inline holo() panels in index.html. Realistic data, long titles.
const o = s => new Function(`window.JarvisUI.open(${JSON.stringify(s)})`);
const text = { type: 'text', kind: 'text', title: 'Briefing', heading: 'Your Thursday in Chiang Mai',
  text: 'You have two calls before lunch: the supplier check-in at 10:30 and Marta from the Warsaw office at 11:15. Traffic on Superhighway 11 is light this morning.\n\nThe visa extension appointment at the immigration office on Promenada is at 14:00; bring the TM.7 form, two photos and 1,900 baht in cash. It usually takes about ninety minutes.\n\nDinner reservation at Huen Phen is confirmed for 19:30 for two.' };
const cards = { type: 'cards', kind: 'cards', title: 'Top stories', items: [
  { tag: 'Technology', title: 'EU agrees final text of AI liability directive after two-year standoff', text: 'Member states settle on a disclosure regime for high-risk systems; Parliament votes in February.', meta: 'Reuters · 2h ago', img: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/b7/Flag_of_Europe.svg/320px-Flag_of_Europe.svg.png' },
  { tag: 'Markets', title: 'Thai baht hits 14-month high against the dollar', text: 'Tourism receipts and a softer Fed path lift the currency past 32.4 per dollar.', meta: 'Bangkok Post · 4h ago' },
  { tag: 'Local', title: 'Chiang Mai air quality index drops below 50 for the first time this month', text: 'Northern winds clear the haze; officials warn burning season starts in February.', meta: 'Chiang Mai News · 6h ago' },
  { tag: 'Sport', title: 'Poland names squad for World Cup qualifiers in March', meta: 'ESPN · yesterday' },
] };
const list = { type: 'list', kind: 'list', title: 'Shopping list', items: ['Jasmine rice, 5 kg', 'Fish sauce (Squid brand)', { title: 'Coffee beans', text: 'Doi Chaang medium roast, whole bean' }, 'Limes', 'Toothpaste', 'AA batteries for the remote'] };
const table = { type: 'table', kind: 'table', title: 'Flights to Warsaw', columns: ['Airline', 'Departs', 'Arrives', 'Stops', 'Price'], rows: [
  ['Qatar Airways', 'Fri 01:55 CNX', 'Fri 13:40 WAW', '1 · DOH', '฿31,480'], ['Emirates', 'Fri 08:10 BKK', 'Fri 19:25 WAW', '1 · DXB', '฿28,950'],
  ['LOT Polish Airlines', 'Sat 23:30 BKK', 'Sun 06:10 WAW', 'Nonstop', '฿34,200'], ['Turkish Airlines', 'Fri 22:45 BKK', 'Sat 10:05 WAW', '1 · IST', '฿26,700'], ['Finnair', 'Sat 00:35 BKK', 'Sat 11:00 WAW', '1 · HEL', '฿29,310'] ] };
const tasks = { type: 'tasks', kind: 'tasks', title: 'Working on it', items: [
  { label: 'Search flights CNX → WAW for 9 January', status: 'done', detail: '14 options found across 6 airlines' },
  { label: 'Check visa rules for Polish passport re-entry', status: 'done' },
  { label: 'Compare hotel prices near Warsaw Old Town', status: 'running', detail: 'Booking.com, Agoda, hotels direct' },
  { label: 'Draft email to Marta with the itinerary', status: 'queued' },
  { label: 'Book airport transfer', status: 'failed', detail: 'Grab scheduled rides unavailable for that date' } ] };
const image = { type: 'image', kind: 'image', title: 'Doi Suthep', src: 'https://images.unsplash.com/photo-1528181304800-259b08848526?w=1400', caption: 'Wat Phra That Doi Suthep, the golden chedi above Chiang Mai, founded in 1383.' };
const slides = { type: 'slides', kind: 'slides', size: 'focus', title: 'Briefing · Chiang Mai', kicker: 'Chiang Mai', slides: [
  { h: 'Chiang Mai', text: 'The largest city in northern Thailand, founded in 1296 as the capital of the Lanna Kingdom.', b: ['Population about 1.2 million in the metro area', 'Over 300 Buddhist temples inside and around the old city', 'Gateway to Doi Inthanon, the highest peak in Thailand'], img: 'https://images.unsplash.com/photo-1528181304800-259b08848526?w=900' },
  { h: 'Climate', b: ['Cool season Nov-Feb', 'Burning season haze Feb-Apr', 'Monsoon May-Oct'] } ] };
const browser = { type: 'browser', kind: 'browser', size: 'focus', title: 'BROWSER · WIKIPEDIA', url: 'https://en.m.wikipedia.org/wiki/Chiang_Mai' };
// canned API answers so the shots don't depend on rate-limited public APIs
const canned = {
  'w/api.php': { query: { search: [
    { title: 'Chiang Mai', snippet: 'Chiang Mai is the largest city in northern Thailand' },
    { title: 'Chiang Mai province', snippet: 'Chiang Mai is the largest province of northern Thailand, bordered by Mae Hong Son and Myanmar' },
    { title: 'Wat Phra That Doi Suthep', snippet: 'A Theravada Buddhist temple in Chiang Mai Province, often referred to as Doi Suthep' },
    { title: 'Lan Na', snippet: 'The Lan Na Kingdom was an Indianized state centered in present-day Northern Thailand from the 13th to 18th centuries' },
    { title: 'Chiang Mai International Airport', snippet: 'An international airport serving Chiang Mai, the second-busiest outside Bangkok' } ] } },
  'page/summary': { title: 'Chiang Mai', description: 'City in northern Thailand', originalimage: { source: 'https://images.unsplash.com/photo-1528181304800-259b08848526?w=900' }, content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/Chiang_Mai' } },
    extract: "Chiang Mai, sometimes written as Chiengmai or Chiangmai, is the largest city in northern Thailand, the capital of Chiang Mai province and the second-largest city in Thailand by urban population. It is 700 km north of Bangkok in a mountainous region called the Thai highlands. Chiang Mai was founded in 1296 as the new capital of Lan Na, succeeding the former capital, Chiang Rai. The city's location on the Ping River and its proximity to major trading routes contributed to its historical importance." },
  'dictionaryapi': [{ word: 'serendipity', phonetic: '/ˌsɛɹ.ən.ˈdɪp.ɪ.ti/', meanings: [
    { partOfSpeech: 'noun', definitions: [{ definition: 'An unsought, unintended, and unexpected, but fortunate, discovery or learning experience that happens by accident.', example: 'Meeting her at the night market was pure serendipity.' }] },
    { partOfSpeech: 'noun', definitions: [{ definition: 'The faculty of making such discoveries; a knack for finding pleasant things without looking for them.' }] } ] }],
  'coingecko': { bitcoin: { usd: 98412.37, usd_24h_change: -2.314 } },
  'wheretheiss': { latitude: 14.21, longitude: 101.37, altitude: 418.6, velocity: 27593.2 },
  'er-api': { rates: { THB: 33.9935 } },
};
const stub = `const C=${JSON.stringify(canned)};const of=window.fetch;window.fetch=(u,...a)=>{for(const k in C)if(String(u).includes(k))return Promise.resolve(new Response(JSON.stringify(C[k]),{headers:{'content-type':'application/json'}}));return of(u,...a)};`;
const J = s => new Function(stub + `return window.J.${s}`);
export default [
  { name: 'gen-text', run: o(text) },
  { name: 'gen-cards', run: o(cards), wait: 4000 },
  { name: 'gen-list', run: o(list) },
  { name: 'gen-table', run: o(table) },
  { name: 'gen-tasks', run: o(tasks) },
  { name: 'gen-image', run: o(image), wait: 5000 },
  { name: 'gen-slides', run: o(slides), wait: 4500 },
  { name: 'gen-browser', run: o(browser), wait: 4500 },
  { name: 'gen-search', run: J("lookup('Chiang Mai')"), wait: 6000 },
  { name: 'gen-define', run: J("define('serendipity')"), wait: 4000 },
  { name: 'gen-crypto', run: J("crypto('bitcoin')"), wait: 4000 },
  { name: 'gen-fx', run: J("fx('2500','usd','thb')"), wait: 4000 },
  { name: 'gen-launch', run: J("openSite('netflix')"), wait: 2500 },
  { name: 'gen-iss', run: J('iss()'), wait: 7000 },
  { name: 'gen-text-red', theme: 'redglass', run: o(text) },
  { name: 'gen-search-red', theme: 'redglass', run: J("lookup('Chiang Mai')"), wait: 6000 },
  { name: 'gen-two', run: new Function(`window.JarvisUI.open(${JSON.stringify(text)});window.JarvisUI.open(${JSON.stringify(table)})`), wait: 4000 },
  { name: 'gen-three', run: new Function(`${stub}window.JarvisUI.open(${JSON.stringify(text)});window.JarvisUI.open(${JSON.stringify(tasks)});return window.J.crypto('bitcoin')`), wait: 5000 },
  { name: 'gen-four', run: new Function(`${stub}window.JarvisUI.open(${JSON.stringify(cards)});window.JarvisUI.open(${JSON.stringify(list)});window.J.define('serendipity');return window.J.fx('2500','usd','thb')`), wait: 5000 },
  { name: 'gen-stage', run: new Function(`window.JarvisUI.panelStyle('stage');setTimeout(()=>localStorage.setItem('jarvis.panelStyle','"holo"'),1500);window.JarvisUI.open(${JSON.stringify(text)})`) },
  { name: 'gen-tile', run: new Function(`window.JarvisUI.panelStyle('tile');setTimeout(()=>localStorage.setItem('jarvis.panelStyle','"holo"'),1500);window.JarvisUI.open(${JSON.stringify(cards)});window.JarvisUI.open(${JSON.stringify(table)})`), wait: 4000 },
];
