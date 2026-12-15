// Culture pack: art from the Art Institute of Chicago, the Met and the Cleveland Museum of Art (all open access),
// poetry (PoetryDB, public domain), Bible (bible-api.com) and Quran (alquran.cloud) verses, Nobel laureates
// (Nobel Prize API with a Wikidata fallback), and local data for mythology, world wonders and famous landmarks
// (pictures from Wikidata/Commons).
export const category = 'culture';

const enc = encodeURIComponent;
const AIC = 'https://api.artic.edu/api/v1/artworks';
const AIC_F = 'id,title,artist_title,artist_display,date_display,medium_display,dimensions,place_of_origin,description,credit_line,department_title,image_id';
const aicImg = id => `https://www.artic.edu/iiif/2/${id}/full/843,/0/default.jpg`;
const CMA = 'https://openaccess-api.clevelandart.org/api/artworks/';
const MET = 'https://collectionapi.metmuseum.org/public/collection';
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const dayIndex = () => Math.floor(Date.now() / 864e5);
// Wikimedia asks clients to identify themselves (browsers drop User-Agent; Api-User-Agent is allowed by CORS).
const WD = { ttl: 604800, headers: { 'Api-User-Agent': 'Jarvis-voice-assistant/1.0 (https://blazejo7.github.io/jarvis)', 'User-Agent': 'Jarvis-voice-assistant/1.0 (https://blazejo7.github.io/jarvis)' } };
const wait = ms => new Promise(r => setTimeout(r, ms));

const STYLE = `<style>
.cu-g{columns:4 190px;column-gap:12px;margin:10px 0}
.cu-g figure{break-inside:avoid;margin:0 0 12px;cursor:pointer;animation:pkIn .5s both;position:relative}
.cu-g img{width:100%;display:block;min-height:80px;background:color-mix(in srgb,var(--c) 8%,transparent);border:1px solid color-mix(in srgb,var(--c) 40%,transparent);transition:transform .25s,box-shadow .25s}
.cu-g figure:hover img{transform:scale(1.02);box-shadow:0 0 22px color-mix(in srgb,var(--c) 60%,transparent)}
.cu-g figcaption{margin-top:5px;font-size:13px;line-height:1.3}.cu-g figcaption b{display:block;color:#fff;font-size:14px;font-style:italic}.cu-g figcaption span{opacity:.72}
.cu-g .ph{display:flex;align-items:center;justify-content:center;aspect-ratio:1;font:700 42px Orbitron,sans-serif;color:var(--c);border:1px solid color-mix(in srgb,var(--c) 40%,transparent);background:color-mix(in srgb,var(--c) 8%,transparent)}
.cu-hero{width:100%;max-height:64cqh;object-fit:contain;display:block;margin:8px auto;border:1px solid color-mix(in srgb,var(--c) 40%,transparent);box-shadow:0 0 30px color-mix(in srgb,var(--c) 35%,transparent);animation:pkIn .6s both;background:#000}
.cu-cap{font-size:16px;margin:4px 0 8px}.cu-cap i{color:#fff;font-size:20px}
.cu-poem{white-space:pre-wrap;font:19px/1.6 Georgia,'Times New Roman',serif;color:#fff;margin:12px 0;padding:6px 18px;border-left:3px solid var(--warn);animation:pkIn .6s both}
.cu-ar{direction:rtl;text-align:right;font:28px/1.9 'Amiri','Scheherazade New','Noto Naskh Arabic',serif;color:#fff;margin:10px 0}
.cu-ay{border-left:2px solid var(--c);padding:6px 12px;margin:8px 0;background:color-mix(in srgb,var(--c) 5%,transparent);animation:pkIn .45s both}
.cu-ay .n{font:600 11px Orbitron,sans-serif;color:var(--c);letter-spacing:.1em}.cu-ay .ar{font-size:24px}
</style>`;

// ---------- art helpers ----------
// Item: {src, title, artist, date, run, href}
const gallery = (k, items) => `<div class="cu-g">${items.map((x, i) => `<figure data-run="${k.esc(x.run)}" style="animation-delay:${(i * .04).toFixed(2)}s"><img src="${k.esc(x.src)}" alt="${k.esc(x.title)}" loading="lazy" onerror="this.closest('figure').remove()"><figcaption><b>${k.esc(x.title)}</b><span>${k.esc([x.artist, x.date].filter(Boolean).join(' · '))}</span></figcaption></figure>`).join('')}</div>`;
const fromAic = a => ({ src: aicImg(a.image_id), title: a.title, artist: a.artist_title || (a.artist_display || '').split('\n')[0], date: a.date_display, run: `chicago artwork ${a.id}`, museum: 'Art Institute of Chicago' });
const cmaArtist = a => (a.creators?.[0]?.description || a.culture?.[0] || '').replace(/\s*\(.*\)\s*$/, '');
const fromCma = a => ({ src: a.images?.web?.url, title: a.title, artist: cmaArtist(a), date: a.creation_date, run: `cleveland artwork ${a.id}`, museum: 'Cleveland Museum of Art' });
const fromMet = o => ({ src: o.primaryImageSmall, title: o.title, artist: o.artistDisplayName || o.culture || o.period, date: o.objectDate, run: `met object ${o.objectID}`, museum: 'The Met' });

async function aicSearch(k, q, n = 40) {
  const d = await k.get(`${AIC}/search?q=${enc(q)}&limit=${n}&fields=${AIC_F}`, { ttl: 3600 });
  return (d.data || []).filter(a => a.image_id);
}
async function cmaSearch(k, params) {
  const d = await k.get(`${CMA}?has_image=1&${params}`, { ttl: 3600 });
  return (d.data || []).filter(a => a.images?.web?.url);
}
async function metObjects(k, ids, n = 12) {
  const out = await Promise.all(ids.slice(0, n).map(id => k.get(`${MET}/v1/objects/${id}`, { ttl: 86400 }).catch(() => null)));
  return out.filter(o => o && o.primaryImageSmall);
}
async function metSearch(k, params, n = 12) {
  const d = await k.get(`${MET}/v1.1/search?hasImages=true&limit=${n + 8}&${params}`, { ttl: 3600 });
  return metObjects(k, d.objectIDs || [], n + 8).then(a => a.slice(0, n));
}

// One big artwork with its label.
function detail(k, a) {
  const meta = [['Artist', a.artist], ['Date', a.date], ['Medium', a.medium], ['Dimensions', a.dims], ['Origin', a.origin], ['Department', a.dept], ['Collection', a.museum]];
  const html = `${STYLE}<img class="cu-hero" src="${k.esc(a.big || a.src)}" alt="${k.esc(a.title)}">`
    + `<div class="cu-cap"><i>${k.esc(a.title)}</i>${a.artistFull || a.artist ? ` <span style="opacity:.8">· ${k.esc(a.artistFull || a.artist)}</span>` : ''}${a.date ? ` <span style="opacity:.8">· ${k.esc(a.date)}</span>` : ''}</div>`
    + k.ui.kv(meta.filter(m => m[1]).map(([l, v]) => [l, String(v).slice(0, 80)]))
    + (a.desc ? k.ui.p(k.strip(a.desc).replace(/\s+/g, ' ').trim().slice(0, 900)) : '')
    + (a.credit ? k.ui.note(a.credit) : '')
    + k.ui.links([[`View at ${a.museum}`, a.href], a.big && ['Full-size image', a.big]].filter(x => x && x[1]))
    + k.ui.chips([a.artist && !/unknown/i.test(a.artist) ? `paintings by ${a.artist.toLowerCase()}` : null, 'random artwork', 'artwork of the day'].filter(Boolean));
  k.panel('ART · ' + a.title, html, 'art');
}
const by = a => a.artist && a.artist.length < 40 && !/unknown|unidentified|[:;]/i.test(a.artist) ? ` by ${a.artist}` : '';
const aicDetail = d => ({ title: d.title, artist: d.artist_title || (d.artist_display || '').split('\n')[0], artistFull: (d.artist_display || '').replace(/\n/g, ' · '), date: d.date_display, medium: d.medium_display, dims: (d.dimensions || '').split(';')[0], origin: d.place_of_origin, dept: d.department_title, desc: d.description, credit: d.credit_line, museum: 'Art Institute of Chicago', big: d.image_id && aicImg(d.image_id), href: `https://www.artic.edu/artworks/${d.id}` });
const cmaDetail = d => ({ title: d.title, artist: cmaArtist(d), artistFull: d.creators?.[0]?.description, date: d.creation_date, medium: d.technique, dims: (d.measurements || '').split(';')[0], origin: (d.culture || []).join(', '), dept: d.department, desc: d.description || d.fun_fact, credit: d.creditline, museum: 'Cleveland Museum of Art', big: d.images?.web?.url, href: d.url });
const metDetail = o => ({ title: o.title, artist: o.artistDisplayName || o.culture, artistFull: [o.artistDisplayName, o.artistDisplayBio].filter(Boolean).join(', '), date: o.objectDate, medium: o.medium, dims: (o.dimensions || '').split('\n')[0], origin: [o.culture, o.country].filter(Boolean).join(', '), dept: o.department, credit: o.creditLine, museum: 'The Met', big: o.primaryImage || o.primaryImageSmall, src: o.primaryImageSmall, href: o.objectURL });

// Wikidata/Commons pictures for a list of English Wikipedia titles (one SPARQL query; Wikipedia's own API rate-limits).
async function wdImages(k, titles, width = 400) {
  const q = `SELECT ?t (SAMPLE(?img) AS ?i) WHERE { VALUES ?t { ${titles.map(t => JSON.stringify(t) + '@en').join(' ')} } ?a schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?t . ?item wdt:P18 ?img } GROUP BY ?t`;
  try {
    const d = await k.get('https://query.wikidata.org/sparql?format=json&query=' + enc(q), WD);
    return Object.fromEntries(d.results.bindings.map(b => [b.t.value, b.i.value.replace(/^http:/, 'https:') + '?width=' + width]));
  } catch { return {} }
}
const wpLink = t => 'https://en.wikipedia.org/wiki/' + enc(t.replace(/ /g, '_'));
const cardGallery = (k, items) => `<div class="cu-g">${items.map((x, i) => `<figure ${x.run ? `data-run="${k.esc(x.run)}"` : ''} style="animation-delay:${(i * .04).toFixed(2)}s">${x.src ? `<img src="${k.esc(x.src)}" alt="${k.esc(x.title)}" loading="lazy">` : `<div class="ph">${k.esc(x.title[0])}</div>`}<figcaption><b>${k.esc(x.title)}</b><span>${k.esc(x.sub || '')}</span></figcaption></figure>`).join('')}</div>`;

// ---------- poetry ----------
const POET = 'https://poetrydb.org';
function poemPanel(k, p, chips = []) {
  const lines = p.lines || [], cut = lines.length > 120;
  k.panel('POEM · ' + p.title, `${STYLE}${k.ui.h(p.title, p.author + ' · ' + lines.length + ' lines')}<div class="cu-poem">${k.esc((cut ? lines.slice(0, 120) : lines).join('\n'))}</div>${cut ? k.ui.note(`First 120 of ${lines.length} lines.`) : ''}${k.ui.links([['Read more by ' + p.author, wpLink(p.author)]])}${k.ui.chips(chips.length ? chips : ['random poem', `poem by ${p.author.toLowerCase()}`])}${k.ui.note('Public domain text from PoetryDB.')}`, 'poem');
}

// ---------- scripture ----------
const VOTD = ['john 3:16', 'jeremiah 29:11', 'philippians 4:13', 'romans 8:28', 'psalm 23:1-4', 'proverbs 3:5-6', 'isaiah 40:31', 'joshua 1:9', 'matthew 11:28-30', 'romans 12:2', 'galatians 5:22-23', '1 corinthians 13:4-7', 'psalm 46:1', 'hebrews 11:1', 'matthew 6:33', '2 timothy 1:7', 'philippians 4:6-7', 'psalm 119:105', 'isaiah 41:10', 'john 14:6', 'romans 5:8', 'ephesians 2:8-9', 'psalm 27:1', 'micah 6:8', 'matthew 5:14-16', 'john 16:33', 'lamentations 3:22-23', 'colossians 3:23', 'psalm 37:4', 'james 1:5', 'proverbs 16:3', 'romans 15:13', '1 john 4:19', 'matthew 22:37-39', 'psalm 121:1-2', 'isaiah 26:3', 'john 1:1-5', 'ecclesiastes 3:1-8', 'romans 8:38-39', '2 corinthians 5:17'];
async function biblePanel(k, ref, title) {
  let d;
  try { d = await k.get('https://bible-api.com/' + (ref[0] === '?' ? ref : enc(ref).replace(/%3F/, '?').replace(/%3D/, '=')), { ttl: ref[0] === '?' ? 0 : 86400 }) } catch (e) { if (/404/.test(e.message)) throw new Error(`I couldn't find ${ref} in the Bible`); throw e }
  const vs = d.verses || [];
  const body = vs.length > 1 ? vs.slice(0, 60).map(v => `<sup style="color:var(--c);font-family:Orbitron,sans-serif;font-size:11px">${v.verse}</sup> ${k.esc(v.text.trim())}`).join(' ') : k.esc((d.text || '').trim());
  k.panel((title || 'BIBLE') + ' · ' + d.reference, `${STYLE}${k.ui.h(d.reference, d.translation_name)}<div class="cu-poem" style="white-space:normal">${body}</div>${vs.length > 60 ? k.ui.note(`First 60 of ${vs.length} verses.`) : ''}${k.ui.chips(['verse of the day', 'random bible verse', 'bible passage psalm 23'])}${k.ui.note((d.translation_note || 'Public domain') + ' · bible-api.com')}`, 'scripture');
  return d;
}
const QED = 'quran-uthmani,en.sahih';
async function quranAyah(k, ref, title) {
  const d = await k.get(`https://api.alquran.cloud/v1/ayah/${enc(ref)}/editions/${QED}`, { ttl: 86400 }).catch(e => { throw new Error(/40\d/.test(e.message) ? `there is no verse ${ref} in the Quran` : e.message) });
  const [ar, en] = d.data, s = en.surah;
  k.panel((title || 'QURAN') + ` · ${s.englishName} ${s.number}:${en.numberInSurah}`, `${STYLE}${k.ui.h(`${s.englishName} (${s.englishNameTranslation}) ${s.number}:${en.numberInSurah}`, `${s.name} · ${s.revelationType} · Juz ${en.juz}`)}<div class="cu-ar">${k.esc(ar.text)}</div><div class="cu-poem" style="white-space:normal">${k.esc(en.text)}</div>${k.ui.chips([`surah ${s.number}`, 'random quran verse', 'quran verse of the day'])}${k.ui.note('Translation: Saheeh International · alquran.cloud')}`, 'scripture');
  return { s, en };
}
function lev(a, b) {
  const m = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) m[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return m[a.length][b.length];
}
const surahKey = s => norm(s).replace(/^(?:al|an|ar|as|at|ad|adh|az|ash|ath) /, '').replace(/[^a-z]/g, '').replace(/ee/g, 'i').replace(/([a-z])\1+/g, '$1').replace(/ou?/g, 'u');

// ---------- Nobel ----------
const NOBEL = { physics: ['phy', 'Q38104', 'Physics'], chemistry: ['che', 'Q44585', 'Chemistry'], medicine: ['med', 'Q80061', 'Physiology or Medicine'], literature: ['lit', 'Q37922', 'Literature'], peace: ['pea', 'Q35637', 'Peace'], economics: ['eco', 'Q47170', 'Economic Sciences'] };
const nobelCat = c => !c ? null : /phys/.test(c) && !/physiol/.test(c) ? 'physics' : /chem/.test(c) ? 'chemistry' : /med|physiol/.test(c) ? 'medicine' : /lit/.test(c) ? 'literature' : /peace/.test(c) ? 'peace' : /econ/.test(c) ? 'economics' : null;
async function nobelWikidata(k, year, cat) {
  const aws = (cat ? [cat] : Object.keys(NOBEL)).map(c => 'wd:' + NOBEL[c][1]).join(' ');
  const q = `SELECT ?p ?aw (SAMPLE(?n) AS ?name) (SAMPLE(?img) AS ?image) (SAMPLE(?w) AS ?why) (SAMPLE(?c) AS ?coord) (SAMPLE(?bl) AS ?born) WHERE { VALUES ?aw { ${aws} } ?p p:P166 ?s . ?s ps:P166 ?aw ; pq:P585 ?d . FILTER(YEAR(?d) = ${year}) ?p rdfs:label ?n . FILTER(LANG(?n) = "en") OPTIONAL { ?p wdt:P18 ?img } OPTIONAL { ?s pq:P6208 ?w . FILTER(LANG(?w) = "en") } OPTIONAL { { ?p wdt:P19 ?bp } UNION { ?p wdt:P159 ?bp } ?bp wdt:P625 ?c ; rdfs:label ?bl . FILTER(LANG(?bl) = "en") } } GROUP BY ?p ?aw`;
  const d = await k.get('https://query.wikidata.org/sparql?format=json&query=' + enc(q), { ...WD, ttl: 86400 });
  const catOf = id => Object.keys(NOBEL).find(c => NOBEL[c][1] === id.split('/').pop());
  return d.results.bindings.map(b => {
    const pt = /Point\(([-\d.]+) ([-\d.]+)\)/.exec(b.coord?.value || '');
    return { name: b.name.value, cat: catOf(b.aw.value), why: b.why?.value, img: b.image ? b.image.value.replace(/^http:/, 'https:') + '?width=300' : '', place: b.born?.value, lat: pt ? +pt[2] : null, lon: pt ? +pt[1] : null };
  });
}
async function nobelApi(k, year, cat) {
  const u = `https://api.nobelprize.org/2.1/nobelPrizes?nobelPrizeYear=${year}${cat ? '&nobelPrizeCategory=' + NOBEL[cat][0] : ''}`;
  const d = await Promise.race([k.get(u, { ttl: 86400 }), wait(6000).then(() => { throw new Error('slow') })]);
  const catOf = en => Object.keys(NOBEL).find(c => en && en.includes(NOBEL[c][2].split(' ')[0]));
  const out = [];
  for (const p of d.nobelPrizes || []) for (const l of p.laureates || []) out.push({ name: l.knownName?.en || l.orgName?.en || l.fullName?.en, cat: catOf(p.category?.en), why: l.motivation?.en, img: '', place: null, lat: null });
  return out;
}

// ---------- local data ----------
// [name, Wikipedia title, domain, symbols, note, roman name]
const GODS = {
  greek: { label: 'Greek', gods: [
    ['Zeus', 'Zeus', 'King of the gods, sky and thunder', 'Thunderbolt, eagle, oak', 'Ruler of Olympus who overthrew his father Cronus and the Titans.', 'Jupiter'],
    ['Hera', 'Hera', 'Queen of the gods, marriage and family', 'Peacock, cow, diadem', 'Wife and sister of Zeus, fierce guardian of marriage.', 'Juno'],
    ['Poseidon', 'Poseidon', 'The sea, earthquakes and horses', 'Trident, horse, dolphin', 'Brother of Zeus who rules the oceans from his palace beneath the waves.', 'Neptune'],
    ['Hades', 'Hades', 'The underworld and the dead', 'Helm of darkness, Cerberus', 'Eldest son of Cronus, lord of the realm of the dead.', 'Pluto'],
    ['Athena', 'Athena', 'Wisdom, crafts and strategic war', 'Owl, olive tree, aegis', 'Born fully armed from the head of Zeus; patron of Athens.', 'Minerva'],
    ['Apollo', 'Apollo', 'The sun, music, prophecy and healing', 'Lyre, laurel, bow', 'Twin of Artemis whose oracle spoke at Delphi.', 'Apollo'],
    ['Artemis', 'Artemis', 'The hunt, the moon and wild places', 'Bow and arrows, deer, crescent moon', 'Virgin huntress and protector of young women.', 'Diana'],
    ['Ares', 'Ares', 'War, violence and courage', 'Spear, helmet, vulture', 'Son of Zeus and Hera, the brutal face of battle.', 'Mars'],
    ['Aphrodite', 'Aphrodite', 'Love, beauty and desire', 'Dove, rose, scallop shell', 'Born from the sea foam off Cyprus.', 'Venus'],
    ['Hephaestus', 'Hephaestus', 'Fire, the forge and metalwork', 'Hammer, anvil, tongs', 'Smith of the gods who forged Zeus\'s thunderbolts.', 'Vulcan'],
    ['Hermes', 'Hermes', 'Messengers, travel, trade and thieves', 'Winged sandals, caduceus', 'Swift herald of the gods and guide of souls.', 'Mercury'],
    ['Dionysus', 'Dionysus', 'Wine, festivity and theatre', 'Grapevine, thyrsus, leopard', 'Twice-born god of revelry and ecstatic ritual.', 'Bacchus'],
    ['Demeter', 'Demeter', 'Harvest, grain and fertility', 'Wheat sheaf, torch, cornucopia', 'Her grief for Persephone brings winter each year.', 'Ceres'],
  ] },
  norse: { label: 'Norse', gods: [
    ['Odin', 'Odin', 'All-father: wisdom, war, poetry and death', 'Spear Gungnir, ravens, Sleipnir', 'Gave an eye at Mimir\'s well for wisdom; rules Asgard.'],
    ['Frigg', 'Frigg', 'Queen of Asgard, motherhood and foresight', 'Spindle, keys', 'Wife of Odin who knows all fates but speaks none.'],
    ['Thor', 'Thor', 'Thunder, storms and protection of mankind', 'Hammer Mjolnir, goats', 'Son of Odin and slayer of giants.'],
    ['Loki', 'Loki', 'Trickery, mischief and change', 'Serpent, fire', 'Shape-shifter whose schemes bring about Ragnarok.'],
    ['Freyja', 'Freyja', 'Love, beauty, war and seidr magic', 'Falcon cloak, cats, Brisingamen', 'Chooses half of the battle-slain for her hall Folkvangr.'],
    ['Freyr', 'Freyr', 'Fertility, sunshine and prosperity', 'Boar Gullinbursti, ship Skidbladnir', 'Twin of Freyja and lord of Alfheim.'],
    ['Baldr', 'Baldr', 'Light, beauty and purity', 'Ship Hringhorni', 'The beloved god slain by mistletoe through Loki\'s cunning.'],
    ['Tyr', 'Týr', 'Law, justice and war', 'Sword, one hand', 'Lost his hand binding the wolf Fenrir.'],
    ['Heimdall', 'Heimdall', 'Watchman of the gods', 'Horn Gjallarhorn', 'Guards Bifrost and will sound the horn at Ragnarok.'],
    ['Njord', 'Njörðr', 'The sea, wind and seafaring wealth', 'Ship, seabirds', 'Father of Freyr and Freyja, of the Vanir.'],
    ['Hel', 'Hel (mythological being)', 'Ruler of the realm of the dead', 'Half-living, half-dead face', 'Daughter of Loki who keeps those who die of age and sickness.'],
    ['Idun', 'Iðunn', 'Youth and renewal', 'Golden apples', 'Keeper of the apples that keep the gods young.'],
  ] },
  egyptian: { label: 'Egyptian', gods: [
    ['Ra', 'Ra', 'The sun and creation', 'Sun disc, falcon head', 'Sails his solar barque across the sky by day and the underworld by night.'],
    ['Osiris', 'Osiris', 'The afterlife, death and rebirth', 'Crook and flail, Atef crown', 'Murdered by Set and restored by Isis to rule the dead.'],
    ['Isis', 'Isis', 'Magic, motherhood and healing', 'Throne headdress, tyet knot', 'Devoted wife of Osiris and mother of Horus.'],
    ['Horus', 'Horus', 'The sky, kingship and protection', 'Falcon, Eye of Horus', 'Avenged his father and became the pharaoh\'s patron.'],
    ['Anubis', 'Anubis', 'Embalming and guide of the dead', 'Jackal head, flail', 'Weighs the heart of the dead against the feather of Maat.'],
    ['Set', 'Set (deity)', 'Chaos, storms, deserts and foreigners', 'Set animal, was-sceptre', 'Brother and murderer of Osiris, defender of Ra\'s barque.'],
    ['Thoth', 'Thoth', 'Writing, wisdom and the moon', 'Ibis, baboon, scribe\'s palette', 'Scribe of the gods and inventor of hieroglyphs.'],
    ['Hathor', 'Hathor', 'Love, music, joy and motherhood', 'Cow horns with sun disc, sistrum', 'The golden one, beloved across Egypt.'],
    ['Bastet', 'Bastet', 'Home, cats, fertility and protection', 'Cat, sistrum', 'Cat goddess of Bubastis, guardian of the household.'],
    ['Ptah', 'Ptah', 'Craftsmen, architects and creation', 'Was-sceptre, skullcap', 'Creator god of Memphis who spoke the world into being.'],
    ['Sekhmet', 'Sekhmet', 'War, plague and healing', 'Lioness head, sun disc', 'Fierce lioness sent by Ra to punish mankind.'],
    ['Maat', 'Maat', 'Truth, justice and cosmic order', 'Ostrich feather', 'Her feather judges every heart in the afterlife.'],
  ] },
};
const PANTHEON = { greek: 'greek', greece: 'greek', olympus: 'greek', olympian: 'greek', roman: 'greek', rome: 'greek', norse: 'norse', viking: 'norse', 'the vikings': 'norse', asgard: 'norse', scandinavia: 'norse', egyptian: 'egyptian', egypt: 'egyptian', 'ancient egypt': 'egyptian' };
const ALLGODS = Object.entries(GODS).flatMap(([p, v]) => v.gods.map(g => ({ p, label: v.label, name: g[0], wp: g[1], domain: g[2], symbols: g[3], note: g[4], roman: g[5] })));
const GODNAMES = [...new Set(ALLGODS.flatMap(g => [g.name.toLowerCase(), g.roman && g.roman.toLowerCase()]).filter(Boolean))].concat(['tyr', 'njordr', 'baldur', 'iduna', 'seth', 'amun ra', 're']).sort((a, b) => b.length - a.length).join('|');
const MYTHNAMES = ALLGODS.map(g => g.name.toLowerCase()).sort((a, b) => b.length - a.length).join('|');
const findGod = n => { n = n.replace(/^amun |^seth$/, m => (m === 'seth' ? 'set' : '')).replace(/^baldur$/, 'baldr').replace(/^njordr$/, 'njord').replace(/^iduna$/, 'idun').replace(/^re$/, 'ra'); return ALLGODS.find(g => g.name.toLowerCase() === n) || ALLGODS.find(g => (g.roman || '').toLowerCase() === n) };

// [name, Wikipedia title, lat, lon, place, built, status]
const WONDERS = {
  ancient: { label: 'Seven Wonders of the Ancient World', list: [
    ['Great Pyramid of Giza', 'Great Pyramid of Giza', 29.9792, 31.1342, 'Giza, Egypt', 'c. 2560 BC', 'The only one still standing'],
    ['Hanging Gardens of Babylon', 'Hanging Gardens of Babylon', 32.5355, 44.4275, 'Babylon, Iraq', 'c. 600 BC', 'Lost; its existence is debated'],
    ['Temple of Artemis', 'Temple of Artemis', 37.9497, 27.3639, 'Ephesus, Turkey', 'c. 550 BC', 'Destroyed by arson, 356 BC; rebuilt and lost'],
    ['Statue of Zeus at Olympia', 'Statue of Zeus at Olympia', 37.6379, 21.6300, 'Olympia, Greece', 'c. 435 BC', 'Lost, 5th century AD'],
    ['Mausoleum at Halicarnassus', 'Mausoleum at Halicarnassus', 37.0379, 27.4241, 'Bodrum, Turkey', 'c. 350 BC', 'Toppled by earthquakes'],
    ['Colossus of Rhodes', 'Colossus of Rhodes', 36.4510, 28.2278, 'Rhodes, Greece', '280 BC', 'Felled by an earthquake, 226 BC'],
    ['Lighthouse of Alexandria', 'Lighthouse of Alexandria', 31.2140, 29.8856, 'Alexandria, Egypt', 'c. 280 BC', 'Ruined by earthquakes by 1480'],
  ] },
  new: { label: 'New Seven Wonders of the World', list: [
    ['Great Wall of China', 'Great Wall of China', 40.4319, 116.5704, 'China', '7th century BC – 1644', 'Standing'],
    ['Petra', 'Petra', 30.3285, 35.4444, 'Jordan', 'c. 300 BC', 'Standing'],
    ['Christ the Redeemer', 'Christ the Redeemer (statue)', -22.9519, -43.2105, 'Rio de Janeiro, Brazil', '1931', 'Standing'],
    ['Machu Picchu', 'Machu Picchu', -13.1631, -72.5450, 'Cusco Region, Peru', 'c. 1450', 'Standing'],
    ['Chichen Itza', 'Chichen Itza', 20.6843, -88.5678, 'Yucatán, Mexico', 'c. 600 AD', 'Standing'],
    ['Colosseum', 'Colosseum', 41.8902, 12.4922, 'Rome, Italy', '80 AD', 'Standing'],
    ['Taj Mahal', 'Taj Mahal', 27.1751, 78.0421, 'Agra, India', '1653', 'Standing'],
  ] },
  natural: { label: 'Seven Natural Wonders of the World', list: [
    ['Grand Canyon', 'Grand Canyon', 36.1069, -112.1129, 'Arizona, USA', '', 'Carved by the Colorado River'],
    ['Great Barrier Reef', 'Great Barrier Reef', -18.2871, 147.6992, 'Queensland, Australia', '', 'Largest coral reef system on Earth'],
    ['Harbour of Rio de Janeiro', 'Guanabara Bay', -22.7900, -43.1700, 'Brazil', '', 'A vast natural bay ringed by granite peaks'],
    ['Mount Everest', 'Mount Everest', 27.9881, 86.9250, 'Nepal and China', '', 'Highest mountain above sea level, 8,849 m'],
    ['Aurora borealis', 'Aurora', 69.6492, 18.9553, 'Arctic skies (pin: Tromsø)', '', 'The northern lights'],
    ['Parícutin', 'Parícutin', 19.4931, -102.2508, 'Michoacán, Mexico', '1943', 'A volcano born in a cornfield'],
    ['Victoria Falls', 'Victoria Falls', -17.9243, 25.8572, 'Zambia and Zimbabwe', '', 'The largest sheet of falling water'],
  ] },
};
// [name, Wikipedia title, lat, lon, country, year inscribed as World Heritage]
const LANDMARKS = [
  ['Taj Mahal', 'Taj Mahal', 27.1751, 78.0421, 'India', 1983], ['Great Wall', 'Great Wall of China', 40.4319, 116.5704, 'China', 1987],
  ['Machu Picchu', 'Machu Picchu', -13.1631, -72.5450, 'Peru', 1983], ['Petra', 'Petra', 30.3285, 35.4444, 'Jordan', 1985],
  ['Colosseum', 'Colosseum', 41.8902, 12.4922, 'Italy', 1980], ['Acropolis of Athens', 'Acropolis of Athens', 37.9715, 23.7257, 'Greece', 1987],
  ['Angkor Wat', 'Angkor Wat', 13.4125, 103.8670, 'Cambodia', 1992], ['Pyramids of Giza', 'Giza pyramid complex', 29.9792, 31.1342, 'Egypt', 1979],
  ['Stonehenge', 'Stonehenge', 51.1789, -1.8262, 'United Kingdom', 1986], ['Chichen Itza', 'Chichen Itza', 20.6843, -88.5678, 'Mexico', 1988],
  ['Statue of Liberty', 'Statue of Liberty', 40.6892, -74.0445, 'United States', 1984], ['Sydney Opera House', 'Sydney Opera House', -33.8568, 151.2153, 'Australia', 2007],
  ['Alhambra', 'Alhambra', 37.1761, -3.5881, 'Spain', 1984], ['Palace of Versailles', 'Palace of Versailles', 48.8049, 2.1204, 'France', 1979],
  ['Eiffel Tower (Banks of the Seine)', 'Eiffel Tower', 48.8584, 2.2945, 'France', 1991], ['Kremlin and Red Square', 'Red Square', 55.7539, 37.6208, 'Russia', 1990],
  ['Forbidden City', 'Forbidden City', 39.9163, 116.3972, 'China', 1987], ['Mount Fuji', 'Mount Fuji', 35.3606, 138.7274, 'Japan', 2013],
  ['Great Barrier Reef', 'Great Barrier Reef', -18.2871, 147.6992, 'Australia', 1981], ['Galápagos Islands', 'Galápagos Islands', -0.9538, -90.9656, 'Ecuador', 1978],
  ['Yellowstone', 'Yellowstone National Park', 44.4280, -110.5885, 'United States', 1978], ['Grand Canyon', 'Grand Canyon', 36.1069, -112.1129, 'United States', 1979],
  ['Iguazu Falls', 'Iguazu Falls', -25.6953, -54.4367, 'Argentina / Brazil', 1984], ['Borobudur', 'Borobudur', -7.6079, 110.2038, 'Indonesia', 1991],
  ['Hagia Sophia', 'Hagia Sophia', 41.0086, 28.9802, 'Turkey', 1985], ['Venice and its Lagoon', 'Venice', 45.4408, 12.3155, 'Italy', 1987],
  ['Sagrada Família', 'Sagrada Família', 41.4036, 2.1744, 'Spain', 2005], ['Rapa Nui (Easter Island)', 'Moai', -27.1127, -109.3497, 'Chile', 1995],
  ['Victoria Falls', 'Victoria Falls', -17.9243, 25.8572, 'Zambia / Zimbabwe', 1989], ['Abu Simbel', 'Abu Simbel', 22.3372, 31.6258, 'Egypt', 1979],
];

export const skills = [
  // ===== art =====
  {
    id: 'cu_paintings_by', name: 'Paintings by an artist', desc: 'A gallery of an artist\'s works from the Art Institute of Chicago, the Cleveland Museum of Art and the Met.',
    re: /^(?:show me |find |pull up )?(?:some |the )?(?:famous )?(?:paintings|artworks|works of art|art|drawings|prints) (?:by|from the artist) (.+)$/,
    examples: ['paintings by monet', 'show me paintings by van gogh', 'artworks by rembrandt'],
    async run(m, k) {
      const who = m[1].replace(/^the artist /, ''); const nq = norm(who);
      k.status('VISITING THE GALLERIES');
      const [aic, cma] = await Promise.all([
        aicSearch(k, who, 60).catch(() => []),
        cmaSearch(k, `artists=${enc(who)}&limit=24`).catch(() => []),
      ]);
      const mine = s => nq.split(' ').every(w => norm(s).includes(w));
      let items = [...aic.filter(a => mine(a.artist_title || a.artist_display)).map(fromAic), ...cma.filter(a => mine(cmaArtist(a) + ' ' + (a.creators?.[0]?.description || ''))).map(fromCma)];
      if (items.length < 6) items = items.concat((await metSearch(k, `artistOrCulture=true&q=${enc(who)}`, 12).catch(() => [])).filter(o => mine(o.artistDisplayName)).map(fromMet));
      if (!items.length) return k.say(`I'm afraid I found no works by ${who} in the open collections, sir.`);
      // Interleave museums so the gallery isn't all one collection.
      const groups = {}; items.forEach(x => (groups[x.museum] ||= []).push(x));
      const mix = []; for (let i = 0; mix.length < Math.min(items.length, 28); i++) for (const g of Object.values(groups)) if (g[i] && mix.length < 28) mix.push(g[i]);
      const artist = mix[0].artist || k.cap(who);
      k.panel('GALLERY · ' + artist, `${STYLE}${k.ui.h(artist, `${mix.length} works · ${Object.keys(groups).join(', ')} · tap one for detail`)}${gallery(k, mix)}`, 'art');
      return k.say(`Here are ${mix.length} works by ${artist}, sir.`);
    },
  },
  {
    id: 'cu_art_about', name: 'Art on a theme', desc: 'Paintings and artworks on any theme, from two great museums.',
    re: /^(?:show me |find )?(?:some )?(?:art|artworks?|paintings?|works of art|masterpieces) (?:about|of|depicting|featuring|with|on the theme of) (?!the day$)(.+)$/,
    examples: ['art about the sea', 'paintings of horses', 'show me artworks depicting winter'],
    async run(m, k) {
      const q = m[1].replace(/^(?:the |a |an )/, '');
      k.status('SEARCHING THE COLLECTIONS');
      const [aic, cma] = await Promise.all([aicSearch(k, q, 18).catch(() => []), cmaSearch(k, `q=${enc(q)}&limit=14`).catch(() => [])]);
      const a = aic.map(fromAic), c = cma.map(fromCma), mix = [];
      for (let i = 0; i < Math.max(a.length, c.length); i++) { if (a[i]) mix.push(a[i]); if (c[i]) mix.push(c[i]) }
      if (!mix.length) return k.say(`I found no artworks about ${q}, sir.`);
      k.panel('ART · ' + q, `${STYLE}${k.ui.h('Art: ' + k.cap(q), `${mix.length} works from Chicago and Cleveland · tap one for detail`)}${gallery(k, mix.slice(0, 28))}`, 'art');
      return k.say(`A gallery of art on ${q}, sir.`);
    },
  },
  {
    id: 'cu_met_search', name: 'Search the Met', desc: 'Searches the Metropolitan Museum of Art\'s open collection.',
    re: /^(?:search |browse )?(?:the )?(?:met|metropolitan) museum(?: of art)? (?:for |collection )?(?!object)(.+)$|^(?:search|browse) the met(?:ropolitan museum)? for (.+)$|^(?:art|artworks|antiquities|treasures) from (?:ancient )?(.+)$/,
    examples: ['met museum egyptian cats', 'search the met for armour', 'art from japan'],
    async run(m, k) {
      const q = (m[1] || m[2] || m[3]).replace(/^for /, '');
      k.status('CONSULTING THE MET');
      const objs = await metSearch(k, `q=${enc(q)}`, 16);
      if (!objs.length) return k.say(`The Met has nothing with pictures for ${q}, sir.`);
      const items = objs.map(fromMet);
      k.panel('THE MET · ' + q, `${STYLE}${k.ui.h('The Met: ' + k.cap(q), `${items.length} objects · tap one for detail`)}${gallery(k, items)}`, 'art');
      return k.say(`${items.length} pieces from the Met on ${q}, sir.`);
    },
  },
  {
    id: 'cu_masterpieces', name: 'Masterpieces', desc: 'Famous masterpieces from the Art Institute of Chicago.',
    re: /^(?:show me )?(?:some )?(?:famous|great|iconic|celebrated) (?:paintings|artworks|works of art)$|^(?:show me )?(?:some |the )?(?:art )?masterpieces$/,
    examples: ['famous paintings', 'show me some masterpieces'],
    async run(m, k) {
      k.status('OPENING THE GALLERY');
      const page = 1 + (Math.random() * 15 | 0);
      const d = await k.get(`${AIC}/search?query[term][is_boosted]=true&limit=24&page=${page}&fields=${AIC_F}`, { ttl: 3600 });
      const items = (d.data || []).filter(a => a.image_id).map(fromAic);
      if (!items.length) throw new Error('the gallery came back empty');
      k.panel('MASTERPIECES', `${STYLE}${k.ui.h('Masterpieces', 'Highlights of the Art Institute of Chicago · tap one for detail')}${gallery(k, items)}${k.ui.chips(['show me some masterpieces', 'artwork of the day'])}`, 'art');
      const star = items.find(x => by(x) && / /.test(x.artist)) || items[0];
      return k.say(`A selection of masterpieces, sir, including ${star.title}${by(star)}.`);
    },
  },
  {
    id: 'cu_random_art', name: 'Random artwork', desc: 'A random painting from the Cleveland Museum of Art, large.',
    re: /^(?:show me |give me |pick )?(?:a )?random (?:artwork|painting|work of art|piece of art|art|masterpiece)$|^surprise me with (?:some )?art$/,
    examples: ['random artwork', 'show me a random painting', 'surprise me with art'],
    async run(m, k) {
      k.status('CHOOSING A PAINTING');
      const base = 'type=Painting&cc0=1';
      const tot = (await k.get(`${CMA}?has_image=1&${base}&limit=1&fields=id`, { ttl: 86400 })).info?.total || 1000;
      const [a] = await cmaSearch(k, `${base}&limit=1&skip=${Math.random() * tot | 0}`);
      if (!a) throw new Error('the gallery came back empty');
      const d = cmaDetail(a); detail(k, d);
      return k.say(`${d.title}${by(d)}${d.date ? ', ' + d.date : ''}.`);
    },
  },
  {
    id: 'cu_art_of_day', name: 'Artwork of the day', desc: 'A highlight of the Met\'s collection, a different one each day.',
    re: /^(?:what(?:'s| is) (?:the |today's )?)?(?:artwork|painting|work of art|masterpiece|art) of the day$|^today'?s (?:artwork|painting|masterpiece)$/,
    examples: ['artwork of the day', 'painting of the day', "today's masterpiece"],
    async run(m, k) {
      k.status('CONSULTING THE MET');
      const s = await k.get(`${MET}/v1.1/search?q=painting&isHighlight=true&hasImages=true&limit=1`, { ttl: 86400 });
      const total = s.total || 800, off = (dayIndex() * 37) % total;
      const page = await k.get(`${MET}/v1.1/search?q=painting&isHighlight=true&hasImages=true&limit=5&offset=${off}`, { ttl: 86400 });
      const [o] = await metObjects(k, page.objectIDs || [], 5);
      if (!o) throw new Error('the Met had no picture for today');
      const d = metDetail(o); detail(k, d);
      return k.say(`Today's artwork is ${d.title}${by(d)}${d.date ? ', ' + d.date : ''}.`);
    },
  },
  {
    id: 'cu_artwork', name: 'Museum object', desc: 'A museum object in detail, with a large image (Met, Chicago or Cleveland id).',
    re: /^(?:show me )?(?:the )?(met|metropolitan|chicago|art institute|cleveland)(?: museum)?(?: of art)? (?:object|artwork|painting|piece) (?:number |no |#)?(\d+)$/,
    examples: ['met object 436535', 'chicago artwork 16568', 'cleveland artwork 149665'],
    async run(m, k) {
      const src = m[1], id = m[2];
      k.status('FETCHING THE ARTWORK');
      let d;
      try {
        if (/met/.test(src)) d = metDetail(await k.get(`${MET}/v1/objects/${id}`, { ttl: 86400 }));
        else if (/cleveland/.test(src)) d = cmaDetail((await k.get(CMA + id, { ttl: 86400 })).data);
        else d = aicDetail((await k.get(`${AIC}/${id}?fields=${AIC_F}`, { ttl: 86400 })).data);
      } catch (e) { if (/40\d/.test(e.message)) throw new Error(`the museum has no object number ${id}`); throw e }
      if (!d.big) throw new Error('that object has no public image');
      detail(k, d);
      return k.say(`${d.title}${by(d)}, from ${d.museum}.`);
    },
  },

  // ===== poetry =====
  {
    id: 'cu_poem_random', name: 'Random poem', desc: 'A random classic poem from PoetryDB.',
    re: /^(?:read me |give me |show me |recite )?(?:a )?(?:random|classic) poem$|^(?:read me|recite) a poem$/,
    examples: ['random poem', 'read me a poem'],
    async run(m, k) {
      k.status('FINDING A POEM');
      let p;
      for (let i = 0; i < 3 && !p; i++) { const [x] = await k.get(`${POET}/random/1`, { ttl: 0 }); if (x && x.lines.length <= 60) p = x }
      if (!p) throw new Error('PoetryDB offered nothing short enough');
      poemPanel(k, p, ['random poem', `poem by ${p.author.toLowerCase()}`]);
      return k.say(`${p.title}, by ${p.author}.`);
    },
  },
  {
    id: 'cu_poem_by', name: 'Poem by a poet', desc: 'A poem by a classic poet, with a list of their other poems.',
    re: /^(?:read me |give me |show me |recite )?(?:a |another )?(?:poem|poems) (?:by|from) (?!shakespeare$|william shakespeare$)(.+)$/,
    examples: ['poem by emily dickinson', 'a poem by john keats', 'poems by walt whitman'],
    async run(m, k) {
      const who = m[1];
      k.status('CONSULTING THE ANTHOLOGY');
      const list = await k.get(`${POET}/author/${enc(who)}`, { ttl: 86400 }).catch(() => []);
      if (!Array.isArray(list) || !list.length) return k.say(`I have no public domain poems by ${who}, I'm afraid.`);
      const short = list.filter(p => +p.linecount <= 40), p = k.pick(short.length ? short : list);
      poemPanel(k, p, [`poem by ${who}`, ...list.slice(0, 60).filter(x => x !== p).sort(() => Math.random() - .5).slice(0, 4).map(x => `the poem ${x.title.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim()}`)]);
      return k.say(`${p.title}, by ${p.author}. One of ${list.length} I have by them.`);
    },
  },
  {
    id: 'cu_sonnet', name: 'Shakespeare sonnet', desc: 'One of Shakespeare\'s 154 sonnets, at random or by number.',
    re: /^(?:read me |give me |recite )?(?:a |another )?(?:shakespeare(?:'s)? )?sonnet (?:(\d{1,3})|by (?:william )?shakespeare)$|^(?:read me |recite )?(?:a |another )?(?:shakespeare(?:'s)? )?sonnet(?: by (?:william )?shakespeare)?$|^(?:a )?poem by (?:william )?shakespeare$/,
    examples: ['a sonnet by shakespeare', 'shakespeare sonnet 18', 'sonnet 116'],
    async run(m, k) {
      const n = m[1] ? +m[1] : 1 + (Math.random() * 154 | 0);
      if (n < 1 || n > 154) return k.say('Shakespeare wrote 154 sonnets, sir. Pick one of those.');
      k.status('OPENING THE SONNETS');
      const [p] = await k.get(`${POET}/author,title/Shakespeare;Sonnet%20${n}:`, { ttl: 604800 });
      if (!p) throw new Error(`I couldn't find sonnet ${n}`);
      poemPanel(k, p, ['a sonnet by shakespeare', `sonnet ${n === 154 ? 1 : n + 1}`, 'sonnet 18']);
      return k.say(`Sonnet ${n}. ${p.lines[0].replace(/[,;:]$/, '')}.`);
    },
  },
  {
    id: 'cu_poem_title', name: 'Poem by title', desc: 'Finds a classic poem by its title.',
    re: /^(?:read me |recite |show me )?(?:the poem|(?:a |the )?poem (?:called|titled|named)) (.+?)(?: by (.+))?$/,
    examples: ['the poem ozymandias', 'recite the poem the raven by poe'],
    async run(m, k) {
      const t = m[1], a = m[2];
      k.status('LEAFING THROUGH THE ANTHOLOGY');
      let list = await k.get(`${POET}/title/${enc(t)}`, { ttl: 86400 }).catch(() => []);
      if (!Array.isArray(list)) list = [];
      if (a) list = list.filter(p => norm(p.author).includes(norm(a).split(' ').pop()));
      const p = list.find(x => norm(x.title) === norm(t)) || list[0];
      if (!p) return k.say(`I couldn't find a public domain poem called ${t}, sir.`);
      poemPanel(k, p);
      return k.say(`${p.title}, by ${p.author}.`);
    },
  },

  // ===== scripture =====
  {
    id: 'cu_bible', name: 'Bible verse', desc: 'Any Bible verse or passage (World English Bible, or King James on request).',
    re: /^(?:read (?:me )?|show me )?(?:the )?bible (?:verse|passage|chapter|reading) ((?:[123] )?[a-z]+(?: of [a-z]+)? \d+(?::\d+(?:-\d+)?)?)(?: in (?:the )?(kjv|king james))?$/,
    examples: ['bible verse john 3:16', 'bible passage psalm 23', 'bible verse romans 8:28 in kjv'],
    async run(m, k) {
      k.status('OPENING THE BIBLE');
      const ref = m[1] + (m[2] ? '?translation=kjv' : '');
      const d = await biblePanel(k, ref);
      const first = (d.verses?.[0]?.text || d.text || '').trim();
      return k.say(d.verses?.length > 2 ? `${d.reference} is on the display, sir.` : `${d.reference}. ${first.split(/(?<=[.;:])\s/)[0]}`);
    },
  },
  {
    id: 'cu_bible_day', name: 'Bible verse of the day', desc: 'A well-loved Bible verse for today, or a random one.',
    re: /^(?:the |today's )?(?:bible )?verse of the day$|^(?:a |give me a )?random bible verse$|^daily (?:bible )?verse$/,
    examples: ['verse of the day', 'random bible verse', 'daily bible verse'],
    async run(m, k) {
      k.status('OPENING THE BIBLE');
      const random = /random/.test(m[0]);
      const d = await biblePanel(k, random ? '?random=verse' : VOTD[dayIndex() % VOTD.length], random ? 'RANDOM VERSE' : 'VERSE OF THE DAY');
      const first = (d.verses?.[0]?.text || d.text || '').trim();
      return k.say(`${d.reference}. ${first.split(/(?<=[.;:])\s/)[0]}`);
    },
  },
  {
    id: 'cu_quran', name: 'Quran verse', desc: 'A verse of the Quran in Arabic with an English translation; by reference, random or of the day.',
    re: /^(?:read (?:me )?|show me )?(?:the )?(?:quran|qur'an|koran) (?:verse |ayah |ayat )?(\d{1,3})[: ](\d{1,3})$|^(?:a )?(random|daily) (?:quran|qur'an|koran) verse$|^(?:the )?(?:quran|qur'an|koran) verse of the day$/,
    examples: ['quran verse 2:255', 'quran 1 1', 'random quran verse', 'quran verse of the day'],
    async run(m, k) {
      k.status('OPENING THE QURAN');
      const ref = m[1] ? `${m[1]}:${m[2]}` : m[3] === 'random' ? String(1 + (Math.random() * 6236 | 0)) : String(1 + (dayIndex() * 97) % 6236);
      const { s, en } = await quranAyah(k, ref, m[1] ? 'QURAN' : m[3] === 'random' ? 'RANDOM AYAH' : 'AYAH OF THE DAY');
      return k.say(`Surah ${s.englishName}, verse ${en.numberInSurah}. ${en.text.split(/(?<=[.;])\s/)[0].slice(0, 200)}`);
    },
  },
  {
    id: 'cu_surah', name: 'Surah', desc: 'A whole surah of the Quran, Arabic and English, by number or name.',
    re: /^(?:read (?:me )?|show me )?(?:the )?(?:surah|sura|surat|chapter (\d{1,3}) of the (?:quran|koran)) ?([a-z' -]+|\d{1,3})?$/,
    examples: ['surah 36', 'surah al fatiha', 'surah yasin'],
    async run(m, k) {
      const arg = (m[1] || m[2] || '').trim();
      if (!arg) return k.say('Which surah, sir? A number or a name will do.');
      k.status('OPENING THE QURAN');
      let n = +arg;
      if (!n) {
        const list = (await k.get('https://api.alquran.cloud/v1/surah', { ttl: 604800 })).data, key = surahKey(arg);
        const scored = list.map(s => ({ s, d: Math.min(lev(key, surahKey(s.englishName)), norm(s.englishNameTranslation).replace(/^the /, '') === norm(arg).replace(/^the /, '') ? 0 : 99) })).sort((a, b) => a.d - b.d);
        if (scored[0].d > Math.max(2, key.length / 3)) return k.say(`I don't know a surah called ${arg}, sir.`);
        n = scored[0].s.number;
      }
      if (n < 1 || n > 114) return k.say('The Quran has 114 surahs, sir.');
      const d = await k.get(`https://api.alquran.cloud/v1/surah/${n}/editions/${QED}`, { ttl: 604800 });
      const [ar, en] = d.data, max = 40;
      const ay = ar.ayahs.slice(0, max).map((a, i) => `<div class="cu-ay" style="animation-delay:${(Math.min(i, 20) * .04).toFixed(2)}s"><span class="n">${n}:${a.numberInSurah}</span><div class="cu-ar ar">${k.esc(a.text)}</div><div>${k.esc(en.ayahs[i].text)}</div></div>`).join('');
      k.panel(`SURAH ${n} · ${en.englishName}`, `${STYLE}${k.ui.h(`${n}. ${en.englishName} · ${en.englishNameTranslation}`, `${ar.name} · ${en.revelationType} · ${en.numberOfAyahs} verses`)}${ay}${en.numberOfAyahs > max ? k.ui.note(`First ${max} of ${en.numberOfAyahs} verses.`) + k.ui.links([['Read the whole surah', `https://quran.com/${n}`]]) : ''}${k.ui.chips([n > 1 ? `surah ${n - 1}` : null, n < 114 ? `surah ${n + 1}` : null, 'quran verse of the day'].filter(Boolean))}${k.ui.note('Translation: Saheeh International · alquran.cloud')}`, 'scripture');
      return k.say(`Surah ${en.englishName}${en.englishNameTranslation !== en.englishName ? ', ' + en.englishNameTranslation : ''}, ${en.numberOfAyahs} verses.`);
    },
  },

  // ===== Nobel =====
  {
    id: 'cu_nobel', name: 'Nobel Prize winners', desc: 'Nobel laureates by year and category, with portraits and a map of where they were born.',
    re: /^(?:who won |show me )?(?:the )?(?:(\d{4}) )?nobel (peace )?(?:prizes?|laureates)(?: winners?| laureates?)?(?: (?:in|for) (physics|chemistry|medicine|physiology or medicine|literature|peace|economics|economic sciences))?(?:(?: in| of| for)? (\d{4}))?$/,
    examples: ['nobel prize 2020', 'nobel prize in physics 2019', 'who won the nobel peace prize in 2021', 'nobel prize winners'],
    async run(m, k) {
      const now = new Date(), latest = now.getMonth() >= 9 ? now.getFullYear() : now.getFullYear() - 1;
      let year = +(m[1] || m[4]) || latest; const cat = m[2] ? 'peace' : nobelCat(m[3]);
      if (year < 1901 || year > latest) return k.say(`The ${year} prizes ${year > latest ? "haven't been awarded yet" : "predate the Nobel Prize"}, sir.`);
      k.status('CONSULTING STOCKHOLM');
      let list = await nobelWikidata(k, year, cat).catch(() => null);
      if (!list || !list.length) list = await nobelApi(k, year, cat).catch(() => []);
      if (!list.length && !(m[1] || m[4]) && year === latest) { year--; list = await nobelWikidata(k, year, cat).catch(() => []) }
      if (!list.length) return k.say(`No ${cat ? NOBEL[cat][2] + ' ' : ''}prize was recorded for ${year}, sir.`);
      const order = Object.keys(NOBEL); list.sort((a, b) => order.indexOf(a.cat) - order.indexOf(b.cat));
      const title = `Nobel Prize${cat ? ' in ' + NOBEL[cat][2] : 's'} ${year}`;
      const items = list.map(l => ({ title: l.name, sub: `${l.cat ? NOBEL[l.cat][2] : ''}${l.why ? ' · ' + l.why : ''}`, src: l.img }));
      const html = `${STYLE}${k.ui.h(title, `${list.length} laureate${list.length === 1 ? '' : 's'}`)}${cardGallery(k, items)}`;
      const pts = list.filter(l => l.lat != null).map(l => ({ lat: l.lat, lon: l.lon, label: l.name, info: `<b>${k.esc(l.name)}</b><br>${k.esc(l.cat ? NOBEL[l.cat][2] : '')}<br>${k.esc(l.place || '')}` }));
      if (pts.length) await k.mapPoints(title, pts, { html, after: k.ui.note('Pins: birthplaces (or headquarters for organisations). Data: Wikidata.'), height: '40vh', zoom: 5 });
      else k.panel(title, html + k.ui.note('Data: Wikidata / nobelprize.org'), 'nobel');
      const names = list.slice(0, 3).map(l => l.name), more = list.length - names.length;
      return k.say(`The ${year} Nobel Prize${cat ? ' in ' + NOBEL[cat][2] : 's'} went to ${names.join(', ')}${more > 0 ? `, and ${more} other${more === 1 ? '' : 's'}` : ''}.`);
    },
  },

  // ===== mythology =====
  {
    id: 'cu_pantheon', name: 'Gods of a mythology', desc: 'The gods of Greek, Roman, Norse or Egyptian mythology, as a gallery.',
    re: /^(?:list |show me )?(?:the |all )?(greek|roman|norse|viking|egyptian|olympian)(?: mythology)? (?:gods(?: and goddesses)?|goddesses|deities|pantheon)$|^(?:the )?(?:gods|deities) of (?:ancient )?(greece|rome|egypt|the vikings|asgard|olympus|scandinavia)$|^(greek|norse|egyptian) mythology$/,
    examples: ['greek gods', 'norse gods', 'the gods of ancient egypt', 'roman gods'],
    async run(m, k) {
      const key = (m[1] || m[2] || m[3]).toLowerCase(), p = PANTHEON[key] || 'greek', roman = /roman|rome/.test(key);
      const g = GODS[p];
      k.status('SUMMONING THE PANTHEON');
      const imgs = await wdImages(k, g.gods.map(x => x[1]));
      const items = g.gods.map(x => ({ title: roman ? x[5] : x[0], sub: x[2] + (roman ? ` (Greek: ${x[0]})` : ''), src: imgs[x[1]], run: `the ${p === 'greek' && roman ? 'roman' : p} god ${(roman ? x[5] : x[0]).toLowerCase()}` }));
      k.panel(`${roman ? 'Roman' : g.label} gods`, `${STYLE}${k.ui.h(`${roman ? 'Roman' : g.label} gods`, `${items.length} deities · tap one for its story`)}${cardGallery(k, items)}${k.ui.chips(['greek gods', 'roman gods', 'norse gods', 'egyptian gods'].filter(c => !c.startsWith(roman ? 'roman' : p)))}`, 'myth');
      return k.say(`The ${roman ? 'Roman' : g.label} pantheon, sir: ${items.slice(0, 3).map(x => x.title).join(', ')} and ${items.length - 3} more.`);
    },
  },
  {
    id: 'cu_god', name: 'A god or goddess', desc: 'One god of Greek, Roman, Norse or Egyptian mythology: domain, symbols and story.',
    re: new RegExp(`^(?:tell me about |who was )?(?:the )?(?:(?:greek|roman|norse|egyptian) )?(?:god|goddess) (${GODNAMES})$|^who was (?:the god |the goddess )?(${MYTHNAMES})$`),
    examples: ['the greek god zeus', 'who was thor', 'goddess isis', 'the roman god mars'],
    async run(m, k) {
      const g = findGod(m[1] || m[2]); const asRoman = g.roman && (m[1] || m[2]) === g.roman.toLowerCase() && g.roman !== g.name;
      k.status('CONSULTING THE MYTHS');
      const img = (await wdImages(k, [g.wp], 800))[g.wp];
      const name = asRoman ? g.roman : g.name;
      const kin = ALLGODS.filter(x => x.p === g.p && x !== g).sort(() => Math.random() - .5).slice(0, 5);
      k.panel(`${asRoman ? 'Roman' : g.label} myth · ${name}`, `${STYLE}${img ? `<img class="cu-hero" src="${k.esc(img)}" alt="${k.esc(name)}">` : ''}${k.ui.h(name, `${asRoman ? 'Roman' : g.label} mythology`)}${k.ui.kv([['Domain', g.domain], ['Symbols', g.symbols], g.roman && g.roman !== g.name ? [asRoman ? 'Greek name' : 'Roman name', asRoman ? g.name : g.roman] : null].filter(Boolean))}${k.ui.quote(g.note)}${k.ui.links([['Read the myths', wpLink(g.wp)]])}${k.ui.chips([`${g.p} gods`, ...kin.map(x => `the ${g.p} god ${x.name.toLowerCase()}`)])}`, 'myth');
      return k.say(`${name}, ${g.domain.toLowerCase()}. ${g.note}`);
    },
  },

  // ===== places =====
  {
    id: 'cu_wonders', name: 'Wonders of the world', desc: 'The ancient, new or natural seven wonders on a live map with pictures.',
    re: /^(?:show me |map )?(?:the )?(?:(ancient|new|natural|modern) )?(?:7 |seven )?(?:(ancient|new|natural|modern) )?wonders of the (?:(ancient|natural|modern) )?world$/,
    examples: ['seven wonders of the world', 'the new seven wonders of the world', 'natural wonders of the world'],
    async run(m, k) {
      const w = m[1] || m[2] || m[3], key = w === 'natural' ? 'natural' : w === 'ancient' ? 'ancient' : w ? 'new' : 'ancient';
      const set = WONDERS[key];
      k.status('PLOTTING THE WONDERS');
      const imgs = await wdImages(k, set.list.map(x => x[1]));
      const items = set.list.map(x => ({ title: x[0], sub: [x[4], x[5], x[6]].filter(Boolean).join(' · '), src: imgs[x[1]] }));
      const pts = set.list.map(x => ({ lat: x[2], lon: x[3], label: x[0], info: `${imgs[x[1]] ? `<img src="${k.esc(imgs[x[1]])}" style="width:200px;display:block;margin-bottom:4px">` : ''}<b>${k.esc(x[0])}</b><br>${k.esc(x[4])}${x[5] ? ' · ' + k.esc(x[5]) : ''}<br>${k.esc(x[6])}`, color: /lost|destroyed|toppled|felled|ruined/i.test(x[6]) ? '#ff7d7d' : undefined }));
      await k.mapPoints(set.label, pts, { html: k.ui.h(set.label, key === 'ancient' ? 'Red pins: lost to time' : 'Tap a pin for detail'), after: STYLE + cardGallery(k, items) + k.ui.chips(['ancient wonders of the world', 'new seven wonders of the world', 'natural wonders of the world'].filter(c => !c.startsWith(key))), height: '46vh' });
      return k.say(`The ${set.label}, sir.${key === 'ancient' ? ' Only the Great Pyramid still stands.' : ''}`);
    },
  },
  {
    id: 'cu_landmarks', name: 'Famous landmarks map', desc: 'Thirty of the world\'s most famous World Heritage landmarks on a live map.',
    re: /^(?:show me )?(?:the )?(?:famous|world|great|iconic) landmarks(?: of the world)?(?: map| on a map)?$|^(?:show me )?(?:the )?(?:unesco )?world heritage sites(?: map| on a map)?$|^(?:show me )?(?:the )?unesco sites(?: map)?$/,
    examples: ['famous landmarks', 'world heritage sites', 'unesco sites map'],
    async run(m, k) {
      k.status('PLOTTING THE LANDMARKS');
      const imgs = await wdImages(k, LANDMARKS.map(x => x[1]), 300);
      const pts = LANDMARKS.map(x => ({ lat: x[2], lon: x[3], label: x[0], info: `${imgs[x[1]] ? `<img src="${k.esc(imgs[x[1]])}" style="width:200px;display:block;margin-bottom:4px">` : ''}<b>${k.esc(x[0])}</b><br>${k.esc(x[4])} · World Heritage since ${x[5]}` }));
      const items = LANDMARKS.map(x => ({ title: x[0], sub: `${x[4]} · since ${x[5]}`, src: imgs[x[1]] }));
      await k.mapPoints('Famous landmarks', pts, { html: k.ui.h('Famous landmarks of the world', `${LANDMARKS.length} UNESCO World Heritage sites · tap a pin`), after: STYLE + cardGallery(k, items) + k.ui.chips(['seven wonders of the world', 'natural wonders of the world']), height: '50vh', labels: 0 });
      return k.say(`Thirty of the world's great landmarks, sir, from Stonehenge to Machu Picchu.`);
    },
  },
];
export default skills;
