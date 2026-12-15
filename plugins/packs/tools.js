// Everyday tools and converters: units, calculator, percentages, number tricks, colours,
// passwords, QR codes, encoders, network and device info, stopwatch and tally counter.
// Mostly local code; the few APIs used are free, keyless and send CORS headers.
export const category = 'tools';

// ---------- shared helpers ----------
const N = String.raw`(-?\d[\d,]*(?:\.\d+)?|-?\.\d+)`;
const pn = s => (s === 'a' || s === 'an' || s === 'one') ? 1 : parseFloat(String(s).replace(/,/g, ''));
const hasDom = () => typeof document !== 'undefined' && typeof window !== 'undefined';
// Recover the user's original capitalisation for a captured group (the regex sees lowercase).
const orig = (s, ctx) => { const t = ctx && ctx.text; if (!t || !s) return s; const i = t.toLowerCase().indexOf(s); return i < 0 ? s : t.slice(i, i + s.length) };
function fmt(v, sig = 8) {
  if (typeof v === 'bigint') return v.toLocaleString('en-GB');
  if (!isFinite(v)) return v > 0 ? 'infinity' : v < 0 ? 'minus infinity' : 'undefined';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e15 || a < 1e-6) { const [m, e] = v.toExponential(Math.min(sig - 1, 5)).split('e'); return `${Number(m)} × 10^${+e}` }
  return Number(v.toPrecision(sig)).toLocaleString('en-GB', { maximumFractionDigits: 10 });
}
const say4 = v => Math.abs(v) >= 1000 && Math.abs(v) < 1e15 ? fmt(Math.round(v), 15) : fmt(v, 4);
const isNum = v => typeof v === 'number' && isFinite(v);

// ---------- unit engine ----------
// [dimension, factor to base unit (or [toBase, fromBase] functions), symbol, singular, plural, ...extra aliases]
const UNITS = [
  // length (metre)
  ['length', 1e-9, 'nm', 'nanometre', 'nanometres'],
  ['length', 1e-6, 'µm', 'micrometre', 'micrometres', 'micron', 'microns', 'um'],
  ['length', 1e-3, 'mm', 'millimetre', 'millimetres'],
  ['length', 1e-2, 'cm', 'centimetre', 'centimetres'],
  ['length', 1, 'm', 'metre', 'metres'],
  ['length', 1e3, 'km', 'kilometre', 'kilometres', 'kms', 'klick', 'klicks'],
  ['length', 0.0254, 'in', 'inch', 'inches'],
  ['length', 0.3048, 'ft', 'foot', 'feet'],
  ['length', 0.9144, 'yd', 'yard', 'yards', 'yds'],
  ['length', 1609.344, 'mi', 'mile', 'miles'],
  ['length', 1852, 'nmi', 'nautical mile', 'nautical miles'],
  ['length', 201.168, 'fur', 'furlong', 'furlongs'],
  ['length', 9.4607e15, 'ly', 'light year', 'light years', 'light-year', 'light-years'],
  ['length', 1.495978707e11, 'AU', 'astronomical unit', 'astronomical units', 'au'],
  // mass (kilogram)
  ['mass', 1e-6, 'mg', 'milligram', 'milligrams'],
  ['mass', 1e-3, 'g', 'gram', 'grams', 'gramme', 'grammes'],
  ['mass', 1, 'kg', 'kilogram', 'kilograms', 'kilo', 'kilos', 'kgs', 'kilogramme', 'kilogrammes'],
  ['mass', 1000, 't', 'tonne', 'tonnes', 'metric ton', 'metric tons', 'ton', 'tons'],
  ['mass', 0.028349523125, 'oz', 'ounce', 'ounces'],
  ['mass', 0.45359237, 'lb', 'pound', 'pounds', 'lbs'],
  ['mass', 6.35029318, 'st', 'stone', 'stone', 'stones'],
  ['mass', 907.18474, 'short ton', 'short ton', 'short tons', 'us ton', 'us tons'],
  ['mass', 1016.0469088, 'long ton', 'long ton', 'long tons', 'imperial ton', 'imperial tons'],
  ['mass', 0.0002, 'ct', 'carat', 'carats'],
  // volume (litre)
  ['volume', 1e-3, 'ml', 'millilitre', 'millilitres'],
  ['volume', 1e-2, 'cl', 'centilitre', 'centilitres'],
  ['volume', 1, 'L', 'litre', 'litres', 'l'],
  ['volume', 1000, 'm³', 'cubic metre', 'cubic metres', 'm3'],
  ['volume', 1e-3, 'cm³', 'cubic centimetre', 'cubic centimetres', 'cm3', 'cc'],
  ['volume', 4.54609, 'gal', 'gallon', 'gallons', 'imperial gallon', 'imperial gallons', 'uk gallon', 'uk gallons', 'gal'],
  ['volume', 3.785411784, 'US gal', 'US gallon', 'US gallons', 'us gallon', 'us gallons'],
  ['volume', 0.56826125, 'pt', 'pint', 'pints', 'imperial pint', 'imperial pints', 'uk pint', 'uk pints'],
  ['volume', 0.473176473, 'US pt', 'US pint', 'US pints', 'us pint', 'us pints'],
  ['volume', 1.1365225, 'qt', 'quart', 'quarts'],
  ['volume', 0.0284130625, 'fl oz', 'fluid ounce', 'fluid ounces', 'fl oz'],
  ['volume', 0.0295735295625, 'US fl oz', 'US fluid ounce', 'US fluid ounces', 'us fl oz', 'us fluid ounce', 'us fluid ounces'],
  ['volume', 28.316846592, 'ft³', 'cubic foot', 'cubic feet', 'ft3', 'cu ft'],
  ['volume', 0.016387064, 'in³', 'cubic inch', 'cubic inches', 'in3', 'cu in'],
  ['volume', 158.987294928, 'bbl', 'barrel of oil', 'barrels of oil', 'oil barrel', 'oil barrels'],
  // area (square metre)
  ['area', 1e-4, 'cm²', 'square centimetre', 'square centimetres', 'sq cm', 'cm2'],
  ['area', 1, 'm²', 'square metre', 'square metres', 'sq m', 'm2', 'sqm'],
  ['area', 1e6, 'km²', 'square kilometre', 'square kilometres', 'sq km', 'km2'],
  ['area', 0.09290304, 'ft²', 'square foot', 'square feet', 'sq ft', 'ft2', 'sqft'],
  ['area', 0.00064516, 'in²', 'square inch', 'square inches', 'sq in', 'in2'],
  ['area', 0.83612736, 'yd²', 'square yard', 'square yards', 'sq yd', 'yd2'],
  ['area', 2589988.110336, 'mi²', 'square mile', 'square miles', 'sq mi', 'mi2'],
  ['area', 4046.8564224, 'ac', 'acre', 'acres'],
  ['area', 1e4, 'ha', 'hectare', 'hectares'],
  // speed (metre per second)
  ['speed', 1, 'm/s', 'metre per second', 'metres per second', 'mps'],
  ['speed', 1 / 3.6, 'km/h', 'kilometre per hour', 'kilometres per hour', 'kph', 'kmh', 'kmph', 'kilometres an hour', 'kilometers an hour'],
  ['speed', 0.44704, 'mph', 'mile per hour', 'miles per hour', 'miles an hour'],
  ['speed', 1852 / 3600, 'kn', 'knot', 'knots', 'kt', 'kts'],
  ['speed', 0.3048, 'ft/s', 'foot per second', 'feet per second', 'fps'],
  ['speed', 343, 'Mach', 'mach', 'mach'],
  ['speed', 299792458, 'c', 'speed of light', 'speed of light'],
  // pressure (pascal)
  ['pressure', 1, 'Pa', 'pascal', 'pascals', 'pa'],
  ['pressure', 1e3, 'kPa', 'kilopascal', 'kilopascals', 'kpa'],
  ['pressure', 100, 'hPa', 'hectopascal', 'hectopascals', 'hpa'],
  ['pressure', 100, 'mbar', 'millibar', 'millibars'],
  ['pressure', 1e5, 'bar', 'bar', 'bars'],
  ['pressure', 101325, 'atm', 'atmosphere', 'atmospheres'],
  ['pressure', 6894.757293168, 'psi', 'pound per square inch', 'pounds per square inch'],
  ['pressure', 133.322387415, 'mmHg', 'millimetre of mercury', 'millimetres of mercury', 'mmhg'],
  ['pressure', 3386.389, 'inHg', 'inch of mercury', 'inches of mercury', 'inhg'],
  ['pressure', 101325 / 760, 'Torr', 'torr', 'torr'],
  // energy (joule)
  ['energy', 1, 'J', 'joule', 'joules', 'j'],
  ['energy', 1e3, 'kJ', 'kilojoule', 'kilojoules', 'kj'],
  ['energy', 1e6, 'MJ', 'megajoule', 'megajoules', 'mj'],
  ['energy', 4.184, 'cal', 'calorie', 'calories'],
  ['energy', 4184, 'kcal', 'kilocalorie', 'kilocalories'],
  ['energy', 3600, 'Wh', 'watt hour', 'watt hours', 'wh'],
  ['energy', 3.6e6, 'kWh', 'kilowatt hour', 'kilowatt hours', 'kwh'],
  ['energy', 1055.05585262, 'BTU', 'British thermal unit', 'British thermal units', 'btu', 'btus', 'british thermal unit', 'british thermal units'],
  ['energy', 105505585.262, 'thm', 'therm', 'therms'],
  ['energy', 1.602176634e-19, 'eV', 'electronvolt', 'electronvolts', 'ev', 'electron volt', 'electron volts'],
  ['energy', 1.3558179483, 'ft·lb', 'foot-pound', 'foot-pounds', 'foot pound', 'foot pounds', 'ft lb', 'ft-lb'],
  // power (watt)
  ['power', 1, 'W', 'watt', 'watts', 'w'],
  ['power', 1e3, 'kW', 'kilowatt', 'kilowatts', 'kw'],
  ['power', 1e6, 'MW', 'megawatt', 'megawatts', 'mw'],
  ['power', 745.69987158227, 'hp', 'horsepower', 'horsepower', 'bhp'],
  ['power', 735.49875, 'PS', 'metric horsepower', 'metric horsepower', 'ps'],
  ['power', 0.29307107, 'BTU/h', 'BTU per hour', 'BTU per hour', 'btu/h', 'btu per hour'],
  // data size (byte)
  ['data', 0.125, 'bit', 'bit', 'bits'],
  ['data', 1, 'B', 'byte', 'bytes'],
  ['data', 1e3, 'KB', 'kilobyte', 'kilobytes', 'kb'],
  ['data', 1e6, 'MB', 'megabyte', 'megabytes', 'meg', 'megs'],
  ['data', 1e9, 'GB', 'gigabyte', 'gigabytes', 'gig', 'gigs'],
  ['data', 1e12, 'TB', 'terabyte', 'terabytes'],
  ['data', 1e15, 'PB', 'petabyte', 'petabytes'],
  ['data', 1024, 'KiB', 'kibibyte', 'kibibytes', 'kib'],
  ['data', 1048576, 'MiB', 'mebibyte', 'mebibytes', 'mib'],
  ['data', 1073741824, 'GiB', 'gibibyte', 'gibibytes', 'gib'],
  ['data', 1099511627776, 'TiB', 'tebibyte', 'tebibytes', 'tib'],
  ['data', 125, 'kbit', 'kilobit', 'kilobits', 'kbit', 'kbits'],
  ['data', 125000, 'Mbit', 'megabit', 'megabits', 'mbit', 'mbits'],
  ['data', 1.25e8, 'Gbit', 'gigabit', 'gigabits', 'gbit', 'gbits'],
  // data rate (bit per second)
  ['data rate', 1, 'bps', 'bit per second', 'bits per second', 'bps'],
  ['data rate', 1e3, 'kbps', 'kilobit per second', 'kilobits per second', 'kbps', 'kbit/s'],
  ['data rate', 1e6, 'Mbps', 'megabit per second', 'megabits per second', 'mbps', 'mbit/s'],
  ['data rate', 1e9, 'Gbps', 'gigabit per second', 'gigabits per second', 'gbps', 'gbit/s'],
  ['data rate', 8e6, 'MB/s', 'megabyte per second', 'megabytes per second', 'mb/s'],
  ['data rate', 8e9, 'GB/s', 'gigabyte per second', 'gigabytes per second', 'gb/s'],
  // time (second)
  ['time', 1e-3, 'ms', 'millisecond', 'milliseconds'],
  ['time', 1, 's', 'second', 'seconds', 'sec', 'secs'],
  ['time', 60, 'min', 'minute', 'minutes', 'mins'],
  ['time', 3600, 'h', 'hour', 'hours', 'hr', 'hrs'],
  ['time', 86400, 'd', 'day', 'days'],
  ['time', 604800, 'wk', 'week', 'weeks', 'wks'],
  ['time', 1209600, 'fortnight', 'fortnight', 'fortnights'],
  ['time', 2629746, 'mo', 'month', 'months'],
  ['time', 31556952, 'yr', 'year', 'years', 'yrs'],
  ['time', 315569520, 'decade', 'decade', 'decades'],
  ['time', 3155695200, 'century', 'century', 'centuries'],
  ['time', 31556952000, 'millennium', 'millennium', 'millennia'],
  // temperature (kelvin)
  ['temperature', [c => c + 273.15, k => k - 273.15], '°C', 'degree Celsius', 'degrees Celsius', 'c', '°c', 'celsius', 'centigrade', 'degrees c', 'degrees celsius', 'degree celsius', 'degrees centigrade'],
  ['temperature', [f => (f - 32) * 5 / 9 + 273.15, k => (k - 273.15) * 9 / 5 + 32], '°F', 'degree Fahrenheit', 'degrees Fahrenheit', 'f', '°f', 'fahrenheit', 'degrees f', 'degrees fahrenheit', 'degree fahrenheit'],
  ['temperature', [k => k, k => k], 'K', 'kelvin', 'kelvin', 'kelvin', 'kelvins'],
  // fuel economy (kilometres per litre)
  ['fuel economy', [x => x * 1.609344 / 4.54609, x => x * 4.54609 / 1.609344], 'mpg', 'mile per gallon', 'miles per gallon', 'mpg', 'uk mpg', 'mpg uk', 'imperial mpg'],
  ['fuel economy', [x => x * 1.609344 / 3.785411784, x => x * 3.785411784 / 1.609344], 'US mpg', 'US mile per gallon', 'US miles per gallon', 'us mpg', 'mpg us', 'us miles per gallon'],
  ['fuel economy', [x => 100 / x, x => 100 / x], 'L/100km', 'litre per 100 km', 'litres per 100 km', 'l/100km', 'l/100 km', 'l per 100km', 'litres per 100km', 'litres per hundred km'],
  ['fuel economy', [x => x, x => x], 'km/L', 'kilometre per litre', 'kilometres per litre', 'km/l', 'kpl', 'km per litre'],
].map(([dim, f, sym, one, many, ...alias]) => ({ dim, f, sym, one, many, alias }));
const ALIAS = new Map();
for (const u of UNITS) {
  const names = [u.sym, u.one, u.many, ...u.alias].map(s => s.toLowerCase());
  for (const n of [...names]) { if (/metre|litre/.test(n)) names.push(n.replace(/metre/g, 'meter').replace(/litre/g, 'liter')); if (/^(?:square|cubic) /.test(n)) names.push(n.replace(/^square /, 'sq ').replace(/^cubic /, 'cu ')) }
  for (const n of names) if (!ALIAS.has(n)) ALIAS.set(n, u);
}
const UNIT_RE = [...ALIAS.keys()].sort((a, b) => b.length - a.length).map(s => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')).join('|');
const unit = s => ALIAS.get(String(s).toLowerCase().replace(/^degrees? (?=[cf]$)/, 'degrees '));
const toBase = (u, v) => Array.isArray(u.f) ? u.f[0](v) : v * u.f;
const fromBase = (u, v) => Array.isArray(u.f) ? u.f[1](v) : v / u.f;
function convertU(v, a, b) {
  if (a.dim !== b.dim) throw new Error(`I can't turn ${a.many} into ${b.many}, I'm afraid; one is ${a.dim} and the other ${b.dim}`);
  return fromBase(b, toBase(a, v));
}
const uname = (u, v) => Math.abs(v) === 1 ? u.one : u.many;
function showConversion(k, v, a, b, title) {
  const r = convertU(v, a, b);
  const others = UNITS.filter(u => u.dim === a.dim && u !== a && u !== b).slice(0, 14).map(u => { const x = convertU(v, a, u); return [u.many, fmt(x, 6) + ' ' + u.sym] }).filter(x => !/infinity|undefined/.test(x[1]));
  k.panel(title || 'CONVERT · ' + a.dim, k.ui.h(`${fmt(v)} ${uname(a, v)}`, `${k.cap(a.dim)} conversion`) + k.ui.big(fmt(r, 8), b.sym) +
    k.ui.p(`${fmt(v)} ${a.sym} = ${fmt(r, 10)} ${b.sym}`) + (others.length ? k.ui.table(['Also equals', 'Value'], others) : ''));
  return r;
}

// ---------- safe calculator (no eval) ----------
function normaliseExpr(s) {
  return ' ' + s.toLowerCase()
    .replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
    .replace(/multiplied by|times|×|\bx\b/g, ' * ')
    .replace(/divided by|\bover\b|÷/g, ' / ')
    .replace(/\bplus\b/g, ' + ').replace(/\bminus\b/g, ' - ')
    .replace(/to the power of|to the|\bpower\b/g, ' ^ ')
    .replace(/\bsquared\b/g, ' ^ 2 ').replace(/\bcubed\b/g, ' ^ 3 ')
    .replace(/square root of|\broot\b/g, ' sqrt ').replace(/cube root of/g, ' cbrt ')
    .replace(/\bmodulo\b|\bmod\b/g, ' mod ') + ' ';
}
function tokenize(s) {
  const out = []; const re = /\s*(\d+\.?\d*|\.\d+|[a-z]+|[-+*/^%()!])/y; let m; re.lastIndex = 0;
  s = s.trim();
  while (re.lastIndex < s.length) {
    m = re.exec(s); if (!m) throw new Error("I couldn't make sense of that sum");
    const t = m[1];
    if (/^[\d.]/.test(t)) out.push({ t: 'n', v: parseFloat(t) });
    else if (/^[a-z]+$/.test(t)) {
      // split runs like "pie" into known names greedily
      let w = t; while (w) { const n = ['sqrt', 'cbrt', 'sin', 'cos', 'tan', 'log', 'ln', 'abs', 'mod', 'pi', 'e'].find(x => w.startsWith(x)); if (!n) throw new Error(`I don't know "${t}" in a sum`); out.push({ t: n === 'mod' ? 'op' : 'id', v: n }); w = w.slice(n.length) }
    } else out.push({ t: 'op', v: t });
  }
  return out;
}
const FUN = { sqrt: Math.sqrt, cbrt: Math.cbrt, sin: x => Math.sin(x * Math.PI / 180), cos: x => Math.cos(x * Math.PI / 180), tan: x => Math.tan(x * Math.PI / 180), log: Math.log10, ln: Math.log, abs: Math.abs };
function fact(n) { if (n < 0 || n !== Math.floor(n)) throw new Error('factorials need a whole number'); if (n > 170) return Infinity; let r = 1; for (let i = 2; i <= n; i++) r *= i; return r }
function evaluate(src) {
  const tk = tokenize(normaliseExpr(src)); let i = 0;
  const peek = () => tk[i], take = () => tk[i++];
  const isOp = v => peek() && peek().t === 'op' && peek().v === v;
  const startsOperand = t => t && (t.t === 'n' || t.t === 'id' || (t.t === 'op' && t.v === '('));
  function expr() {
    let [v] = term();
    while (isOp('+') || isOp('-')) { const o = take().v; const [r, pct] = term(); v = pct ? v * (1 + (o === '+' ? r : -r)) : (o === '+' ? v + r : v - r) }
    return v;
  }
  function term() {
    let [v, pct] = unary(); let n = 0;
    for (;;) {
      if (isOp('*') || isOp('/') || isOp('mod') || isOp('%')) {
        const o = take().v; const [r] = unary(); n++;
        v = o === '*' ? v * r : o === '/' ? v / r : v % r;
      } else if (startsOperand(peek())) { const [r] = unary(); v *= r; n++ } else break;
    }
    return [v, pct && !n];
  }
  function unary() { if (isOp('-')) { take(); const [v, p] = unary(); return [-v, p] } if (isOp('+')) { take(); return unary() } return power() }
  function power() { let [v, pct] = postfix(); if (isOp('^')) { take(); const [r] = unary(); return [Math.pow(v, r), false] } return [v, pct] }
  function postfix() {
    let v = primary(), pct = false;
    for (;;) {
      if (isOp('!')) { take(); v = fact(v) }
      else if (isOp('%') && !startsOperand(tk[i + 1])) { take(); v /= 100; pct = true }
      else break;
    }
    return [v, pct];
  }
  function primary() {
    const t = take(); if (!t) throw new Error('that sum seems to end too soon');
    if (t.t === 'n') return t.v;
    if (t.t === 'id') {
      if (t.v === 'pi') return Math.PI; if (t.v === 'e') return Math.E;
      const [a] = unary(); return FUN[t.v](a);
    }
    if (t.v === '(') { const v = expr(); if (isOp(')')) take(); return v }
    throw new Error(`I didn't expect "${t.v}" there`);
  }
  const v = expr(); if (i < tk.length) throw new Error("I couldn't make sense of that sum");
  return v;
}

// ---------- number helpers ----------
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = ',,twenty,thirty,forty,fifty,sixty,seventy,eighty,ninety'.split(',');
const SCALES = ['', ' thousand', ' million', ' billion', ' trillion', ' quadrillion', ' quintillion', ' sextillion'];
function w999(n) { const h = Math.floor(n / 100), r = n % 100; let s = h ? ONES[h] + ' hundred' + (r ? ' and ' : '') : ''; if (r) s += r < 20 ? ONES[r] : TENS[Math.floor(r / 10)] + (r % 10 ? '-' + ONES[r % 10] : ''); return s }
function numberWords(str) {
  let s = String(str).replace(/,/g, ''); const neg = s.startsWith('-'); if (neg) s = s.slice(1);
  let [int, dec] = s.split('.'); int = int.replace(/^0+(?=\d)/, '') || '0';
  if (int.length > 24) throw new Error('that number is a little too long for words, even for me');
  const groups = []; for (let e = int.length; e > 0; e -= 3) groups.unshift(+int.slice(Math.max(0, e - 3), e));
  let parts = [];
  groups.forEach((g, idx) => { const sc = groups.length - 1 - idx; if (g) parts.push(w999(g) + SCALES[sc]) });
  let out = parts.length ? parts.join(', ') : 'zero';
  const last = groups[groups.length - 1]; if (groups.length > 1 && last && last < 100) out = out.replace(/, ([^,]+)$/, ' and $1');
  if (dec) out += ' point ' + dec.split('').map(d => ONES[+d]).join(' ');
  return (neg ? 'minus ' : '') + out;
}
const ROMAN = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
const toRoman = n => { let s = ''; for (const [v, r] of ROMAN) while (n >= v) { s += r; n -= v } return s };
function fromRoman(s) {
  s = s.toUpperCase(); if (!/^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/.test(s) || !s) throw new Error(`${s} isn't a proper Roman numeral, I'm afraid`);
  let n = 0; for (const [v, r] of ROMAN) while (s.startsWith(r)) { n += v; s = s.slice(r.length) } return n;
}
const gcd = (a, b) => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a };
function factorise(n) {
  const f = []; let x = n;
  for (const p of [2, 3]) while (x % p === 0) { f.push(p); x /= p }
  for (let d = 5; d * d <= x; d += 6) { while (x % d === 0) { f.push(d); x /= d } while (x % (d + 2) === 0) { f.push(d + 2); x /= d + 2 } }
  if (x > 1) f.push(x); return f;
}
const numList = s => s.replace(/\band\b/g, ',').split(/[\s,]+/).filter(Boolean).map(x => parseFloat(x)).filter(isFinite);

// ---------- colour helpers ----------
const NAMED = { red: 'ff0000', green: '008000', blue: '0000ff', yellow: 'ffff00', orange: 'ffa500', purple: '800080', pink: 'ffc0cb', brown: 'a52a2a', black: '000000', white: 'ffffff', grey: '808080', gray: '808080', cyan: '00ffff', magenta: 'ff00ff', teal: '008080', navy: '000080', maroon: '800000', olive: '808000', lime: '00ff00', gold: 'ffd700', silver: 'c0c0c0', indigo: '4b0082', violet: 'ee82ee', turquoise: '40e0d0', coral: 'ff7f50', salmon: 'fa8072', crimson: 'dc143c', lavender: 'e6e6fa', beige: 'f5f5dc', khaki: 'f0e68c', chocolate: 'd2691e', tomato: 'ff6347', orchid: 'da70d6', plum: 'dda0dd', tan: 'd2b48c', ivory: 'fffff0', mint: '98ff98', peach: 'ffe5b4', aqua: '00ffff', 'sky blue': '87ceeb', 'royal blue': '4169e1', 'forest green': '228b22', 'hot pink': 'ff69b4', 'racing green': '004225', burgundy: '800020', mustard: 'ffdb58', 'midnight blue': '191970' };
const NAMED_RE = Object.keys(NAMED).sort((a, b) => b.length - a.length).join('|');
const HEXC = String.raw`(#[0-9a-f]{3}|#?[0-9a-f]{6})`;
function hexOf(s) { s = String(s).trim().toLowerCase(); if (NAMED[s]) return NAMED[s]; s = s.replace('#', ''); if (s.length === 3) s = s.split('').map(c => c + c).join(''); if (!/^[0-9a-f]{6}$/.test(s)) throw new Error("that doesn't look like a colour code"); return s }
const rgbOf = h => [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
const hexFrom = (r, g, b) => [r, g, b].map(x => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('');
function hslOf([r, g, b]) {
  r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0;
  if (mx !== mn) { const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60 }
  return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
}
function fromHsl(h, s, l) {
  h = ((h % 360) + 360) % 360; s /= 100; l /= 100; const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return hexFrom((r + m) * 255, (g + m) * 255, (b + m) * 255);
}
function cmykOf([r, g, b]) { const k = 1 - Math.max(r, g, b) / 255; if (k === 1) return [0, 0, 0, 100]; return [r, g, b].map(x => Math.round((1 - x / 255 - k) / (1 - k) * 100)).concat(Math.round(k * 100)) }
const lum = ([r, g, b]) => { const f = c => { c /= 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4 }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b) };
const swatch = (hex, h = 120) => `<div style="height:${h}px;background:#${hex};border:1px solid var(--c);box-shadow:0 0 24px #${hex}88;margin:10px 0"></div>`;
const swatchRow = list => `<div style="display:flex;gap:6px;margin:10px 0">${list.map(([lab, hex]) => `<button type="button" data-run="colour #${hex}" style="flex:1;min-width:0;cursor:pointer;border:1px solid var(--c);background:none;padding:0;color:#fff;font:inherit"><div style="height:70px;background:#${hex}"></div><div style="font-size:11px;padding:4px 2px">${lab}<br>#${hex}</div></button>`).join('')}</div>`;
function paletteOf(hex) {
  const [h, s, l] = hslOf(rgbOf(hex));
  return {
    Complementary: [['Base', hex], ['Complement', fromHsl(h + 180, s, l)]],
    Analogous: [['−30°', fromHsl(h - 30, s, l)], ['Base', hex], ['+30°', fromHsl(h + 30, s, l)]],
    Triadic: [['Base', hex], ['+120°', fromHsl(h + 120, s, l)], ['+240°', fromHsl(h + 240, s, l)]],
    'Split complementary': [['Base', hex], ['+150°', fromHsl(h + 150, s, l)], ['+210°', fromHsl(h + 210, s, l)]],
    Shades: [15, 30, 50, 70, 85].map(L => [L + '%', fromHsl(h, s, L)]),
  };
}

// ---------- password helpers ----------
const rnd = n => { if (n <= 0) return 0; const lim = Math.floor(0x100000000 / n) * n, a = new Uint32Array(1); for (;;) { crypto.getRandomValues(a); if (a[0] < lim) return a[0] % n } };
const WORDS = 'acorn amber anchor apple arrow aspen atlas autumn badger bamboo banjo barley basil beacon berry bishop blossom bramble breeze bridge bronze butler cabin cactus candle canyon captain carbon castle cedar cherry chess cider cinder clover cobalt comet copper coral cotton crane crimson crystal dagger daisy dawn delta denim desert diamond dolphin dragon drum eagle ember emerald falcon feather fennel fern ferry fiddle flint forest fossil fox galaxy garnet gazelle ginger glacier granite gravel griffin harbour harvest hazel heron hollow honey horizon iris island ivory jasper jigsaw jungle kettle kingdom kite lagoon lantern lemon lily linen lobster lotus lunar magnet mango maple marble meadow meteor mint mirror monsoon mosaic nebula nectar nickel nutmeg oak oasis ocean olive onyx orbit orchid otter oyster paddle panda papaya parrot pebble pepper pilot pine planet plum polar poppy prism puffin quartz quill rabbit raven reef ribbon river robin rocket ruby saffron sage salmon sapphire saturn scarlet shadow silver sketch sparrow spruce squid summit sunset swan tango thistle thunder tiger timber topaz tulip tundra velvet violet walnut walrus willow winter wizard yonder zebra zephyr'.split(' ');
// Strength gauge: entropy out of 128 bits, red when weak, green when strong.
const strengthGauge = (k, bits, lab) => k.ui.gauge(Math.min(bits, 128), 128, lab + ' · ' + bits + ' bits', bits < 40 ? '#ff6b6b' : bits < 60 ? '#ffd166' : '#7dffb0');
const entropyLabel = b => b < 40 ? ['Weak', 'down'] : b < 60 ? ['Fair', ''] : b < 80 ? ['Strong', 'up'] : ['Very strong', 'up'];
function crackTime(bits) {
  const secs = 2 ** bits / 2 / 1e11; // a hundred billion guesses a second
  const yrs = secs / 31557600;
  if (secs < 1) return 'instantly'; if (secs < 3600) return Math.round(secs / 60) + ' minutes'; if (secs < 86400 * 365) return Math.round(secs / 86400) + ' days';
  if (yrs < 1e6) return fmt(Math.round(yrs)) + ' years'; if (yrs < 1e12) return fmt(Math.round(yrs / 1e6)) + ' million years'; return 'longer than the universe has existed';
}

// ---------- skills ----------
export const skills = [
  {
    id: 'tl_tempchart', name: 'Temperature chart', desc: 'A quick Celsius and Fahrenheit conversion chart.',
    re: /^(?:(c|celsius|centigrade|f|fahrenheit) to (c|celsius|centigrade|f|fahrenheit)|temperature conversion)(?: chart| table)?$/,
    examples: ['c to f', 'fahrenheit to celsius chart', 'temperature conversion chart'],
    async run(m, k) {
      const fromF = m[1] && m[1][0] === 'f' && m[2] && m[2][0] !== 'f';
      const rows = fromF ? [-4, 14, 32, 41, 50, 59, 68, 77, 86, 95, 98.6, 104, 212, 350, 400].map(f => [f + ' °F', fmt((f - 32) * 5 / 9, 3) + ' °C'])
        : [-20, -10, 0, 5, 10, 15, 20, 25, 30, 35, 37, 40, 100, 180, 200].map(c => [c + ' °C', fmt(c * 9 / 5 + 32, 4) + ' °F']);
      k.panel('TEMPERATURE CHART', k.ui.h(fromF ? 'Fahrenheit to Celsius' : 'Celsius to Fahrenheit', fromF ? 'Subtract 32, then multiply by five ninths' : 'Multiply by nine fifths, then add 32') + k.ui.table(fromF ? ['Fahrenheit', 'Celsius'] : ['Celsius', 'Fahrenheit'], rows) + k.ui.chips(['convert 20 c to f', 'convert 72 f to c']));
      return k.say(fromF ? 'Take away 32 and multiply by five ninths. The chart is up, sir.' : 'Double it, take off a tenth and add 32, near enough. The chart is up, sir.');
    },
  },
  {
    id: 'tl_temp', name: 'Temperature converter', desc: 'Converts between Celsius, Fahrenheit and Kelvin.',
    re: /^(?:convert |what(?:'s| is) )?(-?\d+(?:\.\d+)?) ?(?:degrees? |°)?(c|celsius|centigrade|f|fahrenheit|k|kelvin) (?:to|in|into) (?:degrees )?(c|celsius|centigrade|f|fahrenheit|k|kelvin)$/,
    examples: ['convert 30 c to f', '98.6 degrees fahrenheit in celsius', 'what is 0 kelvin in celsius'],
    async run(m, k) {
      const map = { c: '°c', celsius: '°c', centigrade: '°c', f: '°f', fahrenheit: '°f', k: 'kelvin', kelvin: 'kelvin' };
      const a = unit(map[m[2]]), b = unit(map[m[3]]), v = parseFloat(m[1]);
      const r = showConversion(k, v, a, b, 'TEMPERATURE');
      if (toBase(a, v) < 0) return k.say(`Strictly speaking, ${fmt(v)} ${a.many} is colder than absolute zero, but on paper it's ${say4(r)} ${b.many}.`);
      return k.say(`${fmt(v)} ${uname(a, v)} is ${say4(r)} ${uname(b, r)}.`);
    },
  },
  {
    id: 'tl_howmany', name: 'How many units', desc: 'How many of one unit fit in another, like feet in a mile.',
    re: new RegExp(String.raw`^how many (${UNIT_RE}) (?:are |is )?(?:there )?(?:in|per|to make|make) (?:a |an |one |1 |(\d[\d,]*(?:\.\d+)?) )?(${UNIT_RE})$`),
    examples: ['how many feet in a mile', 'how many grams are in a pound', 'how many seconds in a day'],
    async run(m, k) {
      const b = unit(m[1]), a = unit(m[3]), v = m[2] ? pn(m[2]) : 1;
      const r = showConversion(k, v, a, b, 'HOW MANY');
      return k.say(`There are ${say4(r)} ${b.many} in ${v === 1 ? 'one ' + a.one : fmt(v) + ' ' + a.many}.`);
    },
  },
  {
    id: 'tl_pct_what', name: 'What percentage', desc: 'What percentage one number is of another.',
    re: new RegExp(String.raw`^(?:(?:what(?:'s| is) )?${N} (?:is )?what (?:percent|percentage|per cent) of ${N}|what (?:percent|percentage|per cent) (?:of ${N} is ${N}|is ${N} of ${N})|${N} (?:out of|of) ${N} as a percent(?:age)?)$`),
    examples: ['50 is what percent of 200', 'what percentage is 30 of 120', '18 out of 25 as a percentage'],
    async run(m, k) {
      const [part, whole] = m[1] ? [m[1], m[2]] : m[3] ? [m[4], m[3]] : m[5] ? [m[5], m[6]] : [m[7], m[8]];
      const p = pn(part), w = pn(whole); if (!w) throw new Error("I can't take a percentage of nothing");
      const r = p / w * 100;
      k.panel('PERCENTAGE', k.ui.h(`${fmt(p)} of ${fmt(w)}`) + k.ui.gauge(Math.round(r * 10) / 10, Math.max(100, r), 'percent', 'var(--c)') + k.ui.big(fmt(r, 4), '%') + k.ui.bars([{ label: fmt(p), value: Math.min(r, 100), show: fmt(r, 4) + '%' }, { label: fmt(w), value: 100, show: '100%' }]));
      return k.say(`${fmt(p)} is ${fmt(r, 4)} percent of ${fmt(w)}.`);
    },
  },
  {
    id: 'tl_pct_adj', name: 'Add or take off a percentage', desc: 'Increases or decreases a number by a percentage, discounts included.',
    re: new RegExp(String.raw`^(?:(increase|decrease|raise|reduce|discount) ${N} by ${N} ?(?:%|percent|per cent)|${N} (plus|minus|less|add|\+|-) ${N} ?(?:%|percent|per cent)|${N} ?(?:%|percent|per cent) off ${N})$`),
    examples: ['increase 200 by 15%', '240 plus 15 percent', '25% off 80'],
    async run(m, k) {
      let base, pct, up;
      if (m[1]) { base = pn(m[2]); pct = pn(m[3]); up = /increase|raise/.test(m[1]) }
      else if (m[4]) { base = pn(m[4]); pct = pn(m[6]); up = /plus|add|\+/.test(m[5]) }
      else { pct = pn(m[7]); base = pn(m[8]); up = false }
      const d = base * pct / 100, r = up ? base + d : base - d;
      k.panel(up ? 'PERCENTAGE INCREASE' : 'PERCENTAGE DECREASE', k.ui.h(`${fmt(base)} ${up ? '+' : '−'} ${fmt(pct)}%`) + k.ui.big(fmt(r)) + k.ui.kv([['Original', fmt(base)], [up ? 'Added' : 'Taken off', fmt(d)], ['Result', fmt(r)]]));
      return k.say(`${fmt(base)} ${up ? 'plus' : 'less'} ${fmt(pct)} percent comes to ${fmt(r)}.`);
    },
  },
  {
    id: 'tl_sqrt', name: 'Square and cube roots', desc: 'Square root or cube root of a number.',
    re: new RegExp(String.raw`^(?:what(?:'s| is) |calculate )?(?:the )?(square|cube) root of ${N}$`),
    examples: ['square root of 144', "what's the square root of 2", 'cube root of 27'],
    async run(m, k) {
      const n = pn(m[2]), cube = m[1] === 'cube';
      if (!cube && n < 0) { k.panel('SQUARE ROOT', k.ui.h(`√${fmt(n)}`) + k.ui.big(fmt(Math.sqrt(-n)) + 'i') + k.ui.note('An imaginary number.')); return k.say(`Negative numbers have no real square root, sir; it's ${fmt(Math.sqrt(-n))} i.`) }
      const r = cube ? Math.cbrt(n) : Math.sqrt(n), exact = Number.isInteger(r);
      k.panel(cube ? 'CUBE ROOT' : 'SQUARE ROOT', k.ui.h(`${cube ? '∛' : '√'}${fmt(n)}`) + k.ui.big(fmt(r, 12)) + k.ui.kv([['Perfect ' + (cube ? 'cube' : 'square'), exact ? 'Yes' : 'No'], ['Check', `${fmt(r, 6)}${cube ? '³' : '²'} ≈ ${fmt(cube ? r ** 3 : r * r, 8)}`], ['Squared', fmt(n * n)]]));
      return k.say(`The ${m[1]} root of ${fmt(n)} is ${exact ? fmt(r) : 'about ' + fmt(r, 6)}.`);
    },
  },
  {
    id: 'tl_factorial', name: 'Factorial', desc: 'The factorial of a whole number, exactly.',
    re: /^(?:what(?:'s| is) |calculate )?(?:the )?(?:factorial (?:of )?(\d{1,4})|(\d{1,4}) factorial)$/,
    examples: ['factorial of 10', 'what is 5 factorial', '52 factorial'],
    async run(m, k) {
      const n = +(m[1] || m[2]); if (n > 3000) throw new Error("that factorial is too large even for my abacus");
      let r = 1n; for (let i = 2n; i <= BigInt(n); i++) r *= i;
      const s = r.toString(), short = s.length <= 21;
      k.panel('FACTORIAL', k.ui.h(`${n}!`, `${s.length} digit${s.length > 1 ? 's' : ''}`) + (short ? k.ui.big(fmt(r)) : k.ui.big(`${s[0]}.${s.slice(1, 6)} × 10^${s.length - 1}`) + `<p style="word-break:break-all;font-family:monospace;font-size:13px;opacity:.85">${s}</p>`) + k.ui.kv([['Digits', s.length], ['Trailing zeros', s.length - s.replace(/0+$/, '').length]]));
      return k.say(short ? `${n} factorial is ${fmt(r)}.` : `${n} factorial is a number with ${s.length} digits, beginning ${s.slice(0, 3)}.`);
    },
  },
  {
    id: 'tl_prime', name: 'Prime check and factors', desc: 'Checks if a number is prime and shows its prime factors.',
    re: /^(?:is (\d{1,15}) (?:a )?prime(?: number)?|(?:what are )?(?:the )?(?:prime )?factors (?:of|for) (\d{1,15})|factori[sz]e (\d{1,15}))$/,
    examples: ['is 97 a prime number', 'is 91 prime', 'prime factors of 360'],
    async run(m, k) {
      const n = +(m[1] || m[2] || m[3]); if (n > 9007199254740991) throw new Error('that number is too large to check precisely');
      if (n < 2) { k.panel('PRIME CHECK', k.ui.h(String(n)) + k.ui.big('Not prime') + k.ui.note('Primes start at 2.')); return k.say(`${n} is not prime; primes start at two.`) }
      const f = factorise(n), prime = f.length === 1;
      const counts = {}; for (const p of f) counts[p] = (counts[p] || 0) + 1;
      const pretty = Object.entries(counts).map(([p, c]) => c > 1 ? `${p}^${c}` : p).join(' × ');
      let divs = []; if (n <= 1e7) { for (let d = 1; d * d <= n; d++) if (n % d === 0) { divs.push(d); if (d * d !== n) divs.push(n / d) } divs.sort((a, b) => a - b) }
      k.panel('PRIME CHECK', k.ui.h(fmt(n), prime ? 'A prime number' : 'A composite number') + k.ui.big(prime ? 'PRIME' : pretty, '', prime ? 'up' : '') +
        k.ui.kv([['Prime', prime ? 'Yes' : 'No'], ['Prime factors', f.length], ['Distinct', Object.keys(counts).length], ['Divisors', divs.length || null]]) + (divs.length && divs.length <= 64 ? k.ui.p('Divisors: ' + divs.join(', ')) : ''));
      return k.say(prime ? `Yes, ${fmt(n)} is prime.` : `${fmt(n)} is not prime. It's ${f.length > 6 ? pretty.replace(/\^/g, ' to the ') : f.join(' times ')}.`);
    },
  },
  {
    id: 'tl_gcd', name: 'GCD and LCM', desc: 'Highest common factor and lowest common multiple of numbers.',
    re: /^(?:what(?:'s| is) )?(?:the )?(gcd|hcf|gcf|lcm|greatest common (?:divisor|factor)|highest common factor|lowest common multiple|least common multiple) (?:of|for) ((?:\d+(?:,? (?:and )?|, ?))+\d+)$/,
    examples: ['gcd of 12 and 18', 'lowest common multiple of 4, 6 and 8', 'highest common factor of 84 and 126'],
    async run(m, k) {
      const ns = numList(m[2]).map(x => BigInt(Math.round(x))); if (ns.length < 2) throw new Error('I need at least two numbers');
      const g = ns.reduce(gcd), l = ns.reduce((a, b) => a && b ? a / gcd(a, b) * b : 0n);
      const wantL = /lcm|multiple/.test(m[1]);
      k.panel(wantL ? 'LOWEST COMMON MULTIPLE' : 'HIGHEST COMMON FACTOR', k.ui.h(ns.join(', ')) + k.ui.big(fmt(wantL ? l : g)) + k.ui.kv([['HCF / GCD', fmt(g)], ['LCM', fmt(l)], ['Co-prime', g === 1n ? 'Yes' : 'No']]));
      return k.say(`The ${wantL ? 'lowest common multiple' : 'highest common factor'} of ${ns.slice(0, -1).join(', ')} and ${ns[ns.length - 1]} is ${fmt(wantL ? l : g)}.`);
    },
  },
  {
    id: 'tl_stats', name: 'Average and statistics', desc: 'Mean, median, mode, sum and spread of a list of numbers.',
    re: /^(?:what(?:'s| is) )?(?:the )?(average|mean|median|mode|sum|total|range|statistics|stats|standard deviation) of ((?:-?\d[\d.]*(?:,? (?:and )?|, ?))+-?\d[\d.]*)$/,
    examples: ['average of 4, 8, 15 and 16', 'median of 3 9 4 7 1', "what's the sum of 12, 30 and 7.5"],
    async run(m, k) {
      const a = numList(m[2]); if (a.length < 2) throw new Error('I need a few numbers for that');
      const sum = a.reduce((x, y) => x + y, 0), mean = sum / a.length, s = [...a].sort((x, y) => x - y);
      const med = s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
      const cnt = {}; a.forEach(x => cnt[x] = (cnt[x] || 0) + 1); const top = Math.max(...Object.values(cnt));
      const modes = top > 1 ? Object.keys(cnt).filter(x => cnt[x] === top).map(Number) : [];
      const sd = Math.sqrt(a.reduce((t, x) => t + (x - mean) ** 2, 0) / a.length);
      const pick = { average: ['mean', mean], mean: ['mean', mean], median: ['median', med], sum: ['sum', sum], total: ['sum', sum], range: ['range', s[s.length - 1] - s[0]], 'standard deviation': ['standard deviation', sd] }[m[1]];
      k.panel('STATISTICS', k.ui.h(`${a.length} numbers`, a.join(', ')) + (pick ? k.ui.big(fmt(pick[1], 6), pick[0]) : '') +
        k.ui.kv([['Mean', fmt(mean, 6)], ['Median', fmt(med, 6)], ['Mode', modes.length ? modes.join(', ') : 'None'], ['Sum', fmt(sum)], ['Min', fmt(s[0])], ['Max', fmt(s[s.length - 1])], ['Range', fmt(s[s.length - 1] - s[0])], ['Std dev', fmt(sd, 5)]]) +
        k.ui.spark(a, ['first', 'last']) + k.ui.bars(a.slice(0, 20).map((v, i) => ({ label: '#' + (i + 1), value: v, show: fmt(v) }))));
      if (m[1] === 'mode') return k.say(modes.length ? `The mode is ${modes.join(' and ')}.` : 'No number appears more than once, so there is no mode.');
      if (!pick) return k.say(`The mean is ${fmt(mean, 4)} and the median ${fmt(med, 4)}.`);
      return k.say(`The ${pick[0]} is ${fmt(pick[1], 6)}.`);
    },
  },
  {
    id: 'tl_times_table', name: 'Times table', desc: 'Shows a multiplication table.',
    re: /^(?:show (?:me )?)?(?:the )?(?:(\d{1,4}) times tables?|(?:times|multiplication) tables? (?:for|of) (\d{1,4}))$/,
    examples: ['7 times table', 'the 12 times table', 'multiplication table for 9'],
    async run(m, k) {
      const n = +(m[1] || m[2]);
      k.panel(`${n} TIMES TABLE`, k.ui.h(`The ${n} times table`) + k.ui.table(['', '', 'Answer'], Array.from({ length: 12 }, (_, i) => [`${i + 1} ×`, n, fmt((i + 1) * n)])));
      return k.say(`The ${n} times table, sir. Twelve ${n}s are ${fmt(12 * n)}.`);
    },
  },
  {
    id: 'tl_words', name: 'Number in words', desc: 'Spells out a number in British English words.',
    re: new RegExp(String.raw`^(?:(?:how do (?:you|i) )?(?:say|write)(?: out)? (?:the number )?${N} in words|${N} in words|write out (?:the number )?${N}|${N} written out)$`),
    examples: ['1234 in words', 'write out 1999', 'how do you write 1000005 in words'],
    async run(m, k) {
      const s = (m[1] || m[2] || m[3] || m[4]).replace(/,/g, ''); const w = numberWords(s);
      k.panel('IN WORDS', k.ui.h(fmt(parseFloat(s)), 'In words') + k.ui.quote(k.cap(w.charAt(0)) + w.slice(1)) + k.ui.kv([['Digits', s.replace(/\D/g, '').length], ['Cheque style', k.cap(w.charAt(0)) + w.slice(1) + ' only']]));
      return k.say(`${fmt(parseFloat(s))} is written ${w}.`);
    },
  },
  {
    id: 'tl_roman_to', name: 'To Roman numerals', desc: 'Converts a number into Roman numerals.',
    re: /^(?:convert |what(?:'s| is) |write )?(\d{1,4}) (?:in|to|into|as) roman(?: numerals?)?$/,
    examples: ['2024 in roman numerals', 'convert 1999 to roman', 'what is 49 in roman numerals'],
    async run(m, k) {
      const n = +m[1]; if (n < 1 || n > 3999) throw new Error('Roman numerals run from 1 to 3999');
      const r = toRoman(n); const parts = []; let x = n; for (const [v, s] of ROMAN) while (x >= v) { parts.push([s, v]); x -= v }
      k.panel('ROMAN NUMERALS', k.ui.h(String(n)) + k.ui.big(r) + k.ui.table(['Numeral', 'Value'], parts));
      return k.say(`${n} in Roman numerals is ${r.split('').join(' ')}.`);
    },
  },
  {
    id: 'tl_roman_from', name: 'From Roman numerals', desc: 'Reads Roman numerals as a number.',
    re: /^(?:what(?:'s| is) |convert |read )?(?:the )?(?:roman numerals? )?([mdclxvi]+) (?:in|to|into|as) (?:numbers?|digits|decimal|arabic(?: numerals)?|normal numbers)$|^roman numerals? ([mdclxvi]+)$/,
    examples: ['mcmxcix in numbers', 'roman numeral xlii', 'what is mmxxiv in numbers'],
    async run(m, k) {
      const s = (m[1] || m[2]).toUpperCase(), n = fromRoman(s);
      k.panel('ROMAN NUMERALS', k.ui.h(s) + k.ui.big(String(n)) + k.ui.p(s.split('').map(c => `${c} = ${ROMAN.find(r => r[1] === c)[0]}`).join(' · ')));
      return k.say(`${s.split('').join(' ')} is ${n}.`);
    },
  },
  {
    id: 'tl_base', name: 'Binary, hex and octal', desc: 'Converts numbers between binary, octal, decimal and hexadecimal.',
    re: /^(?:convert |what(?:'s| is) )?(?:(binary|hex(?:adecimal)?|octal|decimal) )?(0x[0-9a-f]+|0b[01]+|0o[0-7]+|[0-9a-f]*\d[0-9a-f]*|(?<=hex |hexadecimal )[0-9a-f]+) (?:to|in|into) (binary|hex(?:adecimal)?|octal|decimal|base (?:2|8|10|16))$/,
    examples: ['255 in binary', 'convert 255 to hex', 'binary 101010 to decimal', 'hex ff to decimal'],
    async run(m, k) {
      const RAD = { binary: 2, hex: 16, hexadecimal: 16, octal: 8, decimal: 10, 'base 2': 2, 'base 8': 8, 'base 10': 10, 'base 16': 16 };
      let s = m[2], from = m[1] ? RAD[m[1]] : /^0x/.test(s) ? 16 : /^0b/.test(s) ? 2 : /^0o/.test(s) ? 8 : /[a-f]/.test(s) ? 16 : 10;
      s = s.replace(/^0[xbo]/, ''); const to = RAD[m[3]];
      const digits = '0123456789abcdef'.slice(0, from); if (![...s].every(c => digits.includes(c))) throw new Error(`${s} isn't a valid base ${from} number`);
      let v = 0n; for (const c of s) v = v * BigInt(from) + BigInt(parseInt(c, from));
      const out = v.toString(to).toUpperCase(), name = { 2: 'binary', 8: 'octal', 10: 'decimal', 16: 'hex' };
      k.panel('NUMBER BASES', k.ui.h(`${s.toUpperCase()} (base ${from})`, `${name[from]} to ${name[to]}`) + k.ui.big(out, 'base ' + to) +
        k.ui.kv([['Decimal', v.toLocaleString('en-GB')], ['Hex', '0x' + v.toString(16).toUpperCase()], ['Octal', '0o' + v.toString(8)], ['Binary', v.toString(2).replace(/\B(?=(\d{4})+$)/g, ' ')], ['Bits', v.toString(2).length]]));
      return k.say(`${s.toUpperCase().split('').join(from === 10 ? '' : ' ')} in ${name[to]} is ${to === 10 ? v.toLocaleString('en-GB') : out.length > 24 ? 'rather long, so it is on the display' : out.split('').join(' ')}.`);
    },
  },
  {
    id: 'tl_convert', name: 'Unit converter', desc: 'Converts length, mass, volume, area, speed, temperature, pressure, energy, power, data, time and fuel economy.',
    re: new RegExp(String.raw`^(?:convert |what(?:'s| is) |how (?:much|many|far|long|big|heavy|fast) is )?(-?\d[\d,]*(?:\.\d+)?|\.\d+|an?|one) ?(${UNIT_RE}) (?:to|in|into|as|in to) (${UNIT_RE})$|^how many (${UNIT_RE}) (?:is|are|in) (-?\d[\d,]*(?:\.\d+)?|\.\d+|an?|one) ?(${UNIT_RE})$`),
    examples: ['convert 5 miles to km', 'what is 70 kg in stone', 'how many litres is 5 gallons', '1 gb in mb', '50 mpg to l/100km', '30 psi to bar'],
    async run(m, k) {
      const [v, a, b] = m[1] ? [pn(m[1]), unit(m[2]), unit(m[3])] : [pn(m[5]), unit(m[6]), unit(m[4])];
      if (!a || !b) throw new Error("I don't know that unit");
      const r = showConversion(k, v, a, b);
      return k.say(`${fmt(v)} ${uname(a, v)} is ${say4(r)} ${uname(b, Number(say4(r).replace(/,/g, '')))}.`);
    },
  },
  {
    id: 'tl_calc', name: 'Calculator', desc: 'A safe calculator: + − × ÷, powers, brackets, percentages, roots, trig in degrees, logs, pi and e.',
    re: /^(?:calculate |compute |work out |evaluate |what(?:'s| is) |how much is |solve )?(?=.*\d)(?=.*(?:[-+*/^%×÷!]|\bx\b|plus|minus|times|divided|over|mod|power|squared|cubed|root|sqrt|sin|cos|tan|log|ln|abs))((?:\d|[.,()+\-*/^%×÷! ]|x|pi|e|sqrt|cbrt|sin|cos|tan|log|ln|abs|plus|minus|times|multiplied by|divided by|over|modulo|mod|to the power of|squared|cubed|square root of|cube root of)+)$/,
    examples: ['calculate 12*(4+3)', "what's 12 times 7", 'what is 2 to the power of 10', 'sqrt 2 + sin 30'],
    async run(m, k) {
      const src = m[1].trim(); const v = evaluate(src);
      if (!isNum(v)) throw new Error(v !== v ? "that sum has no sensible answer" : 'that comes to infinity, sir');
      const pretty = normaliseExpr(src).replace(/\s+/g, ' ').trim().replace(/\*/g, '×').replace(/\//g, '÷').replace(/sqrt/g, '√').replace(/cbrt/g, '∛').replace(/\bpi\b/g, 'π');
      k.panel('CALCULATOR', k.ui.h(pretty + ' =') + k.ui.big(fmt(v, 12)) + k.ui.kv([['Rounded', fmt(Math.round(v * 100) / 100)], ['Scientific', v.toExponential(4)], Number.isInteger(v) && Math.abs(v) < 1e15 ? ['In words', v.toString().length < 10 ? numberWords(String(v)) : null] : null]) + (/sin|cos|tan/.test(src) ? k.ui.note('Trigonometry uses degrees.') : ''));
      return k.say(k.pick(['That comes to ', 'The answer is ', "That's "]) + fmt(v, 8) + '.');
    },
  },
  {
    id: 'tl_random', name: 'Random number', desc: 'Picks a random number in a range.',
    re: /^(?:give me |pick |generate |choose )?(?:a |an? )?random (?:whole )?number(?: (?:between|from) (-?\d+) (?:and|to) (-?\d+))?$/,
    examples: ['random number between 1 and 100', 'give me a random number', 'pick a random number from 1 to 6'],
    async run(m, k) {
      let a = m[1] != null ? +m[1] : 1, b = m[2] != null ? +m[2] : 100; if (a > b) [a, b] = [b, a];
      const r = a + rnd(b - a + 1);
      k.panel('RANDOM NUMBER', k.ui.h(`Between ${fmt(a)} and ${fmt(b)}`) + k.ui.big(fmt(r)) + k.ui.chips([`random number between ${a} and ${b}`]));
      return k.say(`${k.pick(['I choose', "Let's say", 'Your number is'])} ${fmt(r)}.`);
    },
  },
  {
    id: 'tl_password', name: 'Password generator', desc: 'Generates a strong random password and rates its strength.',
    re: /^(?:generate |make |create |give me |suggest |new )?(?:me )?(?:an? )?(?:new )?(?:(strong|secure|random|simple|long|short|pin) )?(?:password|pin code)(?: generator)?(?: (?:with |of )?(\d{1,3}) (?:characters|chars|letters|digits|long))?$/,
    examples: ['generate a password', 'make me a strong password with 24 characters', 'random password'],
    async run(m, k) {
      const pin = m[1] === 'pin' || /pin code/.test(m[0]);
      const len = Math.max(4, Math.min(128, +(m[2] || (pin ? 6 : m[1] === 'long' ? 32 : m[1] === 'short' ? 10 : 20))));
      const sets = pin ? ['0123456789'] : m[1] === 'simple' ? ['abcdefghijkmnpqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789'] : ['abcdefghijkmnopqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789', '!@#$%^&*-_=+?'];
      const pool = sets.join(''); let pw;
      do { pw = Array.from({ length: len }, () => pool[rnd(pool.length)]).join('') } while (len >= sets.length && !sets.every(s => [...pw].some(c => s.includes(c))));
      const bits = Math.round(len * Math.log2(pool.length)), [lab, cls] = entropyLabel(bits);
      k.panel('PASSWORD', k.ui.h('Fresh password', 'Made on this device with the browser\'s secure random generator; never sent anywhere.') +
        `<div style="font:600 clamp(18px,5cqw,30px) monospace;color:#fff;word-break:break-all;padding:12px;border:1px solid var(--c);background:rgba(0,0,0,.3);user-select:all">${k.esc(pw)}</div>` +
        strengthGauge(k, bits, lab) + k.ui.kv([['Length', len], ['Strength', lab], ['Entropy', bits + ' bits'], ['Time to crack', crackTime(bits)]]) + k.ui.chips(['generate a password', 'generate a passphrase', 'make me a long password']));
      if (hasDom() && navigator.clipboard) navigator.clipboard.writeText(pw).catch(() => {});
      return k.say(`Here's a ${lab.toLowerCase()} ${len} character ${pin ? 'PIN' : 'password'}; I've put it on the display${hasDom() ? ' and tried copying it for you' : ''}.`);
    },
  },
  {
    id: 'tl_passphrase', name: 'Passphrase generator', desc: 'A memorable passphrase of random words.',
    re: /^(?:generate |make |create |give me |suggest |new )?(?:me )?(?:an? )?(?:new )?(?:(\d) words? )?(?:memorable password|pass ?phrase)(?: (?:with |of )?(\d) words)?$/,
    examples: ['generate a passphrase', 'memorable password', 'make a passphrase with 5 words'],
    async run(m, k) {
      const n = Math.max(3, Math.min(9, +(m[1] || m[2] || 6)));
      const words = Array.from({ length: n }, () => WORDS[rnd(WORDS.length)]); const num = rnd(90) + 10;
      const phrase = words.map(w => w[0].toUpperCase() + w.slice(1)).join('-') + '-' + num;
      const bits = Math.round(n * Math.log2(WORDS.length) + Math.log2(90)), [lab] = entropyLabel(bits);
      k.panel('PASSPHRASE', k.ui.h('Memorable passphrase', `${n} random words from a list of ${WORDS.length}, plus a number`) + k.ui.quote(phrase) + strengthGauge(k, bits, lab) + k.ui.kv([['Strength', lab], ['Entropy', bits + ' bits'], ['Time to crack', crackTime(bits)]]) + k.ui.chips(['generate a passphrase', 'make a passphrase with 6 words']));
      return k.say(`How about ${words.join(', ')}, ${num}. ${lab}, and rather easier to remember.`);
    },
  },
  {
    id: 'tl_uuid', name: 'UUID generator', desc: 'Generates random version 4 UUIDs.',
    re: /^(?:generate |make |create |give me |new )?(?:me )?(?:an? |(\d{1,2}) )?(?:new |random )?(?:uuid|guid)s?$/,
    examples: ['generate a uuid', 'new guid', 'give me 5 uuids'],
    async run(m, k) {
      const n = Math.max(1, Math.min(20, +(m[1] || 1)));
      const one = () => crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (c ^ rnd(16) & 15 >> c / 4).toString(16));
      const ids = Array.from({ length: n }, one);
      k.panel('UUID', k.ui.h(n > 1 ? `${n} UUIDs` : 'UUID', 'Version 4, random') + `<div style="font:600 clamp(14px,3.4cqw,22px) monospace;color:#fff;user-select:all;line-height:1.7">${ids.map(k.esc).join('<br>')}</div>` + k.ui.chips(['generate a uuid', 'give me 5 uuids']));
      if (hasDom() && navigator.clipboard) navigator.clipboard.writeText(ids.join('\n')).catch(() => {});
      return k.say(n > 1 ? `${n} fresh UUIDs, on the display.` : `A fresh UUID, ending in ${ids[0].slice(-4).split('').join(' ')}.`);
    },
  },
  {
    id: 'tl_wifi_qr', name: 'Wi-Fi QR code', desc: 'A QR code guests can scan to join your Wi-Fi.',
    re: /^(?:make |create |generate |show )?(?:me )?(?:an? )?(?:(?:wi-?fi|wireless) qr(?: code)?|qr code for (?:my |the )?(?:wi-?fi|wireless))(?: for| network)*(?: network)? (.+?),? (?:with )?(?:password|pass|key) (.+)$/,
    examples: ['wifi qr code for network home sweet home password hunter22', 'make a qr code for my wifi skynet with password letmein'],
    async run(m, k, ctx) {
      const ssid = orig(m[1], ctx).trim(), pass = orig(m[2], ctx).trim();
      const e = s => s.replace(/([\\;,:"])/g, '\\$1');
      const data = `WIFI:T:WPA;S:${e(ssid)};P:${e(pass)};;`;
      k.panel('WI-FI QR', k.ui.h(ssid, 'Scan with a phone camera to join') + k.ui.qr(data) + k.ui.kv([['Network', ssid], ['Security', 'WPA/WPA2'], ['Password', pass]]) + k.ui.note('Names and passwords are case-sensitive; check they match your router.'));
      return k.say(`Here's a QR code for ${ssid}. Guests need only point their camera at it.`);
    },
  },
  {
    id: 'tl_qr', name: 'QR code', desc: 'Makes a QR code for any text or link.',
    re: /^(?:make |create |generate |show )?(?:me )?(?:an? )?qr ?code (?:for|of|with|to|saying) (.+)$/,
    examples: ['qr code for https://example.com', 'make a qr code for hello world'],
    async run(m, k, ctx) {
      const t = orig(m[1], ctx).trim(), url = /^(?:https?:\/\/|www\.)/i.test(t);
      k.panel('QR CODE', k.ui.h('QR code', t.length > 80 ? t.slice(0, 80) + '…' : t) + k.ui.qr(url && !/^http/i.test(t) ? 'https://' + t : t, 400) + k.ui.kv([['Type', url ? 'Link' : 'Text'], ['Length', t.length + ' characters']]));
      return k.say(url ? 'Your QR code is ready; any phone camera will open the link.' : 'Your QR code is ready, sir.');
    },
  },
  {
    id: 'tl_colour', name: 'Colour info', desc: 'Shows a colour swatch with its name, RGB, HSL and CMYK values.',
    re: new RegExp(String.raw`^(?:(?:show (?:me )?|what(?:'s| is) )?(?:the )?colou?r(?: info(?:rmation)?| code| details)?(?: for| of)? |what colou?r is |hex(?: colou?r)? (?:code )?)(${HEXC.slice(1, -1)}|${NAMED_RE})$`),
    examples: ['colour #ff8800', 'what colour is 336699', 'colour info for teal'],
    async run(m, k) {
      const hex = hexOf(m[1]), rgb = rgbOf(hex), [h, s, l] = hslOf(rgb), [c, mg, y, kk] = cmykOf(rgb), L = lum(rgb);
      let name = NAMED[m[1]] ? k.cap(m[1]) : '';
      try { const d = await k.get('https://www.thecolorapi.com/id?hex=' + hex, { ttl: 86400 }); if (d && d.name && d.name.value) name = d.name.value + (d.name.exact_match_name ? '' : ' (closest)') } catch {}
      const comp = fromHsl(h + 180, s, l);
      k.panel('COLOUR · #' + hex, k.ui.h(name || '#' + hex.toUpperCase(), '#' + hex.toUpperCase()) + swatch(hex) +
        k.ui.kv([['Hex', '#' + hex.toUpperCase()], ['RGB', rgb.join(', ')], ['HSL', `${h}°, ${s}%, ${l}%`], ['CMYK', `${c}, ${mg}, ${y}, ${kk}`], ['Brightness', Math.round(L * 100) + '%'], ['Text on it', L > .4 ? 'Black' : 'White'], ['Contrast vs white', fmt((1.05) / (L + .05), 3) + ':1']]) +
        swatchRow(paletteOf(hex).Complementary.concat(paletteOf(hex).Triadic.slice(1))) + k.ui.chips([`colour palette for #${hex}`, `colour #${comp}`]));
      return k.say(`That's ${name ? name.replace(' (closest)', '') + ', ' : ''}red ${rgb[0]}, green ${rgb[1]}, blue ${rgb[2]}.`);
    },
  },
  {
    id: 'tl_rgb', name: 'Hex and RGB converter', desc: 'Converts hex colour codes to RGB and back.',
    re: new RegExp(String.raw`^(?:convert )?(?:hex )?(?:${HEXC} (?:to|in|into|as) rgb|hex to rgb ${HEXC}|rgb ?\(?(\d{1,3})[, ]+(\d{1,3})[, ]+(\d{1,3})\)? (?:to|in|into|as) hex(?: code)?|rgb to hex \(?(\d{1,3})[, ]+(\d{1,3})[, ]+(\d{1,3})\)?)$`),
    examples: ['hex to rgb ff8800', 'convert #336699 to rgb', 'rgb 255 136 0 to hex', 'rgb to hex 12, 200, 180'],
    async run(m, k) {
      let hex, toHex = false;
      if (m[1] || m[2]) hex = hexOf(m[1] || m[2]);
      else { const v = (m[3] ? [m[3], m[4], m[5]] : [m[6], m[7], m[8]]).map(Number); if (v.some(x => x > 255)) throw new Error('RGB values run from 0 to 255'); hex = hexFrom(...v); toHex = true }
      const rgb = rgbOf(hex), [h, s, l] = hslOf(rgb);
      k.panel(toHex ? 'RGB → HEX' : 'HEX → RGB', k.ui.h(toHex ? `rgb(${rgb.join(', ')})` : '#' + hex.toUpperCase()) + k.ui.big(toHex ? '#' + hex.toUpperCase() : `${rgb.join(', ')}`) + swatch(hex, 80) +
        k.ui.kv([['Hex', '#' + hex.toUpperCase()], ['CSS rgb', `rgb(${rgb.join(', ')})`], ['CSS hsl', `hsl(${h}, ${s}%, ${l}%)`], ['Decimal', parseInt(hex, 16).toLocaleString('en-GB')]]));
      return k.say(toHex ? `That's hex ${hex.toUpperCase().split('').join(' ')}.` : `That's red ${rgb[0]}, green ${rgb[1]}, blue ${rgb[2]}.`);
    },
  },
  {
    id: 'tl_palette', name: 'Colour palette', desc: 'Complementary, analogous, triadic and shade palettes from one colour.',
    re: new RegExp(String.raw`^(?:(?:make |give me |show )?(?:me )?(?:an? |the )?colou?r (?:palette|scheme)|palette|(?:complementary|matching) colou?rs?|complement) (?:for|of|from|to|based on) (${HEXC.slice(1, -1)}|${NAMED_RE})$`),
    examples: ['colour palette for #3366cc', 'complementary colour of red', 'palette from teal'],
    async run(m, k) {
      const hex = hexOf(m[1]), p = paletteOf(hex);
      k.panel('PALETTE · #' + hex, k.ui.h('Palette from #' + hex.toUpperCase(), 'Tap a swatch for its details') + Object.entries(p).map(([name, list]) => `<p class="sub" style="margin:12px 0 0">${name}</p>` + swatchRow(list)).join(''));
      return k.say(`The complement of that colour is hex ${p.Complementary[1][1].toUpperCase().split('').join(' ')}. Four more schemes are on the display.`);
    },
  },
  {
    id: 'tl_ip', name: 'My IP and network', desc: 'Your public IP address, provider and approximate location.',
    re: /^(?:what(?:'s| is) )?(?:my )?(?:public |external )?ip(?: address)?$|^(?:show |what(?:'s| is) )?(?:my )?(?:network|connection) (?:info|information|details)$/,
    examples: ["what's my ip", 'my ip address', 'network info'],
    async run(m, k) {
      k.status('CHECKING NETWORK');
      const [v4, geo, v6] = await Promise.all([k.get('https://api.ipify.org?format=json', { ttl: 300 }), k.get('https://get.geojs.io/v1/ip/geo.json', { ttl: 300 }).catch(() => ({})), k.get('https://api64.ipify.org?format=json', { ttl: 300 }).catch(() => ({}))]);
      const conn = hasDom() && navigator.connection || {};
      const place = [geo.city, geo.region, geo.country].filter(Boolean).join(', ');
      const body = k.ui.kv([['IPv4', v4.ip], ['IPv6', v6.ip && v6.ip !== v4.ip ? v6.ip : 'Not in use'], ['Provider', geo.organization_name || geo.organization], ['ASN', geo.asn ? 'AS' + geo.asn : ''], ['Location', place], ['Time zone', geo.timezone], ['Connection', conn.effectiveType ? conn.effectiveType.toUpperCase() : ''], ['Downlink', conn.downlink ? conn.downlink + ' Mbps' : ''], ['Online', hasDom() ? (navigator.onLine ? 'Yes' : 'No') : '']]) + k.ui.chips(['internet speed test', 'device info']);
      const head = k.ui.h('Your connection', place ? 'Approximate location from IP: ' + place : '') + k.ui.big(v4.ip);
      if (geo.latitude && isFinite(+geo.latitude) && isFinite(+geo.longitude)) await k.mapPoints('NETWORK', [{ lat: +geo.latitude, lon: +geo.longitude, label: `${v4.ip} · ${geo.city || geo.country || 'you'}`, info: `<b>${k.esc(v4.ip)}</b><br>${k.esc(place)}<br>${k.esc(geo.organization_name || '')}`, size: 1.5 }], { html: head, after: body, height: '34vh', zoom: 9, kind: 'skill' }).catch(() => null);
      else k.panel('NETWORK', head + body);
      return k.say(`Your public IP address is ${v4.ip}${geo.organization_name ? `, through ${geo.organization_name}` : ''}.`);
    },
  },
  {
    id: 'tl_bmi', name: 'BMI calculator', desc: 'Body mass index from weight and height, metric or imperial.',
    re: /^(?:calculate |work out |what(?:'s| is) )?(?:my )?bmi(?: for| of| at| with| if i(?:'m| am))? (\d+(?:\.\d+)?) ?(kg|kgs|kilos?|kilograms?|lbs?|pounds?|stone|st)(?: (\d+(?:\.\d+)?) ?(?:lbs?|pounds?))?(?: and| at|,)? (\d+(?:\.\d+)?) ?(cm|centimetres?|centimeters?|m|metres?|meters?|ft|foot|feet|')(?: ?(\d+(?:\.\d+)?) ?(?:in|inches?|")?)?(?: tall)?$/,
    examples: ['bmi 70 kg 175 cm', 'calculate my bmi 180 pounds 5 foot 11', 'bmi for 11 stone 4 pounds and 1.8 m'],
    async run(m, k) {
      let kg = +m[1], cm = +m[4];
      if (/^(?:lb|pound)/.test(m[2])) kg *= 0.45359237; else if (/^st/.test(m[2])) kg = kg * 6.35029318 + (+m[3] || 0) * 0.45359237;
      if (/^(?:m|metre|meter)/.test(m[5])) cm *= 100; else if (/^(?:ft|foot|feet|')/.test(m[5])) cm = cm * 30.48 + (+m[6] || 0) * 2.54;
      if (cm < 50 || cm > 260 || kg < 10 || kg > 400) throw new Error("those measurements don't look quite right");
      const bmi = kg / (cm / 100) ** 2, band = bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Healthy weight' : bmi < 30 ? 'Overweight' : 'Obese';
      const lo = 18.5 * (cm / 100) ** 2, hi = 24.9 * (cm / 100) ** 2;
      k.panel('BMI', k.ui.h('Body mass index', `${fmt(kg, 3)} kg · ${fmt(cm, 3)} cm`) + k.ui.gauge(Math.round(bmi * 10) / 10, 40, band, bmi < 18.5 ? '#ffd166' : bmi < 25 ? '#7dffb0' : bmi < 30 ? '#ffd166' : '#ff6b6b') + k.ui.big(bmi.toFixed(1), band, bmi >= 18.5 && bmi < 25 ? 'up' : 'down') +
        k.ui.bars([{ label: 'Under 18.5', value: 18.5, show: 'Underweight' }, { label: '18.5–24.9', value: 24.9, show: 'Healthy' }, { label: '25–29.9', value: 29.9, show: 'Overweight' }, { label: '30+', value: 35, show: 'Obese' }, { label: 'You', value: Math.min(bmi, 40), show: bmi.toFixed(1) }]) +
        k.ui.kv([['Healthy range', `${fmt(lo, 3)}–${fmt(hi, 3)} kg`], ['In stone', `${Math.floor(kg / 6.35029318)} st ${Math.round(kg % 6.35029318 / 0.45359237)} lb`]]) + k.ui.note('BMI is a rough guide; it ignores muscle, build and age.'));
      return k.say(`Your BMI is ${bmi.toFixed(1)}, which counts as ${band.toLowerCase()}.`);
    },
  },
  {
    id: 'tl_base64', name: 'Base64', desc: 'Encodes or decodes Base64 text.',
    re: /^(?:base ?64 (encode|decode) (.+)|(encode|decode) (.+?) (?:in|to|from|as|with) base ?64)$/,
    examples: ['base64 encode hello world', 'base64 decode aGVsbG8gd29ybGQ=', 'encode jarvis in base64'],
    async run(m, k, ctx) {
      const mode = m[1] || m[3], t = orig(m[2] || m[4], ctx); let out;
      if (mode === 'encode') { const b = new TextEncoder().encode(t); let s = ''; b.forEach(x => s += String.fromCharCode(x)); out = btoa(s) }
      else { try { const s = atob(t.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/')); out = new TextDecoder().decode(Uint8Array.from(s, c => c.charCodeAt(0))) } catch { throw new Error("that isn't valid Base64, I'm afraid") } }
      k.panel('BASE64 · ' + mode.toUpperCase(), k.ui.h(mode === 'encode' ? 'Encoded' : 'Decoded', t.length > 60 ? t.slice(0, 60) + '…' : t) + `<div style="font:600 18px monospace;color:#fff;word-break:break-all;padding:12px;border:1px solid var(--c);background:rgba(0,0,0,.3);user-select:all">${k.esc(out)}</div>` + k.ui.kv([['Input', t.length + ' chars'], ['Output', out.length + ' chars']]));
      return k.say(mode === 'encode' ? 'Encoded, sir. It is on the display.' : out.length < 80 ? `It says: ${out}` : 'Decoded; it is rather long, so it is on the display.');
    },
  },
  {
    id: 'tl_url', name: 'URL encode', desc: 'Percent-encodes or decodes text for URLs.',
    re: /^(?:url|uri|percent) ?(encode|decode) (.+)$/,
    examples: ['url encode hello world & more', 'url decode caf%c3%a9%20au%20lait'],
    async run(m, k, ctx) {
      const t = orig(m[2], ctx); let out;
      try { out = m[1] === 'encode' ? encodeURIComponent(t) : decodeURIComponent(t.replace(/\+/g, ' ')) } catch { throw new Error("that isn't valid URL encoding") }
      k.panel('URL ' + m[1].toUpperCase(), k.ui.h(m[1] === 'encode' ? 'URL-encoded' : 'URL-decoded', t) + `<div style="font:600 18px monospace;color:#fff;word-break:break-all;padding:12px;border:1px solid var(--c);background:rgba(0,0,0,.3);user-select:all">${k.esc(out)}</div>`);
      return k.say(m[1] === 'encode' ? 'Encoded for a web address, sir.' : `Decoded, it reads: ${out.slice(0, 120)}`);
    },
  },
  {
    id: 'tl_lorem', name: 'Lorem ipsum', desc: 'Placeholder text for designs and layouts.',
    re: /^(?:give me |generate |write |make )?(?:some )?(?:(\d{1,3}|a|one|two|three|four|five) (paragraphs?|sentences?|words) (?:of )?)?(?:lorem ipsum|placeholder text|dummy text|filler text)(?: text)?$/,
    examples: ['lorem ipsum', 'give me 3 paragraphs of lorem ipsum', '50 words of placeholder text'],
    async run(m, k) {
      const W = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua ut enim ad minim veniam quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt in culpa qui officia deserunt mollit anim id est laborum'.split(' ');
      const nw = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5 }; const n = Math.min(+(nw[m[1]] || m[1] || 0) || (m[2] && m[2][0] === 'w' ? 50 : m[2] && m[2][0] === 's' ? 5 : 3), m[2] && m[2][0] === 'w' ? 1000 : 30);
      let wi = 0; const word = () => W[wi++ % W.length];
      const sentence = () => { const len = 8 + rnd(10); const s = Array.from({ length: len }, word).join(' '); return s[0].toUpperCase() + s.slice(1) + '.' };
      const para = () => Array.from({ length: 4 + rnd(3) }, sentence).join(' ');
      const kind = m[2] ? m[2][0] : 'p';
      const out = kind === 'w' ? [(() => { const s = Array.from({ length: n }, word).join(' '); return s[0].toUpperCase() + s.slice(1) + '.' })()] : kind === 's' ? [Array.from({ length: n }, sentence).join(' ')] : Array.from({ length: n }, para);
      k.panel('LOREM IPSUM', k.ui.h('Placeholder text', `${n} ${kind === 'w' ? 'words' : kind === 's' ? 'sentences' : 'paragraphs'}`) + `<div style="user-select:all">${out.map(k.ui.p).join('')}</div>` + k.ui.chips(['give me 1 paragraph of lorem ipsum', '50 words of lorem ipsum']));
      return k.say('Some suitably meaningless Latin, sir.');
    },
  },
  {
    id: 'tl_stopwatch', name: 'Stopwatch', desc: 'A live stopwatch with start, stop, lap and reset.',
    re: /^(?:start |open |show |launch |give me )?(?:a |the |my )?stop ?watch$/,
    examples: ['start a stopwatch', 'stopwatch'],
    async run(m, k) {
      const st = k.store.get('stopwatch', { acc: 0, since: null, laps: [] });
      if (/^start/.test(m[0]) && !st.since) st.since = Date.now();
      const el = (ms) => { const t = Math.floor(ms / 10), cs = t % 100, s = Math.floor(t / 100) % 60, mi = Math.floor(t / 6000) % 60, h = Math.floor(t / 360000); return (h ? h + ':' : '') + String(mi).padStart(2, '0') + ':' + String(s).padStart(2, '0') + '.' + String(cs).padStart(2, '0') };
      const now = () => st.acc + (st.since ? Date.now() - st.since : 0);
      const btn = (a, label) => `<button type="button" data-sw="${a}" style="background:none;border:1px solid var(--c);color:var(--c2);padding:10px 18px;cursor:pointer;font:600 14px Orbitron,sans-serif;letter-spacing:.1em">${label}</button>`;
      const wb = k.panel('STOPWATCH', `<div class="big sw-t">${el(now())}</div><div style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0">${btn('go', 'START / STOP')}${btn('lap', 'LAP')}${btn('reset', 'RESET')}</div><div class="sw-laps"></div>`, 'stopwatch');
      k.store.set('stopwatch', st);
      if (hasDom() && wb && wb.querySelector) {
        const tEl = wb.querySelector('.sw-t'), lapEl = wb.querySelector('.sw-laps');
        const drawLaps = () => { lapEl.innerHTML = st.laps.length ? k.ui.table(['Lap', 'Split', 'Total'], st.laps.map((t, i) => [i + 1, el(t - (st.laps[i - 1] || 0)), el(t)]).reverse()) : '' };
        drawLaps();
        wb.addEventListener('click', e => {
          const b = e.target.closest('[data-sw]'); if (!b) return; const a = b.dataset.sw;
          if (a === 'go') { if (st.since) { st.acc += Date.now() - st.since; st.since = null } else st.since = Date.now() }
          else if (a === 'lap') st.laps.push(now());
          else { st.acc = 0; st.since = null; st.laps = [] }
          k.store.set('stopwatch', st); tEl.textContent = el(now()); drawLaps();
        });
        const iv = setInterval(() => { if (!wb.isConnected) return clearInterval(iv); if (st.since) tEl.textContent = el(now()) }, 47);
      }
      return k.say(st.since ? 'Stopwatch running, sir.' : 'Stopwatch ready. Press start when you are.');
    },
  },
  {
    id: 'tl_tally', name: 'Tally counter', desc: 'A tap counter that remembers its count.',
    re: /^(?:open |start |show |give me )?(?:a |the |my )?(?:tally(?: counter)?|click(?:er)? counter|clicker|people counter|tap counter|head counter)$/,
    examples: ['tally counter', 'open a click counter', 'tally'],
    async run(m, k) {
      let n = k.store.get('tally', 0);
      const btn = (a, label, big) => `<button type="button" data-tl="${a}" style="background:${big ? 'color-mix(in srgb,var(--c) 18%,transparent)' : 'none'};border:1px solid var(--c);color:#fff;padding:${big ? '22px 40px' : '10px 18px'};cursor:pointer;font:700 ${big ? 28 : 14}px Orbitron,sans-serif">${label}</button>`;
      const wb = k.panel('TALLY', `<div class="big tl-n" style="text-align:center">${n}</div><div style="display:flex;gap:10px;justify-content:center;align-items:center;flex-wrap:wrap;margin:14px 0">${btn('dn', '−1')}${btn('up', '+1', true)}${btn('reset', 'RESET')}</div>${k.ui.note('Saved on this device. Space bar or Enter adds one while the panel is focused.')}`, 'tally');
      if (hasDom() && wb && wb.querySelector) {
        const nEl = wb.querySelector('.tl-n'); const set = v => { n = Math.max(0, v); k.store.set('tally', n); nEl.textContent = n };
        wb.addEventListener('click', e => { const b = e.target.closest('[data-tl]'); if (!b) return; const a = b.dataset.tl; set(a === 'up' ? n + 1 : a === 'dn' ? n - 1 : 0) });
        wb.tabIndex = 0; wb.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); set(n + 1) } });
      }
      return k.say(n ? `Tally counter open. You're at ${n}.` : 'Tally counter ready, sir. Tap to count.');
    },
  },
  {
    id: 'tl_device', name: 'Device info', desc: 'Screen, browser, system, memory and battery details.',
    re: /^(?:(?:show |what(?:'s| is) )?(?:my |the )?(?:device|screen|system|browser|computer) (?:info|information|details|specs|size|resolution)|what browser am i (?:using|on)|(?:what(?:'s| is) )?my (?:screen size|screen resolution|battery(?: level)?)|battery (?:level|status))$/,
    examples: ['device info', 'what browser am i using', 'battery level'],
    async run(m, k) {
      const nav = typeof navigator !== 'undefined' ? navigator : {}, ua = nav.userAgent || '';
      const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : /Node/.test(ua) ? 'Node.js' : 'an unknown browser';
      const os = /Windows/.test(ua) ? 'Windows' : /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'macOS' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : (nav.platform || '');
      let bat = null; try { if (nav.getBattery) bat = await nav.getBattery() } catch {}
      const scr = typeof screen !== 'undefined' ? `${screen.width} × ${screen.height}` : '', win = hasDom() ? `${window.innerWidth} × ${window.innerHeight}` : '';
      const pairs = [['Browser', browser], ['System', os], ['Screen', scr], ['Window', win], ['Pixel ratio', hasDom() ? window.devicePixelRatio + '×' : ''], ['CPU threads', nav.hardwareConcurrency], ['Memory', nav.deviceMemory ? '≥ ' + nav.deviceMemory + ' GB' : ''], ['Language', nav.language], ['Time zone', Intl.DateTimeFormat().resolvedOptions().timeZone], ['Touch', hasDom() ? (nav.maxTouchPoints > 0 ? 'Yes' : 'No') : ''], ['Online', typeof nav.onLine === 'boolean' ? (nav.onLine ? 'Yes' : 'No') : ''], ['Battery', bat ? Math.round(bat.level * 100) + '%' + (bat.charging ? ' ⚡ charging' : '') : 'Not reported'], ['Dark mode', hasDom() && window.matchMedia ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'Yes' : 'No') : '']];
      k.panel('DEVICE', k.ui.h(`${browser} on ${os || 'this device'}`, ua) + k.ui.kv(pairs) + k.ui.chips(["what's my ip", 'internet speed test']));
      if (/battery/.test(m[0])) return k.say(bat ? `The battery is at ${Math.round(bat.level * 100)} percent${bat.charging ? ' and charging' : ''}.` : "This browser won't tell me the battery level, I'm afraid.");
      return k.say(`You're using ${browser}${os ? ' on ' + os : ''}${scr ? `, with a ${scr.replace(' × ', ' by ')} screen` : ''}.`);
    },
  },
  {
    id: 'tl_speed', name: 'Internet speed test', desc: 'Measures download speed and latency against Cloudflare.',
    re: /^(?:run |do |start |test )?(?:an? |my )?(?:internet |broadband |wi-?fi |network |connection |download )?speed ?test$|^how fast is (?:my |the )?(?:internet|connection|broadband|wi-?fi)$|^test my (?:internet|connection|broadband|wi-?fi)(?: speed)?$/,
    examples: ['internet speed test', 'how fast is my internet', 'speed test'],
    async run(m, k) {
      k.status('MEASURING SPEED'); k.say('Testing your connection. One moment.');
      const base = 'https://speed.cloudflare.com/__down?bytes=', t = () => performance.now();
      const pings = []; for (let i = 0; i < 4; i++) { const s = t(); await k.text(base + '0&r=' + Math.random(), { ttl: 0 }); pings.push(t() - s) }
      const run = async bytes => { const s = t(); const body = await k.text(base + bytes + '&r=' + Math.random(), { ttl: 0 }); const sec = (t() - s) / 1000; return { mbps: body.length * 8 / sec / 1e6, sec, bytes: body.length } };
      const probe = await run(1e6);
      const want = probe.mbps * 1e6 / 8 * 3, size = [2e6, 5e6, 10e6, 25e6].find(x => x >= want) || 25e6; // Cloudflare only serves round sizes reliably
      const main = await run(size);
      const mbps = Math.max(probe.mbps, main.mbps), ping = Math.min(...pings), jitter = pings.length > 1 ? pings.slice(1).reduce((a, p, i) => a + Math.abs(p - pings[i]), 0) / (pings.length - 1) : 0;
      const verdict = mbps > 300 ? 'Blistering' : mbps > 100 ? 'Very fast' : mbps > 30 ? 'Good for 4K streaming' : mbps > 10 ? 'Fine for HD video' : 'On the slow side';
      k.panel('SPEED TEST', k.ui.h('Download speed', verdict) + `<div style="display:flex;flex-wrap:wrap;justify-content:center;gap:8px">${k.ui.gauge(Math.round(mbps), mbps > 500 ? 1000 : 500, 'Mbps down', mbps > 30 ? '#7dffb0' : mbps < 10 ? '#ff6b6b' : '#ffd166')}${k.ui.gauge(Math.round(ping), 200, 'ms latency', ping < 40 ? '#7dffb0' : ping < 100 ? '#ffd166' : '#ff6b6b')}</div>` + k.ui.big(fmt(mbps, 3), 'Mbps', mbps > 30 ? 'up' : mbps < 10 ? 'down' : '') +
        k.ui.kv([['Latency', Math.round(ping) + ' ms'], ['Jitter', Math.round(jitter) + ' ms'], ['Downloaded', fmt((probe.bytes + main.bytes) / 1e6, 3) + ' MB'], ['Megabytes/s', fmt(mbps / 8, 3) + ' MB/s'], ['1 GB file', fmt(8000 / mbps / 60, 3) + ' min'], ['Server', 'Cloudflare']]) +
        k.ui.note('Download only; latency includes browser overhead. Results vary with Wi-Fi and other traffic.') + k.ui.chips(['internet speed test', "what's my ip"]));
      return k.say(`You're getting about ${Math.round(mbps)} megabits per second, with ${Math.round(ping)} milliseconds of latency. ${verdict}.`);
    },
  },
  {
    id: 'tl_shorten', name: 'Link shortener', desc: 'Shortens a long link with is.gd.',
    re: /^(?:shorten|shrink|make (?:a )?short (?:link|url) (?:for|of))(?: (?:this |the |a )?(?:link|url))?(?: for)? ((?:https?:\/\/)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:[/?#]\S*)?)$/,
    examples: ['shorten https://example.com/some/very/long/path?with=query', 'shorten the link en.wikipedia.org/wiki/butler'],
    async run(m, k, ctx) {
      let u = orig(m[1], ctx); if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
      k.status('SHORTENING');
      const d = await k.get('https://is.gd/create.php?format=json&url=' + encodeURIComponent(u), { ttl: 86400 });
      if (!d.shorturl) throw new Error(d.errormessage || 'the shortener turned that link down');
      k.panel('SHORT LINK', k.ui.h('Short link', u.length > 80 ? u.slice(0, 80) + '…' : u) + k.ui.big(d.shorturl.replace(/^https?:\/\//, '')) + k.ui.links([['Open', d.shorturl]]) + k.ui.qr(d.shorturl, 240) + k.ui.kv([['Original', u.length + ' chars'], ['Short', d.shorturl.length + ' chars']]));
      if (hasDom() && navigator.clipboard) navigator.clipboard.writeText(d.shorturl).catch(() => {});
      return k.say(`Done, sir. The new link is is dot gd slash ${d.shorturl.split('/').pop().split('').join(' ')}.`);
    },
  },
];
export default skills;
