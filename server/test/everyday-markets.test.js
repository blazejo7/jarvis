import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';

// Markets: names map to Yahoo tickers (aliases, currency pairs, or Yahoo's search); the chart API gives price,
// change over the range and the series; 2-4 symbols make a comparison.
const day = 864e5, t0 = Math.floor((Date.now() - 20 * day) / 1000);
const chartOf = (sym, closes, meta = {}) => ({ chart: { result: [{ meta: { symbol: sym, currency: 'USD', instrumentType: 'EQUITY', regularMarketPrice: closes.at(-1), chartPreviousClose: closes[0], regularMarketTime: t0 + closes.length * 86400, ...meta },
  timestamp: closes.map((_, i) => t0 + i * 86400), indicators: { quote: [{ close: closes }] } }], error: null } });
const urls = [];
let down = false;
globalThis.fetch = async (url, opts = {}) => {
  const u = decodeURIComponent(String(url)); urls.push(u);
  if (down) return new Response('nope', { status: 503 });
  assert.match(opts.headers?.['user-agent'] || '', /Mozilla/);
  if (u.includes('/v1/finance/search')) return Response.json({ quotes: [{ symbol: 'BCS', quoteType: 'EQUITY', exchange: 'NYQ', longname: 'Barclays PLC' }, { symbol: 'BARC.L', quoteType: 'EQUITY', exchange: 'LSE', longname: 'Barclays PLC' }] });
  if (u.includes('chart/TSLA')) return Response.json(chartOf('TSLA', [400, 410, null, 380, 363.56], { longName: 'Tesla, Inc.', regularMarketChangePercent: -0.7, fullExchangeName: 'NasdaqGS' }));
  if (u.includes('chart/AAPL')) return Response.json(chartOf('AAPL', [200, 220, 242], { longName: 'Apple Inc.' }));
  if (u.includes('chart/MSFT')) return Response.json(chartOf('MSFT', [500, 480, 445], { longName: 'Microsoft Corporation' }));
  if (u.includes('chart/GBPTHB=X')) return Response.json(chartOf('GBPTHB=X', [44.6, 44.1, 43.55], { currency: 'THB', instrumentType: 'CURRENCY', shortName: 'GBP/THB' }));
  if (u.includes('chart/BARC.L')) return Response.json(chartOf('BARC.L', [400, 420], { currency: 'GBp', longName: 'Barclays PLC' }));
  if (u.includes('chart/^FTSE')) return Response.json(chartOf('^FTSE', [10400, 10497], { currency: 'GBP', instrumentType: 'INDEX' }));
  throw new Error('unexpected fetch ' + u);
};
const { marketQuote, resolveSymbol, normRange } = await import('../everyday/markets.js');
const { getTool } = await import('../tools.js');

test('everyday names become tickers', async () => {
  assert.equal(await resolveSymbol('FTSE'), '^FTSE');
  assert.equal(await resolveSymbol('S&P 500'), '^GSPC');
  assert.equal(await resolveSymbol('gold price'), 'GC=F');
  assert.equal(await resolveSymbol('oil'), 'BZ=F');
  assert.equal(await resolveSymbol('bitcoin'), 'BTC-USD');
  assert.equal(await resolveSymbol('pound vs baht'), 'GBPTHB=X');
  assert.equal(await resolveSymbol('GBP/THB'), 'GBPTHB=X');
  assert.equal(await resolveSymbol('Barclays shares'), 'BARC.L'); // London line over the US ADR
  assert.equal(normRange('this year'), 'ytd');
  assert.equal(normRange('past week'), '5d');
  assert.equal(normRange(''), '1mo');
});

test('one share: price, move over the range and today, series without gaps', async () => {
  const v = await marketQuote({ symbols: ['Tesla'], range: 'this month' });
  assert.equal(v.type, 'market');
  const q = v.quotes[0];
  assert.equal(q.symbol, 'TSLA'); assert.equal(q.name, 'Tesla');
  assert.equal(q.price, 363.56); assert.equal(q.currency, 'USD');
  assert.equal(q.pct, -9.11); assert.equal(q.dayPct, -0.7);
  assert.equal(q.series.length, 4); assert.equal(q.high, 410); assert.equal(q.low, 363.56);
  assert.match(v.say, /^Tesla is at \$363\.56, down 9\.1% this month and down 0\.7% today\.$/);
  assert.ok(urls.some(u => u.includes('chart/TSLA?range=1mo&interval=1d')));
});

test('London pence are shown in pounds; FX reads naturally', async () => {
  const b = await marketQuote({ symbols: ['Barclays'] });
  assert.equal(b.quotes[0].currency, 'GBP'); assert.equal(b.quotes[0].price, 4.2);
  const fx = await marketQuote({ symbols: ['pound vs baht'], range: '1mo' });
  assert.equal(fx.quotes[0].kind, 'fx'); assert.equal(fx.quotes[0].name, 'GBP/THB');
  assert.match(fx.say, /43\.55 baht, down 2\.4% this month/);
});

test('two symbols make a comparison, and the tool opens the panel', async () => {
  const out = await getTool('market_quote').run({ symbols: ['Apple', 'Microsoft'], range: 'ytd' });
  assert.equal(out.show.tool, 'show_panel');
  const v = out.show.input;
  assert.equal(v.quotes.length, 2); assert.equal(v.title, 'Apple vs Microsoft'); assert.equal(v.when, 'this year');
  assert.match(out.said_for_you, /Apple up 21%, Microsoft down 11% this year\. Apple leads\./);
});

test('when Yahoo is down the tool returns an error, not a throw', async () => {
  down = true;
  try { const out = await getTool('market_quote').run({ symbols: ['^FTSE'], range: '5y' }); assert.match(out.error, /couldn't find/) }
  finally { down = false }
});
