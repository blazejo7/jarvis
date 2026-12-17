// Fixtures run inside the page: use window.JarvisUI / window.J. Keep data realistic (long names, Thai text).
const picks = { type: 'places', id: 'places', kind: 'places', title: 'Eat around Warorot Market, Thursday morning', mode: 'picks', area: 'Warorot Market, Chiang Mai', what: 'breakfast near Warorot market',
  here: { lat: 18.7905, lon: 98.9985 }, center: { lat: 18.7905, lon: 98.9985 },
  places: [
    { n: 1, name: 'Warorot Market (Kad Luang) khanom jeen stall, ground floor NW corner', tag: 'Northern noodles', price: '฿50', time: 'Thu 07:54, busiest 06:00-10:00', why: 'Fermented rice noodles in tomato pork broth; a local breakfast served from about 7am.', lat: 18.7899, lon: 99.0003, km: 0.2 },
    { n: 2, name: 'Khao Soi Lung Prakit (southern lane stalls)', tag: 'Khao soi stalls', price: '฿60', rating: '4.6', time: 'Breakfast hours, roughly 07:00-10:00', why: "A reliable bowl of Chiang Mai's curry noodle soup on the lane between Warorot and Chang Moi Road.", lat: 18.7884, lon: 98.9990, km: 0.3 },
    { n: 3, name: 'Damrong Sai Ua (Dam Rong stall)', tag: 'Northern sausage', price: '฿', time: 'Thu morning, market hours', why: 'Famous charcoal-grilled Chiang Mai sausage and crispy pork belly; expect a queue.', lat: 18.7912, lon: 99.0012, km: 0.25 },
    { n: 4, name: "Patongo Ko Neng (Uncle Neng's Pa Thong Ko)", tag: 'Thai donut breakfast', price: '฿', time: 'Thu morning, market hours', why: 'Fried Thai donuts, a traditional market breakfast; grab one with warm soy milk from a nearby bakery.', lat: 18.7876, lon: 99.0021, km: 0.45 },
    { n: 5, name: 'Mai Restaurant & Bar (Meliá Chiang Mai)', tag: 'Sit-down Northern Thai', price: '฿฿฿', rating: '4.5', why: 'Air-conditioned, calm, a proper sit-down Northern Thai breakfast by the river.', lat: 18.7845, lon: 99.0015, km: 0.7 },
  ] };
export default [
  { name: 'places', run: new Function(`window.JarvisUI.open(${JSON.stringify(picks)})`), wait: 4500 },
  { name: 'places-loading', run: new Function(`window.JarvisUI.open(${JSON.stringify({ ...picks, loading: true, places: [] })})`) },
  { name: 'places-crimson', theme: 'redglass', run: new Function(`window.JarvisUI.open(${JSON.stringify(picks)})`), wait: 4500 },
  { name: 'route', run: new Function(`window.JarvisUI.open(${JSON.stringify({ type: 'route', id: 'route', kind: 'route', title: 'To Wat Phra Singh', from: { lat: 18.7905, lon: 98.9985 }, to: { lat: 18.7884, lon: 98.9817, name: 'Wat Phra Singh', address: 'Samlarn Rd' }, walk: { min: 24, km: 1.9, path: [[18.7905, 98.9985], [18.7895, 98.99], [18.7884, 98.9817]] }, drive: { min: 9, km: 2.6, path: [] }, rides: [{ name: 'Grab', url: 'https://grab.com' }, { name: 'Bolt', url: 'https://bolt.eu' }] })})`), wait: 4500 },
  { name: 'map', run: () => window.J?.showMap ? window.J.showMap('Chiang Mai') : null, wait: 5000 },
];
