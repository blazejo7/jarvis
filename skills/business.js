// Live business hologram for Steel and Sap: sales (Shopify), recent orders, money owed to us and bills to pay.
// Data comes from the server (/api/business, accounts on the Connections page). Without a server it shows
// labelled demo data. While open it refreshes every 45 s and flashes each new order.
// Voice: "how's business", "business dashboard", "show sales", "any new orders", "who owes us", "what bills are due".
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
  const ago = t => { const m = Math.max(0, Math.round((Date.now() - Date.parse(t)) / 60000)); return !isFinite(m) ? '' : m < 1 ? 'just now' : m < 60 ? m + 'm ago' : m < 1440 ? Math.round(m / 60) + 'h ago' : Math.round(m / 1440) + 'd ago' };
  const dshort = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const delta = v => v == null || !isFinite(v) ? '' : `<span class="bz-d ${v >= 0 ? 'up' : 'dn'}">${v >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(v * 10) / 10)}%</span>`;
  const tag = (s, label) => s?.demo ? `<i class="bz-tag demo" title="${esc(s.source || '')}">Demo</i>` : s?.stale ? `<i class="bz-tag demo">Stale</i>` : `<i class="bz-tag" title="${esc(s?.source || '')}">${esc(label || 'Live')}</i>`;
  // nice axis steps: 0, 1k, 2k... so the scale reads at a glance
  const nice = max => { const p = Math.pow(10, Math.floor(Math.log10(max || 1))), f = max / p; const s = (f <= 1.5 ? .5 : f <= 3 ? 1 : f <= 6 ? 2 : 5) * p; return { step: s, top: Math.ceil(max / s) * s } };

  /* ---------- styles: calm hologram, thin lines, one accent ---------- */
  const css = document.createElement('style');
  css.textContent = `
.bz{--bzf:var(--hp-font);font-family:var(--bzf);font-variant-numeric:tabular-nums;position:absolute;inset:0;overflow:auto;scrollbar-width:none;color:var(--hp-ink);-webkit-font-smoothing:antialiased;
  padding:14px 5% 64px;display:grid;gap:26px 48px;grid-template-columns:minmax(0,1.75fr) minmax(0,1fr);grid-template-rows:auto auto minmax(210px,1.15fr) minmax(150px,1fr);grid-template-areas:"hd hd" "k k" "rev ord" "owe bill"}
.bz::-webkit-scrollbar{display:none}
.bz h3{margin:0 0 14px;font:600 11.5px/1.2 var(--bzf);letter-spacing:.16em;text-transform:uppercase;color:rgba(var(--c2-rgb),.95);display:flex;align-items:center;gap:10px;white-space:nowrap}
.bz h3::after{content:"";flex:1;height:.5px;background:linear-gradient(90deg,rgba(var(--c-rgb),.45),transparent)}
.bz h3 .r{order:2;font:500 12px var(--bzf);letter-spacing:.02em;text-transform:none;color:var(--hp-dim)}
.bz-tag{font:600 10.5px/1 var(--bzf);letter-spacing:.08em;text-transform:uppercase;font-style:normal;padding:3px 7px;border-radius:20px;border:.5px solid rgba(var(--c-rgb),.45);color:var(--hp-dim)}
.bz-tag.demo{border-color:rgba(var(--a-rgb),.7);color:rgba(var(--a-rgb),1)}
.bz-hd{grid-area:hd;display:flex;align-items:baseline;gap:14px;flex-wrap:wrap}
.bz-hd b{font:600 26px/1.1 var(--bzf);letter-spacing:-.01em;color:var(--hp-hi)}
.bz-hd .st{margin-left:auto;display:flex;align-items:center;gap:8px;font:500 12.5px var(--bzf);color:var(--hp-dim)}
.bz-hd .st i{width:7px;height:7px;border-radius:50%;background:#5fe3a1;box-shadow:0 0 10px #5fe3a1;animation:bzpulse 2s infinite}
.bz-hd .st i.demo{background:rgba(var(--a-rgb),1);box-shadow:0 0 10px rgba(var(--a-rgb),1)}
.bz-k{grid-area:k;display:grid;grid-template-columns:repeat(4,minmax(0,1fr))}
.bz-kpi{padding:2px 22px 4px;border-left:.5px solid rgba(var(--c-rgb),.3);min-width:0;animation:bzin .8s var(--ease) both;animation-delay:calc(var(--i)*.1s)}
.bz-kpi:first-child{padding-left:0;border-left:0}
.bz-kpi small{display:block;font:600 11px/1.3 var(--bzf);letter-spacing:.14em;text-transform:uppercase;color:var(--hp-dim)}
.bz-kpi b{display:block;font:300 clamp(32px,2.8vw,42px)/1.1 var(--bzf);letter-spacing:-.02em;color:var(--hp-hi);margin:6px 0 4px;white-space:nowrap}
.bz-kpi b.na{color:var(--hp-dim)}
.bz.noinv .bz-owe{display:none}.bz.noinv .bz-bill{grid-column:1/-1}
.bz-kpi.warn b{color:#ff8a8a}
.bz-kpi em .od{color:#ff8a8a;font-weight:600}
.bz-kpi em{display:block;font:400 13.5px/1.4 var(--bzf);font-style:normal;color:var(--hp-ink)}
.bz-d{font:600 12.5px var(--bzf);margin-left:6px;white-space:nowrap}.bz-d.up{color:#6ff0a8}.bz-d.dn{color:#ff8a8a}
.bz-rev{grid-area:rev;display:flex;flex-direction:column;min-height:0}
.bz-plot{position:relative;flex:1;min-height:150px;display:grid;grid-template-columns:52px 1fr;grid-template-rows:1fr auto}
.bz-y{position:relative}.bz-y span{position:absolute;right:10px;transform:translateY(-50%);font:500 11.5px var(--bzf);color:var(--hp-dim)}
.bz-area{position:relative}
.bz-area .gl{position:absolute;left:0;right:0;height:0;border-top:.5px solid rgba(var(--c-rgb),.14)}
.bz-area .gl.z{border-top-color:rgba(var(--c-rgb),.4)}
.bz-bars{position:absolute;inset:0;display:flex;align-items:flex-end;gap:3px}
.bz-bars i{flex:1;min-width:2px;height:var(--h);background:linear-gradient(to top,rgba(var(--c-rgb),.18),rgba(var(--c-rgb),.75));border-radius:2px 2px 0 0;transform-origin:bottom;transform:scaleY(0);animation:bzgrow .9s var(--ease) forwards;animation-delay:calc(var(--i)*.02s)}
.bz-bars i.today{background:linear-gradient(to top,rgba(var(--c2-rgb),.35),#fff);box-shadow:0 0 14px rgba(var(--c2-rgb),.6)}
.bz-bars i.on{background:rgba(var(--c2-rgb),1)}
.bz-avg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
.bz-avg path{fill:none;stroke:rgba(var(--a-rgb),1);stroke-width:1.5;vector-effect:non-scaling-stroke;stroke-dasharray:2000;stroke-dashoffset:2000;animation:bzdraw 1.8s .6s var(--ease) forwards}
.bz-x{grid-column:2;display:flex;justify-content:space-between;margin-top:8px;font:500 11.5px var(--bzf);color:var(--hp-dim)}
.bz-leg{display:flex;gap:16px;margin-top:10px;font:500 12px var(--bzf);color:var(--hp-dim)}
.bz-leg i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:6px;vertical-align:-1px;background:rgba(var(--c-rgb),.7)}
.bz-leg i.l{height:2px;border-radius:2px;background:rgba(var(--a-rgb),1);vertical-align:3px;width:14px}
.bz-tip{position:absolute;pointer-events:none;transform:translate(-50%,calc(-100% - 8px));white-space:nowrap;font:500 12.5px var(--bzf);color:var(--hp-dim);padding:6px 10px;background:var(--hp-plate);border:.5px solid var(--hp-line);border-radius:8px;opacity:0;transition:opacity .15s}
.bz-tip b{font:600 14px var(--bzf);color:var(--hp-hi);margin-right:6px}
.bz-area:hover .bz-tip{opacity:1}
.bz-ord{grid-area:ord;display:flex;flex-direction:column;min-height:0}
.bz-list{list-style:none;margin:0;padding:0;overflow:auto;scrollbar-width:none;flex:1;min-height:0}
.bz-list::-webkit-scrollbar{display:none}
.bz-list li{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:2px 14px;align-items:baseline;padding:8px 0;border-bottom:.5px solid rgba(var(--c-rgb),.18);animation:bzin .6s var(--ease) both;animation-delay:calc(var(--i)*.07s)}
.bz-list li:last-child{border-bottom:0}
.bz-list li.nob{grid-template-columns:minmax(0,1fr) auto}.bz-list li.nob b{display:none}
.bz-list li b{font:600 15px var(--bzf);color:var(--hp-hi);min-width:62px}
.bz-list li span{font:400 14.5px/1.35 var(--bzf);color:var(--hp-ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bz-list li span small{display:block;font:500 12.5px var(--bzf);color:var(--hp-dim)}
.bz-list li em{font:500 12.5px var(--bzf);font-style:normal;color:var(--hp-dim);white-space:nowrap}
.bz-list li.new{background:linear-gradient(90deg,rgba(var(--c-rgb),.28),transparent);animation:bzin .6s var(--ease) both,bzflash 1.2s 3}
.bz-list li.late em{color:#ff8a8a;font-weight:600}.bz-list li.soon em{color:#ffc46b}
.bz-empty{display:flex;align-items:center;gap:10px;padding:12px 0;font:400 15px var(--bzf);color:var(--hp-ink)}
.bz-note{padding:12px 0;font:400 15px/1.45 var(--bzf);color:var(--hp-dim)}
.bz-empty::before{content:"";width:8px;height:8px;border-radius:50%;background:#5fe3a1;box-shadow:0 0 10px #5fe3a1;flex:none}
.bz-sum{display:flex;flex-wrap:wrap;gap:6px 26px;margin:-4px 0 8px;font:500 12.5px var(--bzf);color:var(--hp-dim)}
.bz-sum b{font:400 22px var(--bzf);color:var(--hp-hi);margin-right:6px}.bz-sum .od b{color:#ff8a8a}
.bz-owe{grid-area:owe;display:flex;flex-direction:column;min-height:0}
.bz-bill{grid-area:bill;display:flex;flex-direction:column;min-height:0}
.bz.fx-sales .bz-rev,.bz.fx-orders .bz-ord,.bz.fx-invoices .bz-owe,.bz.fx-bills .bz-bill{animation:bzfocus 1.4s .9s 2}
.bz-err{grid-column:1/-1;font:500 12.5px var(--bzf);color:rgba(var(--a-rgb),1)}
.bz.narrow{display:flex;flex-direction:column;gap:30px;padding:6px 18px 110px}
.bz.narrow>*{flex:none}
.bz.narrow .bz-hd b{font-size:22px}
.bz.narrow .bz-k{grid-template-columns:1fr 1fr;row-gap:20px}
.bz.narrow .bz-kpi{padding:0 0 0 14px;border-left:.5px solid rgba(var(--c-rgb),.35)}
.bz.narrow .bz-kpi:first-child{padding-left:14px;border-left:.5px solid rgba(var(--c-rgb),.35)}
.bz.narrow .bz-kpi b{font-size:30px;font-weight:400}
.bz.narrow .bz-plot{height:220px;flex:none;grid-template-columns:44px 1fr}
.bz.narrow .bz-bars{gap:2px}
.bz.narrow .bz-list li{grid-template-columns:auto minmax(0,1fr)}.bz.narrow .bz-list li em{grid-column:2}.bz.narrow .bz-list li.nob em{grid-column:1}
@keyframes bzin{from{opacity:0;transform:translateY(10px);filter:blur(6px)}to{opacity:1;transform:none;filter:none}}
@keyframes bzpulse{50%{opacity:.35}}
@keyframes bzgrow{to{transform:scaleY(1)}}
@keyframes bzdraw{to{stroke-dashoffset:0}}
@keyframes bzflash{50%{background:rgba(var(--c-rgb),.45)}}
@keyframes bzfocus{50%{filter:brightness(1.6) drop-shadow(0 0 12px rgba(var(--c-rgb),.8))}}
@media(prefers-reduced-motion:reduce){.bz *{animation-duration:.01s!important;animation-iteration-count:1!important}}`;
  document.head.append(css);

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
  // Same shape as the server's data, for GitHub Pages or before a token is set.
  function demo() {
    const now = Date.now(), days = [...Array(30)].map((_, i) => new Date(now - (29 - i) * 864e5).toLocaleDateString('en-CA'));
    let s = [...days.at(-1)].reduce((h, c) => h * 31 + c.charCodeAt(0) >>> 0, 7); const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const cities = ['London', 'Leeds', 'Bristol', 'Manchester', 'Brighton', 'Oxford', 'Edinburgh', 'Norwich'];
    const items = ['Oak driveway gate', 'Steel swing gate', 'Sliding steel gate', 'Pedestrian gate', 'Gate automation kit'];
    const sd = days.map((d, i) => ({ d, v: Math.round((1.2 + r() * 3) * (900 + r() * 1500) * (1 + i / 60)) }));
    const recent = [...Array(8)].map((_, i) => ({ name: '#' + (2190 - i), at: new Date(now - (i * 5 + r() * 4) * 3600e3).toISOString(), total: Math.round(500 + r() * 3500), item: items[Math.floor(r() * items.length)], city: cities[Math.floor(r() * cities.length)] }));
    const last30 = sd.reduce((a, x) => a + x.v, 0);
    const inv = [['INV-1042', 'Hartley Estates', 4820, 41], ['INV-1051', 'Greenway Builders', 2150, 18], ['INV-1057', 'M. Okafor', 1380, 6], ['INV-1060', 'Brookside Farm', 3960, -4]].map(([ref, who, amount, late]) => ({ ref, who, amount, currency: 'GBP', daysOverdue: late }));
    const od = inv.filter(x => x.daysOverdue > 0);
    const src = 'Demo data: connect the Jarvis server and your accounts';
    return {
      updated: new Date(now).toISOString(), demo: true, errors: [],
      invoiceEmails: [{ from: 'SheCounts Accountancy', subject: 'Invoice INV-0017 is due', date: new Date(now - 2 * 864e5).toISOString() }],
      sales: { demo: true, source: src, currency: 'GBP', today: sd.at(-1).v, todayOrders: 2, avgDay: Math.round(last30 / 30), last30, prev30: Math.round(last30 * .88), delta: 13.6, orders30: 61, aov: Math.round(last30 / 61), daily: sd, recent },
      invoices: { demo: true, source: src, items: inv, count: inv.length, total: inv.reduce((a, x) => a + x.amount, 0), overdueCount: od.length, overdueTotal: od.reduce((a, x) => a + x.amount, 0) },
    };
  }
  // the server may still send Bylo fields or miss some; never let that break the panel
  function norm(d) {
    d = d || {}; const noInv = !d.invoices || d.invoices.unavailable; const s = d.sales = d.sales || { unavailable: true }, i = d.invoices = d.invoices || {}; i.none = noInv;
    s.daily = Array.isArray(s.daily) ? s.daily : []; s.recent = Array.isArray(s.recent) ? s.recent : [];
    i.items = (Array.isArray(i.items) ? i.items : []).filter(x => !/bylo/i.test(x.source || ''));
    i.count = i.items.length; i.total = i.items.reduce((a, x) => a + (+x.amount || 0), 0);
    const od = i.items.filter(x => x.daysOverdue > 0); i.overdueCount = od.length; i.overdueTotal = od.reduce((a, x) => a + (+x.amount || 0), 0);
    d.invoiceEmails = Array.isArray(d.invoiceEmails) ? d.invoiceEmails : [];
    d.errors = (d.errors || []).filter(e => !/bylo|supabase|signup/i.test(e));
    return d;
  }

  /* ---------- pieces ---------- */
  function kpis(d) {
    const s = d.sales, i = d.invoices, c = s.currency || 'GBP';
    const k = [
      { label: 'Sales today', val: s.today, sub: `${int(s.todayOrders)} order${s.todayOrders === 1 ? '' : 's'} · usually ${money(s.avgDay, c, true)}` },
      { label: 'Last 30 days', val: s.last30, sub: `vs ${money(s.prev30, c, true)} before` + delta(s.delta) },
      { label: 'Average order', val: s.aov, sub: `${int(s.orders30)} orders in 30 days` },
      { label: 'Owed to us', val: i.total, sub: i.none ? 'Invoicing not connected' : i.count ? `${i.count} open${i.overdueCount ? ` · <span class="od">${i.overdueCount} overdue</span>` : ''}` : 'Nothing outstanding', warn: i.overdueCount > 0 },
    ];
    if (s.unavailable) k.slice(0, 3).forEach(x => { x.sub = 'Shopify not answering'; x.val = null });
    if (i.none) k[3].val = null;
    return k.map((x, n) => `<div class="bz-kpi${x.warn ? ' warn' : ''}" style="--i:${n}"><small>${x.label}</small>${x.val == null ? '<b class="na">—</b>' : `<b data-to="${+x.val || 0}" data-k="${n}">${money(0, c)}</b>`}<em>${x.sub}</em></div>`).join('');
  }

  // Daily revenue as bars with a 7-day average line on top, and a readable £ scale.
  function chart(host, s) {
    const c = s.currency || 'GBP', pts = s.daily.map(x => +x.v || 0), n = pts.length;
    if (s.unavailable) { host.innerHTML = `<div class="bz-note">Shopify isn't answering right now${s.error ? ': ' + esc(String(s.error).slice(0, 120)) : ''}. I'll keep trying.</div>`; return }
    if (n < 2) { host.innerHTML = '<div class="bz-empty">No sales history yet.</div>'; return }
    const avg = pts.map((_, i) => { const w = pts.slice(Math.max(0, i - 6), i + 1); return w.reduce((a, v) => a + v, 0) / w.length });
    const { step, top } = nice(Math.max(...pts, 1)), ticks = [...Array(Math.round(top / step) + 1)].map((_, k) => k * step);
    const Y = v => 100 - v / top * 100, X = i => (i + .5) / n * 100;
    const line = avg.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(2)},${Y(v).toFixed(2)}`).join('');
    const marks = [0, Math.round(n / 3), Math.round(2 * n / 3)];
    host.innerHTML = `<div class="bz-plot"><div class="bz-y">${ticks.map(t => `<span style="top:${Y(t)}%">${money(t, c, true)}</span>`).join('')}</div>
      <div class="bz-area">${ticks.map(t => `<div class="gl${t ? '' : ' z'}" style="top:${Y(t)}%"></div>`).join('')}
        <div class="bz-bars">${pts.map((v, i) => `<i style="--i:${i};--h:${Math.max(.6, v / top * 100)}%"${i === n - 1 ? ' class="today"' : ''}></i>`).join('')}</div>
        <svg class="bz-avg" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="${line}"/></svg><div class="bz-tip"></div></div>
      <div class="bz-x">${marks.map(i => `<span>${dshort(s.daily[i].d)}</span>`).join('')}<span>Today</span></div></div>
      <div class="bz-leg"><span><i></i>Daily sales</span><span><i class="l"></i>7-day average</span></div>`;
    const area = host.querySelector('.bz-area'), tip = area.querySelector('.bz-tip'), bars = [...area.querySelectorAll('.bz-bars i')];
    area.onpointermove = e => {
      const r = area.getBoundingClientRect(), i = Math.max(0, Math.min(n - 1, Math.floor((e.clientX - r.left) / r.width * n)));
      bars.forEach((b, k) => b.classList.toggle('on', k === i));
      tip.style.left = X(i) + '%'; tip.style.top = Y(pts[i]) + '%'; tip.innerHTML = `<b>${money(pts[i], c)}</b>${dshort(s.daily[i].d)}`;
    };
    area.onpointerleave = () => bars.forEach(b => b.classList.remove('on'));
  }

  function orders(host, d, fresh) {
    const s = d.sales, c = s.currency || 'GBP';
    const rows = s.recent.slice(0, 4).map((o, i) => `<li style="--i:${i}" class="${fresh.has(o.name) ? 'new' : ''}"><b>${money(o.total, c)}</b><span>${esc(o.item || o.name || 'Order')}<small>${[o.name, o.city].filter(Boolean).map(esc).join(' · ')}</small></span><em>${ago(o.at)}</em></li>`).join('');
    host.innerHTML = `<h3>Recent orders ${tag(s, 'Shopify')}</h3><ul class="bz-list">${rows || (s.unavailable ? '<div class="bz-note">Waiting for Shopify.</div>' : '<div class="bz-empty">No orders yet.</div>')}</ul>`;
  }

  function owed(host, inv, c) {
    const when = x => x.daysOverdue == null ? (x.due ? 'due ' + new Date(x.due).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '') : x.daysOverdue > 0 ? `${x.daysOverdue} days late` : x.daysOverdue === 0 ? 'due today' : `due in ${-x.daysOverdue} days`;
    const rows = inv.items.slice(0, 6).map((x, i) => `<li style="--i:${i}" class="${x.daysOverdue > 0 ? 'late' : x.daysOverdue > -7 ? 'soon' : ''}"><b>${money(x.amount, x.currency || c)}</b><span>${esc(x.who || 'Customer')}<small>${esc(x.ref || '')}</small></span><em>${when(x)}</em></li>`).join('');
    if (inv.none) { host.innerHTML = `<h3>Owed to Steel and Sap</h3><div class="bz-note">No invoicing account connected yet, so I can't see who owes you.</div>`; return }
    host.innerHTML = `<h3>Owed to Steel and Sap ${tag(inv)}</h3>${inv.count ? `<div class="bz-sum"><span><b>${money(inv.total, c)}</b>outstanding</span>${inv.overdueCount ? `<span class="od"><b>${money(inv.overdueTotal, c)}</b>overdue</span>` : ''}</div><ul class="bz-list">${rows}</ul>` : '<div class="bz-empty">Nobody owes you anything right now.</div>'}`;
  }

  // Bills we have to pay, spotted in Gmail (subjects only). Amounts are read from the subject when it has one.
  const amountIn = t => { const m = String(t).match(/([£$€])\s?(\d[\d,]*(?:\.\d\d)?)/); return m ? m[1] + m[2] : '' };
  const billAmt = e => +e.amount > 0 ? money(e.amount, e.currency || 'GBP') : amountIn(e.subject);
  function bills(host, emails) {
    const rows = emails.slice(0, 5).map((e, i) => { const a = billAmt(e); return `<li style="--i:${i}" class="${a ? '' : 'nob'}${e.overdue ? ' late' : ''}"><b>${esc(a)}</b><span>${esc(e.from || 'Unknown sender')}<small>${esc(e.subject || '')}</small></span><em>${e.overdue ? 'overdue' : e.due ? 'due ' + esc(e.due) : e.date ? ago(e.date) : ''}</em></li>` }).join('');
    host.innerHTML = `<h3>Bills to pay <span class="r">from your inbox</span></h3>${rows ? `<ul class="bz-list">${rows}</ul>` : '<div class="bz-empty">No bills waiting in your inbox.</div>'}`;
  }

  // Numbers count up from where they were, so a refresh feels alive instead of jumping.
  function animateNumbers(root, prevVals, f) {
    root.querySelectorAll('b[data-to]').forEach(el => {
      const to = +el.dataset.to, key = el.dataset.k, from = prevVals[key] ?? 0, t0 = performance.now();
      prevVals[key] = to;
      const step = now => { const k = Math.min(1, (now - t0) / 1400), e = 1 - Math.pow(1 - k, 3); el.textContent = f(from + (to - from) * e); if (k < 1 && el.isConnected) requestAnimationFrame(step) };
      requestAnimationFrame(step);
    });
  }

  /* ---------- the panel ---------- */
  UI.registerPanel('business', async (b, spec, h) => {
    b.innerHTML = `<div class="bz${spec.focus && spec.focus !== 'all' ? ' fx-' + esc(spec.focus) : ''}"><div class="bz-hd hp-own-title"></div><div class="bz-k"></div><div class="bz-rev"></div><div class="bz-ord"></div><div class="bz-owe"></div><div class="bz-bill"></div></div>`;
    const root = b.firstChild, $ = s => root.querySelector(s);
    const prevVals = {}, seen = new Set();
    let first = true, timer;
    const fit = () => root.classList.toggle('narrow', root.clientWidth < 760);
    const ro = new ResizeObserver(fit); ro.observe(root); fit();

    function render(raw) {
      const d = norm(raw), c = d.sales.currency || 'GBP';
      const fresh = new Set(first ? [] : d.sales.recent.filter(o => !seen.has(o.name)).map(o => o.name));
      d.sales.recent.forEach(o => seen.add(o.name));
      const t = d.updated ? new Date(d.updated).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '';
      $('.bz-hd').innerHTML = `<b>Steel and Sap</b><span class="st"><i class="${d.demo ? 'demo' : ''}"></i>${d.demo ? 'Demo figures' : 'Live'}${t ? ' · updated ' + t : ''}</span>`;
      $('.bz-k').innerHTML = kpis(d);
      $('.bz-rev').innerHTML = `<h3>Revenue · last 30 days ${tag(d.sales, 'Shopify')}</h3><div style="flex:1;display:flex;flex-direction:column;min-height:0"></div>`;
      chart($('.bz-rev > div'), d.sales);
      orders($('.bz-ord'), d, fresh);
      root.classList.toggle('noinv', !!d.invoices.none);
      owed($('.bz-owe'), d.invoices, c);
      bills($('.bz-bill'), d.invoiceEmails);
      root.querySelector('.bz-err')?.remove();
      if (d.errors.length) root.insertAdjacentHTML('beforeend', `<div class="bz-err">${d.errors.map(esc).join(' · ')}</div>`);
      animateNumbers(root, prevVals, v => money(v, c, true));
      if (fresh.size) {
        const o = d.sales.recent.find(x => fresh.has(x.name));
        J.sfx?.open?.();
        UI.caption?.(`New order ${o.name} · ${money(o.total, c)}${o.city ? ' from ' + o.city : ''}`);
      }
      first = false;
    }

    render(spec.data || await fetchData());
    // on a phone the dashboard scrolls: bring the part that was asked about into view (voice-only, nobody scrolls)
    const sec = { sales: '.bz-rev', orders: '.bz-ord', invoices: '.bz-owe', bills: '.bz-bill' }[spec.focus];
    if (sec && root.classList.contains('narrow')) setTimeout(() => { const el = $(sec); if (el) root.scrollTo({ top: el.offsetTop - 8, behavior: 'smooth' }) }, 700);
    const tick = async () => { if (!root.isConnected) return; try { render(await fetchData()) } catch (e) { console.error(e) } timer = setTimeout(tick, REFRESH) };
    timer = setTimeout(tick, REFRESH);
    h.cleanup.push(() => { clearTimeout(timer); ro.disconnect() });
    h.refresh = async () => render(await fetchData(true));
  }, { safe: true });

  /* ---------- voice ---------- */
  function spoken(raw) {
    const d = norm(raw), s = d.sales, i = d.invoices, c = s.currency || 'GBP';
    if (s.unavailable) return `Shopify isn't answering right now, so I can't see today's sales.${d.invoiceEmails.length ? ` You have ${d.invoiceEmails.length} bill${d.invoiceEmails.length === 1 ? '' : 's'} to pay in your inbox.` : ''}`;
    return `${money(s.today, c)} in sales today, ${money(s.last30, c)} over the last 30 days${s.delta != null ? `, ${s.delta >= 0 ? 'up' : 'down'} ${Math.round(Math.abs(s.delta))} percent` : ''}. ${i.overdueCount ? `${i.overdueCount} invoice${i.overdueCount === 1 ? ' is' : 's are'} overdue, ${money(i.overdueTotal, c)} in total.` : i.none ? '' : i.count ? `${money(i.total, c)} is owed to you, nothing overdue.` : 'Nobody owes you anything.'}${d.invoiceEmails.length ? ` There ${d.invoiceEmails.length === 1 ? 'is one bill' : `are ${d.invoiceEmails.length} bills`} to pay in your inbox.` : ''}${d.demo ? ' These are demo figures until your accounts are connected.' : ''}`;
  }
  async function open(focus = 'all') {
    const d = norm(await fetchData(true)), c = d.sales.currency || 'GBP';
    const existing = UI.get?.('business');
    if (existing) existing.update({ data: d, focus }); else UI.show({ type: 'business', id: 'business', title: 'Steel and Sap', kind: 'business', size: 'max', focus, data: d });
    const i = d.invoices, e = d.invoiceEmails;
    J.say(focus === 'invoices' ? (i.overdueCount ? `${i.overdueCount} overdue, ${money(i.overdueTotal, c)}. The oldest is ${i.items.slice().sort((a, b) => (b.daysOverdue || 0) - (a.daysOverdue || 0))[0].who}.` : i.none ? "I can't see your invoices yet: no invoicing account is connected." : i.count ? `${money(i.total, c)} outstanding, none of it overdue.` : 'Nobody owes you anything right now.')
      : focus === 'bills' ? (e.length ? `${e.length} bill${e.length === 1 ? '' : 's'} in your inbox${e.some(x => x.overdue) ? ', ' + e.filter(x => x.overdue).length + ' overdue' : ''}. The latest is from ${e[0].from}${+e[0].amount > 0 ? ', ' + money(e[0].amount, e[0].currency || 'GBP') : ''}${e[0].due ? ', due ' + e[0].due : ''}.` : 'No bills waiting in your inbox.')
      : focus === 'orders' ? (d.sales.recent.length ? `${d.sales.todayOrders || 0} order${d.sales.todayOrders === 1 ? '' : 's'} today. The latest is ${money(d.sales.recent[0].total, c)}${d.sales.recent[0].city ? ' from ' + d.sales.recent[0].city : ''}, ${ago(d.sales.recent[0].at)}.` : 'No orders yet.')
      : spoken(d));
  }
  window.JarvisBusiness = { open, fetchData, spoken };

  J.addIntent(/^(?:show (?:me )?|open |pull up )?(?:the |my )?(?:business|biz|company|steel and sap)(?: dashboard| hologram| numbers| stats)?$|^how(?:'s| is| are)(?: the)? (?:business(?:es)?|steel and sap)(?: doing)?\??$|^(?:show (?:me )?|open )?(?:the |my )?(?:business |sales )?dashboard$/i, () => open('all'));
  J.addIntent(/^(?:show (?:me )?|how are |what are )?(?:the |my |our )?(?:sales|revenue|shopify sales|steel and sap sales)(?: today| this month| looking| doing)?\??$/i, () => open('sales'));
  J.addIntent(/^any (?:new )?orders(?: today)?\??$|^(?:show (?:me )?)?(?:the |my |our )?(?:latest |recent |new )?orders\??$/i, () => open('orders'));
  J.addIntent(/^(?:show (?:me )?)?(?:the |my |our )?(?:unpaid|overdue|outstanding) invoices\??$|^who owes (?:me|us)(?: money)?\??$/i, () => open('invoices'));
  J.addIntent(/^(?:what |which |any )?bills?(?: are| do i have)?(?: to pay| due| waiting)?\??$|^what do (?:i|we) owe\??$/i, () => open('bills'));
  J.addTry?.("How's business?");
})();
