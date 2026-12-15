// Sports: scores, tables, fixtures, players, Formula 1, chess, golf, tennis, UFC, rugby and a few facts.
// APIs (all keyless, CORS-enabled): ESPN public site API (incl. Formula 1),
// TheSportsDB (public test key "123"), lichess.org and api.chess.com.
export const category = 'sports';

const ESPN = 'https://site.api.espn.com/apis/site/v2/sports/';
const ESPN_STAND = 'https://site.web.api.espn.com/apis/v2/sports/';
const ESPN_ATH = 'https://site.web.api.espn.com/apis/common/v3/sports/';
const TSDB = 'https://www.thesportsdb.com/api/v1/json/123/';

// Spoken league name -> [ESPN path, display name]
const LG = {
  'nba': ['basketball/nba', 'NBA'], 'wnba': ['basketball/wnba', 'WNBA'], 'nfl': ['football/nfl', 'NFL'],
  'mlb': ['baseball/mlb', 'MLB'], 'baseball': ['baseball/mlb', 'MLB'], 'nhl': ['hockey/nhl', 'NHL'], 'hockey': ['hockey/nhl', 'NHL'],
  'college football': ['football/college-football', 'College football'], 'ncaa football': ['football/college-football', 'College football'],
  'college basketball': ['basketball/mens-college-basketball', 'College basketball'],
  'premier league': ['soccer/eng.1', 'Premier League'], 'epl': ['soccer/eng.1', 'Premier League'], 'english premier league': ['soccer/eng.1', 'Premier League'],
  'championship': ['soccer/eng.2', 'EFL Championship'], 'efl championship': ['soccer/eng.2', 'EFL Championship'], 'fa cup': ['soccer/eng.fa', 'FA Cup'],
  'champions league': ['soccer/uefa.champions', 'Champions League'], 'europa league': ['soccer/uefa.europa', 'Europa League'],
  'la liga': ['soccer/esp.1', 'La Liga'], 'serie a': ['soccer/ita.1', 'Serie A'], 'bundesliga': ['soccer/ger.1', 'Bundesliga'],
  'ligue 1': ['soccer/fra.1', 'Ligue 1'], 'ligue un': ['soccer/fra.1', 'Ligue 1'], 'eredivisie': ['soccer/ned.1', 'Eredivisie'],
  'scottish premiership': ['soccer/sco.1', 'Scottish Premiership'], 'mls': ['soccer/usa.1', 'MLS'],
  'six nations': ['rugby/180659', 'Six Nations'], 'premiership rugby': ['rugby/267979', 'Premiership Rugby'],
  'urc': ['rugby/270557', 'United Rugby Championship'], 'united rugby championship': ['rugby/270557', 'United Rugby Championship'],
  'super rugby': ['rugby/242041', 'Super Rugby'], 'rugby world cup': ['rugby/164205', 'Rugby World Cup'],
};
const L = Object.keys(LG).sort((a, b) => b.length - a.length).join('|');
// Phrases that end in "score"/"result" but are not about sport.
const NOT_SPORT = "(?!.*\\b(?:credit|my|your|test|exam|sat|fico|seo|lighthouse|performance|movie|film|imdb|rotten|metacritic|wine|risk|health|page|word|scrabble|search|election|poll|vote|lab|blood|z)\\b)";
const T = "([a-z0-9][a-z0-9 .&'-]{1,40}?)";
// Pronouns and filler that can't be a team ("how did it do", "what is the result").
const NOT_TEAM = "(?!(?:i|it|we|you|they|he|she|this|that|what|final|my|your|our|their|the (?:stock|market|economy)|stocks?|markets?)\\b)";

const fmtDate = (s, time = true) => { const d = new Date(s); return isNaN(d) ? '' : d.toLocaleString(undefined, time ? { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' } : { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) };
const spokenDate = s => { const d = new Date(s); return isNaN(d) ? 'soon' : d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) };
const ymd = d => d.toISOString().slice(0, 10).replace(/-/g, '');
const sc = x => (x == null ? '' : typeof x === 'object' ? (x.displayValue ?? x.value ?? '') : x);
const clean = q => String(q || '').trim().replace(/^the /, '').replace(/\s+(?:fc|football club)$/, '');

// TheSportsDB club search that checks the hit really is the team asked for (falls back to ESPN's full name).
async function tsdbTeam(q, k) {
  const ok = t => t && [t.strTeam, t.strTeamAlternate, t.strTeamShort].join(',').toLowerCase().includes(q);
  const search = async n => { const d = await k.get(TSDB + 'searchteams.php?t=' + encodeURIComponent(n), { ttl: 86400 }); return (d.teams || []).filter(t => t.strGender !== 'Female').concat(d.teams || []) };
  const e = await findTeam(q, k).catch(() => null); // ESPN knows nicknames ("lakers" -> "Los Angeles Lakers")
  if (e) { const hit = (await search(e.name))[0]; if (hit) return hit }
  return (await search(q)).find(ok) || null;
}

const tLogo = x => (x.team && (x.team.logo || (x.team.logos && x.team.logos[0] && x.team.logos[0].href))) || (x.athlete && x.athlete.flag && x.athlete.flag.href) || '';
// One ESPN event -> flat row for a team sport.
function game(e) {
  const c = (e.competitions || [])[0] || {}, cs = c.competitors || [];
  const home = cs.find(x => x.homeAway === 'home') || cs[0] || {}, away = cs.find(x => x.homeAway === 'away') || cs[1] || {};
  const st = (c.status || e.status || {}).type || {};
  const nm = x => (x.team && (x.team.shortDisplayName || x.team.displayName)) || (x.athlete && x.athlete.displayName) || 'TBD';
  return { date: e.date, state: st.state || 'pre', detail: st.shortDetail || st.detail || '', home: nm(home), away: nm(away), hs: sc(home.score), as: sc(away.score),
    hId: home.id || (home.team && home.team.id), aId: away.id || (away.team && away.team.id), hw: home.winner, aw: away.winner,
    logo: tLogo(home), hLogo: tLogo(home), aLogo: tLogo(away), venue: c.venue && c.venue.fullName, name: e.name };
}
const line = g => g.state === 'pre' ? `${g.home} v ${g.away}` : `${g.home} ${g.hs} – ${g.as} ${g.away}`;
const gameRow = g => ({ title: line(g), sub: [g.state === 'pre' ? fmtDate(g.date) : '', g.venue].filter(Boolean).join(' · '), meta: g.state === 'pre' ? 'UPCOMING' : g.detail, img: g.logo });

async function scoreboard(path, k) {
  let d = await k.get(ESPN + path + '/scoreboard', { ttl: 60 });
  if ((d.events || []).length) return d;
  // Nothing today: look back a few days, then forward a few days.
  for (const off of [-1, -2, -3, 1, 2, 3, 4, 5, 6]) {
    const day = new Date(Date.now() + off * 864e5);
    try { d = await k.get(ESPN + path + '/scoreboard?dates=' + ymd(day), { ttl: 300 }) } catch { continue }
    if ((d.events || []).length) return d;
  }
  return d;
}

// Team name -> {id, name, sport, league, path, logo}
async function findTeam(q, k) {
  q = clean(q);
  const d = await k.get('https://site.api.espn.com/apis/search/v2?limit=5&query=' + encodeURIComponent(q), { ttl: 86400 });
  const grp = (d.results || []).find(r => r.type === 'team');
  const t = grp && grp.contents && grp.contents.find(c => /~t:\d+/.test(c.uid || '') && c.defaultLeagueSlug && c.sport);
  if (!t) return null;
  return { id: t.uid.match(/~t:(\d+)/)[1], name: t.displayName, sport: t.sport, league: t.defaultLeagueSlug, path: t.sport + '/' + t.defaultLeagueSlug, logo: t.image && t.image.default, web: t.link && t.link.web, sub: t.subtitle };
}
async function teamSchedule(t, k, upcoming) {
  const base = ESPN + t.path + '/teams/' + t.id + '/schedule';
  let d = await k.get(base, { ttl: 300 });
  if (!upcoming && !(d.events || []).some(e => game(e).state === 'post') && d.season && d.season.year) {
    try { const p = await k.get(base + '?season=' + (d.season.year - 1), { ttl: 3600 }); if ((p.events || []).length) d = { ...p, team: d.team } } catch {}
  }
  let ev = (d.events || []).map(game);
  if (upcoming && t.sport === 'soccer' && !ev.some(g => g.state === 'pre')) {
    try { const f = await k.get(base + '?fixture=true', { ttl: 300 }); ev = ev.concat((f.events || []).map(game)) } catch {}
  }
  ev.sort((a, b) => new Date(a.date) - new Date(b.date));
  return { team: d.team || {}, events: ev };
}
const noTeam = (k, q) => k.say(`I couldn't find a team called ${clean(q)}, sir.`);

async function standingsGroups(path, k) {
  const d = await k.get(ESPN_STAND + path + '/standings', { ttl: 600 });
  const groups = (d.children && d.children.length ? d.children : [d]).filter(g => g.standings && g.standings.entries && g.standings.entries.length);
  const stat = (e, n) => { const s = (e.stats || []).find(x => x.name === n || x.type === n || x.abbreviation === n); return s ? (s.displayValue ?? s.value) : '' };
  for (const g of groups) {
    const key = g.standings.entries.some(e => stat(e, 'rank') !== '') ? 'rank' : g.standings.entries.some(e => stat(e, 'playoffSeed') !== '') ? 'playoffSeed' : null;
    g.standings.entries.sort((a, b) => key ? (+stat(a, key) || 99) - (+stat(b, key) || 99) : (+stat(b, 'winPercent') || 0) - (+stat(a, 'winPercent') || 0));
  }
  return { name: d.name, groups, stat };
}

// ESPN Formula 1: a season's events (with sessions), latest session of a kind, standings.
const F1S = { FP1: 'Practice 1', FP2: 'Practice 2', FP3: 'Practice 3', Qual: 'Qualifying', Race: 'Race', SS: 'Sprint qualifying', Sprint: 'Sprint', SQ: 'Sprint qualifying' };
async function f1Season(k, yr) {
  const d = await k.get(ESPN + 'racing/f1/scoreboard?dates=' + yr, { ttl: 1800 });
  return { events: (d.events || []).slice().sort((a, b) => new Date(a.date) - new Date(b.date)) };
}
async function f1Latest(k, kind) {
  const yr = new Date().getFullYear();
  for (const y of [yr, yr - 1]) {
    const { events } = await f1Season(k, y);
    for (const e of events.slice().reverse()) {
      const c = (e.competitions || []).find(c => c.type && c.type.abbreviation === kind && c.status && c.status.type && c.status.type.completed && (c.competitors || []).length);
      if (c) return { e, c };
    }
  }
  return null;
}
const f1Stat = (x, n) => { const s = (x.stats || []).find(s => s.name === n); return s ? s.displayValue : '' };
async function f1Standings(k, yr, which) {
  const d = await k.get(ESPN_STAND + 'racing/f1/standings' + (yr ? '?season=' + yr : ''), { ttl: 1800 });
  const g = (d.children || [])[which], rows = ((g && g.standings && g.standings.entries) || []).slice();
  if (!rows.length) return null;
  const pts = x => +(f1Stat(x, 'championshipPts') || f1Stat(x, 'points')) || 0;
  rows.sort((a, b) => (+f1Stat(a, 'rank') || 99) - (+f1Stat(b, 'rank') || 99));
  return { season: yr || (g.standings.season) || (d.seasons && d.seasons[0] && d.seasons[0].year) || '', rows, pts };
}

// ---------- visuals (scoped .spx styles, injected into each panel) ----------
const STYLE = `<style>
.spx-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px;margin:10px 0}
.spx-c{border:1px solid color-mix(in srgb,var(--c) 35%,transparent);background:linear-gradient(160deg,color-mix(in srgb,var(--c) 10%,transparent),transparent);padding:10px 12px;animation:pkIn .45s both;position:relative;overflow:hidden}
.spx-c.live{border-color:#ff4d5e;box-shadow:0 0 16px rgba(255,77,94,.25)}
.spx-st{display:inline-flex;align-items:center;gap:6px;font:700 10px Orbitron,sans-serif;letter-spacing:.12em;padding:2px 8px;margin-bottom:6px;border:1px solid currentColor}
.spx-st.live{color:#ff4d5e}.spx-st.live:before{content:'';width:7px;height:7px;border-radius:50%;background:#ff4d5e;animation:spxBlink 1s infinite}
.spx-st.post{color:#9fb4c8}.spx-st.pre{color:var(--warn,#ffb347)}
.spx-tm{display:flex;align-items:center;gap:10px;padding:4px 0;color:#fff;font-size:16px}
.spx-tm img{width:30px;height:30px;object-fit:contain;flex:none;filter:drop-shadow(0 0 4px rgba(255,255,255,.25))}
.spx-tm span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.spx-tm b{font:700 20px Orbitron,sans-serif;min-width:34px;text-align:right}
.spx-tm.lose{opacity:.55}.spx-tm.win b{color:#7dffb0;text-shadow:0 0 10px #7dffb0}
.spx-sub{font-size:12px;opacity:.65;margin-top:4px}
.spx-hero{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:12px;text-align:center;margin:10px 0 14px}
.spx-hero img{width:min(110px,22cqw);height:min(110px,22cqw);object-fit:contain;filter:drop-shadow(0 0 14px var(--c));animation:pkIn .6s both}
.spx-hero .n{color:#fff;font-size:16px;margin-top:6px}
.spx-hero .s{font:700 clamp(30px,10cqw,70px)/1 Orbitron,sans-serif;color:#fff;text-shadow:0 0 24px var(--c);white-space:nowrap}
.spx-t{width:100%;border-collapse:collapse;margin:10px 0;font-size:14px}
.spx-t th{font:600 10px Orbitron,sans-serif;letter-spacing:.12em;color:var(--c);text-align:left;padding:5px;border-bottom:1px solid var(--c)}
.spx-t td{padding:5px;border-bottom:1px solid color-mix(in srgb,var(--c) 15%,transparent);color:#fff;vertical-align:middle}
.spx-t tr{animation:pkIn .4s both}.spx-t img{width:22px;height:22px;object-fit:contain;vertical-align:middle;margin-right:8px}
.spx-t td:has(>.bar){width:22%;min-width:70px}.spx-t .bar{height:8px;background:linear-gradient(90deg,var(--c),var(--c2));box-shadow:0 0 8px var(--c);transform-origin:left;animation:pkGrow .9s both;min-width:2px}
.spx-t tr.sptop td{background:color-mix(in srgb,#7dffb0 8%,transparent)}.spx-t tr.spbot td{background:color-mix(in srgb,#ff6b6b 8%,transparent)}
.spx-rb{display:flex;flex-direction:column;gap:6px;margin:10px 0}
.spx-rb>*{display:grid;grid-template-columns:24px 26px minmax(90px,30%) 1fr auto;gap:8px;align-items:center;font-size:14px;color:#fff;text-decoration:none;animation:pkIn .4s both}
.spx-rb img{width:24px;height:24px;object-fit:cover;border-radius:3px}.spx-rb em{font:700 11px Orbitron,sans-serif;color:var(--c);font-style:normal}
.spx-rb i{display:block;height:12px;transform-origin:left;animation:pkGrow 1s both}.spx-rb b{font:600 13px Orbitron,sans-serif}
.spx-form{display:flex;gap:8px;justify-content:center;margin:12px 0}
.spx-form b{width:38px;height:38px;border-radius:50%;display:grid;place-items:center;font:700 15px Orbitron,sans-serif;color:#02070d;animation:pkIn .4s both}
.spx-form .W{background:#7dffb0;box-shadow:0 0 12px #7dffb0}.spx-form .D{background:#ffd166;box-shadow:0 0 12px #ffd166}.spx-form .L{background:#ff6b6b;box-shadow:0 0 12px #ff6b6b}
.spx-cd{display:flex;gap:10px;justify-content:center;margin:10px 0}
.spx-cd div{min-width:64px;text-align:center;border:1px solid color-mix(in srgb,var(--c) 45%,transparent);background:color-mix(in srgb,var(--c) 8%,transparent);padding:6px 4px}
.spx-cd b{display:block;font:700 clamp(22px,6cqw,40px)/1.1 Orbitron,sans-serif;color:#fff;text-shadow:0 0 14px var(--c)}
.spx-cd span{font:600 9px Orbitron,sans-serif;letter-spacing:.14em;color:var(--c)}
.spx-pod{display:flex;align-items:flex-end;justify-content:center;gap:10px;margin:14px 0}
.spx-pod>div{flex:1;max-width:160px;text-align:center;animation:pkIn .6s both}
.spx-pod img{width:44px;height:30px;object-fit:cover;border:1px solid rgba(255,255,255,.3)}
.spx-pod .nm{color:#fff;font-size:15px;margin:4px 0}
.spx-pod .st{font:700 28px Orbitron,sans-serif;color:#02070d;display:grid;place-items:center;transform-origin:bottom;animation:spxRise .9s both}
.spx-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px 18px;margin:10px 0}
.spx-grid div{border-top:2px solid var(--c);padding:4px 8px;color:#fff;font-size:14px;background:color-mix(in srgb,var(--c) 6%,transparent);animation:pkIn .4s both;display:flex;gap:8px;align-items:center}
.spx-grid div:nth-child(even){margin-top:22px}.spx-grid em{font:700 12px Orbitron,sans-serif;color:var(--c);font-style:normal}
.spx-grid img{width:22px;height:15px;object-fit:cover}
.spx-big{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin:12px 0}
.spx-big div{text-align:center;border:1px solid color-mix(in srgb,var(--c) 35%,transparent);padding:10px 6px;animation:pkIn .45s both}
.spx-big b{display:block;font:700 clamp(24px,7cqw,44px)/1.1 Orbitron,sans-serif;color:#fff;text-shadow:0 0 16px var(--c)}
.spx-big span{font:600 10px Orbitron,sans-serif;letter-spacing:.12em;color:var(--c);text-transform:uppercase}.spx-big small{display:block;opacity:.6;font-size:12px}
@keyframes spxBlink{50%{opacity:.2}}@keyframes spxRise{from{transform:scaleY(0)}}
</style>`;
const DEF_LOGO = 'https://a.espncdn.com/i/teamlogos/default-team-logo-500.png';
const dl = (i, s = .05) => `animation-delay:${(i * s).toFixed(2)}s`;
const img = (k, src, alt = '') => src ? `<img src="${k.esc(src)}" alt="${k.esc(alt)}" loading="lazy" onerror="this.style.visibility='hidden'">` : '';
// Status chip: LIVE (pulsing), FINAL, or kick-off time.
const chip = (k, g) => `<span class="spx-st ${g.state}">${k.esc(g.state === 'in' ? 'LIVE · ' + g.detail : g.state === 'post' ? (g.detail || 'FINAL').toUpperCase() : fmtDate(g.date))}</span>`;
// A scoreboard card for one game (team sport).
const card = (k, g, i = 0) => { const row = (n, logo, s, w, l) => `<div class="spx-tm ${w ? 'win' : l ? 'lose' : ''}">${img(k, logo || DEF_LOGO)}<span>${k.esc(n)}</span><b>${g.state === 'pre' ? '' : k.esc(s)}</b></div>`;
  return `<div class="spx-c ${g.state === 'in' ? 'live' : ''}" style="${dl(i)}">${chip(k, g)}${row(g.away, g.aLogo, g.as, g.aw, g.hw)}${row(g.home, g.hLogo, g.hs, g.hw, g.aw)}${g.venue ? `<div class="spx-sub">${k.esc(g.venue)}</div>` : ''}</div>` };
const cards = (k, gs) => `<div class="spx-g">${gs.map((g, i) => card(k, g, i)).join('')}</div>`;
// Big head-to-head: logos either side of the score.
const hero = (k, g, mid) => `<div class="spx-hero"><div>${img(k, g.hLogo || DEF_LOGO)}<div class="n">${k.esc(g.home)}</div></div><div><div class="s">${k.esc(mid)}</div>${chip(k, g)}</div><div>${img(k, g.aLogo || DEF_LOGO)}<div class="n">${k.esc(g.away)}</div></div></div>`;
// Table whose cells are raw HTML (escape before passing).
const tbl = (head, rows, cls = []) => `<table class="spx-t"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr class="${cls[i] || ''}" style="${dl(i, .03)}">${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
const barCell = (v, max, col) => `<div class="bar" style="width:${Math.max(2, (+v || 0) / (max || 1) * 100).toFixed(1)}%${col ? `;background:${col};box-shadow:0 0 8px ${col}` : ''}"></div>`;
// Ranked bars with an image per row: [{img, label, value, show, color, href}]. base lifts the zero so close values still differ.
const rankBars = (k, items, base = 0) => { const max = Math.max(...items.map(x => (+x.value || 0) - base), 1);
  return `<div class="spx-rb">${items.map((x, i) => { const inner = `<em>${i + 1}</em>${x.img ? img(k, x.img) : '<span></span>'}<span>${k.esc(x.label)}</span><i style="width:${Math.max(1, ((+x.value || 0) - base) / max * 100).toFixed(1)}%;background:${x.color || 'linear-gradient(90deg,var(--c),var(--c2))'};box-shadow:0 0 8px ${x.color || 'var(--c)'};${dl(i, .04)}"></i><b>${k.esc(x.show ?? x.value)}</b>`;
    return x.href ? `<a href="${k.esc(x.href)}" target="_blank" rel="noopener" style="${dl(i, .04)}">${inner}</a>` : `<div style="${dl(i, .04)}">${inner}</div>` }).join('')}</div>` };
const formPills = (k, res) => `<div class="spx-form">${res.map((r, i) => `<b class="${r}" style="${dl(i, .08)}">${r}</b>`).join('')}</div>`;
const bigStats = (k, items) => `<div class="spx-big">${items.map(([l, v, sm], i) => `<div style="${dl(i)}"><span>${k.esc(l)}</span><b>${k.esc(v)}</b>${sm ? `<small>${k.esc(sm)}</small>` : ''}</div>`).join('')}</div>`;
// Live countdown blocks; tick() keeps them running while the panel is open.
const cdParts = ms => { ms = Math.max(0, ms); return [Math.floor(ms / 864e5), Math.floor(ms / 36e5) % 24, Math.floor(ms / 6e4) % 60, Math.floor(ms / 1e3) % 60] };
const countdown = (k, when) => `<div class="spx-cd" data-to="${+new Date(when)}">${cdParts(new Date(when) - Date.now()).map((v, i) => `<div><b>${String(v).padStart(2, '0')}</b><span>${['DAYS', 'HOURS', 'MINS', 'SECS'][i]}</span></div>`).join('')}</div>`;
function tick(wb) {
  if (typeof window === 'undefined' || !wb || !wb.querySelector) return;
  const el = wb.querySelector('.spx-cd'); if (!el || !el.dataset) return;
  const t = +el.dataset.to, bs = el.querySelectorAll('b');
  const id = setInterval(() => { if (!el.isConnected) return clearInterval(id); cdParts(t - Date.now()).forEach((v, i) => { if (bs[i]) bs[i].textContent = String(v).padStart(2, '0') }) }, 1000);
}
const flagOf = x => x && x.flag && x.flag.href;
const podium = (k, rows) => { const o = [rows[1], rows[0], rows[2]], h = [70, 100, 50], col = ['#c0c8d4', '#ffd166', '#d9925b'], pos = [2, 1, 3];
  return `<div class="spx-pod">${o.map((x, i) => x ? `<div style="${dl(i, .15)}">${img(k, flagOf(x.athlete))}<div class="nm">${k.esc(x.athlete.displayName)}</div><div class="st" style="height:${h[i]}px;background:${col[i]};box-shadow:0 0 18px ${col[i]};${dl(i, .15)}">${pos[i]}</div></div>` : '').join('')}</div>` };

// F1 circuit coordinates by city (ESPN gives city/country only).
const CIRCUITS = { melbourne: [-37.8497, 144.968], shanghai: [31.3389, 121.2197], suzuka: [34.8431, 136.5407], sakhir: [26.0325, 50.5106], bahrain: [26.0325, 50.5106], jeddah: [21.6319, 39.1044],
  florida: [25.9581, -80.2389], miami: [25.9581, -80.2389], montreal: [45.5, -73.5228], 'monte carlo': [43.7347, 7.4206], monaco: [43.7347, 7.4206], barcelona: [41.57, 2.2611], montmelo: [41.57, 2.2611],
  spielberg: [47.2197, 14.7647], zeltweg: [47.2197, 14.7647], silverstone: [52.0786, -1.0169], stavelot: [50.4372, 5.9714], spa: [50.4372, 5.9714], 'spa-francorchamps': [50.4372, 5.9714],
  budapest: [47.5789, 19.2486], mogyorod: [47.5789, 19.2486], zandvoort: [52.3888, 4.5409], monza: [45.6156, 9.2811], madrid: [40.4637, -3.6163], baku: [40.3725, 49.8533],
  'kuala lumpur': [2.7608, 101.7382], sepang: [2.7608, 101.7382], singapore: [1.2914, 103.864], austin: [30.1328, -97.6411], 'mexico city': [19.4042, -99.0907],
  'sao paulo': [-23.7036, -46.6997], 'são paulo': [-23.7036, -46.6997], nevada: [36.1147, -115.1728], 'las vegas': [36.1147, -115.1728], lusail: [25.49, 51.4542], doha: [25.49, 51.4542],
  'abu dhabi': [24.4672, 54.6031], 'yas marina': [24.4672, 54.6031], imola: [44.3439, 11.7167], portimao: [37.227, -8.6267], 'portimão': [37.227, -8.6267], istanbul: [40.9517, 29.405],
  sochi: [43.4057, 39.9578], hockenheim: [49.3278, 8.5656], nurburg: [50.3356, 6.9475], 'nürburg': [50.3356, 6.9475], nurburgring: [50.3356, 6.9475], 'magny-cours': [46.8642, 3.1633],
  indianapolis: [39.795, -86.2347], yeongam: [34.7333, 126.4167], 'greater noida': [28.3487, 77.5331], 'new delhi': [28.3487, 77.5331], 'le castellet': [43.2506, 5.7917],
  mugello: [43.9975, 11.3719], scarperia: [43.9975, 11.3719], valencia: [39.4589, -0.3317], adelaide: [-34.9272, 138.617], estoril: [38.7506, -9.3942], jerez: [36.7083, -6.0342],
  kyalami: [-25.9894, 28.0767], midrand: [-25.9894, 28.0767], detroit: [42.33, -83.04], phoenix: [33.45, -112.07], 'long beach': [33.765, -118.189], 'watkins glen': [42.3369, -76.9272],
  'buenos aires': [-34.6943, -58.4593], zolder: [50.99, 5.2567], dijon: [47.3625, 4.8992], 'brands hatch': [51.3569, 0.2631], donington: [52.8306, -1.3797], aida: [34.915, 134.221],
  fuji: [35.3717, 138.9256], oyama: [35.3717, 138.9256], anderstorp: [57.2639, 13.6011], 'rio de janeiro': [-22.975, -43.395], jarama: [40.6171, -3.5858], 'magny cours': [46.8642, 3.1633] };
async function circuitAt(k, ci) {
  const a = (ci && ci.address) || {}, keys = [a.city, ci && ci.fullName, a.state, a.country].filter(Boolean).map(x => x.toLowerCase());
  for (const key of keys) { if (CIRCUITS[key]) return CIRCUITS[key]; const hit = Object.keys(CIRCUITS).find(c => key.includes(c)); if (hit) return CIRCUITS[hit] }
  if (!a.city) return null;
  try { const g = await k.geocode(a.city); return [g.lat, g.lon] } catch { return null }
}

// Chess.com usernames for famous players
const CHESSCOM = { 'magnus carlsen': 'magnuscarlsen', 'magnus': 'magnuscarlsen', 'carlsen': 'magnuscarlsen', 'hikaru nakamura': 'hikaru', 'hikaru': 'hikaru', 'nakamura': 'hikaru',
  'fabiano caruana': 'fabianocaruana', 'caruana': 'fabianocaruana', 'gukesh': 'gukeshdommaraju', 'gukesh dommaraju': 'gukeshdommaraju', 'alireza firouzja': 'firouzja2003', 'firouzja': 'firouzja2003',
  'levy rozman': 'gothamchess', 'gothamchess': 'gothamchess', 'gotham chess': 'gothamchess', 'anish giri': 'anishgiri', 'ian nepomniachtchi': 'lachesisq', 'nepo': 'lachesisq',
  'wesley so': 'gmwso', 'praggnanandhaa': 'rpragchess', 'pragg': 'rpragchess', 'ding liren': 'dingliren', 'daniel naroditsky': 'danielnaroditsky' };
const FAMOUS = Object.keys(CHESSCOM).sort((a, b) => b.length - a.length).join('|');

const WC = [[1930, 'Uruguay', 'Argentina', 'Uruguay'], [1934, 'Italy', 'Czechoslovakia', 'Italy'], [1938, 'Italy', 'Hungary', 'France'], [1950, 'Uruguay', 'Brazil', 'Brazil'], [1954, 'West Germany', 'Hungary', 'Switzerland'],
  [1958, 'Brazil', 'Sweden', 'Sweden'], [1962, 'Brazil', 'Czechoslovakia', 'Chile'], [1966, 'England', 'West Germany', 'England'], [1970, 'Brazil', 'Italy', 'Mexico'], [1974, 'West Germany', 'Netherlands', 'West Germany'],
  [1978, 'Argentina', 'Netherlands', 'Argentina'], [1982, 'Italy', 'West Germany', 'Spain'], [1986, 'Argentina', 'West Germany', 'Mexico'], [1990, 'West Germany', 'Argentina', 'Italy'], [1994, 'Brazil', 'Italy', 'USA'],
  [1998, 'France', 'Brazil', 'France'], [2002, 'Brazil', 'Germany', 'South Korea & Japan'], [2006, 'Italy', 'France', 'Germany'], [2010, 'Spain', 'Netherlands', 'South Africa'], [2014, 'Germany', 'Argentina', 'Brazil'],
  [2018, 'France', 'Croatia', 'Russia'], [2022, 'Argentina', 'France', 'Qatar']];

// Map positions for World Cup winners and Olympic hosts.
const WC_AT = { Uruguay: [-34.9, -56.16], Italy: [41.9, 12.5], 'West Germany': [50.73, 7.1], Germany: [52.52, 13.4], Brazil: [-15.8, -47.9], England: [51.5, -0.13], Argentina: [-34.6, -58.4], France: [48.86, 2.35], Spain: [40.42, -3.7] };
const OLY_AT = { 'Paris, France': [48.8566, 2.3522], "Milan & Cortina d'Ampezzo, Italy": [45.4642, 9.19], 'Los Angeles, USA': [34.0522, -118.2437], 'French Alps, France': [45.9237, 6.8694], 'Brisbane, Australia': [-27.4698, 153.0251], 'Salt Lake City, USA': [40.7608, -111.891] };
const OLYMPICS = [['2024-07-26', '2024-08-11', 'Summer Olympics', 'Paris, France'], ['2026-02-06', '2026-02-22', 'Winter Olympics', 'Milan & Cortina d\'Ampezzo, Italy'],
  ['2028-07-14', '2028-07-30', 'Summer Olympics', 'Los Angeles, USA'], ['2030-02-01', '2030-02-17', 'Winter Olympics', 'French Alps, France'],
  ['2032-07-23', '2032-08-08', 'Summer Olympics', 'Brisbane, Australia'], ['2034-02-10', '2034-02-26', 'Winter Olympics', 'Salt Lake City, USA']];

export const skills = [
  // ---------- Leagues (ESPN) ----------
  {
    id: 'sp_scores', name: 'League scores', desc: 'Latest scores and fixtures for the NBA, NFL, MLB, NHL, Premier League, Champions League, rugby and more.',
    re: new RegExp(`^(?:the )?(?:latest |today'?s |tonight'?s )?(${L}) (?:scores|results|games|matches|scoreboard|fixtures)(?: today| tonight| this week| this weekend)?$`),
    examples: ['nba scores', 'premier league results', 'champions league matches tonight', 'nfl scores'],
    async run(m, k) {
      const [path, name] = LG[m[1]]; k.status('CHECKING ' + name.toUpperCase());
      const d = await scoreboard(path, k), ev = (d.events || []).map(game);
      if (!ev.length) return k.say(`There are no ${name} games around today, sir.`);
      const live = ev.filter(g => g.state === 'in'), done = ev.filter(g => g.state === 'post'), next = ev.filter(g => g.state === 'pre');
      k.panel(name + ' · SCORES', STYLE + k.ui.h(name, `${ev.length} games · ${live.length} live`) + cards(k, [...live, ...done, ...next]) + k.ui.chips([`${m[1]} table`, `${m[1]} headlines`]));
      const top = (live[0] || done[0]);
      return k.say(top ? `${live.length ? live.length + ' live. ' : ''}${top.home} ${top.hs}, ${top.away} ${top.as}${live[0] ? ', in progress' : ''}. The rest are on screen.` : `${next.length} ${name} games coming up. First is ${next[0].home} against ${next[0].away}.`);
    },
  },
  {
    id: 'sp_standings', name: 'League table', desc: 'League table or standings for football, NBA, NFL, MLB, NHL and more.',
    re: new RegExp(`^(?:show |the )?(?:the )?(${L}) (?:table|standings|league table|rankings|ladder)$|^who(?:'s| is) top of the (${L})$`),
    examples: ['premier league table', 'nba standings', "who's top of the la liga", 'bundesliga table'],
    async run(m, k) {
      const key = m[1] || m[2], [path, name] = LG[key]; k.status('FETCHING TABLE');
      const { groups, stat } = await standingsGroups(path, k);
      if (!groups.length) return k.say(`ESPN has no ${name} table at the moment, sir.`);
      const soccer = path.startsWith('soccer') || path.startsWith('rugby');
      let html = STYLE + k.ui.h(name + ' standings', groups.length > 1 ? groups.map(g => g.name).join(' · ') : '');
      const team = e => img(k, (e.team.logos && e.team.logos[0] && e.team.logos[0].href) || DEF_LOGO) + k.esc(e.team.displayName);
      for (const g of groups.slice(0, 4)) {
        if (groups.length > 1) html += `<p class="sub">${k.esc(g.name)}</p>`;
        const es = g.standings.entries, n = es.length;
        if (soccer) {
          const max = Math.max(...es.map(e => +stat(e, 'points') || 0), 1);
          html += tbl(['#', 'Team', 'P', 'W', 'D', 'L', 'GD', 'Pts', ''], es.map((e, i) => [k.esc(stat(e, 'rank') || i + 1), team(e), ...['gamesPlayed', 'wins', 'ties', 'losses', 'pointDifferential'].map(x => k.esc(stat(e, x))), `<b>${k.esc(stat(e, 'points'))}</b>`, barCell(stat(e, 'points'), max)]),
            es.map((e, i) => groups.length === 1 && n > 10 ? (i < 4 ? 'sptop' : i >= n - 3 ? 'spbot' : '') : ''));
        } else {
          html += tbl(['#', 'Team', 'W', 'L', 'Pct', 'GB', 'Strk', ''], es.map((e, i) => [i + 1, team(e), stat(e, 'wins'), stat(e, 'losses'), stat(e, 'winPercent'), stat(e, 'gamesBehind'), stat(e, 'streak'), barCell(parseFloat(stat(e, 'winPercent')) || 0, 1, /^W/.test(stat(e, 'streak')) ? '#7dffb0' : /^L/.test(stat(e, 'streak')) ? '#ff6b6b' : '')].map(x => typeof x === 'string' && !x.startsWith('<') ? k.esc(x) : String(x))));
        }
      }
      k.panel(name + ' · TABLE', html + k.ui.chips([`${key} scores`, `teams in the ${key}`]));
      const lead = groups.map(g => g.standings.entries[0]).filter(Boolean);
      return k.say(lead.length > 1 ? `${lead.map(e => e.team.displayName).join(' and ')} lead their groups.` : `${lead[0].team.displayName} top the ${name}${soccer ? ' on ' + stat(lead[0], 'points') + ' points' : ''}.`);
    },
  },
  {
    id: 'sp_league_news', name: 'League headlines', desc: 'Latest ESPN headlines for a league.',
    re: new RegExp(`^(?:latest |the latest )?(${L}) (?:news|headlines|stories)$`),
    examples: ['nba headlines', 'premier league news', 'nfl headlines'],
    async run(m, k) {
      const [path, name] = LG[m[1]]; k.status('READING ESPN');
      const d = await k.get(ESPN + path + '/news?limit=12', { ttl: 600 });
      const a = d.articles || []; if (!a.length) return k.say(`No ${name} headlines just now, sir.`);
      k.panel(name + ' · HEADLINES', k.ui.h(name + ' headlines', 'ESPN') + k.ui.list(a.map(x => ({ title: x.headline, sub: x.description, img: x.images && x.images[0] && x.images[0].url, href: x.links && x.links.web && x.links.web.href, meta: x.published ? fmtDate(x.published, false).replace(/, \d{4}$/, '') : null }))));
      return k.say(`The top ${name} story: ${a[0].headline}.`);
    },
  },
  {
    id: 'sp_league_teams', name: 'Teams in a league', desc: 'Every team in a league with its badge.',
    re: new RegExp(`^(?:which |what )?(?:teams|clubs) (?:are )?in the (${L})$|^(${L}) (?:teams|clubs)$`),
    examples: ['teams in the premier league', 'nba teams', 'clubs in the serie a'],
    async run(m, k) {
      const key = m[1] || m[2], [path, name] = LG[key]; k.status('LISTING TEAMS');
      const { groups } = await standingsGroups(path, k);
      const teams = groups.flatMap(g => g.standings.entries.map(e => e.team)).sort((a, b) => a.displayName.localeCompare(b.displayName));
      if (!teams.length) return k.say(`I couldn't get the ${name} teams, sir.`);
      k.panel(name + ' · TEAMS', k.ui.h(name, teams.length + ' teams') + k.ui.grid(teams.map(t => ({ src: (t.logos && t.logos[0] && t.logos[0].href) || 'https://a.espncdn.com/i/teamlogos/default-team-logo-500.png', caption: t.displayName }))));
      return k.say(`The ${name} has ${teams.length} teams, sir. Badges are on screen.`);
    },
  },
  // ---------- Teams ----------
  {
    id: 'sp_team_last', name: 'Team result', desc: 'The latest score or result for any team.',
    re: new RegExp(`^how did ${NOT_TEAM}(?:the )?${NOT_TEAM}${T} (?:do|get on|play)(?: last night| today| yesterday| at the weekend)?$|^${NOT_SPORT}${NOT_TEAM}(?:the )?${T} (?:score|result|last (?:game|match|result)|latest (?:score|result)|game last night)$`),
    examples: ['lakers score', 'how did arsenal do', 'chelsea result', 'how did the chiefs get on'],
    async run(m, k) {
      const q = m[1] || m[2]; k.status('FINDING TEAM');
      const t = await findTeam(q, k); if (!t) return noTeam(k, q);
      const { team, events } = await teamSchedule(t, k, false);
      const played = events.filter(g => g.state !== 'pre');
      const g = played.find(x => x.state === 'in') || played[played.length - 1];
      if (!g) return k.say(`${t.name} haven't played yet this season, sir.`);
      const won = (g.hId === t.id && g.hw) || (g.aId === t.id && g.aw), lost = (g.hId === t.id && g.aw) || (g.aId === t.id && g.hw);
      const tag = g.state === 'in' ? 'LIVE' : won ? 'WIN' : lost ? 'LOSS' : 'DRAW';
      const res = x => { const w = (x.hId === t.id && x.hw) || (x.aId === t.id && x.aw), l = (x.hId === t.id && x.aw) || (x.aId === t.id && x.hw); return w ? 'W' : l ? 'L' : 'D' };
      k.panel(t.name + ' · ' + tag, STYLE + k.ui.h(t.name, [team.recordSummary, team.standingSummary].filter(Boolean).join(' · ')) +
        hero(k, g, `${g.hs} – ${g.as}`) + k.ui.big(tag, [fmtDate(g.date, false), g.venue].filter(Boolean).join(' · '), won ? 'up' : lost ? 'down' : '') +
        (played.length > 1 ? `<p class="sub">Recent form</p>` + formPills(k, played.filter(x => x.state === 'post').slice(-5).map(res)) : '') +
        cards(k, played.slice(-6, -1).reverse()) + k.ui.chips([`when do ${clean(q)} play next`, `${clean(q)} recent form`]));
      return k.say(g.state === 'in' ? `${t.name} are playing now: ${g.home} ${g.hs}, ${g.away} ${g.as}.` : `${won ? 'A win' : lost ? 'A defeat' : 'A draw'} for ${t.name}: ${g.home} ${g.hs}, ${g.away} ${g.as}.`);
    },
  },
  {
    id: 'sp_team_next', name: 'Next game', desc: "A team's next game and upcoming fixtures.",
    re: new RegExp(`^when (?:do|does|are|is) (?:the )?${T} play(?:ing)?(?: next)?$|^(?!my |your )(?:the )?${T} (?:next (?:game|match|fixture)|fixtures|upcoming (?:games|matches|fixtures))$`),
    examples: ['when do the lakers play next', 'arsenal next match', 'liverpool fixtures'],
    async run(m, k) {
      const q = m[1] || m[2]; k.status('CHECKING FIXTURES');
      const t = await findTeam(q, k); if (!t) return noTeam(k, q);
      const { team, events } = await teamSchedule(t, k, true);
      const next = events.filter(g => g.state === 'pre' && new Date(g.date) > Date.now() - 36e5 * 3);
      if (!next.length) return k.say(`I can't see any upcoming games for ${t.name}, sir.`);
      const g = next[0], opp = g.hId === t.id ? g.away : g.home, venue = g.hId === t.id ? 'at home' : 'away';
      const wb = k.panel(t.name + ' · FIXTURES', STYLE + k.ui.h(t.name, [team.recordSummary, team.standingSummary].filter(Boolean).join(' · ')) +
        hero(k, g, 'v') + countdown(k, g.date) + k.ui.kv([['Opponent', opp], ['Where', venue], ['Venue', g.venue], ['Kick-off', fmtDate(g.date)]]) +
        `<p class="sub">Coming up</p>` + cards(k, next.slice(1, 9)) + k.ui.chips([`${clean(q)} result`, `${clean(q)} recent form`]));
      tick(wb);
      return k.say(`${t.name} play ${opp} ${venue} on ${spokenDate(g.date)}.`);
    },
  },
  {
    id: 'sp_team_form', name: 'Team form', desc: "A team's record, league position and recent form.",
    re: new RegExp(`^(?:the )?${T} (?:recent form|current form|form guide|season record|record this season|season so far)$|^how (?:are|is) ${NOT_TEAM}(?:the )?${T} doing this season$`),
    examples: ['arsenal recent form', 'how are the yankees doing this season', 'lakers season record'],
    async run(m, k) {
      const q = m[1] || m[2]; k.status('ANALYSING FORM');
      const t = await findTeam(q, k); if (!t) return noTeam(k, q);
      const { team, events } = await teamSchedule(t, k, false);
      const done = events.filter(g => g.state === 'post').slice(-10);
      if (!done.length) return k.say(`${t.name} haven't played this season yet, sir.`);
      const res = done.map(g => { const w = (g.hId === t.id && g.hw) || (g.aId === t.id && g.aw), l = (g.hId === t.id && g.aw) || (g.aId === t.id && g.hw); return w ? 'W' : l ? 'L' : 'D' });
      const cnt = c => res.filter(x => x === c).length;
      k.panel(t.name + ' · FORM', STYLE + `<div style="display:flex;gap:14px;align-items:center">${t.logo ? img(k, t.logo).replace('<img', '<img style="width:64px;height:64px;object-fit:contain"') : ''}<div>${k.ui.h(t.name, team.standingSummary || t.sub || '')}</div></div>` + formPills(k, res) + k.ui.note('Last ' + res.length + ', oldest first') +
        k.ui.kv([['Record', team.recordSummary], ['Position', team.standingSummary], ['Last 10 wins', cnt('W')], ['Last 10 losses', cnt('L')], ['Last 10 draws', cnt('D') || null]]) +
        k.ui.bars([{ label: 'Wins', value: cnt('W') }, { label: 'Draws', value: cnt('D') }, { label: 'Losses', value: cnt('L') }]) +
        cards(k, done.slice().reverse()) + k.ui.chips([`when do ${clean(q)} play next`]));
      return k.say(`${t.name} have won ${cnt('W')} of their last ${done.length}${team.standingSummary ? ', and sit ' + team.standingSummary : ''}.`);
    },
  },
  {
    id: 'sp_team_info', name: 'Club profile', desc: 'Club history, stadium, founding year and badge (TheSportsDB).',
    re: /^(?:club|football club|sports team) (?:info|profile|history)(?: for| on| of)? (?:the )?(.+)$|^(?:the )?([a-z0-9 .&'-]{2,40}?) (?:football club|fc|club) (?:info|profile|history)$|^tell me about (?:the )?([a-z0-9 .&'-]{2,40}?) (?:football club|fc|sports team)$/,
    examples: ['club profile arsenal', 'barcelona club history', 'tell me about the liverpool football club'],
    async run(m, k) {
      const q = clean(m[1] || m[2] || m[3]); k.status('CONSULTING THE ARCHIVES');
      const t = await tsdbTeam(q, k);
      if (!t) return k.say(`I have no club file on ${q}, sir.`);
      const bio = (t.strDescriptionEN || '').split(/\n+/).filter(Boolean);
      const parts = (t.strLocation || '').split(',').map(x => x.trim()).filter(x => x && x !== t.strCountry);
      let at = null; for (const c of [parts[1], parts[0]].filter(Boolean)) { try { at = await k.geocode(c); break } catch {} }
      const top = STYLE + k.ui.h(t.strTeam, [t.strLeague, t.strCountry].filter(Boolean).join(' · ')) + (t.strBadge ? `<img src="${k.esc(t.strBadge)}" alt="" style="float:right;width:min(140px,30%);margin:0 0 8px 12px;filter:drop-shadow(0 0 12px var(--c))">` : '') +
        k.ui.kv([['Founded', t.intFormedYear], ['Stadium', t.strStadium], ['Capacity', t.intStadiumCapacity ? k.num(t.intStadiumCapacity) : null], ['Location', t.strLocation], ['Sport', t.strSport], ['Nickname', (t.strTeamAlternate || '').split(',')[0]]]);
      const rest = bio.slice(0, 3).map(p => k.ui.p(p)).join('') + (t.strFanart1 ? k.ui.img(t.strFanart1, t.strTeam) : '') +
        k.ui.links([['Website', t.strWebsite ? 'https://' + t.strWebsite.replace(/^https?:\/\//, '') : ''], ['Wikipedia', 'https://en.wikipedia.org/wiki/' + encodeURIComponent(t.strTeam)]].filter(x => x[1])) + k.ui.chips([`${q} result`, `${q} fixtures`]);
      if (at) await k.mapPoints(t.strTeam + ' · PROFILE', [{ lat: at.lat, lon: at.lon, label: t.strStadium || t.strTeam, info: `<b>${k.esc(t.strStadium || t.strTeam)}</b><br>${k.esc(t.strLocation || '')}`, size: 1.6 }], { html: top, after: rest, zoom: 12, height: '38vh' });
      else k.panel(t.strTeam + ' · PROFILE', top + rest);
      return k.say(`${t.strTeam}${t.intFormedYear ? ', founded in ' + t.intFormedYear : ''}${t.strStadium ? ', play at ' + t.strStadium : ''}.`);
    },
  },
  {
    id: 'sp_team_badge', name: 'Team badge', desc: "A club's badge, logo and kit images.",
    re: /^(?:show (?:me )?)?(?:the )?([a-z0-9 .&'-]{2,40}?) (?:club badge|team badge|football badge|crest|club crest|team logo|club logo|home kit)$/,
    examples: ['arsenal club badge', 'show me the juventus crest', 'lakers team logo'],
    async run(m, k) {
      const q = clean(m[1]); k.status('FETCHING BADGE');
      const t = await tsdbTeam(q, k);
      if (!t || !(t.strBadge || t.strLogo)) {
        const e = await findTeam(q, k); if (!e || !e.logo) return k.say(`I couldn't find a badge for ${q}, sir.`);
        k.panel(e.name + ' · BADGE', k.ui.h(e.name, e.sub) + k.ui.img(e.logo, e.name)); return k.say(`The ${e.name} badge, sir.`);
      }
      const pics = [[t.strBadge, 'Badge'], [t.strLogo, 'Logo'], [t.strEquipment, 'Kit'], [t.strBanner, 'Banner']].filter(x => x[0]);
      k.panel(t.strTeam + ' · BADGE', k.ui.h(t.strTeam, t.strLeague) + k.ui.img(t.strBadge || t.strLogo, t.strTeam).replace('class="hero"', 'class="hero" style="max-height:260px"') + (pics.length > 1 ? k.ui.grid(pics.slice(1).map(([src, caption]) => ({ src, caption }))) : ''));
      return k.say(`The ${t.strTeam} badge, sir.`);
    },
  },
  {
    id: 'sp_athlete', name: 'Player profile', desc: 'Player profile and season stats for athletes in any ESPN sport.',
    re: /^(?:player (?:profile|stats|info)(?: for| on| of)? (.+)|(.+?) (?:player profile|career stats|stats this season|season stats|player stats))$/,
    examples: ['player profile bukayo saka', 'lebron james stats this season', 'patrick mahomes season stats'],
    async run(m, k) {
      const q = (m[1] || m[2]).trim(); k.status('SCOUTING ' + q.toUpperCase());
      const s = await k.get('https://site.api.espn.com/apis/search/v2?limit=5&query=' + encodeURIComponent(q), { ttl: 86400 });
      const grp = (s.results || []).find(r => r.type === 'player'), p = grp && grp.contents && grp.contents.find(c => /~a:\d+/.test(c.uid || '') && c.sport && c.defaultLeagueSlug);
      if (!p) return k.say(`I couldn't find a player called ${q}, sir.`);
      const id = p.uid.match(/~a:(\d+)/)[1];
      const d = await k.get(ESPN_ATH + p.sport + '/' + p.defaultLeagueSlug + '/athletes/' + id, { ttl: 3600 });
      const a = d.athlete || {}, st = (a.statsSummary && a.statsSummary.statistics) || [];
      k.panel(a.displayName + ' · PLAYER', k.ui.h(a.displayName || p.displayName, [a.position && a.position.displayName, a.team && a.team.displayName].filter(Boolean).join(' · ')) +
        (a.headshot && a.headshot.href ? k.ui.img(a.headshot.href, a.displayName).replace('class="hero"', 'class="hero" style="max-height:220px"') : '') +
        k.ui.kv([['Age', a.age], ['Born', a.displayDOB], ['Birthplace', a.displayBirthPlace], ['Height', a.displayHeight], ['Weight', a.displayWeight], ['Shirt', a.displayJersey], ['Experience', a.displayExperience], ['Draft', a.displayDraft]]) +
        (st.length ? `<p class="sub">${k.esc(a.statsSummary.displayName || 'Season stats')}</p>` + k.ui.kv(st.map(x => [x.shortDisplayName || x.abbreviation || x.displayName, x.displayValue + (x.rankDisplayValue ? ' (' + x.rankDisplayValue + ')' : '')])) : '') +
        k.ui.links([['ESPN profile', (a.links || []).map(l => l.href).find(h => /^https:\/\/www\.espn/.test(h || '')) || 'https://www.espn.com']]));
      const top = st.find(x => /^avg/.test(x.name || '') || /per game/i.test(x.displayName || ''));
      return k.say(`${a.displayName || p.displayName}${a.team ? ' of ' + a.team.displayName : ''}${a.position ? ', ' + a.position.displayName.toLowerCase() : ''}${top ? `, averaging ${top.displayValue} ${(top.displayName || '').toLowerCase()}` : ''}.`);
    },
  },
  // ---------- Other sports (ESPN) ----------
  {
    id: 'sp_tennis', name: 'Tennis scores', desc: 'Latest ATP and WTA results.',
    re: /^(?:latest )?(atp|wta|tennis|men'?s tennis|women'?s tennis)(?: tennis)? (?:scores|results|matches)(?: today)?$/,
    examples: ['tennis scores', 'atp results', 'wta scores today'],
    async run(m, k) {
      const tour = /wta|women/.test(m[1]) ? 'wta' : 'atp'; k.status('CHECKING THE COURTS');
      const d = await k.get(ESPN + 'tennis/' + tour + '/scoreboard', { ttl: 120 });
      const ev = d.events || []; if (!ev.length) return k.say(`No ${tour.toUpperCase()} tournaments are on right now, sir.`);
      const e = ev[0], comps = (e.groupings || []).flatMap(g => g.competitions || []).concat(e.competitions || []);
      const rows = comps.filter(c => (c.competitors || []).some(x => x.athlete && x.athlete.displayName !== 'TBD')).slice(-20).reverse().map((c, i) => {
        const [a, b] = c.competitors, nm = x => (x.athlete && x.athlete.displayName) || 'TBD';
        const st = (c.status && c.status.type) || {}, g = { state: st.state || 'pre', detail: st.shortDetail || '', date: c.date };
        const sets = x => (x.linescores || []).map(l => `<b style="min-width:18px;${l.winner ? 'color:#7dffb0' : 'opacity:.7'}">${k.esc(l.value)}${l.tiebreak ? `<sup>${k.esc(l.tiebreak)}</sup>` : ''}</b>`).join('');
        const row = (x, o) => `<div class="spx-tm ${x.winner ? 'win' : o.winner ? 'lose' : ''}">${img(k, flagOf(x.athlete)).replace('<img', '<img style="width:26px;height:18px;object-fit:cover"')}<span>${x.winner ? '✓ ' : ''}${k.esc(nm(x))}</span>${sets(x)}</div>`;
        return `<div class="spx-c ${g.state === 'in' ? 'live' : ''}" style="${dl(i)}">${chip(k, g)}${row(a, b)}${row(b, a)}${c.round && c.round.displayName ? `<div class="spx-sub">${k.esc(c.round.displayName)}</div>` : ''}</div>`;
      });
      k.panel(tour.toUpperCase() + ' · ' + e.name, STYLE + k.ui.h(e.name, [fmtDate(e.date, false), (e.status && e.status.type && e.status.type.description)].filter(Boolean).join(' · ')) + (rows.length ? `<div class="spx-g">${rows.join('')}</div>` : k.ui.note('The draw is not out yet.')) + k.ui.chips([tour === 'atp' ? 'wta scores' : 'atp scores']));
      return k.say(`On the ${tour.toUpperCase()} tour: ${e.name}. ${rows.length ? 'The latest matches are on screen.' : 'The draw is not out yet.'}`);
    },
  },
  {
    id: 'sp_ufc', name: 'UFC fight card', desc: 'The next or latest UFC event and its fight card.',
    re: /^(?:when is )?(?:the )?(?:next |latest |last )?ufc (?:event|fight card|card|fight night|fights|results)$/,
    examples: ['when is the next ufc event', 'ufc fight card', 'ufc results'],
    async run(m, k) {
      k.status('CHECKING THE OCTAGON');
      const d = await k.get(ESPN + 'mma/ufc/scoreboard', { ttl: 600 });
      const e = (d.events || [])[0]; if (!e) return k.say('I have no UFC event on the books, sir.');
      const cs = (e.competitions || []).slice().reverse();
      const nm = x => (x && x.athlete && x.athlete.displayName) || 'TBD', rec = x => (x && x.records && x.records[0] && x.records[0].summary) || '';
      const rows = cs.map(c => { const [a, b] = c.competitors || [];
        return { title: `${a && a.winner ? '✓ ' : ''}${nm(a)}  v  ${b && b.winner ? '✓ ' : ''}${nm(b)}`, sub: (c.type && c.type.abbreviation) || '', meta: (c.status && c.status.type && c.status.type.shortDetail) || '' } });
      const main = rows[0], mc = cs[0] || {}, [ma, mb] = mc.competitors || [];
      const fighter = x => `<div>${img(k, flagOf(x && x.athlete)).replace('<img', '<img style="width:min(110px,22cqw);height:auto;aspect-ratio:3/2;object-fit:cover"')}<div class="n">${k.esc(nm(x))}</div><div class="spx-sub">${k.esc(rec(x))}</div></div>`;
      const fights = cs.map((c, i) => { const [a, b] = c.competitors || [], st = (c.status && c.status.type) || {}, g = { state: st.state || 'pre', detail: st.shortDetail || '', date: c.date || e.date };
        const row = (x, o) => `<div class="spx-tm ${x && x.winner ? 'win' : o && o.winner ? 'lose' : ''}">${img(k, flagOf(x && x.athlete)).replace('<img', '<img style="width:26px;height:18px;object-fit:cover"')}<span>${x && x.winner ? '✓ ' : ''}${k.esc(nm(x))}</span><small style="opacity:.6">${k.esc(rec(x))}</small></div>`;
        return `<div class="spx-c ${g.state === 'in' ? 'live' : ''}" style="${dl(i)}">${chip(k, g)}${row(a, b)}${row(b, a)}<div class="spx-sub">${k.esc((c.type && c.type.abbreviation) || '')}</div></div>` });
      const wb = k.panel('UFC · ' + e.name, STYLE + k.ui.h(e.name, fmtDate(e.date) + ((e.competitions[0] && e.competitions[0].venue) ? ' · ' + e.competitions[0].venue.fullName : '')) +
        (ma && mb ? `<div class="spx-hero">${fighter(ma)}<div><div class="s">VS</div><span class="spx-st pre">MAIN EVENT</span></div>${fighter(mb)}</div>` : k.ui.big(main ? main.title.replace(/✓ /g, '') : e.name, 'main event')) +
        (new Date(e.date) > Date.now() ? countdown(k, e.date) : '') + `<div class="spx-g">${fights.join('')}</div>`);
      tick(wb);
      return k.say(`${e.name}, on ${spokenDate(e.date)}. ${rows.length} fights on the card.`);
    },
  },
  {
    id: 'sp_golf', name: 'Golf leaderboard', desc: 'Current PGA, LPGA or DP World Tour leaderboard.',
    re: /^(?:the )?(?:current )?(golf|pga|pga tour|lpga|dp world tour|european tour) (?:leaderboard|scores|results)$/,
    examples: ['golf leaderboard', 'pga tour leaderboard', 'lpga scores'],
    async run(m, k) {
      const tour = m[1] === 'lpga' ? 'lpga' : /dp world|european/.test(m[1]) ? 'eur' : 'pga'; k.status('READING THE LEADERBOARD');
      const d = await k.get(ESPN + 'golf/' + tour + '/scoreboard', { ttl: 300 });
      const e = (d.events || [])[0]; if (!e) return k.say('No golf tournament is on just now, sir.');
      const c = e.competitions[0], ps = (c.competitors || []).slice().sort((a, b) => (a.order || 999) - (b.order || 999));
      if (!ps.length) return k.say(`${e.name} hasn't teed off yet, sir.`);
      const par = p => { const v = String(sc(p.score)); return v === 'E' ? 0 : parseInt(v) || 0 }, best = Math.min(...ps.slice(0, 25).map(par)), worst = Math.max(...ps.slice(0, 25).map(par));
      const lead = ps[0], la = lead.athlete || {};
      k.panel('GOLF · ' + e.name, STYLE + k.ui.h(e.name, [fmtDate(e.date, false), e.status && e.status.type && e.status.type.detail].filter(Boolean).join(' · ')) +
        `<div style="display:flex;gap:14px;align-items:center;justify-content:center">${img(k, flagOf(la)).replace('<img', '<img style="width:64px;height:42px;object-fit:cover"')}${k.ui.big(String(sc(lead.score)), la.displayName || '')}</div>` +
        tbl(['Pos', 'Player', 'To par', ''], ps.slice(0, 25).map((p, i) => [k.esc(p.order || i + 1), img(k, flagOf(p.athlete)) + k.esc((p.athlete && p.athlete.displayName) || ''), `<b style="color:${par(p) < 0 ? '#7dffb0' : par(p) > 0 ? '#ff6b6b' : '#fff'}">${k.esc(sc(p.score))}</b>`, barCell(worst - par(p) + 1, worst - best + 1)]), ps.slice(0, 25).map((p, i) => i === 0 ? 'sptop' : '')));
      return k.say(`${ps[0].athlete.displayName} ${e.status && e.status.type && e.status.type.completed ? 'won' : 'leads'} ${e.name} at ${sc(ps[0].score)}.`);
    },
  },
  // ---------- Formula 1 (ESPN) ----------
  {
    id: 'sp_f1_next', name: 'Next F1 race', desc: 'When and where the next Formula 1 Grand Prix is, with session times.',
    re: /^(?:when(?:'s| is) )?(?:the )?next (?:f1|formula (?:1|one)|grand prix)(?: race| grand prix)?$/,
    examples: ['when is the next f1 race', 'when is the next grand prix', "when's the next formula 1 race"],
    async run(m, k) {
      k.status('CONSULTING THE PADDOCK');
      const yr = new Date().getFullYear();
      let e = (await f1Season(k, yr)).events.find(x => new Date(x.endDate || x.date) > Date.now());
      if (!e) e = (await f1Season(k, yr + 1)).events.find(x => new Date(x.endDate || x.date) > Date.now());
      if (!e) return k.say("The Formula 1 season is over and next year's calendar isn't out yet, sir.");
      const race = (e.competitions || []).find(c => c.type && c.type.abbreviation === 'Race') || {}, when = new Date(race.date || e.date);
      const days = Math.max(0, Math.ceil((when - Date.now()) / 864e5)), ci = e.circuit || {}, where = ci.address ? [ci.address.city, ci.address.country].filter(Boolean).join(', ') : '';
      const top = STYLE + k.ui.h(e.name, [ci.fullName, where].filter(Boolean).join(' · ')) + countdown(k, when);
      const rest = k.ui.table(['Session', 'Your time'], (e.competitions || []).map(c => [F1S[c.type && c.type.abbreviation] || (c.type && c.type.abbreviation) || '', fmtDate(c.date)])) + k.ui.chips(['f1 driver standings', 'f1 calendar', 'last f1 race']);
      const at = await circuitAt(k, ci);
      const wb = at ? await k.mapPoints('F1 · ' + e.name, [{ lat: at[0], lon: at[1], label: `${ci.fullName || e.name} · ${days}d`, info: `<b>${k.esc(e.name)}</b><br>${k.esc(ci.fullName || '')}<br>${k.esc(fmtDate(race.date || e.date))}`, color: '#ff2a3d', size: 2 }], { html: top, after: rest, sat: true, zoom: 14, height: '40vh' })
        : k.panel('F1 · ' + e.name, top + k.ui.big(days, days === 1 ? 'day to go' : 'days to go') + rest);
      tick(wb);
      return k.say(`The ${e.name} is on ${spokenDate(when)}${ci.fullName ? ', at ' + ci.fullName : ''}. ${days} days to go.`);
    },
  },
  {
    id: 'sp_f1_last', name: 'Last F1 race result', desc: 'Podium and classification of the latest Grand Prix.',
    re: /^(?:who won )?(?:the )?(?:last|latest|most recent) (?:f1|formula (?:1|one)|grand prix)(?: race| grand prix)?(?: results?)?$|^(?:f1|formula (?:1|one)) (?:race )?results$/,
    examples: ['who won the last f1 race', 'f1 results', 'last grand prix results'],
    async run(m, k) {
      k.status('CHECKING THE CHEQUERED FLAG');
      const r = await f1Latest(k, 'Race'); if (!r) return k.say('No race has been run yet this season, sir.');
      const { e, c } = r, res = (c.competitors || []).slice().sort((a, b) => a.order - b.order), nm = x => x.athlete.displayName;
      k.panel('F1 · ' + e.name, STYLE + k.ui.h(e.name, [e.circuit && e.circuit.fullName, fmtDate(c.date, false)].filter(Boolean).join(' · ')) +
        podium(k, res) +
        tbl(['Pos', 'Driver', 'Country'], res.map(x => [k.esc(x.order), img(k, flagOf(x.athlete)) + k.esc(nm(x)), k.esc((x.athlete.flag && x.athlete.flag.alt) || '')]), res.map((x, i) => i < 3 ? 'sptop' : '')) + k.ui.chips(['f1 driver standings', 'f1 qualifying results', 'when is the next f1 race']));
      return k.say(`${nm(res[0])} won the ${e.name}${res[2] ? `, ahead of ${nm(res[1])} and ${nm(res[2])}` : ''}.`);
    },
  },
  {
    id: 'sp_f1_qualifying', name: 'F1 qualifying', desc: 'Latest Formula 1 qualifying order and pole position.',
    re: /^(?:the )?(?:last |latest )?(?:f1|formula (?:1|one)) qualifying(?: results?)?$|^who (?:got|took|is on) pole(?: position)?(?: in f1)?$/,
    examples: ['f1 qualifying results', 'who got pole position'],
    async run(m, k) {
      k.status('CHECKING QUALIFYING');
      const r = await f1Latest(k, 'Qual'); if (!r) return k.say('No qualifying session has been run yet this season, sir.');
      const { e, c } = r, q = (c.competitors || []).slice().sort((a, b) => a.order - b.order), nm = x => x.athlete.displayName;
      k.panel('F1 · QUALIFYING · ' + e.name, STYLE + k.ui.h(`${e.name} qualifying`, fmtDate(c.date, false)) + k.ui.big(nm(q[0]), 'pole position') +
        `<p class="sub">Starting grid</p><div class="spx-grid">${q.map((x, i) => `<div style="${dl(i, .04)}${i === 0 ? ';border-color:#ff2a3d;box-shadow:0 0 12px rgba(255,42,61,.4)' : ''}"><em>P${k.esc(x.order)}</em>${img(k, flagOf(x.athlete))}<span>${k.esc(nm(x))}</span></div>`).join('')}</div>`);
      return k.say(`${nm(q[0])} took pole for the ${e.name}${q[1] ? ', with ' + nm(q[1]) + ' alongside' : ''}.`);
    },
  },
  {
    id: 'sp_f1_drivers', name: 'F1 driver standings', desc: "Formula 1 drivers' championship standings, current or any year.",
    re: /^(?:the )?(?:(\d{4}) )?(?:f1|formula (?:1|one)) (?:drivers?'? )?(?:championship )?(?:standings|points table|leaderboard)(?: (?:in |for )?(\d{4}))?$/,
    examples: ['f1 driver standings', 'formula 1 standings', 'f1 drivers standings 2008'],
    async run(m, k) {
      const yr = m[1] || m[2]; k.status('TALLYING POINTS');
      const s = await f1Standings(k, yr, 0); if (!s) return k.say(`I have no driver standings for ${yr || 'this season'}, sir.`);
      const { season, rows, pts } = s, nm = x => x.athlete.displayName;
      k.panel(`F1 · DRIVERS ${season}`, STYLE + k.ui.h(`${season} drivers' championship`, rows.length + ' drivers') + podium(k, rows) +
        rankBars(k, rows.map(x => ({ img: flagOf(x.athlete), label: nm(x), value: +pts(x) || 0, show: pts(x) + ' pts' }))) + k.ui.chips(['f1 constructor standings', 'when is the next f1 race']));
      return k.say(`${nm(rows[0])} ${yr ? 'topped the ' + season + ' table' : 'leads'} on ${pts(rows[0])} points${rows[1] ? ', ' + (pts(rows[0]) - pts(rows[1])) + ' clear of ' + nm(rows[1]) : ''}.`);
    },
  },
  {
    id: 'sp_f1_constructors', name: 'F1 constructor standings', desc: "Formula 1 constructors' championship standings.",
    re: /^(?:the )?(?:(\d{4}) )?(?:f1|formula (?:1|one)) (?:constructors?'?|teams?'?) (?:championship )?(?:standings|championship|table)(?: (?:in |for )?(\d{4}))?$/,
    examples: ['f1 constructor standings', 'formula one team standings', 'f1 constructors championship 2021'],
    async run(m, k) {
      const yr = m[1] || m[2]; k.status('TALLYING POINTS');
      const s = await f1Standings(k, yr, 1); if (!s) return k.say(`I have no constructor standings for ${yr || 'this season'}, sir.`);
      const { season, rows, pts } = s;
      const col = x => /^[0-9a-f]{6}$/i.test((x.team && x.team.color) || '') ? '#' + x.team.color : null;
      k.panel(`F1 · CONSTRUCTORS ${season}`, STYLE + k.ui.h(`${season} constructors' championship`, rows.length + ' teams') +
        bigStats(k, rows.slice(0, 3).map((x, i) => ['P' + (i + 1), x.team.displayName, pts(x) + ' pts'])) +
        rankBars(k, rows.map(x => ({ label: x.team.displayName, value: +pts(x) || 0, show: pts(x) + ' pts', color: col(x) }))));
      return k.say(`${rows[0].team.displayName} ${yr ? 'won the ' + season + ' constructors\' title' : 'lead the constructors'} on ${pts(rows[0])} points.`);
    },
  },
  {
    id: 'sp_f1_calendar', name: 'F1 calendar', desc: 'The Formula 1 race calendar for this or any season.',
    re: /^(?:the )?(?:(\d{4}) )?(?:f1|formula (?:1|one)) (?:calendar|race calendar|race schedule|season schedule)(?: (?:for )?(\d{4}))?$/,
    examples: ['f1 calendar', 'formula 1 race calendar 2026', '1988 f1 calendar'],
    async run(m, k) {
      const now = Date.now(); let yr = +(m[1] || m[2]) || new Date().getFullYear(); k.status('LOADING CALENDAR');
      let d = await f1Season(k, yr);
      if (!(m[1] || m[2]) && !d.events.some(e => new Date(e.endDate || e.date) > now)) { const n = await f1Season(k, yr + 1).catch(() => null); if (n && n.events.length) { d = n; yr++ } }
      const ev = d.events; if (!ev.length) return k.say(`The ${yr} calendar isn't published yet, sir.`);
      const next = ev.find(e => new Date(e.endDate || e.date) > now);
      const list = k.ui.list(ev.map((e, i) => ({ title: `${i + 1}. ${e.name}`, sub: e.circuit ? [e.circuit.fullName, e.circuit.address && e.circuit.address.country].filter(Boolean).join(' · ') : '', meta: (e === next ? 'NEXT · ' : '') + fmtDate(e.endDate || e.date, false).replace(/^\w+, /, '') })));
      const at = await Promise.all(ev.map(e => circuitAt(k, e.circuit)));
      const pts = ev.map((e, i) => at[i] && { lat: at[i][0], lon: at[i][1], label: `R${i + 1} ${((e.circuit && e.circuit.address && e.circuit.address.city) || e.name.replace(/ Grand Prix.*/, '').split(' ').pop())}`,
        info: `<b>R${i + 1} · ${k.esc(e.name)}</b><br>${k.esc((e.circuit && e.circuit.fullName) || '')}<br>${k.esc(fmtDate(e.endDate || e.date, false))}`,
        color: e === next ? '#ff2a3d' : new Date(e.endDate || e.date) < now ? '#7f8c99' : null, size: e === next ? 2.2 : 1 }).filter(Boolean);
      const head = STYLE + k.ui.h(`${yr} Formula 1 calendar`, `${ev.length} races${next ? ' · next: ' + next.name : ''}`) + (next ? countdown(k, next.date) : '');
      if (pts.length >= 2) tick(await k.mapPoints(`F1 · ${yr} CALENDAR`, pts, { html: head, after: list, lines: [pts], labels: 30, height: '48vh' }));
      else tick(k.panel(`F1 · ${yr} CALENDAR`, head + list));
      return k.say(`The ${yr} season has ${ev.length} races${next ? '. Next up is the ' + next.name : ', from the ' + ev[0].name + ' to the ' + ev[ev.length - 1].name}.`);
    },
  },
  {
    id: 'sp_f1_champion', name: 'F1 world champion', desc: 'Who won the Formula 1 world championship in a given year.',
    re: /^who won the (?:f1|formula (?:1|one)) (?:world )?(?:championship|title|drivers'? championship) in (\d{4})$|^(?:who was )?(?:the )?(\d{4}) (?:f1|formula (?:1|one)) (?:world )?champion$/,
    examples: ['who won the f1 championship in 2010', '1988 f1 world champion'],
    async run(m, k) {
      const yr = m[1] || m[2]; k.status('SEARCHING THE RECORD BOOKS');
      if (+yr < 1950 || +yr > new Date().getFullYear()) return k.say(`There was no Formula 1 championship in ${yr}, sir.`);
      const [s, c] = await Promise.all([f1Standings(k, yr, 0), f1Standings(k, yr, 1).catch(() => null)]);
      if (!s) return k.say(`I have no championship result for ${yr}, sir.`);
      const w = s.rows[0], nm = x => x.athlete.displayName, ru = s.rows[1];
      k.panel(`F1 · ${yr} CHAMPION`, STYLE + k.ui.h(`${yr} world champion`, 'Formula 1 drivers\' championship') +
        `<div style="display:flex;gap:14px;align-items:center;justify-content:center">${img(k, flagOf(w.athlete)).replace('<img', '<img style="width:72px;height:48px;object-fit:cover;box-shadow:0 0 14px var(--c)"')}${k.ui.big(nm(w), (w.athlete.flag && w.athlete.flag.alt) || '')}</div>` +
        k.ui.kv([['Points', s.pts(w)], ['Runner-up', ru ? `${nm(ru)} (${s.pts(ru)})` : null], ['Constructors\' champion', c && c.rows[0] ? c.rows[0].team.displayName : null]]) +
        podium(k, s.rows) + rankBars(k, s.rows.slice(0, 10).map(x => ({ img: flagOf(x.athlete), label: nm(x), value: +s.pts(x) || 0, show: s.pts(x) + ' pts' }))) + k.ui.chips([`${nm(w).toLowerCase()} f1 career`]));
      return k.say(`${nm(w)} won the ${yr} title with ${s.pts(w)} points${ru ? ', beating ' + nm(ru) : ''}.`);
    },
  },
  {
    id: 'sp_f1_driver', name: 'F1 driver profile', desc: "A Formula 1 driver's profile, debut and this season's championship position.",
    re: /^(.+?) (?:f1|formula (?:1|one)) (?:career|stats|record|profile|season)$/,
    examples: ['lewis hamilton f1 career', 'max verstappen f1 stats', 'ayrton senna formula 1 record'],
    async run(m, k) {
      const q = m[1].trim(); k.status('PULLING DRIVER FILE');
      const s = await k.get('https://site.api.espn.com/apis/search/v2?limit=8&query=' + encodeURIComponent(q), { ttl: 86400 });
      const grp = (s.results || []).find(r => r.type === 'player'), p = grp && (grp.contents || []).find(c => c.sport === 'racing' && /~a:\d+/.test(c.uid || ''));
      if (!p) return k.say(`I can't find a Formula 1 driver called ${q}, sir.`);
      const id = p.uid.match(/~a:(\d+)/)[1];
      const [d, st] = await Promise.all([k.get(ESPN_ATH + 'racing/f1/athletes/' + id, { ttl: 86400 }), f1Standings(k, null, 0).catch(() => null)]);
      const a = d.athlete || {}, row = st && st.rows.find(x => x.athlete && x.athlete.id === id);
      const pos = row && f1Stat(row, 'rank'), pts = row && st.pts(row);
      k.panel('F1 · ' + (a.displayName || p.displayName), k.ui.h(a.displayName || p.displayName, [(a.flag && a.flag.alt), a.status && a.status.name].filter(Boolean).join(' · ')) +
        (a.headshot && a.headshot.href ? k.ui.img(a.headshot.href, a.displayName).replace('class="hero"', 'class="hero" style="max-height:220px"') : '') +
        (row ? `<div style="display:flex;gap:16px;align-items:center;justify-content:center">${k.ui.gauge(pts, st.pts(st.rows[0]) || pts || 1, `P${pos} · pts`, '#ff2a3d')}${k.ui.big('P' + pos, `${st.season} championship · ${pts} pts`)}</div>` : '') +
        k.ui.kv([['F1 debut', a.debutYear], ['Born', a.displayDOB], ['Age', a.age], ['Nationality', a.flag && a.flag.alt], ['Height', a.displayHeight]]) +
        k.ui.links([['ESPN profile', (a.links || []).map(l => l.href).find(h => /^https:\/\/www\.espn/.test(h || '')) || 'https://www.espn.com/f1/'], ['Wikipedia', 'https://en.wikipedia.org/wiki/' + encodeURIComponent((a.displayName || p.displayName).replace(/ /g, '_'))]]) + k.ui.chips(['f1 driver standings', 'when is the next f1 race']));
      const bits = [a.debutYear && 'debuted in Formula 1 in ' + a.debutYear, row && `is P${pos} in the ${st.season} standings on ${pts} points`].filter(Boolean);
      return k.say(bits.length ? `${a.displayName || p.displayName} ${bits.join(' and ')}.` : `Here is ${a.displayName || p.displayName}'s driver file, sir.`);
    },
  },
  // ---------- Chess ----------
  {
    id: 'sp_chess_rating', name: 'Chess.com rating', desc: 'Chess.com ratings for any player or famous grandmaster.',
    re: new RegExp(`^(?:what(?:'s| is) )?(${FAMOUS})(?:'s)? (?:chess )?rating$|^(?:what(?:'s| is) )?([a-z0-9_-]{2,30}?)(?:'s)? (?:chess(?: com|\\.com)? rating|rating on chess(?: com|\\.com)|chess(?: com|\\.com) (?:stats|profile))$`),
    examples: ['magnus carlsen rating', "hikaru's rating on chess.com", 'gothamchess chess.com stats'],
    async run(m, k) {
      const q = m[1] || m[2], user = CHESSCOM[q] || q.replace(/\s+/g, ''); k.status('CONSULTING CHESS.COM');
      let p, s;
      try { [p, s] = await Promise.all([k.get('https://api.chess.com/pub/player/' + user, { ttl: 3600 }), k.get('https://api.chess.com/pub/player/' + user + '/stats', { ttl: 600 })]) } catch { return k.say(`There's no chess.com player called ${q}, sir.`) }
      const r = key => s[key] && s[key].last && s[key].last.rating, best = key => s[key] && s[key].best && s[key].best.rating;
      const modes = [['Bullet', 'chess_bullet'], ['Blitz', 'chess_blitz'], ['Rapid', 'chess_rapid'], ['Daily', 'chess_daily']].filter(([, key]) => r(key));
      if (!modes.length) return k.say(`${p.username} has no rated games on chess.com, sir.`);
      const name = p.name || p.username;
      k.panel('CHESS.COM · ' + p.username, STYLE + (p.avatar ? `<img src="${k.esc(p.avatar)}" alt="" style="float:right;width:96px;margin-left:12px;border:1px solid var(--c);box-shadow:0 0 14px var(--c)">` : '') + k.ui.h((p.title ? p.title + ' ' : '') + name, '@' + p.username + (p.league ? ' · ' + p.league + ' league' : '')) +
        bigStats(k, modes.map(([n, key]) => [n, r(key), best(key) ? `best ${best(key)}` : ''])) +
        `<div style="display:flex;flex-wrap:wrap;justify-content:center">${modes.map(([n, key]) => `<div style="width:min(150px,24%)">${k.ui.gauge(r(key), Math.max(3000, best(key) || 0), n.toLowerCase(), 'var(--c)')}</div>`).join('')}</div>` +
        k.ui.bars(modes.flatMap(([n, key]) => [{ label: n + ' now', value: r(key) }, ...(best(key) ? [{ label: n + ' best', value: best(key) }] : [])])) +
        k.ui.kv([['Followers', p.followers != null ? k.num(p.followers) : null], ['Puzzles best', s.tactics && s.tactics.highest && s.tactics.highest.rating], ['FIDE', s.fide || null]]) + k.ui.links([['Profile', p.url]]));
      const top = modes.find(x => x[0] === 'Blitz') || modes[0];
      return k.say(`${name} is rated ${r(top[1])} in ${top[0].toLowerCase()} on chess.com.`);
    },
  },
  {
    id: 'sp_lichess_player', name: 'Lichess player', desc: 'Lichess ratings and game counts for a username.',
    re: /^lichess (?:rating|profile|player|stats)(?: for| of)? ([a-z0-9_-]{2,30})$|^([a-z0-9_-]{2,30}) on lichess$/,
    examples: ['lichess rating for drnykterstein', 'penguingim1 on lichess'],
    async run(m, k) {
      const u = m[1] || m[2]; k.status('CONSULTING LICHESS');
      let p; try { p = await k.get('https://lichess.org/api/user/' + u, { ttl: 600 }) } catch { return k.say(`There's no lichess player called ${u}, sir.`) }
      if (!p || p.disabled) return k.say(`That lichess account is closed, sir.`);
      const perfs = Object.entries(p.perfs || {}).filter(([, v]) => v && v.games > 0 && v.rating).sort((a, b) => b[1].games - a[1].games);
      let hist = ''; // rating history of the most-played time control
      try { const h = await k.get('https://lichess.org/api/user/' + u + '/rating-history', { ttl: 3600 });
        const top = perfs[0] && (h || []).find(x => x.name.toLowerCase() === perfs[0][0].toLowerCase()), pts = top ? top.points.slice(-200) : [];
        if (pts.length > 1) { const d = x => new Date(x[0], x[1], x[2]).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }); hist = `<p class="sub">${k.esc(top.name)} rating history · peak ${Math.max(...pts.map(x => x[3]))}</p>` + k.ui.spark(pts.map(x => x[3]), [d(pts[0]), d(pts[pts.length - 1])]) }
      } catch {}
      k.panel('LICHESS · ' + p.username, STYLE + k.ui.h((p.title ? p.title + ' ' : '') + p.username, [p.profile && (p.profile.realName || [p.profile.firstName, p.profile.lastName].filter(Boolean).join(' ')), p.profile && p.profile.location].filter(Boolean).join(' · ') || 'lichess.org') +
        bigStats(k, perfs.slice(0, 4).map(([n, v]) => [n, v.rating + (v.prov ? '?' : ''), k.num(v.games) + ' games' + (v.prog ? ` · ${v.prog > 0 ? '+' : ''}${v.prog}` : '')])) + hist +
        k.ui.bars(perfs.slice(0, 8).map(([n, v]) => ({ label: n, value: v.rating }))) +
        k.ui.kv([['Games', p.count && k.num(p.count.all)], ['Wins', p.count && k.num(p.count.win)], ['Losses', p.count && k.num(p.count.loss)], ['Member since', p.createdAt ? new Date(p.createdAt).getFullYear() : null]]) + k.ui.links([['Profile', p.url]]));
      if (!perfs.length) return k.say(`${p.username} hasn't played any rated games, sir.`);
      return k.say(`${p.username} is rated ${perfs[0][1].rating} in ${perfs[0][0]} on lichess.`);
    },
  },
  {
    id: 'sp_chess_puzzle', name: 'Daily chess puzzle', desc: "Chess.com's puzzle of the day.",
    re: /^(?:the )?(?:daily chess puzzle|chess puzzle(?: of the day)?|chess(?:\.com| com) (?:daily )?puzzle)$/,
    examples: ['daily chess puzzle', 'chess puzzle of the day'],
    async run(m, k) {
      k.status('SETTING UP THE BOARD');
      const p = await k.get('https://api.chess.com/pub/puzzle', { ttl: 3600 });
      if (!p || !p.fen) return k.say('No puzzle today, sir.');
      const toMove = / w /.test(p.fen) ? 'White' : 'Black';
      k.panel('CHESS · PUZZLE OF THE DAY', k.ui.h(p.title || 'Puzzle of the day', `${toMove} to move · ${fmtDate(p.publish_time * 1000, false)}`) + (p.image ? k.ui.img(p.image, 'puzzle') : '') +
        k.ui.note('FEN: ' + p.fen) + k.ui.links([['Solve on chess.com', p.url]]) + k.ui.chips(['lichess daily puzzle']));
      return k.say(`Today's puzzle is called ${p.title}. ${toMove} to move.`);
    },
  },
  {
    id: 'sp_lichess_puzzle', name: 'Lichess daily puzzle', desc: 'The lichess puzzle of the day with rating and themes.',
    re: /^(?:the )?lichess (?:daily )?puzzle(?: of the day)?$/,
    examples: ['lichess daily puzzle', 'lichess puzzle of the day'],
    async run(m, k) {
      k.status('SETTING UP THE BOARD');
      const d = await k.get('https://lichess.org/api/puzzle/daily', { ttl: 3600 });
      const pz = d.puzzle; if (!pz) return k.say('No lichess puzzle today, sir.');
      const toMove = pz.initialPly % 2 === 0 ? 'Black' : 'White';
      const players = ((d.game && d.game.players) || []).map(p => p.name + (p.rating ? ` (${p.rating})` : '')).join(' v ');
      k.panel('LICHESS · DAILY PUZZLE', k.ui.h('Lichess puzzle of the day', players) + k.ui.gauge(pz.rating, 3000, 'puzzle rating') +
        k.ui.kv([['To move', toMove], ['Moves to find', Math.ceil((pz.solution || []).length / 2)], ['Played', k.num(pz.plays)]]) + k.ui.chips((pz.themes || []).slice(0, 6)).replace(/data-run="[^"]*"/g, 'disabled') +
        k.ui.links([['Solve on lichess', 'https://lichess.org/training/' + pz.id]]));
      return k.say(`Today's lichess puzzle is rated ${pz.rating}. ${toMove} to move and win.`);
    },
  },
  {
    id: 'sp_chess_top', name: 'Top chess players', desc: 'The lichess leaderboard for bullet, blitz, rapid or classical.',
    re: /^(?:the )?(?:top|best) (?:(bullet|blitz|rapid|classical) )?chess players(?: on lichess)?$|^lichess (?:(bullet|blitz|rapid|classical) )?leaderboard$/,
    examples: ['top chess players', 'lichess blitz leaderboard', 'best rapid chess players'],
    async run(m, k) {
      const mode = m[1] || m[2] || 'blitz'; k.status('RANKING PLAYERS');
      const d = await k.get('https://lichess.org/api/player/top/15/' + mode, { ttl: 3600 });
      const u = d.users || []; if (!u.length) return k.say('The leaderboard is empty, sir.');
      const rs = u.map(x => x.perfs[mode].rating), pr = x => x.perfs[mode].progress;
      k.panel('LICHESS · TOP ' + mode.toUpperCase(), STYLE + k.ui.h(`Top ${mode} players`, 'lichess.org') + k.ui.big(rs[0], (u[0].title ? u[0].title + ' ' : '') + u[0].username) +
        rankBars(k, u.map(x => ({ label: (x.title ? x.title + ' ' : '') + x.username, value: x.perfs[mode].rating, show: `${x.perfs[mode].rating} ${pr(x) > 0 ? '▲' + pr(x) : pr(x) < 0 ? '▼' + -pr(x) : ''}`, href: 'https://lichess.org/@/' + x.username, color: pr(x) > 0 ? '#7dffb0' : pr(x) < 0 ? '#ff6b6b' : null })), Math.min(...rs) - 40) +
        k.ui.chips(['lichess bullet leaderboard', 'lichess rapid leaderboard', 'chess.com leaderboard']));
      return k.say(`${u[0].username} tops the lichess ${mode} rankings at ${u[0].perfs[mode].rating}.`);
    },
  },
  {
    id: 'sp_chesscom_leaderboard', name: 'Chess.com leaderboard', desc: 'Top players on chess.com in blitz, bullet, rapid or daily.',
    re: /^chess(?:\.com| com) (?:(bullet|blitz|rapid|daily) )?(?:leaderboard|top players|rankings)$/,
    examples: ['chess.com leaderboard', 'chess com bullet leaderboard'],
    async run(m, k) {
      const mode = m[1] || 'blitz', key = mode === 'daily' ? 'daily' : 'live_' + mode; k.status('RANKING PLAYERS');
      const d = await k.get('https://api.chess.com/pub/leaderboards', { ttl: 3600 });
      const u = (d[key] || []).slice(0, 15); if (!u.length) return k.say('That leaderboard is empty, sir.');
      k.panel('CHESS.COM · TOP ' + mode.toUpperCase(), STYLE + k.ui.h(`Chess.com ${mode} leaderboard`, 'Live rankings') +
        `<div style="display:flex;gap:14px;align-items:center;justify-content:center">${u[0].avatar ? `<img src="${k.esc(u[0].avatar)}" alt="" style="width:80px;height:80px;border:1px solid var(--c);box-shadow:0 0 16px var(--c)">` : ''}${k.ui.big(u[0].score, (u[0].title ? u[0].title + ' ' : '') + (u[0].name || u[0].username))}</div>` +
        rankBars(k, u.map(x => ({ img: x.avatar, label: (x.title ? x.title + ' ' : '') + (x.name || x.username) + (x.country ? ' · ' + x.country.split('/').pop() : ''), value: x.score, href: x.url })), Math.min(...u.map(x => x.score)) - 40));
      return k.say(`${u[0].name || u[0].username} leads the chess.com ${mode} leaderboard on ${u[0].score}.`);
    },
  },
  {
    id: 'sp_chess_tv', name: 'Lichess TV', desc: 'Top games being played live on lichess right now.',
    re: /^(?:lichess tv|chess tv|what'?s on (?:lichess|chess) tv|live chess games)$/,
    examples: ['lichess tv', "what's on chess tv", 'live chess games'],
    async run(m, k) {
      k.status('TUNING IN');
      const d = await k.get('https://lichess.org/api/tv/channels', { ttl: 30 });
      const ch = Object.entries(d || {}).filter(([, v]) => v && v.user);
      if (!ch.length) return k.say('Nothing is on lichess TV at the moment, sir.');
      k.panel('LICHESS TV', k.ui.h('Lichess TV', 'Top live games by channel · tap a board to watch') + k.ui.grid(ch.map(([n, v]) => ({ src: 'https://lichess1.org/game/export/gif/thumbnail/' + v.gameId + '.gif', caption: `${n} · ${(v.user.title ? v.user.title + ' ' : '') + v.user.name} (${v.rating})`, href: 'https://lichess.org/' + v.gameId }))));
      const best = ch.find(([n]) => n === 'best') || ch.find(([n]) => n === 'blitz') || ch[0];
      return k.say(`${best[0] === 'best' ? 'The top game right now features' : 'On the ' + best[0] + ' channel,'} ${best[1].user.name}, rated ${best[1].rating}. Tap any game to watch.`);
    },
  },
  {
    id: 'sp_chess_events', name: 'Live chess tournaments', desc: 'Official over-the-board tournaments broadcast live on lichess.',
    re: /^(?:live |current |top )?chess (?:tournaments|broadcasts|events)(?: today| now| on now)?$|^what chess tournaments are on$/,
    examples: ['chess tournaments', 'live chess broadcasts', 'what chess tournaments are on'],
    async run(m, k) {
      k.status('CHECKING BROADCASTS');
      const d = await k.get('https://lichess.org/api/broadcast/top', { ttl: 600 });
      const a = (d.active || []).concat((d.upcoming || []).slice(0, 5));
      if (!a.length) return k.say('No chess tournaments are being broadcast at the moment, sir.');
      k.panel('CHESS · TOURNAMENTS', k.ui.h('Chess broadcasts', `${(d.active || []).length} live on lichess`) +
        k.ui.list(a.slice(0, 15).map(x => { const t = x.tour || x, info = t.info || {}; return { title: t.name, sub: [info.location, info.tc, info.players].filter(Boolean).join(' · '), meta: x.round && x.round.ongoing ? 'LIVE' : (t.dates && t.dates[0] ? fmtDate(t.dates[0], false).replace(/, \d{4}$/, '') : ''), img: t.image, href: t.url } })));
      const first = (a[0].tour || a[0]);
      return k.say(`${(d.active || []).length} tournaments are live, including ${first.name}.`);
    },
  },
  // ---------- Facts ----------
  {
    id: 'sp_world_cup', name: 'World Cup winners', desc: 'FIFA World Cup winners, finals and hosts since 1930.',
    re: /^(?:fifa )?world cup winners$|^who won the (?:fifa |football |men'?s )?world cup(?: in (\d{4}))?$|^(?:the )?(\d{4}) world cup (?:winner|final)$/,
    examples: ['world cup winners', 'who won the world cup in 1966', '2026 world cup final'],
    async run(m, k) {
      const yr = +(m[1] || m[2] || 0); k.status('CHECKING THE TROPHY CABINET');
      const list = WC.slice();
      try { // the latest final, live from ESPN
        const d = await k.get(ESPN + 'soccer/fifa.world/scoreboard?dates=20260719', { ttl: 86400 });
        const g = d.events && d.events[0] && game(d.events[0]); if (g && g.state === 'post') list.push([2026, g.hw ? g.home : g.away, g.hw ? g.away : g.home, 'USA, Canada & Mexico', `${g.hs}–${g.as} ${g.detail}`]);
      } catch {}
      const row = yr ? list.find(x => x[0] === yr) : list[list.length - 1];
      if (yr && !row) return k.say(`There was no World Cup final in ${yr}, sir.`);
      const tally = {}; for (const x of list) tally[x[1]] = (tally[x[1]] || 0) + 1;
      const top = k.ui.h(yr ? `${yr} World Cup` : 'World Cup winners', yr ? `Hosted by ${row[3]}` : `${list.length} tournaments`) + k.ui.big(row[1], `beat ${row[2]}${row[4] ? ' ' + row[4] : ''}`);
      const rest = k.ui.bars(Object.entries(tally).sort((a, b) => b[1] - a[1]).map(([c, n]) => ({ label: c, value: n }))) + k.ui.table(['Year', 'Winner', 'Runner-up', 'Host'], list.slice().reverse().map(x => x.slice(0, 4)));
      const pts = Object.entries(tally).filter(([c]) => WC_AT[c]).map(([c, n]) => ({ lat: WC_AT[c][0], lon: WC_AT[c][1], label: `${c} · ${n}★`, size: .8 + n * .35, color: c === row[1] ? '#ffd166' : null,
        info: `<b>${k.esc(c)}</b><br>${n} title${n > 1 ? 's' : ''}: ${list.filter(x => x[1] === c).map(x => x[0]).join(', ')}` }));
      await k.mapPoints('FIFA WORLD CUP', pts, { html: top, after: rest, height: '42vh', zoom: 3 });
      return k.say(yr ? `${row[1]} won the ${yr} World Cup, beating ${row[2]} in the final.` : `${row[1]} are the reigning world champions. Brazil have the most titles, with ${tally.Brazil}.`);
    },
  },
  {
    id: 'sp_olympics', name: 'Next Olympics', desc: 'Countdown to the next Summer or Winter Olympic Games.',
    re: /^(?:when (?:are|is) )?(?:the )?next (?:(summer|winter) )?olympics?(?: games)?$|^(?:olympics countdown|countdown to the (?:(summer|winter) )?olympics)$/,
    examples: ['when are the next olympics', 'when are the next winter olympics', 'olympics countdown'],
    async run(m, k) {
      const type = m[1] || m[2], now = Date.now();
      const up = OLYMPICS.filter(o => new Date(o[1]) > now && (!type || o[2].toLowerCase().startsWith(type)));
      if (!up.length) return k.say("I don't have the dates for the next Games yet, sir.");
      const o = up[0], days = Math.ceil((new Date(o[0]) - now) / 864e5), on = new Date(o[0]) <= now;
      const top = STYLE + k.ui.h(`${o[0].slice(0, 4)} ${o[2]}`, o[3]) + (on ? k.ui.big('ON NOW') : countdown(k, o[0] + 'T12:00:00'));
      const rest = k.ui.kv([['Opens', fmtDate(o[0], false)], ['Closes', fmtDate(o[1], false)]]) + k.ui.table(['Games', 'Host', 'Dates'], OLYMPICS.filter(x => new Date(x[1]) > now).map(x => [x[0].slice(0, 4) + ' ' + x[2], x[3], `${x[0]} → ${x[1]}`]));
      const pts = OLYMPICS.filter(x => new Date(x[1]) > now && OLY_AT[x[3]]).map(x => ({ lat: OLY_AT[x[3]][0], lon: OLY_AT[x[3]][1], label: `${x[0].slice(0, 4)} ${x[3].split(',')[0]}`, color: x === o ? '#ffd166' : /Winter/.test(x[2]) ? '#8fd3ff' : null, size: x === o ? 2 : 1, info: `<b>${k.esc(x[0].slice(0, 4) + ' ' + x[2])}</b><br>${k.esc(x[3])}` }));
      tick(await k.mapPoints('OLYMPICS · ' + o[3].split(',')[0].toUpperCase(), pts, { html: top, after: rest, height: '40vh' }));
      return k.say(on ? `The ${o[2]} in ${o[3]} are on right now, sir.` : `The ${o[0].slice(0, 4)} ${o[2]} open in ${o[3]} in ${days} days.`);
    },
  },
];
export default skills;
