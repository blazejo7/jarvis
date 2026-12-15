// Food and drink: recipes (TheMealDB), cocktails (TheCocktailDB), product nutrition (Open Food Facts)
// and local kitchen data: calories, conversions, oven temperatures, cooking times, wine pairing, coffee and tea.
export const category = 'food';

const MEAL = 'https://www.themealdb.com/api/json/v1/1/';
const BAR = 'https://www.thecocktaildb.com/api/json/v1/1/';
const OFF = 'https://world.openfoodfacts.org/api/v2/product/';
const OFFS = 'https://search.openfoodfacts.org/search?page_size=10&sort_by=-unique_scans_n&fields=code,product_name,brands,nutriscore_grade,nova_group,quantity,image_front_small_url,nutriments&q=';
const enc = encodeURIComponent;
const sc = s => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
const an = w => (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w;

// ---------- shared helpers ----------
const CSS = `<style>
.fd-ing{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin:10px 0}
.fd-ing div{display:flex;gap:8px;align-items:center;padding:6px 8px;border:1px solid color-mix(in srgb,var(--c) 30%,transparent);background:color-mix(in srgb,var(--c) 6%,transparent);animation:pkIn .45s both}
.fd-ing img{width:44px;height:44px;object-fit:contain;flex:none;filter:drop-shadow(0 0 6px color-mix(in srgb,var(--c) 50%,transparent))}
.fd-ing b{display:block;color:#fff;font-size:15px;line-height:1.15}.fd-ing span{font-size:13px;color:var(--c2);opacity:.85}
.fd-steps{counter-reset:s;list-style:none;padding:0;margin:10px 0}
.fd-steps li{counter-increment:s;position:relative;padding:6px 0 10px 44px;border-bottom:1px solid color-mix(in srgb,var(--c) 15%,transparent);animation:pkIn .45s both;line-height:1.45}
.fd-steps li:before{content:counter(s);position:absolute;left:0;top:6px;width:30px;height:30px;display:grid;place-items:center;border:1px solid var(--c);color:var(--c);font:700 14px Orbitron,sans-serif;box-shadow:0 0 10px color-mix(in srgb,var(--c) 40%,transparent)}
.fd-sec{font:600 11px Orbitron,sans-serif;letter-spacing:.16em;color:var(--c);text-transform:uppercase;margin:16px 0 4px}
.fd-hero{position:relative;margin:4px 0 10px}.fd-hero img{width:100%;max-height:44cqh;object-fit:cover;border:1px solid color-mix(in srgb,var(--c) 40%,transparent);animation:pkIn .6s both}
.fd-tags{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}.fd-tags span{font:600 11px Orbitron,sans-serif;letter-spacing:.08em;padding:3px 8px;border:1px solid var(--warn);color:var(--warn)}
.fd-check{display:flex;flex-direction:column;gap:6px;margin:10px 0}
.fd-check label{display:flex;gap:10px;align-items:center;padding:6px 10px;border-left:2px solid var(--c);background:color-mix(in srgb,var(--c) 6%,transparent);cursor:pointer;animation:pkIn .45s both}
.fd-check input{width:20px;height:20px;accent-color:var(--c);flex:none}.fd-check img{width:36px;height:36px;object-fit:contain;flex:none}
.fd-check b{color:#fff;flex:1}.fd-check span{color:var(--c2);font-size:14px}
.fd-check label:has(input:checked){opacity:.4;text-decoration:line-through}
.fd-grade{display:inline-grid;place-items:center;width:64px;height:64px;font:700 34px Orbitron,sans-serif;color:#000;margin:4px 10px 4px 0;vertical-align:middle}
</style>`;
const sec = t => `<div class="fd-sec">${t}</div>`;
const dl = (i, s = .04) => `style="animation-delay:${(i * s).toFixed(2)}s"`;
const mealThumb = n => `https://www.themealdb.com/images/ingredients/${enc(n)}-Small.png`;
const barThumb = n => `https://www.thecocktaildb.com/images/ingredients/${enc(n)}-Small.png`;
const clean = s => String(s || '').trim();
const norm = s => clean(s).toLowerCase().replace(/^(?:an?|the|some|one|my|a portion of|a slice of|a cup of|a glass of|a bowl of|a can of|a bottle of|a piece of|a handful of|a mug of)\s+/, '').replace(/\s+/g, ' ');
const sing = s => s.replace(/(?:ies)$/, 'y').replace(/(?:oes)$/, 'o').replace(/(ch|sh|x)es$/, '$1').replace(/([^s])s$/, '$1');
// Find an entry in a keyed table by the words of a phrase: exact, singular, then the longest key contained in it.
function find(table, q) {
  q = norm(q); if (!q) return null;
  if (table[q]) return [q, table[q]]; const s = q.split(' ').map(sing).join(' '); if (table[s]) return [s, table[s]];
  const keys = Object.keys(table).sort((a, b) => b.length - a.length);
  const hit = keys.find(key => new RegExp('\\b' + key + '\\b').test(q) || new RegExp('\\b' + key + '\\b').test(s));
  return hit ? [hit, table[hit]] : null;
}

function parseMeal(m) {
  const ings = [];
  for (let i = 1; i <= 20; i++) { const n = clean(m['strIngredient' + i]); if (n) ings.push({ name: n, measure: clean(m['strMeasure' + i]) }) }
  let steps = String(m.strInstructions || '').split(/\r?\n+/).map(s => s.trim())
    .filter(s => s && !/^(?:step\s*)?\d+[.):]?$/i.test(s) && !/^step\s*\d+\s*[:.-]?\s*$/i.test(s))
    .map(s => s.replace(/^(?:step\s*)?\d+\s*[.):-]\s*/i, '').replace(/^▢\s*/, ''));
  if (steps.length <= 2) { const sent = steps.join(' ').match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g) || []; steps = []; for (let i = 0; i < sent.length; i += 2) steps.push(sent.slice(i, i + 2).join(' ').trim()) }
  return { id: m.idMeal, name: clean(m.strMeal), img: m.strMealThumb, cat: m.strCategory, area: m.strArea, tags: clean(m.strTags).split(',').map(clean).filter(Boolean), ings, steps: steps.filter(Boolean), yt: m.strYoutube, src: m.strSource };
}
function parseDrink(d) {
  const ings = [];
  for (let i = 1; i <= 15; i++) { const n = clean(d['strIngredient' + i]); if (n) ings.push({ name: n, measure: clean(d['strMeasure' + i]) }) }
  const steps = (String(d.strInstructions || '').match(/[^.!?]+[.!?]*/g) || []).map(s => s.trim()).filter(s => s.length > 2);
  return { id: d.idDrink, name: clean(d.strDrink), img: d.strDrinkThumb, cat: d.strCategory, glass: d.strGlass, alc: d.strAlcoholic, iba: d.strIBA, ings, steps };
}
const ingGrid = (ings, thumb) => `<div class="fd-ing">${ings.map((x, i) => `<div ${dl(i)}><img src="${k0.esc(thumb(x.name))}" alt="" loading="lazy"><div><b>${k0.esc(x.name)}</b>${x.measure ? `<span>${k0.esc(x.measure)}</span>` : ''}</div></div>`).join('')}</div>`;
const stepList = steps => `<ol class="fd-steps">${steps.map((s, i) => `<li ${dl(i, .06)}>${k0.esc(s)}</li>`).join('')}</ol>`;
const hero = (src, alt) => src ? `<div class="fd-hero"><img src="${k0.esc(src)}" alt="${k0.esc(alt)}"></div>` : '';
const tags = arr => arr.length ? `<div class="fd-tags">${arr.map(t => `<span>${k0.esc(t)}</span>`).join('')}</div>` : '';
let k0 = { esc: s => String(s ?? '') }; // set to the real kit on each run

// Where a cuisine comes from: TheMealDB area -> its country -> a map point (null if unknown).
async function cuisineHome(k, area) {
  if (!area || /^unknown$/i.test(area)) return null;
  try {
    const areas = ((await k.get(MEAL + 'list.php?a=list', { ttl: 86400 })).meals || []), a = areas.find(x => clean(x.strArea).toLowerCase() === clean(area).toLowerCase());
    const country = a && clean(a.strCountry); if (!country) return null;
    const g = await k.geocode(country); return g && isFinite(+g.lat) ? { lat: g.lat, lon: g.lon, country } : null;
  } catch { return null }
}
async function showMeal(k, x, lead) {
  const top = CSS + hero(x.img, x.name) + k.ui.h(x.name, [x.area, x.cat].filter(Boolean).join(' · ')) + tags(x.tags)
    + k.ui.kv([['Ingredients', x.ings.length], ['Steps', x.steps.length], ['Cuisine', x.area], ['Category', x.cat]]);
  const rest = sec('Ingredients') + ingGrid(x.ings, mealThumb) + sec('Method') + stepList(x.steps)
    + k.ui.chips([`shopping list for ${x.name.toLowerCase()}`, `what wine goes with ${x.name.toLowerCase()}`, x.area && x.area !== 'Unknown' ? `${x.area.toLowerCase()} recipes` : 'random recipe'])
    + k.ui.links([x.yt && ['Watch on YouTube', x.yt], x.src && ['Original recipe', x.src]].filter(Boolean));
  const home = await cuisineHome(k, x.area);
  if (home) await k.mapPoints('RECIPE · ' + x.name, [{ lat: home.lat, lon: home.lon, label: `${x.name} · ${home.country}`, info: `<b>${k.esc(x.area)} cuisine</b><br>${k.esc(home.country)}`, size: 1.4 }], { html: top + sec('Where it comes from'), after: rest, height: '24vh', zoom: 4, kind: 'recipe' }).catch(() => null);
  else k.panel('RECIPE · ' + x.name, top + rest, 'recipe');
  const what = an(x.area && x.area !== 'Unknown' ? x.area + ' ' + (/dessert|starter|breakfast/i.test(x.cat || '') ? x.cat.toLowerCase() : 'dish') : (x.cat || 'dish').toLowerCase() + ' recipe');
  return k.say(`${lead || 'Here is'} ${x.name}, ${what} with ${x.ings.length} ingredients and ${x.steps.length} steps. The full recipe is on the display.`);
}
function showDrink(k, x, lead) {
  k.panel('COCKTAIL · ' + x.name, CSS + hero(x.img, x.name) + k.ui.h(x.name, [x.alc, x.cat, x.iba].filter(Boolean).join(' · '))
    + k.ui.kv([['Glass', x.glass], ['Ingredients', x.ings.length], ['Type', x.alc]])
    + sec('Ingredients') + ingGrid(x.ings, barThumb) + sec('Method') + stepList(x.steps)
    + k.ui.chips(['random cocktail', 'mocktails', x.ings[0] ? `cocktails with ${x.ings[0].name.toLowerCase()}` : 'cocktails with gin']), 'recipe');
  const glass = x.glass ? ` Serve it in ${an(x.glass.toLowerCase())}.` : '';
  return k.say(lead ? `${lead} ${x.name}: ${x.ings.length} ingredients${x.glass ? ', served in ' + an(x.glass.toLowerCase()) : ''}.` : `The ${x.name} takes ${x.ings.length} ingredients.${glass}`);
}
async function mealByName(k, q) {
  const d = await k.get(MEAL + 'search.php?s=' + enc(q), { ttl: 86400 });
  if (d.meals && d.meals.length) return d.meals.find(m => m.strMeal.toLowerCase() === q) || d.meals[0];
  const words = q.split(' ').filter(w => w.length > 3);
  for (const w of words.sort((a, b) => b.length - a.length).slice(0, 2)) {
    const e = await k.get(MEAL + 'search.php?s=' + enc(w), { ttl: 86400 }); if (e.meals && e.meals.length) return e.meals[0];
  }
  return null;
}
async function drinkByName(k, q) {
  const d = await k.get(BAR + 'search.php?s=' + enc(q), { ttl: 86400 });
  return d.drinks && d.drinks.length ? (d.drinks.find(x => x.strDrink.toLowerCase() === q) || d.drinks[0]) : null;
}
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]] } return a }
function mealList(k, meals, n = 12) {
  return k.ui.list(meals.slice(0, n).map(m => ({ title: m.strMeal, sub: [m.strArea, m.strCategory].filter(Boolean).join(' · ') || 'Tap for the recipe', img: m.strMealThumb + '/small', run: 'recipe for ' + m.strMeal.toLowerCase() })));
}
function drinkList(k, drinks, n = 12) {
  return k.ui.list(drinks.slice(0, n).map(d => ({ title: d.strDrink, sub: [d.strAlcoholic, d.strGlass].filter(Boolean).join(' · ') || 'Tap for the recipe', img: d.strDrinkThumb + '/small', run: 'cocktail recipe for ' + d.strDrink.toLowerCase() })));
}
const listNames = (arr, key) => arr.slice(0, 3).map(x => x[key]).join(', ').replace(/, ([^,]*)$/, ' and $1');

// Open Food Facts
const brand = p => (Array.isArray(p.brands) ? p.brands : String(p.brands || '').split(',')).map(b => clean(b).replace(/^[a-z]{2}:/, '')).filter(Boolean)[0] || '';
const grade = g => /^[a-e]$/.test(g || '') ? g.toUpperCase() : '';
const GRADE_C = { A: '#038141', B: '#85bb2f', C: '#fecb02', D: '#ee8100', E: '#e63e11' };
const GRADE_W = { A: 'excellent', B: 'good', C: 'middling', D: 'poor', E: 'very poor' };
function nutriRows(n) {
  const v = key => n && n[key] != null && isFinite(+n[key]) ? +n[key] : null;
  return [['Energy', v('energy-kcal_100g'), 'kcal'], ['Fat', v('fat_100g'), 'g'], ['Saturates', v('saturated-fat_100g'), 'g'], ['Carbs', v('carbohydrates_100g'), 'g'], ['Sugars', v('sugars_100g'), 'g'], ['Fibre', v('fiber_100g'), 'g'], ['Protein', v('proteins_100g'), 'g'], ['Salt', v('salt_100g'), 'g']].filter(r => r[1] != null);
}
function productPanel(k, p, code) {
  const g = grade(p.nutriscore_grade), rows = nutriRows(p.nutriments), name = clean(p.product_name) || 'Unnamed product', b = brand(p);
  const img = p.image_front_url || p.image_front_small_url;
  k.panel('PRODUCT · ' + name, CSS + (img ? k.ui.img(img, name) : '') + k.ui.h(name, [b, p.quantity, code].filter(Boolean).join(' · '))
    + (g ? `<div><span class="fd-grade" style="background:${GRADE_C[g]}">${g}</span><span>Nutri-Score ${g}: ${GRADE_W[g]} nutritional quality${p.nova_group ? ` · NOVA group ${p.nova_group}` : ''}</span></div>` : k.ui.note('No Nutri-Score recorded for this product.'))
    + (rows.some(r => r[0] === 'Energy') ? k.ui.gauge(rows.find(r => r[0] === 'Energy')[1], 900, 'kcal / 100 g') : '')
    + (rows.length ? sec('Per 100 g') + k.ui.bars(rows.filter(r => r[2] === 'g').map(r => ({ label: r[0], value: r[1], show: k.num(r[1], 1) + ' g' }))) + k.ui.kv(rows.filter(r => r[2] === 'kcal').map(r => [r[0], Math.round(r[1]) + ' kcal'])) : k.ui.note('No nutrition table has been recorded yet.'))
    + (p.ingredients_text_en ? sec('Ingredients') + k.ui.p(p.ingredients_text_en) : '')
    + k.ui.links([['Open Food Facts', 'https://world.openfoodfacts.org/product/' + (p.code || code)]]), 'food');
  return { g, rows, name, b };
}
async function offSearch(k, q) { const d = await k.get(OFFS + enc(q), { ttl: 3600 }); return (d.hits || []).filter(p => clean(p.product_name)) }

// ---------- local data ----------
// per 100 g: kcal, protein, carbs, fat, fibre, typical portion g, portion name
const FOOD = {
  apple: [52, .3, 14, .2, 2.4, 182, 'a medium apple'], banana: [89, 1.1, 23, .3, 2.6, 118, 'a medium banana'], orange: [47, .9, 12, .1, 2.4, 131, 'a medium orange'],
  strawberry: [32, .7, 7.7, .3, 2, 150, 'a cup of strawberries'], grape: [69, .7, 18, .2, .9, 150, 'a cup of grapes'], blueberry: [57, .7, 14, .3, 2.4, 148, 'a cup of blueberries'],
  avocado: [160, 2, 8.5, 14.7, 6.7, 150, 'a whole avocado'], mango: [60, .8, 15, .4, 1.6, 200, 'a cup of mango'], watermelon: [30, .6, 7.6, .2, .4, 280, 'a large slice'],
  pineapple: [50, .5, 13, .1, 1.4, 165, 'a cup of pineapple'], pear: [57, .4, 15, .1, 3.1, 178, 'a medium pear'], kiwi: [61, 1.1, 15, .5, 3, 75, 'a kiwi'],
  egg: [143, 12.6, .7, 9.5, 0, 50, 'a large egg'], 'chicken breast': [165, 31, 0, 3.6, 0, 120, 'a cooked breast'], chicken: [239, 27, 0, 14, 0, 120, 'a portion of roast chicken'],
  steak: [271, 25, 0, 19, 0, 200, 'a 200 gram steak'], beef: [250, 26, 0, 15, 0, 150, 'a portion'], mince: [254, 17, 0, 20, 0, 125, 'a portion'],
  salmon: [208, 20, 0, 13, 0, 150, 'a fillet'], tuna: [116, 26, 0, 1, 0, 100, 'a small tin'], cod: [82, 18, 0, .7, 0, 150, 'a fillet'], prawn: [99, 24, .2, .3, 0, 100, 'a portion'],
  bacon: [541, 37, 1.4, 42, 0, 25, 'a rasher'], sausage: [301, 12, 2, 27, 0, 50, 'a sausage'], ham: [145, 21, 1.5, 6, 0, 30, 'a slice'], 'pork chop': [231, 25.7, 0, 13.9, 0, 150, 'a chop'],
  tofu: [76, 8, 1.9, 4.8, .3, 100, 'a portion'], lentil: [116, 9, 20, .4, 7.9, 200, 'a cup, cooked'], chickpea: [164, 8.9, 27, 2.6, 7.6, 160, 'a cup, cooked'],
  rice: [130, 2.7, 28, .3, .4, 180, 'a cooked portion'], 'brown rice': [123, 2.7, 26, 1, 1.6, 180, 'a cooked portion'], pasta: [158, 5.8, 31, .9, 1.8, 180, 'a cooked portion'],
  spaghetti: [158, 5.8, 31, .9, 1.8, 180, 'a cooked portion'], noodle: [138, 4.5, 25, 2, 1.2, 180, 'a cooked portion'], quinoa: [120, 4.4, 21, 1.9, 2.8, 185, 'a cup, cooked'],
  bread: [265, 9, 49, 3.2, 2.7, 30, 'a slice'], 'wholemeal bread': [247, 13, 41, 3.4, 7, 35, 'a slice'], toast: [313, 11, 58, 4, 3, 30, 'a slice'], bagel: [257, 10, 50, 1.6, 2.3, 100, 'a bagel'],
  oat: [389, 16.9, 66, 6.9, 10.6, 40, 'a bowl of porridge oats'], porridge: [71, 2.5, 12, 1.5, 1.7, 250, 'a bowl made with water'], cornflake: [357, 7.5, 84, .4, 3.3, 30, 'a bowl'],
  potato: [87, 1.9, 20, .1, 1.8, 175, 'a medium potato'], 'sweet potato': [90, 2, 21, .2, 3.3, 150, 'a medium sweet potato'], chip: [312, 3.4, 41, 15, 3.8, 115, 'a medium portion'],
  'french fry': [312, 3.4, 41, 15, 3.8, 115, 'a medium portion'], broccoli: [34, 2.8, 7, .4, 2.6, 90, 'a portion'], carrot: [41, .9, 10, .2, 2.8, 61, 'a medium carrot'],
  spinach: [23, 2.9, 3.6, .4, 2.2, 30, 'a handful'], tomato: [18, .9, 3.9, .2, 1.2, 123, 'a medium tomato'], cucumber: [15, .7, 3.6, .1, .5, 100, 'a third of a cucumber'],
  onion: [40, 1.1, 9.3, .1, 1.7, 110, 'a medium onion'], pea: [81, 5.4, 14, .4, 5.7, 80, 'a portion'], sweetcorn: [86, 3.3, 19, 1.4, 2, 80, 'a portion'], mushroom: [22, 3.1, 3.3, .3, 1, 70, 'a handful'],
  lettuce: [15, 1.4, 2.9, .2, 1.3, 50, 'a side salad'], pepper: [31, 1, 6, .3, 2.1, 120, 'a medium pepper'], cauliflower: [25, 1.9, 5, .3, 2, 90, 'a portion'],
  milk: [61, 3.2, 4.8, 3.3, 0, 250, 'a glass'], 'semi skimmed milk': [46, 3.4, 4.8, 1.7, 0, 250, 'a glass'], 'skimmed milk': [34, 3.4, 5, .1, 0, 250, 'a glass'], 'oat milk': [46, 1, 6.7, 1.5, .8, 250, 'a glass'],
  cheddar: [403, 25, 1.3, 33, 0, 30, 'a matchbox-sized piece'], cheese: [403, 25, 1.3, 33, 0, 30, 'a matchbox-sized piece'], mozzarella: [280, 22, 2.2, 22, 0, 30, 'a portion'], parmesan: [431, 38, 4.1, 29, 0, 10, 'a tablespoon grated'],
  'greek yoghurt': [97, 9, 3.9, 5, 0, 150, 'a pot'], yoghurt: [61, 3.5, 4.7, 3.3, 0, 150, 'a pot'], yogurt: [61, 3.5, 4.7, 3.3, 0, 150, 'a pot'], butter: [717, .9, .1, 81, 0, 10, 'a knob'],
  'olive oil': [884, 0, 0, 100, 0, 14, 'a tablespoon'], 'peanut butter': [588, 25, 20, 50, 6, 16, 'a tablespoon'], almond: [579, 21, 22, 50, 12.5, 28, 'a handful'], walnut: [654, 15, 14, 65, 6.7, 28, 'a handful'],
  peanut: [567, 26, 16, 49, 8.5, 28, 'a handful'], cashew: [553, 18, 30, 44, 3.3, 28, 'a handful'], 'dark chocolate': [598, 7.8, 46, 43, 11, 25, 'two squares'], chocolate: [535, 7.7, 59, 30, 3.4, 45, 'a bar'],
  sugar: [387, 0, 100, 0, 0, 4, 'a teaspoon'], honey: [304, .3, 82, 0, .2, 21, 'a tablespoon'], pizza: [266, 11, 33, 10, 2.3, 107, 'a slice'], croissant: [406, 8.2, 46, 21, 2.6, 60, 'a croissant'],
  doughnut: [452, 4.9, 51, 25, 1.7, 60, 'a doughnut'], donut: [452, 4.9, 51, 25, 1.7, 60, 'a doughnut'], crisp: [536, 7, 53, 34, 4.8, 25, 'a small bag'], popcorn: [387, 13, 78, 4.5, 15, 25, 'a small bowl'],
  'ice cream': [207, 3.5, 24, 11, .7, 66, 'a scoop'], burger: [295, 17, 24, 14, 1, 150, 'a burger'], hummus: [166, 7.9, 14, 9.6, 6, 30, 'two tablespoons'],
  cola: [42, 0, 10.6, 0, 0, 330, 'a can'], 'coca cola': [42, 0, 10.6, 0, 0, 330, 'a can'], coke: [42, 0, 10.6, 0, 0, 330, 'a can'], beer: [43, .5, 3.6, 0, 0, 568, 'a pint'],
  wine: [85, .1, 2.6, 0, 0, 175, 'a medium glass'], 'orange juice': [45, .7, 10.4, .2, .2, 250, 'a glass'], coffee: [2, .3, 0, 0, 0, 240, 'a cup of black coffee'], latte: [56, 3, 4.5, 3, 0, 350, 'a regular latte'],
};
// grams per US cup (240 ml)
const CUP = { flour: 125, 'plain flour': 125, 'all purpose flour': 125, 'self raising flour': 125, 'bread flour': 130, 'wholemeal flour': 120, sugar: 200, 'caster sugar': 200, 'granulated sugar': 200,
  'brown sugar': 220, 'icing sugar': 120, 'powdered sugar': 120, butter: 227, rice: 185, oats: 90, milk: 245, water: 240, honey: 340, cocoa: 85, 'cocoa powder': 85, almonds: 145, 'ground almonds': 96,
  cheese: 100, 'grated cheese': 100, 'chocolate chips': 170, 'peanut butter': 258, oil: 218, 'olive oil': 216, yoghurt: 245, yogurt: 245, cream: 240, 'maple syrup': 315, salt: 288, breadcrumbs: 108,
  raisins: 150, coconut: 85, 'desiccated coconut': 85, cornflour: 128, cornstarch: 128, pasta: 100, lentils: 190, quinoa: 170, peas: 145, blueberries: 148, walnuts: 120, 'golden syrup': 340, couscous: 180 };
const VOL = { cup: 240, tablespoon: 15, tbsp: 15, teaspoon: 5, tsp: 5, ml: 1, millilitre: 1, milliliter: 1, litre: 1000, liter: 1000, 'fl oz': 29.57, 'fluid ounce': 29.57, pint: 568 };
const MASS = { g: 1, gram: 1, kg: 1000, kilogram: 1000, kilo: 1000, oz: 28.35, ounce: 28.35, lb: 453.6, pound: 453.6, stick: 113 };
const unitKey = u => { u = u.replace(/s$/, '').replace(/re$/, 're'); return VOL[u] ? ['v', u] : MASS[u] ? ['m', u] : u === 'gramme' ? ['m', 'g'] : null };
const QWORD = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, half: .5, 'half a': .5, 'half an': .5, quarter: .25, 'a quarter': .25, 'a quarter of a': .25, 'a third of a': 1 / 3 };
function qty(s) { s = clean(s); if (QWORD[s] != null) return QWORD[s]; const m = s.match(/^(\d+)?\s*(\d+)\/(\d+)$/); if (m) return (+m[1] || 0) + m[2] / m[3]; return parseFloat(s) }
const UNITS = '(?:cups?|tablespoons?|tbsps?|teaspoons?|tsps?|grams?|grammes?|g|kg|kilos?|kilograms?|ounces?|oz|pounds?|lbs?|ml|millilit(?:re|er)s?|lit(?:re|er)s?|sticks?|pints?|fl oz|fluid ounces?)';
const QTY = '(\\d+(?:\\.\\d+)?|\\d+ \\d+\\/\\d+|\\d+\\/\\d+|an?|one|two|three|four|five|half an?|half|a quarter(?: of an?)?|quarter|a third of an?)';

const GAS = [['¼', 110, 225, 'Very cool'], ['½', 120, 250, 'Very cool'], ['1', 140, 275, 'Cool'], ['2', 150, 300, 'Cool'], ['3', 170, 325, 'Warm'], ['4', 180, 350, 'Moderate'], ['5', 190, 375, 'Moderately hot'], ['6', 200, 400, 'Hot'], ['7', 220, 425, 'Hot'], ['8', 230, 450, 'Very hot'], ['9', 240, 475, 'Very hot']];
const gasVal = s => ({ '¼': .25, '½': .5 }[s] ?? +s);

// minutes; method; note
const TIMES = {
  rice: [12, 'Simmer, lid on', 'White rice, 1 part rice to 1.5 parts water, then rest 5 minutes off the heat'], 'white rice': [12, 'Simmer, lid on', '1 part rice to 1.5 parts water, rest 5 minutes'],
  'basmati rice': [10, 'Simmer, lid on', 'Rinse first, 1 to 1.5 water, rest 5 minutes'], 'brown rice': [30, 'Simmer, lid on', '1 part rice to 2 parts water'], risotto: [20, 'Stir in hot stock a ladle at a time', 'Arborio or carnaroli'],
  pasta: [10, 'Rolling boil, salted water', 'Dried pasta 8 to 12 minutes; check the packet and taste a minute early'], spaghetti: [10, 'Rolling boil, salted water', 'Taste at 9 minutes for al dente'], 'fresh pasta': [3, 'Rolling boil', '2 to 4 minutes, until it floats'],
  noodles: [4, 'Boil', 'Egg noodles 4 minutes; rice noodles soak 5 to 8 minutes'], potatoes: [18, 'Boil, salted water', 'Chunks 15 to 20 minutes, until a knife slides in'], 'new potatoes': [15, 'Boil, salted water', 'Whole, 15 to 20 minutes'],
  'jacket potato': [70, 'Bake at 200°C (180°C fan)', 'Prick, oil and salt the skin'], 'baked potato': [70, 'Bake at 200°C (180°C fan)', 'Prick, oil and salt the skin'], 'roast potatoes': [50, 'Roast at 200°C (180°C fan)', 'Parboil 10 minutes, rough up, then roast in hot fat'],
  broccoli: [4, 'Boil or steam', '3 to 5 minutes for tender-crisp'], carrots: [9, 'Boil', 'Sliced, 8 to 10 minutes'], peas: [3, 'Boil', 'Frozen peas, 2 to 3 minutes'], 'green beans': [5, 'Boil', '4 to 5 minutes'],
  asparagus: [3, 'Boil, steam or griddle', '2 to 4 minutes depending on thickness'], 'corn on the cob': [6, 'Boil', '5 to 7 minutes'], 'sweet potato': [40, 'Roast at 200°C (180°C fan)', 'Wedges 30 to 40 minutes; whole 45 to 60'],
  quinoa: [15, 'Simmer', '1 part quinoa to 2 parts water, rest 5 minutes'], couscous: [5, 'Steep, covered', 'Equal volume of boiling stock, then fluff with a fork'], lentils: [20, 'Simmer', 'Red lentils 15 to 20 minutes; green or brown 20 to 30'],
  'salmon fillet': [13, 'Bake at 200°C (180°C fan)', '12 to 15 minutes, until it flakes'], salmon: [13, 'Bake at 200°C (180°C fan)', '12 to 15 minutes for a fillet'], cod: [12, 'Bake at 200°C (180°C fan)', '10 to 12 minutes for a fillet'],
  'chicken breast': [22, 'Bake at 200°C (180°C fan)', '20 to 25 minutes, until 74°C inside'], 'chicken thighs': [38, 'Roast at 200°C (180°C fan)', 'Bone-in, 35 to 40 minutes'], 'chicken wings': [40, 'Roast at 220°C (200°C fan)', 'Turn halfway'],
  sausages: [22, 'Oven at 200°C (180°C fan) or grill', 'Turn halfway, 20 to 25 minutes'], bacon: [8, 'Grill or fry', '4 minutes each side for crisp'], steak: [6, 'Hot pan', '2 cm steak: 2 minutes a side rare, 3 medium, 4 to 5 well done, then rest'],
  prawns: [3, 'Fry or boil', 'Until pink all over'], mussels: [5, 'Steam, lid on', 'Discard any that stay shut'], porridge: [5, 'Simmer, stirring', '40 g oats to 300 ml milk or water'],
  'poached egg': [3, 'Barely simmering water', 'Fresh eggs, a splash of vinegar'], 'fried egg': [3, 'Medium pan', '2 to 3 minutes, baste for set tops'], 'scrambled eggs': [3, 'Low heat, stirring', 'Take off while still glossy'],
  'hard boiled eggs': [10, 'Boil', 'Into boiling water, then iced water'], 'soft boiled eggs': [6, 'Boil', '6 minutes for runny yolks'],
};
const ROAST = { // min per kg, extra min, oven C, fan C, rest min, safe inside
  chicken: [40, 20, 200, 180, 15, '75°C'], turkey: [20, 70, 190, 170, 30, '75°C'], beef: [25, 20, 190, 170, 20, '50°C rare, 60°C medium'], lamb: [30, 25, 190, 170, 15, '60°C pink, 70°C well done'],
  pork: [50, 25, 190, 170, 15, '70°C'], duck: [45, 20, 190, 170, 15, '75°C for legs'], gammon: [50, 20, 180, 160, 15, '70°C'], ham: [50, 20, 180, 160, 15, '70°C'], goose: [40, 30, 190, 170, 30, '75°C'], venison: [20, 15, 200, 180, 15, '55°C'],
};
const PAIR = [
  [/steak|beef|ribeye|sirloin|brisket|burger|bbq|barbecue|ribs/, ['Malbec', 'Cabernet Sauvignon', 'Shiraz'], 'Big tannic reds stand up to rich red meat.'],
  [/lamb/, ['Rioja', 'Syrah', 'Bordeaux'], 'Savoury reds suit lamb\'s sweetness.'],
  [/venison|game|pheasant|grouse|rabbit/, ['Nebbiolo', 'Syrah', 'Pinot Noir'], 'Earthy reds flatter game.'],
  [/duck|goose/, ['Pinot Noir', 'Beaujolais'], 'Bright acidity cuts through the fat.'],
  [/turkey|christmas/, ['Pinot Noir', 'Beaujolais', 'oaked Chardonnay'], 'Light, fruity wines keep pace with the trimmings.'],
  [/pork|sausage|ham|gammon/, ['Pinot Noir', 'Côtes du Rhône', 'off-dry Riesling'], 'Medium-bodied wines with fruit suit pork.'],
  [/salmon|tuna|trout/, ['Pinot Noir', 'Chardonnay', 'dry rosé'], 'Oily fish takes a light red or a rich white.'],
  [/oyster|shellfish|prawn|shrimp|lobster|crab|scallop|mussel|seafood/, ['Champagne', 'Muscadet', 'Chablis'], 'Crisp, mineral whites love shellfish.'],
  [/sushi|sashimi/, ['Champagne', 'Grüner Veltliner', 'dry Riesling'], 'Clean, crisp wines respect delicate fish.'],
  [/fish|cod|haddock|sea bass|halibut|chips/, ['Sauvignon Blanc', 'Albariño', 'Champagne'], 'Zesty whites act like a squeeze of lemon.'],
  [/curry|indian|thai|spicy|chilli|chili|szechuan|korean/, ['off-dry Riesling', 'Gewürztraminer', 'Grüner Veltliner'], 'A touch of sweetness cools the heat.'],
  [/chinese|dim sum|stir fry/, ['off-dry Riesling', 'Pinot Gris'], 'Aromatic whites suit sweet and savoury sauces.'],
  [/mexican|taco|burrito|enchilada/, ['Tempranillo', 'Albariño', 'Grenache'], 'Fruity, juicy wines match the spice.'],
  [/carbonara|cream|alfredo|risotto|mushroom/, ['Chardonnay', 'Soave', 'Pinot Noir'], 'Round wines match creamy, earthy dishes.'],
  [/pizza|pasta|bolognese|lasagne|lasagna|tomato|spaghetti/, ['Chianti', 'Sangiovese', 'Barbera'], 'High-acid Italian reds love tomato.'],
  [/chicken|roast/, ['Chardonnay', 'Pinot Noir', 'Côtes du Rhône'], 'Chicken is easy-going; a rich white or light red both work.'],
  [/blue cheese|stilton|roquefort|gorgonzola/, ['Port', 'Sauternes'], 'Sweet wine against salty blue is a classic.'],
  [/goat|feta/, ['Sancerre', 'Sauvignon Blanc'], 'Tangy cheese meets tangy wine.'],
  [/cheese|cheddar|brie|camembert/, ['Cabernet Sauvignon', 'Champagne', 'Chardonnay'], 'Hard cheese likes reds; soft cheese likes bubbles.'],
  [/chocolate|brownie/, ['Port', 'Banyuls', 'Maury'], 'The wine must be sweeter than the dessert.'],
  [/dessert|cake|tart|pie|pudding|fruit|strawberr/, ['Moscato d\'Asti', 'Sauternes', 'Tokaji'], 'Sweet wines for sweet courses.'],
  [/salad|vegetable|vegan|vegetarian|asparagus/, ['Sauvignon Blanc', 'Grüner Veltliner', 'dry rosé'], 'Fresh, green whites suit vegetables.'],
];
const CAFF = { espresso: [63, 'a single shot'], 'double espresso': [126, 'a double shot'], coffee: [95, 'a 240 ml cup of filter coffee'], 'filter coffee': [95, 'a 240 ml cup'], 'instant coffee': [62, 'a mug'],
  latte: [75, 'a regular latte'], cappuccino: [75, 'a regular cappuccino'], americano: [75, 'a regular americano'], 'flat white': [130, 'a flat white, two ristretto shots'], mocha: [90, 'a regular mocha'],
  'cold brew': [200, 'a 350 ml cup'], decaf: [3, 'a cup of decaf'], tea: [47, 'a cup of black tea'], 'black tea': [47, 'a cup'], 'green tea': [28, 'a cup'], 'white tea': [25, 'a cup'], oolong: [38, 'a cup'],
  matcha: [70, 'a cup, one teaspoon of powder'], 'earl grey': [40, 'a cup'], chai: [50, 'a chai latte'], 'herbal tea': [0, 'a cup'], rooibos: [0, 'a cup'], 'coca cola': [32, 'a 330 ml can'], coke: [32, 'a 330 ml can'],
  'diet coke': [42, 'a 330 ml can'], pepsi: [38, 'a 330 ml can'], 'red bull': [80, 'a 250 ml can'], monster: [160, 'a 500 ml can'], 'energy drink': [80, 'a 250 ml can'], 'dark chocolate': [23, '30 grams'], 'hot chocolate': [5, 'a mug'] };
const FACTS = {
  coffee: ['Coffee beans are the seeds of a cherry-like fruit.', 'Legend says an Ethiopian goatherd called Kaldi discovered coffee when his goats danced after eating the berries.', 'Espresso has less caffeine per cup than filter coffee, though far more per millilitre.', 'Finland drinks more coffee per person than any other country.', 'Lighter roasts keep slightly more caffeine than dark roasts.', 'Coffee was once banned in Mecca in 1511 for stimulating radical thinking.', 'Brazil grows roughly a third of the world\'s coffee.', 'The word espresso means pressed out in Italian.', 'Decaf still contains a little caffeine, usually two to five milligrams a cup.', 'London\'s Lloyd\'s insurance market began life as Edward Lloyd\'s coffee house in 1688.'],
  tea: ['All true tea, black, green, white and oolong, comes from the same plant, Camellia sinensis.', 'Britain drinks around 100 million cups of tea a day.', 'The tea bag was popularised by accident in 1908 when a New York merchant sent samples in silk pouches.', 'Legend credits Emperor Shen Nong with discovering tea in 2737 BC when leaves blew into his boiling water.', 'Green tea should be brewed below boiling, around 80 degrees, or it turns bitter.', 'Earl Grey is flavoured with bergamot, a citrus fruit.', 'Turkey drinks more tea per person than any other nation.', 'Iced tea was popularised at the 1904 St. Louis World\'s Fair.', 'Rooibos and chamomile are not true teas but herbal infusions.', 'Milk in first was once a way to protect delicate china from cracking.'],
};
const BREW = {
  'green tea': ['80°C', '2 to 3 minutes', '1 teaspoon per cup', ['Let boiled water cool for about 3 minutes, to around 80°C.', 'Add one teaspoon of leaves or one bag per cup.', 'Steep 2 to 3 minutes; longer turns bitter.', 'Drink without milk.']],
  'black tea': ['100°C', '3 to 5 minutes', '1 bag per mug', ['Use freshly boiled water.', 'Pour over the bag and steep 3 to 5 minutes.', 'Squeeze gently and remove the bag.', 'Add milk after brewing, to taste.']],
  'cup of tea': ['100°C', '3 to 5 minutes', '1 bag per mug', ['Use freshly boiled water.', 'Pour over the bag and steep 3 to 5 minutes.', 'Squeeze gently and remove the bag.', 'Add milk after brewing, to taste.']],
  'white tea': ['80°C', '4 to 5 minutes', '2 teaspoons per cup', ['Cool boiled water to about 80°C.', 'Use a generous two teaspoons of leaves.', 'Steep 4 to 5 minutes.', 'Re-steep the leaves two or three times.']],
  'oolong': ['90°C', '3 to 5 minutes', '1 teaspoon per cup', ['Heat water to around 90°C.', 'Rinse the leaves briefly with hot water.', 'Steep 3 to 5 minutes.', 'Re-steep several times; it evolves with each pour.']],
  'herbal tea': ['100°C', '5 to 7 minutes', '1 bag per mug', ['Use freshly boiled water.', 'Steep 5 to 7 minutes, covered to keep the aromas in.', 'It will not turn bitter, so take your time.']],
  'matcha': ['80°C', 'Whisk 20 seconds', '1 teaspoon per 70 ml', ['Sift one teaspoon of matcha into a bowl.', 'Add 70 ml of water at about 80°C.', 'Whisk briskly in a W shape until frothy.', 'Drink at once.']],
  'french press': ['94°C', '4 minutes', '60 g coffee per litre', ['Grind coarse, about 60 grams per litre.', 'Add water just off the boil and stir.', 'Lid on, wait 4 minutes.', 'Press slowly and pour straight away.']],
  'pour over': ['93°C', '3 minutes', '1 to 16 coffee to water', ['Rinse the paper filter with hot water.', 'Add medium-fine coffee, 15 grams per 250 ml.', 'Bloom with twice the coffee\'s weight of water for 30 seconds.', 'Pour slowly in circles to finish by about 3 minutes.']],
  'espresso': ['93°C', '25 to 30 seconds', '18 g in, 36 g out', ['Dose 18 grams of finely ground coffee.', 'Tamp level and firm.', 'Extract about 36 grams in 25 to 30 seconds.', 'Sour means grind finer; bitter means coarser.']],
  'cold brew': ['Cold', '12 to 18 hours', '1 to 8 coffee to water', ['Grind coarse, 1 part coffee to 8 parts cold water.', 'Stir and steep in the fridge 12 to 18 hours.', 'Strain through a paper filter.', 'Dilute one to one with water or milk.']],
  'aeropress': ['85°C', '2 minutes', '15 g per 250 ml', ['Use 15 grams of medium-fine coffee.', 'Add 250 ml of water at about 85°C and stir.', 'Steep for 1 minute 30.', 'Press gently for 30 seconds.']],
  'moka pot': ['Stovetop', '5 minutes', 'Fill the basket level', ['Fill the base with hot water to the valve.', 'Fill the basket with fine coffee, level, no tamping.', 'Medium heat, lid open.', 'Take it off as soon as it gurgles.']],
};
const BREW_ALIAS = { 'cafetiere': 'french press', 'cafetière': 'french press', 'cafetiere coffee': 'french press', 'french press coffee': 'french press', 'v60': 'pour over', 'pour over coffee': 'pour over', 'filter coffee': 'pour over',
  'tea': 'cup of tea', 'a cup of tea': 'cup of tea', 'a proper cup of tea': 'cup of tea', 'proper cup of tea': 'cup of tea', 'english breakfast tea': 'black tea', 'earl grey': 'black tea', 'cold brew coffee': 'cold brew',
  'an espresso': 'espresso', 'an aeropress': 'aeropress', 'chamomile tea': 'herbal tea', 'mint tea': 'herbal tea', 'peppermint tea': 'herbal tea', 'rooibos': 'herbal tea', 'oolong tea': 'oolong', 'matcha tea': 'matcha' };
const SUBS = {
  buttermilk: ['250 ml milk plus 1 tablespoon lemon juice, left 5 minutes', 'Plain yoghurt thinned with a little milk'],
  egg: ['1 tablespoon ground flaxseed plus 3 tablespoons water, left 5 minutes', '60 g mashed banana or apple sauce in sweet bakes', '3 tablespoons aquafaba (chickpea water)'],
  butter: ['Same weight of baking spread or margarine', '80% of the weight in vegetable or olive oil', 'Coconut oil, one for one'],
  'sour cream': ['Greek yoghurt, one for one', 'Crème fraîche, one for one'], 'creme fraiche': ['Sour cream, one for one', 'Greek yoghurt; do not boil it'],
  'double cream': ['75 g melted butter plus 175 ml milk per 250 ml (not for whipping)', 'Coconut cream'], 'heavy cream': ['75 g melted butter plus 175 ml milk per 250 ml (not for whipping)', 'Coconut cream'],
  milk: ['Oat, soy or almond milk, one for one', 'Half water, half evaporated milk'], 'self raising flour': ['150 g plain flour plus 2 teaspoons baking powder'],
  'baking powder': ['1/4 teaspoon bicarbonate of soda plus 1/2 teaspoon cream of tartar per teaspoon'], 'baking soda': ['3 teaspoons baking powder per teaspoon, and cut the salt'],
  'bicarbonate of soda': ['3 teaspoons baking powder per teaspoon, and cut the salt'], 'brown sugar': ['White sugar plus 1 tablespoon treacle or molasses per 200 g'],
  'caster sugar': ['Granulated sugar blitzed for a few seconds'], 'icing sugar': ['Caster sugar blitzed with a teaspoon of cornflour'], honey: ['Maple syrup or golden syrup, one for one', 'Agave syrup'],
  'maple syrup': ['Honey, one for one', 'Golden syrup'], cornflour: ['Twice as much plain flour', 'Arrowroot, one for one'], cornstarch: ['Twice as much plain flour', 'Arrowroot, one for one'],
  breadcrumbs: ['Crushed crackers or cornflakes', 'Rolled oats', 'Panko'], 'red wine': ['Beef stock plus a splash of red wine vinegar', 'Grape juice with a little vinegar'],
  'white wine': ['Chicken or vegetable stock plus a squeeze of lemon', 'Dry vermouth'], wine: ['Stock plus a splash of vinegar'], shallot: ['Small onion plus a pinch of garlic'],
  garlic: ['1/8 teaspoon garlic powder per clove', 'Half a teaspoon of garlic purée per clove'], 'lemon juice': ['Lime juice, one for one', 'Half as much white wine vinegar'],
  vinegar: ['Lemon juice, one for one'], yoghurt: ['Sour cream or crème fraîche', 'Buttermilk in baking'], 'cream cheese': ['Mascarpone', 'Strained Greek yoghurt'], mascarpone: ['Full-fat cream cheese beaten with a little cream'],
  parmesan: ['Pecorino or Grana Padano', 'Nutritional yeast for a vegan version'], 'soy sauce': ['Tamari (gluten free)', 'Coconut aminos'], 'fish sauce': ['Soy sauce plus a squeeze of lime', 'Mashed anchovy'],
  stock: ['A stock cube or pot in hot water', 'Water plus soy sauce and a pinch of salt'], 'tomato paste': ['3 tablespoons passata per tablespoon, reduced', 'Ketchup in a pinch'], 'tomato puree': ['3 tablespoons passata per tablespoon, reduced'],
  'vanilla extract': ['Maple syrup, one for one', 'Seeds of a quarter of a vanilla pod'], gelatine: ['Agar agar: 1 teaspoon powder sets roughly 250 ml'], ricotta: ['Cottage cheese, blended smooth'],
  'coconut milk': ['Evaporated milk with coconut extract', 'Greek yoghurt in curries, added off the heat'], 'pine nuts': ['Toasted sunflower seeds', 'Chopped walnuts or almonds'], 'fresh herbs': ['A third as much dried herb'],
  basil: ['Spinach plus a little mint in pesto', 'A third as much dried basil'], coriander: ['Flat-leaf parsley plus lime zest'], mayonnaise: ['Greek yoghurt with a little mustard and lemon'], sugar: ['Honey at three quarters the amount, with a little less liquid'],
};
const KNOWN_DRINKS = 'mojito|margarita|martini|negroni|daiquiri|cosmopolitan|old fashioned|manhattan|pina colada|piña colada|mai tai|caipirinha|bloody mary|moscow mule|espresso martini|aperol spritz|long island iced tea|whiskey sour|whisky sour|mimosa|bellini|gin and tonic|gin fizz|tom collins|sidecar|white russian|black russian|dark and stormy|paloma|sex on the beach|tequila sunrise|cuba libre|french 75|sazerac|irish coffee|kir royale|pisco sour|zombie|hurricane|blue lagoon|singapore sling|mint julep|amaretto sour|b-52|grasshopper|godfather|gimlet|bramble|vesper|boulevardier|sangria|eggnog';
const CATS = 'dessert|breakfast|vegan|vegetarian|seafood|pasta|starter|side dish|side|beef|chicken|lamb|pork|goat|miscellaneous';
const ROASTS = 'chicken|turkey|beef|lamb|pork|duck|gammon|ham|goose|venison';
const RU = '(kg|kilos?|kilograms?|lbs?|pounds?|g|grams?)';

// ---------- skills ----------
export const skills = [
  {
    id: 'fd_cocktail', name: 'Cocktail recipe',
    desc: 'How to make any cocktail: ingredients, glass and method (TheCocktailDB).',
    re: new RegExp(`^(?:(?:a |the )?cocktail recipe (?:for |of )?(?:an? |the )?(.+)|how (?:do i|do you|to|can i|should i) (?:make|mix|shake) (?:an? |the )?(${KNOWN_DRINKS}|.+? cocktail)|(?:mix|shake|make) me (?:an? )?(${KNOWN_DRINKS}|.+? cocktail)|(?:the )?recipe for (?:an? )?(${KNOWN_DRINKS}|.+? cocktail)|(${KNOWN_DRINKS}) recipe|what(?:'s| is) in (?:an? )?(${KNOWN_DRINKS}))$`),
    examples: ['how do i make a mojito', 'cocktail recipe for a negroni', 'mix me a margarita', 'espresso martini recipe', "what's in a cosmopolitan"],
    async run(m, k) {
      k0 = k; const q = clean(m.slice(1).find(Boolean)).replace(/ cocktail$/, '');
      k.status('CONSULTING THE BAR');
      const d = await drinkByName(k, q);
      if (!d) return k.say(`I'm afraid I can't find a cocktail called ${q}. Perhaps try a classic, such as a negroni.`);
      return showDrink(k, parseDrink(d));
    },
  },
  {
    id: 'fd_tea_brew', name: 'Tea and coffee brewing guide',
    desc: 'Water temperature, ratio and steeping time for teas and coffee methods.',
    re: /^(?:how (?:do i|do you|to|should i|can i) (?:brew|make|prepare) (?:an? |the |some )?(?:perfect |good |proper |great )?(green tea|black tea|white tea|oolong(?: tea)?|herbal tea|chamomile tea|mint tea|peppermint tea|rooibos|matcha(?: tea)?|earl grey|english breakfast tea|(?:a )?(?:proper )?cup of tea|tea|french press(?: coffee)?|cafeti[eè]re(?: coffee)?|pour over(?: coffee)?|v60|filter coffee|espresso|cold brew(?: coffee)?|aeropress|moka pot(?: coffee)?)|how long (?:do i |should i |to )?(?:steep|brew) (?:an? |the )?(green tea|black tea|white tea|oolong(?: tea)?|herbal tea|chamomile tea|mint tea|peppermint tea|rooibos|matcha|earl grey|english breakfast tea|tea|cold brew|french press coffee|cafeti[eè]re coffee))$/,
    examples: ['how do i brew green tea', 'how long to steep black tea', 'how to make cold brew coffee', 'how do i make a proper cup of tea'],
    async run(m, k) {
      k0 = k; let q = norm(m[1] || m[2]); q = BREW_ALIAS[q] || q; if (!BREW[q]) q = BREW_ALIAS[q.replace(/^a /, '')] || 'cup of tea';
      const [temp, time, ratio, steps] = BREW[q];
      k.panel('BREW · ' + q, CSS + k.ui.h(k.cap(q), 'Brewing guide') + k.ui.kv([['Water', temp], ['Time', time], ['Ratio', ratio]]) + sec('Method') + stepList(steps)
        + k.ui.chips(['how much caffeine in ' + (/tea|matcha|oolong|rooibos/.test(q) ? (q === 'cup of tea' ? 'black tea' : q) : 'espresso'), 'tea facts', 'coffee facts']), 'food');
      const who = q === 'cup of tea' ? 'a proper cup of tea' : q;
      return k.say(/°C/.test(temp) ? `For ${who}, use water at ${temp.replace('°C', ' degrees')} and allow ${time}.` : `For ${who}, allow ${time}. The full method is on the display.`);
    },
  },
  {
    id: 'fd_egg', name: 'Boiled egg timer guide',
    desc: 'Minutes for runny, jammy, soft and hard boiled eggs.',
    re: /^(?:how long (?:do you |do i |should i |to |does it take to )?(?:boil|cook) (?:an? |the |my )?(?:(soft|hard|medium|runny|jammy|dippy)[ -]?(?:boiled )?)?eggs?|(soft|hard|medium|runny|jammy|dippy)[ -]?boiled eggs? times?|boiled eggs? times?|egg boiling times?)$/,
    examples: ['how long to boil an egg', 'how long do i boil a soft boiled egg', 'hard boiled egg time', 'boiled egg times'],
    async run(m, k) {
      k0 = k; const want = m[1] || m[2] || '';
      const rows = [['Runny, dippy soldiers', 5, 'Set white, liquid yolk'], ['Jammy', 6.5, 'Set white, soft fudgy yolk'], ['Medium', 8, 'Mostly set yolk, soft centre'], ['Hard boiled', 10, 'Fully set, pale yolk'], ['Very hard', 12, 'For devilled eggs and salads']];
      const pick = /runny|dippy|soft/.test(want) ? 0 : /jammy/.test(want) ? 1 : /medium/.test(want) ? 2 : /hard/.test(want) ? 3 : -1;
      k.panel('BOILED EGGS', CSS + k.ui.h('Boiled egg times', 'Large eggs from the fridge, lowered into rapidly boiling water')
        + k.ui.bars(rows.map(r => ({ label: r[0], value: r[1], show: r[1] + ' min' }))) + k.ui.table(['Style', 'Minutes', 'Result'], rows.map(r => [r[0], r[1], r[2]]))
        + k.ui.note('Room-temperature eggs: take off 1 minute. Medium eggs: take off 30 seconds. Plunge into iced water to stop the cooking.')
        + k.ui.chips(['set a timer for 6 minutes', 'how long to cook a poached egg']), 'food');
      if (pick >= 0) return k.say(`For a ${rows[pick][0].toLowerCase().split(',')[0]} egg, boil a large egg for ${String(rows[pick][1]).replace('.5', ' and a half')} minutes, then into cold water.`);
      return k.say('Five minutes for runny, six and a half for jammy, and ten for hard boiled, using large eggs straight from the fridge.');
    },
  },
  {
    id: 'fd_roast', name: 'Roasting times',
    desc: 'Roasting time by weight for chicken, beef, lamb, pork, turkey and more.',
    re: new RegExp(`^(?:how long (?:do i |should i |to |does it take to |do you )?(?:roast|cook) (?:an? |the |my )?(?:([\\d.]+) ?${RU}(?: of)? )?(?:(?:leg|shoulder|rack|joint|loin|rib|crown|saddle|haunch) of |whole )?(${ROASTS})(?: joint| leg| crown| shoulder| loin| crown)?(?: for)?(?: ([\\d.]+) ?${RU})?|roasting times? (?:for|of) (?:an? |the )?(?:([\\d.]+) ?${RU}(?: of)? )?(${ROASTS})(?: joint)?|(${ROASTS}) roasting times?|roasting times)$`),
    examples: ['how long to roast a 2kg chicken', 'roasting time for 1.5 kg of beef', 'how long do i roast a leg of lamb', 'roasting times'],
    async run(m, k) {
      k0 = k; const t = m.input; let meat = m[3] || m[8] || m[9] || (t.match(new RegExp(ROASTS)) || [])[0];
      let w = +(m[1] || m[4] || m[6] || 0), u = m[2] || m[5] || m[7] || '';
      if (w && /^(?:lb|pound)/.test(u)) w *= .4536; else if (w && /^g/.test(u)) w /= 1000;
      if (!meat) {
        k.panel('ROASTING TIMES', CSS + k.ui.h('Roasting times', 'Minutes per kilo plus extra, conventional oven') + k.ui.table(['Meat', 'Per kg', 'Plus', 'Oven', 'Rest', 'Inside temp'], Object.entries(ROAST).map(([n, r]) => [k.cap(n), r[0] + ' min', r[1] + ' min', `${r[2]}°C (${r[3]}°C fan)`, r[4] + ' min', r[5]])) + k.ui.chips(['how long to roast a 2kg chicken', 'how long to roast a 1.5kg beef joint']), 'food');
        return k.say('The roasting chart is on the display. A chicken, for instance, wants 40 minutes a kilo plus 20.');
      }
      const r = ROAST[meat], weights = w ? [w] : [1, 1.5, 2, 2.5, 3];
      const mins = kg => Math.round(kg * r[0] + r[1]), hm = n => `${Math.floor(n / 60) ? Math.floor(n / 60) + ' h ' : ''}${n % 60} min`;
      const sayHm = n => `${Math.floor(n / 60) ? Math.floor(n / 60) + (Math.floor(n / 60) > 1 ? ' hours' : ' hour') : ''}${Math.floor(n / 60) && n % 60 ? ' and ' : ''}${n % 60 ? (n % 60) + ' minutes' : ''}`;
      k.panel('ROAST · ' + meat, CSS + k.ui.h('Roast ' + meat, `${r[0]} min per kg plus ${r[1]} min at ${r[2]}°C (${r[3]}°C fan)`)
        + k.ui.kv([['Oven', `${r[2]}°C`], ['Fan', `${r[3]}°C`], ['Rest', r[4] + ' min'], ['Inside', r[5]]])
        + k.ui.table(['Weight', 'Roasting time'], weights.map(kg => [k.num(kg, 2) + ' kg', hm(mins(kg))]))
        + (meat === 'beef' ? k.ui.note('Times are for medium. Take off 5 minutes per kilo for rare, add 5 for well done.') : '')
        + k.ui.note('Always check with a meat thermometer in the thickest part.') + k.ui.chips([`what wine goes with roast ${meat}`, 'roasting times']), 'food');
      if (w) return k.say(`A ${k.num(w, 2)} kilo ${meat}${/beef|lamb|pork|venison|gammon|ham/.test(meat) ? ' joint' : ''} needs about ${sayHm(mins(w))} at ${r[2]} degrees, ${r[3]} fan, then rest it for ${r[4]} minutes.`);
      return k.say(`Roast ${meat} for ${r[0]} minutes per kilo plus ${r[1]}, at ${r[2]} degrees. The times by weight are on the display.`);
    },
  },
  {
    id: 'fd_cook_time', name: 'Cooking times',
    desc: 'How long to cook rice, pasta, potatoes, vegetables, fish and more.',
    re: /^(?:how long (?:do i |should i |do you |to |does it take to )?(?:cook|boil|steam|bake|simmer|fry|grill|poach) (?:an? |the |some |my )?(.+?)(?: for)?|(?:cooking|boiling) times? (?:for|of) (?:an? |the )?(.+)|cooking times)$/,
    examples: ['how long to cook rice', 'cooking time for pasta', 'how long do i bake a jacket potato', 'cooking times'],
    async run(m, k) {
      k0 = k; const q = norm(m[1] || m[2] || '');
      const hit = q && find(TIMES, q);
      const table = k.ui.table(['Food', 'Time', 'Method'], Object.entries(TIMES).map(([n, r]) => [k.cap(n), r[0] + ' min', r[1]]));
      if (!hit) {
        k.panel('COOKING TIMES', CSS + k.ui.h('Cooking times', 'Typical times for everyday cooking') + table, 'food');
        return k.say(q ? `I don't have a time for ${q}, I'm afraid, but the cooking chart is on the display.` : 'The cooking chart is on the display.');
      }
      const [n, r] = hit;
      k.panel('COOK · ' + n, CSS + k.ui.h(k.cap(n), r[1]) + k.ui.big(r[0], 'minutes') + k.ui.p(r[2]) + k.ui.chips([`set a timer for ${r[0]} minutes`, 'cooking times']), 'food');
      return k.say(`${sc(n)} takes about ${r[0]} minutes. ${r[2]}.`);
    },
  },
  {
    id: 'fd_random_meal', name: 'What should I eat tonight',
    desc: 'A random dinner idea with the full recipe.',
    re: /^(?:what should (?:i|we) (?:eat|cook|have|make)(?: for (?:dinner|lunch|tea|supper))?(?: tonight| today)?|what(?:'s| is| shall we have) for (?:dinner|tea|supper)(?: tonight)?|random (?:recipe|meal|dish|dinner)|(?:give me |suggest |i need )?(?:a |some )?(?:random |dinner |meal |supper )(?:idea|recipe|suggestion|inspiration)s?|surprise me with (?:a )?(?:recipe|meal|dinner|dish)|i(?:'m| am) hungry|(?:pick|choose) (?:a |something )?(?:for )?dinner(?: for me)?)$/,
    examples: ['what should i eat tonight', 'random recipe', 'dinner ideas', 'what should we cook for dinner'],
    async run(m, k) {
      k0 = k; k.status('RAIDING THE RECIPE BOOK');
      const d = await k.get(MEAL + 'random.php', { ttl: 0 });
      if (!d.meals || !d.meals[0]) return k.say('The recipe book has gone quiet, I\'m afraid. Do ask again in a moment.');
      return showMeal(k, parseMeal(d.meals[0]), k.pick(['May I suggest', 'Tonight, perhaps', 'How about']));
    },
  },
  {
    id: 'fd_shopping', name: 'Shopping list from a recipe',
    desc: 'Turns a recipe into a tickable shopping list.',
    re: /^(?:(?:make |create |give me |write |build )?(?:me )?(?:a |the )?(?:shopping|grocery) list (?:for|from) (?:the |a |an |some )?(.+?)(?: recipe)?|(?:what are the |list the |the )?ingredients (?:do i need )?(?:for|in) (?:the |a |an |some )?(.+?)|what do i need (?:to (?:make|cook|bake)|for) (?:the |a |an |some )?(.+?))$/,
    examples: ['shopping list for lasagne', 'ingredients for pad thai', 'what do i need to make carbonara', 'make a shopping list for beef wellington'],
    async run(m, k) {
      k0 = k; const q = norm(m[1] || m[2] || m[3]);
      k.status('WRITING THE SHOPPING LIST');
      const raw = await mealByName(k, q);
      if (!raw) { const dr = await drinkByName(k, q); if (dr) { const x = parseDrink(dr); return listPanel(k, x, barThumb, 'cocktail recipe for ') } return k.say(`I couldn't find a recipe for ${q}, I'm afraid, so I can't write the list.`) }
      return listPanel(k, parseMeal(raw), mealThumb, 'recipe for ');
    },
  },
  {
    id: 'fd_by_ingredient', name: 'Recipes by ingredient',
    desc: 'What you can cook with an ingredient you have.',
    re: /^(?:what (?:can|could|should) (?:i|we) (?:cook|make|eat|do) with|(?:recipes|meals|dishes|dinners|ideas) (?:with|using|containing|made with|for using up)|what to (?:cook|make) with|how (?:can i|do i|to) use up) (?:some |a |an |the |my |leftover )?(.+?)(?: tonight)?$/,
    examples: ['what can i cook with chicken', 'recipes with salmon', 'what can i make with leftover rice', 'meals using beef'],
    async run(m, k) {
      k0 = k; const q = norm(m[1]); k.status('CHECKING THE PANTRY');
      const tries = [q, sing(q), q.replace(/ /g, '_'), sing(q).replace(/ /g, '_'), q.split(' ').pop()];
      let meals = null, used = q;
      for (const t of [...new Set(tries)]) { const d = await k.get(MEAL + 'filter.php?i=' + enc(t), { ttl: 86400 }); if (d.meals && d.meals.length) { meals = d.meals; used = t.replace(/_/g, ' '); break } }
      if (!meals) return k.say(`I couldn't find any recipes using ${q}, I'm afraid. Try a staple such as chicken, rice or eggs.`);
      const pick = shuffle(meals);
      k.panel('COOK WITH · ' + used, CSS + `<div style="display:flex;gap:14px;align-items:center"><img src="${k.esc(mealThumb(k.cap(used)))}" alt="" style="width:90px;height:90px;object-fit:contain">${k.ui.h(k.cap(used), meals.length + ' recipes')}</div>` + mealList(k, pick, 15), 'recipe');
      return k.say(`I have ${meals.length} recipes with ${used}, such as ${listNames(pick, 'strMeal')}. Tap one for the full recipe.`);
    },
  },
  {
    id: 'fd_category', name: 'Recipes by course or diet',
    desc: 'Dessert, breakfast, vegan, vegetarian, seafood, pasta and more.',
    re: new RegExp(`^(?:(?:some |give me |suggest )?(?:some )?(${CATS})s? (?:ideas|recipes|dishes|meals|options|inspiration)|what (?:should|can) i (?:make|have|cook) for (dessert|breakfast|a starter|starter|a side dish))$`),
    examples: ['dessert ideas', 'vegan recipes', 'breakfast ideas', 'what should i make for dessert'],
    async run(m, k) {
      k0 = k; let c = (m[1] || m[2]).replace(/^a /, '').replace(/ dish$/, ''); const C = k.cap(c);
      const d = await k.get(MEAL + 'filter.php?c=' + enc(C), { ttl: 86400 });
      if (!d.meals || !d.meals.length) return k.say(`I couldn't find any ${c} recipes just now, I'm afraid.`);
      const pick = shuffle(d.meals);
      k.panel(C + ' IDEAS', CSS + k.ui.h(C + ' ideas', d.meals.length + ' recipes · tap one for the full method') + k.ui.grid(pick.slice(0, 6).map(x => ({ src: x.strMealThumb + '/medium', caption: x.strMeal }))) + mealList(k, pick.slice(6), 12), 'recipe');
      return k.say(`I have ${d.meals.length} ${c} recipes. Perhaps ${listNames(pick, 'strMeal')}?`);
    },
  },
  {
    id: 'fd_cuisine', name: 'Recipes by cuisine',
    desc: 'Thai, Italian, Mexican, Japanese and dozens more cuisines.',
    re: /^(?:(?:some |give me |find |suggest )?([a-z]+(?: [a-z]+)?) (?:recipes|dishes|cuisine recipes|food recipes|food ideas|dinner ideas)|(?:recipes|dishes|meals|food) from (.+))$/,
    examples: ['thai recipes', 'italian dishes', 'recipes from mexico', 'japanese food ideas'],
    async run(m, k) {
      k0 = k; const q = norm(m[1] || m[2]); k.status('TRAVELLING THE WORLD\'S KITCHENS');
      const areas = ((await k.get(MEAL + 'list.php?a=list', { ttl: 86400 })).meals || []);
      const a = areas.find(x => [x.strArea, x.strCountry].some(v => clean(v).toLowerCase() === q)) || areas.find(x => clean(x.strArea).toLowerCase().startsWith(q.slice(0, 5)));
      let meals = null, label = '';
      if (a) { meals = (await k.get(MEAL + 'filter.php?a=' + enc(a.strArea), { ttl: 86400 })).meals; label = a.strArea }
      if (!meals || !meals.length) { const d = await k.get(MEAL + 'filter.php?c=' + enc(k.cap(q)), { ttl: 86400 }); if (d.meals && d.meals.length) { meals = d.meals; label = k.cap(q) } }
      if (!meals || !meals.length) { const d = await k.get(MEAL + 'filter.php?i=' + enc(q.replace(/ /g, '_')), { ttl: 86400 }); if (d.meals && d.meals.length) { meals = d.meals; label = k.cap(q) } }
      if (!meals || !meals.length) return k.say(`I'm afraid I have no ${q} recipes in the book.`);
      const pick = shuffle(meals);
      const top = CSS + k.ui.h(label + ' recipes', `${meals.length} dishes${a && a.strCountry ? ' · ' + a.strCountry : ''}`), rest = k.ui.grid(pick.slice(0, 6).map(x => ({ src: x.strMealThumb + '/medium', caption: x.strMeal }))) + mealList(k, pick.slice(6), 12);
      const home = a ? await cuisineHome(k, a.strArea) : null;
      if (home) await k.mapPoints(label + ' RECIPES', [{ lat: home.lat, lon: home.lon, label: `${label} cuisine · ${meals.length} dishes`, info: `<b>${k.esc(home.country)}</b><br>` + pick.slice(0, 5).map(x => k.esc(x.strMeal)).join('<br>'), size: 1.6 }], { html: top, after: rest, height: '28vh', zoom: 4, kind: 'recipe' }).catch(() => null);
      else k.panel(label + ' RECIPES', top + rest, 'recipe');
      return k.say(`I have ${meals.length} ${label} dishes, including ${listNames(pick, 'strMeal')}.`);
    },
  },
  {
    id: 'fd_recipe', name: 'Recipe',
    desc: 'A full recipe with photo, ingredients and numbered steps (TheMealDB).',
    re: /^(?:(?:give me |find |get |find me |i want )?(?:an? |the )?recipe (?:for|of) (?:an? |some |the )?(.+)|how (?:do i|do you|to|can i|should i) (?:make|cook|bake|prepare) (?!money|friends|a (?:website|video|game|living|bomb|budget|resume|cv|plan|list|decision|difference|call|backup|copy|website)|an? app|it\b|time|sure|progress)(?:an? |some |the |homemade )?(.+)|(?:an? )?(.+?) recipe)$/,
    examples: ['recipe for pad thai', 'how do i make lasagne', 'how to cook beef wellington', 'chicken curry recipe'],
    async run(m, k) {
      k0 = k; const q = norm(m[1] || m[2] || m[3]); k.status('OPENING THE RECIPE BOOK');
      const raw = await mealByName(k, q);
      if (raw) return showMeal(k, parseMeal(raw));
      const dr = await drinkByName(k, q); if (dr) return showDrink(k, parseDrink(dr));
      return k.say(`I'm afraid I have no recipe for ${q}. Shall I suggest something at random instead?`);
    },
  },
  {
    id: 'fd_random_cocktail', name: 'Random cocktail',
    desc: 'A surprise cocktail with its recipe.',
    re: /^(?:random (?:cocktail|drink)|surprise me with (?:a )?(?:cocktail|drink)|what should i drink(?: tonight)?|(?:suggest|give me|recommend) (?:me )?a (?:cocktail|drink)|cocktail of the day|make me a (?:cocktail|drink)|cocktail ideas?)$/,
    examples: ['random cocktail', 'what should i drink tonight', 'suggest a cocktail', 'cocktail of the day'],
    async run(m, k) {
      k0 = k; k.status('SHAKING SOMETHING UP');
      const d = await k.get(BAR + 'random.php', { ttl: 0 });
      if (!d.drinks || !d.drinks[0]) return k.say('The bar seems to be closed for a moment. Do ask again shortly.');
      return showDrink(k, parseDrink(d.drinks[0]), k.pick(['May I suggest the', 'Tonight, perhaps the', 'Might I propose the']));
    },
  },
  {
    id: 'fd_cocktails_with', name: 'Cocktails with a spirit',
    desc: 'Cocktails you can make with gin, vodka, rum, tequila and more.',
    re: /^(?:(?:cocktails?|drinks?) (?:with|using|made with|containing|based on) (.+)|what (?:cocktails?|drinks?) can i (?:make|mix) with (.+)|(gin|vodka|rum|tequila|whisky|whiskey|bourbon|brandy|cognac|champagne|prosecco|mezcal) (?:cocktails?|drinks))$/,
    examples: ['cocktails with gin', 'what cocktails can i make with vodka', 'rum cocktails', 'drinks with tequila'],
    async run(m, k) {
      k0 = k; const q = norm(m[1] || m[2] || m[3]); k.status('CHECKING THE DRINKS CABINET');
      const [byName, byIng, info] = await Promise.all([k.get(BAR + 'search.php?s=' + enc(q), { ttl: 86400 }), k.get(BAR + 'filter.php?i=' + enc(q), { ttl: 86400 }).catch(() => ({})), k.get(BAR + 'search.php?i=' + enc(q), { ttl: 86400 }).catch(() => ({}))]);
      const seen = new Set(), drinks = [];
      const mentions = d => { for (let i = 1; i <= 15; i++) if (clean(d['strIngredient' + i]).toLowerCase().includes(q)) return true; return !d.strIngredient1 };
      for (const d of [...(Array.isArray(byIng.drinks) ? byIng.drinks : []), ...(byName.drinks || []).filter(mentions)]) if (!seen.has(d.idDrink)) { seen.add(d.idDrink); drinks.push(d) }
      if (!drinks.length) return k.say(`I couldn't find any cocktails made with ${q}, I'm afraid.`);
      const ing = info.ingredients && info.ingredients[0], desc = ing && ing.strDescription ? ing.strDescription.split(/\r?\n/)[0] : '';
      k.panel('COCKTAILS · ' + q, CSS + `<div style="display:flex;gap:14px;align-items:center"><img src="${k.esc(barThumb(k.cap(q)))}" alt="" style="width:90px;height:90px;object-fit:contain">${k.ui.h(k.cap(q) + ' cocktails', drinks.length + ' drinks' + (ing && ing.strABV ? ' · ' + ing.strABV + '% ABV' : ''))}</div>`
        + (desc ? k.ui.p(desc.length > 320 ? desc.slice(0, 317) + '…' : desc) : '') + drinkList(k, drinks, 15), 'recipe');
      return k.say(`Here are ${drinks.length} cocktails with ${q}, including ${listNames(drinks, 'strDrink')}.`);
    },
  },
  {
    id: 'fd_mocktail', name: 'Mocktails',
    desc: 'Alcohol-free drinks and mocktail recipes.',
    re: /^(?:(?:some |give me |suggest )?(?:a )?mocktails?(?: ideas| recipes)?|(?:non[- ]?alcoholic|alcohol[- ]free|virgin|soft) (?:drinks?|cocktails?)(?: ideas| recipes)?|(?:drinks|cocktails) without alcohol)$/,
    examples: ['mocktails', 'non alcoholic cocktails', 'mocktail ideas', 'alcohol free drinks'],
    async run(m, k) {
      k0 = k; const d = await k.get(BAR + 'filter.php?a=Non_Alcoholic', { ttl: 86400 });
      if (!d.drinks || !d.drinks.length) return k.say('I couldn\'t reach the alcohol-free menu just now, I\'m afraid.');
      const pick = shuffle(d.drinks);
      k.panel('MOCKTAILS', CSS + k.ui.h('Mocktails', d.drinks.length + ' alcohol-free drinks · tap one for the recipe') + k.ui.grid(pick.slice(0, 6).map(x => ({ src: x.strDrinkThumb + '/medium', caption: x.strDrink }))) + drinkList(k, pick.slice(6), 10), 'recipe');
      return k.say(`I have ${d.drinks.length} alcohol-free drinks. Perhaps ${listNames(pick, 'strDrink')}?`);
    },
  },
  {
    id: 'fd_barcode', name: 'Barcode lookup',
    desc: 'Looks up a product by its barcode on Open Food Facts.',
    re: /^(?:(?:look up |scan |check |search |find )?(?:the )?(?:product |food )?(?:with )?barcode (?:number )?(\d[\d ]{6,16}\d)|(?:what is |what's )?(?:product|ean|upc) (\d{8,14}))$/,
    examples: ['barcode 3017624010701', 'look up barcode 5449000214911', 'product 3017620422003'],
    async run(m, k) {
      k0 = k; const code = (m[1] || m[2]).replace(/\s/g, ''); k.status('SCANNING');
      const d = await k.get(OFF + code + '.json?fields=code,product_name,brands,quantity,nutriscore_grade,nova_group,nutriments,image_front_url,ingredients_text_en', { ttl: 86400 }).catch(() => null);
      if (!d || d.status !== 1 || !d.product) return k.say(`I'm afraid barcode ${code.split('').join(' ')} isn't in the Open Food Facts database.`);
      const r = productPanel(k, d.product, code), kcal = r.rows.find(x => x[0] === 'Energy');
      return k.say(`That's ${r.name}${r.b ? ' by ' + r.b : ''}.${kcal ? ` It has ${Math.round(kcal[1])} calories per 100 grams${r.g ? ' and a Nutri-Score of ' + r.g : ''}.` : r.g ? ` Its Nutri-Score is ${r.g}.` : ''}`);
    },
  },
  {
    id: 'fd_nutriscore', name: 'Nutri-Score',
    desc: 'The A to E Nutri-Score of a branded product.',
    re: /^(?:(?:what(?:'s| is) )?(?:the )?nutri[- ]?score (?:of|for) (.+)|how healthy is (.+)|is (.+?) (?:healthy|unhealthy|good for me|bad for me|good for you|bad for you))$/,
    examples: ['nutri-score of nutella', 'how healthy is coca cola', 'is nutella healthy'],
    async run(m, k) {
      k0 = k; const q = norm(m[1] || m[2] || m[3]); k.status('READING THE LABEL');
      const hits = await offSearch(k, q), p = hits.find(x => grade(x.nutriscore_grade)) || hits[0];
      if (!p) return k.say(`I couldn't find ${q} in the Open Food Facts database, I'm afraid.`);
      const r = productPanel(k, p, p.code);
      if (!r.g) return k.say(`${r.name} has no Nutri-Score on record, I'm afraid.`);
      return k.say(`${r.name} scores ${r.g} on the Nutri-Score, which is ${GRADE_W[r.g]}.${r.g > 'C' ? ' A treat rather than a staple, perhaps.' : ''}`);
    },
  },
  {
    id: 'fd_product', name: 'Product nutrition label',
    desc: 'Nutrition facts for branded food and drink products (Open Food Facts).',
    re: /^(?:nutrition(?:al)? (?:facts|info(?:rmation)?|values?|label|data) (?:for|of|on|in) (.+)|(?:what(?:'s| is) in|ingredients of|food label for|label for) (?:an? |the )?(.+?) (?:product|bar|can|bottle|jar|packet|tub))$/,
    examples: ['nutrition facts for nutella', 'nutrition label for coca cola', 'nutritional information for kitkat'],
    async run(m, k) {
      k0 = k; const q = norm(m[1] || m[2]); k.status('READING THE LABEL');
      const hits = await offSearch(k, q), p = hits.find(x => nutriRows(x.nutriments).length > 3) || hits[0];
      if (!p) return k.say(`I couldn't find ${q} in the Open Food Facts database, I'm afraid.`);
      const r = productPanel(k, p, p.code), kc = r.rows.find(x => x[0] === 'Energy'), su = r.rows.find(x => x[0] === 'Sugars');
      if (!kc) return k.say(`I found ${r.name}, but nobody has recorded its nutrition yet.`);
      return k.say(`${r.name} has ${Math.round(kc[1])} calories per 100 grams${su ? `, with ${k.num(su[1], 1)} grams of sugar` : ''}.`);
    },
  },
  {
    id: 'fd_food_search', name: 'Search food products',
    desc: 'Searches Open Food Facts for branded products.',
    re: /^(?:(?:search|find|look for)(?: for)? (?:food |grocery |supermarket )?products? (?:for|like|called|named|matching|with) (.+)|(?:search )?open food facts (?:for )?(.+)|(?:compare|which) (.+?) (?:is (?:the )?healthiest|brands))$/,
    examples: ['search food products for oat milk', 'open food facts granola', 'find products like hummus'],
    async run(m, k) {
      k0 = k; const q = norm(m[1] || m[2] || m[3]); k.status('SEARCHING THE SHELVES');
      const hits = await offSearch(k, q);
      if (!hits.length) return k.say(`I found no products matching ${q}, I'm afraid.`);
      const sorted = hits.slice().sort((a, b) => (grade(a.nutriscore_grade) || 'Z').localeCompare(grade(b.nutriscore_grade) || 'Z'));
      k.panel('PRODUCTS · ' + q, CSS + k.ui.h(k.cap(q), hits.length + ' popular products, healthiest first') + k.ui.list(sorted.map(p => {
        const kc = nutriRows(p.nutriments).find(x => x[0] === 'Energy');
        return { title: clean(p.product_name), sub: [brand(p), p.quantity, kc ? Math.round(kc[1]) + ' kcal per 100 g' : ''].filter(Boolean).join(' · '), meta: grade(p.nutriscore_grade) ? 'NUTRI ' + grade(p.nutriscore_grade) : '', img: p.image_front_small_url, run: 'barcode ' + p.code };
      })), 'food');
      const best = sorted.find(p => grade(p.nutriscore_grade));
      return k.say(`I found ${hits.length} popular products for ${q}.${best ? ` The healthiest is ${clean(best.product_name)}${brand(best) ? ' by ' + brand(best) : ''}, rated ${grade(best.nutriscore_grade)}.` : ''}`);
    },
  },
  {
    id: 'fd_calories', name: 'Calories in a food',
    desc: 'Calories and macros per 100 g and per typical portion for common foods.',
    re: /^(?:how many calories (?:are )?(?:in|does) (.+?)(?: have| contain)?|calories (?:in|of|for) (.+)|(?:what(?:'s| is) the )?(?:calorie|kcal) (?:count|content) (?:of|in|for) (.+)|(?:nutrition|macros|nutritional value) (?:in|of|for) (?:an? )?(.+))$/,
    examples: ['calories in a banana', 'how many calories in an egg', 'calories in avocado', 'macros of chicken breast'],
    async run(m, k) {
      k0 = k; const raw = norm(m[1] || m[2] || m[3] || m[4]).replace(/ per 100 ?g(?:rams?)?$/, '');
      const hit = find(FOOD, raw);
      if (hit) {
        const [n, [kc, p, c, f, fi, g, portion]] = hit, pk = Math.round(kc * g / 100);
        k.panel('CALORIES · ' + n, CSS + k.ui.h(k.cap(n), `Per 100 g · ${portion} is about ${g} g`) + `<div style="display:flex;flex-wrap:wrap;justify-content:center;gap:8px">${k.ui.gauge(kc, 900, 'kcal / 100 g')}${k.ui.gauge(pk, 900, 'kcal / portion', 'var(--warn)')}</div>`
          + k.ui.kv([['Portion', pk + ' kcal'], ['Protein', p + ' g'], ['Carbs', c + ' g'], ['Fat', f + ' g'], ['Fibre', fi + ' g']])
          + sec('Macros per 100 g') + k.ui.bars([{ label: 'Protein', value: p, show: p + ' g' }, { label: 'Carbs', value: c, show: c + ' g' }, { label: 'Fat', value: f, show: f + ' g' }, { label: 'Fibre', value: fi, show: fi + ' g' }])
          + sec('Where the calories come from') + k.ui.bars([{ label: 'Protein', value: p * 4, show: Math.round(p * 4) + ' kcal' }, { label: 'Carbs', value: c * 4, show: Math.round(c * 4) + ' kcal' }, { label: 'Fat', value: f * 9, show: Math.round(f * 9) + ' kcal' }])
          + k.ui.note('Typical values; brands and cooking methods vary.') + k.ui.chips([`how much protein in ${n}`, `nutrition facts for ${n}`]), 'food');
        return k.say(`${sc(portion)} has about ${pk} calories, or ${kc} per 100 grams.`);
      }
      const hits = await offSearch(k, raw), p = hits.find(x => nutriRows(x.nutriments).some(r => r[0] === 'Energy'));
      if (!p) return k.say(`I'm afraid I don't know the calories in ${raw}.`);
      const r = productPanel(k, p, p.code), kc = r.rows.find(x => x[0] === 'Energy');
      return k.say(`${r.name} has about ${Math.round(kc[1])} calories per 100 grams.`);
    },
  },
  {
    id: 'fd_nutrient', name: 'Protein, carbs, fat or fibre in a food',
    desc: 'How much protein, carbohydrate, fat, fibre or sugar a common food has.',
    re: /^(?:how much|how many grams of) (protein|carbs?|carbohydrates?|fat|fibre|fiber) (?:is |are )?(?:in|does) (.+?)(?: have| contain)?$|^(protein|carbs?|carbohydrates?|fat|fibre|fiber) (?:in|of|content of) (.+)$/,
    examples: ['how much protein in chicken breast', 'how many grams of fibre in oats', 'protein in eggs', 'how much fat is in an avocado'],
    async run(m, k) {
      k0 = k; const what = (m[1] || m[3]).replace(/s$/, '').replace(/^carbohydrate$/, 'carb').replace('fiber', 'fibre'), q = norm(m[2] || m[4]);
      const idx = { protein: 1, carb: 2, fat: 3, fibre: 4 }[what], label = { protein: 'protein', carb: 'carbohydrate', fat: 'fat', fibre: 'fibre' }[what];
      const hit = find(FOOD, q);
      if (!hit) return k.say(`I'm afraid I don't have ${label} figures for ${q}. Try asking for the nutrition facts instead.`);
      const [n, r] = hit, per = r[idx], portion = k.num(per * r[5] / 100, 1);
      const rank = Object.entries(FOOD).filter(([key]) => !/ /.test(key) || key === n).sort((a, b) => b[1][idx] - a[1][idx]).slice(0, 8);
      if (!rank.some(x => x[0] === n)) rank.push([n, r]);
      k.panel(label.toUpperCase() + ' · ' + n, CSS + k.ui.h(`${k.cap(label)} in ${n}`, `Per 100 g, and ${r[6]} (${r[5]} g)`) + k.ui.gauge(per, Math.max(...rank.map(x => x[1][idx]), per, 1), `g ${label} / 100 g`, 'var(--c)') + k.ui.kv([['Per 100 g', per + ' g'], ['Per portion', portion + ' g'], ['Calories', r[0] + ' kcal / 100 g']])
        + sec(`${label} per 100 g, compared`) + k.ui.bars(rank.map(([key, v]) => ({ label: k.cap(key), value: v[idx], show: v[idx] + ' g' }))) + k.ui.chips([`calories in ${n}`]), 'food');
      return k.say(`${sc(r[6])} has about ${portion} grams of ${label}, or ${per} grams per 100.`);
    },
  },
  {
    id: 'fd_convert', name: 'Cups to grams by ingredient',
    desc: 'Converts cups, spoons, grams and ounces for flour, sugar, butter and other ingredients.',
    re: new RegExp(`^(?:convert |what is |what's )?${QTY} (${UNITS}) (?:of )?(.+?) (?:in|to|into|in to) (${UNITS})$|^how many (${UNITS}) (?:is|are|in|of) ${QTY} (${UNITS}) (?:of )?(.+)$|^how many (${UNITS}) (?:of (.+?) )?(?:in|make) (?:an? |one )?(cups?|tablespoons?|teaspoons?|sticks?|ounces?|pounds?)(?: of (.+))?$`),
    examples: ['2 cups of flour in grams', 'convert 200 grams of sugar to cups', 'how many grams is 1 cup of butter', 'how many grams of rice in a cup'],
    async run(m, k) {
      k0 = k; let n, from, ing, to;
      if (m[1]) [n, from, ing, to] = [qty(m[1]), m[2], m[3], m[4]];
      else if (m[5]) [to, n, from, ing] = [m[5], qty(m[6]), m[7], m[8]];
      else [to, ing, n, from] = [m[9], m[10] || m[12], 1, m[11]];
      const fu = unitKey(from.replace(/^fl oz$/, 'fl oz')), tu = unitKey(to);
      ing = norm(ing || '');
      if (!fu || !tu || !isFinite(n)) return k.say('I didn\'t quite catch the amounts, I\'m afraid. Try: two cups of flour in grams.');
      const hit = find(CUP, ing) || find(CUP, ing.replace(/s$/, ''));
      const dens = hit ? hit[1] / 240 : null; // g per ml
      let ml = fu[0] === 'v' ? n * VOL[fu[1]] : null, g = fu[0] === 'm' ? n * MASS[fu[1]] : null;
      if (ml != null && g == null && dens) g = ml * dens; if (g != null && ml == null && dens) ml = g / dens;
      let out = tu[0] === 'v' ? (ml != null ? ml / VOL[tu[1]] : null) : (g != null ? g / MASS[tu[1]] : null);
      if (out == null) {
        k.panel('KITCHEN CONVERSIONS', CSS + k.ui.h('Grams per cup', 'US cup, 240 ml') + k.ui.table(['Ingredient', 'One cup'], Object.entries(CUP).map(([a, b]) => [k.cap(a), b + ' g'])), 'food');
        return k.say(`I'm afraid I don't know how much ${ing || 'that'} weighs by volume. The chart of ingredients I do know is on the display.`);
      }
      const nice = v => { v = +v; return v >= 100 ? Math.round(v / 5) * 5 : v >= 10 ? Math.round(v) : +v.toFixed(2) };
      const tn = tu[1].replace(/^(g|kg|oz|lb|ml|tbsp|tsp)$/, x => ({ g: 'grams', kg: 'kilos', oz: 'ounces', lb: 'pounds', ml: 'millilitres', tbsp: 'tablespoons', tsp: 'teaspoons' }[x])).replace(/^(cup|gram|ounce|pound|teaspoon|tablespoon|stick|pint|kilogram|kilo|litre|liter|millilitre|milliliter)$/, '$1s');
      const fn = from.replace(/^(g|kg|oz|lb|ml|tbsp|tsp)$/, x => ({ g: 'grams', kg: 'kilos', oz: 'ounces', lb: 'pounds', ml: 'millilitres', tbsp: 'tablespoons', tsp: 'teaspoons' }[x]));
      const name = hit ? hit[0] : ing;
      k.panel('CONVERT · ' + (name || 'kitchen'), CSS + k.ui.h(`${k.num(n)} ${fn}${name ? ' of ' + name : ''}`, hit ? `1 cup of ${hit[0]} weighs ${hit[1]} g` : 'Volume conversion') + k.ui.big(nice(out), tn)
        + (dens ? k.ui.table(['Cups', 'Grams', 'Ounces'], [.25, 1 / 3, .5, 1, 2].map(c => [{ .25: '¼', .5: '½', 1: '1', 2: '2' }[c] || '⅓', Math.round(c * hit[1]), k.num(c * hit[1] / 28.35, 1)])) : '')
        + k.ui.note('US cup of 240 ml, spooned and levelled. A UK metric cup is 250 ml.'), 'food');
      const tn1 = nice(out) === 1 ? tn.replace(/s$/, '') : tn;
      return k.say(`${k.num(n)} ${n === 1 ? fn.replace(/s$/, '') : fn}${name ? ' of ' + name : ''} is about ${nice(out)} ${tn1}.`);
    },
  },
  {
    id: 'fd_spoons', name: 'Spoons and cups',
    desc: 'Teaspoons, tablespoons, cups and millilitres in the kitchen.',
    re: /^(?:how many (tablespoons|teaspoons|tbsp|tsp) (?:are )?(?:in|make) (?:an? |one |([\d.\/]+) )?(cups?|tablespoons?|teaspoons?|quarter cups?|half (?:a )?cup|stick of butter)|([\d.\/]+|an?|one|two|three|half a) (tablespoons?|teaspoons?|tbsps?|tsps?) (?:in|to|into) (ml|millilit(?:re|er)s|teaspoons|tablespoons|cups?|grams)|(?:kitchen|cooking|spoon) (?:measures?|measurements?|conversions?)(?: chart)?)$/,
    examples: ['how many tablespoons in a cup', 'how many teaspoons in a tablespoon', '3 tablespoons in ml', 'kitchen measurements'],
    async run(m, k) {
      k0 = k; const ML = { cup: 240, tablespoon: 15, teaspoon: 5, tbsp: 15, tsp: 5, ml: 1, millilitre: 1, milliliter: 1, 'quarter cup': 60, 'half cup': 120, 'half a cup': 120, 'stick of butter': 118, gram: 1 };
      const base = u => { u = u.replace(/s$/, ''); return ML[u] ?? ML[u.replace(/s /, ' ')] };
      const chart = k.ui.table(['Measure', 'Teaspoons', 'Tablespoons', 'Millilitres'], [['1 teaspoon', 1, '⅓', 5], ['1 tablespoon', 3, 1, 15], ['¼ cup', 12, 4, 60], ['⅓ cup', 16, '5⅓', 80], ['½ cup', 24, 8, 120], ['1 cup', 48, 16, 240]]);
      let say, big = '', small = '';
      if (m[1]) { const per = base(m[1]), n = m[2] ? qty(m[2]) : 1, of = base(m[3]); const v = +(n * of / per).toFixed(2); big = v; small = m[1]; say = `There are ${v} ${m[1]} in ${n === 1 ? 'a' : n} ${m[3].replace(/s$/, '')}${n > 1 ? 's' : ''}.` }
      else if (m[4]) { const n = qty(m[4]), from = base(m[5]), to = base(m[6]); const v = +(n * from / to).toFixed(2); big = v; small = m[6]; say = `${m[4]} ${m[5]} is ${v} ${m[6]}${m[6] === 'grams' ? ' of water' : ''}.` }
      else say = 'Three teaspoons make a tablespoon, and sixteen tablespoons make a cup. The chart is on the display.';
      k.panel('KITCHEN MEASURES', CSS + k.ui.h('Kitchen measures', 'US cup 240 ml · tablespoon 15 ml · teaspoon 5 ml') + (big !== '' ? k.ui.big(big, small) : '') + chart + k.ui.note('An Australian tablespoon is 20 ml.') + k.ui.chips(['2 cups of flour in grams', 'gas mark 4']), 'food');
      return k.say(say);
    },
  },
  {
    id: 'fd_oven', name: 'Oven temperatures',
    desc: 'Gas mark, Celsius, fan and Fahrenheit oven conversions.',
    re: /^(?:(?:what is |what's |convert )?gas mark (\d|half|quarter|¼|½|1\/2|1\/4)(?: in (?:celsius|centigrade|fahrenheit|degrees|c|f|fan))?|(?:what is |what's |convert )?(\d{2,3})(?: ?degrees)?(?: ?(c|f|celsius|centigrade|fahrenheit))?(?: fan)? (?:in|to|as) gas(?: mark)?|(?:what gas mark is|which gas mark is) (\d{2,3})(?: ?degrees)?(?: ?(c|f|celsius|centigrade|fahrenheit))?|oven (?:temperatures?|temps?)(?: chart| conversions?| guide)?|gas mark (?:chart|conversions?|table))$/,
    examples: ['gas mark 4', 'gas mark 6 in celsius', '180 degrees in gas mark', 'oven temperature chart', 'what gas mark is 350 f'],
    async run(m, k) {
      k0 = k; let row = null;
      if (m[1]) { const g = { half: '½', quarter: '¼', '1/2': '½', '1/4': '¼' }[m[1]] || m[1]; row = GAS.find(r => r[0] === g) }
      const t = +(m[2] || m[4] || 0), u = (m[3] || m[5] || '').charAt(0);
      if (t) { const isF = u === 'f' || (!u && t > 260); row = GAS.reduce((b, r) => Math.abs((isF ? r[2] : r[1]) - t) < Math.abs((isF ? b[2] : b[1]) - t) ? r : b) }
      k.panel('OVEN TEMPERATURES', CSS + k.ui.h('Oven temperatures', 'Gas mark · conventional · fan · Fahrenheit') + (row ? k.ui.kv([['Gas mark', row[0]], ['Celsius', row[1] + '°C'], ['Fan', (row[1] - 20) + '°C'], ['Fahrenheit', row[2] + '°F'], ['Heat', row[3]]]) : '')
        + k.ui.table(['Gas', '°C', 'Fan °C', '°F', 'Description'], GAS.map(r => [r[0], r[1], r[1] - 20, r[2], r[3]])), 'food');
      if (!row) return k.say('The oven conversion chart is on the display. Gas mark 4 is 180 degrees, or 160 fan.');
      const gm = String(gasVal(row[0])).replace('0.5', 'a half').replace('0.25', 'a quarter');
      return k.say(`Gas mark ${gm} is ${row[1]} degrees Celsius, ${row[1] - 20} in a fan oven, or ${row[2]} Fahrenheit.`);
    },
  },
  {
    id: 'fd_wine', name: 'Wine pairing',
    desc: 'Which wine to serve with a dish.',
    re: /^(?:(?:what|which) wines? (?:goes?|pairs?|works?|should i (?:drink|serve|have|pair)) (?:well |best )?with (.+)|wine (?:pairings?|to serve|matches|match|recommendations?) (?:for|with) (.+)|(?:pair|match) (?:a )?wine (?:with|to) (.+)|(?:best )?wine (?:for|with) (.+))$/,
    examples: ['what wine goes with steak', 'wine pairing for salmon', 'which wine should i serve with lamb', 'wine with spaghetti carbonara'],
    async run(m, k) {
      k0 = k; const q = norm(m[1] || m[2] || m[3] || m[4]);
      const hit = PAIR.find(p => p[0].test(q));
      const [wines, why] = hit ? [hit[1], hit[2]] : [['Champagne', 'dry rosé', 'Pinot Noir'], 'When in doubt, bubbles or a light red flatter almost anything.'];
      k.panel('WINE · ' + q, CSS + k.ui.h('Wine for ' + q, why) + k.ui.list(wines.map((w, i) => ({ title: w, sub: i ? 'Also excellent' : 'First choice', meta: '#' + (i + 1) })))
        + k.ui.note('Rule of thumb: match the weight of the wine to the weight of the dish, and the sauce matters more than the meat.') + k.ui.chips(['what wine goes with cheese', 'what wine goes with curry', 'random cocktail']), 'food');
      return k.say(`With ${q}, I'd pour a ${wines[0]}, or failing that a ${wines[1]}. ${why}`);
    },
  },
  {
    id: 'fd_caffeine', name: 'Caffeine content',
    desc: 'How much caffeine is in coffee, tea, colas and energy drinks.',
    re: /^(?:how much caffeine (?:is )?(?:in|does) (.+?)(?: have| contain)?|caffeine (?:in|content of|content in) (.+)|(?:caffeine|coffee) (?:chart|comparison)|does (.+?) have caffeine)$/,
    examples: ['how much caffeine in an espresso', 'caffeine in green tea', 'does coca cola have caffeine', 'caffeine chart'],
    async run(m, k) {
      k0 = k; const q = norm(m[1] || m[2] || m[3] || '');
      const hit = q ? find(CAFF, q) : null;
      const rows = Object.entries(CAFF).filter(([n]) => ['espresso', 'coffee', 'latte', 'flat white', 'cold brew', 'black tea', 'green tea', 'matcha', 'coca cola', 'red bull', 'monster', 'decaf'].includes(n) || (hit && n === hit[0]));
      k.panel('CAFFEINE' + (hit ? ' · ' + hit[0] : ''), CSS + k.ui.h(hit ? k.cap(hit[0]) : 'Caffeine compared', hit ? hit[1][1] : 'Milligrams per typical serving') + (hit ? k.ui.gauge(hit[1][0], 400, 'mg of 400 mg daily') + k.ui.big(hit[1][0], 'mg caffeine') : '')
        + k.ui.bars(rows.sort((a, b) => b[1][0] - a[1][0]).map(([n, v]) => ({ label: k.cap(n), value: v[0], show: v[0] + ' mg' }))) + k.ui.note('Healthy adults are advised to stay under 400 mg a day; 200 mg when pregnant.'), 'food');
      if (!hit) return k.say(q ? `I don't have caffeine figures for ${q}, I'm afraid, but the comparison is on the display.` : 'Filter coffee has about 95 milligrams a cup, black tea about 47. The full comparison is on the display.');
      if (!hit[1][0]) return k.say(`${sc(hit[0])} is caffeine free.`);
      return k.say(`${sc(hit[0])} has about ${hit[1][0]} milligrams of caffeine in ${hit[1][1]}.`);
    },
  },
  {
    id: 'fd_facts', name: 'Coffee and tea facts',
    desc: 'A random fact about coffee or tea.',
    re: /^(?:(?:tell me |give me |share )?(?:an? |some |another |a random |a fun |an interesting )?(?:fun |interesting |random )?(coffee|tea) (?:facts?|trivia)|(?:tell me )?something (?:interesting |fun )?about (coffee|tea))$/,
    examples: ['coffee facts', 'tell me a tea fact', 'something interesting about coffee'],
    async run(m, k) {
      k0 = k; const t = m[1] || m[2], f = k.pick(FACTS[t]);
      k.panel(t.toUpperCase() + ' FACT', CSS + k.ui.h(k.cap(t) + ' fact') + k.ui.quote(f) + k.ui.chips([`another ${t} fact`, t === 'tea' ? 'how do i brew green tea' : 'how to make cold brew coffee', `how much caffeine in ${t === 'tea' ? 'black tea' : 'espresso'}`]), 'food');
      return k.say(f);
    },
  },
  {
    id: 'fd_substitute', name: 'Ingredient substitutes',
    desc: 'What to use instead of a missing ingredient.',
    re: /^(?:what (?:can|could|should) i (?:use|substitute) (?:instead of|in place of|for|as a substitute for) (.+?)|(?:a |good |best )?(?:substitutes?|replacements?|alternatives?|swaps?) (?:for|to) (.+?)|(?:i(?:'ve| have)? (?:run out of|no)|out of) (.+?)(?: what (?:can|do) i use)?|what can i replace (.+?) with)(?: in (?:baking|cooking|a recipe|a cake))?$/,
    examples: ['substitute for buttermilk', 'what can i use instead of eggs', "i've run out of brown sugar", 'what can i replace butter with'],
    async run(m, k) {
      k0 = k; const q = norm(m[1] || m[2] || m[3] || m[4]);
      const hit = find(SUBS, q);
      if (!hit) return k.say(`I'm afraid I don't know a good swap for ${q}. Try buttermilk, eggs or butter, for instance.`);
      const [n, alts] = hit;
      k.panel('SUBSTITUTE · ' + n, CSS + `<div style="display:flex;gap:14px;align-items:center"><img src="${k.esc(mealThumb(k.cap(n)))}" alt="" style="width:80px;height:80px;object-fit:contain">${k.ui.h('Instead of ' + n, 'Kitchen swaps')}</div>`
        + k.ui.list(alts.map((a, i) => ({ title: a, sub: i ? 'Alternative' : 'Best swap', meta: '#' + (i + 1) }))), 'food');
      return k.say(`Instead of ${n}, try ${alts[0].charAt(0).toLowerCase() + alts[0].slice(1)}.`);
    },
  },
];

function listPanel(k, x, thumb, run) {
  k.panel('SHOPPING LIST · ' + x.name, CSS + `<div style="display:flex;gap:14px;align-items:center">${x.img ? `<img src="${k.esc(x.img)}/small" alt="" style="width:90px;height:90px;object-fit:cover;border:1px solid var(--c)">` : ''}${k.ui.h('Shopping list', x.name + ' · ' + x.ings.length + ' items · tick as you shop')}</div>`
    + `<div class="fd-check">${x.ings.map((i, n) => `<label ${dl(n)}><input type="checkbox"><img src="${k.esc(thumb(i.name))}" alt="" loading="lazy"><b>${k.esc(i.name)}</b>${i.measure ? `<span>${k.esc(i.measure)}</span>` : ''}</label>`).join('')}</div>`
    + k.ui.chips([run + x.name.toLowerCase(), 'what should i eat tonight']), 'list');
  return k.say(`You'll need ${x.ings.length} items for ${x.name}, starting with ${x.ings.slice(0, 3).map(i => i.name.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' and $1')}. The list is on the display.`);
}

// Order matters: the first matching skill wins, so specific phrasings go before broad ones.
const ORDER = ['fd_random_cocktail', 'fd_cocktail', 'fd_tea_brew', 'fd_egg', 'fd_roast', 'fd_cook_time', 'fd_random_meal', 'fd_shopping', 'fd_by_ingredient', 'fd_category', 'fd_cuisine', 'fd_recipe', 'fd_cocktails_with', 'fd_mocktail', 'fd_barcode', 'fd_nutriscore', 'fd_product', 'fd_food_search', 'fd_calories', 'fd_nutrient', 'fd_spoons', 'fd_convert', 'fd_oven', 'fd_wine', 'fd_caffeine', 'fd_facts', 'fd_substitute'];
skills.sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));

export default skills;
