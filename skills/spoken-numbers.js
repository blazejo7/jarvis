// Numbers as a person says them, for anything spoken (browser voice, live voice, phone).
// Voices read "£1075" or "1075" digit by digit ("one zero seven five"); Szymon wants "one thousand and
// seventy-five pounds". Shared by the browser (window.spokenNumbers) and the server (globalThis.spokenNumbers).
// Only amounts and counts change: times (11:56), dates (17/12), years (2026), order refs (#1832), decimals that
// aren't money (29.6°) and long digit runs like phone numbers are left alone.
(function (g) {
  const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  function under1000(n) {
    const h = Math.floor(n / 100), r = n % 100, out = [];
    if (h) out.push(ONES[h] + ' hundred');
    if (r) {
      const w = r < 20 ? ONES[r] : TENS[Math.floor(r / 10)] + (r % 10 ? '-' + ONES[r % 10] : '');
      out.push((h ? 'and ' : '') + w);
    }
    return out.join(' ');
  }
  function words(n) {
    n = Math.floor(Math.abs(n));
    if (n === 0) return 'zero';
    const parts = [], scales = [[1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']];
    for (const [v, name] of scales) if (n >= v) { parts.push(under1000(Math.floor(n / v)) + ' ' + name); n %= v }
    if (n) parts.push((parts.length && n < 100 ? 'and ' : '') + under1000(n));
    return parts.join(' ');
  }
  const CUR = { '£': ['pound', 'pounds', 'pence'], '$': ['dollar', 'dollars', 'cents'], '€': ['euro', 'euros', 'cents'], '฿': ['baht', 'baht', 'satang'] };
  const CODE = { GBP: '£', USD: '$', EUR: '€', THB: '฿' };
  const SCALE = { k: 1e3, K: 1e3, m: 1e6, M: 1e6, bn: 1e9, million: 1e6, billion: 1e9, thousand: 1e3 };
  function money(sym, num, scale) {
    const [one, many, minor] = CUR[sym];
    let v = +String(num).replace(/,/g, '');
    if (scale) { const s = SCALE[scale]; v = v * s; return words(v) + ' ' + many } // £1.2m -> one million two hundred thousand pounds
    const whole = Math.floor(v), cents = Math.round((v - whole) * 100);
    let s = words(whole) + ' ' + (whole === 1 ? one : many);
    if (cents) s += ' ' + words(cents) + (sym === '£' ? '' : ' ' + minor); // "five pounds fifty", "ten dollars twenty cents"
    return s;
  }
  function spokenNumbers(text) {
    let t = String(text == null ? '' : text);
    // £1,075.50  $3k  ฿5000
    t = t.replace(/([£$€฿])\s?(\d[\d,]*(?:\.\d{1,2})?)(?:\s?(bn|k|K|m|M|million|billion|thousand)\b)?/g, (m, sym, num, sc) => money(sym, num, sc));
    // 1,075 GBP / 5000 THB / 250 baht
    t = t.replace(/\b(\d[\d,]*(?:\.\d{1,2})?)\s?(GBP|USD|EUR|THB)\b/g, (m, num, code) => money(CODE[code], num));
    // Plain counts with a thousands comma (64,514) or 4-6 digits (1075), not years, refs, times, decimals or codes.
    t = t.replace(/(^|[\s(])(\d{1,3}(?:,\d{3})+|\d{4,6})(?![\d:/-]|[.,]\d)(?=$|[\s.,!?;)%])/g, (m, pre, num, at, all) => {
      const v = +num.replace(/,/g, '');
      // Part of a phone number or code ("+1 217 434 3511"): neighbouring digit groups, so leave it.
      if (/\d[\s-]?$/.test(all.slice(0, at + pre.length)) || /^[\s-]?\d/.test(all.slice(at + m.length))) return m;
      if (!num.includes(',') && v >= 1900 && v <= 2099) return m; // a year
      return pre + words(v);
    });
    return t;
  }
  g.spokenNumbers = spokenNumbers;
  g.numberWords = words;
})(typeof window !== 'undefined' ? window : globalThis);
