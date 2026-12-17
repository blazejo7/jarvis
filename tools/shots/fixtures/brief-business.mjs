// Fixtures for skills/brief.js, skills/business.js and skills/initiative.js. Each run is self-contained (runs in the page).
function briefData(opts) {
  const at = new Date(); at.setHours(8, 12, 0, 0);
  const T = (h, m) => { const d = new Date(at); d.setHours(h, m, 0, 0); return d.getTime() };
  const hours = []; for (let k = 0; k < 15; k++) { const h = 8 + k; hours.push({ t: String(h % 24).padStart(2, '0') + ':00', temp: Math.round(6 + 5 * Math.sin((k - 2) / 4) + (k > 9 ? -2 : 0)), pop: k >= 6 && k <= 10 ? 55 + k * 3 : k * 2, code: k >= 6 && k <= 10 ? 61 : 3 }) }
  const days = []; for (let k = 6; k >= 0; k--) { const d = new Date(at.getTime() - k * 864e5); days.push({ day: d.toLocaleDateString('en-CA'), n: [4, 7, 3, 9, 6, 11, 5][6 - k] }) }
  const B = {
    id: 'fx' + Math.random(), at: at.getTime(), greeting: 'Good morning', date: 'Thursday 17 December',
    weather: { place: 'London', temp: 7, feels: 4, code: 3, isDay: true, desc: 'overcast', wind: 19, hi: 11, lo: 3, rain: 70, sunrise: '08:01', sunset: '15:52', rainFrom: '14:00', hourly: hours },
    inbox: { connected: true, unread: 23, urgent: 2, accounts: [{ label: 'szymon@steelandsap.co.uk', unread: 14 }, { label: 'Personal Gmail', unread: 7 }, { label: 'Bylo support', unread: 2 }],
      top: [
        { from: 'Hartley Estates', subject: 'Re: Driveway gate install date, can we move to Monday?', urgent: true, account: 'szymon@steelandsap.co.uk' },
        { from: 'HMRC', subject: 'Your VAT return for the period ending 30 November is due', urgent: true, account: 'Personal Gmail' },
        { from: 'Shopify', subject: 'Order #2191 placed by Rebecca Lane: Oak driveway gate', account: 'szymon@steelandsap.co.uk' },
        { from: 'Greenway Builders', subject: 'Quote request: three pedestrian gates for a new-build site in Leeds', account: 'szymon@steelandsap.co.uk' },
        { from: 'Bylo', subject: 'Weekly digest: 61 new signups', account: 'Bylo support' },
      ] },
    day: { calendar: true, items: [
      { kind: 'alarm', title: 'Wake up', time: '07:00', start: T(7, 0) },
      { kind: 'event', title: 'Site visit: Hartley Estates gate survey', time: '09:30', start: T(9, 30), end: T(11, 0), location: 'Richmond' },
      { kind: 'event', title: 'Call with powder-coat supplier', time: '12:00', start: T(12, 0), end: T(12, 30) },
      { kind: 'reminder', title: 'Chase INV-1042 payment', time: '14:00', start: T(14, 0) },
      { kind: 'event', title: 'Workshop: weld sliding gate frames', time: '15:00', start: T(15, 0), end: T(17, 30), location: 'Workshop' },
      { kind: 'event', title: 'Dinner with Anna', time: '19:30', start: T(19, 30), end: T(21, 30), location: 'Dishoom Shoreditch' },
    ], tasks: [
      { title: 'Send Kensal Lofts the revised drawings', overdue: true, area: 'Steel and Sap' },
      { title: 'File VAT return', area: 'Admin' },
      { title: 'Order 40 m of 50x50 box section', area: 'Workshop' },
    ] },
    orders: { connected: true, stores: [{ label: 'Steel and Sap', currency: 'GBP', new: 5, revenue: 8640, unfulfilled: 3, days,
      recent: [{ name: '#2191', item: 'Oak driveway gate, 3.6 m', status: 'unfulfilled', total: 3420 }, { name: '#2190', item: 'Gate automation kit', status: 'paid', total: 890 }, { name: '#2189', item: 'Steel pedestrian gate', status: 'unfulfilled', total: 1240 }] }] },
    news: [
      { section: 'Business', title: 'Bank of England holds rates at 4% as inflation eases - BBC', source: 'BBC News', url: 'https://bbc.co.uk' },
      { section: 'World', title: 'EU leaders agree new steel tariff framework at Brussels summit - Reuters', source: 'Reuters', url: 'https://reuters.com' },
      { section: 'Tech', title: 'Shopify rolls out AI order routing for small merchants - The Verge', source: 'The Verge', url: 'https://theverge.com' },
      { section: 'UK', title: 'Storm Darragh warning: heavy rain across southern England this afternoon', source: 'The Guardian', url: 'https://theguardian.com' },
      { section: 'Business', title: 'UK construction output rises for third month in a row', source: 'Financial Times', url: 'https://ft.com' },
    ],
    focus: 'Priority today: get the Hartley Estates survey done and chase the £4,820 overdue invoice.',
  };
  if (opts && opts.offline) { B.inbox = { connected: false, hint: 'Add your Jarvis token in settings to see email.' }; B.orders = { connected: false, hint: 'Add your Jarvis token in settings to see orders.' }; B.news = []; B.day = { calendar: false, items: [], tasks: [] }; B.focus = '' }
  return B;
}
const openBrief = (opts, hl) => new Function(`const B=(${briefData})(${JSON.stringify(opts || {})});const h=window.JarvisUI.open({type:'brief',id:'brief',kind:'brief',title:'MORNING BRIEF',size:'max',brief:B});${hl ? `setTimeout(()=>h&&h.brief&&h.brief.highlight(${JSON.stringify(hl)}),1800)` : ''}`);

function bizData() {
  const now = Date.now(), days = [...Array(30)].map((_, i) => new Date(now - (29 - i) * 864e5).toLocaleDateString('en-CA'));
  let s = 11; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const cities = [['London', 51.51, -0.13], ['Leeds', 53.8, -1.55], ['Bristol', 51.45, -2.59], ['Manchester', 53.48, -2.24], ['Brighton', 50.82, -0.14], ['Oxford', 51.75, -1.26], ['Edinburgh', 55.95, -3.19], ['Norwich', 52.63, 1.3]];
  const items = ['Oak driveway gate, 3.6 m', 'Steel swing gate', 'Sliding steel gate', 'Pedestrian gate', 'Gate automation kit'];
  const sd = days.map((d, i) => ({ d, v: Math.round((1.2 + r() * 3) * (900 + r() * 1500) * (1 + i / 60)) }));
  const recent = [...Array(12)].map((_, i) => { const c = cities[i % cities.length]; return { name: '#' + (2191 - i), at: new Date(now - (i * 9 + 1) * 3600e3).toISOString(), total: Math.round(500 + r() * 3500), item: items[i % items.length], city: c[0], lat: c[1], lon: c[2] } });
  const sg = days.map((d, i) => ({ d, v: Math.round(4 + i / 8 + r() * 9) }));
  const last30 = sd.reduce((a, x) => a + x.v, 0), week = sg.slice(-7).reduce((a, x) => a + x.v, 0), lw = sg.slice(-14, -7).reduce((a, x) => a + x.v, 0);
  const inv = [['INV-1042', 'Hartley Estates', 4820, 41], ['INV-1051', 'Greenway Builders Ltd', 2150, 18], ['INV-1057', 'M. Okafor', 1380, 6], ['INV-1060', 'Brookside Farm', 3960, -4], ['INV-1063', 'Kensal Lofts Development Partnership', 6200, -12]].map(([ref, who, amount, late]) => ({ ref, who, amount, currency: 'GBP', daysOverdue: late }));
  const od = inv.filter(x => x.daysOverdue > 0);
  return { updated: new Date(now).toISOString(), hq: [51.507, -0.128], demo: false, errors: [], invoiceEmails: [{ subject: 'Re: INV-1042 payment reminder', from: 'Hartley Estates' }],
    sales: { source: 'Shopify', currency: 'GBP', today: 4310, todayOrders: 3, avgDay: Math.round(last30 / 30), last30, prev30: Math.round(last30 * .88), delta: 13.6, orders30: 61, aov: Math.round(last30 / 61), daily: sd, prevDaily: sd.map(x => Math.round(x.v * (.7 + r() * .4))), recent },
    signups: { source: 'Supabase', total: 2214, today: sg.at(-1).v, week, lastWeek: lw, weekDelta: Math.round((week - lw) / lw * 1000) / 10, last30: sg.reduce((a, x) => a + x.v, 0), prev30: 250, daily: sg },
    invoices: { source: 'Xero', items: inv, count: inv.length, total: inv.reduce((a, x) => a + x.amount, 0), overdueCount: od.length, overdueTotal: od.reduce((a, x) => a + x.amount, 0) } };
}
const openBiz = focus => new Function(`window.JarvisUI.open({type:'business',id:'business',title:'Business',kind:'business',size:'max',focus:${JSON.stringify(focus || 'all')},data:(${bizData})()})`);

function alarmsPanel() {
  const now = Date.now(), mk = (id, time, repeat, label, inH) => ({ id, time, repeat, label, local: true, setAt: now - 6 * 3600e3, next: now + inH * 3600e3 });
  localStorage.setItem('jarvis.localAlarms', JSON.stringify([mk('a1', '06:30', 'weekdays', 'Gym before work', 7.5), mk('a2', '07:15', 'once', 'Hartley Estates site visit', 8.2), mk('a3', '09:00', 'weekends', '', 30)]));
  window.J.alarms.refresh().then(() => window.J.alarms.panel());
}

export default [
  { name: 'brief', run: openBrief(), wait: 6000 },
  { name: 'brief-reading', run: openBrief({}, 'inbox'), wait: 6000 },
  { name: 'brief-offline', run: openBrief({ offline: true }), wait: 5000 },
  { name: 'brief-redglass', theme: 'redglass', run: openBrief(), wait: 6000 },
  { name: 'business', run: openBiz(), wait: 5000 },
  { name: 'business-redglass', theme: 'redglass', run: openBiz('invoices'), wait: 5000 },
  { name: 'initiative-alarms', run: alarmsPanel, wait: 3500 },
  { name: 'initiative-card', run: () => window.J.alarms.card({ title: 'CHECK-IN', kind: 'question', at: Date.now(), text: 'Hartley Estates still owes £4,820 and the invoice is 41 days late. Shall I draft a firm but friendly reminder for you to approve?' }), wait: 6000 },
  { name: 'initiative-alarms-redglass', theme: 'redglass', run: alarmsPanel, wait: 3500 },
  { name: 'initiative-ring', run: () => window.J.alarms.ring({ id: 'fx', local: true, time: '06:30', label: 'Gym before work' }), wait: 2500 },
  { name: 'initiative-night', run: () => { localStorage.setItem('jarvis.localAlarms', JSON.stringify([{ id: 'a1', time: '06:30', repeat: 'weekdays', label: 'Gym', local: true, next: Date.now() + 7.5 * 3600e3 }])); window.J.alarms.refresh().then(() => window.J.alarms.nightstand()) }, wait: 2500 },
];
