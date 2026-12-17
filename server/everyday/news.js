// News, by voice: "what's the news", "UK news", "news in Thailand", "anything on Chiang Mai", "business news",
// "football news", "anything on the steel industry". Real headlines (Google News RSS, keyless), enriched with
// pictures, direct links and standfirsts from Bing News RSS (also keyless). The web app shows a hero story with
// its picture fading into the dark and a cascading stream of headlines (skills/everyday/news.js); follow-ups
// "read me the second one" ask POST /api/everyday/news/story for a two or three sentence summary.
import Anthropic from '@anthropic-ai/sdk';
import { registerTools } from '../tools.js';
import { here, localTz, localCity } from '../here.js';
import { parseRss } from '../brief.js';

const client = process.env.ANTHROPIC_API_KEY ? new Anthropic() : null;
const MODEL = () => process.env.LIFE_MODEL || process.env.VOICE_MODEL || 'claude-haiku-5-5';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const get = async (url, ms = 6000) => { const r = await fetch(url, { headers: { 'user-agent': UA, 'accept-language': 'en-GB,en;q=0.8' }, signal: AbortSignal.timeout(ms), redirect: 'follow' }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.text() };

const EDITION = { GB: 'hl=en-GB&gl=GB&ceid=GB:en', US: 'hl=en-US&gl=US&ceid=US:en', AU: 'hl=en-AU&gl=AU&ceid=AU:en', IN: 'hl=en-IN&gl=IN&ceid=IN:en', IE: 'hl=en-IE&gl=IE&ceid=IE:en' };
// Topics that search better phrased a little wider.
const QUERY = { football: '(football OR "Premier League")', soccer: '(football OR "Premier League")', f1: '"Formula 1"', 'formula one': '"Formula 1"', ai: '"artificial intelligence" OR AI', crypto: '(crypto OR bitcoin)' };
const SECTION = { business: 'BUSINESS', money: 'BUSINESS', markets: 'BUSINESS', economy: 'BUSINESS', tech: 'TECHNOLOGY', technology: 'TECHNOLOGY', world: 'WORLD', international: 'WORLD', science: 'SCIENCE', health: 'HEALTH', entertainment: 'ENTERTAINMENT', showbiz: 'ENTERTAINMENT', celebrity: 'ENTERTAINMENT', sport: 'SPORTS', sports: 'SPORTS' };
// Places that have their own English edition; anywhere else is a search for its name.
const PLACE_CC = { uk: 'GB', 'u.k.': 'GB', britain: 'GB', 'great britain': 'GB', england: 'GB', 'united kingdom': 'GB', british: 'GB', home: 'GB', us: 'US', usa: 'US', america: 'US', 'united states': 'US', american: 'US', australia: 'AU', india: 'IN', ireland: 'IE' };
const COUNTRY_NAME = { GB: 'UK', US: 'US', AU: 'Australia', IN: 'India', IE: 'Ireland' };
// Where he is, from the device's time zone (a rough but dependable guide while he travels).
const TZ_COUNTRY = { 'Asia/Bangkok': 'Thailand', 'Asia/Ho_Chi_Minh': 'Vietnam', 'Asia/Singapore': 'Singapore', 'Asia/Kuala_Lumpur': 'Malaysia', 'Asia/Jakarta': 'Indonesia', 'Asia/Makassar': 'Bali', 'Asia/Manila': 'Philippines', 'Asia/Tokyo': 'Japan', 'Asia/Seoul': 'South Korea', 'Asia/Hong_Kong': 'Hong Kong', 'Asia/Dubai': 'UAE', 'Asia/Kolkata': 'India', 'Europe/Warsaw': 'Poland', 'Europe/Paris': 'France', 'Europe/Berlin': 'Germany', 'Europe/Madrid': 'Spain', 'Europe/Lisbon': 'Portugal', 'Europe/Rome': 'Italy', 'Europe/Amsterdam': 'Netherlands', 'Europe/Dublin': 'Ireland', 'Australia/Sydney': 'Australia', 'Australia/Melbourne': 'Australia' };
const ukTz = tz => !tz || /^Europe\/(London|Belfast|Guernsey|Jersey|Isle_of_Man)$/.test(tz);

const decode = s => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16))).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();

/** Bing News RSS: direct article links, a thumbnail and a standfirst per story. */
export function parseBing(xml, max = 20) {
  return [...String(xml).matchAll(/<item\b[\s\S]*?<\/item>/g)].slice(0, max).map(([it]) => {
    const tag = t => decode((it.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)) || [])[1]);
    let url = tag('link');
    try { const real = new URL(url).searchParams.get('url'); if (real) url = real } catch {}
    const img = tag('News:Image');
    return { title: tag('title').slice(0, 160), url, source: tag('News:Source'), at: Date.parse(tag('pubDate')) || 0, blurb: tag('description').slice(0, 400), image: img ? img.replace(/^http:/, 'https:') : '' };
  }).filter(x => x.title && /^https?:/.test(x.url));
}
const words = t => new Set(String(t).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 3));
const same = (a, b) => { const A = words(a), B = words(b); if (!A.size || !B.size) return 0; let n = 0; for (const w of A) if (B.has(w)) n++; return n / Math.min(A.size, B.size) };
export const agoShort = (at, now = Date.now()) => { const s = (now - at) / 1000; if (!at || !isFinite(s)) return ''; return s < 3600 ? Math.max(1, Math.round(s / 60)) + 'm ago' : s < 86400 ? Math.round(s / 3600) + 'h ago' : Math.round(s / 86400) + 'd ago' };

/** Work out which feeds answer the ask. Returns [{ label, google, bing, n }]. */
export function plan({ topic = '', region = '', where = {} } = {}) {
  topic = String(topic || '').toLowerCase().replace(/\b(the )?(latest|news|headlines|today'?s?|stories)\b/g, ' ').replace(/\s+/g, ' ').trim();
  region = String(region || '').trim();
  const rk = region.toLowerCase();
  const cc = PLACE_CC[rk] || (region ? '' : null);
  const tz = where.tz || localTz();
  const abroad = TZ_COUNTRY[tz] || (!ukTz(tz) && /\//.test(tz) ? tz.split('/').pop().replace(/_/g, ' ') : '');
  const city = where.city || localCity();
  const gn = (ed, path, q) => `https://news.google.com/rss${path || ''}?${EDITION[ed]}${q ? '&q=' + encodeURIComponent(q) : ''}`;
  const bing = (q, mkt = 'en-GB') => `https://www.bing.com/news/search?format=rss&mkt=${mkt}&q=${encodeURIComponent(q)}`;
  const sec = SECTION[topic];
  const tq = QUERY[topic] || topic;
  if (cc) { // a country with its own edition
    const ed = cc;
    return [{ label: topic ? cap(topic) : COUNTRY_NAME[ed], google: sec ? gn(ed, `/headlines/section/topic/${sec}`) : topic ? gn(ed, '/search', `${tq} when:3d`) : gn(ed), bing: bing(topic ? `${topic} ${COUNTRY_NAME[ed]}` : `${COUNTRY_NAME[ed]} news`, ed === 'US' ? 'en-US' : 'en-GB'), n: 16 }];
  }
  if (region) { // anywhere else: a search for the place (and the topic)
    const q = topic ? `${tq} ${region}` : region;
    return [{ label: topic ? `${cap(topic)} · ${cap(region)}` : cap(region), google: gn('GB', '/search', `${q} when:7d`), bing: bing(q), n: 16 }];
  }
  if (sec) return [{ label: cap(topic), google: gn('GB', `/headlines/section/topic/${sec}`), bing: bing(`${topic} news`), n: 16 }];
  if (topic) return [{ label: cap(topic), google: gn('GB', '/search', `${tq} when:2d`), bing: bing(topic), n: 16 }];
  // The general news: home (UK) first; while abroad, mixed with where he is.
  const out = [{ label: 'UK', google: gn('GB'), bing: bing('UK news'), n: abroad ? 9 : 16 }];
  if (abroad) out.push({ label: abroad, google: gn('GB', '/search', `${abroad} when:2d`), bing: bing(`${abroad} news`), n: 5 });
  if (abroad && city && city.toLowerCase() !== abroad.toLowerCase()) out.push({ label: city, google: gn('GB', '/search', `"${city}" when:7d`), bing: bing(`${city} ${abroad}`), n: 3 });
  return out;
}
const JUNK = /^(scores|fixtures|results|live departures|live arrivals|latest news|breaking news|news)\b|scores & fixtures|live departures|weather forecast$|brainteaser|crossword|wordle|\bquiz\b|^who am i\b|^guess /i;
const cap = s => String(s).replace(/\b\w/g, c => c.toUpperCase());

async function ogImage(url) {
  if (!url || /news\.google\.com/.test(url)) return '';
  try {
    const r = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(2500), redirect: 'follow' });
    const reader = r.body?.getReader?.(); let html = '';
    if (reader) { const dec = new TextDecoder(); while (html.length < 120000) { const { done, value } = await reader.read(); if (done) break; html += dec.decode(value, { stream: true }); if (/<\/head>/i.test(html)) break } reader.cancel().catch(() => {}) } else html = (await r.text()).slice(0, 120000);
    const m = html.match(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)(?::src)?["'][^>]*content=["']([^"']+)["']/i) || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["'](?:og:image|twitter:image)["']/i);
    const src = m ? decode(m[1]) : '';
    return /^https:\/\//.test(src) ? src : '';
  } catch { return '' }
}

const cache = new Map();
/** Headlines for a topic / region. Returns the panel spec (type 'news'). */
export async function newsHeadlines({ topic = '', region = '', where = {} } = {}) {
  const feeds = plan({ topic, region, where });
  const key = JSON.stringify(feeds.map(f => f.google));
  const hit = cache.get(key); if (hit && hit.until > Date.now()) return hit.v;
  const lists = await Promise.all(feeds.map(async f => {
    const [g, b] = await Promise.all([get(f.google).then(x => parseRss(x, 30)).catch(() => []), get(f.bing).then(x => parseBing(x, 25)).catch(() => [])]);
    // Google ranks the stories; Bing lends each a picture, a direct link and a standfirst when it has the same one.
    let items = g.map(x => { const m = b.find(y => same(x.title, y.title) >= .6); return { ...x, source: x.source || m?.source || 'News', image: m?.image || '', blurb: m?.blurb || '', direct: m?.url || '' } });
    if (!items.length) items = b.map(x => ({ ...x, direct: x.url }));
    // Fresh, real stories only: no week-old leftovers or section pages ("Scores & Fixtures", "Thailand News").
    items = items.filter(x => (!x.at || Date.now() - x.at < 10 * 864e5) && x.title.split(/\s+/).length >= 4 && !JUNK.test(x.title));
    return items.slice(0, f.n).map(x => ({ ...x, tag: feeds.length > 1 ? f.label : '' }));
  }));
  // Interleave the feeds in proportion (UK, UK, Thailand, UK, Chiang Mai ...) so the mix shows at a glance; drop repeats.
  const seen = new Set(), items = [];
  const order = lists.flatMap((l, f) => l.map((x, i) => ({ x, k: i / feeds[f].n + f * 1e-3 }))).sort((a, b) => a.k - b.k);
  for (const { x } of order) {
    const k = x.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 40); if (seen.has(k)) continue;
    seen.add(k); items.push(x); if (items.length >= 16) break;
  }
  if (!items.length) throw new Error('the news feeds are not answering just now');
  // A hero picture for the top stories: Bing's copy of the same story (picture, direct link, standfirst), else the
  // article's own og:image; all fetched briefly and in parallel.
  await Promise.all(items.slice(0, 5).map(async (x, i) => {
    if (!x.image || !x.direct) {
      const hits = await get(`https://www.bing.com/news/search?format=rss&mkt=en-GB&q=${encodeURIComponent(x.title.slice(0, 120))}`, 2500).then(t => parseBing(t, 8)).catch(() => []);
      const m = hits.find(y => same(x.title, y.title) >= .6);
      if (m) { x.image ||= m.image; x.direct ||= m.url; x.blurb ||= m.blurb }
    }
    if (!x.image && x.direct && i < 3) x.image = await ogImage(x.direct);
  }));
  const heroAt = items.slice(0, 5).findIndex(x => x.image);
  if (heroAt > 0) items.unshift(items.splice(heroAt, 1)[0]);
  const now = Date.now();
  const out = items.map((x, i) => ({ n: i + 1, title: x.title, source: x.source || 'News', ago: agoShort(x.at, now), at: x.at || 0, url: x.url, direct: x.direct || (/news\.google\.com/.test(x.url) ? '' : x.url), image: x.image || '', blurb: x.blurb || '', tag: x.tag || '' }));
  const label = feeds.length > 1 ? feeds.map(f => f.label).join(' · ') : feeds[0].label;
  const v = { type: 'news', id: 'news', kind: 'news', title: label, topic: String(topic || ''), region: String(region || ''), items: out, at: now };
  cache.set(key, { v, until: now + 5 * 60e3 });
  if (cache.size > 60) cache.delete(cache.keys().next().value);
  return v;
}

/** Plain text of an article page (paragraphs only), ~maxChars long. */
export function articleText(html, maxChars = 1500) {
  const body = String(html).replace(/<(script|style|noscript|svg|nav|footer|header|aside|form|figure)\b[\s\S]*?<\/\1>/gi, ' ');
  const paras = [...body.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map(m => decode(m[1])).filter(p => p.length > 60 && !/cookie|subscribe|sign up|newsletter|javascript|advertis/i.test(p));
  let out = '';
  for (const p of paras) { if (out.length + p.length > maxChars) { if (!out) out = p.slice(0, maxChars); break } out += (out ? '\n' : '') + p }
  return out;
}

/** Find the story's own page (Google links are redirect pages) and read it. */
export async function storyText({ url = '', title = '', source = '' } = {}) {
  let direct = /^https?:/.test(url) && !/news\.google\.com/.test(url) ? url : '', blurb = '';
  if (!direct && title) {
    const hits = await get(`https://www.bing.com/news/search?format=rss&mkt=en-GB&q=${encodeURIComponent(title.slice(0, 120))}`).then(x => parseBing(x, 10)).catch(() => []);
    const m = hits.map(h => ({ h, s: same(title, h.title) + (source && h.source === source ? .2 : 0) })).sort((a, b) => b.s - a.s)[0];
    if (m && m.s >= .5) { direct = m.h.url; blurb = m.h.blurb }
  }
  let text = '';
  if (direct) text = articleText(await get(direct, 6000).catch(() => ''));
  return { url: direct || url, title, source, text: text || blurb, blurb };
}

/** A two or three sentence spoken summary of one story. */
export async function storySummary(story) {
  const s = await storyText(story);
  const fallback = () => {
    const t = s.text || s.blurb; if (!t) return `I couldn't open that one, but the headline says: ${s.title}.`;
    return t.split(/(?<=[.!?])\s+/).slice(0, 3).join(' ').slice(0, 420);
  };
  if (!client || !s.text) return { ...s, summary: fallback() };
  try {
    const res = await client.messages.create({ model: MODEL(), max_tokens: 300, output_config: { effort: 'low' },
      system: 'You summarise a news story for a busy friend, spoken aloud: two or three short plain sentences, the facts that matter, no preamble, no "this article", no markdown.',
      messages: [{ role: 'user', content: `Headline: ${s.title}${s.source ? ` (${s.source})` : ''}\n\n${s.text}` }] });
    const t = res.content.filter(b => b.type === 'text').map(b => b.text).join(' ').trim();
    return { ...s, summary: t || fallback() };
  } catch { return { ...s, summary: fallback() } }
}

const whereOf = ctx => ({ tz: ctx?.where?.tz || here()?.tz || '', city: ctx?.where?.city || '' });

registerTools([{
  name: 'news_headlines',
  description: 'Real current headlines shown as a news panel: "what\'s the news", "UK news", "news in Thailand / Chiang Mai", "business / football / tech news", "anything on <topic>". topic and region may be empty (defaults: home + where the user is).',
  input_schema: { type: 'object', properties: { topic: { type: 'string', description: 'Subject, e.g. business, football, AI, steel prices; empty for general news' }, region: { type: 'string', description: 'Country or city, e.g. UK, Thailand, Chiang Mai; empty for default' } } },
  async run(input = {}, ctx) {
    try {
      const v = await newsHeadlines({ topic: input.topic, region: input.region, where: whereOf(ctx) });
      const top = v.items.slice(0, 3);
      return { show: { tool: 'show_panel', input: v }, headlines: v.items.slice(0, 8).map(x => `${x.n}. ${x.title} (${x.source}${x.ago ? ', ' + x.ago : ''}${x.tag ? ', ' + x.tag : ''})`),
        note: `The headlines are on screen. Mention the top story or two in one or two natural sentences (e.g. "Top story: ${top[0]?.title}."), don't read the list. They can say "read me the second one", "more" or "next".` };
    } catch (e) { return { error: `I couldn't get the news: ${e.message}` } }
  },
}, {
  name: 'news_story',
  description: 'Read one news story\'s article text so you can summarise it in two or three sentences: "tell me more about that story", "read me the first one". Give its url and title.',
  input_schema: { type: 'object', properties: { url: { type: 'string' }, title: { type: 'string' } }, required: ['title'] },
  async run(input = {}) {
    try {
      const s = await storyText({ url: input.url, title: input.title });
      if (!s.text) return { error: 'I could not open that article', title: s.title };
      return { title: s.title, source: s.source, text: s.text, note: 'Summarise this in two or three short spoken sentences.' };
    } catch (e) { return { error: `I couldn't read that story: ${e.message}` } }
  },
}]);

export function mount(app, auth) {
  app.post('/api/everyday/news', auth, async (req, res) => {
    try { const b = req.body || {}; res.json(await newsHeadlines({ topic: b.topic, region: b.region, where: { tz: b.tz || '', city: b.city || '' } })) }
    catch (e) { res.status(502).json({ error: e.message }) }
  });
  app.post('/api/everyday/news/story', auth, async (req, res) => {
    try { const b = req.body || {}; if (!b.title && !b.url) return res.status(400).json({ error: 'title or url required' }); res.json(await storySummary({ url: String(b.url || ''), title: String(b.title || '').slice(0, 200), source: String(b.source || '') })) }
    catch (e) { res.status(502).json({ error: e.message }) }
  });
}
