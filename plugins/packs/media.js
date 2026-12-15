// Media pack: TV (TVmaze), films and music (iTunes Search + Wikipedia + MusicBrainz),
// internet radio (radio-browser), podcasts (iTunes), books (Open Library), Hacker News, GitHub and Wikipedia's most read.
export const category = 'media';

const enc = encodeURIComponent;
const year = s => (s ? String(s).slice(0, 4) : '');
const mins = ms => (ms ? Math.round(ms / 60000) + ' min' : '');
const art = (u, n = 600) => (u ? u.replace(/\/\d+x\d+bb\./, `/${n}x${n}bb.`) : '');
const STYLE = `<style>.md-tr{display:flex;gap:12px;align-items:center;border-left:2px solid var(--c);padding:6px 10px;margin:6px 0;background:color-mix(in srgb,var(--c) 6%,transparent);animation:pkIn .45s both}
.md-tr img{width:64px;height:64px;object-fit:cover;flex:none;border:1px solid color-mix(in srgb,var(--c) 40%,transparent)}
.md-tr .t{flex:1;min-width:0}.md-tr b{display:block;color:#fff;font-size:16px}.md-tr span{opacity:.75;font-size:13px}
.md-tr audio,.md-pl audio{width:100%;height:34px;margin-top:4px}.md-pl{display:flex;gap:16px;align-items:center;flex-wrap:wrap;margin:8px 0}
.md-pl img{width:140px;height:140px;object-fit:cover;border:1px solid var(--c);box-shadow:0 0 18px color-mix(in srgb,var(--c) 50%,transparent)}
.md-pl .t{flex:1;min-width:200px}.md-st{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}
.md-st button{display:flex;gap:8px;align-items:center;background:color-mix(in srgb,var(--c) 6%,transparent);border:1px solid color-mix(in srgb,var(--c) 45%,transparent);color:#fff;padding:6px 10px;cursor:pointer;font:inherit;font-size:14px}
.md-st button img{width:26px;height:26px;object-fit:contain}.md-st button.on,.md-st button:hover{background:color-mix(in srgb,var(--c) 22%,transparent)}
.md-poster{display:flex;gap:18px;flex-wrap:wrap}.md-poster img{width:min(220px,40%);object-fit:cover;border:1px solid var(--c);box-shadow:0 0 22px color-mix(in srgb,var(--c) 45%,transparent);align-self:flex-start}
.md-poster .t{flex:1;min-width:220px}.md-vid{width:100%;max-height:60cqh;background:#000;border:1px solid var(--c)}</style>`;

// iTunes (403) and Wikipedia search (429) rate-limit bursts: retry once after a short pause.
async function it(k, url) {
  try { return await k.get(url, { ttl: 3600 }) } catch (e) { await new Promise(r => setTimeout(r, 2000)); return k.get(url, { ttl: 3600 }) }
}
// Wikipedia search: identify ourselves (Wikimedia allows Api-User-Agent from browsers) and back off on 429.
async function wiki(k, url) {
  const o = { ttl: 86400, headers: { 'Api-User-Agent': 'Jarvis-voice-assistant/1.0 (https://blazejo7.github.io/jarvis)' } };
  for (let i = 0; ; i++) { try { return await k.get(url, o) } catch (e) { if (i >= 2) throw e; await new Promise(r => setTimeout(r, 2000 * (i + 1))) } }
}
const tracksHtml = (k, list) => list.map((t, i) => `<div class="md-tr" style="animation-delay:${(i * .05).toFixed(2)}s">${t.img ? `<img src="${k.esc(t.img)}" alt="" loading="lazy">` : ''}<div class="t"><b>${k.esc(t.title)}</b><span>${k.esc(t.sub || '')}</span>${t.src ? `<audio controls preload="none" src="${k.esc(t.src)}"></audio>` : ''}</div></div>`).join('');
// Only one player at a time inside a panel.
function oneAtATime(wb) {
  wb.addEventListener('play', e => { if (typeof document === 'undefined') return; document.querySelectorAll('audio,video').forEach(a => { if (a !== e.target) a.pause() }) }, true);
}
function stopAll() { if (typeof document !== 'undefined') document.querySelectorAll('audio,video').forEach(a => a.pause()) }
const wsum = (k, key) => k.get('https://en.wikipedia.org/api/rest_v1/page/summary/' + enc(key.replace(/ /g, '_')), { ttl: 86400 });
// Find the Wikipedia page for q whose short description matches `kind` (title search only: full-text search is rate-limited).
async function wfind(k, q, kind) {
  const o = await wiki(k, `https://en.wikipedia.org/w/api.php?action=opensearch&limit=10&namespace=0&format=json&origin=*&search=${enc(q)}`);
  const titles = o[1] || []; if (!titles.length) return null;
  const d = await wiki(k, `https://en.wikipedia.org/w/api.php?action=query&prop=description&redirects=1&format=json&origin=*&titles=${enc(titles.join('|'))}`);
  const pages = Object.values(d.query?.pages || {}), byTitle = t => pages.find(p => p.title === t);
  const n = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ \(.*\)$/, '');
  const ok = titles.map(byTitle).filter(p => p && kind.test(p.description || ''));
  const hit = ok.find(p => n(p.title) === n(q)) || ok[0];
  return hit ? wsum(k, hit.title) : null;
}
const wikiFilm = (k, q) => wfind(k, q, /\bfilm\b/i);
// The artist the user most likely meant: the most frequent artistName among results that contain the query.
function mainArtist(results, q) {
  const n = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(), nq = n(q), c = {};
  for (const r of results) c[r.artistName] = (c[r.artistName] || 0) + (n(r.artistName) === nq ? 100 : n(r.artistName).includes(nq) ? 2 : 1);
  return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0];
}
// All albums of the artist the user meant (search, pick the artist, then look up their catalogue).
async function artistAlbums(k, q) {
  const r = await it(k, `https://itunes.apple.com/search?media=music&entity=album&attribute=artistTerm&limit=50&term=${enc(q)}`);
  const name = mainArtist(r.results, q), hit = r.results.find(x => x.artistName === name);
  if (!hit) return { results: [] };
  const l = await it(k, `https://itunes.apple.com/lookup?entity=album&limit=100&id=${hit.artistId}`).catch(() => null);
  const own = l ? l.results.filter(x => x.wrapperType === 'collection') : [];
  return { results: own.length ? own : r.results.filter(x => x.artistName === name) };
}
const html1 = s => String(s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

// ---------- TV ----------
async function tvShow(k, q, embeds = ['nextepisode']) {
  try { return await k.get(`https://api.tvmaze.com/singlesearch/shows?q=${enc(q)}${embeds.map(e => '&embed[]=' + e).join('')}`, { ttl: 1800 }) } catch { throw new Error(`I couldn't find a TV show called ${q}`) }
}
const CC = { uk: 'GB', 'united kingdom': 'GB', britain: 'GB', 'great britain': 'GB', england: 'GB', us: 'US', usa: 'US', america: 'US', 'the us': 'US', 'the usa': 'US', 'the uk': 'GB', 'united states': 'US', 'the united states': 'US', canada: 'CA', australia: 'AU', ireland: 'IE', germany: 'DE', france: 'FR', netherlands: 'NL', japan: 'JP', 'new zealand': 'NZ', spain: 'ES', italy: 'IT', sweden: 'SE', norway: 'NO', denmark: 'DK', poland: 'PL', brazil: 'BR', india: 'IN' };
const hhmm = s => s || '';

// ---------- radio ----------
const GENRES = 'jazz|smooth jazz|classical|rock|classic rock|pop|blues|country|hip hop|rap|chill|chillout|lounge|ambient|dance|electronic|house|techno|trance|reggae|metal|soul|funk|disco|indie|folk|latin|50s|60s|70s|80s|90s|oldies|christmas|lofi|lo-fi|talk|sport|sports|kids|piano|edm|r&b|rnb|gospel|punk|alternative|celtic|bollywood|k-pop|kpop|salsa|ska|world|easy listening|soundtrack|film score';
async function radioSearch(k, params) {
  const base = 'https://de1.api.radio-browser.info/json/stations/search?hidebroken=true&order=clickcount&reverse=true&limit=40&' + params;
  const list = await k.get(base, { ttl: 900 });
  const seen = new Set();
  return list.filter(s => s.url_resolved && /^https:/.test(s.url_resolved) && !seen.has(s.name.trim().toLowerCase()) && seen.add(s.name.trim().toLowerCase()))
    .sort((a, b) => (a.hls - b.hls)).slice(0, 14);
}
function radioPanel(k, title, stations, heading) {
  if (!stations.length) throw new Error('I found no working stations for that');
  const s0 = stations[0];
  const btn = (s, i) => `<button type="button" class="${i ? '' : 'on'}" data-src="${k.esc(s.url_resolved)}" data-hls="${s.hls ? 1 : 0}" data-name="${k.esc(s.name.trim())}">${s.favicon ? `<img src="${k.esc(s.favicon)}" alt="" loading="lazy" onerror="this.remove()">` : ''}${k.esc(s.name.trim())}</button>`;
  const meta = s => [s.tags && s.tags.split(',').slice(0, 4).join(', '), s.countrycode, s.codec && s.bitrate ? `${s.codec} ${s.bitrate} kbps` : s.codec].filter(Boolean).join(' · ');
  const wb = k.panel(title, `${STYLE}${k.ui.h(heading, 'Tap a station to switch.')}
    <div class="md-pl">${s0.favicon ? `<img src="${k.esc(s0.favicon)}" alt="" onerror="this.remove()">` : ''}<div class="t"><b class="md-now" style="font:700 22px Orbitron,sans-serif;color:#fff">${k.esc(s0.name.trim())}</b><p class="sub md-meta">${k.esc(meta(s0))}</p><audio class="md-radio" controls autoplay></audio></div></div>
    <div class="md-st">${stations.map(btn).join('')}</div>${k.ui.note('Stations from radio-browser.info, a community directory. Say “stop the radio” to stop.')}`, 'radio');
  const audio = wb.querySelector('.md-radio');
  let hls;
  const play = async (src, isHls) => {
    if (!audio || typeof document === 'undefined') return;
    stopAll(); if (hls) { hls.destroy(); hls = null }
    if (isHls && !audio.canPlayType('application/vnd.apple.mpegurl')) {
      try { await k.lib('https://cdn.jsdelivr.net/npm/hls.js@1/dist/hls.min.js'); if (window.Hls && window.Hls.isSupported()) { hls = new window.Hls(); hls.loadSource(src); hls.attachMedia(audio); audio.play().catch(() => {}); return } } catch {}
    }
    audio.src = src; audio.play().catch(() => {});
  };
  play(s0.url_resolved, s0.hls);
  wb.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-src]'); if (!b) return;
    wb.querySelectorAll('.md-st button').forEach(x => x.classList.toggle('on', x === b));
    const s = stations.find(x => x.url_resolved === b.dataset.src);
    const now = wb.querySelector('.md-now'), mt = wb.querySelector('.md-meta'); if (now) now.textContent = b.dataset.name; if (mt && s) mt.textContent = meta(s);
    play(b.dataset.src, b.dataset.hls === '1');
  });
  return s0;
}

// ---------- books ----------
const olCover = (id, size = 'M') => (id ? `https://covers.openlibrary.org/b/id/${id}-${size}.jpg` : '');
async function olSearch(k, q, extra = '') {
  const u = `https://openlibrary.org/search.json?${q}&limit=12&fields=key,title,author_name,first_publish_year,cover_i,number_of_pages_median,subject,ratings_average,edition_count${extra}`;
  try { return await k.get(u, { ttl: 3600 }) } catch { await new Promise(r => setTimeout(r, 1500)); return k.get(u, { ttl: 3600 }) }
}

export const skills = [
  // ===== TV =====
  {
    id: 'md_tv_search', name: 'Find TV shows', desc: 'Searches TV shows by topic or name.',
    re: /^(?:(?:search|find|look for|recommend)(?: for)? )?(?:some |me )?(?:good )?(?:tv|television) (?:shows|series|programmes|programs) (?:about|called|named|like|for|with) (.+)$/,
    examples: ['find tv shows about dragons', 'tv shows about detectives', 'search tv shows for cooking'],
    async run(m, k) {
      k.status('SEARCHING TVMAZE');
      const r = await k.get('https://api.tvmaze.com/search/shows?q=' + enc(m[1]), { ttl: 3600 });
      if (!r.length) return k.say(`I found no shows about ${m[1]}.`);
      k.panel('TV · ' + m[1], k.ui.h(`Shows for “${m[1]}”`, `${r.length} results from TVmaze`) + k.ui.list(r.slice(0, 10).map(({ show: s }) => ({ title: s.name, sub: [year(s.premiered), s.network?.name || s.webChannel?.name, (s.genres || []).join(', ')].filter(Boolean).join(' · '), meta: s.rating?.average ?? '', img: s.image?.medium, run: 'tv show ' + s.name.toLowerCase() }))), 'tv');
      return k.say(`I found ${r.length} shows. The top match is ${r[0].show.name}.`);
    },
  },
  {
    id: 'md_tv_show', name: 'TV show info', desc: 'Poster, summary, network, rating and next episode of a TV show.',
    re: /^(?:tell me about |what do you know about |info (?:on|about) |details (?:on|of|for) )?(?:the )?(?:tv|television) (?:show|series|programme|program) (.+)$/,
    examples: ['tell me about the tv show severance', 'tv show breaking bad', 'the tv series the bear'],
    async run(m, k) {
      k.status('CONTACTING TVMAZE');
      const s = await tvShow(k, m[1], ['nextepisode', 'previousepisode']);
      const nx = s._embedded?.nextepisode, pv = s._embedded?.previousepisode;
      k.panel('TV · ' + s.name, `${STYLE}<div class="md-poster">${s.image ? `<img src="${k.esc(s.image.original || s.image.medium)}" alt="">` : ''}<div class="t">${k.ui.h(s.name, [(s.genres || []).join(' · '), s.language].filter(Boolean).join(' · '))}${k.ui.kv([['Status', s.status], ['Premiered', s.premiered], ['Network', s.network?.name || s.webChannel?.name], ['Rating', s.rating?.average], ['Runtime', s.averageRuntime ? s.averageRuntime + ' min' : ''], ['Next', nx ? `${nx.airdate} S${nx.season}E${nx.number}` : '']])}${k.ui.p(html1(s.summary))}</div></div>${k.ui.chips([`cast of ${s.name.toLowerCase()}`, `episodes of ${s.name.toLowerCase()}`, `next episode of ${s.name.toLowerCase()}`])}${k.ui.links([['TVmaze', s.url], s.officialSite ? ['Official site', s.officialSite] : null].filter(Boolean))}`, 'tv');
      const net = s.network?.name || s.webChannel?.name;
      return k.say(`${s.name}${net ? ', on ' + net : ''}${s.premiered ? ', since ' + year(s.premiered) : ''}. ${nx ? `The next episode airs on ${nx.airdate}.` : s.status === 'Ended' ? 'The series has ended.' : pv ? `The latest episode aired on ${pv.airdate}.` : ''}`.trim());
    },
  },
  {
    id: 'md_tv_next', name: 'Next episode', desc: 'When the next episode of a TV show airs.',
    re: /^(?:when(?:'s| is) )?(?:the )?next episode of (.+?)(?: out| on)?$/,
    examples: ['when is the next episode of severance', "when's the next episode of the simpsons"],
    async run(m, k) {
      k.status('CONTACTING TVMAZE');
      const s = await tvShow(k, m[1], ['nextepisode', 'previousepisode']);
      const nx = s._embedded?.nextepisode, pv = s._embedded?.previousepisode, ep = nx || pv;
      const days = nx ? Math.round((new Date(nx.airstamp || nx.airdate) - Date.now()) / 864e5) : null;
      k.panel('NEXT · ' + s.name, `${STYLE}<div class="md-poster">${(ep?.image || s.image) ? `<img src="${k.esc((ep?.image || s.image).original || (ep?.image || s.image).medium)}" alt="">` : ''}<div class="t">${k.ui.h(s.name, nx ? 'Next episode' : 'No episode scheduled · latest shown')}${ep ? k.ui.big(nx ? (days <= 0 ? 'Today' : days === 1 ? 'Tomorrow' : `${days} days`) : ep.airdate, `S${ep.season}E${ep.number}`) + k.ui.kv([['Title', ep.name], ['Air date', ep.airdate], ['Time', ep.airtime], ['Network', s.network?.name || s.webChannel?.name], ['Runtime', ep.runtime ? ep.runtime + ' min' : '']]) + k.ui.p(html1(ep.summary)) : k.ui.p('No episode information.')}</div></div>`, 'tv');
      if (nx) return k.say(`The next episode of ${s.name}, ${nx.name}, airs on ${nx.airdate}${days > 1 ? `, in ${days} days` : ''}.`);
      return k.say(`Nothing new is scheduled for ${s.name}${pv ? `. The last episode aired on ${pv.airdate}` : ''}.`);
    },
  },
  {
    id: 'md_tv_cast', name: 'TV cast', desc: 'Cast and characters of a TV show, with photos.',
    re: /^(?:(?:show me |who(?: is|'s) in )?the cast (?:of|for)|cast (?:of|for)|who (?:stars|is) in the (?:tv )?(?:show|series)|who plays who in)(?: the (?:tv )?(?:show|series))? (.+)$/,
    examples: ['cast of severance', 'who stars in the show succession', 'the cast of the office'],
    async run(m, k) {
      k.status('CONTACTING TVMAZE');
      const s = await tvShow(k, m[1], ['cast']);
      const c = (s._embedded?.cast || []).slice(0, 16);
      if (!c.length) return k.say(`I have no cast list for ${s.name}.`);
      k.panel('CAST · ' + s.name, k.ui.h(s.name, `${c.length} main cast members`) + k.ui.grid(c.map(x => ({ src: x.person.image?.medium || x.character.image?.medium || 'https://static.tvmaze.com/images/no-img/no-img-portrait-text.png', caption: `${x.person.name} as ${x.character.name}`, href: x.person.url }))), 'tv');
      return k.say(`${s.name} stars ${c.slice(0, 3).map(x => x.person.name).join(', ')}${c.length > 3 ? ' and others' : ''}.`);
    },
  },
  {
    id: 'md_tv_episodes', name: 'Episode list', desc: 'Episodes of a TV show, by season.',
    re: /^(?:list |show me )?(?:the |all )?(?:episodes? (?:list |guide )?(?:of|for)) (.+?)(?: season (\d+))?$/,
    examples: ['episodes of severance season 2', 'list the episodes of the bear', 'episode guide for friends season 1'],
    async run(m, k) {
      k.status('CONTACTING TVMAZE');
      const s = await tvShow(k, m[1], []);
      const all = await k.get(`https://api.tvmaze.com/shows/${s.id}/episodes`, { ttl: 3600 });
      const seasons = [...new Set(all.map(e => e.season))];
      const sn = m[2] ? +m[2] : seasons[seasons.length - 1];
      const eps = all.filter(e => e.season === sn);
      if (!eps.length) return k.say(`${s.name} has no season ${sn}.`);
      k.panel(`EPISODES · ${s.name} S${sn}`, k.ui.h(`${s.name} · Season ${sn}`, `${eps.length} episodes · ${seasons.length} seasons in all`) + k.ui.list(eps.map(e => ({ title: `${e.number ?? '•'}. ${e.name}`, sub: [e.airdate, e.runtime ? e.runtime + ' min' : '', html1(e.summary).slice(0, 110)].filter(Boolean).join(' · '), meta: e.rating?.average ?? '', img: e.image?.medium, href: e.url }))) + k.ui.chips(seasons.filter(x => x !== sn).slice(-6).map(x => `episodes of ${s.name.toLowerCase()} season ${x}`)), 'tv');
      return k.say(`Season ${sn} of ${s.name} has ${eps.length} episodes, sir.`);
    },
  },
  {
    id: 'md_tv_tonight', name: "What's on TV", desc: "Tonight's TV schedule for your country (or a named one).",
    re: /^(?:what'?s|what is) on (?:the )?(?:tv|telly|television)(?: tonight| today| now| this evening)?(?: in (.+))?$|^(?:the )?(?:tv|television|telly) (?:schedule|guide|listings)(?: for tonight| tonight| today)?(?: in (.+))?$/,
    examples: ["what's on tv tonight", 'tv guide', "what's on tv tonight in the us"],
    async run(m, k) {
      k.status('READING THE TV GUIDE');
      const place = (m[1] || m[2] || '').trim();
      let cc = place ? CC[place] : null;
      if (place && !cc) { try { cc = (await k.geocode(place)).cc?.toUpperCase() } catch {} }
      if (!cc) { try { cc = (await k.here()).cc?.toUpperCase() } catch {} }
      cc = cc || 'GB';
      let r = await k.get('https://api.tvmaze.com/schedule?country=' + cc, { ttl: 1800 });
      if (!r.length && cc !== 'US') { cc = 'US'; r = await k.get('https://api.tvmaze.com/schedule?country=US', { ttl: 1800 }) }
      const eve = r.filter(e => (e.airtime || '') >= '18:00');
      const list = (eve.length >= 6 ? eve : r).sort((a, b) => (a.airtime || '').localeCompare(b.airtime || '')).slice(0, 30);
      if (!list.length) return k.say('The TV guide is empty for today.');
      k.panel('TV TONIGHT · ' + cc, k.ui.h(`On TV tonight · ${cc}`, `${r.length} episodes scheduled today`) + k.ui.list(list.map(e => ({ title: e.show.name, sub: [e.show.network?.name, e.name, e.season ? `S${e.season}E${e.number}` : ''].filter(Boolean).join(' · '), meta: hhmm(e.airtime), img: e.show.image?.medium, run: 'tv show ' + e.show.name.toLowerCase() }))), 'tv');
      const top = list.find(e => e.show.image) || list[0];
      return k.say(`${list.length} programmes this evening. ${top.show.name} is on at ${top.airtime || 'some point'}.`);
    },
  },
  {
    id: 'md_tv_streaming', name: 'New on streaming', desc: 'Episodes released on streaming services today.',
    re: /^(?:what'?s|what is) new on streaming(?: today| tonight| this week)?$|^(?:the )?(?:streaming|web tv) (?:schedule|releases|premieres)(?: today| tonight)?$|^new (?:on streaming|streaming releases)(?: today)?$/,
    examples: ["what's new on streaming today", 'streaming schedule', 'new streaming releases'],
    async run(m, k) {
      k.status('CHECKING STREAMING SERVICES');
      const d = new Date().toISOString().slice(0, 10);
      const r = await k.get('https://api.tvmaze.com/schedule/web?date=' + d, { ttl: 1800 });
      const seen = new Set(), list = r.filter(e => { const s = e._embedded?.show; if (!s || seen.has(s.id)) return false; seen.add(s.id); return true }).sort((a, b) => (b._embedded.show.weight || 0) - (a._embedded.show.weight || 0)).slice(0, 24);
      if (!list.length) return k.say('Nothing new on streaming today, it seems.');
      k.panel('STREAMING · TODAY', k.ui.h('New on streaming today', d) + k.ui.list(list.map(e => { const s = e._embedded.show; return { title: s.name, sub: [s.webChannel?.name || s.network?.name, e.name, e.season ? `S${e.season}E${e.number}` : ''].filter(Boolean).join(' · '), meta: s.rating?.average ?? '', img: s.image?.medium, run: 'tv show ' + s.name.toLowerCase() } })), 'tv');
      const s = list[0]._embedded.show;
      return k.say(`${list.length} shows have new episodes today, led by ${s.name}${s.webChannel ? ' on ' + s.webChannel.name : ''}.`);
    },
  },

  // ===== FILMS =====
  {
    id: 'md_top_movies', name: 'Top films', desc: 'The most popular films on iTunes right now.',
    re: /^(?:what are )?(?:the )?(?:top|most popular|best selling|bestselling|trending) (?:films|movies)(?: right now| this week| today| on itunes)?$|^(?:film|movie) charts?$/,
    examples: ['top movies', 'most popular films right now', 'film chart'],
    async run(m, k) {
      k.status('READING THE FILM CHART');
      const r = await k.get('https://itunes.apple.com/gb/rss/topmovies/limit=15/json', { ttl: 3600 });
      const e = r.feed.entry || [];
      k.panel('FILM CHART', k.ui.h('Top films', 'iTunes UK chart') + k.ui.grid(e.map((x, i) => ({ src: art(x['im:image'].slice(-1)[0].label.replace(/\/\d+x\d+bb\.png/, '/300x450bb.jpg')), caption: `${i + 1}. ${x['im:name'].label}`, href: x.link?.attributes?.href || x.id.label }))), 'film');
      return k.say(`Top of the film chart is ${e[0]['im:name'].label}, followed by ${e[1]['im:name'].label}.`);
    },
  },  {
    id: 'md_trailer', name: 'Film trailer', desc: 'Plays a film trailer.',
    re: /^(?:play |show me |watch )?(?:the )?(?:film |movie )?trailer (?:for|of|to) (?:the )?(?:film |movie )?(.+)$/,
    examples: ['trailer for inception', 'play the trailer for dune'],
    async run(m, k) {
      k.status('FINDING THE TRAILER');
      const q = m[1], norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      const [r, wk] = await Promise.all([
        it(k, `https://itunes.apple.com/search?limit=25&term=${enc(q)}`).catch(() => ({ results: [] })),
        wikiFilm(k, q).catch(() => null),
      ]);
      const f = r.results.find(x => x.kind === 'feature-movie' && x.previewUrl && norm(x.trackName).startsWith(norm(q)));
      const name = f?.trackName || wk?.title || k.cap(q);
      const yt = 'https://www.youtube.com/results?search_query=' + enc(name + ' official trailer');
      const poster = f ? art(f.artworkUrl100, 800) : wk?.thumbnail?.source;
      const wb = k.panel('TRAILER · ' + name, `${STYLE}${k.ui.h(name, f ? [year(f.releaseDate), f.primaryGenreName, f.artistName && 'dir. ' + f.artistName].filter(Boolean).join(' · ') : wk?.description || '')}${f ? `<video class="md-vid" controls autoplay playsinline poster="${k.esc(poster)}" src="${k.esc(f.previewUrl)}"></video>` : `<div class="md-poster">${poster ? `<img src="${k.esc(poster)}" alt="">` : ''}<div class="t">${k.ui.p(wk?.extract || '')}</div></div>`}${k.ui.links([['Trailer on YouTube', yt], wk && ['Wikipedia', wk.content_urls?.desktop?.page]].filter(x => x && x[1]))}`, 'film');
      oneAtATime(wb);
      return k.say(f ? `Rolling the trailer for ${name}.` : `I have no direct trailer for ${name}, sir. There's a YouTube link on the display.`);
    },
  },
  {
    id: 'md_film', name: 'Film info', desc: 'Poster, synopsis and details of a film.',
    re: /^(?:tell me about |what do you know about |info (?:on|about) |details (?:on|of|for) )?(?:the )?(?:film|movie) (.+)$/,
    examples: ['tell me about the film inception', 'movie the matrix', 'the film paddington 2'],
    async run(m, k) {
      k.status('CONSULTING THE ARCHIVES');
      const wk = await wikiFilm(k, m[1]);
      if (!wk) return k.say(`I couldn't find a film called ${m[1]}.`);
      const name = wk.title.replace(/ \((?:\d{4} )?(?:[a-z ]+ )?film\)$/i, '');
      k.panel('FILM · ' + name, `${STYLE}<div class="md-poster">${wk.thumbnail ? `<img src="${k.esc(wk.originalimage?.source || wk.thumbnail.source)}" alt="">` : ''}<div class="t">${k.ui.h(name, wk.description || '')}${k.ui.p(wk.extract || '')}</div></div>${k.ui.chips([`trailer for ${name.toLowerCase()}`])}${k.ui.links([['Wikipedia', wk.content_urls?.desktop?.page]])}`, 'film');
      return k.say(`${name}: ${wk.description || (wk.extract || '').split('. ')[0]}.`);
    },
  },




  // ===== MUSIC =====
  {
    id: 'md_top_albums', name: 'Album chart', desc: 'The top albums right now.',
    re: /^(?:show me |what are )?(?:the )?(?:(uk|us|itunes) )?(?:top albums|albums? charts?|best selling albums)(?: right now| this week| today)?$/,
    examples: ['top albums', 'the album chart'],
    async run(m, k) {
      k.status('READING THE CHARTS');
      const cc = m[1] === 'us' ? 'us' : 'gb';
      const r = await k.get(`https://itunes.apple.com/${cc}/rss/topalbums/limit=20/json`, { ttl: 3600 });
      const e = r.feed.entry || [];
      k.panel('ALBUM CHART', k.ui.h('Top albums', `iTunes ${cc.toUpperCase()}`) + k.ui.grid(e.map((x, i) => ({ src: art(x['im:image'].slice(-1)[0].label, 300), caption: `${i + 1}. ${x['im:name'].label} · ${x['im:artist'].label}`, href: x.link?.attributes?.href }))), 'music');
      return k.say(`The top album is ${e[0]['im:name'].label} by ${e[0]['im:artist'].label}.`);
    },
  },  {
    id: 'md_songs_by', name: 'Songs by an artist', desc: 'An artist\'s top songs with artwork and 30-second previews.',
    re: /^(?:play |show me |list |find )?(?:the |me )?(?:top |best |popular |greatest |some )?(?:songs|tracks|hits) (?:by|from) (.+)$/,
    examples: ['songs by adele', 'top songs by queen', 'play some songs by abba'],
    async run(m, k) {
      k.status('SEARCHING MUSIC');
      const r = await it(k, `https://itunes.apple.com/search?media=music&entity=song&limit=15&term=${enc(m[1])}`);
      const t = r.results.filter(x => x.previewUrl);
      if (!t.length) return k.say(`I found no songs by ${m[1]}.`);
      const wb = k.panel('SONGS · ' + t[0].artistName, STYLE + k.ui.h(t[0].artistName, '30-second previews · tap play') + tracksHtml(k, t.map(x => ({ title: x.trackName, sub: [x.collectionName, year(x.releaseDate)].filter(Boolean).join(' · '), img: art(x.artworkUrl100, 200), src: x.previewUrl }))) + k.ui.chips([`albums by ${t[0].artistName.toLowerCase()}`, `tell me about the artist ${t[0].artistName.toLowerCase()}`]), 'music');
      oneAtATime(wb);
      return k.say(`Here are ${t.length} songs by ${t[0].artistName}, sir. Tap any one for a preview.`);
    },
  },
  {
    id: 'md_albums_by', name: 'Albums by an artist', desc: 'An artist\'s albums with cover art.',
    re: /^(?:show me |list |find )?(?:the |all )?(?:albums?|records|discography) (?:by|from|of) (.+)$/,
    examples: ['albums by radiohead', 'discography of pink floyd'],
    async run(m, k) {
      k.status('SEARCHING MUSIC');
      const r = await artistAlbums(k, m[1]);
      const seen = new Set(), a = r.results.filter(x => { const n = x.collectionName.toLowerCase().replace(/\s*[([].*$/, ''); if (seen.has(n)) return false; seen.add(n); return true }).sort((x, y) => (y.releaseDate || '').localeCompare(x.releaseDate || '')).slice(0, 20);
      if (!a.length) return k.say(`I found no albums by ${m[1]}.`);
      k.panel('ALBUMS · ' + a[0].artistName, k.ui.h(a[0].artistName, `${a.length} albums, newest first · tap one for tracks`) + k.ui.list(a.map(x => ({ title: x.collectionName, sub: [year(x.releaseDate), x.primaryGenreName, x.trackCount ? x.trackCount + ' tracks' : ''].filter(Boolean).join(' · '), img: art(x.artworkUrl100, 200), run: `the album ${x.collectionName.toLowerCase()} by ${x.artistName.toLowerCase()}` }))), 'music');
      return k.say(`${a.length} albums by ${a[0].artistName}. The latest is ${a[0].collectionName}.`);
    },
  },
  {
    id: 'md_latest_album', name: 'Latest album', desc: 'An artist\'s newest release.',
    re: /^(?:what(?:'s| is) )?(?:the |their )?(?:latest|newest|new|most recent) (?:album|release|record|ep) (?:by|from) (.+)$/,
    examples: ["what's the latest album by taylor swift", 'newest album from coldplay'],
    async run(m, k) {
      k.status('SEARCHING MUSIC');
      const r = await artistAlbums(k, m[1]);
      const a = r.results.sort((x, y) => (y.releaseDate || '').localeCompare(x.releaseDate || ''))[0];
      if (!a) return k.say(`I found no releases by ${m[1]}.`);
      return k.run(`the album ${a.collectionName.toLowerCase()} by ${a.artistName.toLowerCase()}`);
    },
  },
  {
    id: 'md_album', name: 'Album tracks', desc: 'An album\'s cover and track list with previews.',
    re: /^(?:play |show me |tracks on |track ?list (?:for|of) )?(?:the )?album (.+?)(?: by (.+))?$/,
    examples: ['the album abbey road by the beatles', 'album rumours', 'tracks on the album nevermind'],
    async run(m, k) {
      k.status('SEARCHING MUSIC');
      const r = await it(k, `https://itunes.apple.com/search?media=music&entity=album&limit=5&term=${enc(m[1] + (m[2] ? ' ' + m[2] : ''))}`);
      const a = r.results[0]; if (!a) return k.say(`I couldn't find the album ${m[1]}.`);
      const l = await it(k, `https://itunes.apple.com/lookup?entity=song&id=${a.collectionId}`);
      const t = l.results.filter(x => x.wrapperType === 'track');
      const wb = k.panel('ALBUM · ' + a.collectionName, `${STYLE}<div class="md-poster"><img src="${k.esc(art(a.artworkUrl100, 600))}" alt=""><div class="t">${k.ui.h(a.collectionName, a.artistName)}${k.ui.kv([['Released', year(a.releaseDate)], ['Genre', a.primaryGenreName], ['Tracks', a.trackCount], ['Label', (a.copyright || '').replace(/^[℗©]\s*\d{4}\s*/, '').slice(0, 40)]])}</div></div>${tracksHtml(k, t.map(x => ({ title: `${x.trackNumber}. ${x.trackName}`, sub: mins(x.trackTimeMillis), src: x.previewUrl })))}${k.ui.links([['Apple Music', a.collectionViewUrl]])}`, 'music');
      oneAtATime(wb);
      return k.say(`${a.collectionName} by ${a.artistName}, ${year(a.releaseDate)}, ${a.trackCount} tracks.`);
    },
  },
  {
    id: 'md_lyrics', name: 'Song lyrics', desc: 'Shows a song with artwork and a preview, and links to its lyrics.',
    re: /^(?:show me |get |what are |find )?(?:the )?(?:lyrics|words) (?:to|for|of) (?:the song )?(.+?)(?: by (.+))?$/,
    examples: ['lyrics to yellow by coldplay', 'the lyrics of bohemian rhapsody'],
    async run(m, k) {
      k.status('FINDING THE SONG');
      let title = m[1], artist = m[2];
      const r = await it(k, `https://itunes.apple.com/search?media=music&entity=song&limit=1&term=${enc(title + (artist ? ' ' + artist : ''))}`).catch(() => ({ results: [] }));
      const t = r.results[0];
      if (!t) return k.say(`I couldn't find a song called ${title}, sir.`);
      artist = t.artistName; title = t.trackName.replace(/\s*[([].*$/, '');
      const q = enc(title + ' ' + artist);
      const wb = k.panel('SONG · ' + title, `${STYLE}<div class="md-pl"><img src="${k.esc(art(t.artworkUrl100, 600))}" alt=""><div class="t"><b style="font:700 22px Orbitron,sans-serif;color:#fff">${k.esc(t.trackName)}</b><p class="sub">${k.esc([t.artistName, t.collectionName, year(t.releaseDate)].filter(Boolean).join(' · '))}</p>${t.previewUrl ? `<audio controls preload="none" src="${k.esc(t.previewUrl)}"></audio>` : ''}</div></div>`
        + k.ui.links([['Lyrics on Genius', `https://genius.com/search?q=${q}`], ['Search lyrics', `https://www.google.com/search?q=${q}+lyrics`], t.trackViewUrl && ['Apple Music', t.trackViewUrl]].filter(Boolean))
        + k.ui.note('Lyrics are copyright, so I link to them rather than read them out.'), 'music');
      oneAtATime(wb);
      return k.say(`${title} by ${artist} is on the display, with a link to the lyrics.`);
    },
  },
  {
    id: 'md_artist_info', name: 'Artist profile', desc: 'Profile of a band or musician with photo, story and top songs.',
    re: /^(?:tell me about |info (?:on|about) |who (?:is|are|was|were) )?the (?:band|singer|rapper|musician|artist|group|composer|dj) (.+)$|^(?:band|artist|musician|singer) (?:info|profile|bio|biography) (?:for|on|of) (.+)$/,
    examples: ['tell me about the band radiohead', 'artist bio for bjork', 'who was the composer chopin'],
    async run(m, k) {
      const q = m[1] || m[2]; k.status('CONSULTING THE ARCHIVES');
      const [wk, songs] = await Promise.all([
        wfind(k, q, /\b(band|singer|musician|rapper|composer|group|songwriter|dj|duo|trio|artist|producer|pianist|guitarist|vocalist|orchestra)\b/i).catch(() => null),
        it(k, `https://itunes.apple.com/search?media=music&entity=song&attribute=artistTerm&limit=6&term=${enc(q)}`).catch(() => ({ results: [] })),
      ]);
      if (!wk && !songs.results.length) return k.say(`I don't know an artist called ${q}.`);
      const name = wk?.title.replace(/ \(.*\)$/, '') || songs.results[0].artistName;
      const s = songs.results.filter(x => x.previewUrl).slice(0, 5);
      const pic = wk?.originalimage?.source || wk?.thumbnail?.source || (s[0] && art(s[0].artworkUrl100, 400));
      const wb = k.panel('ARTIST · ' + name, `${STYLE}<div class="md-poster">${pic ? `<img src="${k.esc(pic)}" alt="">` : ''}<div class="t">${k.ui.h(name, wk?.description || '')}${s[0] ? k.ui.kv([['Genre', s[0].primaryGenreName], ['Known for', s[0].trackName]]) : ''}${wk?.extract ? k.ui.p(wk.extract) : ''}</div></div>${tracksHtml(k, s.map(x => ({ title: x.trackName, sub: x.collectionName, img: art(x.artworkUrl100, 200), src: x.previewUrl })))}${k.ui.chips([`songs by ${name.toLowerCase()}`, `albums by ${name.toLowerCase()}`])}${wk ? k.ui.links([['Wikipedia', wk.content_urls?.desktop?.page]]) : ''}`, 'music');
      oneAtATime(wb);
      return k.say(wk?.description ? `${name}, ${wk.description}.` : `${name}. A few of their songs are on the display.`);
    },
  },

  {
    id: 'md_charts', name: 'Music charts', desc: 'The top songs right now, with previews.',
    re: /^(?:show me |what are )?(?:the )?(?:(uk|us|american|british|itunes) )?(?:top (?:songs|singles|tracks|40|ten|10)|singles charts?|music charts?|pop charts?)(?: right now| this week| today)?$/,
    examples: ['top songs', 'the uk singles chart', 'music charts'],
    async run(m, k) {
      k.status('READING THE CHARTS');
      const cc = /us|american/.test(m[1] || '') ? 'us' : 'gb';
      const r = await k.get(`https://itunes.apple.com/${cc}/rss/topsongs/limit=20/json`, { ttl: 3600 });
      const e = r.feed.entry || [];
      const wb = k.panel('CHART · ' + cc.toUpperCase(), STYLE + k.ui.h(`Top songs · ${cc === 'gb' ? 'UK' : 'US'}`, 'iTunes chart · 30-second previews') + tracksHtml(k, e.map((x, i) => ({ title: `${i + 1}. ${x['im:name'].label}`, sub: x['im:artist']?.label, img: art(x['im:image'].slice(-1)[0].label, 200), src: (x.link || []).find?.(l => l.attributes?.type === 'audio/x-m4a')?.attributes?.href }))), 'music');
      oneAtATime(wb);
      return k.say(`Number one is ${e[0]['im:name'].label} by ${e[0]['im:artist'].label}.`);
    },
  },


  // ===== RADIO =====
  {
    id: 'md_radio_genre', name: 'Radio by genre', desc: 'Plays an internet radio station of a genre, with a station list.',
    re: new RegExp(`^(?:play|put on|stream|tune (?:in )?to|i want|find|listen to)(?: me)?(?: some)? (${GENRES})(?: music)? radio(?: stations?)?$|^(${GENRES}) radio(?: stations?)?$`),
    examples: ['play jazz radio', 'put on some classical radio', 'chill radio'],
    async run(m, k) {
      const g = (m[1] || m[2]).replace('lo-fi', 'lofi').replace('rnb', 'r&b').replace('kpop', 'k-pop').replace('chill', 'chillout').replace('chilloutout', 'chillout');
      k.status('TUNING IN');
      let st = await radioSearch(k, 'tagList=' + enc(g));
      if (st.length < 3) st = await radioSearch(k, 'tag=' + enc(g));
      const s = radioPanel(k, 'RADIO · ' + g, st, `${k.cap(g)} radio`);
      return k.say(`Playing ${s.name.trim()}, sir.`);
    },
  },
  {
    id: 'md_radio_country', name: 'Radio by country', desc: 'Popular radio stations of a country.',
    re: /^(?:(?:the )?(?:top|popular|best|most popular) )?radio stations? (?:in|from) (.+)$|^(?:play |put on )?(?:some )?radio from (.+)$/,
    examples: ['radio stations in france', 'top radio stations in japan', 'play radio from brazil'],
    async run(m, k) {
      const place = m[1] || m[2]; k.status('TUNING IN');
      const cc = CC[place] || (await k.geocode(place)).cc?.toUpperCase();
      if (!cc) throw new Error(`I don't know where ${place} is`);
      const st = await radioSearch(k, 'countrycode=' + cc);
      const s = radioPanel(k, 'RADIO · ' + place, st, `Radio · ${k.cap(place)}`);
      return k.say(`${st.length} stations from ${k.cap(place)}. Playing ${s.name.trim()}.`);
    },
  },
  {
    id: 'md_radio_station', name: 'Play a radio station', desc: 'Plays a named internet radio station.',
    re: /^(?:play|put on|stream|tune (?:in )?to|listen to)(?: the)? (?:radio station |station )?((?:bbc )?radio .+|.+ (?:radio|fm)(?: \d+)?|.+ \d{2,3}(?:\.\d)? ?fm)$/,
    examples: ['play bbc radio 1', 'play radio paradise', 'listen to kiss fm', 'tune in to the radio station classic fm'],
    async run(m, k) {
      const q = m[1].replace(/\bone\b/, '1').replace(/\btwo\b/, '2').replace(/\bthree\b/, '3').replace(/\bfour\b/, '4').replace(/\bsix\b/, '6');
      k.status('TUNING IN');
      let st = await radioSearch(k, 'name=' + enc(q));
      if (!st.length) st = await radioSearch(k, 'name=' + enc(q.replace(/\s*\b(?:radio|fm)\b\s*/g, ' ').trim()));
      if (!st.length) return k.say(`I couldn't find a station called ${m[1]}.`);
      const exact = st.findIndex(s => s.name.trim().toLowerCase() === q); if (exact > 0) st.unshift(...st.splice(exact, 1));
      const s = radioPanel(k, 'RADIO · ' + st[0].name.trim(), st, st[0].name.trim());
      return k.say(`Tuning in to ${s.name.trim()}.`);
    },
  },
  {
    id: 'md_radio_stop', name: 'Stop the radio', desc: 'Stops any radio, song or podcast that is playing.',
    re: /^(?:stop|pause|turn off|switch off|kill)(?: the)? (?:radio|music|song|podcast|stream|audio|trailer)$/,
    examples: ['stop the radio', 'turn off the music'],
    async run(m, k) { stopAll(); return k.say('Silence restored, sir.') },
  },

  // ===== PODCASTS =====
  {
    id: 'md_podcast_play', name: 'Play a podcast', desc: 'Plays the latest episodes of a podcast.',
    re: /^(?:play|listen to|put on)(?: the)?(?: latest| newest| last| new)?(?: episode of)?(?: the)? podcast (.+)$|^(?:play|listen to|put on) (?:the )?(?:latest|newest|last|new) episode of (?:the podcast )?(.+)$/,
    examples: ['play the podcast the rest is history', 'play the latest episode of serial', 'listen to the podcast no such thing as a fish'],
    async run(m, k) {
      const q = m[1] || m[2]; k.status('FINDING THE PODCAST');
      const r = await it(k, `https://itunes.apple.com/search?media=podcast&entity=podcast&limit=1&term=${enc(q)}`);
      const p = r.results[0]; if (!p) return k.say(`I couldn't find a podcast called ${q}.`);
      const l = await it(k, `https://itunes.apple.com/lookup?entity=podcastEpisode&limit=12&id=${p.collectionId}`);
      const eps = l.results.filter(x => x.wrapperType === 'podcastEpisode' && x.episodeUrl);
      if (!eps.length) return k.say(`${p.collectionName} has no playable episodes, I'm afraid.`);
      const e0 = eps[0];
      const wb = k.panel('PODCAST · ' + p.collectionName, `${STYLE}<div class="md-pl"><img src="${k.esc(p.artworkUrl600 || art(p.artworkUrl100))}" alt=""><div class="t">${k.ui.h(p.collectionName, p.artistName)}<b style="color:#fff">${k.esc(e0.trackName)}</b><p class="sub">${k.esc([e0.releaseDate?.slice(0, 10), mins(e0.trackTimeMillis)].filter(Boolean).join(' · '))}</p><audio controls autoplay preload="auto" src="${k.esc(e0.episodeUrl)}" style="width:100%"></audio></div></div>${tracksHtml(k, eps.slice(1).map(x => ({ title: x.trackName, sub: [x.releaseDate?.slice(0, 10), mins(x.trackTimeMillis)].filter(Boolean).join(' · '), src: x.episodeUrl })))}`, 'podcast');
      oneAtATime(wb);
      return k.say(`Playing the latest ${p.collectionName}: ${e0.trackName}.`);
    },
  },
  {
    id: 'md_podcast_search', name: 'Find podcasts', desc: 'Podcasts about any topic.',
    re: /^(?:find |search for |recommend |suggest )?(?:me )?(?:some |a |any )?(?:good )?podcasts? (?:about|on|for|called) (.+)$/,
    examples: ['podcasts about history', 'find me a podcast about space'],
    async run(m, k) {
      k.status('SEARCHING PODCASTS');
      const r = await it(k, `https://itunes.apple.com/search?media=podcast&entity=podcast&limit=14&term=${enc(m[1])}`);
      if (!r.results.length) return k.say(`I found no podcasts about ${m[1]}.`);
      k.panel('PODCASTS · ' + m[1], k.ui.h(`Podcasts · ${m[1]}`, 'Tap one to play its latest episode') + k.ui.list(r.results.map(p => ({ title: p.collectionName, sub: [p.artistName, p.primaryGenreName, p.trackCount ? p.trackCount + ' episodes' : ''].filter(Boolean).join(' · '), img: art(p.artworkUrl100, 200), run: 'play the podcast ' + p.collectionName.toLowerCase() }))), 'podcast');
      return k.say(`${r.results.length} podcasts. ${r.results[0].collectionName} looks the most promising.`);
    },
  },
  {
    id: 'md_top_podcasts', name: 'Top podcasts', desc: 'The most popular podcasts right now.',
    re: /^(?:what are )?(?:the )?(?:top|popular|most popular|trending|best) podcasts(?: right now| this week| today)?$|^podcast charts?$/,
    examples: ['top podcasts', 'most popular podcasts right now', 'podcast chart'],
    async run(m, k) {
      k.status('READING THE PODCAST CHART');
      const r = await k.get('https://itunes.apple.com/gb/rss/toppodcasts/limit=20/json', { ttl: 3600 });
      const e = r.feed.entry || [];
      k.panel('PODCAST CHART', k.ui.h('Top podcasts', 'Apple Podcasts UK · tap one to play') + k.ui.list(e.map((x, i) => ({ title: `${i + 1}. ${x['im:name'].label}`, sub: [x['im:artist']?.label, x.category?.attributes?.label].filter(Boolean).join(' · '), img: x['im:image'].slice(-1)[0].label, run: 'play the podcast ' + x['im:name'].label.toLowerCase() }))), 'podcast');
      return k.say(`The top podcast is ${e[0]['im:name'].label}.`);
    },
  },

  // ===== BOOKS =====
  {
    id: 'md_books_by', name: 'Books by an author', desc: 'An author\'s best-known books with covers.',
    re: /^(?:list |show me |find )?(?:the |all )?(?:books|novels|works) (?:by|written by|from) (.+)$|^what (?:books|novels) (?:has|did) (.+?) (?:write|written)$/,
    examples: ['books by terry pratchett', 'novels by jane austen', 'what books has neil gaiman written'],
    async run(m, k) {
      const a = m[1] || m[2]; k.status('CONSULTING OPEN LIBRARY');
      const r = await olSearch(k, 'author=' + enc(a), '&sort=editions');
      const seen = new Set(), b = r.docs.filter(d => { const t = d.title.toLowerCase(); if (seen.has(t)) return false; seen.add(t); return true });
      if (!b.length) return k.say(`I found no books by ${a}.`);
      const name = b[0].author_name?.[0] || k.cap(a);
      k.panel('BOOKS · ' + name, k.ui.h(name, `${r.numFound} works in Open Library · most read first`) + k.ui.grid(b.filter(d => d.cover_i).map(d => ({ src: olCover(d.cover_i), caption: `${d.title}${d.first_publish_year ? ' (' + d.first_publish_year + ')' : ''}`, href: 'https://openlibrary.org' + d.key }))) + k.ui.chips(b.slice(0, 4).map(d => 'tell me about the book ' + d.title.toLowerCase())), 'books');
      return k.say(`${name} wrote ${r.numFound} works by Open Library's count. Best known: ${b.slice(0, 3).map(d => d.title).join(', ')}.`);
    },
  },
  {
    id: 'md_book_cover', name: 'Book cover', desc: 'Shows a book\'s cover, large.',
    re: /^(?:show me )?(?:the )?(?:book cover (?:of|for)|cover (?:of|for) the (?:book|novel))(?: the book)? (.+)$/,
    examples: ['book cover for dune', 'show me the cover of the book the hobbit'],
    async run(m, k) {
      k.status('CONSULTING OPEN LIBRARY');
      const r = await olSearch(k, 'q=' + enc(m[1]));
      const b = r.docs.find(d => d.cover_i); if (!b) return k.say(`I couldn't find a cover for ${m[1]}.`);
      k.panel('COVER · ' + b.title, k.ui.h(b.title, (b.author_name || []).join(', ')) + k.ui.img(olCover(b.cover_i, 'L'), b.title), 'books');
      return k.say(`The cover of ${b.title}${b.author_name ? ' by ' + b.author_name[0] : ''}.`);
    },
  },
  {
    id: 'md_book', name: 'Book info', desc: 'A book\'s cover, author, year, rating and description.',
    re: /^(?:tell me about |find |info (?:on|about) |what do you know about |look for )?the (?:book|novel) (.+)$|^(?:book|novel) (?:info|details|summary) (?:for|on|of) (.+)$/,
    examples: ['tell me about the book dune', 'the novel middlemarch', 'book info for the hobbit'],
    async run(m, k) {
      const q = m[1] || m[2]; k.status('CONSULTING OPEN LIBRARY');
      const r = await olSearch(k, 'q=' + enc(q));
      const b = r.docs[0]; if (!b) return k.say(`I couldn't find a book called ${q}.`);
      const w = await k.get(`https://openlibrary.org${b.key}.json`, { ttl: 86400 }).catch(() => ({}));
      const desc = typeof w.description === 'string' ? w.description : w.description?.value || '';
      k.panel('BOOK · ' + b.title, `${STYLE}<div class="md-poster">${b.cover_i ? `<img src="${k.esc(olCover(b.cover_i, 'L'))}" alt="">` : ''}<div class="t">${k.ui.h(b.title, (b.author_name || []).join(', '))}${k.ui.kv([['First published', b.first_publish_year], ['Pages', b.number_of_pages_median], ['Rating', b.ratings_average ? k.num(b.ratings_average, 1) + ' / 5' : ''], ['Editions', b.edition_count]])}${desc ? k.ui.p(desc.split(/\r?\n\r?\n|-{5,}/)[0].replace(/\[(.+?)\]\(.+?\)/g, '$1').slice(0, 900)) : ''}${b.subject ? k.ui.note(b.subject.slice(0, 8).join(' · ')) : ''}</div></div>${b.author_name ? k.ui.chips([`books by ${b.author_name[0].toLowerCase()}`]) : ''}${k.ui.links([['Open Library', 'https://openlibrary.org' + b.key]])}`, 'books');
      return k.say(`${b.title}${b.author_name ? ', by ' + b.author_name[0] : ''}${b.first_publish_year ? ', first published in ' + b.first_publish_year : ''}.`);
    },
  },
  {
    id: 'md_books_subject', name: 'Books on a subject', desc: 'Recommended books on any subject or genre.',
    re: /^(?:recommend |suggest |find )?(?:me )?(?:some |a few )?(?:good )?(?:books|novels|reads) (?:about|on) (.+)$|^(?:recommend|suggest)(?: me)?(?: some| a few)?(?: good)? (.+?) (?:books|novels)$/,
    examples: ['books about dragons', 'recommend some fantasy books', 'suggest a few good science fiction novels'],
    async run(m, k) {
      const s = (m[1] || m[2]).replace(/^sci-?fi$/, 'science fiction'); k.status('CONSULTING OPEN LIBRARY');
      const r = await k.get(`https://openlibrary.org/subjects/${enc(s.replace(/\s+/g, '_'))}.json?limit=16`, { ttl: 86400 });
      let list = (r.works || []).map(w => ({ title: w.title, author: w.authors?.[0]?.name, cover: w.cover_id, key: w.key, year: w.first_publish_year }));
      if (list.length < 4) { const q = await olSearch(k, 'q=' + enc(s), '&sort=rating'); list = q.docs.map(d => ({ title: d.title, author: d.author_name?.[0], cover: d.cover_i, key: d.key, year: d.first_publish_year })) }
      if (!list.length) return k.say(`I found no books about ${s}.`);
      k.panel('BOOKS · ' + s, k.ui.h(`Books · ${k.cap(s)}`, 'From Open Library') + k.ui.grid(list.filter(b => b.cover).map(b => ({ src: olCover(b.cover), caption: `${b.title}${b.author ? ' · ' + b.author : ''}`, href: 'https://openlibrary.org' + b.key }))), 'books');
      return k.say(`A few on ${s}: ${list.slice(0, 3).map(b => b.title).join(', ')}.`);
    },
  },
  {
    id: 'md_books_trending', name: 'Trending books', desc: 'The books most read on Open Library today.',
    re: /^(?:what are )?(?:the )?(?:trending|popular|most popular|hot) books(?: today| this week| right now)?$|^what(?:'s| is| are) (?:everyone|people) reading(?: right now| today| this week)?$/,
    examples: ['trending books', 'popular books this week', "what's everyone reading"],
    async run(m, k) {
      k.status('CONSULTING OPEN LIBRARY');
      const per = /week/.test(m[0]) ? 'weekly' : 'daily';
      const r = await k.get(`https://openlibrary.org/trending/${per}.json?limit=18`, { ttl: 3600 });
      const w = (r.works || []).filter(x => x.cover_i);
      if (!w.length) return k.say('Nothing is trending on Open Library just now.');
      k.panel('TRENDING BOOKS', k.ui.h('Trending books', `Open Library · ${per}`) + k.ui.grid(w.map(b => ({ src: olCover(b.cover_i), caption: `${b.title}${b.author_name ? ' · ' + b.author_name[0] : ''}`, href: 'https://openlibrary.org' + b.key }))), 'books');
      return k.say(`Trending now: ${w[0].title}${w[0].author_name ? ' by ' + w[0].author_name[0] : ''}, and ${w[1]?.title || 'others'}.`);
    },
  },

  // ===== WEB =====
  {
    id: 'md_hn', name: 'Hacker News', desc: 'The top stories on Hacker News.',
    re: /^(?:what'?s (?:on|trending on) |top stories (?:on|from) |show me )?hacker ?news(?: top stories| front page)?$|^(?:top |best )?(?:hn|hacker news) (?:stories|posts)$/,
    examples: ['hacker news', 'top stories on hacker news', "what's trending on hacker news"],
    async run(m, k) {
      k.status('READING HACKER NEWS');
      const ids = (await k.get('https://hacker-news.firebaseio.com/v0/topstories.json', { ttl: 300 })).slice(0, 15);
      const items = (await Promise.all(ids.map(id => k.get(`https://hacker-news.firebaseio.com/v0/item/${id}.json`, { ttl: 300 }).catch(() => null)))).filter(Boolean);
      k.panel('HACKER NEWS', k.ui.h('Hacker News', 'Front page') + k.ui.list(items.map(s => { let host = ''; try { host = s.url ? new URL(s.url).hostname.replace(/^www\./, '') : 'news.ycombinator.com' } catch {} return { title: s.title, sub: `${host} · ${s.descendants || 0} comments · by ${s.by}`, meta: (s.score || 0) + '▲', href: s.url || `https://news.ycombinator.com/item?id=${s.id}` } })), 'web');
      return k.say(`Top of Hacker News: ${items[0].title}.`);
    },
  },
  {
    id: 'md_github', name: 'Trending on GitHub', desc: 'The most-starred new GitHub repositories this week.',
    re: /^(?:show me |what are )?(?:the )?(?:trending|hot|popular new|top new) (?:github )?(?:repos|repositories|projects)(?: on github)?(?: this week| today| this month)?$|^github trending(?: this week| today)?$|^what'?s trending on github$/,
    examples: ['trending github repos', 'github trending', 'trending repositories this month'],
    async run(m, k) {
      k.status('SCANNING GITHUB');
      const days = /month/.test(m[0]) ? 30 : /today/.test(m[0]) ? 1 : 7;
      const since = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
      const r = await k.get(`https://api.github.com/search/repositories?q=created:%3E${since}&sort=stars&order=desc&per_page=15`, { ttl: 1800 });
      const it_ = r.items || []; if (!it_.length) return k.say('GitHub is quiet today.');
      k.panel('GITHUB · TRENDING', k.ui.h('Trending on GitHub', `New repositories since ${since}, by stars`) + k.ui.list(it_.map(x => ({ title: x.full_name, sub: [x.language, (x.description || '').slice(0, 120)].filter(Boolean).join(' · '), meta: '★ ' + k.num(x.stargazers_count), img: x.owner?.avatar_url, href: x.html_url }))), 'web');
      return k.say(`The hottest new repository is ${it_[0].full_name}, with ${k.num(it_[0].stargazers_count)} stars.`);
    },
  },
  {
    id: 'md_wiki_mostread', name: 'Most read on Wikipedia', desc: 'The most-read Wikipedia articles of the day.',
    re: /^(?:what are )?(?:the )?(?:most read|most viewed|most popular|top|trending|popular) (?:wikipedia )?(?:articles|pages)(?: on wikipedia)?(?: today| yesterday)?$|^what(?:'s| is) trending on wikipedia$/,
    examples: ['most read wikipedia articles today', "what's trending on wikipedia", 'top wikipedia pages'],
    async run(m, k) {
      k.status('READING WIKIPEDIA');
      const d = new Date(Date.now() - 864e5), p = n => String(n).padStart(2, '0');
      const r = await k.get(`https://en.wikipedia.org/api/rest_v1/feed/featured/${d.getUTCFullYear()}/${p(d.getUTCMonth() + 1)}/${p(d.getUTCDate())}`, { ttl: 3600 });
      const a = (r.mostread?.articles || []).filter(x => !/^(Main_Page|Special:)/.test(x.title)).slice(0, 15);
      if (!a.length) return k.say('Wikipedia has not published its figures yet.');
      k.panel('WIKIPEDIA · MOST READ', k.ui.h('Most read on Wikipedia', r.mostread.date ? r.mostread.date.slice(0, 10) : '') + k.ui.list(a.map(x => ({ title: x.normalizedtitle || x.titles?.normalized, sub: x.description || '', meta: k.num(x.views), img: x.thumbnail?.source, href: x.content_urls?.desktop?.page }))), 'web');
      return k.say(`The most read article on Wikipedia was ${a[0].normalizedtitle || a[0].titles?.normalized}, with ${k.num(a[0].views)} views.`);
    },
  },
];
export default skills;
