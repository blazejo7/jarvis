import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';

// News: Google News RSS ranks the stories, Bing News RSS lends pictures and direct links; abroad, home (UK) news is
// mixed with where he is. A story follow-up reads the article page and Claude (faked) summarises it.
process.env.ANTHROPIC_API_KEY = 'sk-ant-test';
const now = new Date().toUTCString();
const gItem = (t, src) => `<item><title>${t} - ${src}</title><link>https://news.google.com/rss/articles/${encodeURIComponent(t)}</link><pubDate>${now}</pubDate><source url="https://x">${src}</source></item>`;
const rss = items => `<?xml version="1.0"?><rss><channel>${items.join('')}</channel></rss>`;
const bItem = (t, src, url, img) => `<item><title>${t}</title><link>http://www.bing.com/news/apiclick.aspx?ref=FexRss&amp;url=${encodeURIComponent(url)}&amp;c=1</link><description>${t} &#8211; the details of it all.</description><pubDate>${now}</pubDate><News:Source>${src}</News:Source>${img ? `<News:Image>http://www.bing.com/th?id=${img}&amp;pid=News</News:Image>` : ''}</item>`;
const seen = [], asked = [];
let down = false;
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url); seen.push(u);
  if (down) throw new Error('offline');
  if (u.includes('api.anthropic.com')) {
    asked.push(JSON.parse(opts.body));
    return Response.json({ id: 'm', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: 'Fares are being capped for ten years. Commuters save most.' }] });
  }
  if (u.startsWith('https://news.google.com/rss?')) return new Response(rss([gItem('Burnham caps long distance rail fares for a decade', 'The Guardian'), gItem('Interest rate vote on a knife edge today', 'BBC'), gItem('Scores & Fixtures - Football', 'BBC'), gItem('Landlords face fast track seizure of homes', 'BBC')]));
  if (u.includes('news.google.com/rss/search') && u.includes('Thailand')) return new Response(rss([gItem('Thailand says goodbye to Queen Sirikit in Bangkok', 'Bangkok Post'), gItem('Thai baht strengthens against the dollar again', 'Nation')]));
  if (u.includes('news.google.com/rss/search') && u.includes('Chiang')) return new Response(rss([gItem('Wild tiger spotted in Chiang Mai forest community', 'Thai PBS')]));
  if (u.includes('news.google.com/rss/headlines/section/topic/BUSINESS')) return new Response(rss([gItem('Poundland rescue deal could save ten thousand jobs', 'Sky News')]));
  if (u.includes('bing.com/news/search')) {
    if (u.includes('Burnham')) return new Response(rss([bItem('Burnham caps long distance rail fares for a decade', 'The Guardian', 'https://www.theguardian.com/rail-fares', 'OVR.rail')]));
    return new Response(rss([bItem('Interest rate vote on a knife edge today', 'BBC', 'https://www.bbc.co.uk/news/rates', 'OVR.rates')]));
  }
  if (u === 'https://www.theguardian.com/rail-fares') return new Response('<html><head><meta property="og:image" content="https://i.guim.co.uk/rail.jpg"></head><body><nav><p>Menu menu menu menu menu menu menu menu menu menu menu menu menu menu</p></nav><p>Long-distance rail fares in England will be capped for the next ten years under a plan announced on Wednesday by the transport secretary.</p><p>Season tickets on the busiest commuter routes will see the largest savings, the department said in a statement.</p></body></html>');
  if (u.includes('bbc.co.uk')) return new Response('<html><head></head><body></body></html>');
  throw new Error('unexpected fetch ' + u);
};
const { newsHeadlines, storySummary, plan, articleText } = await import('../everyday/news.js');
const { getTool } = await import('../tools.js');

test('abroad, the general news mixes home (UK) with the country and city he is in', async () => {
  const v = await newsHeadlines({ where: { tz: 'Asia/Bangkok', city: 'Chiang Mai' } });
  assert.equal(v.type, 'news');
  assert.equal(v.title, 'UK · Thailand · Chiang Mai');
  const tags = new Set(v.items.map(x => x.tag));
  assert.ok(tags.has('UK') && tags.has('Thailand') && tags.has('Chiang Mai'));
  assert.ok(!v.items.some(x => /Scores & Fixtures/.test(x.title)), 'section pages are dropped');
  const hero = v.items[0];
  assert.equal(hero.n, 1);
  assert.match(hero.image, /^https:\/\/www\.bing\.com\/th\?id=/); // a picture for the hero story
  assert.equal(hero.source, 'The Guardian');
  assert.equal(hero.title, 'Burnham caps long distance rail fares for a decade'); // " - Source" stripped
  assert.equal(hero.direct, 'https://www.theguardian.com/rail-fares');
  assert.match(hero.ago, /m ago$/);
});

test('topics and regions pick the right feeds', () => {
  assert.match(plan({ topic: 'business news' })[0].google, /section\/topic\/BUSINESS/);
  assert.match(plan({ topic: 'football' })[0].google, /Premier%20League/);
  assert.match(plan({ region: 'UK', where: { tz: 'Asia/Bangkok' } })[0].google, /^https:\/\/news\.google\.com\/rss\?hl=en-GB/);
  assert.match(plan({ region: 'Chiang Mai' })[0].google, /q=Chiang%20Mai/);
  assert.equal(plan({ where: { tz: 'Europe/London' } }).length, 1); // at home: just the UK
});

test('the brain tool shows the panel and lists the headlines', async () => {
  const out = await getTool('news_headlines').run({ topic: 'business', region: '' }, { where: { tz: 'Europe/London' } });
  assert.equal(out.show.tool, 'show_panel');
  assert.equal(out.show.input.type, 'news');
  assert.match(out.headlines[0], /^1\. Poundland rescue/);
});

test('a story is read from its own page and summarised in a couple of sentences', async () => {
  const s = await storySummary({ url: 'https://news.google.com/rss/articles/x', title: 'Burnham caps long distance rail fares for a decade', source: 'The Guardian' });
  assert.equal(s.url, 'https://www.theguardian.com/rail-fares');
  assert.match(s.summary, /capped for ten years/);
  assert.match(asked.at(-1).messages[0].content, /Long-distance rail fares in England/);
  assert.ok(!/Menu menu/.test(articleText('<nav><p>Menu menu menu menu menu menu menu menu menu menu menu menu menu menu</p></nav>')));
});

test('when the feeds are down the tool says so instead of throwing', async () => {
  down = true;
  try {
    const out = await getTool('news_headlines').run({ topic: 'volcanoes', region: 'Iceland' }, {});
    assert.match(out.error, /couldn't get the news/);
  } finally { down = false }
});
