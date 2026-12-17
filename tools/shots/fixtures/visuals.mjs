// Visual panels: weather, stats, globe/map panels, earthquakes, lab tools and camera vision.
// Fixtures run inside the page. Server calls (api/lab/*) and the camera are stubbed so shots are repeatable.
const hours = ['16:00', '17:00', '18:00', '19:00', '20:00', '21:00', '22:00', '23:00', '00:00', '01:00', '02:00', '03:00', '04:00', '05:00', '06:00', '07:00', '08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00'];
const temps = [31, 30.6, 29.4, 27.8, 26.4, 25.3, 24.4, 23.6, 22.9, 22.1, 21.4, 20.8, 20.2, 19.8, 19.6, 20.4, 22.6, 24.9, 27.1, 28.8, 30.1, 31, 31.5, 31.3];
const wxCM = { type: 'weather', kind: 'wx', id: 'wx-chiang mai', title: 'ATMOSPHERICS · CHIANG MAI', place: 'Chiang Mai', temp: 30.8, feels: 32.4, humidity: 46, wind: 7.2, windDir: 40, code: 2, isDay: 1, desc: 'partly cloudy',
  hourly: hours.map((t, i) => ({ t, temp: temps[i], pop: i > 3 && i < 8 ? 15 : 0, code: 2 })),
  daily: [['Thu', 31.6, 18.9, 2], ['Fri', 31.1, 18.2, 1], ['Sat', 30.4, 17.6, 0], ['Sun', 29.8, 17.9, 3], ['Mon', 30.2, 18.4, 2], ['Tue', 31, 19.1, 61]].map(([day, max, min, code]) => ({ day, max, min, code })) };
const wxStorm = { ...wxCM, id: 'wx-bangkok', title: 'ATMOSPHERICS · BANGKOK', place: 'Bangkok', temp: 27.4, feels: 31.9, humidity: 88, wind: 31, windDir: 225, code: 95, isDay: 0, desc: 'thunderstorms',
  hourly: hours.map((t, i) => ({ t, temp: 27 - Math.sin(i / 4) * 2, pop: 40 + (i * 7) % 55, code: 95 })),
  daily: [['Thu', 32, 25, 95], ['Fri', 33, 25.4, 81], ['Sat', 33.2, 26, 63], ['Sun', 32.5, 25.1, 3], ['Mon', 33.1, 25.8, 80], ['Tue', 32.8, 25.6, 95]].map(([day, max, min, code]) => ({ day, max, min, code })) };
const stats = { type: 'stats', id: 'stats', kind: 'stats', title: 'Bitcoin and baht, this week', items: [
  { label: 'Bitcoin', value: '94,312', unit: 'USD', delta: 3.4, spark: [88, 89.5, 91, 90.2, 92.8, 93.1, 94.3] },
  { label: 'USD to THB', value: '34.18', unit: 'baht', delta: -0.6, spark: [34.5, 34.4, 34.42, 34.3, 34.25, 34.2, 34.18] },
  { label: 'Steps today', value: '8,412', unit: 'steps', delta: 12, spark: [5, 7.2, 6.1, 9.8, 8.4, 7.7, 8.4] },
  { label: 'Air quality, Chiang Mai', value: '58', unit: 'AQI', delta: -21, spark: [92, 88, 81, 74, 70, 66, 58] } ] };
const globePts = [
  { lat: 18.79, lon: 98.99, label: 'Chiang Mai', value: 4 }, { lat: 13.75, lon: 100.5, label: 'Bangkok', value: 6 },
  { lat: 51.5, lon: -0.12, label: 'London', value: 5 }, { lat: 52.23, lon: 21.01, label: 'Warsaw', value: 3 }, { lat: 35.68, lon: 139.69, label: 'Tokyo', value: 5 } ];
const globe = { type: 'globe', id: 'globe', kind: 'globe', title: 'Flights this month', points: globePts, arcs: [{ from: [18.79, 98.99], to: [13.75, 100.5] }, { from: [13.75, 100.5], to: [51.5, -0.12] }, { from: [51.5, -0.12], to: [52.23, 21.01] }], focus: [25, 80] };
const mapP = { type: 'map', id: 'mappanel', kind: 'map', title: 'Coffee near Nimman', zoom: 15, legend: [{ label: 'Open now', color: '#EB2F33' }, { label: 'Closes soon', color: '#639CC5' }], summary: '4 cafés within 800 m',
  points: [{ lat: 18.7965, lon: 98.9681, label: 'Ristr8to Lab', info: 'Latte art champion, open till 18:00', value: 4 }, { lat: 18.7998, lon: 98.9668, label: 'Graph Café', value: 3, color: '#639CC5' }, { lat: 18.7948, lon: 98.9702, label: 'Akha Ama Coffee', value: 3 }, { lat: 18.8012, lon: 98.9695, label: 'Roast8ry', value: 3 }] };

// stub the Jarvis server's lab endpoints
const stubLab = `const _f = window.fetch; window.fetch = (u, o) => {
  const s = String(u);
  const j = b => Promise.resolve(new Response(JSON.stringify(b), { status: 200, headers: { 'content-type': 'application/json' } }));
  if (s.includes('lab/make')) { const k = JSON.parse(o.body).kind;
    if (k === 'mermaid') return j({ code: 'flowchart TD\\n  A[Remote button pressed] --> B{Receiver decodes signal}\\n  B -->|valid code| C[Control board]\\n  B -->|wrong code| X[Ignore]\\n  C --> D[Motor turns pinion gear]\\n  D --> E[Gate slides along rack]\\n  E --> F{Limit switch hit?}\\n  F -->|yes| G[Motor stops]\\n  F -->|no| E\\n  C --> H[Safety beam watch]\\n  H -->|blocked| G' });
    if (k === 'python') return j({ code: 'principal = 250000\\nrate = 0.045\\nfor years in (5, 10, 20):\\n    total = principal * (1 + rate / 12) ** (12 * years)\\n    print(f"{years:>2} years: {total:,.0f} baht")' });
  }
  if (s.includes('lab/vision')) return j({ answer: 'A desk with a laptop, a cup of Thai iced coffee and a Chiang Mai street map.', objects: [
    { label: 'Laptop', detail: 'MacBook, lid open', box: [0.08, 0.3, 0.45, 0.5] }, { label: 'Iced coffee', detail: 'Plastic cup, half full', box: [0.6, 0.38, 0.14, 0.38] }, { label: 'Street map', box: [0.62, 0.08, 0.3, 0.22] } ] });
  return _f(u, o) };`;
// fake camera: a painted desk scene as a MediaStream
const fakeCam = `navigator.mediaDevices.getUserMedia = async () => { const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const g = c.getContext('2d');
  const paint = () => { const gr = g.createLinearGradient(0, 0, 0, 720); gr.addColorStop(0, '#6b5a48'); gr.addColorStop(1, '#3a2c20'); g.fillStyle = gr; g.fillRect(0, 0, 1280, 720);
    g.fillStyle = '#c9cdd3'; g.fillRect(100, 216, 576, 360); g.fillStyle = '#1d2733'; g.fillRect(124, 236, 528, 300); g.fillStyle = '#8fb3d8'; g.fillRect(150, 260, 300, 18); g.fillRect(150, 300, 420, 12); g.fillRect(150, 330, 360, 12);
    g.fillStyle = '#d58a3a'; g.fillRect(770, 280, 180, 270); g.fillStyle = '#f3e9d8'; g.fillRect(770, 280, 180, 60);
    g.fillStyle = '#efe6cf'; g.fillRect(790, 60, 380, 160); g.fillStyle = '#222'; g.font = 'bold 34px Arial'; g.fillText('CHIANG MAI', 820, 110); g.font = '26px Arial'; g.fillText('Old City  Nimman  Warorot', 820, 160); g.fillText('Night Bazaar  Tha Phae', 820, 195); };
  paint(); const s = c.captureStream(10); setInterval(paint, 200); return s; };`;
const fakeQR = `window.BarcodeDetector = class { static async getSupportedFormats() { return ['qr_code'] } async detect() { return [{ format: 'qr_code', rawValue: 'https://www.cmairport.com/en/flight-information/departures', cornerPoints: [{ x: 500, y: 220 }, { x: 780, y: 220 }, { x: 780, y: 500 }, { x: 500, y: 500 }] }] } };`;

const fn = s => new Function(s);
export default [
  { name: 'weather-live', run: () => window.J.weather('Chiang Mai'), wait: 5000 },
  { name: 'weather-cm', run: fn(`window.JarvisUI.open(${JSON.stringify(wxCM)})`), wait: 3000 },
  { name: 'weather-storm', run: fn(`window.JarvisUI.open(${JSON.stringify(wxStorm)})`), wait: 3000 },
  { name: 'weather-redglass', theme: 'redglass', run: fn(`window.JarvisUI.open(${JSON.stringify(wxCM)})`), wait: 3000 },
  { name: 'stats', run: fn(`window.JarvisUI.open(${JSON.stringify(stats)})`), wait: 2500 },
  { name: 'stats-redglass', theme: 'redglass', run: fn(`window.JarvisUI.open(${JSON.stringify(stats)})`), wait: 2500 },
  { name: 'globe-panel', run: fn(`window.JarvisUI.open(${JSON.stringify(globe)})`), wait: 6000 },
  { name: 'globe-mappanel', run: fn(`window.JarvisUI.open(${JSON.stringify(mapP)})`), wait: 5500 },
  { name: 'quakes-globe', run: () => window.J.quakes({ range: 'week' }), wait: 7000 },
  { name: 'quakes-map', run: () => window.J.quakes({ range: 'week', view: 'map' }), wait: 6500 },
  { name: 'quakes-redglass', theme: 'redglass', run: () => window.J.quakes({ range: 'week', view: 'map' }), wait: 6500 },
  { name: 'lab-plot', run: () => window.J.plot('sin x and cos x'), wait: 4500 },
  { name: 'lab-diagram', run: fn(stubLab + `window.J.diagram('how a sliding gate opener works')`), wait: 6000 },
  { name: 'lab-python', run: fn(stubLab + `window.J.python('compound interest on 250k baht')`), wait: 25000 },
  { name: 'lab-ambient', run: () => window.J.ambient('focus'), wait: 4000 },
  { name: 'vision-look', run: fn(stubLab + fakeCam + `window.J.look()`), wait: 4500 },
  { name: 'vision-read', run: fn(fakeCam + `window.J.readText()`), wait: 15000 },
  { name: 'vision-scan', run: fn(fakeCam + fakeQR + `window.J.scanCode()`), wait: 3500 },
];
