// Memory hologram, smart home floor plan and the gate designer (Steel and Sap).
const ago = h => new Date(Date.now() - h * 36e5).toISOString();
const f = (text, h, source) => ({ text, at: ago(h), ...(source ? { source } : {}) });
const graph = {
  groups: ['Steel and Sap', 'Bylo', 'Personal'],
  nodes: [
    { id: 'me', name: 'Szymon', kind: 'preference', facts: [f('Prefers quotes rounded to the nearest £10', 300), f('Drinks flat whites, no sugar', 900, 'learned'), f('Usually in the workshop 7:30 to 16:00 on weekdays', 50)] },
    { id: 'priya', name: 'Priya Ramanathan', kind: 'person', group: 'Steel and Sap', aliases: ['Priya', 'the accountant'], mentions: 14, last: ago(5), facts: [f('Accountant for Steel and Sap since 2023', 4000), f('VAT return due 7 February; she needs the December invoices by the 20th', 30, 'learned'), f('Prefers email over phone, replies within a day', 600), f('Office in Altrincham, rings on Thursdays', 200)] },
    { id: 'dave', name: 'Dave Whitworth', kind: 'supplier', group: 'Steel and Sap', aliases: ['Dave'], mentions: 22, last: ago(20), facts: [f('Supplies 40×40 and 50×50 box section from Barnshaw Steel', 3000), f('Delivery Tuesdays and Fridays, minimum order £400', 400), f('Price went up 6% in November', 700, 'learned')] },
    { id: 'kowalski', name: 'Marek Kowalski', kind: 'staff', group: 'Steel and Sap', mentions: 9, last: ago(70), facts: [f('Lead fabricator, MIG and TIG certified', 5000), f('Off on holiday 23 Dec to 2 Jan', 90, 'learned')] },
    { id: 'hughes', name: 'Hannah & Rob Hughes', kind: 'customer', group: 'Steel and Sap', mentions: 6, last: ago(28), facts: [f('Want 3.6 m anthracite driveway gates with automation', 40, 'learned'), f('Live in Prestbury, narrow lane: install needs the small van', 45)] },
    { id: 'coatline', name: 'Coatline Powder Coating', kind: 'company', group: 'Steel and Sap', mentions: 11, last: ago(100), facts: [f('Powder coater in Trafford Park, 5 day turnaround', 3000), f('RAL 7016 anthracite in stock; other colours add a week', 800)] },
    { id: 'okafor', name: 'Chidi Okafor', kind: 'customer', group: 'Steel and Sap', mentions: 3, last: ago(400), facts: [f('Ordered a pedestrian gate with ball tops in October', 1500)] },
    { id: 'lena', name: 'Lena Fischer', kind: 'person', group: 'Bylo', mentions: 8, last: ago(10), facts: [f('Co-founder of Bylo, handles the product side', 6000), f('Investor call moved to Monday 10:00', 12, 'learned')] },
    { id: 'tom', name: 'Tom Ashworth', kind: 'staff', group: 'Bylo', mentions: 4, last: ago(200), facts: [f('Freelance iOS developer on Bylo, day rate £450', 2000)] },
    { id: 'mum', name: 'Mum', kind: 'family', group: 'Personal', aliases: ['Ewa'], mentions: 18, last: ago(3), facts: [f('Birthday 14 March', 8000), f('Flies back from Kraków on 22 December, lands Manchester 18:40', 6, 'learned')] },
    { id: 'kasia', name: 'Kasia', kind: 'family', group: 'Personal', mentions: 7, last: ago(150), facts: [f('Sister, lives in Leeds with her partner Ben', 8000)] },
    { id: 'jamie', name: 'Jamie Cartwright', kind: 'friend', group: 'Personal', mentions: 5, last: ago(48), facts: [f('Five-a-side on Wednesdays at 19:00, Powerleague Manchester Central', 900)] },
    { id: 'gym', name: 'The Foundry Gym', kind: 'place', group: 'Personal', mentions: 2, last: ago(600), facts: [f('Membership renews in January', 1000)] },
  ],
  links: [{ a: 'dave', b: 'kowalski' }, { a: 'hughes', b: 'coatline' }, { a: 'priya', b: 'lena' }, { a: 'mum', b: 'kasia' }],
};
const mem = (focus, extra = '') => new Function(`window.JarvisUI.open(${JSON.stringify({ type: 'memory', id: 'memory', kind: 'memory', title: 'Memory', size: 'focus', graph, focus })});${extra}`);
const gate = 'design a pair of 3.6 by 1.8 metre driveway gates with spear tops in anthracite with automation';
export default [
  { name: 'memory', run: mem(''), wait: 4000 },
  { name: 'memory-dossier', run: mem('priya'), wait: 4000 },
  { name: 'memory-world', run: mem('g:Steel and Sap'), wait: 4000 },
  { name: 'memory-red', theme: 'redglass', run: mem('dave'), wait: 4000 },
  { name: 'memory-spark', run: mem('', `setTimeout(()=>dispatchEvent(new CustomEvent('jarvis:learned',{detail:{items:[{id:'mum',name:'Mum'}]}})),2000)`), wait: 3000 },
  { name: 'memory-empty', run: () => window.JarvisUI.open({ type: 'memory', id: 'memory', kind: 'memory', title: 'Memory', size: 'focus' }), wait: 2500 },
  { name: 'home', run: () => window.J.home.show(), wait: 4500 },
  { name: 'home-room', run: () => window.J.home.show({ room: 'hallway' }), wait: 4500 },
  { name: 'home-red', theme: 'redglass', run: () => window.J.home.show(), wait: 4500 },
  { name: 'gate', run: new Function(`window.J.gate.design(${JSON.stringify(gate)})`), wait: 7000 },
  { name: 'gate-red', theme: 'redglass', run: new Function(`window.J.gate.design('design a 4 metre sliding gate with horizontal cedar slats in black')`), wait: 7000 },
];
