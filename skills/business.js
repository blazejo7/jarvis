// Live business hologram: Steel and Sap sales (Shopify), unpaid invoices and, only once a Bylo database is
// connected, Bylo signups. Data comes from the server (/api/business, accounts on the Connections page); a section
// the server leaves out (null) is hidden. Only with no server token at all does it show labelled demo sales; a
// server that stops answering keeps the last figures marked stale. Refreshes every 45 s, pings new orders on the radar.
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
  const demoTag = (s, label) => {
    const warn = s?.demo ? 'DEMO' : s?.unavailable ? 'UNAVAILABLE' : s?.stale ? 'STALE' : '';
    return warn ? `<i class="bz-demo" title="${esc(s.error || s.source || '')}">${warn}</i>` : `<i class="bz-src" title="${esc(s?.source || '')}">${esc(label || 'LIVE')}</i>`;
  };

  /* ---------- styles: borderless hologram, fades into black ---------- */
  const css = document.createElement('style');
  css.textContent = `
.bz{--bzf:var(--hp-font);font-family:var(--bzf);font-variant-numeric:tabular-nums;position:absolute;inset:0;overflow:auto;padding:14px 6% 26px;display:grid;gap:20px 34px;grid-template-columns:1.25fr 1.25fr 1fr;grid-template-rows:auto auto minmax(190px,1fr) auto;grid-template-areas:"hd hd hd" "k k k" "rev rev rad" "sig inv inv";scrollbar-width:none;color:var(--hp-ink);-webkit-font-smoothing:antialiased}
.bz::-webkit-scrollbar{display:none}
.bz h3{margin:0 0 12px;font:600 12px/1.2 var(--bzf);letter-spacing:.16em;color:rgba(var(--c2-rgb),1);display:flex;align-items:center;gap:10px;white-space:nowrap}
.bz h3::after{content:"";flex:1;height:.5px;background:linear-gradient(90deg,rgba(var(--c-rgb),.5),transparent)}
.bz-demo,.bz-src{font:600 11px/1 var(--bzf);letter-spacing:.1em;padding:3px 7px;border-radius:20px;border:.5px solid rgba(var(--a-rgb),.7);color:rgba(var(--a-rgb),1);font-style:normal;cursor:help}
.bz-src{border-color:rgba(var(--c-rgb),.45);color:var(--hp-dim)}
.bz-hd{grid-area:hd;display:flex;align-items:center;flex-wrap:wrap;gap:6px 14px;font:600 var(--hp-t-title)/1.2 var(--bzf);letter-spacing:.01em;color:var(--hp-hi)}
.bz-hd .bz-sl{color:var(--hp-dim);font-weight:400}.bz-hd .live{display:flex;align-items:center;gap:7px;font:600 12px/1 var(--bzf);letter-spacing:.14em;color:rgba(var(--c2-rgb),1);padding:5px 10px;border:.5px solid rgba(var(--c-rgb),.45);border-radius:20px}
.bz-hd .live b{width:8px;height:8px;border-radius:50%;background:rgba(var(--c-rgb),1);box-shadow:0 0 10px rgba(var(--c-rgb),1);animation:bzpulse 1.6s infinite}
.bz-hd small{margin-left:auto;font:500 var(--hp-t-meta) var(--bzf);letter-spacing:.02em;color:var(--hp-dim)}
.bz-k{grid-area:k;display:grid;grid-template-columns:repeat(var(--n,4),minmax(0,1fr));gap:18px 26px}
.bz-kpi{display:flex;align-items:center;gap:14px;min-width:0;animation:bzin .8s var(--ease) both;animation-delay:calc(var(--i)*.12s)}
.bz-kpi svg{flex:none;width:52px;height:52px;transform:rotate(-90deg);overflow:visible}
.bz-kpi circle{fill:none;stroke-width:1.5}
.bz-kpi .bg{stroke:rgba(var(--c-rgb),.16)}
.bz-kpi .fg{stroke:rgba(var(--c-rgb),1);stroke-linecap:round;filter:drop-shadow(0 0 6px rgba(var(--c-rgb),1));transition:stroke-dashoffset 1.6s var(--ease)}
.bz-kpi.warn .fg{stroke:#ff3b4e;filter:drop-shadow(0 0 8px #ff3b4e)}
.bz-kpi .tx{min-width:0}
.bz-kpi small{display:block;font:600 11px/1.3 var(--bzf);letter-spacing:.12em;color:var(--hp-dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bz-kpi b{display:block;font:300 clamp(34px,2.7vw,42px)/1.12 var(--bzf);letter-spacing:-.015em;color:var(--hp-hi);margin:2px 0 3px;white-space:nowrap}
.bz-kpi em{display:block;font:400 13.5px/1.35 var(--bzf);font-style:normal;color:var(--hp-ink)}.bz-kpi em .od{color:#ff8a8a;font-weight:600}
.bz-d{font:600 12.5px var(--bzf);margin-left:6px;white-space:nowrap}.bz-d.up{color:#6ff0a8}.bz-d.dn{color:#ff7b7b}
.bz-rev{grid-area:rev;position:relative;min-height:0;display:flex;flex-direction:column}
.bz-chart{position:relative;flex:1;min-height:150px;overflow:clip;overflow-clip-margin:14px}
.bz-chart svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.bz-chart svg.plot{clip-path:inset(0 100% 0 0);animation:bzreveal 2.2s var(--ease) forwards}
.bz-chart .line{fill:none;stroke:rgba(var(--c2-rgb),1);stroke-width:1.5;vector-effect:non-scaling-stroke;filter:drop-shadow(0 0 5px rgba(var(--c-rgb),1))}
.bz-chart .ghost{fill:none;stroke:rgba(var(--c-rgb),.35);stroke-width:1;stroke-dasharray:4 5;vector-effect:non-scaling-stroke}
.bz-chart .area{opacity:.85}
.bz-chart .grid{stroke:rgba(var(--c-rgb),.1);vector-effect:non-scaling-stroke}
.bz-beam{position:absolute;top:0;bottom:0;width:80px;background:linear-gradient(90deg,transparent,rgba(var(--c-rgb),.1),transparent);animation:bzbeam 6s linear infinite;pointer-events:none}
.bz-dot{position:absolute;width:10px;height:10px;margin:-5px 0 0 -5px;border-radius:50%;background:#fff;box-shadow:0 0 12px rgba(var(--c-rgb),1),0 0 0 0 rgba(var(--c-rgb),.7);animation:bzping 1.8s infinite;pointer-events:none}
.bz-ax{display:flex;justify-content:space-between;gap:10px;font:500 var(--hp-t-meta) var(--bzf);color:var(--hp-dim);margin-top:8px;white-space:nowrap}
.bz-ymax{position:absolute;left:0;top:-4px;font:600 12px/1 var(--bzf);color:var(--hp-dim);padding:3px 6px 3px 0;background:var(--hp-plate-soft);border-radius:4px}
.bz-tip{position:absolute;pointer-events:none;transform:translate(-50%,-120%);white-space:nowrap;font:500 12.5px var(--bzf);color:var(--hp-dim);padding:5px 10px;background:var(--hp-plate);border:.5px solid var(--hp-line);border-radius:8px;opacity:0;transition:opacity .15s}
.bz-tip b{font:600 14px var(--bzf);color:var(--hp-hi);margin-right:6px}
.bz-tip:empty{display:none}
.bz-guide{position:absolute;top:0;bottom:0;width:1px;background:rgba(var(--c2-rgb),.6);opacity:0;pointer-events:none}
.bz-chart:hover .bz-tip,.bz-chart:hover .bz-guide{opacity:1}
.bz-rad{grid-area:rad;display:flex;flex-direction:column;min-height:0}
.bz-radar{position:relative;flex:1;min-height:190px;container-type:size}.bz-radar .sq{position:absolute;left:50%;top:50%;width:min(100cqw,100cqh);height:min(100cqw,100cqh);transform:translate(-50%,-50%)}
.bz-radar svg{position:absolute;inset:0;width:100%;height:100%}
.bz-radar .ring{fill:none;stroke:rgba(var(--c-rgb),.45);stroke-width:.5;stroke-dasharray:1 3}
.bz-radar .axis{stroke:rgba(var(--c-rgb),.15);stroke-width:.5}
.bz-radar .sweep{transform-origin:100px 100px;animation:bzspin 6s linear infinite}
.bz-radar .blip{fill:rgba(var(--c2-rgb),1);animation:bzblip 6s linear infinite;filter:drop-shadow(0 0 4px rgba(var(--c-rgb),1))}
.bz-radar .blip.today{fill:#fff}
.bz-radar .hq{fill:rgba(var(--c-rgb),1)}
.bz-radar .lb{position:absolute;transform:translate(7px,-50%);font:500 12px/1 var(--bzf);color:var(--hp-ink);white-space:nowrap;padding:3px 6px;border-radius:5px;background:var(--hp-plate-soft);pointer-events:none}.bz-radar .lb.hq{color:var(--hp-hi);font-weight:600}.bz-radar .lb.km{transform:translate(-50%,0);color:var(--hp-dim);background:none;font-size:11.5px}.bz-radar .lb.l{transform:translate(calc(-100% - 7px),-50%)}
.bz-radar .burst{fill:none;stroke:#fff;stroke-width:1.5;transform-box:fill-box;transform-origin:center;animation:bzburst 1.4s ease-out 3}
.bz-feed{list-style:none;margin:10px 0 0;padding:0;font:400 14px/1.35 var(--bzf);flex:none}
.bz-feed li{display:flex;align-items:baseline;gap:10px;padding:6px 0;border-bottom:.5px solid rgba(var(--c-rgb),.2);animation:bzin .6s var(--ease) both;animation-delay:calc(var(--i)*.08s)}
.bz-feed li b{font:600 14px var(--bzf);color:var(--hp-hi);min-width:58px}
.bz-feed li span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--hp-ink)}
.bz-feed li small{font:500 var(--hp-t-meta) var(--bzf);color:var(--hp-dim);white-space:nowrap}
.bz-feed li.new{background:linear-gradient(90deg,rgba(var(--c-rgb),.35),transparent);animation:bzin .6s var(--ease) both,bzflash 1.2s 3}
.bz-sig{grid-area:sig;display:flex;flex-direction:column;min-height:0}
.bz-sig .big{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 10px;font:400 14px var(--bzf);color:var(--hp-ink)}.bz-sig .big .tot{margin-left:auto;color:var(--hp-dim);font-size:var(--hp-t-meta);font-weight:500}
.bz-sig .big b{font:300 36px/1 var(--bzf);color:var(--hp-hi)}
.bz-bars{flex:1;display:flex;align-items:flex-end;gap:4px;min-height:90px;margin-top:12px;position:relative}
.bz-bars i{flex:1;min-width:2px;background:linear-gradient(to top,rgba(var(--c-rgb),.12),rgba(var(--c2-rgb),.7));transform-origin:bottom;transform:scaleY(0);animation:bzgrow .9s var(--ease) forwards;animation-delay:calc(var(--i)*.03s);border-radius:2px 2px 0 0}
.bz-bars i.today{background:linear-gradient(to top,rgba(var(--c-rgb),.3),#fff);animation:bzgrow .9s var(--ease) forwards,bzglow 1.6s 1.2s infinite}
.bz-bars i:hover{background:#fff}
.bz.no-sig{grid-template-areas:"hd hd hd" "k k k" "rev rev rad" "inv inv inv"}.bz.no-inv{grid-template-areas:"hd hd hd" "k k k" "rev rev rad" "sig sig sig"}
.bz.no-sig.no-inv{grid-template-rows:auto auto minmax(260px,1fr);grid-template-areas:"hd hd hd" "k k k" "rev rev rad"}
.bz.no-sig .bz-sig,.bz.no-inv .bz-inv{display:none}
.bz-na{flex:1;display:flex;align-items:center;justify-content:center;min-height:120px;font:400 15px/1.4 var(--bzf);color:var(--hp-dim);text-align:center}
.bz-inv{grid-area:inv;display:flex;flex-direction:column;min-height:0}
.bz-inv .sum{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 24px;font:500 var(--hp-t-meta) var(--bzf);color:var(--hp-dim);margin-bottom:8px}
.bz-inv .sum b{font:400 24px var(--bzf);color:var(--hp-hi);margin-right:6px}
.bz-inv .sum .od b{color:#ff7080}
.bz-rows{list-style:none;margin:0;padding:0;overflow:auto;scrollbar-width:none;flex:1}
.bz-rows li{display:grid;grid-template-columns:minmax(0,1.6fr) 84px 92px minmax(40px,1fr);gap:14px;align-items:center;padding:8px 0;font:400 15px var(--bzf);border-bottom:.5px solid rgba(var(--c-rgb),.2);animation:bzin .6s var(--ease) both;animation-delay:calc(var(--i)*.09s)}
.bz-rows li span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bz-rows li span small{color:var(--hp-dim);margin-right:10px;font:500 12px var(--bzf);letter-spacing:.02em}
.bz-rows li b{font:600 15px var(--bzf);color:var(--hp-hi);text-align:right}
.bz-age{height:2px;background:rgba(var(--c-rgb),.12);position:relative;overflow:hidden;border-radius:2px}
.bz-age i{position:absolute;left:0;top:0;bottom:0;width:0;background:var(--ac);box-shadow:0 0 8px var(--ac);transition:width 1.4s var(--ease)}
.bz-rows li em{font-style:normal;font:600 12.5px var(--bzf);text-align:left;color:var(--ac);white-space:nowrap}
.bz-rows li.late{animation:bzin .6s var(--ease) both,bzlate 2.4s 1s infinite}
.bz-mail{margin:10px 0 0;padding:0;list-style:none;font:500 var(--hp-t-meta)/1.5 var(--bzf);color:var(--hp-dim)}
.bz-mail li{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bz-mail li::before{content:"✉ ";color:rgba(var(--c-rgb),1)}
.bz.fx-sales .bz-rev,.bz.fx-signups .bz-sig,.bz.fx-invoices .bz-inv{animation:bzfocus 1.6s 1s 2}
.bz-err{grid-column:1/-1;font:500 var(--hp-t-meta) var(--bzf);color:rgba(var(--a-rgb),1)}
.bz.narrow{display:flex;flex-direction:column;gap:26px;padding:6px 18px 40px}
.bz.narrow>*{flex:none}
.bz.narrow .bz-k{grid-template-columns:1fr 1fr}
.bz.narrow .bz-kpi svg{display:none}.bz.narrow .bz-kpi{padding-left:12px;border-left:1px solid rgba(var(--c-rgb),.55)}.bz.narrow .bz-kpi.warn{border-left-color:#ff5b6b}.bz.narrow .bz-kpi b{font-size:28px;font-weight:400}.bz.narrow .bz-kpi small{letter-spacing:.08em;white-space:normal}.bz.narrow .bz-kpi em{font-size:13px}.bz.narrow .bz-hd{font-size:19px}
.bz.narrow .bz-hd small{display:none}
.bz.narrow .bz-rev{height:250px}.bz.narrow .bz-rad{height:420px}.bz.narrow .bz-sig{height:210px}
.bz.narrow .bz-rows li{grid-template-columns:minmax(0,1fr) auto 76px;gap:10px}.bz.narrow .bz-rows li em{text-align:right}.bz.narrow .bz-rows li span small{display:block;margin:0 0 2px}.bz.narrow .bz-rows li .bz-age{display:none}
@keyframes bzin{from{opacity:0;transform:translateY(10px);filter:blur(6px)}to{opacity:1;transform:none;filter:none}}
@keyframes bzreveal{to{clip-path:inset(0 0 0 0)}}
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
  if (!document.querySelector('link[href*="family=Inter"]')) { const f = document.createElement('link'); f.rel = 'stylesheet'; f.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600&display=swap'; document.head.append(f) }

  /* ---------- data ---------- */
  let last = null; // last answer from the server: shown (stale) if it stops answering, instead of made-up figures
  async function fetchData(fresh) {
    if (!tok()) return demo();
    try {
      const r = await fetch('api/business' + (fresh ? '?fresh=1' : ''), { headers: { authorization: 'Bearer ' + tok() }, cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return (last = await r.json());
    } catch (e) {
      const err = 'Jarvis server: ' + (e.message || 'not answering');
      const st = x => x && !x.unavailable ? { ...x, stale: true } : x;
      return last ? { ...last, sales: st(last.sales), signups: st(last.signups), invoices: st(last.invoices), errors: [err] }
        : { updated: new Date().toISOString(), hq: [51.507, -0.128], errors: [err], invoiceEmails: [], signups: null, invoices: null, sales: { unavailable: true, source: 'Jarvis server', error: err, currency: 'GBP' } };
    }
  }
  // Demo sales in the server's shape, for GitHub Pages or before a token is set. No made-up signups or invoices.
  function demo() {
    const now = Date.now(), days = [...Array(30)].map((_, i) => new Date(now - (29 - i) * 864e5).toLocaleDateString('en-CA'));
    let s = [...days.at(-1)].reduce((h, c) => h * 31 + c.charCodeAt(0) >>> 0, 7); const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const cities = [['London', 51.51, -0.13], ['Leeds', 53.8, -1.55], ['Bristol', 51.45, -2.59], ['Manchester', 53.48, -2.24], ['Brighton', 50.82, -0.14], ['Oxford', 51.75, -1.26], ['Edinburgh', 55.95, -3.19], ['Norwich', 52.63, 1.3]];
    const items = ['Oak driveway gate', 'Steel swing gate', 'Sliding steel gate', 'Pedestrian gate', 'Gate automation kit'];
    const sd = days.map((d, i) => ({ d, v: Math.round((1.2 + r() * 3) * (900 + r() * 1500) * (1 + i / 60)) }));
    const recent = [...Array(12)].map((_, i) => { const c = cities[Math.floor(r() * cities.length)]; return { name: '#' + (2190 - i), at: new Date(now - (i * 5 + r() * 4) * 3600e3).toISOString(), total: Math.round(500 + r() * 3500), item: items[Math.floor(r() * items.length)], city: c[0], lat: c[1], lon: c[2] } });
    const last30 = sd.reduce((a, x) => a + x.v, 0);
    const src = 'Demo data: connect the Jarvis server and Shopify';
    return {
      updated: new Date(now).toISOString(), hq: [51.507, -0.128], demo: true, errors: [], invoiceEmails: [], signups: null, invoices: null,
      sales: { demo: true, source: src, currency: 'GBP', today: sd.at(-1).v, todayOrders: 2, avgDay: Math.round(last30 / 30), last30, prev30: Math.round(last30 * .88), delta: 13.6, orders30: 61, aov: Math.round(last30 / 61), daily: sd, prevDaily: sd.map(x => Math.round(x.v * (.7 + r() * .4))), recent },
    };
  }

  /* ---------- pieces ---------- */
  const ring = (frac, warn) => { const C = 2 * Math.PI * 28, f = Math.max(0, Math.min(1, frac || 0)); return `<svg viewBox="0 0 64 64"><circle class="bg" cx="32" cy="32" r="28"/><circle class="fg" cx="32" cy="32" r="28" stroke-dasharray="${C}" stroke-dashoffset="${C}" data-off="${C * (1 - f)}"/></svg>` };
  // KPI tiles for the sections that exist; an unavailable source shows a dash, not a number.
  function kpiList(d) {
    const s = d.sales, u = d.signups, i = d.invoices, c = s.currency || 'GBP', na = x => x?.unavailable;
    return [
      { label: 'SALES TODAY', val: na(s) ? null : s.today, fmt: v => money(v, c, true), sub: na(s) ? 'unavailable' : `${s.todayOrders} order${s.todayOrders === 1 ? '' : 's'} · avg ${money(s.avgDay, c, true)}/day`, frac: s.avgDay ? s.today / s.avgDay / 1.5 : 0 },
      { label: '30-DAY REVENUE', val: na(s) ? null : s.last30, fmt: v => money(v, c, true), sub: na(s) ? 'unavailable' : `${s.orders30} orders · ${money(s.aov, c)} avg` + delta(s.delta), frac: na(s) ? 0 : s.prev30 ? s.last30 / s.prev30 / 1.5 : .6 },
      u && { label: 'BYLO SIGNUPS · 7 DAYS', val: na(u) ? null : u.week, fmt: int, sub: na(u) ? 'unavailable' : `${int(u.today)} today · ${int(u.total)} users` + delta(u.weekDelta), frac: na(u) ? 0 : u.lastWeek ? u.week / u.lastWeek / 1.5 : .6 },
      i && { label: 'UNPAID INVOICES', val: na(i) ? null : i.total, fmt: v => money(v, c, true), sub: na(i) ? 'unavailable' : `${i.count} open · <span class="od">${i.overdueCount} overdue</span>`, frac: i.total ? i.overdueTotal / i.total : 0, warn: i.overdueCount > 0 },
    ].filter(Boolean);
  }
  const kpis = k => k.map((x, n) => `<div class="bz-kpi${x.warn ? ' warn' : ''}" style="--i:${n}">${ring(x.frac, x.warn)}<div class="tx"><small>${x.label}</small>${x.val == null ? '<b>—</b>' : `<b data-to="${x.val}" data-k="${n}">${x.fmt(0)}</b>`}<em>${x.sub}</em></div></div>`).join('');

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
    const labelled = new Set(), labels = [{ x: 100, y: 100 }]; // HQ label sits at the centre
    const blips = geo.map(o => {
      const a = brg(o), r = R(km(o)), x = 100 + r * Math.sin(rad(a)), y = 100 - r * Math.cos(rad(a));
      // city names go on small plates in HTML (real pixels, not a 200-unit SVG), skipping ones that would collide
      if (o.city && !labelled.has(o.city) && labelled.size < 6 && !labels.some(l => Math.abs(l.y - y) < 13 && Math.abs(l.x - x) < 52)) { labelled.add(o.city); labels.push({ x, y, t: o.city }) }
      return `<circle class="blip${new Date(o.at).toLocaleDateString('en-CA') === today ? ' today' : ''}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2" style="animation-delay:${(a / 360 * 6 - 6).toFixed(2)}s"><title>${esc(o.name)} · ${money(o.total, d.sales.currency)} · ${esc(o.city)}</title></circle>`
        + (fresh.has(o.name) ? `<circle class="burst" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2"/>` : '');
    }).join('');
    const pc = v => (v / 2).toFixed(2) + '%';
    const lbls = labels.slice(1).map(l => `<span class="lb${l.x > 135 ? ' l' : ''}" style="left:${pc(l.x)};top:${pc(l.y)}">${esc(l.t)}</span>`).join('')
      + `<span class="lb hq" style="left:${pc(100)};top:${pc(100)}">HQ</span><span class="lb km" style="left:50%;top:${pc(189)}">${Math.round(maxKm)} km</span>`;
    const feed = (d.sales.recent || []).slice(0, 3).map((o, i) => `<li style="--i:${i}" class="${fresh.has(o.name) ? 'new' : ''}"><b>${money(o.total, d.sales.currency)}</b><span>${esc(o.item || o.name)}${o.city ? ' · ' + esc(o.city) : ''}</span><small>${ago(o.at)}</small></li>`).join('');
    host.innerHTML = `<h3>ORDER RADAR · 14 DAYS ${demoTag(d.sales)}</h3><div class="bz-radar"><div class="sq"><svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMid meet">
      <defs><linearGradient id="bzsw" x1="0" y1="0" x2="1" y2="0"><stop offset="0" style="stop-color:rgb(var(--c-rgb));stop-opacity:0"/><stop offset="1" style="stop-color:rgb(var(--c-rgb));stop-opacity:.4"/></linearGradient></defs>
      ${[30, 58, 88].map(r => `<circle class="ring" cx="100" cy="100" r="${r}"/>`).join('')}
      <line class="axis" x1="100" y1="10" x2="100" y2="190"/><line class="axis" x1="10" y1="100" x2="190" y2="100"/>
      <g class="sweep"><path d="M100,100 L100,12 A88,88 0 0,1 162.2,37.8 Z" fill="url(#bzsw)" transform="rotate(-45 100 100)"/><line x1="100" y1="100" x2="100" y2="12" stroke="rgb(var(--c2-rgb))" stroke-width=".8"/></g>
      ${blips}<circle class="hq" cx="100" cy="100" r="3"/></svg>${lbls}</div></div><ul class="bz-feed">${feed || `<li>${d.sales.unavailable ? 'Orders unavailable right now' : 'No orders yet'}</li>`}</ul>`;
  }

  function signups(host, u) {
    if (u.unavailable) { host.innerHTML = `<h3>BYLO SIGNUPS · 30 DAYS ${demoTag(u)}</h3><div class="bz-na">Signups are unavailable right now.</div>`; return }
    const max = Math.max(1, ...u.daily.map(x => x.v));
    host.innerHTML = `<h3>BYLO SIGNUPS · 30 DAYS ${demoTag(u)}</h3>
      <div class="big"><b data-to="${u.last30}">0</b> <span>new this month</span>${delta(u.prev30 ? Math.round((u.last30 - u.prev30) / u.prev30 * 1000) / 10 : null)} <span class="tot">${int(u.total)} total users</span></div>
      <div class="bz-bars">${u.daily.map((x, i) => `<i style="--i:${i};height:${Math.max(2, x.v / max * 100)}%" class="${i === u.daily.length - 1 ? 'today' : ''}" title="${dshort(x.d)}: ${x.v} signups"></i>`).join('')}</div>`;
  }

  function invoices(host, inv, emails, c) {
    if (inv.unavailable) { host.innerHTML = `<h3>UNPAID INVOICES ${demoTag(inv)}</h3><div class="bz-na">Invoices are unavailable right now.</div>`; return }
    const col = x => x.daysOverdue > 30 ? '#ff3b4e' : x.daysOverdue > 0 ? '#ffb347' : 'rgba(var(--c2-rgb),.6)';
    const when = x => x.daysOverdue == null ? '' : x.daysOverdue > 0 ? `${x.daysOverdue}d late` : x.daysOverdue === 0 ? 'due today' : `due in ${-x.daysOverdue}d`;
    host.innerHTML = `<h3>UNPAID INVOICES ${demoTag(inv, 'LIVE')}</h3>
      <div class="sum"><span><b>${money(inv.total, c)}</b>outstanding</span><span class="od"><b>${money(inv.overdueTotal, c)}</b>overdue</span><span><b>${inv.count}</b>open</span></div>
      <ul class="bz-rows">${inv.items.slice(0, 12).map((x, i) => `<li style="--i:${i};--ac:${col(x)}" class="${x.daysOverdue > 30 ? 'late' : ''}"><span><small>${esc(x.ref)}</small>${esc(x.who)}</span><b>${money(x.amount, x.currency || c)}</b><em>${when(x)}</em><div class="bz-age"><i data-w="${Math.max(4, Math.min(100, ((x.daysOverdue || 0) + 14) / 74 * 100))}"></i></div></li>`).join('') || '<li><span>Nothing outstanding. Lovely.</span></li>'}</ul>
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
    b.innerHTML = `<div class="bz${spec.focus && spec.focus !== 'all' ? ' fx-' + esc(spec.focus) : ''}"><div class="bz-hd hp-own-title"></div><div class="bz-k"></div><div class="bz-rev"></div><div class="bz-rad"></div><div class="bz-sig"></div><div class="bz-inv"></div></div>`;
    const root = b.firstChild, $ = s => root.querySelector(s);
    const prevVals = {}, seen = new Set();
    let first = true, timer;
    const fit = () => root.classList.toggle('narrow', root.clientWidth < 720);
    const ro = new ResizeObserver(fit); ro.observe(root); fit();

    function render(d) {
      const c = d.sales.currency || 'GBP';
      const fresh = new Set(first ? [] : (d.sales.recent || []).filter(o => !seen.has(o.name)).map(o => o.name));
      (d.sales.recent || []).forEach(o => seen.add(o.name));
      root.classList.toggle('no-sig', !d.signups); root.classList.toggle('no-inv', !d.invoices);
      $('.bz-hd').innerHTML = `<span>Steel and Sap</span>${d.signups ? '<span class="bz-sl">/</span><span>Bylo</span>' : ''}<span class="live"><b></b>${d.demo ? 'DEMO' : d.sales.unavailable ? 'UNAVAILABLE' : d.sales.stale ? 'STALE' : 'LIVE'}</span><small>updated ${new Date(d.updated).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</small>`;
      const k = kpiList(d);
      $('.bz-k').style.setProperty('--n', k.length); $('.bz-k').innerHTML = kpis(k);
      $('.bz-rev').innerHTML = `<h3>STEEL AND SAP · REVENUE ${demoTag(d.sales, 'SHOPIFY')}</h3><div style="flex:1;display:flex;flex-direction:column;min-height:0"></div>`;
      if (d.sales.unavailable) $('.bz-rev > div').innerHTML = '<div class="bz-na">Sales are unavailable right now. They will show again as soon as Shopify answers.</div>';
      else chart($('.bz-rev > div'), d.sales);
      radar($('.bz-rad'), d, fresh);
      if (d.signups) signups($('.bz-sig'), d.signups); else $('.bz-sig').innerHTML = '';
      if (d.invoices) invoices($('.bz-inv'), d.invoices, d.invoiceEmails, c); else $('.bz-inv').innerHTML = '';
      root.querySelector('.bz-err')?.remove();
      if (d.errors?.length) root.insertAdjacentHTML('beforeend', `<div class="bz-err">⚠ ${d.errors.map(esc).join(' · ')}</div>`);
      animateNumbers(root, prevVals, Object.fromEntries(k.map((x, n) => [n, x.fmt])));
      if (fresh.size) {
        const o = d.sales.recent.find(x => fresh.has(x.name));
        J.sfx?.open?.();
        UI.caption?.(`New order ${o.name} · ${money(o.total, c)}${o.city ? ' from ' + o.city : ''}`);
      }
      first = false;
    }

    render(spec.data || await fetchData());
    // on a phone the dashboard scrolls: bring the part that was asked about into view (voice-only, nobody scrolls)
    const sec = { sales: '.bz-rev', signups: '.bz-sig', invoices: '.bz-inv' }[spec.focus];
    if (sec && root.classList.contains('narrow')) setTimeout(() => { const el = $(sec); if (el) root.scrollTo({ top: el.offsetTop - 8, behavior: 'smooth' }) }, 700);
    const tick = async () => { if (!root.isConnected) return; try { render(await fetchData()) } catch (e) { console.error(e) } timer = setTimeout(tick, REFRESH) };
    timer = setTimeout(tick, REFRESH);
    h.cleanup.push(() => { clearTimeout(timer); ro.disconnect() });
    h.refresh = async () => render(await fetchData(true));
  }, { safe: true });

  /* ---------- voice ---------- */
  function spoken(d) {
    const s = d.sales, u = d.signups, i = d.invoices, c = s.currency || 'GBP';
    return [
      s.unavailable ? 'Sales are unavailable right now.' : `${money(s.today, c)} in sales today, ${money(s.last30, c)} this month${s.delta != null ? `, ${s.delta >= 0 ? 'up' : 'down'} ${Math.round(Math.abs(s.delta))} percent` : ''}.`,
      u && !u.unavailable && `Bylo has ${u.week} new signups this week.`,
      i && !i.unavailable && (i.overdueCount ? `${i.overdueCount} invoice${i.overdueCount === 1 ? ' is' : 's are'} overdue, ${money(i.overdueTotal, c)} in total.` : 'No overdue invoices.'),
      s.stale && 'These are the last figures I had; the source is not answering right now.',
      s.demo && 'Sales are demo figures until Shopify is connected.',
    ].filter(Boolean).join(' ');
  }
  async function open(focus = 'all') {
    const d = await fetchData(true);
    const existing = UI.get?.('business');
    if (existing) existing.update({ data: d, focus }); else UI.show({ type: 'business', id: 'business', title: 'Business', kind: 'business', size: 'max', focus, data: d });
    const i = d.invoices, u = d.signups;
    J.say(focus === 'invoices' ? (!i ? 'No invoice source is connected.' : i.unavailable ? 'Invoices are unavailable right now.' : i.overdueCount ? `${i.overdueCount} overdue, ${money(i.overdueTotal, d.sales.currency)}. The oldest is ${i.items[0].who}.` : 'Nobody is overdue.')
      : focus === 'signups' ? (!u ? 'No signups database is connected.' : u.unavailable ? 'Signups are unavailable right now.' : `Bylo: ${u.today} signups today, ${u.week} this week.`)
      : spoken(d));
  }
  window.JarvisBusiness = { open, fetchData, spoken };

  J.addIntent(/^(?:show (?:me )?|open |pull up )?(?:the |my )?(?:business|biz|company)(?: dashboard| hologram| numbers| stats)?$|^how(?:'s| is| are)(?: the)? business(?:es)?(?: doing)?\??$|^(?:show (?:me )?|open )?(?:the |my )?(?:business |sales )?dashboard$/i, () => open('all'));
  J.addIntent(/^(?:show (?:me )?|how are |what are )?(?:the |my |our )?(?:sales|revenue|shopify sales|steel and sap sales)(?: today| this month| looking| doing)?\??$|^any (?:new )?orders(?: today)?\??$/i, () => open('sales'));
  J.addIntent(/^(?:show (?:me )?|how many )?(?:the )?(?:bylo )?(?:sign ?-?ups|new users)(?: on bylo| today| this week)?\??$|^any new (?:bylo )?(?:sign ?-?ups|users)\??$/i, () => open('signups'));
  J.addIntent(/^(?:show (?:me )?)?(?:the |my |our )?(?:unpaid|overdue|outstanding) invoices\??$|^who owes (?:me|us)(?: money)?\??$/i, () => open('invoices'));
  J.addTry?.("How's business?");
})();
