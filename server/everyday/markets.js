// Markets, by voice: "how's Tesla doing", "FTSE today", "gold price", "pound vs baht this month",
// "Apple vs Microsoft this year", "bitcoin this week". Prices and history from Yahoo Finance's chart API (keyless);
// names map to tickers here or through Yahoo's search. The web app draws a big counting price, the line chart
// drawing in, and for 2-4 symbols a comparison in % change (skills/everyday/markets.js).
import { registerTools } from '../tools.js';

const UA = { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', accept: 'application/json' };
const getJSON = async (url, ms = 6000) => { const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json() };

// Everyday names -> Yahoo tickers.
const ALIAS = {
  ftse: '^FTSE', 'ftse 100': '^FTSE', ftse100: '^FTSE', footsie: '^FTSE', 'ftse 250': '^FTMC', 'uk market': '^FTSE', 'uk stocks': '^FTSE',
  's&p': '^GSPC', 's&p 500': '^GSPC', 'sp500': '^GSPC', 's and p': '^GSPC', 's and p 500': '^GSPC', 'us market': '^GSPC', 'us stocks': '^GSPC', 'the market': '^GSPC', 'stock market': '^GSPC',
  dow: '^DJI', 'dow jones': '^DJI', nasdaq: '^IXIC', 'nasdaq 100': '^NDX', dax: '^GDAXI', cac: '^FCHI', 'cac 40': '^FCHI', nikkei: '^N225', 'hang seng': '^HSI', set: '^SET.BK', 'set index': '^SET.BK', 'thai market': '^SET.BK', 'thai stocks': '^SET.BK', vix: '^VIX', 'euro stoxx': '^STOXX50E', wig20: 'WIG20.WA',
  gold: 'GC=F', silver: 'SI=F', oil: 'BZ=F', 'brent': 'BZ=F', 'brent crude': 'BZ=F', 'crude': 'CL=F', 'crude oil': 'CL=F', wti: 'CL=F', 'natural gas': 'NG=F', gas: 'NG=F', copper: 'HG=F', platinum: 'PL=F', wheat: 'ZW=F', steel: 'HRC=F', 'steel price': 'HRC=F', lumber: 'LBR=F', timber: 'LBR=F', coffee: 'KC=F',
  bitcoin: 'BTC-USD', btc: 'BTC-USD', ethereum: 'ETH-USD', eth: 'ETH-USD', ether: 'ETH-USD', solana: 'SOL-USD', dogecoin: 'DOGE-USD', xrp: 'XRP-USD', ripple: 'XRP-USD',
  apple: 'AAPL', microsoft: 'MSFT', google: 'GOOGL', alphabet: 'GOOGL', amazon: 'AMZN', tesla: 'TSLA', nvidia: 'NVDA', meta: 'META', facebook: 'META', netflix: 'NFLX', shopify: 'SHOP',
  bp: 'BP.L', hsbc: 'HSBA.L', 'rolls royce': 'RR.L', barclays: 'BARC.L', lloyds: 'LLOY.L', tesco: 'TSCO.L', 'us 10 year': '^TNX', 'treasury': '^TNX',
};
const CUR = { pound: 'GBP', pounds: 'GBP', sterling: 'GBP', quid: 'GBP', gbp: 'GBP', dollar: 'USD', dollars: 'USD', usd: 'USD', 'us dollar': 'USD', euro: 'EUR', euros: 'EUR', eur: 'EUR', baht: 'THB', thb: 'THB', 'thai baht': 'THB', zloty: 'PLN', zł: 'PLN', pln: 'PLN', yen: 'JPY', jpy: 'JPY', yuan: 'CNY', cny: 'CNY', rupee: 'INR', inr: 'INR', 'aussie dollar': 'AUD', aud: 'AUD', 'swiss franc': 'CHF', franc: 'CHF', chf: 'CHF', cad: 'CAD', 'canadian dollar': 'CAD', sgd: 'SGD', 'singapore dollar': 'SGD', hkd: 'HKD', ringgit: 'MYR', myr: 'MYR', dong: 'VND', vnd: 'VND' };
const curOf = s => CUR[String(s).toLowerCase().replace(/^the /, '').trim()] || (/^[A-Z]{3}$/i.test(s) && Object.values(CUR).includes(s.toUpperCase()) ? s.toUpperCase() : '');

// "day", "this week", "past month", "this year", "5 years" -> Yahoo range + interval.
const RANGES = { '1d': ['1d', '5m'], '5d': ['5d', '30m'], '1mo': ['1mo', '1d'], '3mo': ['3mo', '1d'], '6mo': ['6mo', '1d'], 'ytd': ['ytd', '1d'], '1y': ['1y', '1d'], '2y': ['2y', '1wk'], '5y': ['5y', '1wk'], '10y': ['10y', '1mo'], 'max': ['max', '1mo'] };
export function normRange(r = '') {
  const t = String(r || '').toLowerCase().trim();
  if (RANGES[t]) return t;
  if (!t) return '1mo';
  if (/today|\bday\b|intraday|now|1 ?d/.test(t)) return '1d';
  if (/week|5 ?d|7 ?d/.test(t)) return '5d';
  if (/ytd|year to date|so far this year|this year/.test(t)) return 'ytd';
  if (/(three|3) ?m|quarter/.test(t)) return '3mo';
  if (/(six|6) ?m|half/.test(t)) return '6mo';
  if (/(ten|10) ?y|decade/.test(t)) return '10y';
  if (/(five|5) ?y/.test(t)) return '5y';
  if (/(two|2) ?y/.test(t)) return '2y';
  if (/all|max|ever/.test(t)) return 'max';
  if (/year|12 ?m|1 ?y/.test(t)) return '1y';
  return '1mo';
}
export const RANGE_SAY = { '1d': 'today', '5d': 'this week', '1mo': 'this month', '3mo': 'in three months', '6mo': 'in six months', ytd: 'this year', '1y': 'over the year', '2y': 'in two years', '5y': 'in five years', '10y': 'in ten years', max: 'all time' };

const symCache = new Map();
/** A spoken name, ticker or currency pair -> Yahoo symbol. */
export async function resolveSymbol(q) {
  const raw = String(q || '').trim(); if (!raw) return null;
  const t = raw.toLowerCase().replace(/^(the|a|an)\s+/, '').replace(/\s+(price|prices|shares?|stock|index|rate|exchange rate)$/, '').trim();
  if (ALIAS[t]) return ALIAS[t];
  // Currency pairs: "GBP/THB", "pound vs baht", "pound to the baht", "GBPTHB", "euro dollar".
  const pair = t.match(/^(.+?)\s*(?:\/|\bto\b|\bvs\.?\b|\bversus\b|\bagainst\b|\bin\b|-|\s)\s*(?:the\s+)?(.+)$/);
  if (pair && curOf(pair[1]) && curOf(pair[2])) return `${curOf(pair[1])}${curOf(pair[2])}=X`;
  if (/^[a-z]{6}$/i.test(t) && curOf(t.slice(0, 3)) && curOf(t.slice(3))) return t.toUpperCase() + '=X';
  if (curOf(t)) return curOf(t) === 'GBP' ? 'GBPUSD=X' : `GBP${curOf(t)}=X`; // "the baht" -> against the pound
  if ((/^\^|=/.test(raw) || raw === raw.toUpperCase() || /^[a-z]{2,5}-(usd|gbp|eur)$/i.test(raw)) && /^[\^A-Z0-9=.\-]{1,15}$/i.test(raw) && /[A-Z^=]/i.test(raw)) {
    if (/^[\^=.\-A-Z0-9]+$/.test(raw.toUpperCase()) && (/[\^=.\-]/.test(raw) || /^[A-Z]{1,5}$/.test(raw))) return raw.toUpperCase();
  }
  if (symCache.has(t)) return symCache.get(t);
  try {
    const j = await getJSON(`https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(raw)}&quotesCount=6&newsCount=0`, 5000);
    const qs = (j.quotes || []).filter(x => x.symbol && x.isYahooFinance !== false);
    let best = qs.find(x => /EQUITY|ETF|INDEX|MUTUALFUND|CRYPTOCURRENCY|CURRENCY/.test(x.quoteType)) || qs[0];
    // A UK company: its London line rather than a US ADR (Barclays -> BARC.L, not BCS).
    const london = qs.find(x => x.quoteType === 'EQUITY' && /^[A-Z][A-Z0-9]*\.L$/.test(x.symbol));
    if (best && best.quoteType === 'EQUITY' && !/\.L$/.test(best.symbol) && london && (best.exchange !== 'NMS' && best.exchange !== 'NYQ' || /\bADR\b|plc/i.test(best.longname || best.shortname || '') || /plc/i.test(london.longname || ''))) best = london;
    const sym = best?.symbol || (/^[A-Z]{1,5}$/.test(raw) ? raw : null);
    if (sym) symCache.set(t, sym);
    return sym;
  } catch { return /^[A-Z]{1,5}$/.test(raw) ? raw : null }
}

const NICE = { '^FTSE': 'FTSE 100', '^FTMC': 'FTSE 250', '^GSPC': 'S&P 500', '^DJI': 'Dow Jones', '^IXIC': 'Nasdaq', '^NDX': 'Nasdaq 100', '^GDAXI': 'DAX', '^N225': 'Nikkei 225', '^SET.BK': 'SET Index', 'GC=F': 'Gold', 'SI=F': 'Silver', 'BZ=F': 'Brent crude', 'CL=F': 'WTI crude', 'NG=F': 'Natural gas', 'HG=F': 'Copper', 'HRC=F': 'US steel (HRC)', 'LBR=F': 'Lumber', 'BTC-USD': 'Bitcoin', 'ETH-USD': 'Ethereum' };
const KIND = { CURRENCY: 'fx', CRYPTOCURRENCY: 'crypto', INDEX: 'index', FUTURE: 'commodity', ETF: 'etf', EQUITY: 'stock', MUTUALFUND: 'fund' };
const tidy = n => { let s = String(n || '').trim(); for (let i = 0; i < 3; i++) s = s.replace(/,?\s+(Inc\.?|Incorporated|Corporation|Corp\.?|plc|PLC|Limited|Ltd\.?|Holdings|Group|Company|Co\.|ORD|SH|N\.V\.|S\.A\.|AG|SE)$/i, '').replace(/,$/, '').trim(); return s === s.toUpperCase() && s.length > 4 ? s.toLowerCase().replace(/\b\w/g, c => c.toUpperCase()) : s };
const r4 = n => Math.round(n * 1e4) / 1e4;

/** One symbol's chart: price, change over the range, today's move, series. */
export async function chart(sym, range = '1mo') {
  const [rg, iv] = RANGES[range] || RANGES['1mo'];
  const j = await getJSON(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=${rg}&interval=${iv}&includePrePost=false`);
  const r = j.chart?.result?.[0]; if (!r) throw new Error(j.chart?.error?.description || 'no data for ' + sym);
  const m = r.meta || {}, ts = r.timestamp || [], cl = r.indicators?.quote?.[0]?.close || [];
  // London shares are quoted in pence (GBp): show them in pounds like a person would.
  const k = m.currency === 'GBp' || m.currency === 'GBX' ? .01 : 1; if (k !== 1) m.currency = 'GBP';
  let series = ts.map((t, i) => [t * 1000, cl[i]]).filter(p => p[1] != null && isFinite(p[1])).map(([t, v]) => [t, v * k]);
  for (const f of ['regularMarketPrice', 'chartPreviousClose', 'previousClose', 'fiftyTwoWeekHigh', 'fiftyTwoWeekLow']) if (m[f] != null) m[f] *= k;
  const price = m.regularMarketPrice ?? series.at(-1)?.[1];
  if (price == null) throw new Error('no price for ' + sym);
  if (series.length && Math.abs(series.at(-1)[1] - price) / price > 1e-6 && range !== 'max') series.push([(m.regularMarketTime || Date.now() / 1000) * 1000, price]);
  // Keep the panel light: at most ~160 points, always keeping the last.
  if (series.length > 160) { const k = Math.ceil(series.length / 160); series = series.filter((_, i) => i % k === 0 || i === series.length - 1) }
  const base = range === '1d' ? (m.chartPreviousClose ?? m.previousClose ?? series[0]?.[1]) : (series[0]?.[1] ?? m.chartPreviousClose);
  const change = price - base, pct = base ? change / base * 100 : 0;
  const prev = m.previousClose ?? (range === '1d' ? m.chartPreviousClose : null);
  const dayPct = m.regularMarketChangePercent ?? m.fulldayChangePercent ?? (prev ? (price - prev) / prev * 100 : null);
  const vals = series.map(p => p[1]);
  const kind = KIND[m.instrumentType] || (/=X$/.test(sym) ? 'fx' : /-USD$/.test(sym) ? 'crypto' : /^\^/.test(sym) ? 'index' : /=F$/.test(sym) ? 'commodity' : 'stock');
  const name = NICE[sym] || (kind === 'fx' ? sym.replace(/=X$/, '').replace(/^(...)(...)$/, '$1/$2') : tidy(m.longName || m.shortName) || sym);
  return { symbol: sym, name, kind, currency: m.currency || '', exchange: m.fullExchangeName || m.exchangeName || '', price: r4(price), base: r4(base), change: r4(change), pct: Math.round(pct * 100) / 100,
    dayPct: dayPct == null || range === '1d' ? null : Math.round(dayPct * 100) / 100, high: vals.length ? r4(Math.max(...vals)) : null, low: vals.length ? r4(Math.min(...vals)) : null,
    hi52: m.fiftyTwoWeekHigh ?? null, lo52: m.fiftyTwoWeekLow ?? null, at: (m.regularMarketTime || 0) * 1000, series: series.map(([t, v]) => [t, r4(v)]) };
}

const CUR_WORD = { GBP: 'pounds', GBp: 'pence', USD: 'dollars', EUR: 'euros', THB: 'baht', JPY: 'yen', PLN: 'zloty' };
const spokenPrice = q => {
  const dp = q.price >= 1000 ? 0 : q.price >= 10 ? 2 : 4;
  const n = q.price.toLocaleString('en-GB', { maximumFractionDigits: dp, minimumFractionDigits: q.price >= 1000 ? 0 : Math.min(dp, 2) });
  if (q.kind === 'index') return `${n} points`;
  if (q.kind === 'fx') return `${n} ${CUR_WORD[q.currency] || q.currency}`;
  return { USD: '$' + n, GBP: '£' + n, EUR: '€' + n, GBp: n + 'p', THB: n + ' baht' }[q.currency] || `${n} ${q.currency}`;
};
const move = p => Math.abs(p) < .05 ? 'flat' : `${p >= 0 ? 'up' : 'down'} ${Math.abs(p).toFixed(Math.abs(p) < 10 ? 1 : 0)}%`;

const cache = new Map();
/** Quotes for 1-4 symbols over a range. Returns the panel spec (type 'market'). */
export async function marketQuote({ symbols = [], range = '' } = {}) {
  const list = (Array.isArray(symbols) ? symbols : String(symbols).split(/,|\band\b|\bvs\.?\b|\bversus\b/)).map(s => String(s).trim()).filter(Boolean).slice(0, 4);
  if (!list.length) throw new Error('which market or share?');
  const rg = normRange(range);
  const syms = await Promise.all(list.map(resolveSymbol));
  const key = rg + '|' + syms.join(',');
  const hit = cache.get(key); if (hit && hit.until > Date.now()) return hit.v;
  // Before the market opens there is no "today" yet: show the week instead.
  const one = async s => { const q = await chart(s, rg); return rg === '1d' && q.series.length < 2 ? { ...(await chart(s, '5d')), fellBack: '5d' } : q };
  const got = await Promise.all(syms.map((s, i) => s ? one(s).catch(e => ({ error: e.message, asked: list[i] })) : { error: 'not found', asked: list[i] }));
  const quotes = got.filter(q => !q.error), missing = got.filter(q => q.error).map(q => q.asked);
  if (!quotes.length) throw new Error(`I couldn't find ${missing.join(' or ')}`);
  const when = RANGE_SAY[quotes.every(q => q.fellBack) ? '5d' : rg];
  let say;
  if (quotes.length === 1) {
    const q = quotes[0];
    say = `${q.name} is at ${spokenPrice(q)}, ${move(q.pct)} ${when}${q.dayPct != null && Math.abs(q.dayPct) >= .05 ? ` and ${move(q.dayPct)} today` : ''}.`;
  } else {
    const s = [...quotes].sort((a, b) => b.pct - a.pct);
    say = s.map(q => `${q.name} ${move(q.pct)}`).join(', ') + ` ${when}. ${s[0].name} leads.`;
  }
  if (missing.length) say += ` I couldn't find ${missing.join(' or ')}.`;
  const v = { type: 'market', id: 'market', kind: 'market', title: quotes.map(q => q.name).join(' vs '), range: quotes.every(q => q.fellBack) ? '5d' : rg, when, asked: list, quotes, missing, say, at: Date.now() };
  cache.set(key, { v, until: Date.now() + (rg === '1d' ? 60e3 : 5 * 60e3) });
  if (cache.size > 100) cache.delete(cache.keys().next().value);
  return v;
}

registerTools([{
  name: 'market_quote',
  description: 'Live prices and charts for shares, indices, ETFs, currencies, commodities and crypto, shown as a market panel: "how\'s Tesla doing", "FTSE today", "gold price", "pound vs baht this month", "Apple vs Microsoft this year". 1-4 symbols compares them.',
  input_schema: { type: 'object', properties: {
    symbols: { type: 'array', items: { type: 'string' }, description: 'Names or tickers, e.g. ["Tesla"], ["FTSE"], ["gold"], ["GBP/THB"], ["Apple","Microsoft"]. A currency pair is one entry.' },
    range: { type: 'string', description: '1d, 5d, 1mo (default), 3mo, 6mo, ytd, 1y, 5y, max' } }, required: ['symbols'] },
  async run(input = {}) {
    try {
      const v = await marketQuote(input);
      return { show: { tool: 'show_panel', input: v }, said_for_you: v.say,
        quotes: v.quotes.map(q => ({ name: q.name, symbol: q.symbol, price: q.price, currency: q.currency, change: q.change, pct: q.pct, range: v.when, today_pct: q.dayPct, high: q.high, low: q.low })),
        note: 'The chart is on screen. Say said_for_you (or a short natural version); no lists.' };
    } catch (e) { return { error: e.message } }
  },
}]);

export function mount(app, auth) {
  app.post('/api/everyday/markets', auth, async (req, res) => {
    try { const b = req.body || {}; res.json(await marketQuote({ symbols: b.symbols, range: b.range })) }
    catch (e) { res.status(502).json({ error: e.message }) }
  });
}
