import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup.js';
const b = await import('../brief.js');

const RSS = `<rss><channel><title>x</title><item><title><![CDATA[Steel prices climb - Metal Weekly]]></title><link>https://news.example/a</link><source url="https://mw">Metal Weekly</source><pubDate>Wed, 16 Dec 2026 07:00:00 GMT</pubDate></item><item><title>Bad link</title><link>javascript:alert(1)</link></item></channel></rss>`;

test('parseRss strips the source suffix and drops unsafe links', () => {
  const r = b.parseRss(RSS);
  assert.equal(r.length, 1);
  assert.equal(r[0].title, 'Steel prices climb');
  assert.equal(r[0].source, 'Metal Weekly');
});

test('script speaks each section briefly', () => {
  const L = b.script({
    greeting: 'Good morning', name: '', time: '07:30', date: 'Wednesday 16 December', at: Date.now(),
    weather: { place: 'London', temp: 8, desc: 'light rain', hi: 11, lo: 5, rain: 80, rainFrom: '09:00' },
    inbox: { connected: true, unread: 12, accounts: [{}, {}], urgent: 1, top: [{ from: 'HMRC', subject: 'Re: VAT return due', urgent: true }] },
    day: { items: [{ kind: 'event', title: 'Supplier call', time: '10:00', start: Date.now() + 3600e3 }], tasks: [{ title: 'Pay courier', overdue: true }] },
    orders: { connected: true, stores: [{ new: 3, revenue: 4200, unfulfilled: 2, currency: 'GBP' }] },
    news: [{ title: 'Markets steady' }],
  });
  assert.match(L.weather, /Rain likely from 09:00/);
  assert.match(L.inbox, /12 new emails since yesterday across 2 inboxes.*HMRC about VAT return due/);
  assert.match(L.day, /1 event today, first up Supplier call at 10:00\. 1 task due, some overdue/);
  assert.match(L.orders, /3 new orders overnight, 4200 pounds, 2 waiting to ship/);
  assert.match(L.news, /Markets steady/);
});

test('buildBrief works with nothing connected and no network', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async url => {
    const u = String(url);
    if (u.includes('geocoding')) return new Response(JSON.stringify({ results: [{ name: 'London', latitude: 51.5, longitude: -0.1, country_code: 'GB' }] }));
    if (u.includes('open-meteo')) {
      const time = Array.from({ length: 48 }, (_, i) => `2026-12-16T${String(i % 24).padStart(2, '0')}:00`);
      return new Response(JSON.stringify({ current: { time: '2026-12-16T07:00', temperature_2m: 7.6, apparent_temperature: 5, weather_code: 61, wind_speed_10m: 20, wind_direction_10m: 200, relative_humidity_2m: 80, is_day: 1 }, hourly: { time, temperature_2m: time.map(() => 8), precipitation_probability: time.map((_, i) => i > 9 ? 70 : 0), weather_code: time.map(() => 61) }, daily: { temperature_2m_max: [10, 9], temperature_2m_min: [4, 3], weather_code: [61, 3], precipitation_probability_max: [70, 20], sunrise: ['2026-12-16T08:00', ''], sunset: ['2026-12-16T15:51', ''] } }));
    }
    return new Response(RSS);
  };
  try {
    const r = await b.buildBrief({ fresh: true, city: 'London' }); // no default city any more: never London by accident
    assert.equal(r.weather.temp, 8);
    assert.equal(r.weather.rainFrom, '10:00');
    assert.equal(r.inbox.connected, false);
    assert.equal(r.orders.connected, false);
    assert.ok(r.news.length >= 1);
    assert.match(r.say, /^Good (morning|afternoon|evening)\. /); assert.doesNotMatch(r.say, /\bsir\b/i);
    assert.ok(!r.lines.inbox && !r.lines.orders);
  } finally { globalThis.fetch = real }
});
