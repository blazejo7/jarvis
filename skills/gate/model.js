// Gate designer model: turns a spoken description into a gate spec, a 3D part list and a quote.
// Pure maths, no DOM, so it runs in the browser (skills/gate.js) and in Node tests.
//   parse("pair of 3.6m by 1.8m driveway gates with spear tops in anthracite", prev?) -> spec
//   build(spec) -> { parts, kg, area, bom }   (parts are boxes and tubes in millimetres)
//   quote(spec, built, rates?) -> { lines, net, vat, total, hours, days }
// Rates are estimates for a UK fabricator. Szymon can override any of them: "set labour rate to 45".

export const DEFAULT_RATES = {
  steelPerKg: 1.6,       // £/kg mild steel box, bar and flat, delivered
  waste: 0.1,            // offcuts
  timberPerM2: 85,       // £/m² cedar or larch slats/boards, supplied and machined
  coatPerM2: 24,         // £/m² shot blast + zinc primer + polyester powder coat
  galvPerKg: 0.95,       // £/kg hot-dip galvanising (when galvanised)
  labourPerHour: 40,     // £/h fabrication
  installPerDay: 480,    // £/day, two fitters
  markup: 25,            // % on materials
  hingesPerLeaf: 65,     // adjustable weld-on hinges, pair per leaf
  lock: 95,              // lock + keep or drop bolt set
  finial: 4.5,           // cast spear or ball top, each
  slidingKit: 320,       // track, wheels, guide rollers, catcher
  motorSwingPair: 1150,  // underground or ram kit for a pair
  motorSwingSingle: 780,
  motorSliding: 690,
  vat: 20,
};

export const COLOURS = {
  black: { name: 'Jet black RAL 9005', hex: '#141414' },
  anthracite: { name: 'Anthracite grey RAL 7016', hex: '#3a4045' },
  grey: { name: 'Window grey RAL 7040', hex: '#8d959b' },
  white: { name: 'Traffic white RAL 9016', hex: '#eef0ec' },
  green: { name: 'Moss green RAL 6005', hex: '#1f3a2c' },
  blue: { name: 'Steel blue RAL 5011', hex: '#1c2633' },
  bronze: { name: 'Bronze metallic', hex: '#6b4a2e' },
  galvanised: { name: 'Galvanised (no paint)', hex: '#a9b1b5' },
};
const COLOUR_RE = /\b(black|anthracite|charcoal|dark grey|dark gray|grey|gray|silver|white|cream|green|blue|navy|bronze|brown|galvani[sz]ed|galv)\b/;
const COLOUR_KEY = { charcoal: 'anthracite', 'dark grey': 'anthracite', 'dark gray': 'anthracite', gray: 'grey', silver: 'grey', cream: 'white', navy: 'blue', brown: 'bronze', galv: 'galvanised', galvanized: 'galvanised' };

const NUM = '(\\d+(?:\\.\\d+)?)';
const UNIT = '(mm|millimet(?:re|er)s?|cm|centimet(?:re|er)s?|m|met(?:re|er)s?|ft|feet|foot|inch(?:es)?|in)?';
const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, twenty: 20, fifty: 50, hundred: 100 };
const words = s => String(s).toLowerCase().replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|twelve|twenty|fifty|hundred)\b(?! (?:leaf|leaves|gates?)\b)/g, w => WORDS[w]).replace(/(\d) point (\d)/g, '$1.$2');
export function toMm(v, unit) {
  v = parseFloat(v); unit = unit || '';
  if (/^mm|millim/.test(unit)) return v; if (/^cm|centim/.test(unit)) return v * 10;
  if (/^(?:m|met)/.test(unit)) return v * 1000; if (/^(?:ft|feet|foot)/.test(unit)) return v * 304.8; if (/^in/.test(unit)) return v * 25.4;
  return v <= 20 ? v * 1000 : v;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Section helpers (mm). kg/m from cross-section area at 7850 kg/m³.
const box = (a, t) => ({ shape: 'box', a, b: a, t, name: `${a}×${a}×${t} box`, area: 4 * a * t - 4 * t * t, perim: 4 * a });
const bar = a => ({ shape: 'bar', a, b: a, name: `${a} mm square bar`, area: a * a, perim: 4 * a });
const flat = (a, t) => ({ shape: 'flat', a, b: t, name: `${a}×${t} flat`, area: a * t, perim: 2 * (a + t) });
const kgm = s => s.area * 1e-6 * 7850;

// ---------- parse ----------
export function parse(text, prev = null) {
  const s = words(text);
  const has = re => re.test(s);
  const spec = prev ? { ...prev } : { W: 0, H: 0, leaves: 0, type: 'swing', style: 'bars', top: 'flat', finials: null, colour: 'black', infill: 'steel', automation: false, posts: true, gap: 100, barSize: 20, frameSize: 0, use: 'driveway' };

  // what it is for
  if (has(/\b(pedestrian|side|garden|walk ?way|path|footpath|personal|entrance|front door)\b/) && !has(/\bdriveway\b/)) spec.use = 'pedestrian';
  if (has(/\b(driveway|drive|vehicle|car|entrance gates|carriage)\b/)) spec.use = 'driveway';

  // size: "3.6m by 1.8m", "3600 x 1800", "3.6 metres wide and 1.8 high", "4 metres wide"
  let m = s.match(new RegExp(NUM + '\\s*' + UNIT + '\\s*(?:wide\\s*)?(?:x|by|\\*|wide and|wide by|wide,)\\s*' + NUM + '\\s*' + UNIT));
  if (m) { spec.W = toMm(m[1], m[2]); spec.H = toMm(m[3], m[4]) }
  else {
    const w = s.match(new RegExp(NUM + '\\s*' + UNIT + '\\s*(?:wide|width|opening|across)')) || s.match(new RegExp('(?:width|opening)(?: of)?\\s*' + NUM + '\\s*' + UNIT));
    const h = s.match(new RegExp(NUM + '\\s*' + UNIT + '\\s*(?:high|tall|height)')) || s.match(new RegExp('(?:height)(?: of)?\\s*' + NUM + '\\s*' + UNIT));
    const w2 = !w && s.match(new RegExp(NUM + '\\s*' + UNIT + '\\s+(?:[a-z]+\\s+){0,3}gates?\\b'));
    if (w) spec.W = toMm(w[1], w[2]); else if (w2) spec.W = toMm(w2[1], w2[2]);
    if (h) spec.H = toMm(h[1], h[2]);
    if (has(/\b(wider|bigger)\b/) && !w) spec.W = (spec.W || 3600) + 500;
    if (has(/\b(narrower|smaller)\b/) && !w) spec.W = Math.max(800, (spec.W || 3600) - 500);
    if (has(/\b(taller|higher)\b/) && !h) spec.H = (spec.H || 1800) + 200;
    if (has(/\b(shorter|lower)\b/) && !h) spec.H = Math.max(600, (spec.H || 1800) - 200);
  }
  if (!spec.W) spec.W = spec.use === 'pedestrian' ? 1000 : 3600;
  if (!spec.H) spec.H = spec.use === 'pedestrian' ? 1800 : 1800;
  spec.W = clamp(spec.W, 500, 12000); spec.H = clamp(spec.H, 500, 3500);

  // swing pair, single or sliding
  if (has(/\b(slid(?:ing|er|e)|cantilever|rolling)\b/)) spec.type = 'sliding';
  if (has(/\b(swing|swinging|hinged)\b/)) spec.type = 'swing';
  let leaves = 0;
  if (has(/\b(pair|double|two leaf|2 leaf|twin|split|two gates|2 gates|gates)\b/)) leaves = 2;
  if (has(/\b(single|one leaf|1 leaf|one gate)\b/)) leaves = 1;
  if (spec.type === 'sliding') spec.leaves = 1;
  else if (leaves) spec.leaves = leaves;
  else if (!prev || prev.type === 'sliding' || spec.W !== prev.W) spec.leaves = spec.W > 2400 ? 2 : 1;

  // infill style
  if (has(/\b(vertical (?:bars?|railings?|pickets?)|bars|railings?|pickets?|spindles?|balusters?|traditional|classic|estate|wrought)\b/)) spec.style = 'bars';
  if (has(/\b(horizontal|slatted|slats?|louvred?|modern|contemporary|venetian)\b/)) spec.style = 'slats';
  if (has(/\b(close ?boarded|boarded|boards?|solid|privacy|cladding|clad|feather ?edge|tongue and groove|panel(?:led)?)\b/)) spec.style = 'boards';
  if (has(/\b(mesh|weld ?mesh|security mesh|v ?mesh)\b/)) spec.style = 'mesh';
  if (has(/\b(timber|wood(?:en)?|cedar|larch|oak|iroko|sapele|accoya|composite)\b/)) { spec.infill = 'timber'; if (spec.style === 'bars' && !has(/\bbars|railings?|pickets?|spindles?\b/)) spec.style = has(/\bvertical\b/) ? 'boards' : 'slats' }
  if (has(/\b(steel|metal|aluminium|aluminum) (slats?|boards?|sheet|cladding|infill)\b|\b(sheet|plate)\b/)) spec.infill = 'steel';
  if ((spec.style === 'slats' || spec.style === 'boards') && !prev && !has(/\b(steel|metal|aluminium|aluminum|sheet|plate)\b/)) spec.infill = 'timber';
  if (spec.style === 'bars' || spec.style === 'mesh') spec.infill = 'steel';

  // top shape and finials
  if (has(/\b(flat top(?:ped)?|straight top|level top|flat)\b/)) spec.top = 'flat';
  if (has(/\b(arch(?:ed)?|bow top|convex|curved top|domed|rising)\b/)) spec.top = 'arch';
  if (has(/\b(concave|dipped|dip|swan ?neck|hooped|inverted arch|bow down)\b/)) spec.top = 'bow';
  if (has(/\b(spears?|spikes?|spiked|finials?|fleur de lys|arrowheads?|points?)\b/)) spec.finials = 'spear';
  if (has(/\b(ball tops?|balls?|ball finials?)\b/)) spec.finials = 'ball';
  if (has(/\b(no|without|remove(?: the)?) (spears?|spikes?|finials?|balls?|tops)\b/)) spec.finials = null;
  if (spec.style !== 'bars') spec.finials = spec.finials && spec.style === 'mesh' ? null : spec.finials;

  // colour
  const c = s.match(COLOUR_RE); if (c) spec.colour = COLOUR_KEY[c[1]] || c[1].replace('galvanized', 'galvanised');

  // automation and posts
  if (has(/\b(automat(?:ed|ic|ion)|electric|motor(?:ised|ized)?|remote|powered|intercom|opener)\b/)) spec.automation = true;
  if (has(/\b(no|without|remove(?: the)?) (automation|motors?|opener)\b|\bmanual\b/)) spec.automation = false;
  if (has(/\b(brick|stone|existing) (pillars?|piers?|posts?)\b|\bno posts\b|\bwithout posts\b/)) spec.posts = false;
  if (has(/\b(with|add|steel) posts\b/)) spec.posts = true;

  // explicit bar size and gap: "25mm bars", "100mm gaps"
  m = s.match(/(\d{2})\s*(?:mm)?\s*(?:square )?(?:bars?|pickets?|railings?|spindles?)/); if (m) spec.barSize = clamp(+m[1], 12, 40);
  m = s.match(/(\d{2,3})\s*(?:mm)?\s*(?:gaps?|spacing)/); if (m) spec.gap = clamp(+m[1], 40, 200);
  if (has(/\b(child safe|dog proof|pet proof)\b/)) spec.gap = 90;
  return spec;
}

// ---------- describe ----------
export function describe(spec) {
  const what = spec.type === 'sliding' ? 'sliding gate' : spec.leaves > 1 ? 'pair of swing gates' : 'single swing gate';
  const style = { bars: 'vertical bars', slats: `horizontal ${spec.infill === 'timber' ? 'timber ' : 'steel '}slats`, boards: `vertical ${spec.infill === 'timber' ? 'timber ' : 'steel '}boards`, mesh: 'weld mesh' }[spec.style];
  const top = { flat: 'flat top', arch: 'arched top', bow: 'concave bow top' }[spec.top];
  return `${(spec.W / 1000).toFixed(2).replace(/\.?0+$/, '')} m × ${(spec.H / 1000).toFixed(2).replace(/\.?0+$/, '')} m ${what}, ${style}, ${top}${spec.finials ? ` with ${spec.finials} finials` : ''}, ${COLOURS[spec.colour]?.name || spec.colour}${spec.automation ? ', automated' : ''}`;
}

// ---------- build: part list in millimetres ----------
// Origin: ground level, centre of the opening. x across, y up, z through the gate.
// Each part: { k: kind, leaf: -1 (fixed) or leaf index, g: 'box'|'cyl'|'cone'|'sphere'|'tube', p: [x,y,z] centre, s: [w,h,d] size, mat: 'steel'|'timber'|'hw', pts?: tube path, order }
export function build(spec) {
  const parts = [], bom = [];
  const W = spec.W, H = spec.H, L = spec.leaves;
  const post = box(spec.W > 4000 || spec.type === 'sliding' ? 120 : 100, 4);
  const fs = spec.frameSize || (H > 1800 || W / L > 2000 ? 60 : spec.use === 'pedestrian' ? 40 : 50);
  const frame = box(fs, 3), barS = bar(spec.barSize), slatT = spec.infill === 'timber' ? 20 : 3;
  const ground = 50;                           // clearance under the gate
  const rise = spec.top === 'flat' ? 0 : clamp(W * 0.08, 120, 350);
  const leafW = spec.type === 'sliding' ? W + 400 : (W - (L > 1 ? 10 : 0)) / L - 15; // sliding overlaps, swing leaves have gaps
  const add = (k, o) => { parts.push({ k, leaf: -1, mat: 'steel', order: 0, ...o }); };
  const len = { frame: 0, bars: 0, posts: 0, flat: 0 }; let timberArea = 0, finials = 0;

  // top profile across the whole opening (x in -W/2..W/2) -> extra height
  const topAt = x => { if (!rise) return 0; const t = clamp((x + W / 2) / W, 0, 1); const s = Math.sin(Math.PI * t); return spec.top === 'arch' ? rise * s : -rise * s; };

  // posts: hinge/catch posts either side. A sliding gate's guide post stands in front of the leaf.
  if (spec.posts) {
    const ph = H + ground + 100;
    for (const sx of [-1, 1]) {
      const x = sx * (W / 2 + post.a / 2 + 10), z = spec.type === 'sliding' && sx < 0 ? fs / 2 + post.a / 2 + 15 : 0;
      add('post', { g: 'box', p: [x, ph / 2, z], s: [post.a, ph, post.a], order: 0 });
      add('cap', { g: 'box', p: [x, ph + 6, z], s: [post.a + 16, 12, post.a + 16], order: 1 });
      len.posts += (ph + 600) / 1000;
    }
  }

  // leaves
  for (let li = 0; li < L; li++) {
    const x0 = spec.type === 'sliding' ? W / 2 - leafW : -W / 2 + 5 + li * (leafW + 15 + (L > 1 ? 10 : 0));
    const x1 = x0 + leafW;
    const hinge = spec.type === 'sliding' ? null : (li === 0 ? x0 : x1);
    const leaf = li;
    const P = (k, o) => parts.push({ k, leaf, mat: 'steel', order: 2, ...o });
    const yB = ground + fs / 2;
    const hAt = x => H + topAt(x);
    // stiles
    for (const x of [x0 + fs / 2, x1 - fs / 2]) { const top = hAt(x); P('stile', { g: 'box', p: [x, (ground + top) / 2, 0], s: [fs, top - ground, fs] }); len.frame += (top - ground) / 1000 }
    // bottom rail
    P('rail', { g: 'box', p: [(x0 + x1) / 2, yB, 0], s: [leafW - 2 * fs, fs, fs] }); len.frame += (leafW - 2 * fs) / 1000;
    // top rail: straight or curved tube
    if (!rise) { P('rail', { g: 'box', p: [(x0 + x1) / 2, H - fs / 2, 0], s: [leafW - 2 * fs, fs, fs] }); len.frame += (leafW - 2 * fs) / 1000 }
    else {
      const pts = []; for (let i = 0; i <= 24; i++) { const x = x0 + fs / 2 + (leafW - fs) * i / 24; pts.push([x, hAt(x) - fs / 2, 0]) }
      P('rail', { g: 'tube', pts, s: [fs, fs, fs] });
      let l = 0; for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); len.frame += l / 1000;
    }
    // mid rail(s)
    const rails = H > 1300 ? (spec.style === 'bars' ? 2 : 1) : 1;
    const railYs = []; for (let r = 1; r <= rails; r++) railYs.push(spec.style === 'bars' && rails === 2 ? [ground + 250, H - 300][r - 1] : ground + (H - ground) * r / (rails + 1));
    for (const y of railYs) { P('rail', { g: 'box', p: [(x0 + x1) / 2, y, 0], s: [leafW - 2 * fs, fs * 0.8, fs * 0.8], order: 3 }); len.frame += (leafW - 2 * fs) / 1000 }
    // infill
    const ix0 = x0 + fs, ix1 = x1 - fs, clear = ix1 - ix0;
    if (spec.style === 'bars') {
      const n = Math.max(1, Math.ceil((clear - spec.gap) / (barS.a + spec.gap)));
      const sp = (clear - n * barS.a) / (n + 1);
      for (let i = 0; i < n; i++) {
        const x = ix0 + sp * (i + 1) + barS.a * (i + 0.5);
        const top = hAt(x) + (spec.finials ? 90 : -fs);
        const y0 = ground + fs;
        P('bar', { g: 'box', p: [x, (y0 + top) / 2, 0], s: [barS.a, top - y0, barS.a], order: 4 + i / n });
        len.bars += (top - y0) / 1000;
        if (spec.finials) { P('finial', { g: spec.finials === 'ball' ? 'sphere' : 'cone', p: [x, top + (spec.finials === 'ball' ? 18 : 45), 0], s: [spec.finials === 'ball' ? 38 : 42, spec.finials === 'ball' ? 38 : 90, 42], order: 6 + i / n, mat: 'hw' }); finials++ }
      }
    } else if (spec.style === 'slats') {
      const slatH = spec.infill === 'timber' ? 95 : 100, sgap = spec.infill === 'timber' ? 15 : 20;
      let y = ground + fs + 10, i = 0;
      const topY = x => hAt(x) - fs - 5;
      let lowTop = Infinity, highTop = -Infinity; for (let k = 0; k <= 60; k++) { const t = topY(ix0 + clear * k / 60); lowTop = Math.min(lowTop, t); highTop = Math.max(highTop, t) }
      while (y + slatH <= highTop) {
        let sx0 = ix0, sx1 = ix1;
        if (y + slatH > lowTop) { // only an arched top lets slats run on, shortened into the curve
          if (spec.top !== 'arch') break;
          const xs = []; for (let k = 0; k <= 60; k++) { const x = ix0 + clear * k / 60; if (topY(x) >= y + slatH) xs.push(x) }
          if (xs.length < 2) break; sx0 = xs[0]; sx1 = xs[xs.length - 1];
        }
        P('slat', { g: 'box', p: [(sx0 + sx1) / 2, y + slatH / 2, 0], s: [sx1 - sx0, slatH, slatT], mat: spec.infill === 'timber' ? 'timber' : 'steel', order: 4 + i * 0.12 });
        if (spec.infill === 'timber') timberArea += (sx1 - sx0) * slatH / 1e6; else len.flat += (sx1 - sx0) / 1000 * (slatH / 100);
        y += slatH + sgap; i++;
      }
    } else if (spec.style === 'boards') {
      const bw = spec.infill === 'timber' ? 120 : 150, bg = spec.infill === 'timber' ? 8 : 4;
      const n = Math.max(1, Math.floor((clear + bg) / (bw + bg))), w = (clear - (n - 1) * bg) / n;
      for (let i = 0; i < n; i++) {
        const x = ix0 + i * (w + bg) + w / 2, top = hAt(x) - fs - 5, y0 = ground + fs + 5;
        P('board', { g: 'box', p: [x, (y0 + top) / 2, 0], s: [w, top - y0, slatT], mat: spec.infill === 'timber' ? 'timber' : 'steel', order: 4 + i / n });
        if (spec.infill === 'timber') timberArea += w * (top - y0) / 1e6; else len.flat += (top - y0) / 1000 * (w / 100);
      }
    } else if (spec.style === 'mesh') {
      const cell = 50; const top = Math.min(hAt(ix0), hAt(ix1)) - fs, y0 = ground + fs;
      for (let x = ix0 + cell; x < ix1; x += cell) { P('wire', { g: 'box', p: [x, (y0 + top) / 2, 0], s: [5, top - y0, 5], order: 4 + (x - ix0) / clear }); len.bars += (top - y0) / 1000 * 0.06 }
      for (let y = y0 + cell; y < top; y += cell) { P('wire', { g: 'box', p: [(ix0 + ix1) / 2, y, 2], s: [clear, 5, 5], order: 4.5 + (y - y0) / (top - y0) }); len.bars += clear / 1000 * 0.06 }
    }
    // hinges and latch
    if (hinge != null) {
      const hx = hinge + (li === 0 ? -12 : 12);
      for (const y of [ground + 200, H - 250]) P('hinge', { g: 'cyl', p: [hx, y, 0], s: [26, 110, 26], mat: 'hw', order: 7 });
      if (li === L - 1) P('lock', { g: 'box', p: [li === 0 ? x1 - fs - 40 : x0 + fs + 40, 1050, fs / 2 + 18], s: [70, 140, 30], mat: 'hw', order: 7.5 });
    } else {
      // sliding: wheels on a ground track and a guide at the top
      for (const x of [x0 + 300, x1 - 300]) P('wheel', { g: 'cyl', p: [x, 30, 0], s: [90, 30, 90], rot: 'z', mat: 'hw', order: 7 });
      P('lock', { g: 'box', p: [x1 - fs - 40, 1050, fs / 2 + 18], s: [70, 140, 30], mat: 'hw', order: 7.5 });
    }
  }
  if (spec.type === 'sliding') { const tl = W + leafW + 200; add('track', { g: 'box', p: [W / 2 - tl / 2, 8, 0], s: [tl, 16, 40], mat: 'hw', order: 1.5 }) }
  if (spec.automation) {
    if (spec.type === 'sliding') add('motor', { g: 'box', p: [-W / 2 - 150, 170, 170], s: [260, 340, 200], mat: 'hw', order: 8 });
    else for (let li = 0; li < L; li++) add('motor', { g: 'cyl', p: [(li === 0 ? -1 : 1) * (W / 2 - 300), 700, -260], s: [80, 700, 80], rot: 'z', mat: 'hw', order: 8, leaf: li, arm: true });
  }

  // totals
  const kg = (len.frame * kgm(frame) + len.bars * kgm(spec.style === 'mesh' ? bar(5) : barS) + len.posts * kgm(post) + len.flat * kgm(flat(100, 3))) * 1.05; // +5% welds, cleats, plates
  const steelArea = len.frame * frame.perim / 1000 + len.bars * (spec.style === 'mesh' ? 0.02 : barS.perim / 1000) + len.posts * post.perim / 1000 + len.flat * 0.2;
  const counts = parts.reduce((a, p) => (a[p.k] = (a[p.k] || 0) + 1, a), {});
  bom.push({ item: `Frame ${frame.name}`, qty: `${len.frame.toFixed(1)} m` });
  if (len.bars) bom.push({ item: spec.style === 'mesh' ? '50×50 weld mesh' : `Bars ${barS.name} @ ≤${spec.gap} mm`, qty: spec.style === 'mesh' ? `${(clampArea(parts)).toFixed(1)} m²` : `${counts.bar || 0} × (${len.bars.toFixed(1)} m)` });
  if (timberArea) bom.push({ item: spec.style === 'slats' ? 'Timber slats 95×20' : 'Timber boards 120×20', qty: `${timberArea.toFixed(1)} m²` });
  if (len.flat) bom.push({ item: spec.style === 'slats' ? 'Steel slats 100×3' : 'Steel boards 150×3', qty: `${len.flat.toFixed(1)} m` });
  if (len.posts) bom.push({ item: `Posts ${post.name} (600 mm in ground)`, qty: `2 × ${(len.posts / 2).toFixed(2)} m` });
  if (finials) bom.push({ item: `${spec.finials === 'ball' ? 'Ball' : 'Spear'} finials`, qty: `${finials}` });
  return { parts, kg, area: steelArea, timberArea, finials, counts, bom, frame, post, rise, leafW, ground };
}
const clampArea = parts => parts.filter(p => p.k === 'wire' && p.s[0] === 5).reduce((a, p) => a + p.s[1] * 50 / 1e6, 0);

// ---------- quote ----------
export function quote(spec, b, rates = {}) {
  const R = { ...DEFAULT_RATES, ...rates };
  const nBars = (b.counts.bar || 0), nSlats = (b.counts.slat || 0) + (b.counts.board || 0);
  const steel = b.kg * (1 + R.waste) * R.steelPerKg;
  const timber = b.timberArea * 1.1 * R.timberPerM2;
  const hardware = (spec.type === 'sliding' ? R.slidingKit : R.hingesPerLeaf * spec.leaves) + R.lock + b.finials * R.finial;
  const coating = spec.colour === 'galvanised' ? b.kg * R.galvPerKg : b.area * R.coatPerM2;
  let hours = 4 * spec.leaves + nBars * 0.12 + nSlats * 0.18 + (b.counts.wire ? 3 * spec.leaves : 0) + b.finials * 0.05 + (b.rise ? 1.5 * spec.leaves : 0) + (spec.type === 'sliding' ? 4 : 0) + (spec.posts ? 1 : 0);
  hours = Math.round(hours * 2) / 2;
  const labour = hours * R.labourPerHour;
  const motor = spec.automation ? (spec.type === 'sliding' ? R.motorSliding : spec.leaves > 1 ? R.motorSwingPair : R.motorSwingSingle) : 0;
  const days = 1 + (spec.automation ? 1 : 0) + (spec.W > 5000 ? 0.5 : 0);
  const install = days * R.installPerDay;
  const materials = steel + timber + hardware + motor;
  const markup = materials * R.markup / 100;
  const lines = [
    { k: 'steel', label: `Steel, ${Math.round(b.kg)} kg`, v: steel },
    timber ? { k: 'timber', label: `Timber, ${b.timberArea.toFixed(1)} m²`, v: timber } : null,
    { k: 'hardware', label: spec.type === 'sliding' ? 'Track, wheels, lock' : `Hinges, lock${b.finials ? ', finials' : ''}`, v: hardware },
    motor ? { k: 'motor', label: 'Automation kit', v: motor } : null,
    { k: 'markup', label: `Materials markup ${R.markup}%`, v: markup },
    { k: 'labour', label: `Fabrication, ${hours} h`, v: labour },
    { k: 'coating', label: spec.colour === 'galvanised' ? 'Hot-dip galvanising' : `Powder coat, ${b.area.toFixed(1)} m²`, v: coating },
    { k: 'install', label: `Installation, ${days} day${days === 1 ? '' : 's'}`, v: install },
  ].filter(Boolean);
  const net = lines.reduce((a, l) => a + l.v, 0), vat = net * R.vat / 100;
  const cost = materials + coating; // labour and install treated as own cost of time
  return { lines, net, vat, total: net + vat, hours, days, rates: R, margin: (net - cost - labour * 0.6 - install * 0.6) / net, leadWeeks: spec.automation ? '4 to 5' : '3 to 4' };
}

// Rate override from speech: "set labour rate to 45", "steel price 1.75 a kilo", "powder coating 28 per square metre", "markup 30 percent"
export function rateFromText(text) {
  const s = words(text), n = (s.match(/(\d+(?:\.\d+)?)/) || [])[1]; if (n == null) return null; const v = +n;
  const map = [[/labou?r|hourly|per hour/, 'labourPerHour'], [/steel|per kilo|per kg|a kilo/, 'steelPerKg'], [/timber|wood|cedar|larch/, 'timberPerM2'], [/powder|coat|paint/, 'coatPerM2'], [/galv/, 'galvPerKg'], [/install|fitting|fitters/, 'installPerDay'], [/mark ?up|margin/, 'markup'], [/sliding kit|track/, 'slidingKit'], [/motor|automation/, s.includes('sliding') ? 'motorSliding' : s.includes('single') ? 'motorSwingSingle' : 'motorSwingPair'], [/hinge/, 'hingesPerLeaf'], [/lock/, 'lock'], [/finial|spear/, 'finial']];
  for (const [re, key] of map) if (re.test(s)) return { key, value: v };
  return null;
}
