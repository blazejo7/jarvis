# Jarvis plug-in skills

Hundreds of skills, loaded lazily. At boot Jarvis loads only `catalog.js` (names + trigger regexes).
A pack's code is imported the first time one of its skills is used.

- `packs/*.js` - **live-data skills** on free, keyless, CORS-enabled APIs. Each opens a panel.
- `experts/*.js` - **expert AI skills** (SEO, copywriting, UX, design, prompting, sketching...). Each is a
  system prompt plus an output kind: `doc` (formatted write-up), `svg` (a drawing rendered live),
  `html` (a live mock-up in a sandbox) or `code`. They run on the Jarvis server (`/api/expert`) or on the Claude key in the browser.
- **Skill forge**: say "make a skill for X" and Jarvis designs a new expert skill, saves it, and syncs it to your other devices.
- `kit.js` - the toolbox every live skill gets as `k`. `router.js` - matching and lazy loading. `expert.js` - the expert engine and the forge.

After adding or changing a pack, run `node plugins/build.mjs`. It regenerates `catalog.js` and fails if an
example phrase doesn't reach its own skill, or if a plug-in would steal a core command (maps, weather, news, timers...).

## A live-data skill

```js
export const category = 'space';
export const skills = [{
  id: 'apod',                         // unique across ALL packs; prefix with the pack name if in doubt
  name: 'Astronomy picture of the day',
  desc: 'NASA\'s picture of the day with its explanation.',
  re: /^(?:nasa |astronomy )?(?:picture|photo|image) of the day$/,   // tested against the lowercased command, without "jarvis", "please" or trailing punctuation
  examples: ['nasa picture of the day', 'astronomy picture of the day'], // every example must match `re` and not an earlier skill
  async run(m, k) {                   // m = regex match, k = kit
    k.status('CONTACTING NASA');
    const d = await k.get('https://api.nasa.gov/planetary/apod?api_key=DEMO_KEY', { ttl: 3600 });
    k.panel('APOD · ' + d.title, k.ui.h(d.title, d.date) + k.ui.img(d.url, d.title) + k.ui.p(d.explanation));
    return k.say(`Today's astronomy picture is ${d.title}.`);   // one or two short spoken sentences
  },
}];
export default skills;
```

## Kit (`k`)

| | |
|---|---|
| `k.get(url, {ttl})` / `k.text(url)` | fetch JSON / text with a 10 s timeout and a cache (ttl seconds, default 60) |
| `k.panel(title, html, kind?)` | open a holographic panel; returns its body element. Clicks on `[data-run]` run that phrase |
| `k.say(text)` | speak and log; return its promise from `run` |
| `k.status(label)` | status line + "thinking" animation |
| `k.ui.h(title, sub)` `p` `note` `big(value, small, 'up'/'down')` `quote(text, by)` | text blocks |
| `k.ui.kv([[label, value], ...])` | grid of stat tiles |
| `k.ui.list([{title, sub, meta, img, href, run}])` | animated rows; `href` opens a link, `run` runs a phrase |
| `k.ui.table(head, rows)` `k.ui.grid([{src, caption, href}])` `k.ui.img(src)` | tables, image grids, hero image |
| `k.ui.bars([{label, value, show}])` `k.ui.spark(values, [fromLabel, toLabel])` | bar chart, line chart |
| `k.ui.chips(phrases)` `k.ui.links([[label, url]])` `k.ui.qr(text)` | follow-up buttons, links, QR code |
| `k.geocode(place)` | `{lat, lon, name, country, cc, tz}` |
| `k.here()` | the user's location (browser, else IP) |
| `await k.mapPoints(title, [{lat, lon, label, info, color, size}], {html, after, lines, sat, zoom, height})` | **live map panel with pulsing markers and floating labels**, optional animated route lines. Use it whenever results have locations |
| `k.ui.gauge(value, max, label, colour?)` | animated ring gauge (green/amber/red by level) |
| `k.map(place, satellite?)` `k.globe(lat, lng, label)` | Jarvis's map and globe |
| `k.run(phrase)` `k.pick(arr)` `k.cap(s)` `k.strip(html)` `k.num(n, dp)` `k.esc(s)` `k.store.get/set` | helpers |

Quality bar: every result should be a rich, animated visual panel wherever it fits: maps with pulsing markers and labels for anything with a location, gauges for levels and scores, charts for series, real images. Not just text.

Rules: free and **keyless** APIs only (or public demo keys), and the API **must send CORS headers**
(`access-control-allow-origin`), because it is called from the browser. Throw an `Error` with a readable
message on failure; Jarvis says it. Never put secrets in a pack: the repo is public.

## An expert skill

```js
export const category = 'marketing';
export const experts = [{
  id: 'seo_audit', name: 'SEO strategist', kind: 'doc',
  desc: 'Keyword research, on-page fixes and a content plan for any page, product or topic.',
  re: /^(?:do |run |give me )?(?:an? )?seo(?: audit| plan| strategy| keywords?)?(?: for| on| of)? (.+)$/,   // group 1 = the subject
  examples: ['seo for steel driveway gates', 'seo audit for steelandsap.com'],
  system: `...detailed expert method, structure of the deliverable, quality bar...`,
}];
export default experts;
```
