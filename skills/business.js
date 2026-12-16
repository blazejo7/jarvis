// Live business hologram: Steel and Sap sales (Shopify), Bylo signups (Supabase) and unpaid invoices.
// Data comes from the server (/api/business, accounts on the Connections page). Without a server it shows
// labelled demo data. While open it refreshes every 45 s and pings each new order on the radar.
// Voice: "how's business", "business dashboard", "show sales", "Bylo signups", "unpaid invoices", "who owes us".
(() => {
  const J = window.J, UI = window.JarvisUI; if (!J || !UI) return;
  const esc = UI.esc;
  const tok = () => { try { return localStorage.getItem('jarvis.serverToken') || '' } catch { return '' } };
  const REFRESH = 45e3;

  /* ---------- formatting ---------- */
  const money = (v, c = 'GBP', short) => {
    const n = +v || 0;
    if (short && Math.abs(n) >= 10000) return new Intl.NumberFormat('en-GB', { style: 'currency', currency: c, notation: 'compact', maximumFractionDigits: 1 }).format(n);
    return new Intl.NumberFormat('en-GB', { style: 'currency', currency: c, maximumFractionDigits: 0 }).format(n);
  };
  const int = v => Math.round(+v || 0).toLocaleString('en-GB');
  const ago = t => { const m = Math.max(0, Math.round((Date.now() - Date.parse(t)) / 60000)); return m < 1 ? 'just now' : m < 60 ? m + 'm ago' : m < 1440 ? Math.round(m / 60) + 'h ago' : Math.round(m / 1440) + 'd ago' };
  const dshort = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const delta = v => v == null ? '' : `<span class="bz-d ${v >= 0 ? 'up' : 'dn'}">${v >= 0 ? '▲' : '▼'} ${Math.abs(v)}%</span>`;
  const demoTag = (s, label) => s?.demo ? `<i class="bz-demo" title="${esc(s.source || '')}">DEMO</i>` : `<i class="bz-src" title="${esc(s?.source || '')}">${esc(label || 'LIVE')}</i>`;

  /* ---------- styles: borderless hologram, fades into black ---------- */
  const css = document.createElement('style');
  css.textContent = `
.bz{--bzf:Inter,"Helvetica Neue",system-ui,sans-serif;font-family:var(--bzf);font-variant-numeric:tabular-nums;position:absolute;inset:0;overflow:auto;padding:26px 7% 30px;display:grid;gap:18px 26px;grid-template-columns:1.25fr 1.25fr 1fr;grid-template-rows:auto auto minmax(250px,1.25fr) minmax(200px,1fr);grid-template-areas:"hd hd hd" "k k k" "rev rev rad" "sig inv inv";scrollbar-width:none;color:rgba(var(--c2-rgb),.95)}
.bz::-webkit-scrollbar{display:none}
.bz h3{margin:0 0 10px;font:500 10px var(--bzf);letter-spacing:.24em;color:rgba(var(--c-rgb),1);display:flex;align-items:center;gap:8px;text-shadow:0 0 10px rgba(var(--c-rgb),.7)}
.bz h3::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,rgba(var(--c-rgb),.55),transparent)}
.bz-demo,.bz-src{font:500 8px var(--bzf);letter-spacing:.16em;padding:1px 5px;border:.5px solid rgba(var(--a-rgb),.6);color:rgba(var(--a-rgb),1);font-style:normal;cursor:help}
.bz-src{border-color:rgba(var(--c-rgb),.5);color:rgba(var(--c2-rgb),.8)}
.bz-hd{grid-area:hd;display:flex;align-items:center;gap:14px;font:400 11px var(--bzf);letter-spacing:.28em;color:rgba(var(--c2-rgb),.8)}
.bz-hd .live{display:flex;align-items:center;gap:6px;color:rgba(var(--c-rgb),1)}
.bz-hd .live b{width:8px;height:8px;border-radius:50%;background:rgba(var(--c-rgb),1);box-shadow:0 0 10px rgba(var(--c-rgb),1);animation:bzpulse 1.6s infinite}
.bz-hd small{margin-left:auto;font:500 12px var(--bzf);letter-spacing:.05em;opacity:.7}
.bz-k{grid-area:k;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}
.bz-kpi{display:flex;align-items:center;gap:12px;min-width:0;animation:bzin .8s var(--ease) both;animation-delay:calc(var(--i)*.12s)}
.bz-kpi svg{flex:none;width:56px;height:56px;transform:rotate(-90deg);overflow:visible}
.bz-kpi circle{fill:none;stroke-width:1.5}
.bz-kpi .bg{stroke:rgba(var(--c-rgb),.16)}
.bz-kpi .fg{stroke:rgba(var(--c-rgb),1);stroke-linecap:round;filter:drop-shadow(0 0 6px rgba(var(--c-rgb),1));transition:stroke-dashoffset 1.6s var(--ease)}
.bz-kpi.warn .fg{stroke:#ff3b4e;filter:drop-shadow(0 0 8px #ff3b4e)}
.bz-kpi .tx{min-width:0}
.bz-kpi small{display:block;font:500 9px var(--bzf);letter-spacing:.2em;opacity:.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bz-kpi b{display:block;font:200 clamp(24px,2.6vw,38px)/1.15 var(--bzf);letter-spacing:-.01em;color:#fff;text-shadow:0 0 18px rgba(var(--c-rgb),.8);white-space:nowrap}
.bz-kpi em{font:500 12px var(--bzf);font-style:normal;opacity:.75}
.bz-d{font:600 11px var(--bzf);margin-left:4px}.bz-d.up{color:#5df2a0}.bz-d.dn{color:#ff6b6b}
.bz-rev{grid-area:rev;position:relative;min-height:0;display:flex;flex-direction:column}
.bz-chart{position:relative;flex:1;min-height:150px}
.bz-chart svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.bz-chart svg.plot{clip-path:inset(0 100% 0 0);animation:bzreveal 2.2s var(--ease) forwards}
.bz-chart .line{fill:none;stroke:rgba(var(--c2-rgb),1);stroke-width:1.5;vector-effect:non-scaling-stroke;filter:drop-shadow(0 0 5px rgba(var(--c-rgb),1))}
.bz-chart .ghost{fill:none;stroke:rgba(var(--c-rgb),.35);stroke-width:1;stroke-dasharray:4 5;vector-effect:non-scaling-stroke}
.bz-chart .area{opacity:.85}
.bz-chart .grid{stroke:rgba(var(--c-rgb),.1);vector-effect:non-scaling-stroke}
.bz-beam{position:absolute;top:0;bottom:0;width:80px;background:linear-gradient(90deg,transparent,rgba(var(--c-rgb),.1),transparent);animation:bzbeam 6s linear infinite;pointer-events:none}
.bz-dot{position:absolute;width:10px;height:10px;margin:-5px 0 0 -5px;border-radius:50%;background:#fff;box-shadow:0 0 12px rgba(var(--c-rgb),1),0 0 0 0 rgba(var(--c-rgb),.7);animation:bzping 1.8s infinite;pointer-events:none}
.bz-ax{display:flex;justify-content:space-between;font:500 11px var(--bzf);opacity:.6;margin-top:4px}
.bz-ymax{position:absolute;left:0;top:-2px;font:500 11px var(--bzf);opacity:.55}
.bz-tip{position:absolute;pointer-events:none;transform:translate(-50%,-120%);white-space:nowrap;font:600 12px var(--bzf);padding:3px 8px;background:rgba(0,0,0,.7);border:1px solid rgba(var(--c-rgb),.7);box-shadow:0 0 14px rgba(var(--c-rgb),.6);opacity:0;transition:opacity .15s}
.bz-tip b{font:400 13px var(--bzf);color:#fff;margin-right:6px}
.bz-tip:empty{display:none}
.bz-guide{position:absolute;top:0;bottom:0;width:1px;background:rgba(var(--c2-rgb),.6);opacity:0;pointer-events:none}
.bz-chart:hover .bz-tip,.bz-chart:hover .bz-guide{opacity:1}
.bz-rad{grid-area:rad;display:flex;flex-direction:column;min-height:0}
.bz-radar{position:relative;flex:1;min-height:170px}
.bz-radar svg{position:absolute;inset:0;width:100%;height:100%}
.bz-radar .ring{fill:none;stroke:rgba(var(--c-rgb),.45);stroke-width:.5;stroke-dasharray:1 3}
.bz-radar .axis{stroke:rgba(var(--c-rgb),.15);stroke-width:.5}
.bz-radar .sweep{transform-origin:100px 100px;animation:bzspin 6s linear infinite}
.bz-radar .blip{fill:rgba(var(--c2-rgb),1);animation:bzblip 6s linear infinite;filter:drop-shadow(0 0 4px rgba(var(--c-rgb),1))}
.bz-radar .blip.today{fill:#fff}
.bz-radar .hq{fill:rgba(var(--c-rgb),1)}
.bz-radar text{font:400 5.5px var(--bzf);fill:rgba(var(--c2-rgb),.85);letter-spacing:.04em}
.bz-radar .burst{fill:none;stroke:#fff;stroke-width:1.5;transform-box:fill-box;transform-origin:center;animation:bzburst 1.4s ease-out 3}
.bz-feed{list-style:none;margin:6px 0 0;padding:0;font:300 13px/1.3 var(--bzf);flex:none}
.bz-feed li{display:flex;gap:8px;padding:3px 0;border-bottom:1px solid rgba(var(--c-rgb),.12);animation:bzin .6s var(--ease) both;animation-delay:calc(var(--i)*.08s)}
.bz-feed li b{font:400 13px var(--bzf);color:#fff;min-width:64px}
.bz-feed li span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.85}
.bz-feed li small{opacity:.55;white-space:nowrap}
.bz-feed li.new{background:linear-gradient(90deg,rgba(var(--c-rgb),.35),transparent);animation:bzin .6s var(--ease) both,bzflash 1.2s 3}
.bz-sig{grid-area:sig;display:flex;flex-direction:column;min-height:0}
.bz-sig .big{display:flex;align-items:baseline;gap:10px;font:500 12px var(--bzf);opacity:.9}
.bz-sig .big b{font:200 30px var(--bzf);color:#fff;text-shadow:0 0 16px rgba(var(--c-rgb),1)}
.bz-bars{flex:1;display:flex;align-items:flex-end;gap:4px;min-height:90px;margin-top:8px;position:relative}
.bz-bars i{flex:1;min-width:2px;background:linear-gradient(to top,rgba(var(--c-rgb),.15),rgba(var(--c2-rgb),.95));box-shadow:0 0 8px rgba(var(--c-rgb),.5);transform-origin:bottom;transform:scaleY(0);animation:bzgrow .9s var(--ease) forwards;animation-delay:calc(var(--i)*.03s);border-radius:2px 2px 0 0}
.bz-bars i.today{background:linear-gradient(to top,rgba(var(--c-rgb),.3),#fff);animation:bzgrow .9s var(--ease) forwards,bzglow 1.6s 1.2s infinite}
.bz-bars i:hover{background:#fff}
.bz-inv{grid-area:inv;display:flex;flex-direction:column;min-height:0}
.bz-inv .sum{display:flex;gap:18px;font:500 12px var(--bzf);opacity:.9;margin-bottom:6px}
.bz-inv .sum b{font:300 20px var(--bzf);color:#fff;margin-right:4px}
.bz-inv .sum .od b{color:#ff4d5e;text-shadow:0 0 12px #ff3b4e}
.bz-rows{list-style:none;margin:0;padding:0;overflow:auto;scrollbar-width:none;flex:1}
.bz-rows li{display:grid;grid-template-columns:minmax(0,1.4fr) 90px minmax(70px,1fr) 70px;gap:12px;align-items:center;padding:6px 0;font:300 13px var(--bzf);border-bottom:1px solid rgba(var(--c-rgb),.1);animation:bzin .6s var(--ease) both;animation-delay:calc(var(--i)*.09s)}
.bz-rows li span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bz-rows li span small{opacity:.5;margin-right:8px;font:400 10px var(--bzf);letter-spacing:.06em}
.bz-rows li b{font:400 13px var(--bzf);color:#fff;text-align:right}
.bz-age{height:2px;background:rgba(var(--c-rgb),.12);position:relative;overflow:hidden;border-radius:2px}
.bz-age i{position:absolute;left:0;top:0;bottom:0;width:0;background:var(--ac);box-shadow:0 0 8px var(--ac);transition:width 1.4s var(--ease)}
.bz-rows li em{font-style:normal;font:600 11px var(--bzf);text-align:right;color:var(--ac)}
.bz-rows li.late{animation:bzin .6s var(--ease) both,bzlate 2.4s 1s infinite}
.bz-mail{margin:6px 0 0;padding:0;list-style:none;font:500 12px var(--bzf);opacity:.75}
.bz-mail li{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bz-mail li::before{content:"✉ ";color:rgba(var(--c-rgb),1)}
.bz.fx-sales .bz-rev,.bz.fx-signups .bz-sig,.bz.fx-invoices .bz-inv{animation:bzfocus 1.6s 1s 2}
.bz-err{grid-column:1/-1;font:500 11px var(--bzf);color:rgba(var(--a-rgb),.9);opacity:.8}
.bz.narrow{display:flex;flex-direction:column;gap:22px;padding:16px 16px 40px}
.bz.narrow>*{flex:none}
.bz.narrow .bz-k{grid-template-columns:1fr 1fr}
.bz.narrow .bz-kpi svg{width:40px;height:40px}.bz.narrow .bz-kpi{gap:8px}.bz.narrow .bz-kpi b{font-size:24px}.bz.narrow .bz-kpi small{letter-spacing:.12em}
.bz.narrow .bz-hd small{display:none}
.bz.narrow .bz-rev{height:240px}.bz.narrow .bz-rad{height:380px}.bz.narrow .bz-sig{height:200px}
.bz.narrow .bz-rows li{grid-template-columns:minmax(0,1fr) 80px 54px}.bz.narrow .bz-rows li .bz-age{display:none}
@keyframes bzin{from{opacity:0;transform:translateY(10px);filter:blur(6px)}to{opacity:1;transform:none;filter:none}}
@keyframes bzreveal{to{clip-path:inset(0 0 0 0)}}
html[data-ps=holo] .win:has(.bz){-webkit-mask-image:radial-gradient(ellipse 72% 74% at 50% 50%,#000 72%,transparent 100%);mask-image:radial-gradient(ellipse 72% 74% at 50% 50%,#000 72%,transparent 100%)}
@keyframes bzfade{to{opacity:1}}
@keyframes bzbeam{from{left:-60px}to{left:100%}}
@keyframes bzping{0%{box-shadow:0 0 12px rgba(var(--c-rgb),1),0 0 0 0 rgba(var(--c-rgb),.7)}100%{box-shadow:0 0 12px rgba(var(--c-rgb),1),0 0 0 18px rgba(var(--c-rgb),0)}}
@keyframes bzpulse{50%{opacity:.25}}
@keyframes bzspin{to{transform:rotate(360deg)}}
@keyframes bzblip{0%{opacity:1;r:3.2}25%{opacity:.35;r:2}100%{opacity:.12;r:1.6}}
@keyframes bzburst{from{r:2;opacity:1}to{r:22;opacity:0}}
@keyframes bzgrow{to{transform:scaleY(1)}}
@keyframes bzglow{50%{box-shadow:0 0 22px #fff}}
@keyframes bzlate{50%{background:rgba(255,59,78,.1)}}
@keyframes bzflash{50%{background:rgba(var(--c-rgb),.55)}}
@keyframes bzfocus{50%{filter:brightness(1.8) drop-shadow(0 0 12px rgba(var(--c-rgb),.9))}}
@media(prefers-reduced-motion:reduce){.bz *{animation-duration:.01s!important;animation-iteration-count:1!important}}`;
  document.head.append(css);
  if (!document.querySelector('link[href*="family=Inter"]')) { const f = document.createElement('link'); f.rel = 'stylesheet'; f.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@200;300;400;500&display=swap'; document.head.append(f) }

  /* ---------- data ---------- */
  async function fetchData(fresh) {
    if (!tok()) return demo();
    try {
      const r = await fetch('api/business' + (fresh ? '?fresh=1' : ''), { headers: { authorization: 'Bearer ' + tok() }, cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } catch { return demo() }
  }
  // Same shape as the server's data, for GitHub Pages or before a token is set.
  function demo() {
    const now = Date.now(), days = [...Array(30)].map((_, i) => new Date(now - (29 - i) * 864e5).toLocaleDateString('en-CA'));
    let s = [...days.at(-1)].reduce((h, c) => h * 31 + c.charCodeAt(0) >>> 0, 7); const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const cities = [['London', 51.51, -0.13], ['Leeds', 53.8, -1.55], ['Bristol', 51.45, -2.59], ['Manchester', 53.48, -2.24], ['Brighton', 50.82, -0.14], ['Oxford', 51.75, -1.26], ['Edinburgh', 55.95, -3.19], ['Norwich', 52.63, 1.3]];
    const items = ['Oak driveway gate', 'Steel swing gate', 'Sliding steel gate', 'Pedestrian gate', 'Gate automation kit'];
    const sd = days.map((d, i) => ({ d, v: Math.round((1.2 + r() * 3) * (900 + r() * 1500) * (1 + i / 60)) }));
    const recent = [...Array(12)].map((_, i) => { const c = cities[Math.floor(r() * cities.length)]; return { name: '#' + (2190 - i), at: new Date(now - (i * 5 + r() * 4) * 3600e3).toISOString(), total: Math.round(500 + r() * 3500), item: items[Math.floor(r() * items.length)], city: c[0], lat: c[1], lon: c[2] } });
    const sg = days.map((d, i) => ({ d, v: Math.round(4 + i / 8 + r() * 9) }));
    const last30 = sd.reduce((a, x) => a + x.v, 0), week = sg.slice(-7).reduce((a, x) => a + x.v, 0), lw = sg.slice(-14, -7).reduce((a, x) => a + x.v, 0);
    const inv = [['INV-1042', 'Hartley Estates', 4820, 41], ['INV-1051', 'Greenway Builders', 2150, 18], ['INV-1057', 'M. Okafor', 1380, 6], ['INV-1060', 'Brookside Farm', 3960, -4], ['INV-1063', 'Kensal Lofts', 6200, -12]].map(([ref, who, amount, late]) => ({ ref, who, amount, currency: 'GBP', daysOverdue: late, source: 'Steel and Sap' }));
    const od = inv.filter(x => x.daysOverdue > 0);
    const src = 'Demo data: connect the Jarvis server and your accounts';
    return {
      updated: new Date(now).toISOString(), hq: [51.507, -0.128], demo: true, errors: [], invoiceEmails: [],
      sales: { demo: true, source: src, currency: 'GBP', today: sd.at(-1).v, todayOrders: 2, avgDay: Math.round(last30 / 30), last30, prev30: Math.round(last30 * .88), delta: 13.6, orders30: 61, aov: Math.round(last30 / 61), daily: sd, prevDaily: sd.map(x => Math.round(x.v * (.7 + r() * .4))), recent },
      signups: { demo: true, source: src, total: 2214, today: sg.at(-1).v, week, lastWeek: lw, weekDelta: lw ? Math.round((week - lw) / lw * 1000) / 10 : null, last30: sg.reduce((a, x) => a + x.v, 0), daily: sg },
      invoices: { demo: true, source: src, items: inv, count: inv.length, total: inv.reduce((a, x) => a + x.amount, 0), overdueCount: od.length, overdueTotal: od.reduce((a, x) => a + x.amount, 0) },
    };
  }

  /* ---------- pieces ---------- */
  const ring = (frac, warn) => { const C = 2 * Math.PI * 28, f = Math.max(0, Math.min(1, frac || 0)); return `<svg viewBox="0 0 64 64"><circle class="bg" cx="32" cy="32" r="28"/><circle class="fg" cx="32" cy="32" r="28" stroke-dasharray="${C}" stroke-dashoffset="${C}" data-off="${C * (1 - f)}"/></svg>` };
  function kpis(d) {
    const s = d.sales, u = d.signups, i = d.invoices, c = s.currency || 'GBP';
    const k = [
      { label: 'TODAY · STEEL AND SAP', val: s.today, fmt: v => money(v, c, true), sub: `${s.todayOrders} order${s.todayOrders === 1 ? '' : 's'} · avg ${money(s.avgDay, c, true)}/day`, frac: s.avgDay ? s.today / s.avgDay / 1.5 : 0 },
      { label: '30-DAY REVENUE', val: s.last30, fmt: v => money(v, c, true), sub: `${s.orders30} orders · ${money(s.aov, c)} avg` + delta(s.delta), frac: s.prev30 ? s.last30 / s.prev30 / 1.5 : .6 },
      { label: 'BYLO SIGNUPS · 7 DAYS', val: u.week, fmt: int, sub: `${int(u.today)} today · ${int(u.total)} users` + delta(u.weekDelta), frac: u.lastWeek ? u.week / u.lastWeek / 1.5 : .6 },
      { label: 'UNPAID INVOICES', val: i.total, fmt: v => money(v, c, true), sub: `${i.count} open · <span style="color:#ff6b6b">${i.overdueCount} overdue</span>`, frac: i.total ? i.overdueTotal / i.total : 0, warn: i.overdueCount > 0 },
    ];
    return k.map((x, n) => `<div class="bz-kpi${x.warn ? ' warn' : ''}" style="--i:${n}">${ring(x.frac, x.warn)}<div class="tx"><small>${x.label}</small><b data-to="${x.val}" data-k="${n}">${x.fmt(0)}</b><em>${x.sub}</em></div></div>`).join('');
  }

  function chart(host, s) {
    const pts = s.daily.map(x => x.v), prev = (s.prevDaily || []).slice(-pts.length);
    const max = Math.max(1, ...pts, ...prev) * 1.12, n = pts.length;
    const X = i => i / (n - 1) * 100, Y = v => 100 - v / max * 100;
    const line = pts.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(2)},${Y(v).toFixed(2)}`).join('');
    const ghost = prev.length === n ? prev.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(2)},${Y(v).toFixed(2)}`).join('') : '';
    const gid = 'bzg' + Math.random().toString(36).slice(2, 7);
    host.innerHTML = `<div class="bz-chart"><svg class="plot" viewBox="0 0 100 100" preserveAspectRatio="none">
      <defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(var(--c-rgb),.55)" style="stop-color:rgb(var(--c-rgb));stop-opacity:.5"/><stop offset="1" style="stop-color:rgb(var(--c-rgb));stop-opacity:0"/></linearGradient></defs>
      ${[25, 50, 75].map(y => `<line class="grid" x1="0" x2="100" y1="${y}" y2="${y}"/>`).join('')}
      ${ghost ? `<path class="ghost" d="${ghost}"/>` : ''}
      <path class="area" d="${line}L100,100L0,100Z" fill="url(#${gid})"/>
      <path class="line" d="${line}"/></svg>
      <div class="bz-beam"></div><span class="bz-ymax">${money(max / 1.12, s.currency, true)}</span>
      <div class="bz-dot" style="left:100%;top:${Y(pts.at(-1))}%"></div><div class="bz-guide"></div><div class="bz-tip"></div></div>
      <div class="bz-ax"><span>${dshort(s.daily[0].d)}</span><span>${ghost ? '- - previous 30 days' : ''}</span><span>${dshort(s.daily[Math.floor(n / 2)].d)}</span><span>today</span></div>`;
    const box = host.querySelector('.bz-chart'), tip = box.querySelector('.bz-tip'), guide = box.querySelector('.bz-guide');
    box.onpointermove = e => {
      const r = box.getBoundingClientRect(), i = Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (n - 1));
      guide.style.left = X(i) + '%'; tip.style.left = X(i) + '%'; tip.style.top = Y(pts[i]) + '%';
      tip.innerHTML = `<b>${money(pts[i], s.currency)}</b>${dshort(s.daily[i].d)}`;
    };
  }

  // Radar: orders plotted by distance and bearing from the workshop; the sweep lights each blip as it passes.
  function radar(host, d, fresh = new Set()) {
    const [hl, ho] = d.hq || [51.507, -0.128], rad = x => x * Math.PI / 180;
    const geo = (d.sales.recent || []).filter(o => Number.isFinite(+o.lat) && Number.isFinite(+o.lon) && Date.now() - Date.parse(o.at) < 14 * 864e5);
    const km = o => 6371 * 2 * Math.asin(Math.sqrt(Math.sin(rad(o.lat - hl) / 2) ** 2 + Math.cos(rad(hl)) * Math.cos(rad(o.lat)) * Math.sin(rad(o.lon - ho) / 2) ** 2));
    const brg = o => (Math.atan2(Math.sin(rad(o.lon - ho)) * Math.cos(rad(o.lat)), Math.cos(rad(hl)) * Math.sin(rad(o.lat)) - Math.sin(rad(hl)) * Math.cos(rad(o.lat)) * Math.cos(rad(o.lon - ho))) * 180 / Math.PI + 360) % 360;
    const maxKm = Math.max(50, ...geo.map(km)), R = d => 8 + 80 * Math.log1p(d) / Math.log1p(maxKm);
    const today = new Date().toLocaleDateString('en-CA');
    const labelled = new Set();
    const blips = geo.map(o => {
      const a = brg(o), r = R(km(o)), x = 100 + r * Math.sin(rad(a)), y = 100 - r * Math.cos(rad(a));
      const showLabel = o.city && !labelled.has(o.city) && labelled.size < 7 && labelled.add(o.city);
      return `<circle class="blip${new Date(o.at).toLocaleDateString('en-CA') === today ? ' today' : ''}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2" style="animation-delay:${(a / 360 * 6 - 6).toFixed(2)}s"><title>${esc(o.name)} · ${money(o.total, d.sales.currency)} · ${esc(o.city)}</title></circle>`
        + (fresh.has(o.name) ? `<circle class="burst" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2"/>` : '')
        + (showLabel ? `<text x="${(x + 4).toFixed(1)}" y="${(y + 2).toFixed(1)}">${esc(o.city)}</text>` : '');
    }).join('');
    const feed = (d.sales.recent || []).slice(0, 3).map((o, i) => `<li style="--i:${i}" class="${fresh.has(o.name) ? 'new' : ''}"><b>${money(o.total, d.sales.currency)}</b><span>${esc(o.item || o.name)}${o.city ? ' · ' + esc(o.city) : ''}</span><small>${ago(o.at)}</small></li>`).join('');
    host.innerHTML = `<h3>ORDER RADAR · 14 DAYS ${demoTag(d.sales)}</h3><div class="bz-radar"><svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMid meet">
      <defs><linearGradient id="bzsw" x1="0" y1="0" x2="1" y2="0"><stop offset="0" style="stop-color:rgb(var(--c-rgb));stop-opacity:0"/><stop offset="1" style="stop-color:rgb(var(--c-rgb));stop-opacity:.45"/></linearGradient></defs>
      ${[30, 58, 88].map(r => `<circle class="ring" cx="100" cy="100" r="${r}"/>`).join('')}
      <line class="axis" x1="100" y1="10" x2="100" y2="190"/><line class="axis" x1="10" y1="100" x2="190" y2="100"/>
      <g class="sweep"><path d="M100,100 L100,12 A88,88 0 0,1 162.2,37.8 Z" fill="url(#bzsw)" transform="rotate(-45 100 100)"/><line x1="100" y1="100" x2="100" y2="12" stroke="rgb(var(--c2-rgb))" stroke-width=".8"/></g>
      ${blips}<circle class="hq" cx="100" cy="100" r="3"/><text x="104" y="97">HQ</text>
      <text x="100" y="196" text-anchor="middle" opacity=".5">${Math.round(maxKm)} km</text></svg></div><ul class="bz-feed">${feed || '<li>No orders yet</li>'}</ul>`;
  }

  function signups(host, u) {
    const max = Math.max(1, ...u.daily.map(x => x.v));
    host.innerHTML = `<h3>BYLO SIGNUPS · 30 DAYS ${demoTag(u)}</h3>
      <div class="big"><b data-to="${u.last30}">0</b> new this month ${delta(u.prev30 ? Math.round((u.last30 - u.prev30) / u.prev30 * 1000) / 10 : null)} <span style="margin-left:auto">${int(u.total)} total users</span></div>
      <div class="bz-bars">${u.daily.map((x, i) => `<i style="--i:${i};height:${Math.max(2, x.v / max * 100)}%" class="${i === u.daily.length - 1 ? 'today' : ''}" title="${dshort(x.d)}: ${x.v} signups"></i>`).join('')}</div>`;
  }

  function invoices(host, inv, emails, c) {
    const col = x => x.daysOverdue > 30 ? '#ff3b4e' : x.daysOverdue > 0 ? '#ffb347' : 'rgba(var(--c2-rgb),.6)';
    const when = x => x.daysOverdue == null ? '' : x.daysOverdue > 0 ? `${x.daysOverdue}d late` : x.daysOverdue === 0 ? 'due today' : `due in ${-x.daysOverdue}d`;
    host.innerHTML = `<h3>UNPAID INVOICES ${demoTag(inv, 'LIVE')}</h3>
      <div class="sum"><span><b>${money(inv.total, c)}</b>outstanding</span><span class="od"><b>${money(inv.overdueTotal, c)}</b>overdue</span><span><b>${inv.count}</b>open</span></div>
      <ul class="bz-rows">${inv.items.slice(0, 12).map((x, i) => `<li style="--i:${i};--ac:${col(x)}" class="${x.daysOverdue > 30 ? 'late' : ''}"><span><small>${esc(x.ref)}</small>${esc(x.who)}</span><b>${money(x.amount, x.currency || c)}</b><div class="bz-age"><i data-w="${Math.max(4, Math.min(100, ((x.daysOverdue || 0) + 14) / 74 * 100))}"></i></div><em>${when(x)}</em></li>`).join('') || '<li><span>Nothing outstanding. Lovely.</span></li>'}</ul>
      ${emails?.length ? `<ul class="bz-mail" title="Invoice reminders in Gmail">${emails.slice(0, 3).map(e => `<li>${esc(e.subject)} · ${esc(e.from)}</li>`).join('')}</ul>` : ''}`;
  }

  // Numbers count up from where they were, so a refresh feels alive instead of jumping.
  function animateNumbers(root, prevVals, fmts) {
    root.querySelectorAll('b[data-to]').forEach(el => {
      const to = +el.dataset.to, key = el.dataset.k ?? 'x' + [...root.querySelectorAll('b[data-to]')].indexOf(el);
      const from = prevVals[key] ?? 0, f = fmts[key] || int, t0 = performance.now();
      prevVals[key] = to;
      const step = now => { const k = Math.min(1, (now - t0) / 1400), e = 1 - Math.pow(1 - k, 3); el.textContent = f(from + (to - from) * e); if (k < 1 && el.isConnected) requestAnimationFrame(step) };
      requestAnimationFrame(step);
    });
    requestAnimationFrame(() => setTimeout(() => {
      root.querySelectorAll('circle.fg').forEach(c => c.style.strokeDashoffset = c.dataset.off);
      root.querySelectorAll('.bz-age i').forEach(i => i.style.width = i.dataset.w + '%');
    }, 60));
  }

  /* ---------- the panel ---------- */
  UI.registerPanel('business', async (b, spec, h) => {
    b.innerHTML = `<div class="bz${spec.focus && spec.focus !== 'all' ? ' fx-' + esc(spec.focus) : ''}"><div class="bz-hd"></div><div class="bz-k"></div><div class="bz-rev"></div><div class="bz-rad"></div><div class="bz-sig"></div><div class="bz-inv"></div></div>`;
    const root = b.firstChild, $ = s => root.querySelector(s);
    const prevVals = {}, seen = new Set();
    let first = true, timer;
    const fit = () => root.classList.toggle('narrow', root.clientWidth < 720);
    const ro = new ResizeObserver(fit); ro.observe(root); fit();

    function render(d) {
      const c = d.sales.currency || 'GBP';
      const fresh = new Set(first ? [] : (d.sales.recent || []).filter(o => !seen.has(o.name)).map(o => o.name));
      (d.sales.recent || []).forEach(o => seen.add(o.name));
      $('.bz-hd').innerHTML = `<span>STEEL AND SAP</span><span style="opacity:.4">/</span><span>BYLO</span><span class="live"><b></b>${d.demo ? 'DEMO' : 'LIVE'}</span><small>updated ${new Date(d.updated).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</small>`;
      $('.bz-k').innerHTML = kpis(d);
      $('.bz-rev').innerHTML = `<h3>STEEL AND SAP · REVENUE ${demoTag(d.sales, 'SHOPIFY')}</h3><div style="flex:1;display:flex;flex-direction:column;min-height:0"></div>`;
      chart($('.bz-rev > div'), d.sales);
      radar($('.bz-rad'), d, fresh);
      signups($('.bz-sig'), d.signups);
      invoices($('.bz-inv'), d.invoices, d.invoiceEmails, c);
      root.querySelector('.bz-err')?.remove();
      if (d.errors?.length) root.insertAdjacentHTML('beforeend', `<div class="bz-err">⚠ ${d.errors.map(esc).join(' · ')}</div>`);
      animateNumbers(root, prevVals, { 0: v => money(v, c, true), 1: v => money(v, c, true), 2: int, 3: v => money(v, c, true) });
      if (fresh.size) {
        const o = d.sales.recent.find(x => fresh.has(x.name));
        J.sfx?.open?.();
        UI.caption?.(`New order ${o.name} · ${money(o.total, c)}${o.city ? ' from ' + o.city : ''}`);
      }
      first = false;
    }

    render(spec.data || await fetchData());
    const tick = async () => { if (!root.isConnected) return; try { render(await fetchData()) } catch (e) { console.error(e) } timer = setTimeout(tick, REFRESH) };
    timer = setTimeout(tick, REFRESH);
    h.cleanup.push(() => { clearTimeout(timer); ro.disconnect() });
    h.refresh = async () => render(await fetchData(true));
  }, { safe: true });

  /* ---------- voice ---------- */
  function spoken(d) {
    const s = d.sales, u = d.signups, i = d.invoices, c = s.currency || 'GBP';
    return `${money(s.today, c)} in sales today, ${money(s.last30, c)} this month${s.delta != null ? `, ${s.delta >= 0 ? 'up' : 'down'} ${Math.round(Math.abs(s.delta))} percent` : ''}. Bylo has ${u.week} new signups this week. ${i.overdueCount ? `${i.overdueCount} invoice${i.overdueCount === 1 ? ' is' : 's are'} overdue, ${money(i.overdueTotal, c)} in total.` : 'No overdue invoices.'}${d.demo ? ' These are demo figures until your accounts are connected.' : ''}`;
  }
  async function open(focus = 'all') {
    const d = await fetchData(true);
    const existing = UI.get?.('business');
    if (existing) existing.update({ data: d, focus }); else UI.show({ type: 'business', id: 'business', title: 'Business', kind: 'business', size: 'max', focus, data: d });
    const s = spoken(d);
    J.say(focus === 'invoices' ? (d.invoices.overdueCount ? `${d.invoices.overdueCount} overdue, ${money(d.invoices.overdueTotal, d.sales.currency)}. The oldest is ${d.invoices.items[0].who}.` : 'Nobody is overdue.') : focus === 'signups' ? `Bylo: ${d.signups.today} signups today, ${d.signups.week} this week.` : s);
  }
  window.JarvisBusiness = { open, fetchData, spoken };

  J.addIntent(/^(?:show (?:me )?|open |pull up )?(?:the |my )?(?:business|biz|company)(?: dashboard| hologram| numbers| stats)?$|^how(?:'s| is| are)(?: the)? business(?:es)?(?: doing)?\??$|^(?:show (?:me )?|open )?(?:the |my )?(?:business |sales )?dashboard$/i, () => open('all'));
  J.addIntent(/^(?:show (?:me )?|how are |what are )?(?:the |my |our )?(?:sales|revenue|shopify sales|steel and sap sales)(?: today| this month| looking| doing)?\??$|^any (?:new )?orders(?: today)?\??$/i, () => open('sales'));
  J.addIntent(/^(?:show (?:me )?|how many )?(?:the )?(?:bylo )?(?:sign ?-?ups|new users)(?: on bylo| today| this week)?\??$|^any new (?:bylo )?(?:sign ?-?ups|users)\??$/i, () => open('signups'));
  J.addIntent(/^(?:show (?:me )?)?(?:the |my |our )?(?:unpaid|overdue|outstanding) invoices\??$|^who owes (?:me|us)(?: money)?\??$/i, () => open('invoices'));
  J.addTry?.("How's business?");
})();
