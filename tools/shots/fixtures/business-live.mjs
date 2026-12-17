// Business panel with the server's real shapes (PR 59): no invoice source, bills from Gmail, Shopify down.
const days = n => [...Array(n)].map((_, i) => new Date(Date.now() - (n - 1 - i) * 864e5).toLocaleDateString('en-CA'));
const sales = { currency: 'GBP', today: 1267, todayOrders: 4, avgDay: 1454, last30: 43600, prev30: 64300, delta: -32.2, orders30: 202, aov: 216,
  daily: days(30).map((d, i) => ({ d, v: Math.round(900 + 900 * Math.abs(Math.sin(i * 1.7)) + (i % 7 === 3 ? 2500 : 0)) })),
  recent: [['#5512', 'Cottage Garden Gate', 'Malton', 156, .4], ['#5511', 'Tongue & Groove Garden Gate', 'Whitstable', 340, 3], ['#5510', 'Tongue & Groove Gate, 6ft', 'Okehampton', 234, 15], ['#5509', 'Metal side gate', 'Westerham', 410, 26]].map(([name, item, city, total, h]) => ({ name, item, city, total, at: new Date(Date.now() - h * 3600e3).toISOString() })) };
const emails = [
  { from: 'SheCounts Accountancy', subject: 'December Invoice INV-0022 for Steel and Sap Limited', amount: 739.48, currency: 'GBP', due: '24 December', date: new Date(Date.now() - 864e5).toISOString() },
  { from: 'SheCounts Accountancy', subject: 'Invoice #INV-0017 is due', amount: 420, currency: 'GBP', overdue: true, date: new Date(Date.now() - 9 * 864e5).toISOString() },
  { from: 'CKJ Team', subject: 'Invoice #INV-0321 from CKJCNC Ltd is due', date: new Date(Date.now() - 3 * 864e5).toISOString() },
];
const live = { updated: new Date().toISOString(), sales, signups: null, invoices: null, invoiceEmails: emails, errors: [] };
const down = { ...live, sales: { unavailable: true, source: 'Shopify', error: 'too slow to answer', currency: 'GBP' } };
const open = d => new Function(`window.JarvisUI.open({type:'business',id:'business',title:'Steel and Sap',kind:'business',size:'max',data:${JSON.stringify(d)}})`);
export default [
  { name: 'bizlive', run: open(live), wait: 4500 },
  { name: 'bizdown', run: open(down), wait: 4000 },
];
