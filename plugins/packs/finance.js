// Finance pack: crypto (CoinGecko, alternative.me), currencies (Frankfurter), precious metals (gold-api.com),
// economic indicators (World Bank) and local money calculators (mortgage, loans, UK take-home pay, VAT...).
export const category = 'finance';

// ---------- helpers ----------
const sleep = ms => new Promise(r => setTimeout(r, ms));
// CoinGecko's free tier rate-limits hard: retry once after a short pause.
async function cg(k, path, ttl = 120) {
  const url = 'https://api.coingecko.com/api/v3/' + path;
  try { return await k.get(url, { ttl }) } catch (e) {
    if (!/429|unreachable/.test(e.message)) throw e;   // a 429 carries no CORS header, so browsers see it as unreachable
    for (const wait of [3000, 9000]) {
      await sleep(wait);
      try { return await k.get(url, { ttl }) } catch (e2) { if (!/429|CORS|unreachable/.test(e2.message)) throw e2 }
    }
    throw new Error('CoinGecko is rate-limiting me, please try again in a minute');
  }
}
const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, a: 1, an: 1 };
const words = s => String(s).replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty)\b/g, w => WORDS[w]);
// "£250k", "250,000", "1.5 million", "10 grand" -> number
function money(s) {
  const m = String(s).match(/(\d[\d,]*(?:\.\d+)?)\s*(k|m|bn|million|thousand|grand|billion)?\b/);
  if (!m) return NaN;
  const v = parseFloat(m[1].replace(/,/g, '')), mul = { k: 1e3, thousand: 1e3, grand: 1e3, m: 1e6, million: 1e6, bn: 1e9, billion: 1e9 }[m[2]] || 1;
  return v * mul;
}
// every amount in a phrase, in order (percentages and year/month counts removed first)
function amounts(s) {
  const out = []; const re = /(\d[\d,]*(?:\.\d+)?)\s*(k|m|million|thousand|grand)?\b/g; let m;
  while ((m = re.exec(s))) out.push(parseFloat(m[1].replace(/,/g, '')) * ({ k: 1e3, thousand: 1e3, grand: 1e3, m: 1e6, million: 1e6 }[m[2]] || 1));
  return out;
}
const pctOf = s => { const m = String(s).match(/([\d.]+)\s*(?:%|percent|per cent)/); return m ? parseFloat(m[1]) : null };
const yearsOf = s => { const m = String(s).match(/(\d+(?:\.\d+)?)\s*(?:years?|yrs?)\b/); if (m) return parseFloat(m[1]); const mo = String(s).match(/(\d+)\s*months?\b/); return mo ? parseInt(mo[1]) / 12 : null };
const stripTerms = s => String(s).replace(/[\d.]+\s*(?:%|percent|per cent)/g, ' ').replace(/\d+(?:\.\d+)?\s*(?:years?|yrs?|months?)\b/g, ' ');
const gbp = (n, dp = 2) => '£' + Number(n).toLocaleString('en-GB', { minimumFractionDigits: dp, maximumFractionDigits: dp });
const gbp0 = n => gbp(n, 0);
const sayGbp = n => { n = Math.round(n * 100) / 100; const p = Math.floor(n), c = Math.round((n - p) * 100); if (!p) return `${c} pence`; return `${p.toLocaleString('en-GB')} pounds${c ? (c < 10 ? ` ${c} pence` : ' ' + c) : ''}` };
const sayGbp0 = n => `${Math.round(n).toLocaleString('en-GB')} pounds`;
const pct = (n, dp = 1) => (n > 0 ? '+' : '') + Number(n).toFixed(dp) + '%';
const bad = (k, title, msg, tryThese) => { k.panel(title, k.ui.h(title, msg) + k.ui.chips(tryThese)); return k.say(msg) };
const annuity = (P, ratePct, n) => { const r = ratePct / 100 / 12; return r ? P * r / (1 - Math.pow(1 + r, -n)) : P / n };

// ---------- currencies ----------
const CUR = {
  pound: 'GBP', pounds: 'GBP', sterling: 'GBP', 'british pound': 'GBP', gbp: 'GBP', quid: 'GBP',
  euro: 'EUR', euros: 'EUR', eur: 'EUR',
  dollar: 'USD', dollars: 'USD', 'us dollar': 'USD', 'us dollars': 'USD', usd: 'USD',
  yen: 'JPY', jpy: 'JPY', zloty: 'PLN', zlotys: 'PLN', pln: 'PLN', baht: 'THB', thb: 'THB',
  'swiss franc': 'CHF', franc: 'CHF', francs: 'CHF', chf: 'CHF', yuan: 'CNY', renminbi: 'CNY', cny: 'CNY',
  rupee: 'INR', rupees: 'INR', 'indian rupee': 'INR', inr: 'INR', 'swedish krona': 'SEK', krona: 'SEK', sek: 'SEK',
  'norwegian krone': 'NOK', nok: 'NOK', 'danish krone': 'DKK', krone: 'DKK', dkk: 'DKK',
  'canadian dollar': 'CAD', cad: 'CAD', 'australian dollar': 'AUD', aussie: 'AUD', aud: 'AUD', 'new zealand dollar': 'NZD', nzd: 'NZD',
  lira: 'TRY', 'turkish lira': 'TRY', forint: 'HUF', huf: 'HUF', koruna: 'CZK', 'czech koruna': 'CZK', czk: 'CZK',
  rand: 'ZAR', zar: 'ZAR', won: 'KRW', krw: 'KRW', real: 'BRL', brl: 'BRL', peso: 'MXN', 'mexican peso': 'MXN', mxn: 'MXN',
  'singapore dollar': 'SGD', sgd: 'SGD', 'hong kong dollar': 'HKD', hkd: 'HKD', ringgit: 'MYR', rupiah: 'IDR', shekel: 'ILS', leu: 'RON', lei: 'RON', ron: 'RON',
};
const NAMES = { GBP: 'British pound', EUR: 'Euro', USD: 'US dollar', JPY: 'Japanese yen', PLN: 'Polish zloty', THB: 'Thai baht', CHF: 'Swiss franc', CNY: 'Chinese yuan', INR: 'Indian rupee', SEK: 'Swedish krona', NOK: 'Norwegian krone', DKK: 'Danish krone', CAD: 'Canadian dollar', AUD: 'Australian dollar', NZD: 'New Zealand dollar', TRY: 'Turkish lira', HUF: 'Hungarian forint', CZK: 'Czech koruna', ZAR: 'South African rand', KRW: 'South Korean won', BRL: 'Brazilian real', MXN: 'Mexican peso', SGD: 'Singapore dollar', HKD: 'Hong Kong dollar', MYR: 'Malaysian ringgit', IDR: 'Indonesian rupiah', ILS: 'Israeli shekel', RON: 'Romanian leu' };
const CURRE = Object.keys(CUR).sort((a, b) => b.length - a.length).join('|');
const MAJORS = ['EUR', 'USD', 'GBP', 'JPY', 'CHF', 'PLN', 'CAD', 'AUD', 'CNY', 'INR', 'SEK', 'TRY', 'THB'];
const FX = 'https://api.frankfurter.dev/v1/';
const iso = d => d.toISOString().slice(0, 10);
const daysAgo = n => iso(new Date(Date.now() - n * 864e5));

// ---------- crypto ----------
const COIN_IDS = { bitcoin: 'bitcoin', btc: 'bitcoin', ethereum: 'ethereum', ether: 'ethereum', eth: 'ethereum', solana: 'solana', sol: 'solana', dogecoin: 'dogecoin', doge: 'dogecoin', xrp: 'ripple', ripple: 'ripple', cardano: 'cardano', ada: 'cardano', litecoin: 'litecoin', ltc: 'litecoin', polkadot: 'polkadot', tron: 'tron', chainlink: 'chainlink', 'shiba inu': 'shiba-inu', avalanche: 'avalanche-2', tether: 'tether', bnb: 'binancecoin', 'binance coin': 'binancecoin', monero: 'monero', stellar: 'stellar', pepe: 'pepe', 'usd coin': 'usd-coin', usdc: 'usd-coin', toncoin: 'the-open-network', sui: 'sui' };
async function coinId(k, q) {
  q = q.trim().replace(/^the /, '');
  if (COIN_IDS[q]) return COIN_IDS[q];
  const s = await cg(k, 'search?query=' + encodeURIComponent(q), 3600);
  const c = s.coins && s.coins[0]; return c ? c.id : null;
}
const COINS_RE = 'bitcoins?|ethereum|ether|solana|dogecoins?|doge|ripple|cardano|litecoins?|polkadot|chainlink|shiba inu|avalanche|tether|monero|stellar|tron|pepe';
const FIAT_OUT = { pounds: 'gbp', pound: 'gbp', sterling: 'gbp', gbp: 'gbp', dollars: 'usd', dollar: 'usd', usd: 'usd', euros: 'eur', euro: 'eur', eur: 'eur' };
const SYM = { gbp: '£', usd: '$', eur: '€' };

// ---------- World Bank ----------
const ALIAS = { uk: 'GB', britain: 'GB', 'great britain': 'GB', england: 'GB', 'united kingdom': 'GB', us: 'US', usa: 'US', america: 'US', 'united states': 'US', 'the us': 'US', 'the uk': 'GB', russia: 'RU', 'south korea': 'KR', korea: 'KR', iran: 'IR', egypt: 'EG', turkey: 'TR', vietnam: 'VN', 'czech republic': 'CZ', czechia: 'CZ', slovakia: 'SK', venezuela: 'VE', 'hong kong': 'HK', syria: 'SY', laos: 'LA', 'ivory coast': 'CI', holland: 'NL', 'the netherlands': 'NL', euro_area: 'XC', 'eurozone': 'XC', 'euro area': 'XC', world: 'WLD', 'the world': 'WLD', 'european union': 'EU', eu: 'EU' };
async function wbCountry(k, q) {
  q = q.trim().toLowerCase().replace(/^the /, '');
  if (ALIAS[q] || ALIAS['the ' + q]) { const id = ALIAS[q] || ALIAS['the ' + q]; return { id, name: { GB: 'the United Kingdom', US: 'the United States', XC: 'the euro area', WLD: 'the world', EU: 'the European Union' }[id] || null } }
  const d = await k.get('https://api.worldbank.org/v2/country?format=json&per_page=400', { ttl: 86400 * 7 });
  const list = (d[1] || []).filter(c => c.region && c.region.value !== 'Aggregates');
  const c = list.find(c => c.name.toLowerCase() === q || c.iso2Code.toLowerCase() === q || c.id.toLowerCase() === q)
    || list.find(c => c.name.toLowerCase().startsWith(q)) || list.find(c => c.name.toLowerCase().includes(q));
  return c ? { id: c.iso2Code, name: c.name } : null;
}
async function wbSeries(k, cc, ind, from = 2000) {
  const d = await k.get(`https://api.worldbank.org/v2/country/${cc}/indicator/${ind}?format=json&per_page=100&date=${from}:${new Date().getFullYear()}`, { ttl: 86400 });
  if (!Array.isArray(d) || !d[1]) return { name: null, pts: [] };
  const pts = d[1].filter(x => x.value != null).map(x => ({ year: +x.date, v: x.value })).sort((a, b) => a.year - b.year);
  return { name: d[1][0] && d[1][0].country.value, pts };
}
const bigMoney = v => v >= 1e12 ? '$' + (v / 1e12).toFixed(2) + ' trillion' : v >= 1e9 ? '$' + (v / 1e9).toFixed(1) + ' billion' : '$' + (v / 1e6).toFixed(0) + ' million';
async function indicator(k, place, ind, label, unit, chips) {
  const c = await wbCountry(k, place);
  if (!c) return bad(k, label, `I couldn't find a country called ${place}.`, chips);
  const s = await wbSeries(k, c.id, ind);
  if (!s.pts.length) return bad(k, label, `The World Bank has no ${label.toLowerCase()} figures for ${c.name || place}.`, chips);
  const name = c.name || s.name, last = s.pts[s.pts.length - 1], prev = s.pts[s.pts.length - 2];
  const recent = s.pts.slice(-12);
  const fmt = v => unit === '$' ? bigMoney(v) : v.toFixed(1) + '%';
  k.panel(`${label} · ${s.name}`, k.ui.h(`${label}: ${s.name}`, `World Bank data, ${s.pts[0].year} to ${last.year}`)
    + k.ui.big(fmt(last.v), String(last.year), prev ? (last.v >= prev.v ? 'up' : 'down') : '')
    + k.ui.kv([['Previous year', prev ? fmt(prev.v) : '—'], ['Highest since ' + s.pts[0].year, fmt(Math.max(...s.pts.map(p => p.v)))], ['Lowest since ' + s.pts[0].year, fmt(Math.min(...s.pts.map(p => p.v)))]])
    + k.ui.spark(s.pts.map(p => p.v), [String(s.pts[0].year), String(last.year)])
    + k.ui.bars(recent.slice().reverse().map(p => ({ label: String(p.year), value: p.v, show: fmt(p.v) })))
    + k.ui.chips(chips) + k.ui.note('Source: World Bank Open Data. Latest year available is often a year or two behind.'));
  return { name, last, prev, fmt };
}

export const skills = [
  // ======================= CRYPTO =======================
  {
    id: 'fi_crypto_top', name: 'Top cryptocurrencies', desc: 'The ten biggest coins by market cap, with prices in pounds.',
    re: /^(?:show (?:me )?|list )?(?:the )?(?:top|biggest|largest) (?:(10|ten|20|twenty) )?(?:crypto ?currencies|cryptos?|coins|crypto coins)(?: by market cap)?(?: today| right now)?$/,
    examples: ['top 10 cryptocurrencies', 'biggest crypto coins', 'show me the top 20 coins by market cap'],
    async run(m, k) {
      k.status('READING THE CRYPTO MARKETS');
      const n = /20|twenty/.test(m[1] || '') ? 20 : 10;
      const d = await cg(k, `coins/markets?vs_currency=gbp&order=market_cap_desc&per_page=${n}&page=1&price_change_percentage=24h,7d`);
      if (!Array.isArray(d) || !d.length) return bad(k, 'Crypto', 'The crypto market data came back empty.', ['crypto market cap']);
      k.panel(`TOP ${n} CRYPTO`, k.ui.h(`Top ${n} cryptocurrencies`, 'By market capitalisation, prices in pounds')
        + k.ui.list(d.map(c => ({ img: c.image, title: `${c.market_cap_rank}. ${c.name} (${c.symbol.toUpperCase()})`, sub: `Market cap £${(c.market_cap / 1e9).toFixed(1)}bn · 7d ${c.price_change_percentage_7d_in_currency != null ? pct(c.price_change_percentage_7d_in_currency) : '—'}`, meta: `${gbp(c.current_price, c.current_price < 1 ? 4 : 2)}  ${c.price_change_percentage_24h != null ? pct(c.price_change_percentage_24h) : ''}`, run: `${c.id.replace(/-/g, ' ')} coin chart` })))
        + k.ui.chips(['trending crypto', 'crypto market cap', 'fear and greed index']));
      const up = d.filter(c => c.price_change_percentage_24h > 0).length;
      return k.say(`${d[0].name} leads at ${sayGbp0(d[0].current_price)}. ${up} of the top ${n} are up today.`);
    },
  },
  {
    id: 'fi_crypto_trending', name: 'Trending coins', desc: 'The coins people are searching for most on CoinGecko.',
    re: /^(?:what(?:'s| is| are) )?(?:the )?(?:trending|hot|most searched) (?:crypto ?currencies|cryptos?|coins|crypto coins)(?: today| right now)?$|^which (?:crypto ?currencies|cryptos?|coins) are trending(?: today)?$/,
    examples: ['trending crypto', 'what are the trending coins', 'which coins are trending'],
    async run(m, k) {
      k.status('CHECKING WHAT IS TRENDING');
      const d = await cg(k, 'search/trending', 300);
      const coins = (d.coins || []).map(c => c.item).slice(0, 15);
      if (!coins.length) return bad(k, 'Trending crypto', 'Nothing is trending right now, oddly.', ['top 10 cryptocurrencies']);
      k.panel('TRENDING CRYPTO', k.ui.h('Trending on CoinGecko', 'Most searched coins in the last 24 hours')
        + k.ui.list(coins.map((c, i) => { const ch = c.data && c.data.price_change_percentage_24h && c.data.price_change_percentage_24h.gbp;
          return { img: c.small || c.thumb, title: `${i + 1}. ${c.name} (${c.symbol})`, sub: c.market_cap_rank ? `Market cap rank #${c.market_cap_rank}` : 'Unranked', meta: ch != null ? pct(ch) : '', run: `${c.id.replace(/-/g, ' ')} coin chart` } }))
        + k.ui.chips(['top 10 cryptocurrencies', 'fear and greed index']));
      return k.say(`${coins[0].name} is the most searched coin right now, followed by ${coins[1] ? coins[1].name : 'nothing much'}.`);
    },
  },
  {
    id: 'fi_coin_detail', name: 'Coin detail and chart', desc: 'Any coin: price, market cap, changes and a 30-day chart.',
    re: /^(?:(?:crypto|coin|token) (?:chart|details|info|stats) (?:for|of|on) (.+)|(.+?) (?:coin |crypto |token )?(?:price chart|30 day chart|thirty day chart|monthly chart|price history)|(.+?) (?:coin|crypto|token) (?:chart|details|info|stats))$/,
    examples: ['bitcoin price chart', 'solana coin chart', 'coin details for chainlink', 'dogecoin price history'],
    async run(m, k) {
      const q = (m[1] || m[2] || m[3]).trim();
      k.status('LOOKING UP ' + q.toUpperCase());
      const id = await coinId(k, q);
      if (!id) return bad(k, 'Crypto', `I couldn't find a coin called ${q}.`, ['top 10 cryptocurrencies', 'trending crypto']);
      const [mk, ch] = await Promise.all([
        cg(k, `coins/markets?vs_currency=gbp&ids=${id}&price_change_percentage=24h,7d,30d,1y`),
        cg(k, `coins/${id}/market_chart?vs_currency=gbp&days=30&interval=daily`, 600),
      ]);
      const c = mk && mk[0];
      if (!c) return bad(k, 'Crypto', `CoinGecko has no market data for ${q}.`, ['top 10 cryptocurrencies']);
      const dp = c.current_price < 1 ? 5 : 2, prices = (ch.prices || []).map(p => p[1]);
      const c30 = c.price_change_percentage_30d_in_currency;
      k.panel(`${c.name} · ${c.symbol.toUpperCase()}`, `<div style="display:flex;gap:14px;align-items:center"><img src="${k.esc(c.image)}" alt="" style="width:54px;height:54px">${k.ui.h(c.name, `${c.symbol.toUpperCase()} · rank #${c.market_cap_rank || '—'}`)}</div>`
        + k.ui.big(gbp(c.current_price, dp), c.price_change_percentage_24h != null ? pct(c.price_change_percentage_24h) + ' today' : '', c.price_change_percentage_24h >= 0 ? 'up' : 'down')
        + k.ui.spark(prices, ['30 days ago', 'now'])
        + k.ui.kv([['7 days', c.price_change_percentage_7d_in_currency != null ? pct(c.price_change_percentage_7d_in_currency) : '—'], ['30 days', c30 != null ? pct(c30) : '—'], ['1 year', c.price_change_percentage_1y_in_currency != null ? pct(c.price_change_percentage_1y_in_currency) : '—'], ['Market cap', c.market_cap ? '£' + (c.market_cap / 1e9).toFixed(2) + 'bn' : '—'], ['24h volume', c.total_volume ? '£' + (c.total_volume / 1e9).toFixed(2) + 'bn' : '—'], ['All-time high', c.ath ? gbp(c.ath, dp) : '—'], ['From ATH', c.ath_change_percentage != null ? pct(c.ath_change_percentage) : '—'], ['Supply', c.circulating_supply ? k.num(c.circulating_supply, 0) : '—']])
        + k.ui.chips(['top 10 cryptocurrencies', 'fear and greed index', 'crypto market cap']) + k.ui.links([['CoinGecko', 'https://www.coingecko.com/en/coins/' + id]]));
      return k.say(`${c.name} is at ${c.current_price < 1 ? gbp(c.current_price, dp) : sayGbp(c.current_price)}${c30 != null ? `, ${c30 >= 0 ? 'up' : 'down'} ${Math.abs(c30).toFixed(1)} percent over the month` : ''}.`);
    },
  },
  {
    id: 'fi_crypto_global', name: 'Crypto market overview', desc: 'Total crypto market cap, volume and Bitcoin dominance.',
    re: /^(?:the )?(?:total |global |overall )?(?:crypto ?currency|crypto) market(?: cap(?:italisation|italization)?| overview| stats| size)?(?: today)?$|^how big is the crypto market$/,
    examples: ['crypto market cap', 'total crypto market cap', 'how big is the crypto market'],
    async run(m, k) {
      k.status('MEASURING THE CRYPTO MARKET');
      const d = (await cg(k, 'global', 300)).data;
      if (!d) return bad(k, 'Crypto market', 'The global market figures are unavailable.', ['top 10 cryptocurrencies']);
      const cap = d.total_market_cap.gbp, ch = d.market_cap_change_percentage_24h_usd, dom = Object.entries(d.market_cap_percentage || {}).slice(0, 8);
      k.panel('CRYPTO MARKET', k.ui.h('Global crypto market', `${k.num(d.active_cryptocurrencies, 0)} coins across ${k.num(d.markets, 0)} exchanges`)
        + k.ui.big('£' + (cap / 1e12).toFixed(2) + 'tn', pct(ch) + ' 24h', ch >= 0 ? 'up' : 'down')
        + k.ui.kv([['24h volume', '£' + (d.total_volume.gbp / 1e9).toFixed(0) + 'bn'], ['In dollars', '$' + (d.total_market_cap.usd / 1e12).toFixed(2) + 'tn'], ['BTC dominance', (d.market_cap_percentage.btc || 0).toFixed(1) + '%'], ['ETH dominance', (d.market_cap_percentage.eth || 0).toFixed(1) + '%']])
        + k.ui.p('Share of total market cap') + k.ui.bars(dom.map(([s, v]) => ({ label: s.toUpperCase(), value: v, show: v.toFixed(1) + '%' })))
        + k.ui.chips(['top 10 cryptocurrencies', 'fear and greed index', 'trending crypto']));
      return k.say(`The crypto market is worth about ${(cap / 1e12).toFixed(2)} trillion pounds, ${ch >= 0 ? 'up' : 'down'} ${Math.abs(ch).toFixed(1)} percent today. Bitcoin is ${Math.round(d.market_cap_percentage.btc)} percent of it.`);
    },
  },
  {
    id: 'fi_fear_greed', name: 'Crypto fear and greed index', desc: 'Market sentiment from 0 (extreme fear) to 100 (extreme greed), with a 30-day chart.',
    re: /^(?:what(?:'s| is) )?(?:the )?(?:crypto |bitcoin )?fear (?:and|&|n) greed(?: index)?(?: today| now)?$|^is the crypto market (?:fearful|greedy|scared)$/,
    examples: ['fear and greed index', "what's the crypto fear and greed", 'is the crypto market greedy'],
    async run(m, k) {
      k.status('READING MARKET SENTIMENT');
      const d = await k.get('https://api.alternative.me/fng/?limit=30', { ttl: 600 });
      const pts = (d.data || []).map(x => ({ v: +x.value, c: x.value_classification, t: new Date(x.timestamp * 1000) })).reverse();
      if (!pts.length) return bad(k, 'Fear and greed', 'The sentiment index is unavailable right now.', ['crypto market cap']);
      const now = pts[pts.length - 1], wk = pts[Math.max(0, pts.length - 8)], mo = pts[0];
      k.panel('FEAR & GREED', k.ui.h('Crypto fear and greed index', '0 is extreme fear, 100 is extreme greed')
        + k.ui.big(String(now.v), now.c, now.v >= 50 ? 'up' : 'down')
        + `<div style="height:14px;background:linear-gradient(90deg,#ff5050,#ffb040,#e8e85a,#7dffb0,#30d070);position:relative;margin:10px 0 18px"><i style="position:absolute;left:calc(${now.v}% - 2px);top:-5px;width:4px;height:24px;background:#fff;box-shadow:0 0 10px #fff"></i></div>`
        + k.ui.kv([['A week ago', `${wk.v} · ${wk.c}`], ['30 days ago', `${mo.v} · ${mo.c}`], ['30-day average', Math.round(pts.reduce((a, p) => a + p.v, 0) / pts.length)]])
        + k.ui.spark(pts.map(p => p.v), ['30 days ago', 'today'])
        + k.ui.chips(['crypto market cap', 'top 10 cryptocurrencies']) + k.ui.note('Source: alternative.me'));
      return k.say(`The index reads ${now.v}, ${now.c.toLowerCase()}. ${now.v < 25 ? 'Nerves are frayed, sir.' : now.v > 75 ? 'Rather exuberant out there.' : `A week ago it was ${wk.v}.`}`);
    },
  },
  {
    id: 'fi_coin_value', name: 'Value of crypto holdings', desc: 'What an amount of a coin is worth in pounds, dollars or euros.',
    re: new RegExp(`^(?:how much is |what(?:'s| is| are) |value of )?([\\d.,]+) (${COINS_RE})(?: worth)?(?: in| to) (pounds|pound|sterling|dollars|euros)$`),
    examples: ['how much is 0.5 bitcoin in pounds', '2 ethereum in euros', "what's 1000 dogecoin worth in dollars"],
    async run(m, k) {
      const qty = parseFloat(m[1].replace(/,/g, '')), coin = m[2].replace(/s$/, ''), cur = FIAT_OUT[m[3]];
      if (!(qty > 0)) return bad(k, 'Crypto', 'I need a quantity of coins to value.', ['how much is 0.5 bitcoin in pounds']);
      const id = COIN_IDS[coin] || await coinId(k, coin);
      const d = await cg(k, `simple/price?ids=${id}&vs_currencies=${cur}&include_24hr_change=true`);
      const p = d[id] && d[id][cur];
      if (!p) return bad(k, 'Crypto', `I couldn't price ${coin} just now.`, ['top 10 cryptocurrencies']);
      const v = qty * p, chg = d[id][cur + '_24h_change'], s = SYM[cur];
      k.panel(`${qty} ${coin.toUpperCase()}`, k.ui.h(`${k.num(qty, 8)} ${k.cap(coin)}`, `At ${s}${k.num(p, p < 1 ? 6 : 2)} per coin`)
        + k.ui.big(s + v.toLocaleString('en-GB', { maximumFractionDigits: 2, minimumFractionDigits: 2 }), cur.toUpperCase())
        + k.ui.kv([['24h change', chg != null ? pct(chg) : '—'], ['Value change today', chg != null ? s + k.num(v * chg / (100 + chg), 2) : '—']])
        + k.ui.chips([`${id.replace(/-/g, ' ')} coin chart`, 'top 10 cryptocurrencies']));
      return k.say(`${k.num(qty, 8)} ${coin} is worth about ${s === '£' ? sayGbp(v) : k.num(v, 2) + ' ' + m[3]}.`);
    },
  },

  // ======================= CURRENCIES =======================
  {
    id: 'fi_fx_rates', name: 'Exchange rates table', desc: 'Today\'s rates for a currency against the majors, with the weekly move.',
    re: new RegExp(`^(?:today'?s )?(?:(${CURRE}) )?(?:exchange|currency|fx|forex) rates(?: today)?(?: (?:for|against|in|from) (?:the )?(${CURRE}))?$`),
    examples: ['exchange rates', 'euro exchange rates', 'currency rates for the dollar'],
    async run(m, k) {
      const base = CUR[m[2] || m[1] || 'pound'];
      k.status('FETCHING EXCHANGE RATES');
      const d = await k.get(`${FX}${daysAgo(9)}..?base=${base}`, { ttl: 1800 });
      const days = Object.keys(d.rates || {}).sort();
      if (!days.length) return bad(k, 'Exchange rates', 'The exchange rate service returned nothing.', ['exchange rates']);
      const now = d.rates[days[days.length - 1]], then = d.rates[days[0]];
      const list = MAJORS.filter(c => c !== base && now[c]);
      const rows = list.map(c => [`${c} · ${NAMES[c]}`, k.num(now[c], now[c] < 10 ? 4 : 2), (1 / now[c]).toFixed(4), then[c] ? pct((now[c] / then[c] - 1) * 100, 2) : '—']);
      k.panel(`${base} RATES`, k.ui.h(`1 ${NAMES[base]} buys`, `European Central Bank reference rates, ${days[days.length - 1]}`)
        + k.ui.table(['Currency', `Per 1 ${base}`, `${base} per unit`, 'Week'], rows)
        + k.ui.chips([`how is the ${{ GBP: 'pound', EUR: 'euro', USD: 'dollar' }[base] || 'pound'} doing`, 'pound vs euro this year', 'dollar exchange rates']) + k.ui.note('Rates are published once per working day around 4pm CET.'));
      const e = base === 'EUR' ? 'USD' : 'EUR';
      return k.say(`One ${NAMES[base].toLowerCase()} buys ${k.num(now[e], 4)} ${e === 'EUR' ? 'euros' : 'dollars'} today. The full table is up.`);
    },
  },
  {
    id: 'fi_fx_history', name: 'Currency pair history', desc: 'Chart of one currency against another over a month, a year or more.',
    re: new RegExp(`^(?:chart (?:of )?|history of )?(?:the )?(${CURRE}) (?:vs|versus|against|to|and) (?:the )?(${CURRE})(?: (?:exchange rate|rate))?(?: (this year|this month|(?:over |in )?the (?:last|past) (?:year|month|week|6 months|six months|two years|2 years|five years|5 years|ten years|10 years)|history|chart|trend|since (\\d{4})))?$`),
    examples: ['pound vs euro this year', 'dollar against the yen over the last 5 years', 'gbp to pln chart', 'euro to pound since 2020'],
    async run(m, k) {
      const a = CUR[m[1]], b = CUR[m[2]], per = m[3] || 'over the last year';
      if (a === b) return bad(k, 'Exchange rate', 'Those are the same currency, sir.', ['pound vs euro this year']);
      const y = new Date().getFullYear(); let from, label;
      if (m[4]) { from = `${m[4]}-01-01`; label = 'since ' + m[4] }
      else if (/this year/.test(per)) { from = `${y}-01-01`; label = 'this year' }
      else if (/this month/.test(per)) { from = iso(new Date(y, new Date().getMonth(), 1)); label = 'this month' }
      else if (/week/.test(per)) { from = daysAgo(8); label = 'over the past week' }
      else if (/(?:^|\s)month/.test(per)) { from = daysAgo(31); label = 'over the past month' }
      else if (/6|six/.test(per)) { from = daysAgo(183); label = 'over six months' }
      else if (/two|2 years/.test(per)) { from = daysAgo(730); label = 'over two years' }
      else if (/five|5 years/.test(per)) { from = daysAgo(1826); label = 'over five years' }
      else if (/ten|10 years/.test(per)) { from = daysAgo(3652); label = 'over ten years' }
      else { from = daysAgo(365); label = 'over the past year' }
      k.status(`CHARTING ${a}/${b}`);
      const d = await k.get(`${FX}${from}..?base=${a}&symbols=${b}`, { ttl: 3600 });
      const days = Object.keys(d.rates || {}).sort(), vals = days.map(x => d.rates[x][b]);
      if (vals.length < 2) return bad(k, `${a}/${b}`, 'Not enough rate history for that period yet.', [`${m[1]} vs ${m[2]} over the last year`]);
      const first = vals[0], last = vals[vals.length - 1], ch = (last / first - 1) * 100, hi = Math.max(...vals), lo = Math.min(...vals);
      const dp = last < 10 ? 4 : 2;
      k.panel(`${a}/${b} · ${label}`, k.ui.h(`${NAMES[a]} vs ${NAMES[b]}`, `${days[0]} to ${days[days.length - 1]}`)
        + k.ui.big(last.toFixed(dp), `${b} per ${a}`, ch >= 0 ? 'up' : 'down')
        + k.ui.spark(vals, [days[0], days[days.length - 1]])
        + k.ui.kv([['Change', pct(ch, 2)], ['Start', first.toFixed(dp)], ['High', hi.toFixed(dp)], ['Low', lo.toFixed(dp)], [`1 ${b} =`, (1 / last).toFixed(4) + ' ' + a]])
        + k.ui.chips([`${m[2]} vs ${m[1]} this year`, `${m[1]} vs ${m[2]} over the last 5 years`, 'exchange rates']));
      return k.say(`The ${NAMES[a].split(' ').pop()} has ${ch >= 0 ? 'gained' : 'lost'} ${Math.abs(ch).toFixed(1)} percent against the ${NAMES[b].split(' ').pop()} ${label}, now at ${last.toFixed(dp)}.`);
    },
  },
  {
    id: 'fi_fx_strength', name: 'How a currency is doing', desc: 'A currency\'s 30-day move against the major currencies.',
    re: new RegExp(`^how(?:'s| is) (?:the )?(${CURRE}) (?:doing|performing|looking)(?: (?:this month|lately|at the moment|today))?$`),
    examples: ['how is the pound doing', "how's the euro performing lately"],
    async run(m, k) {
      const base = CUR[m[1]];
      k.status('COMPARING CURRENCIES');
      const d = await k.get(`${FX}${daysAgo(31)}..?base=${base}`, { ttl: 3600 });
      const days = Object.keys(d.rates || {}).sort();
      if (days.length < 2) return bad(k, base, 'No recent rate history came back.', ['exchange rates']);
      const a = d.rates[days[0]], b = d.rates[days[days.length - 1]];
      const moves = MAJORS.filter(c => c !== base && a[c] && b[c]).map(c => ({ c, v: (b[c] / a[c] - 1) * 100 })).sort((x, y) => y.v - x.v);
      const avg = moves.reduce((s, x) => s + x.v, 0) / moves.length;
      k.panel(`${base} · 30 DAYS`, k.ui.h(`The ${NAMES[base]} over 30 days`, 'Positive means it buys more of that currency than a month ago')
        + k.ui.big(pct(avg, 2), 'average move', avg >= 0 ? 'up' : 'down')
        + k.ui.bars(moves.map(x => ({ label: `vs ${x.c}`, value: x.v, show: pct(x.v, 2) })))
        + k.ui.chips([`${m[1]} vs ${base === 'EUR' ? 'dollar' : 'euro'} this year`, `${m[1]} exchange rates`]));
      return k.say(`Over the past month the ${m[1]} is ${avg >= 0 ? 'up' : 'down'} ${Math.abs(avg).toFixed(1)} percent on average, strongest against the ${NAMES[moves[0].c]} and weakest against the ${NAMES[moves[moves.length - 1].c]}.`);
    },
  },

  // ======================= METALS =======================
  {
    id: 'fi_metal_price', name: 'Gold and silver price', desc: 'Spot price of gold, silver, platinum, palladium or copper in pounds and dollars.',
    re: /^(?:what(?:'s| is) )?(?:the )?(?:(gold|silver|platinum|palladium|copper) (?:spot )?price|price of (gold|silver|platinum|palladium|copper)|(gold|silver|platinum|palladium|copper) per (?:ounce|gram))(?: today| now| right now)?$/,
    examples: ['gold price', 'what is the price of silver', 'platinum spot price today'],
    async run(m, k) {
      const metal = m[1] || m[2] || m[3], sym = { gold: 'XAU', silver: 'XAG', platinum: 'XPT', palladium: 'XPD', copper: 'HG' }[metal];
      k.status('CHECKING THE ' + metal.toUpperCase() + ' MARKET');
      const [p, fx] = await Promise.all([k.get('https://api.gold-api.com/price/' + sym, { ttl: 300 }), k.get(FX + 'latest?base=USD&symbols=GBP,EUR', { ttl: 3600 })]);
      if (!p || !(p.price > 0)) return bad(k, metal, `No ${metal} price came back.`, ['precious metal prices']);
      const usd = p.price, r = fx.rates.GBP, gb = usd * r, copper = sym === 'HG';
      const unit = copper ? 'pound (lb)' : 'troy ounce', perG = copper ? gb / 453.592 : gb / 31.1035;
      k.panel(`${metal.toUpperCase()} · SPOT`, k.ui.h(`${k.cap(metal)} spot price`, `Per ${unit}, updated ${p.updatedAtReadable || 'recently'}`)
        + k.ui.big(gbp(gb), 'per ' + (copper ? 'lb' : 'oz'))
        + k.ui.kv([['In dollars', '$' + k.num(usd, 2)], ['In euros', '€' + k.num(usd * fx.rates.EUR, 2)], ['Per gram', gbp(perG, copper ? 4 : 2)], ['Per kilo', gbp0(perG * 1000)], copper ? ['Per tonne', gbp0(perG * 1e6)] : ['1 oz bar', gbp0(gb)]])
        + k.ui.chips(['precious metal prices', 'gold price', 'silver price']) + k.ui.note('Source: gold-api.com spot prices, converted at ECB rates.'));
      return k.say(`${k.cap(metal)} is trading at ${sayGbp0(gb)} per ${copper ? 'pound weight' : 'ounce'}, or ${k.num(usd, 0)} dollars.`);
    },
  },
  {
    id: 'fi_metals_all', name: 'Precious metals board', desc: 'Gold, silver, platinum, palladium and copper at a glance.',
    re: /^(?:(?:precious )?metals? prices|(?:show )?(?:the )?(?:precious )?metals board|how are (?:the )?(?:precious )?metals doing|(?:gold and silver|bullion) prices?)(?: today)?$/,
    examples: ['precious metal prices', 'gold and silver prices', 'how are precious metals doing'],
    async run(m, k) {
      k.status('READING THE BULLION BOARD');
      const syms = [['Gold', 'XAU'], ['Silver', 'XAG'], ['Platinum', 'XPT'], ['Palladium', 'XPD'], ['Copper', 'HG']];
      const [fx, ...ps] = await Promise.all([k.get(FX + 'latest?base=USD&symbols=GBP', { ttl: 3600 }), ...syms.map(([, s]) => k.get('https://api.gold-api.com/price/' + s, { ttl: 300 }).catch(() => null))]);
      const r = fx.rates.GBP, rows = syms.map(([n, s], i) => ps[i] && ps[i].price ? [n, s === 'HG' ? 'lb' : 'troy oz', gbp(ps[i].price * r), '$' + k.num(ps[i].price, 2), gbp(ps[i].price * r / (s === 'HG' ? 453.592 : 31.1035), s === 'HG' ? 4 : 2)] : null).filter(Boolean);
      if (!rows.length) return bad(k, 'Metals', 'The metals feed is not answering.', ['gold price']);
      const g = ps[0] && ps[1] ? ps[0].price / ps[1].price : null;
      k.panel('METALS BOARD', k.ui.h('Precious and base metals', 'Spot prices')
        + k.ui.table(['Metal', 'Unit', 'GBP', 'USD', 'Per gram'], rows)
        + k.ui.kv([['Gold/silver ratio', g ? g.toFixed(1) : '—'], ['£ per $', r.toFixed(4)]])
        + k.ui.chips(['gold price', 'silver price', 'copper price']));
      return k.say(ps[0] ? `Gold is at ${sayGbp0(ps[0].price * r)} an ounce${ps[1] ? `, silver at ${sayGbp(ps[1].price * r)}` : ''}.` : 'The metals board is up.');
    },
  },

  // ======================= ECONOMY (World Bank) =======================
  {
    id: 'fi_inflation', name: 'Inflation by country', desc: 'Annual consumer price inflation for any country, World Bank data.',
    re: /^(?:what(?:'s| is| was) )?(?:the )?(?:annual )?inflation(?: rate)? (?:in|for|of) (?:the )?([a-z][a-z .'-]+?)(?: over the years| history| by year)?$|^([a-z][a-z .'-]+?) inflation (?:rate|history|figures)$/,
    examples: ['inflation in the uk', 'what was the inflation rate in poland', 'japan inflation rate'],
    async run(m, k) {
      const place = (m[1] || m[2]).trim();
      k.status('CONSULTING THE WORLD BANK');
      const r = await indicator(k, place, 'FP.CPI.TOTL.ZG', 'Inflation', '%', [`gdp of ${place}`, `unemployment in ${place}`, 'biggest economies']);
      if (!r || !r.last) return;
      return k.say(`Inflation in ${r.name} was ${r.last.v.toFixed(1)} percent in ${r.last.year}${r.prev ? (r.last.v.toFixed(1) === r.prev.v.toFixed(1) ? ', the same as the year before' : `, ${r.last.v < r.prev.v ? 'down' : 'up'} from ${r.prev.v.toFixed(1)} the year before`) : ''}.`);
    },
  },
  {
    id: 'fi_gdp', name: 'GDP by country', desc: 'Size of an economy and its growth rate, World Bank data.',
    re: /^(?:what(?:'s| is) )?(?:the )?(?:gdp|economy size|size of the economy|gross domestic product) (?:of|in|for) (?:the )?([a-z][a-z .'-]+?)$|^([a-z][a-z .'-]+?) gdp(?: growth)?$|^gdp growth (?:in|for|of) (?:the )?([a-z][a-z .'-]+?)$/,
    examples: ['gdp of germany', 'uk gdp', 'gdp growth in india'],
    async run(m, k) {
      const place = (m[1] || m[2] || m[3]).trim();
      k.status('CONSULTING THE WORLD BANK');
      const c = await wbCountry(k, place);
      if (!c) return bad(k, 'GDP', `I couldn't find a country called ${place}.`, ['biggest economies']);
      const [g, gr, pc] = await Promise.all([wbSeries(k, c.id, 'NY.GDP.MKTP.CD'), wbSeries(k, c.id, 'NY.GDP.MKTP.KD.ZG'), wbSeries(k, c.id, 'NY.GDP.PCAP.CD')]);
      if (!g.pts.length) return bad(k, 'GDP', `The World Bank has no GDP figures for ${place}.`, ['biggest economies']);
      const last = g.pts[g.pts.length - 1], gl = gr.pts[gr.pts.length - 1], pl = pc.pts[pc.pts.length - 1], name = c.name || g.name;
      k.panel('GDP · ' + g.name, k.ui.h(`${g.name}: gross domestic product`, `Current US dollars, ${g.pts[0].year} to ${last.year}`)
        + k.ui.big(bigMoney(last.v), String(last.year))
        + k.ui.kv([['Real growth', gl ? `${pct(gl.v)} (${gl.year})` : '—'], ['Per person', pl ? '$' + k.num(pl.v, 0) : '—'], ['In ' + g.pts[0].year, bigMoney(g.pts[0].v)]])
        + k.ui.spark(g.pts.map(p => p.v), [String(g.pts[0].year), String(last.year)])
        + (gr.pts.length ? k.ui.p('Real GDP growth by year') + k.ui.bars(gr.pts.slice(-10).reverse().map(p => ({ label: String(p.year), value: p.v, show: pct(p.v) }))) : '')
        + k.ui.chips([`inflation in ${place}`, `unemployment in ${place}`, 'biggest economies']) + k.ui.note('Source: World Bank Open Data.'));
      return k.say(`${k.cap(name)}'s economy was worth ${bigMoney(last.v).replace('$', '')} dollars in ${last.year}${gl ? `, with growth of ${gl.v.toFixed(1)} percent` : ''}.`);
    },
  },
  {
    id: 'fi_unemployment', name: 'Unemployment by country', desc: 'Unemployment rate over time, World Bank (ILO) data.',
    re: /^(?:what(?:'s| is| was) )?(?:the )?unemployment(?: rate)? (?:in|for|of) (?:the )?([a-z][a-z .'-]+?)$|^([a-z][a-z .'-]+?) unemployment(?: rate)?$/,
    examples: ['unemployment in spain', 'uk unemployment rate', "what's the unemployment rate in the us"],
    async run(m, k) {
      const place = (m[1] || m[2]).trim();
      k.status('CONSULTING THE WORLD BANK');
      const r = await indicator(k, place, 'SL.UEM.TOTL.ZS', 'Unemployment', '%', [`inflation in ${place}`, `gdp of ${place}`]);
      if (!r || !r.last) return;
      return k.say(`Unemployment in ${r.name} was ${r.last.v.toFixed(1)} percent in ${r.last.year}.`);
    },
  },
  {
    id: 'fi_biggest_economies', name: 'Biggest economies', desc: 'The world\'s largest economies by GDP, as a bar chart.',
    re: /^(?:what are )?(?:the )?(?:world'?s )?(?:biggest|largest|top) (?:10 |ten |20 )?economies(?: in the world| by gdp)?$|^(?:gdp|economy) (?:league table|rankings?)$/,
    examples: ['biggest economies', "world's largest economies", 'gdp rankings'],
    async run(m, k) {
      k.status('RANKING THE ECONOMIES');
      const [cs, d] = await Promise.all([
        k.get('https://api.worldbank.org/v2/country?format=json&per_page=400', { ttl: 86400 * 7 }),
        k.get(`https://api.worldbank.org/v2/country/all/indicator/NY.GDP.MKTP.CD?format=json&per_page=2000&mrnev=1`, { ttl: 86400 }),
      ]);
      const real = new Set((cs[1] || []).filter(c => c.region && c.region.value !== 'Aggregates').map(c => c.id));
      const rows = (d[1] || []).filter(x => x.value && real.has(x.countryiso3code)).sort((a, b) => b.value - a.value).slice(0, 15);
      if (!rows.length) return bad(k, 'Economies', 'The World Bank returned no GDP figures.', ['uk gdp']);
      k.panel('BIGGEST ECONOMIES', k.ui.h('Largest economies by GDP', 'Current US dollars, latest year available')
        + k.ui.bars(rows.map(r => ({ label: r.country.value, value: r.value, show: bigMoney(r.value) + ' · ' + r.date })))
        + k.ui.chips(['uk gdp', 'gdp of china', 'inflation in the uk']) + k.ui.note('Source: World Bank Open Data.'));
      const uk = rows.findIndex(r => r.countryiso3code === 'GBR');
      return k.say(`${rows[0].country.value} is the largest economy, then ${rows[1].country.value} and ${rows[2].country.value}.${uk >= 0 ? ` The UK ranks ${uk + 1}${['st', 'nd', 'rd'][uk] || 'th'}.` : ''}`);
    },
  },

  // ======================= CALCULATORS =======================
  {
    id: 'fi_mortgage', name: 'Mortgage calculator', desc: 'Monthly repayment, total interest and a balance chart for any mortgage.',
    re: /^(?:monthly )?mortgage (?:repayments?|payments?|calculator|costs?)(?: (?:on|for|of) (?:a )?(.+))?$|^(?:what (?:would|are|is) )?(?:the )?(?:monthly )?(?:repayments?|payments?) (?:be )?on (?:a )?(.+? mortgage.*)$/,
    examples: ['mortgage repayments on 250k at 4.5% over 25 years', 'mortgage calculator', 'what would the repayments be on a 180000 mortgage at 5 percent'],
    async run(m, k) {
      const s = words(m[1] || m[2] || '');
      const P = money(stripTerms(s)), rate = pctOf(s) ?? 4.5, yrs = yearsOf(s) ?? 25;
      if (!(P > 0)) return bad(k, 'Mortgage', 'Tell me the amount, say: mortgage repayments on 250k at 4.5 percent over 25 years.', ['mortgage repayments on 250k at 4.5% over 25 years', 'mortgage repayments on 150000 at 5% over 30 years']);
      const n = Math.round(yrs * 12), pay = annuity(P, rate, n), total = pay * n, r = rate / 1200;
      const bal = []; let b = P; for (let y = 0; y <= yrs; y++) { bal.push(b); for (let i = 0; i < 12 && b > 0; i++) b = b * (1 + r) - pay; b = Math.max(b, 0) }
      const alt = [rate - 1, rate - .5, rate, rate + .5, rate + 1].filter(x => x > 0);
      k.panel('MORTGAGE', k.ui.h(`${gbp0(P)} over ${yrs} years at ${rate}%`, 'Capital and interest repayment')
        + k.ui.big(gbp(pay), 'per month')
        + k.ui.kv([['Total repaid', gbp0(total)], ['Total interest', gbp0(total - P)], ['Interest only', gbp(P * r) + '/mo'], ['Interest share', ((total - P) / total * 100).toFixed(0) + '%']])
        + k.ui.p('Balance outstanding') + k.ui.spark(bal, ['today', `year ${yrs}`])
        + k.ui.table(['Rate', 'Monthly', 'Total interest'], alt.map(x => [x.toFixed(2) + '%', gbp(annuity(P, x, n)), gbp0(annuity(P, x, n) * n - P)]))
        + k.ui.chips([`mortgage repayments on ${P} at ${rate}% over ${yrs === 25 ? 30 : 25} years`, `mortgage repayments on ${P} at ${(rate + 1).toFixed(1)}% over ${yrs} years`]) + k.ui.note('Guide only. Excludes fees and assumes a fixed rate for the whole term.'));
      return k.say(`That comes to ${sayGbp(pay)} a month, with ${sayGbp0(total - P)} of interest over ${yrs} years.`);
    },
  },
  {
    id: 'fi_loan', name: 'Loan repayment calculator', desc: 'Monthly payments and total cost of a personal or car loan.',
    re: /^(?:car |personal |business )?loan (?:repayments?|payments?|calculator|cost)(?: (?:on|for|of) (?:a )?(.+))?$|^(?:monthly )?(?:repayments?|payments?) on (?:a )?(.+? loan.*)$/,
    examples: ['loan repayments on 15000 at 7% over 5 years', 'car loan calculator', 'repayments on a 8000 loan over 36 months'],
    async run(m, k) {
      const s = words(m[1] || m[2] || '');
      const P = money(stripTerms(s)), rate = pctOf(s) ?? 7.9, yrs = yearsOf(s) ?? 5;
      if (!(P > 0)) return bad(k, 'Loan', 'Tell me the amount, say: loan repayments on 15000 at 7 percent over 5 years.', ['loan repayments on 15000 at 7% over 5 years', 'loan repayments on 5000 at 9% over 3 years']);
      const n = Math.round(yrs * 12), pay = annuity(P, rate, n), total = pay * n;
      k.panel('LOAN', k.ui.h(`${gbp0(P)} over ${n} months at ${rate}% APR`, 'Fixed monthly repayments')
        + k.ui.big(gbp(pay), 'per month')
        + k.ui.kv([['Total repaid', gbp(total)], ['Interest', gbp(total - P)], ['Months', n]])
        + k.ui.bars([12, 24, 36, 48, 60, 84].map(t => ({ label: `${t} months`, value: annuity(P, rate, t), show: `${gbp(annuity(P, rate, t))} · interest ${gbp0(annuity(P, rate, t) * t - P)}` })))
        + k.ui.chips([`loan repayments on ${P} at ${rate}% over 3 years`, `loan repayments on ${P} at ${rate}% over 7 years`]) + k.ui.note('Rate treated as a simple annual rate compounded monthly. Guide only.'));
      return k.say(`That's ${sayGbp(pay)} a month for ${n} months, costing ${sayGbp0(total - P)} in interest.`);
    },
  },
  {
    id: 'fi_compound', name: 'Compound interest', desc: 'How savings or investments grow, with optional monthly contributions.',
    re: /^compound interest(?: (?:on|for|of))? (.+)$|^how much (?:will|would) (.+?) (?:grow to|be worth)(.*)$/,
    examples: ['compound interest on 10000 at 5% for 10 years', 'how much will 5000 grow to at 4% over 20 years adding 200 a month'],
    async run(m, k) {
      const s = words(m[0]);
      const mo = s.match(/(?:adding|plus|with|and|contributing|saving|putting in)\s*£?([\d,.]+k?)\s*(?:a|per|every|each)\s*month/);
      const base = stripTerms(s.replace(mo ? mo[0] : '', ' ')).replace(/^compound interest/, '');
      const P = money(base), rate = pctOf(s) ?? 5, yrs = yearsOf(s) ?? 10, c = mo ? money(mo[1]) : 0;
      if (!(P >= 0) || isNaN(P)) return bad(k, 'Compound interest', 'Give me a starting amount, a rate and a number of years.', ['compound interest on 10000 at 5% for 10 years']);
      const r = rate / 1200, n = Math.round(yrs * 12), vals = [];
      let b = P; for (let i = 0; i <= n; i++) { if (i % 12 === 0) vals.push(b); b = b * (1 + r) + c }
      const fv = vals[vals.length - 1], paid = P + c * n;
      k.panel('COMPOUND INTEREST', k.ui.h(`${gbp0(P)} at ${rate}% for ${yrs} years`, c ? `Plus ${gbp0(c)} a month, compounded monthly` : 'Compounded monthly')
        + k.ui.big(gbp0(fv), 'final value', 'up')
        + k.ui.kv([['Paid in', gbp0(paid)], ['Interest earned', gbp0(fv - paid)], ['Growth', ((fv / (paid || 1) - 1) * 100).toFixed(0) + '%']])
        + k.ui.spark(vals, ['today', `year ${yrs}`])
        + k.ui.bars(vals.map((v, i) => ({ i, v })).filter(x => x.i && (x.i % Math.max(1, Math.round(yrs / 8)) === 0 || x.i === vals.length - 1)).map(x => ({ label: `Year ${x.i}`, value: x.v, show: gbp0(x.v) })))
        + k.ui.chips([`compound interest on ${P} at ${rate + 2}% for ${yrs} years`, `compound interest on ${P} at ${rate}% for ${yrs * 2} years`]) + k.ui.note('Before tax and inflation.'));
      return k.say(`After ${yrs} years you'd have about ${sayGbp0(fv)}, of which ${sayGbp0(fv - paid)} is interest.`);
    },
  },
  {
    id: 'fi_savings_goal', name: 'Savings goal', desc: 'How much to save each month to reach a target, or how long it will take.',
    re: /^(?:savings goal|saving goal|save up)(?: (?:of|for))? (.+)$|^how (?:much|long) (?:do i need|should i|would it take|will it take)(?: me)? to save (?:up )?(?:for )?(.+)$/,
    examples: ['savings goal of 20000 in 3 years', 'how much do i need to save for 10000 in 18 months', 'how long will it take to save 5000 at 250 a month'],
    async run(m, k) {
      const s = words(m[0]);
      const mo = s.match(/(?:at|with|saving|putting away)?\s*£?([\d,.]+k?)\s*(?:a|per|every|each)\s*month/);
      const target = money(stripTerms(s.replace(mo ? mo[0] : '', ' '))), rate = pctOf(s) ?? 0, yrs = yearsOf(s), r = rate / 1200;
      if (!(target > 0)) return bad(k, 'Savings goal', 'Tell me the target, say: savings goal of 20000 in 3 years.', ['savings goal of 20000 in 3 years', 'how long will it take to save 5000 at 250 a month']);
      if (mo && !yrs) {
        const c = money(mo[1]); let b = 0, n = 0; while (b < target && n < 1200) { b = b * (1 + r) + c; n++ }
        if (n >= 1200) return bad(k, 'Savings goal', 'At that rate it would take over a century, sir.', ['savings goal of 20000 in 3 years']);
        const done = new Date(); done.setMonth(done.getMonth() + n);
        k.panel('SAVINGS GOAL', k.ui.h(`${gbp0(target)} at ${gbp0(c)} a month`, rate ? `Earning ${rate}% a year` : 'Without interest')
          + k.ui.big(n >= 24 ? (n / 12).toFixed(1) + ' years' : n + ' months', 'to reach your goal', 'up')
          + k.ui.kv([['Target date', done.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })], ['Months', n], ['Paid in', gbp0(c * n)]])
          + k.ui.bars([c * 0.5, c, c * 1.5, c * 2].map(x => { let bb = 0, nn = 0; while (bb < target && nn < 1200) { bb = bb * (1 + r) + x; nn++ } return { label: gbp0(x) + '/mo', value: nn, show: nn + ' months' } }))
          + k.ui.chips([`savings goal of ${target} in 2 years`]));
        return k.say(`Saving ${sayGbp0(c)} a month, you'd reach ${sayGbp0(target)} in ${n} months, around ${done.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}.`);
      }
      const years = yrs || 2, n = Math.round(years * 12), need = r ? target * r / (Math.pow(1 + r, n) - 1) : target / n;
      k.panel('SAVINGS GOAL', k.ui.h(`${gbp0(target)} in ${n} months`, rate ? `Earning ${rate}% a year` : 'Without interest. Add a rate, e.g. "at 4%".')
        + k.ui.big(gbp(need), 'per month', 'up')
        + k.ui.kv([['Per week', gbp(need * 12 / 52)], ['Per day', gbp(need * 12 / 365)], ['You pay in', gbp0(need * n)], ['Interest', gbp0(target - need * n)]])
        + k.ui.bars([1, 2, 3, 5].map(y => ({ label: `${y} year${y > 1 ? 's' : ''}`, value: r ? target * r / (Math.pow(1 + r, y * 12) - 1) : target / (y * 12), show: gbp(r ? target * r / (Math.pow(1 + r, y * 12) - 1) : target / (y * 12)) + '/mo' })))
        + k.ui.chips([`savings goal of ${target} in ${years} years at 4%`, `how long will it take to save ${target} at 300 a month`]));
      return k.say(`You'd need to put away ${sayGbp(need)} a month for ${n} months.`);
    },
  },
  {
    id: 'fi_take_home', name: 'UK take-home pay', desc: 'Salary after income tax and National Insurance, UK 2026/27 (England, Wales, NI).',
    re: /^(?:what(?:'s| is| would be) (?:my |the )?)?(?:take[ -]home|net) (?:pay|salary|income) (?:on|for|from|of) (?:a )?(.+?)(?: salary| a year| per year| per annum)?$|^(?:salary|wage|pay) after tax (?:on|for|of) (?:a )?(.+)$|^(?:how much is )?([£\d][\d,.k]*(?: ?k| thousand| grand)?(?: pounds)?)(?: a year)? (?:salary )?after tax$/,
    examples: ['take home pay on 45000', 'salary after tax on 120k', '£60k after tax', 'net pay for 32000 with 5% pension'],
    async run(m, k) {
      const s = words(m[0]), pens = /pension/.test(s) ? pctOf(s) || 0 : 0;
      const g = money((m[1] || m[2] || m[3]).replace(/with .*$/, ''));
      if (!(g > 0)) return bad(k, 'Take-home pay', 'Tell me the salary, say: take home pay on 45000.', ['take home pay on 45000', 'salary after tax on 120k']);
      const pen = g * pens / 100, gross = g - pen;            // treated as salary sacrifice
      const pa = gross > 100000 ? Math.max(0, 12570 - (gross - 100000) / 2) : 12570;
      const ti = Math.max(0, gross - pa);
      const basic = Math.min(ti, 37700) * .2, higher = Math.max(0, Math.min(gross > 125140 ? 125140 - pa : ti, ti) - 37700) * .4, add = Math.max(0, gross - 125140) * .45;
      const tax = basic + higher + add, ni = Math.max(0, Math.min(gross, 50270) - 12570) * .08 + Math.max(0, gross - 50270) * .02;
      const net = gross - tax - ni, marg = gross > 125140 ? 47 : gross > 100000 ? 62 : gross > 50270 ? 42 : gross > 12570 ? 28 : 0;
      k.panel('TAKE-HOME PAY', k.ui.h(`${gbp0(g)} salary`, 'UK tax year 2026/27 · England, Wales and Northern Ireland')
        + k.ui.big(gbp0(net), 'a year', 'up')
        + k.ui.kv([['Monthly', gbp(net / 12)], ['Weekly', gbp(net / 52)], ['Income tax', gbp0(tax)], ['National Insurance', gbp0(ni)], pen ? ['Pension', gbp0(pen)] : null, ['Personal allowance', gbp0(pa)], ['Marginal rate', marg + '%'], ['Effective tax', ((tax + ni) / g * 100).toFixed(1) + '%']])
        + k.ui.bars([{ label: 'Take home', value: net, show: gbp0(net) }, { label: 'Income tax', value: tax, show: gbp0(tax) }, { label: 'National Insurance', value: ni, show: gbp0(ni) }, ...(pen ? [{ label: 'Pension', value: pen, show: gbp0(pen) }] : [])])
        + k.ui.table(['Band', 'Rate', 'Tax'], [['Basic (to £50,270)', '20%', gbp0(basic)], ['Higher (to £125,140)', '40%', gbp0(higher)], ['Additional', '45%', gbp0(add)]])
        + k.ui.chips([`take home pay on ${Math.round(g * 1.1)}`, `take home pay on ${g} with 5% pension`]) + k.ui.note('Excludes student loans and Scottish rates; pension treated as salary sacrifice. Guide only.'));
      return k.say(`On ${sayGbp0(g)} you'd take home about ${sayGbp0(net)} a year, roughly ${sayGbp0(net / 12)} a month.`);
    },
  },
  {
    id: 'fi_vat', name: 'VAT add or remove', desc: 'Adds 20% UK VAT to a net price or strips it from a gross one.',
    re: /^(?:add|plus|put) vat (?:to|on) (.+)$|^(?:remove|take off|take|minus|strip|deduct|exclude) (?:the )?vat (?:from|off|on) (.+)$|^(?:how much )?vat (?:on|in) (.+)$/,
    examples: ['add vat to 1250', 'remove vat from 600', 'vat on 89.99'],
    async run(m, k) {
      const add = !!m[1], inc = !!m[2], v = money(m[1] || m[2] || m[3]);
      if (!(v > 0)) return bad(k, 'VAT', 'I need an amount, say: add vat to 1250.', ['add vat to 1250', 'remove vat from 600']);
      const net = inc ? v / 1.2 : v, vat = net * .2, gross = net + vat;
      k.panel('VAT · 20%', k.ui.h(inc ? `${gbp(v)} including VAT` : `${gbp(v)} before VAT`, 'UK standard rate, 20%')
        + k.ui.big(gbp(inc ? net : add ? gross : vat), inc ? 'ex VAT' : add ? 'inc VAT' : 'VAT')
        + k.ui.kv([['Net', gbp(net)], ['VAT', gbp(vat)], ['Gross', gbp(gross)], ['Reduced rate 5%', gbp(net * 1.05)]])
        + k.ui.chips([`add vat to ${k.num(gross, 2).replace(/,/g, '')}`, `remove vat from ${k.num(v, 2).replace(/,/g, '')}`]));
      return k.say(inc ? `Without VAT that's ${sayGbp(net)}; the VAT was ${sayGbp(vat)}.` : add ? `With VAT that's ${sayGbp(gross)}, of which ${sayGbp(vat)} is VAT.` : `The VAT on ${sayGbp(v)} is ${sayGbp(vat)}, making ${sayGbp(gross)}.`);
    },
  },
  {
    id: 'fi_pct_change', name: 'Percentage change', desc: 'The percentage increase or decrease between two numbers.',
    re: /^(?:what(?:'s| is) the )?(?:percentage|percent|%) (?:change|increase|decrease|difference|rise|drop|fall) (?:from|between) £?([\d,.]+) (?:to|and) £?([\d,.]+)$/,
    examples: ['percentage change from 80 to 100', "what's the percentage increase from 1450 to 1720"],
    async run(m, k) {
      const a = parseFloat(m[1].replace(/,/g, '')), b = parseFloat(m[2].replace(/,/g, ''));
      if (!isFinite(a) || !isFinite(b) || a === 0) return bad(k, 'Percentage change', 'I need two numbers, and the first cannot be zero.', ['percentage change from 80 to 100']);
      const ch = (b - a) / Math.abs(a) * 100, diff = (Math.abs(b - a) / ((a + b) / 2)) * 100;
      k.panel('PERCENTAGE CHANGE', k.ui.h(`${k.num(a, 2)} to ${k.num(b, 2)}`, ch >= 0 ? 'An increase' : 'A decrease')
        + k.ui.big(pct(ch, 2), '', ch >= 0 ? 'up' : 'down')
        + k.ui.kv([['Difference', k.num(b - a, 2)], ['Ratio', (b / a).toFixed(3) + '×'], ['Reverse change', pct((a - b) / Math.abs(b || 1) * 100, 2)], ['% difference', diff.toFixed(2) + '%']])
        + k.ui.bars([{ label: 'From', value: a, show: k.num(a, 2) }, { label: 'To', value: b, show: k.num(b, 2) }]));
      return k.say(`That's ${ch >= 0 ? 'an increase' : 'a decrease'} of ${Math.abs(ch).toFixed(1)} percent.`);
    },
  },
  {
    id: 'fi_percent_of', name: 'Percent of a number', desc: 'Works out X percent of Y, and what remains.',
    re: /^(?:what(?:'s| is) |calculate )?([\d.]+) ?(?:%|percent|per cent) of £?([\d,.]+k?)$/,
    examples: ['what is 15 percent of 240', '12.5% of 86'],
    async run(m, k) {
      const p = parseFloat(m[1]), v = money(m[2]);
      if (!isFinite(p) || !isFinite(v)) return bad(k, 'Percent', 'I need a percentage and an amount.', ['what is 15 percent of 240']);
      const r = v * p / 100;
      k.panel(`${p}% OF ${k.num(v, 2)}`, k.ui.h(`${p}% of ${k.num(v, 2)}`, '')
        + k.ui.big(k.num(r, 2))
        + k.ui.kv([['Plus ' + p + '%', k.num(v + r, 2)], ['Minus ' + p + '%', k.num(v - r, 2)], ['Remaining share', (100 - p) + '%']]));
      return k.say(`${p} percent of ${k.num(v, 2)} is ${k.num(r, 2)}.`);
    },
  },
  {
    id: 'fi_tip_split', name: 'Tip and bill split', desc: 'Adds a tip and splits the bill between people.',
    re: /^split (?:the |a )?(?:bill|cheque|check)?(?: (?:of|for))? ?£?([\d,.]+)(.*)$|^(?:work out (?:the |a )?)?tip (?:on|for) (?:a )?(?:bill of )?£?([\d,.]+)(.*)$/,
    examples: ['split the bill of 120 between 4', 'tip on 85 for 3 people', 'split 240 six ways with 10 percent tip'],
    async run(m, k) {
      const bill = parseFloat((m[1] || m[3]).replace(/,/g, '')), rest = words(m[2] || m[4] || '');
      const pm = rest.match(/(?:between|among|for|by)\s+(\d+)|(\d+)\s*(?:ways|people|of us|persons)/), people = pm ? +(pm[1] || pm[2]) : 1;
      const tp = pctOf(rest) ?? (m[3] ? 12.5 : /tip/.test(rest) ? 12.5 : 0);
      if (!(bill > 0) || !(people >= 1)) return bad(k, 'Bill', 'I need the bill amount, say: split the bill of 120 between 4.', ['split the bill of 120 between 4']);
      const tip = bill * tp / 100, total = bill + tip, each = total / people;
      k.panel('BILL SPLIT', k.ui.h(`${gbp(bill)} bill${people > 1 ? ` for ${people}` : ''}`, tp ? `With a ${tp}% tip` : 'No tip added')
        + k.ui.big(gbp(each), people > 1 ? 'each' : 'total')
        + k.ui.kv([['Tip', gbp(tip)], ['Total', gbp(total)], ['People', people], ['Rounded up each', gbp(Math.ceil(each))]])
        + k.ui.table(['Tip', 'Total', 'Each'], [0, 10, 12.5, 15, 20].map(t => [t + '%', gbp(bill * (1 + t / 100)), gbp(bill * (1 + t / 100) / people)])));
      return k.say(people > 1 ? `That's ${sayGbp(each)} each, ${sayGbp(total)} in total${tp ? ` including a ${tp} percent tip` : ''}.` : `With a ${tp} percent tip of ${sayGbp(tip)}, the total is ${sayGbp(total)}.`);
    },
  },
  {
    id: 'fi_roi', name: 'Return on investment', desc: 'ROI and annualised return from what you put in and what you got back.',
    re: /^(?:roi|return on investment|r o i)(?: (?:on|for|of))? (.+)$/,
    examples: ['roi on 5000 returning 6500', 'return on investment of 2000 to 2600 over 2 years'],
    async run(m, k) {
      const s = words(m[1]), yrs = yearsOf(s), nums = amounts(s.replace(/\d+(?:\.\d+)?\s*(?:years?|yrs?|months?)/g, ' '));
      if (nums.length < 2 || !(nums[0] > 0)) return bad(k, 'ROI', 'I need what you put in and what you got back, say: roi on 5000 returning 6500.', ['roi on 5000 returning 6500']);
      const cost = nums[0], back = /profit|gain|made/.test(s) && !/returning|worth|sold|to /.test(s) ? cost + nums[1] : nums[1];
      const roi = (back - cost) / cost * 100, ann = yrs ? (Math.pow(back / cost, 1 / yrs) - 1) * 100 : null;
      k.panel('RETURN ON INVESTMENT', k.ui.h(`${gbp0(cost)} in, ${gbp0(back)} out`, yrs ? `Over ${yrs} years` : '')
        + k.ui.big(pct(roi), 'ROI', roi >= 0 ? 'up' : 'down')
        + k.ui.kv([['Gain', gbp(back - cost)], ['Multiple', (back / cost).toFixed(2) + '×'], ann != null ? ['Annualised', pct(ann, 2)] : null])
        + k.ui.bars([{ label: 'Invested', value: cost, show: gbp0(cost) }, { label: 'Returned', value: back, show: gbp0(back) }]));
      return k.say(`That's a return of ${roi.toFixed(1)} percent${ann != null ? `, or ${ann.toFixed(1)} percent a year` : ''}.`);
    },
  },
  {
    id: 'fi_break_even', name: 'Break-even point', desc: 'Units and sales needed to cover fixed costs.',
    re: /^(?:what(?:'s| is) (?:the |my )?)?break[ -]?even(?: point)?(?: (?:for|on|with|if|at))? (.+)$/,
    examples: ['break even with fixed costs 5000 price 50 and cost 30', 'break even point for overheads of 12000 selling at 1500 with unit cost 900'],
    async run(m, k) {
      const s = words(m[1]);
      const fx = s.match(/(?:fixed(?: costs?)?|overheads?|rent)\s*(?:of|is|are|at)?\s*£?([\d,.]+k?)/);
      let fixed = fx ? money(fx[1]) : null; const s2 = fx ? s.replace(fx[0], ' ') : s;
      const grab2 = re => { const x = s2.match(re); return x ? money(x[1]) : null };
      let price = grab2(/(?:price|selling(?: price)?|sell(?:ing)? (?:at|for)|sells? (?:at|for)|charge)\s*(?:of|is|at)?\s*£?([\d,.]+k?)/);
      let cost = grab2(/(?:unit cost|variable cost|cost per unit|costs?)\s*(?:of|is|at)?\s*£?([\d,.]+k?)/);
      const nums = amounts(s);
      if (fixed == null || price == null || cost == null) { if (nums.length >= 3) [fixed, price, cost] = nums }
      if (!(fixed > 0 && price > 0 && cost >= 0)) return bad(k, 'Break-even', 'I need fixed costs, a selling price and a unit cost.', ['break even with fixed costs 5000 price 50 and cost 30']);
      if (price <= cost) return bad(k, 'Break-even', 'The price is below the unit cost, so you would never break even, sir.', ['break even with fixed costs 5000 price 50 and cost 30']);
      const cm = price - cost, units = fixed / cm, sales = Math.ceil(units) * price;
      k.panel('BREAK-EVEN', k.ui.h('Break-even point', `Fixed ${gbp0(fixed)} · price ${gbp(price)} · unit cost ${gbp(cost)}`)
        + k.ui.big(k.num(Math.ceil(units), 0), 'units')
        + k.ui.kv([['Sales needed', gbp0(sales)], ['Contribution / unit', gbp(cm)], ['Contribution margin', (cm / price * 100).toFixed(1) + '%']])
        + k.ui.table(['Units', 'Revenue', 'Profit'], [0.5, 1, 1.5, 2].map(f => { const u = Math.ceil(units * f); return [u, gbp0(u * price), gbp0(u * cm - fixed)] })));
      return k.say(`You break even at ${Math.ceil(units)} units, about ${sayGbp0(sales)} in sales.`);
    },
  },
];
export default skills;
