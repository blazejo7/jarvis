// Cinema: "what's on at the cinema tonight", "where's Dune showing near me", "anything good this weekend", "is there
// an English showing". Claude searches today's listings near where he is (no free showtimes API covers Chiang Mai and
// London alike) and hands them over; every film gets a poster from Wikipedia (fallback iTunes), every cinema is put
// on the map for a distance. The panel is a poster row with glowing showtime pills (skills/everyday/cinema.js).
import Anthropic from '@anthropic-ai/sdk';
import { registerTools } from '../tools.js';
import { localCity, nearOf, tzFor } from '../here.js';
import { rememberPlaces } from '../bookings/geo.js';

const client = () => process.env.ANTHROPIC_API_KEY ? (client.c ||= new Anthropic()) : null;
const MODEL = () => process.env.LIFE_MODEL || process.env.VOICE_MODEL || 'claude-haiku-5-5';
const UA = { 'user-agent': 'Jarvis/1.0 (personal assistant)' };
const getJSON = async (url, ms = 6000) => { const r = await fetch(url, { signal: AbortSignal.timeout(ms), headers: UA }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json() };
const latin = s => s && /^[\p{Script=Latin}\d\s,.'’()-]+$/u.test(s) ? s : '';
const str = description => ({ type: 'string', description });
const cut = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s };

const HANDOVER = {
  name: 'showings', strict: true,
  description: 'Hand over the films and showtimes you found. Call once, after searching.',
  input_schema: {
    type: 'object', additionalProperties: false, required: ['title', 'say', 'films'],
    properties: {
      title: str('Short panel title, e.g. "Tonight in Chiang Mai" or "Dune near you"'),
      say: str('One or two short spoken sentences: the best pick, where and the next time, like a friend. No lists.'),
      films: {
        type: 'array', description: 'Best first, 3-6 films (or 1-4 cinemas for one named film).',
        items: {
          type: 'object', additionalProperties: false, required: ['title', 'year', 'rating', 'runtime', 'genre', 'why', 'cinema', 'address', 'times', 'language'],
          properties: {
            title: str('Film title in English as listed'),
            year: str('Release year like "2026", or empty'),
            rating: str('Critic/audience score like "8.1 IMDb" or "92% RT", or empty'),
            runtime: str('Like "2h 46m", or empty'),
            genre: str('1-3 words, e.g. "Sci-fi epic"'),
            why: str('Max 16 words on why it is worth seeing'),
            cinema: str('Cinema name, e.g. "Major Cineplex Central Festival"'),
            address: str('Cinema street address with city'),
            times: { type: 'array', items: { type: 'string' }, description: 'Showtimes for the day asked, 24h "HH:MM", ascending' },
            language: str('Audio/subtitle note, e.g. "English, Thai subs", "Thai dub", "IMAX"'),
          },
        },
      },
    },
  },
};

const NO_TIMES = 'If that day\'s times are not published yet (early morning, a holiday), still hand over the films your search shows are running at those cinemas now, with times empty, and say the times are not up yet.';

async function reverse(lat, lon) {
  try {
    const g = await getJSON(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lon}&limit=1&lang=en`);
    const p = g.features?.[0]?.properties || {};
    const city = latin(p.city) || latin(p.county) || '';
    return { area: [latin(p.district) || latin(p.locality), city].filter(Boolean).join(', '), city };
  } catch { return {} }
}
async function locate(q, near) {
  try {
    const bias = near ? `&lat=${near.lat}&lon=${near.lon}` : '';
    const f = (await getJSON(`https://photon.komoot.io/api/?limit=1&lang=en${bias}&q=${encodeURIComponent(q)}`)).features?.[0];
    return f ? { lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], cc: (f.properties?.countrycode || '').toUpperCase() } : null;
  } catch { return null }
}
const km = (a, b) => { const R = 6371, r = x => x * Math.PI / 180, dLa = r(b.lat - a.lat), dLo = r(b.lon - a.lon); const h = Math.sin(dLa / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)) };

// Posters: Wikipedia "<Title> (<year> film)", "<Title> (film)", "<Title>" (only if it is a film page), then iTunes.
const posters = new Map();
const wiki = async t => { const j = await getJSON('https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(t.replace(/ /g, '_')), 4000); return j };
export async function posterFor(title, year = '') {
  const key = (title + '|' + year).toLowerCase();
  const hit = posters.get(key); if (hit && hit.until > Date.now()) return hit.v;
  let url = '';
  const tries = [...(year ? [`${title} (${year} film)`] : []), `${title} (film)`, title];
  for (const t of tries) {
    try {
      const j = await wiki(t);
      if (j.type === 'disambiguation') continue;
      if (t === title && !/film|movie/i.test((j.description || '') + ' ' + (j.extract || '').slice(0, 200))) continue;
      url = j.originalimage?.source || j.thumbnail?.source || ''; if (url) break;
    } catch { }
  }
  if (!url) {
    try {
      const j = await getJSON(`https://itunes.apple.com/search?media=movie&entity=movie&limit=1&term=${encodeURIComponent(title)}`, 4000);
      url = (j.results?.[0]?.artworkUrl100 || '').replace(/\/\d+x\d+bb\./, '/600x600bb.');
    } catch { }
  }
  posters.set(key, { v: url, until: Date.now() + 24 * 3600e3 });
  if (posters.size > 300) posters.delete(posters.keys().next().value);
  return url;
}

const cache = new Map();
/** Films and showtimes near the user. film: a title or ''. area: a place or '' for near them. day: "tonight", "Saturday"... */
export async function cinemaTimes({ film = '', area = '', day = '', near = null, home = '', tz = '' } = {}) {
  const c = client(); if (!c) throw new Error('my brain needs the Claude key to look up cinema times');
  film = cut(String(film || '').trim(), 80); area = cut(String(area || '').trim(), 80); day = cut(String(day || '').trim(), 40) || 'today';
  let center = null, where = area;
  if (!area && near) { center = near; const r = await reverse(near.lat, near.lon); where = r.area || r.city || home }
  if (!where) where = home || localCity();
  if (!where) throw new Error("I don't know where you are yet. Which city should I check?");
  if (!center) center = await locate(where);
  const key = [film.toLowerCase(), where.toLowerCase(), day.toLowerCase(), new Date().toISOString().slice(0, 10)].join('|');
  const hit = cache.get(key); if (hit && hit.until > Date.now()) return hit.v;

  const now = new Date().toLocaleString('en-GB', { timeZone: tz || undefined, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const ask = film
    ? `Where is "${film}" showing ${day} near ${where}? It is now ${now}. List the nearest cinemas showing it with that day's showtimes.`
    : `What's on at the cinemas near ${where} ${day}? It is now ${now}. Pick the 3-6 best films actually showing, each at the nearest good cinema, with that day's showtimes.`;
  const messages = [{ role: 'user', content: `${ask} Use the cinemas' own listings sites where possible (e.g. Major Cineplex, SF Cinema, Odeon, Cineworld, Vue, Picturehouse). Note the audio language and subtitles (Thai dub vs original English soundtrack matters). Search, then call showings. Never invent showtimes: if you could not confirm times, leave times empty.${film ? '' : ` ${NO_TIMES}`}` }];
  const tools = [{ type: 'web_search_20260318', name: 'web_search', max_uses: 2 }, HANDOVER];
  let got = null, again = false;
  for (let step = 0; step < 4 && !got; step++) {
    const res = await c.messages.create({ model: MODEL(), max_tokens: 3000, output_config: { effort: 'low' }, system: 'You are Jarvis\'s cinema scout. You find real current showtimes fast and hand them over with the showings tool.', tools, messages }, { timeout: 45000, maxRetries: 1 })
      .catch(e => { throw new Error(/timeout|timed out/i.test(e?.message) ? 'the cinema search took too long, try again in a moment' : 'my cinema search is unavailable right now') });
    const call = res.content.find(b => b.type === 'tool_use' && b.name === 'showings');
    // "What's on" handed over empty (early morning or a holiday, times not up yet): one more look for what's running.
    if (call && !film && !call.input?.films?.length && !again) {
      again = true;
      messages.push({ role: 'assistant', content: res.content }, { role: 'user', content: [{ type: 'tool_result', tool_use_id: call.id, content: `No films came through. ${NO_TIMES} Search once more if you need to, then call showings again.` }] });
      continue;
    }
    if (call) { got = call.input; break }
    messages.push({ role: 'assistant', content: res.content });
    if (res.stop_reason !== 'pause_turn') messages.push({ role: 'user', content: 'Now call showings with what you found.' });
  }
  if (!got?.films?.length) throw new Error(film ? `I couldn't find ${film} showing near ${where}` : `I couldn't find cinema listings for ${where}`);

  const spots = new Map();
  const films = await Promise.all(got.films.slice(0, 6).map(async (f, i) => {
    const ck = (f.cinema || '').toLowerCase();
    if (!spots.has(ck)) spots.set(ck, locate(`${f.cinema}, ${f.address}`, center).then(p => p || locate(f.address, center)));
    const [poster, pos] = await Promise.all([posterFor(f.title, f.year), spots.get(ck)]);
    const times = [...new Set((f.times || []).map(t => String(t).trim().replace('.', ':')).filter(t => /^\d{1,2}:\d{2}$/.test(t)).map(t => t.padStart(5, '0')))].sort();
    const out = { n: i + 1, ...f, times, poster, lat: pos?.lat ?? null, lon: pos?.lon ?? null };
    if (pos && center) { out.km = Math.round(km(center, pos) * 10) / 10; if (out.km > 80) { out.lat = out.lon = null; delete out.km } }
    out.maps = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`${f.cinema} ${f.address}`);
    return out;
  }));
  const v = { type: 'cinema', id: 'cinema', title: got.title || (film || 'At the cinema'), film, day, area: where, tz: tz || '', say: got.say, films, at: Date.now() };
  cache.set(key, { v, until: Date.now() + 3600e3 });
  if (cache.size > 100) cache.delete(cache.keys().next().value);
  return v;
}

registerTools([{
  name: 'cinema_times',
  description: 'Films and showtimes at cinemas near him, shown as a poster panel: "what\'s on at the cinema tonight", "where\'s Dune showing", "anything good this weekend", "is there an English showing". film/area/day may be empty.',
  input_schema: { type: 'object', properties: { film: str('Film title, or empty for what\'s on'), area: str('Place, or empty for near him'), day: str('"tonight", "tomorrow", "Saturday", "this weekend"; empty = today') } },
  async run(input = {}, ctx = {}) {
    try {
      const v = await cinemaTimes({ ...input, near: nearOf(ctx), home: ctx?.where?.city, tz: tzFor(ctx) });
      rememberPlaces(ctx?.sessionId, v.films.map(f => ({ n: f.n, name: f.cinema, address: f.address, lat: f.lat, lon: f.lon })));
      return { show: { tool: 'show_panel', input: v }, said_for_you: cut(v.say, 300), area: v.area,
        films: v.films.map(f => ({ n: f.n, title: cut(f.title, 60), cinema: cut(f.cinema, 60), times: f.times.join(' '), language: f.language || undefined, km: f.km, why: cut(f.why, 100) })),
        note: 'Posters are on screen. Say said_for_you. For "take me to the second one" call directions with to = N (N is the film number).' };
    } catch (e) { return { error: e.message } }
  },
}]);
