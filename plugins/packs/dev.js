// Developer pack: GitHub (via the ungh.cc mirror), npm, PyPI, DNS, RDAP, Stack Overflow, CVEs,
// service status pages, plus local tools: HTTP codes, regex tester, JWT, cron, base64, hashes, UUIDs.
export const category = 'dev';

const GH = 'https://ungh.cc';
const ago = iso => { if (!iso) return ''; const s = (Date.now() - new Date(iso)) / 1000; const u = [[31536000, 'year'], [2592000, 'month'], [86400, 'day'], [3600, 'hour'], [60, 'minute']].find(([v]) => s >= v); if (!u) return 'just now'; const n = Math.floor(s / u[0]); return `${n} ${u[1]}${n > 1 ? 's' : ''} ago` };
const date = iso => iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const big = n => { n = +n || 0; return n >= 1e9 ? (n / 1e9).toFixed(1) + ' billion' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' million' : n >= 1e4 ? Math.round(n / 1e3) + ' thousand' : n.toLocaleString('en-GB') };
const short = n => { n = +n || 0; return n >= 1e9 ? (n / 1e9).toFixed(1) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(n) };
const clip = (s, n = 300) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n).replace(/\s\S*$/, '') + '…' : s };
// Recover the original casing of a matched fragment (voice text is lowercased before matching).
const orig = (ctx, frag) => { const t = String(ctx?.text || ''), i = t.toLowerCase().indexOf(String(frag).toLowerCase()); return i >= 0 ? t.slice(i, i + frag.length) : frag };
// "facebook/react", "facebook react", "react by facebook" -> owner/repo
const slug = s => { s = String(s).trim().replace(/^(?:the )?(?:github )?(?:repo(?:sitory)? )?/, '').replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '');
  let m = s.match(/^([\w.-]+)\s*\/\s*([\w.-]+)$/) || s.match(/^([\w.-]+) (?:slash )([\w.-]+)$/); if (m) return `${m[1]}/${m[2]}`;
  m = s.match(/^([\w.-]+) (?:by|from) ([\w.-]+)$/); if (m) return `${m[2]}/${m[1]}`;
  m = s.match(/^([\w.-]+) ([\w.-]+)$/); if (m) return `${m[1]}/${m[2]}`;
  throw new Error(`I need the repository as owner slash name, for example facebook slash react`) };
const ghGet = (k, path) => k.get(GH + path, { ttl: 600 }).catch(e => { throw new Error(/404/.test(e.message) ? 'GitHub has no such user or repository' : e.message) });

// Statuspage-compatible status endpoints (all send CORS headers).
const STATUS = {
  github: ['GitHub', 'https://www.githubstatus.com'], claude: ['Claude', 'https://status.claude.com'], anthropic: ['Claude', 'https://status.claude.com'],
  openai: ['OpenAI', 'https://status.openai.com'], chatgpt: ['OpenAI', 'https://status.openai.com'], cloudflare: ['Cloudflare', 'https://www.cloudflarestatus.com'],
  vercel: ['Vercel', 'https://www.vercel-status.com'], netlify: ['Netlify', 'https://www.netlifystatus.com'], npm: ['npm', 'https://status.npmjs.org'],
  discord: ['Discord', 'https://discordstatus.com'], reddit: ['Reddit', 'https://www.redditstatus.com'], digitalocean: ['DigitalOcean', 'https://status.digitalocean.com'],
  atlassian: ['Atlassian', 'https://status.atlassian.com'], jira: ['Atlassian', 'https://status.atlassian.com'], zoom: ['Zoom', 'https://www.zoomstatus.com'],
  supabase: ['Supabase', 'https://status.supabase.com'], stripe: ['Stripe', 'https://www.stripestatus.com'],
};
const SVC = 'github|claude|anthropic|openai|chatgpt|cloudflare|vercel|netlify|npm|discord|reddit|digital ?ocean|atlassian|jira|zoom|supabase|stripe';
const SC = { operational: '#7dffb0', degraded_performance: '#f0e641', partial_outage: '#ff9e3d', major_outage: '#ff5050', under_maintenance: '#7db8ff' };
// Status tiles: coloured by state, with a pulsing beacon (faster when something is wrong).
const TILE_CSS = `<style>
.dv-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin:12px 0}
.dv-tile{position:relative;padding:10px 12px 10px 30px;border:1px solid color-mix(in srgb,var(--sc) 60%,transparent);background:color-mix(in srgb,var(--sc) 10%,transparent);box-shadow:inset 0 0 18px color-mix(in srgb,var(--sc) 14%,transparent);animation:pkIn .45s both;cursor:default}
.dv-tile[data-run]{cursor:pointer}.dv-tile[data-run]:hover{background:color-mix(in srgb,var(--sc) 22%,transparent)}
.dv-tile b{display:block;color:#fff;font:600 13px Orbitron,sans-serif;letter-spacing:.06em}.dv-tile span{display:block;color:var(--sc);font-size:14px;margin-top:2px}
.dv-tile i{position:absolute;left:11px;top:14px;width:10px;height:10px;border-radius:50%;background:var(--sc);box-shadow:0 0 10px var(--sc)}
.dv-tile i:after{content:'';position:absolute;inset:-5px;border-radius:50%;border:2px solid var(--sc);animation:dvPing var(--sp,2.4s) ease-out infinite}
.dv-tile.bad{border-width:2px}
@keyframes dvPing{0%{transform:scale(.4);opacity:.9}100%{transform:scale(1.9);opacity:0}}
</style>`;
const tile = (k, name, state, col, i, run, bad) => `<div class="dv-tile${bad ? ' bad' : ''}" ${run ? `data-run="${k.esc(run)}"` : ''} style="--sc:${col};--sp:${bad ? '1s' : '2.6s'};animation-delay:${(i * .04).toFixed(2)}s"><i></i><b>${k.esc(name)}</b><span>${k.esc(state)}</span></div>`;
// Where an IP is: geojs geolocation -> map point, or null.
async function ipPoint(k, ip, label) {
  try { const g = await k.get(`https://get.geojs.io/v1/ip/geo/${encodeURIComponent(ip)}.json`, { ttl: 86400 }); if (!g || !isFinite(+g.latitude) || !isFinite(+g.longitude) || g.latitude == null) return null;
    const where = [g.city, g.country].filter(Boolean).join(', ');
    return { lat: +g.latitude, lon: +g.longitude, label: `${label || ip} · ${where || ip}`, info: `<b>${k.esc(ip)}</b><br>${k.esc(where)}<br>${k.esc(g.organization_name || g.organization || '')}`, where, org: g.organization_name || '' } } catch { return null }
}
// Show a panel with a server-location map when any points geolocated, else a plain panel.
async function withMap(k, title, pts, top, rest) {
  pts = pts.filter(Boolean);
  if (pts.length) { const w = await k.mapPoints(title, pts, { html: top, after: rest, height: '30vh', zoom: 6, kind: 'skill' }).catch(() => null); if (w) return w }
  return k.panel(title, top + rest);
}
const IND = { none: '#7dffb0', minor: '#f0e641', major: '#ff9e3d', critical: '#ff5050', maintenance: '#7db8ff' };

const HTTP = {
  100: ['Continue', 'The server got the headers; send the body.'], 101: ['Switching Protocols', 'Upgrading, for example to WebSocket.'], 103: ['Early Hints', 'Preload hints before the real response.'],
  200: ['OK', 'Success.'], 201: ['Created', 'A new resource was created.'], 202: ['Accepted', 'Queued for processing, not done yet.'], 204: ['No Content', 'Success, with nothing to return.'], 206: ['Partial Content', 'A byte range, for resumable downloads and video.'],
  301: ['Moved Permanently', 'The resource has a new permanent URL; update links.'], 302: ['Found', 'A temporary redirect.'], 303: ['See Other', 'Go and GET another URL, usually after a POST.'], 304: ['Not Modified', 'Your cached copy is still good.'], 307: ['Temporary Redirect', 'Redirect, keeping the same method.'], 308: ['Permanent Redirect', 'Permanent redirect, keeping the same method.'],
  400: ['Bad Request', 'The request was malformed.'], 401: ['Unauthorized', 'Authentication is missing or wrong.'], 402: ['Payment Required', 'Reserved; some APIs use it for billing limits.'], 403: ['Forbidden', 'Authenticated, but not allowed.'], 404: ['Not Found', 'Nothing lives at that URL.'], 405: ['Method Not Allowed', 'That HTTP verb is not supported here.'], 406: ['Not Acceptable', 'No representation matches your Accept headers.'], 408: ['Request Timeout', 'The client took too long.'], 409: ['Conflict', 'The request clashes with the current state, such as an edit conflict.'], 410: ['Gone', 'Removed for good.'], 411: ['Length Required', 'Send a Content-Length header.'], 412: ['Precondition Failed', 'An If- header did not hold.'], 413: ['Content Too Large', 'The body is too big.'], 414: ['URI Too Long', 'The URL is too long.'], 415: ['Unsupported Media Type', 'Wrong Content-Type.'], 416: ['Range Not Satisfiable', 'The byte range is outside the file.'], 418: ["I'm a teapot", 'An April Fools joke from 1998: the server refuses to brew coffee.'], 422: ['Unprocessable Content', 'Well-formed, but the data failed validation.'], 425: ['Too Early', 'Risk of replay; try later.'], 426: ['Upgrade Required', 'Switch to a newer protocol.'], 428: ['Precondition Required', 'Conditional request needed.'], 429: ['Too Many Requests', 'Rate limited; slow down and retry later.'], 431: ['Request Header Fields Too Large', 'Headers, often cookies, are too big.'], 451: ['Unavailable For Legal Reasons', 'Blocked for legal reasons; named after Fahrenheit 451.'],
  500: ['Internal Server Error', 'Something broke on the server.'], 501: ['Not Implemented', 'The server does not support that.'], 502: ['Bad Gateway', 'A proxy got a bad answer from upstream.'], 503: ['Service Unavailable', 'Overloaded or down for maintenance.'], 504: ['Gateway Timeout', 'A proxy gave up waiting for upstream.'], 505: ['HTTP Version Not Supported', 'Wrong HTTP version.'], 507: ['Insufficient Storage', 'The server is out of space.'], 508: ['Loop Detected', 'Infinite loop while processing.'], 511: ['Network Authentication Required', 'Log in to the network first, such as a captive portal.'],
  520: ['Unknown Error (Cloudflare)', 'The origin returned something unexpected.'], 521: ['Web Server Is Down (Cloudflare)', 'The origin refused the connection.'], 522: ['Connection Timed Out (Cloudflare)', 'The origin did not answer in time.'], 524: ['A Timeout Occurred (Cloudflare)', 'The origin took too long to respond.'],
};
const HTTP_CLASS = { 1: 'Informational', 2: 'Success', 3: 'Redirection', 4: 'Client error', 5: 'Server error' };

const DNS_TYPES = { a: 1, aaaa: 28, cname: 5, mx: 15, ns: 2, txt: 16, soa: 6, caa: 257, srv: 33, ptr: 12 };
const dns = (k, name, type) => k.get(`https://dns.google/resolve?name=${encodeURIComponent(name)}&type=${type}`, { ttl: 300 });
const cleanDomain = s => String(s).trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\.(?=.+\..+)/, '').replace(/ dot /g, '.');
// RDAP: IANA bootstrap finds the registry for a TLD; ARIN redirects IP queries to the right RIR.
async function rdapDomain(k, name) {
  const boot = await k.get('https://data.iana.org/rdap/dns.json', { ttl: 604800 });
  const tld = name.split('.').pop(); const svc = (boot.services || []).find(([tlds]) => tlds.includes(tld));
  if (!svc) throw new Error(`the .${tld} registry doesn't publish registration data`);
  const base = svc[1][0].replace(/\/?$/, '/');
  return k.get(base + 'domain/' + name, { ttl: 86400 }).catch(e => { throw new Error(/404/.test(e.message) ? `${name} isn't registered` : e.message) });
}
const vcardName = e => (e?.vcardArray?.[1] || []).find(x => x[0] === 'fn')?.[3] || '';

// ---- cron ------------------------------------------------------------------------------------
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const ALIAS = { '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *', '@monthly': '0 0 1 * *', '@weekly': '0 0 * * 0', '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@hourly': '0 * * * *' };
function cronField(f, lo, hi, names) {
  f = f.toLowerCase(); if (names) names.forEach((n, i) => { f = f.replace(new RegExp(n.slice(0, 3).toLowerCase(), 'g'), String(i + (lo === 1 && hi === 12 ? 1 : 0))) });
  const set = new Set();
  for (const part of f.split(',')) {
    const [r, st] = part.split('/'); const step = st ? +st : 1; let a = lo, b = hi;
    if (r !== '*') { const [x, y] = r.split('-'); a = +x; b = y != null ? +y : (st ? hi : +x) }
    if (![a, b, step].every(Number.isInteger) || a < lo || b > hi + (hi === 6 ? 1 : 0) || step < 1) throw new Error(`the cron field ${part} isn't valid`);
    for (let v = a; v <= b; v += step) set.add(hi === 6 && v === 7 ? 0 : v);
  }
  return set;
}
function cronParse(expr) {
  expr = ALIAS[expr.trim()] || expr.trim(); const p = expr.split(/\s+/);
  if (p.length !== 5) throw new Error('a cron expression needs five fields: minute, hour, day of month, month and day of week');
  return { p, min: cronField(p[0], 0, 59), hr: cronField(p[1], 0, 23), dom: cronField(p[2], 1, 31), mon: cronField(p[3], 1, 12, MON), dow: cronField(p[4], 0, 6, DOW) };
}
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
function cronExplain(c) {
  const [m, h, dm, mo, dw] = c.p; const pad = n => String(n).padStart(2, '0');
  let time;
  if (m === '*' && h === '*') time = 'every minute';
  else if (/^\*\/\d+$/.test(m) && h === '*') time = `every ${m.slice(2)} minutes`;
  else if (/^\d+$/.test(m) && h === '*') time = `at ${m} minutes past every hour`;
  else if (/^\d+$/.test(m) && /^\*\/\d+$/.test(h)) time = `at ${m} minutes past every ${h.slice(2)} hours`;
  else if (/^\d+$/.test(m) && /^[\d,]+$/.test(h)) time = 'at ' + list([...c.hr].map(x => `${pad(x)}:${pad(m)}`));
  else if (/^\d+$/.test(m) && /^\d+-\d+$/.test(h)) time = `at ${m} minutes past each hour from ${pad(h.split('-')[0])}:00 to ${pad(h.split('-')[1])}:00`;
  else time = `at minute ${m} of hour ${h}`;
  const parts = [time];
  if (dm !== '*') parts.push('on day ' + list([...c.dom].map(String)) + ' of the month');
  if (mo !== '*') parts.push('in ' + list([...c.mon].map(x => MON[x - 1])));
  if (dw !== '*') { const d = [...c.dow].sort(); parts.push(dw === '1-5' ? 'on weekdays' : (dw === '0,6' || dw === '6,0') ? 'at weekends' : 'on ' + list(d.map(x => DOW[x]))) }
  return parts.join(', ');
}
function cronNext(c, count = 5) {
  const out = [], d = new Date(); d.setSeconds(0, 0); d.setMinutes(d.getMinutes() + 1);
  const domStar = c.p[2] === '*', dowStar = c.p[4] === '*';
  for (let i = 0; i < 527040 && out.length < count; i++) {
    const dayOk = domStar && dowStar ? true : domStar ? c.dow.has(d.getDay()) : dowStar ? c.dom.has(d.getDate()) : (c.dom.has(d.getDate()) || c.dow.has(d.getDay()));
    if (c.mon.has(d.getMonth() + 1) && dayOk && c.hr.has(d.getHours()) && c.min.has(d.getMinutes())) out.push(new Date(d));
    d.setMinutes(d.getMinutes() + 1);
  }
  return out;
}

const b64d = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const bin = atob(s); try { return decodeURIComponent(bin.split('').map(c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join('')) } catch { return bin } };

async function statusOf(k, key) {
  const [name, base] = STATUS[key];
  const d = await k.get(base + '/api/v2/summary.json', { ttl: 60 });
  return { name, base, d };
}

export const skills = [
  {
    id: 'dv_gh_user', name: 'GitHub profile',
    desc: 'A GitHub user\'s profile and their most-starred repositories.',
    re: /^(?:github|git hub) (?:user|profile|account)(?: (?:for|of))? ([\w-]+)$|^([\w-]+)'s (?:github|git hub)(?: profile| repos| repositories)?$|^(?:github )?repos (?:of|by) (?:github user )?([\w-]+) on github$/,
    examples: ['github user torvalds', 'github profile sindresorhus', "gaearon's github", 'github profile of tj'],
    async run(m, k) {
      const u = m[1] || m[2] || m[3]; k.status('QUERYING GITHUB');
      const [p, r] = await Promise.all([ghGet(k, `/users/${u}`), ghGet(k, `/users/${u}/repos`)]);
      const user = p.user || {}, repos = (r.repos || []).sort((a, b) => b.stars - a.stars);
      const stars = repos.reduce((a, x) => a + (x.stars || 0), 0);
      k.panel('GITHUB · ' + user.username, (user.avatar ? `<img src="${k.esc(user.avatar)}" alt="" style="width:84px;height:84px;border-radius:50%;float:right;border:2px solid var(--c);box-shadow:0 0 18px var(--c)">` : '')
        + k.ui.h(user.name || user.username, '@' + user.username + (user.twitter ? ' · twitter @' + user.twitter : ''))
        + k.ui.kv([['Public repos', repos.length], ['Total stars', short(stars)], ['Top repo', repos[0]?.name || '']])
        + k.ui.list(repos.slice(0, 10).map(x => ({ title: x.name, sub: clip(x.description || 'No description', 110) + ' · pushed ' + ago(x.pushedAt), meta: '★ ' + short(x.stars), href: 'https://github.com/' + x.repo })))
        + k.ui.links([['Profile', 'https://github.com/' + user.username]]));
      return k.say(`${user.name || user.username} has ${repos.length} public repositories with ${big(stars)} stars between them${repos[0] ? `. The most popular is ${repos[0].name}` : ''}.`);
    },
  },
  {
    id: 'dv_gh_repo', name: 'GitHub repo stats',
    desc: 'Stars, forks, watchers, top contributors and recent activity for a repository.',
    re: /^(?:github |git hub )?(?:repo|repository) (?:stats|info|details|statistics)(?: (?:for|of|on))? (.+)$|^(?:how many )?(?:stars|forks) (?:does |on |for |has )?(?:the )?(?:github repo )?([\w.-]+\s*\/\s*[\w.-]+|[\w.-]+ slash [\w.-]+)(?: have)?$|^github repo (.+)$/,
    examples: ['repo stats facebook/react', 'repository info for vercel slash next.js', 'how many stars does denoland/deno have', 'github repo sveltejs/svelte'],
    async run(m, k) {
      const s = slug(m[1] || m[2] || m[3]); k.status('QUERYING GITHUB');
      const [r, c, rel] = await Promise.all([ghGet(k, `/repos/${s}`), ghGet(k, `/repos/${s}/contributors`).catch(() => ({})), ghGet(k, `/repos/${s}/releases`).catch(() => ({}))]);
      const x = r.repo || {}, cs = (c.contributors || []).slice(0, 8), last = (rel.releases || [])[0];
      k.panel('REPO · ' + x.repo, k.ui.h(x.repo, x.description || '') + k.ui.big(short(x.stars), 'stars')
        + k.ui.kv([['Forks', short(x.forks)], ['Watchers', short(x.watchers)], ['Branch', x.defaultBranch], ['Created', date(x.createdAt)], ['Last push', ago(x.pushedAt)], ['Latest release', last ? last.tag : '']])
        + k.ui.bars([{ label: 'Stars', value: x.stars }, { label: 'Forks', value: x.forks }, { label: 'Watchers', value: x.watchers }].map(b => ({ ...b, show: short(b.value) })))
        + (cs.length ? k.ui.p('Top contributors, by commits') + k.ui.bars(cs.map(u => ({ label: u.username, value: u.contributions, show: short(u.contributions) }))) : '')
        + k.ui.chips([`latest release of ${x.repo}`]) + k.ui.links([['GitHub', 'https://github.com/' + x.repo], ['Issues', `https://github.com/${x.repo}/issues`]]));
      return k.say(`${x.name} has ${big(x.stars)} stars and ${big(x.forks)} forks, and was last pushed ${ago(x.pushedAt)}.`);
    },
  },
  {
    id: 'dv_gh_release', name: 'Latest release',
    desc: 'The latest release of a GitHub repository, with its notes.',
    re: /^(?:what(?:'s| is) the )?(?:latest|newest|last|current) (?:release|version|tag) (?:of|for) (?:the github repo )?([\w.-]+\s*\/\s*[\w.-]+|[\w.-]+ slash [\w.-]+)(?: on github)?$|^(?:github )?releases? (?:of|for) ([\w.-]+\s*\/\s*[\w.-]+|[\w.-]+ slash [\w.-]+)$/,
    examples: ['latest release of facebook/react', 'what is the latest version of vuejs/core', 'releases for microsoft/vscode'],
    async run(m, k) {
      const s = slug(m[1] || m[2]); k.status('CHECKING RELEASES');
      const d = await ghGet(k, `/repos/${s}/releases`);
      const rs = (d.releases || []).filter(r => !r.draft); const r = rs.find(x => !x.prerelease) || rs[0];
      if (!r) throw new Error(`${s} hasn't published any releases`);
      const notes = clip(k.strip(String(r.markdown || '').replace(/[#*_`>]/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')), 900);
      k.panel('RELEASE · ' + s, k.ui.h(r.name || r.tag, `${s} · ${date(r.publishedAt)} · by ${r.author}`) + k.ui.big(r.tag, ago(r.publishedAt))
        + (notes ? k.ui.p(notes) : '') + k.ui.p('Recent releases')
        + k.ui.list(rs.slice(0, 8).map(x => ({ title: x.tag, sub: (x.name || '') + (x.prerelease ? ' · pre-release' : ''), meta: date(x.publishedAt), href: `https://github.com/${s}/releases/tag/${encodeURIComponent(x.tag)}` }))));
      return k.say(`The latest release of ${s.split('/')[1]} is ${r.tag.replace(/^v(?=\d)/, 'version ')}, published ${ago(r.publishedAt)}.`);
    },
  },
  {
    id: 'dv_gh_org', name: 'GitHub organisation repos',
    desc: 'An organisation\'s most-starred repositories.',
    re: /^(?:github )?(?:org|organisation|organization) (?:repos|repositories)(?: (?:for|of))? ([\w-]+)$|^(?:repos|repositories) (?:of|from|by) (?:the )?([\w-]+) (?:org|organisation|organization)(?: on github)?$/,
    examples: ['org repos vercel', 'github organisation repos for microsoft', 'repos from the google org'],
    async run(m, k) {
      const o = m[1] || m[2]; k.status('QUERYING GITHUB');
      const d = await ghGet(k, `/orgs/${o}/repos`); const rs = (d.repos || []).sort((a, b) => b.stars - a.stars);
      if (!rs.length) throw new Error(`${o} has no public repositories`);
      k.panel('ORG · ' + o, k.ui.h(o, `${rs.length} public repositories`) + k.ui.bars(rs.slice(0, 8).map(x => ({ label: x.name, value: x.stars, show: '★ ' + short(x.stars) })))
        + k.ui.list(rs.slice(0, 15).map(x => ({ title: x.name, sub: clip(x.description || '', 110), meta: '★ ' + short(x.stars), href: 'https://github.com/' + x.repo }))));
      return k.say(`${o} has ${rs.length} public repositories. The biggest is ${rs[0].name}, with ${big(rs[0].stars)} stars.`);
    },
  },
  {
    id: 'dv_npm', name: 'npm package',
    desc: 'Latest version, licence, dependencies and weekly downloads of an npm package.',
    re: /^(?:npm|node) (?:package|module|info|stats|downloads)(?: (?:for|of|on))? (@?[\w.-]+(?:\/[\w.-]+)?)$|^npm (@?[\w.-]+(?:\/[\w.-]+)?) (?:info|stats|downloads|version)$|^(?:how many )?(?:weekly )?downloads (?:does|of|for) (?:the )?(?:npm (?:package )?)(@?[\w.-]+(?:\/[\w.-]+)?)(?: get| have)?$/,
    examples: ['npm package react', 'npm info express', 'npm lodash downloads', 'downloads for npm package vite'],
    async run(m, k) {
      const name = (m[1] || m[2] || m[3]).replace(/ /g, ''); k.status('QUERYING NPM');
      const enc = name.replace('/', '%2F');
      const [p, w, mo] = await Promise.all([
        k.get('https://registry.npmjs.org/' + enc, { ttl: 1800 }).catch(e => { throw new Error(/404/.test(e.message) ? `there's no npm package called ${name}` : e.message) }),
        k.get('https://api.npmjs.org/downloads/point/last-week/' + name, { ttl: 3600 }).catch(() => ({})),
        k.get('https://api.npmjs.org/downloads/range/last-month/' + name, { ttl: 3600 }).catch(() => ({})),
      ]);
      const v = p['dist-tags']?.latest, lv = p.versions?.[v] || {}, deps = Object.keys(lv.dependencies || {});
      k.panel('NPM · ' + name, k.ui.h(name, p.description || '') + k.ui.big(short(w.downloads), 'downloads last week')
        + k.ui.kv([['Latest', v], ['Published', ago(p.time?.[v])], ['Licence', typeof p.license === 'string' ? p.license : lv.license], ['Dependencies', deps.length], ['Versions', Object.keys(p.versions || {}).length], ['First release', date(p.time?.created)]])
        + ((mo.downloads || []).length > 2 ? k.ui.p('Daily downloads, last month') + k.ui.spark(mo.downloads.map(x => x.downloads), [mo.start, mo.end]) : '')
        + (deps.length ? k.ui.chips(deps.slice(0, 12).map(d => 'npm package ' + d)) : '')
        + k.ui.links([['npm', 'https://www.npmjs.com/package/' + name], ...(p.homepage ? [['Homepage', p.homepage]] : [])]));
      return k.say(`${name} is at version ${v}, published ${ago(p.time?.[v])}, with ${big(w.downloads)} downloads last week.`);
    },
  },
  {
    id: 'dv_npm_compare', name: 'Compare npm packages',
    desc: 'Weekly downloads of two or more npm packages side by side.',
    re: /^compare (?:npm(?: packages| downloads(?: of| for)?)?|downloads of npm packages) (@?[\w.-]+(?:\/[\w.-]+)?(?:(?:,| and| vs| versus| with) @?[\w.-]+(?:\/[\w.-]+)?)+)(?: on npm| downloads)?$|^(@?[\w.-]+) (?:vs|versus) (@?[\w.-]+)(?: (?:vs|versus) (@?[\w.-]+))? (?:on npm|npm downloads|downloads)$/,
    examples: ['compare npm react vs vue vs svelte', 'compare npm packages express and fastify', 'vite vs webpack downloads'],
    async run(m, k) {
      const names = (m[1] ? m[1].split(/,| and | vs | versus | with /) : [m[2], m[3], m[4]]).map(s => s && s.trim()).filter(Boolean).filter(s => !s.startsWith('@')).slice(0, 8);
      if (names.length < 2) throw new Error('name at least two unscoped packages to compare');
      k.status('QUERYING NPM');
      const d = await k.get('https://api.npmjs.org/downloads/point/last-week/' + names.join(','), { ttl: 3600 });
      const rows = names.map(n => ({ n, v: d[n]?.downloads || 0 })).sort((a, b) => b.v - a.v);
      k.panel('NPM · ' + names.join(' vs '), k.ui.h(names.join(' vs '), 'Downloads, last 7 days') + k.ui.bars(rows.map(r => ({ label: r.n, value: r.v, show: short(r.v) })))
        + k.ui.chips(names.map(n => 'npm package ' + n)));
      const ratio = rows[1].v ? rows[0].v / rows[1].v : 0;
      return k.say(`${rows[0].n} leads with ${big(rows[0].v)} downloads last week${ratio > 1.05 ? `, about ${ratio < 10 ? ratio.toFixed(1) : Math.round(ratio)} times ${rows[1].n}` : `, neck and neck with ${rows[1].n}`}.`);
    },
  },
  {
    id: 'dv_pypi', name: 'PyPI package',
    desc: 'Latest version, summary, licence and Python requirement of a PyPI package.',
    re: /^(?:pypi|pip|python) (?:package|module|library|info)(?: (?:for|of|on))? ([\w.-]+)$|^pypi ([\w.-]+)$|^(?:latest version of |what version is )([\w.-]+) on pypi$/,
    examples: ['pypi package requests', 'python package numpy', 'pip package fastapi', 'latest version of django on pypi'],
    async run(m, k) {
      const name = m[1] || m[2] || m[3]; k.status('QUERYING PYPI');
      const d = await k.get(`https://pypi.org/pypi/${encodeURIComponent(name)}/json`, { ttl: 1800 }).catch(e => { throw new Error(/404/.test(e.message) ? `there's no PyPI package called ${name}` : e.message) });
      const i = d.info || {}, files = d.urls || [], up = files[0]?.upload_time_iso_8601;
      const rel = Object.entries(d.releases || {}).filter(([, f]) => f.length).map(([v, f]) => [v, f[0].upload_time_iso_8601]).sort((a, b) => String(b[1]).localeCompare(String(a[1])));
      const links = Object.entries(i.project_urls || {}).slice(0, 5);
      k.panel('PYPI · ' + i.name, k.ui.h(i.name, i.summary || '') + k.ui.big(i.version, ago(up))
        + k.ui.kv([['Licence', clip(i.license_expression || i.license || (i.classifiers || []).find(c => c.startsWith('License'))?.split('::').pop() || '', 40)], ['Python', i.requires_python], ['Author', clip(i.author || i.maintainer || (i.author_email || '').split('<')[0], 40)], ['Releases', rel.length], ['Dependencies', (i.requires_dist || []).filter(x => !/extra ==/.test(x)).length]])
        + k.ui.table(['Version', 'Released'], rel.slice(0, 8).map(([v, t]) => [v, date(t)]))
        + k.ui.links([['PyPI', i.package_url || `https://pypi.org/project/${name}/`], ...links]) + k.ui.p('pip install ' + i.name));
      return k.say(`${i.name} is at version ${i.version}${up ? `, released ${ago(up)}` : ''}. ${clip(i.summary || '', 120).replace(/([^.!?])$/, '$1.')}`);
    },
  },
  {
    id: 'dv_dns', name: 'DNS lookup',
    desc: 'A, AAAA, MX, NS, TXT and CNAME records for a domain (Google DNS).',
    re: /^(?:dns (?:lookup|records?|query)(?: (?:for|of|on))?|(a|aaaa|mx|ns|txt|cname|caa|soa) records? (?:for|of|on)|(?:look up|resolve|nslookup|dig)(?: the)?(?: (a|aaaa|mx|ns|txt|cname) records? (?:for|of))?) ([a-z0-9-]+(?:(?:\.| dot )[a-z0-9-]+)+)$/,
    examples: ['dns lookup example.com', 'mx records for gmail.com', 'dns records for github.com', 'resolve anthropic.com'],
    async run(m, k) {
      const name = cleanDomain(m[3]), only = m[1] || m[2]; k.status('RESOLVING');
      const types = only ? [only] : ['a', 'aaaa', 'cname', 'mx', 'ns', 'txt'];
      const res = await Promise.all(types.map(t => dns(k, name, DNS_TYPES[t]).then(d => ({ t, d })).catch(() => ({ t, d: {} }))));
      const rows = []; for (const { t, d } of res) for (const a of d.Answer || []) if (a.type === DNS_TYPES[t]) rows.push([t.toUpperCase(), clip(a.data, 120), a.TTL + ' s']);
      if (!rows.length) throw new Error(res[0].d.Status === 3 ? `${name} doesn't exist` : `${name} has no ${only ? only.toUpperCase() + ' ' : ''}records`);
      const aRec = rows.find(r => r[0] === 'A');
      const ips = [...new Set(rows.filter(r => r[0] === 'A' || r[0] === 'AAAA').map(r => r[1]))].slice(0, 4);
      const pts = await Promise.all(ips.map(ip => ipPoint(k, ip)));
      await withMap(k, 'DNS · ' + name, pts, k.ui.h(name, `${rows.length} record${rows.length > 1 ? 's' : ''} · via Google Public DNS${pts.some(Boolean) ? ' · server locations pinned' : ''}`),
        k.ui.table(['Type', 'Value', 'TTL'], rows) + k.ui.chips([`who hosts ${name}`, `whois ${name}`]));
      return k.say(only ? `${name} has ${rows.length} ${only.toUpperCase()} record${rows.length > 1 ? 's' : ''}. The first is ${rows[0][1].replace(/\.$/, '').replace(/^(\d+) (\S+)$/, '$2, priority $1')}.` : `${name} resolves to ${aRec ? aRec[1] : rows[0][1]}, with ${rows.length} records in all.`);
    },
  },
  {
    id: 'dv_host', name: 'Who hosts a site',
    desc: 'Works out who hosts a domain from its IP owner and name servers.',
    re: /^(?:who (?:hosts|is hosting|serves)|where is ([a-z0-9-]+(?:\.[a-z0-9-]+)+) hosted|(?:hosting|host) (?:provider )?(?:for|of)|what (?:host|cdn|hosting) does) ?([a-z0-9-]+(?:(?:\.| dot )[a-z0-9-]+)+)?(?: use)?$/,
    examples: ['who hosts github.com', 'who is hosting stripe.com', 'what cdn does nytimes.com use', 'hosting provider for wikipedia.org'],
    async run(m, k) {
      const raw = m[1] || m[2]; if (!raw) throw new Error('which domain, sir?');
      const name = cleanDomain(raw); k.status('TRACING THE HOST');
      const [a, ns, cn] = await Promise.all([dns(k, name, 1), dns(k, name, 2), dns(k, 'www.' + name, 5).catch(() => ({}))]);
      const ip = (a.Answer || []).filter(x => x.type === 1).map(x => x.data)[0];
      if (!ip) throw new Error(`${name} has no IPv4 address`);
      const rd = await k.get('https://rdap.arin.net/registry/ip/' + ip, { ttl: 86400 }).catch(() => ({}));
      const owner = vcardName((rd.entities || []).find(e => (e.roles || []).includes('registrant')) || (rd.entities || [])[0]) || rd.name || 'unknown';
      const nss = (ns.Answer || []).filter(x => x.type === 2).map(x => x.data.replace(/\.$/, ''));
      const cname = (cn.Answer || []).find(x => x.type === 5)?.data?.replace(/\.$/, '');
      const hints = [[/cloudflare/i, 'Cloudflare'], [/awsdns|amazon|aws|cloudfront/i, 'Amazon Web Services'], [/google|1e100/i, 'Google'], [/azure|microsoft|msedge/i, 'Microsoft Azure'], [/fastly/i, 'Fastly'], [/akamai|edgekey|edgesuite/i, 'Akamai'], [/vercel/i, 'Vercel'], [/netlify/i, 'Netlify'], [/github/i, 'GitHub'], [/digitalocean/i, 'DigitalOcean'], [/hetzner/i, 'Hetzner'], [/ovh/i, 'OVH'], [/wikimedia/i, 'Wikimedia']];
      const guess = (hints.find(([re]) => re.test(owner + ' ' + rd.name + ' ' + (cname || ''))) || [])[1] || owner;
      const dnsBy = (hints.find(([re]) => re.test(nss.join(' '))) || [])[1];
      const pt = await ipPoint(k, ip, guess);
      await withMap(k, 'HOSTING · ' + name, [pt], k.ui.h(name, 'Hosting detective' + (pt?.where ? ' · server near ' + pt.where : '')) + k.ui.big(guess, ''), k.ui.kv([['IP address', ip], ['Network', rd.name], ['IP owner', owner], ['Range', rd.startAddress ? `${rd.startAddress} – ${rd.endAddress}` : ''], ['Country', rd.country], ['www CNAME', cname], ['DNS by', dnsBy || nss[0]]])
        + (nss.length ? k.ui.table(['Name servers'], nss.map(x => [x])) : '') + k.ui.note('Inferred from the IP owner (RDAP) and DNS. A CDN may sit in front of the real origin, so the pin shows the nearest edge server.'));
      return k.say(`${name} appears to be served by ${guess}${dnsBy && dnsBy !== guess ? `, with DNS run by ${dnsBy}` : ''}.`);
    },
  },
  {
    id: 'dv_whois', name: 'Domain whois',
    desc: 'Registrar, creation and expiry dates and status of a domain (RDAP).',
    re: /^(?:whois|who ?is the registrar (?:of|for)|domain (?:info|registration|whois|age|expiry)(?: (?:for|of))?|when (?:was|does) ([a-z0-9-]+(?:\.[a-z0-9-]+)+) (?:registered|expire)) ?([a-z0-9-]+(?:(?:\.| dot )[a-z0-9-]+)+)?$/,
    examples: ['whois example.com', 'domain info for github.com', 'when was google.com registered'],
    async run(m, k) {
      const raw = m[1] || m[2]; if (!raw) throw new Error('which domain, sir?');
      const name = cleanDomain(raw); k.status('QUERYING THE REGISTRY');
      const d = await rdapDomain(k, name);
      const ev = t => (d.events || []).find(e => e.eventAction === t)?.eventDate;
      const reg = vcardName((d.entities || []).find(e => (e.roles || []).includes('registrar')));
      const created = ev('registration'), exp = ev('expiration');
      const yrs = created ? ((Date.now() - new Date(created)) / 3.156e10).toFixed(0) : null;
      const ip = await dns(k, name, 1).then(a => (a.Answer || []).filter(x => x.type === 1).map(x => x.data)[0]).catch(() => null);
      const pt = ip ? await ipPoint(k, ip, name) : null, left = exp ? Math.round((new Date(exp) - Date.now()) / 864e5) : null;
      await withMap(k, 'WHOIS · ' + name, [pt], k.ui.h(d.ldhName?.toLowerCase() || name, reg ? 'Registrar: ' + reg : '') + (yrs ? k.ui.big(yrs, 'years old') : '')
        + (left != null && left >= 0 ? k.ui.gauge(Math.min(left, 3650), 3650, `${left.toLocaleString('en-GB')} days to expiry`, left < 60 ? '#ff6b6b' : left < 180 ? '#ffd166' : '#7dffb0') : ''), k.ui.kv([['Registered', date(created)], ['Expires', date(exp)], ['Updated', date(ev('last changed'))], ['DNSSEC', d.secureDNS?.delegationSigned ? 'signed' : 'unsigned']])
        + k.ui.table(['Name servers'], (d.nameservers || []).map(n => [String(n.ldhName).toLowerCase()])) + k.ui.p('Status: ' + (d.status || []).join(', ')) + (ip ? k.ui.note(`Server pin: ${ip}${pt?.where ? ' in ' + pt.where : ''}, from its A record.`) : ''));
      return k.say(`${name} was registered ${created ? 'on ' + date(created) : 'at an unknown date'}${reg ? ` through ${reg}` : ''}${exp ? `, and expires on ${date(exp)}` : ''}.`);
    },
  },
  {
    id: 'dv_stackoverflow', name: 'Stack Overflow search',
    desc: 'Top Stack Overflow questions for a programming problem.',
    re: /^(?:search )?stack ?overflow(?: for| search(?: for)?)? (.+)$|^(?:ask|check) stack ?overflow (?:about|for|how) (.+)$/,
    examples: ['stack overflow center a div', 'search stack overflow for python list comprehension', 'stackoverflow search git undo last commit'],
    async run(m, k) {
      const q = (m[1] || m[2]).replace(/^(?:how (?:do i|to) )/, ''); k.status('SEARCHING STACK OVERFLOW');
      const d = await k.get(`https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&site=stackoverflow&pagesize=12&q=${encodeURIComponent(q)}`, { ttl: 3600 });
      const it = d.items || []; if (!it.length) throw new Error(`Stack Overflow has nothing for ${q}`);
      k.panel('STACK OVERFLOW · ' + q, k.ui.h(q, `${it.length} top questions`)
        + k.ui.list(it.map(x => ({ title: k.strip(x.title), sub: `${x.is_answered ? '✓ answered' : 'unanswered'} · ${x.answer_count} answers · ${(x.tags || []).slice(0, 4).join(', ')}`, meta: '▲ ' + short(x.score), href: x.link })))
        + k.ui.note('Source: Stack Exchange API'));
      return k.say(`The top match is: ${k.strip(it[0].title).replace(/[.?!]+$/, '')}. It has ${it[0].answer_count} answer${it[0].answer_count === 1 ? '' : 's'} and a score of ${it[0].score}.`);
    },
  },
  {
    id: 'dv_http', name: 'HTTP status code',
    desc: 'What an HTTP status code means.',
    re: /^(?:what (?:does|is) (?:an? )?)?(?:http|https|status|response|error|http status|http error)(?: code)? (\d{3})(?: mean| error| status)?$|^what does (?:a |an )?(\d{3}) (?:error|status|status code|response) mean$/,
    examples: ['http status 418', 'what does http 503 mean', 'status code 404', 'what does a 429 error mean'],
    async run(m, k) {
      const c = +(m[1] || m[2]), e = HTTP[c], cls = HTTP_CLASS[String(c)[0]];
      if (!cls) throw new Error(`${c} isn't an HTTP status code`);
      const [name, what] = e || ['Unofficial or unassigned', `A ${cls.toLowerCase()} code without a standard meaning.`];
      const col = { 1: '#7db8ff', 2: '#7dffb0', 3: '#f0e641', 4: '#ff9e3d', 5: '#ff5050' }[String(c)[0]];
      const near = Object.keys(HTTP).filter(x => x[0] === String(c)[0] && +x !== c).slice(0, 10);
      k.panel('HTTP ' + c, `<div class="big" style="color:${col};text-shadow:0 0 24px ${col}">${c}<small>${k.esc(cls)}</small></div>` + k.ui.h(name, '') + k.ui.p(what)
        + k.ui.chips(near.map(x => 'http status ' + x)) + k.ui.links([['MDN', `https://developer.mozilla.org/en-US/docs/Web/HTTP/Status/${c}`]]));
      return k.say(`${c} is ${name}. ${what}`);
    },
  },
  {
    id: 'dv_cve', name: 'CVE lookup',
    desc: 'Details, severity and affected products for a CVE identifier.',
    re: /^(?:look ?up |check |details (?:of|for) |what is )?cve[ -]?(\d{4})[ -](\d{4,7})$/,
    examples: ['cve-2021-44228', 'look up cve 2014 0160', 'what is cve 2017 5754'],
    async run(m, k) {
      const id = `CVE-${m[1]}-${m[2]}`; k.status('QUERYING THE CVE LIST');
      const d = await k.get('https://cveawg.mitre.org/api/cve/' + id, { ttl: 86400 }).catch(e => { throw new Error(/404/.test(e.message) ? `${id} isn't in the CVE list` : e.message) });
      const cna = d.containers?.cna || {}, meta = d.cveMetadata || {};
      const desc = (cna.descriptions || []).find(x => /^en/.test(x.lang))?.value || '';
      const allM = [...(cna.metrics || []), ...(d.containers?.adp || []).flatMap(a => a.metrics || [])];
      const cv = allM.map(x => x.cvssV4_0 || x.cvssV3_1 || x.cvssV3_0 || x.cvssV2_0).find(Boolean);
      const sev = cv ? (cv.baseSeverity || (cv.baseScore >= 9 ? 'CRITICAL' : cv.baseScore >= 7 ? 'HIGH' : cv.baseScore >= 4 ? 'MEDIUM' : 'LOW')) : (allM.find(x => x.other)?.other?.content?.other || '');
      const col = { CRITICAL: '#ff5050', HIGH: '#ff9e3d', MEDIUM: '#f0e641', LOW: '#7dffb0' }[String(sev).toUpperCase()] || 'var(--c)';
      const aff = (cna.affected || []).filter(a => a.product && a.product !== 'n/a' || a.vendor && a.vendor !== 'n/a').slice(0, 8).map(a => [a.vendor || '', a.product || '', (a.versions || []).slice(0, 2).map(v => (v.version || '') + (v.lessThan ? ' < ' + v.lessThan : v.lessThanOrEqual ? ' ≤ ' + v.lessThanOrEqual : '')).join('; ')]);
      k.panel(id, `<div class="big" style="color:${col};text-shadow:0 0 24px ${col}">${cv ? k.esc(cv.baseScore) : '—'}<small>${k.esc(String(sev || 'unscored').toLowerCase())}</small></div>`
        + k.ui.h(cna.title || id, `${meta.state || ''} · published ${date(meta.datePublished)} · by ${meta.assignerShortName || ''}`) + k.ui.p(clip(desc, 800))
        + (aff.length ? k.ui.table(['Vendor', 'Product', 'Versions'], aff) : '')
        + k.ui.links([['CVE.org', 'https://www.cve.org/CVERecord?id=' + id], ['NVD', 'https://nvd.nist.gov/vuln/detail/' + id], ...((cna.references || []).slice(0, 2).map((r, i) => ['Ref ' + (i + 1), r.url]))]));
      const prod = aff[0] && aff[0][1] !== 'n/a' ? aff[0][1] : '';
      const gist = (cna.title || desc.split(/\.\s/)[0]).replace(/[.\s]+$/, '');
      return k.say(`${id}${sev ? `, rated ${String(sev).toLowerCase()}${cv ? ' at ' + cv.baseScore : ''}` : ''}${prod ? `, affects ${prod}` : ''}. ${gist.length > 180 ? gist.slice(0, 180).replace(/,[^,]*$/, '') : gist}.`);
    },
  },
  {
    id: 'dv_status', name: 'Service status',
    desc: 'Live status of GitHub, Claude, OpenAI, Cloudflare, Vercel, Netlify, npm, Discord, Stripe and more.',
    re: new RegExp(`^(?:is (${SVC}) (?:down|up|working|ok|okay|having (?:issues|problems|an outage))(?: (?:right )?now| today)?|(?:what(?:'s| is) the )?(?:status of|status for) (${SVC})|(${SVC}) (?:status|outage|incidents?|down)(?: page)?)$`),
    examples: ['is github down', 'github status', 'status of cloudflare', 'is claude down right now', 'openai status'],
    async run(m, k) {
      const key = (m[1] || m[2] || m[3]).replace(' ', ''); k.status('CHECKING STATUS');
      const { name, base, d } = await statusOf(k, key);
      const ind = d.status?.indicator || 'none', col = IND[ind] || 'var(--c)';
      const comps = (d.components || []).filter(c => !c.group && !/visit|www\./i.test(c.name));
      const bad = comps.filter(c => c.status !== 'operational'), inc = d.incidents || [];
      const showC = (bad.length ? [...bad, ...comps.filter(c => c.status === 'operational')] : comps).slice(0, 18);
      k.panel('STATUS · ' + name, `<div class="big" style="color:${col};text-shadow:0 0 24px ${col};font-size:clamp(26px,7cqw,54px)">${ind === 'none' ? 'ALL CLEAR' : k.esc(ind.toUpperCase())}<small>${k.esc(d.status?.description || '')}</small></div>`
        + k.ui.h(name, 'Updated ' + ago(d.page?.updated_at))
        + (inc.length ? k.ui.list(inc.slice(0, 5).map(i => ({ title: i.name, sub: `${i.status} · ${clip(i.incident_updates?.[0]?.body || '', 140)}`, meta: i.impact, href: i.shortlink || base }))) : '')
        + (comps.length ? k.ui.gauge(comps.length - bad.length, comps.length, `${comps.length - bad.length} of ${comps.length} up`, IND[ind] || '#7dffb0') : '')
        + (showC.length ? TILE_CSS + `<div class="dv-tiles">${showC.map((c, i) => tile(k, c.name, c.status.replace(/_/g, ' '), SC[c.status] || '#999', i, '', c.status !== 'operational')).join('')}</div>` : '')
        + k.ui.links([['Status page', base]]) + k.ui.chips(['dev status dashboard']));
      return k.say(ind === 'none' && !inc.length ? `${name} is up and running normally, sir. All systems operational.` : `${name} reports ${String(d.status?.description || 'some issues').toLowerCase()}${inc[0] ? `: ${inc[0].name}` : ''}.`);
    },
  },
  {
    id: 'dv_status_all', name: 'Dev status dashboard',
    desc: 'Status of all the major developer services at once.',
    re: /^(?:dev(?:eloper)? status(?: dashboard| board)?|(?:are )?any (?:dev |developer |cloud )?services down|is (?:anything|everything) (?:down|up|ok)|status dashboard|cloud status)$/,
    examples: ['dev status dashboard', 'are any services down', 'is anything down'],
    async run(m, k) {
      k.status('POLLING STATUS PAGES');
      const keys = [...new Set(Object.values(STATUS).map(v => v[1]))].map(b => Object.keys(STATUS).find(k2 => STATUS[k2][1] === b));
      const res = await Promise.all(keys.map(key => k.get(STATUS[key][1] + '/api/v2/status.json', { ttl: 60 }).then(d => ({ key, name: STATUS[key][0], d })).catch(() => ({ key, name: STATUS[key][0], d: null }))));
      const bad = res.filter(r => r.d && r.d.status?.indicator !== 'none');
      k.panel('DEV STATUS', k.ui.h('Developer services', `${res.length - bad.length} of ${res.length} fully operational`)
        + k.ui.gauge(res.length - bad.length, res.length, 'operational', bad.length ? (bad.some(b => /major|critical/.test(b.d.status?.indicator)) ? '#ff5050' : '#f0e641') : '#7dffb0')
        + TILE_CSS + `<div class="dv-tiles">${[...bad, ...res.filter(r => !bad.includes(r))].map((r, i) => { const ind = r.d ? r.d.status?.indicator : 'unknown'; return tile(k, r.name, r.d ? r.d.status?.description || '' : 'no answer', IND[ind] || '#999', i, r.key + ' status', ind !== 'none') }).join('')}</div>`
        + k.ui.note('Tap a service for details.'));
      return k.say(bad.length ? `${list(bad.map(b => b.name))} ${bad.length > 1 ? 'are' : 'is'} reporting problems. Everything else is operational.` : 'All the major developer services are operational, sir.');
    },
  },
  {
    id: 'dv_regex', name: 'Regex tester',
    desc: 'Tests a regular expression against some text and highlights matches.',
    re: /^(?:test|try|run) (?:the )?(?:regex|regexp|regular expression|pattern) (.+?) (?:against|on|with) (.+)$/,
    examples: ['test regex \\d+ against order 66 shipped in 3 days', 'test regex [a-z]+@[a-z.]+ against mail bob@example.com or amy@test.org'],
    async run(m, k, ctx) {
      let src = orig(ctx, m[1]).trim(), flags = 'g';
      const lit = src.match(/^\/(.+)\/([a-z]*)$/); if (lit) { src = lit[1]; flags = [...new Set(('g' + lit[2]).split(''))].join('') }
      const text = orig(ctx, m[2]);
      let re; try { re = new RegExp(src, flags) } catch (e) { throw new Error('that pattern is not valid: ' + e.message.replace(/^Invalid regular expression: /, '')) }
      const hits = [...text.matchAll(re)].slice(0, 50);
      let html = '', last = 0; for (const h of hits) { html += k.esc(text.slice(last, h.index)) + `<mark style="background:var(--c);color:#000;padding:0 2px">${k.esc(h[0])}</mark>`; last = h.index + h[0].length }
      html += k.esc(text.slice(last));
      k.panel('REGEX', k.ui.h('/' + src + '/' + flags, `${hits.length} match${hits.length === 1 ? '' : 'es'}`) + `<p style="font-size:18px;line-height:1.6">${html}</p>`
        + (hits.length ? k.ui.table(['#', 'Match', 'Index', 'Groups'], hits.map((h, i) => [i + 1, h[0], h.index, h.slice(1).map(g => g ?? '∅').join(' | ')])) : ''));
      return k.say(hits.length ? `${hits.length} match${hits.length === 1 ? '' : 'es'}. The first is ${hits[0][0] || 'an empty string'}.` : 'No matches, sir.');
    },
  },
  {
    id: 'dv_jwt', name: 'JWT decoder',
    desc: 'Decodes a JSON Web Token\'s header and payload and checks expiry (no signature check).',
    re: /^(?:decode|inspect|read|parse) (?:this |the |a |my )?(?:jwt|json web token|token)(?: (ey[\w-]+\.[\w-]+(?:\.[\w-]*)?))?$/,
    examples: ['decode this jwt', 'decode jwt', 'inspect my token'],
    async run(m, k, ctx) {
      const src = String(ctx?.text || '');
      let tok = (src.match(/eyJ[\w-]+\.[\w-]+(?:\.[\w-]*)?/) || [])[0];
      if (!tok && typeof navigator !== 'undefined' && navigator.clipboard?.readText) { try { tok = ((await navigator.clipboard.readText()).match(/eyJ[\w-]+\.[\w-]+(?:\.[\w-]*)?/) || [])[0] } catch { } }
      if (!tok && m[1]) tok = m[1];
      if (!tok) {
        const wb = k.panel('JWT', k.ui.h('JWT decoder', 'Paste a token below. It is decoded on this device only.') + `<textarea class="dv-jwt" rows="5" placeholder="eyJhbGciOi..." style="width:100%;background:rgba(0,0,0,.35);border:1px solid var(--c);color:#fff;font:14px monospace;padding:8px"></textarea><pre class="dv-out" style="white-space:pre-wrap;color:#fff"></pre>`);
        const ta = wb?.querySelector?.('.dv-jwt'), out = wb?.querySelector?.('.dv-out');
        if (typeof document !== 'undefined' && ta && out) ta.oninput = () => { try { const [a, b] = ta.value.trim().split('.'); out.textContent = JSON.stringify({ header: JSON.parse(b64d(a)), payload: JSON.parse(b64d(b)) }, null, 2) } catch { out.textContent = 'Not a valid JWT yet.' } };
        return k.say('Paste the token into the box, sir, and I will decode it.');
      }
      const [h, p] = tok.split('.'); let H, P;
      try { H = JSON.parse(b64d(h)); P = JSON.parse(b64d(p)) } catch {
        if (tok === m[1]) { k.panel('JWT', k.ui.h('Could not decode', 'Spoken text loses capital letters, which a token needs.') + k.ui.p('Copy the token to the clipboard and say "decode this jwt", or type it.')); return k.say('That token was mangled by the lowercasing, sir. Copy it to the clipboard and say decode this jwt.') }
        throw new Error("that doesn't look like a valid JWT");
      }
      const t = v => typeof v === 'number' && v > 1e9 ? `${new Date(v * 1000).toISOString().replace('T', ' ').slice(0, 19)} UTC (${ago(new Date(v * 1000))})` : null;
      const exp = P.exp ? P.exp * 1000 < Date.now() : null;
      k.panel('JWT', k.ui.h('JSON Web Token', `${H.alg || '?'} · ${H.typ || 'JWT'}`) + (exp != null ? `<div class="big ${exp ? 'down' : 'up'}" style="font-size:clamp(24px,6cqw,44px)">${exp ? 'EXPIRED' : 'VALID TIME'}</div>` : '')
        + k.ui.kv([['Issued', t(P.iat)], ['Expires', t(P.exp)], ['Not before', t(P.nbf)], ['Subject', P.sub], ['Issuer', P.iss], ['Audience', Array.isArray(P.aud) ? P.aud.join(', ') : P.aud]])
        + k.ui.p('Header') + `<pre style="white-space:pre-wrap;color:#fff">${k.esc(JSON.stringify(H, null, 2))}</pre>` + k.ui.p('Payload') + `<pre style="white-space:pre-wrap;color:#fff">${k.esc(JSON.stringify(P, null, 2))}</pre>`
        + k.ui.note('Decoded locally; the signature is not verified.'));
      return k.say(`A ${H.alg || 'unsigned'} token${P.sub ? ` for subject ${P.sub}` : ''}${exp == null ? ' with no expiry' : exp ? ', and it has expired' : `, valid until ${t(P.exp).slice(0, 16)}`}.`);
    },
  },
  {
    id: 'dv_cron', name: 'Cron explainer',
    desc: 'Explains a cron expression in plain English and lists the next run times.',
    re: /^(?:explain (?:the )?(?:cron|crontab)(?: expression| schedule)?|what does (?:the )?(?:cron|crontab)(?: expression)?|cron(?: expression)?|crontab) ((?:@\w+)|(?:[\d*/,a-z-]+ ){4}[\d*/,a-z-]+)(?: mean)?$/,
    examples: ['explain cron */15 * * * *', 'what does cron 0 9 * * 1-5 mean', 'cron 30 2 1 * *', 'explain cron @daily'],
    async run(m, k) {
      const c = cronParse(m[1]), text = cronExplain(c), next = cronNext(c);
      k.panel('CRON', k.ui.h(m[1], 'minute · hour · day of month · month · day of week') + k.ui.quote(k.cap(text.slice(0, 1)) + text.slice(1) + '.')
        + k.ui.table(['Field', 'Value', 'Means'], [['Minute', c.p[0], [...c.min].length === 60 ? 'every' : [...c.min].slice(0, 12).join(', ')], ['Hour', c.p[1], [...c.hr].length === 24 ? 'every' : [...c.hr].join(', ')], ['Day of month', c.p[2], c.p[2] === '*' ? 'every' : [...c.dom].join(', ')], ['Month', c.p[3], c.p[3] === '*' ? 'every' : [...c.mon].map(x => MON[x - 1].slice(0, 3)).join(', ')], ['Day of week', c.p[4], c.p[4] === '*' ? 'every' : [...c.dow].map(x => DOW[x].slice(0, 3)).join(', ')]])
        + k.ui.p('Next runs (your local time)') + k.ui.list(next.map(d => ({ title: d.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), meta: 'in ' + ago(new Date(2 * Date.now() - d)).replace(' ago', '') }))));
      return k.say(`That runs ${text}.`);
    },
  },
  {
    id: 'dv_hash', name: 'Hash text',
    desc: 'SHA-1, SHA-256, SHA-384 and SHA-512 digests of some text.',
    re: /^(?:hash|sha ?(?:1|256|384|512)(?: hash)?(?: of)?|(?:sha ?(?:1|256|384|512)|hash) (?:of|for)) (.+)$/,
    examples: ['sha256 of hello', 'hash password123', 'sha1 hash of jarvis'],
    async run(m, k, ctx) {
      const txt = orig(ctx, m[1]); const subtle = globalThis.crypto?.subtle; if (!subtle) throw new Error('this browser cannot hash');
      const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
      const rows = await Promise.all(['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'].map(async a => [a, hex(await subtle.digest(a, new TextEncoder().encode(txt)))]));
      k.panel('HASH', k.ui.h('Digests', `“${txt}”`) + rows.map(([a, h]) => `<p><b style="color:var(--c)">${a}</b><br><code style="word-break:break-all;color:#fff">${h}</code></p>`).join('') + k.ui.note('Computed locally; nothing left this device.'));
      const want = (m[0].match(/sha ?(1|256|384|512)/) || [, '256'])[1];
      const h = rows.find(r => r[0] === 'SHA-' + want)[1];
      return k.say(`The SHA-${want} digest begins ${h.slice(0, 8).split('').join(' ')}. The full hashes are on screen.`);
    },
  },
];
export default skills;
