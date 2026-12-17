// Personal tracker: log any metric and see its trend. "I weigh 82.4 kilos", "log a 5k run", "I drank 2 litres of
// water", "how's my weight going", "how many runs this month", "set my goal to 78". Kept in kv ('tracker'):
// { entries: [{ id, metric, value, unit, note, date, at }], goals: { metric: { target, start, set } } }.
// Metric names are normalised (lowercase, singular, synonyms), units converted to one per metric (kg, L, km, h).
// "Level" metrics (weight, mood, sleep) trend by value; "count" metrics (water, steps, runs, coffees) add up per day.
import { registerTools } from '../tools.js';
import { kv } from '../memory.js';
import { tzFor, localTz } from '../here.js';

const KEY = 'tracker', DAY = 86400e3;

// canonical metric -> { unit, kind, label, re (synonyms) }
const METRICS = {
  weight: { unit: 'kg', kind: 'level', re: /^(weight|weigh|weighed|kg|kgs|kilo|kilos|kilogram|body ?weight|bodyweight|mass|scale|scales)$/ },
  water: { unit: 'L', kind: 'sum', re: /^(water|hydration|drinking water|litres? of water|liters? of water)$/ },
  step: { unit: 'steps', kind: 'sum', re: /^(steps?|step count|walking steps)$/ },
  sleep: { unit: 'h', kind: 'level', re: /^(sleep|slept|sleep hours?|hours? (of )?sleep|hours? slept)$/ },
  run: { unit: 'km', kind: 'sum', re: /^(runs?|running|jog|jogs|jogging|5k|10k|km run|run distance)$/ },
  gym: { unit: 'sessions', kind: 'sum', re: /^(gym|gym sessions?|workouts?|lifting|weights session|training|training sessions?|sessions?)$/ },
  cigarette: { unit: 'cigarettes', kind: 'sum', re: /^(cigarettes?|cigs?|smokes?|smoking|fags?)$/ },
  coffee: { unit: 'cups', kind: 'sum', re: /^(coffees?|espressos?|lattes?|flat whites?|americanos?|caffeine|cups? of coffee)$/ },
  mood: { unit: '/10', kind: 'level', re: /^(mood|feeling|happiness|how i feel)$/ },
  alcohol: { unit: 'drinks', kind: 'sum', re: /^(alcohol|drinks?|beers?|pints?|wine|booze|units?)$/ },
  'body fat': { unit: '%', kind: 'level', re: /^(body ?fat|bf|fat percentage)$/ },
  'resting heart rate': { unit: 'bpm', kind: 'level', re: /^(resting heart rate|rhr|heart rate|pulse)$/ },
  walk: { unit: 'km', kind: 'sum', re: /^(walks?|walking|hike|hikes|hiking)$/ },
  cycle: { unit: 'km', kind: 'sum', re: /^(cycle|cycles|cycling|bike|bike ride|rides?)$/ },
  swim: { unit: 'km', kind: 'sum', re: /^(swims?|swimming)$/ },
  meditation: { unit: 'min', kind: 'sum', re: /^(meditation|meditate|meditated|meditating)$/ },
  calorie: { unit: 'kcal', kind: 'sum', re: /^(calories?|kcal|cals?)$/ },
};
const singular = w => w.replace(/ies$/, 'y').replace(/(ss|ch|sh|x)es$/, '$1').replace(/([^s])s$/, '$1');

/** Canonical metric name: lowercase, singular, synonyms folded. */
export function normMetric(m) {
  let s = String(m || '').toLowerCase().replace(/[^a-z0-9% ]+/g, ' ').replace(/\s+/g, ' ').trim(), p;
  do { p = s; s = s.replace(/^(i|ive|i ve|i have|i had|had|did|my|the|a|an|number of|how many|total|log|logged)\s+/, '') } while (s !== p);
  if (!s) return '';
  for (const [k, v] of Object.entries(METRICS)) if (v.re.test(s) || k === s) return k;
  const sing = s.split(' ').map(singular).join(' ');
  for (const [k, v] of Object.entries(METRICS)) if (v.re.test(sing) || k === sing) return k;
  return sing;
}
const meta = metric => METRICS[metric] || null;

// Convert a spoken unit to the metric's canonical unit.
function convert(metric, value, unit) {
  const u = String(unit || '').toLowerCase().trim(), v = +value;
  const base = meta(metric)?.unit;
  if (base === 'kg') { if (/^(lb|lbs|pound|pounds)$/.test(u)) return [v * 0.45359237, 'kg']; if (/^(st|stone|stones)$/.test(u)) return [v * 6.35029318, 'kg'] }
  if (base === 'L') { if (/^(ml|millilitres?|milliliters?)$/.test(u)) return [v / 1000, 'L']; if (/^(glass|glasses)$/.test(u)) return [v * 0.25, 'L']; if (/^(bottles?)$/.test(u)) return [v * 0.5, 'L']; if (/^(cups?)$/.test(u)) return [v * 0.25, 'L'] }
  if (base === 'km') { if (/^(mi|mile|miles)$/.test(u)) return [v * 1.609344, 'km']; if (/^(m|metres?|meters?)$/.test(u) && v > 50) return [v / 1000, 'km'] }
  if (base === 'h') { if (/^(min|mins|minutes?)$/.test(u)) return [v / 60, 'h'] }
  if (base === 'min') { if (/^(h|hr|hrs|hours?)$/.test(u)) return [v * 60, 'min'] }
  return [v, base || u || ''];
}

const r2 = n => Math.round(n * 100) / 100;
const dayOf = (tz, t = Date.now()) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(t).map(x => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}` };
const ms = d => Date.parse(d + 'T00:00:00Z');
const iso = t => new Date(t).toISOString().slice(0, 10);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const db = () => { const d = kv.get(KEY) || {}; return { entries: d.entries || [], goals: d.goals || {}, units: d.units || {} } };
const save = d => kv.set(KEY, d);
const kindOf = (metric, unit) => meta(metric)?.kind || (/^(kg|%|bpm|\/10|h|cm|mmhg|mmol)$/i.test(unit || '') ? 'level' : 'sum');
const unitOf = (d, metric) => meta(metric)?.unit || d.units[metric] || '';
const label = m => m.replace(/^\w/, c => c.toUpperCase());

// Fit a number for speech.
const num = (v, unit) => { const a = Math.abs(v); const s = a >= 1000 ? Math.round(v).toLocaleString('en-GB') : a >= 100 ? String(Math.round(v)) : String(r2(v)).replace(/\.0+$/, ''); return s };
const UNIT_SAY = { kg: ['kilo', 'kilos'], L: ['litre', 'litres'], km: ['k', 'k'], h: ['hour', 'hours'], min: ['minute', 'minutes'], '%': ['percent', 'percent'], '/10': ['out of 10', 'out of 10'], bpm: ['bpm', 'bpm'], kcal: ['calories', 'calories'] };
const NOUN = { cups: ['coffee', 'coffees'], cigarettes: ['cigarette', 'cigarettes'], sessions: ['session', 'sessions'], drinks: ['drink', 'drinks'] };
const withUnit = (v, unit) => { const w = UNIT_SAY[unit] || NOUN[unit]; const n = num(v, unit); if (unit === 'km') return n + 'k'; return w ? `${n} ${w[+v === 1 ? 0 : 1]}` : unit ? `${n} ${+v === 1 ? unit.replace(/s$/, '') : unit}` : n };

/* ---------- period maths ---------- */
function span(period, kind, today) {
  const T = new Date(ms(today)), y = T.getUTCFullYear(), mo = T.getUTCMonth();
  // Count metrics follow calendar periods ("runs this month"); level metrics a rolling window (trend).
  if (period === 'week') return kind === 'sum' ? { from: iso(ms(today) - ((T.getUTCDay() + 6) % 7) * DAY), to: iso(ms(today) + (6 - (T.getUTCDay() + 6) % 7) * DAY), step: 'day', name: 'this week' } : { from: iso(ms(today) - 6 * DAY), to: today, step: 'day', name: 'the last week' };
  if (period === 'month') return kind === 'sum' ? { from: iso(Date.UTC(y, mo, 1)), to: iso(Date.UTC(y, mo + 1, 0)), step: 'day', name: 'this month' } : { from: iso(ms(today) - 29 * DAY), to: today, step: 'day', name: 'the last month' };
  if (period === 'year') return kind === 'sum' ? { from: `${y}-01-01`, to: `${y}-12-31`, step: 'month', name: 'this year' } : { from: iso(Date.UTC(y - 1, mo + 1, 1)), to: today, step: 'month', name: 'the last year' };
  return { from: null, to: today, step: null, name: 'all time' };
}
function buckets(list, kind, w) {
  const from = w.from || list[0]?.date || w.to;
  const step = w.step || (ms(w.to) - ms(from) <= 92 * DAY ? 'day' : ms(w.to) - ms(from) <= 2 * 366 * DAY ? 'month' : 'month');
  const keys = [];
  if (step === 'day') for (let t = ms(from); t <= ms(w.to); t += DAY) keys.push(iso(t));
  else { const a = new Date(ms(from)); for (let y = a.getUTCFullYear(), m = a.getUTCMonth(); iso(Date.UTC(y, m, 1)) <= w.to; m++) { if (m > 11) { m = 0; y++ } keys.push(iso(Date.UTC(y, m, 1)).slice(0, 7)) } }
  const by = new Map(keys.map(k => [k, []]));
  for (const e of list) { const k = step === 'day' ? e.date : e.date.slice(0, 7); if (by.has(k)) by.get(k).push(e.value) }
  return { step, series: keys.map(k => { const v = by.get(k); return { d: k, v: v.length ? r2(kind === 'sum' ? v.reduce((s, x) => s + x, 0) : v.reduce((s, x) => s + x, 0) / v.length) : kind === 'sum' && k <= w.to.slice(0, k.length) ? 0 : null, n: v.length } }) };
}
// Consecutive days with an entry, ending today (or yesterday if nothing yet today).
function streak(list, today) {
  const days = new Set(list.map(e => e.date)); let t = ms(today); if (!days.has(iso(t))) t -= DAY; let n = 0;
  while (days.has(iso(t))) { n++; t -= DAY }
  return n;
}

/* ---------- tools ---------- */
export async function logMetric(input = {}, { tz } = {}) {
  tz = tz || localTz();
  const metric = normMetric(input.metric); if (!metric) return { error: 'I need to know what to log (weight, water, steps, a run...).' };
  let value = input.value == null || input.value === '' ? (kindOf(metric) === 'sum' && !/^(km|L|kg)$/.test(meta(metric)?.unit || '') ? 1 : NaN) : +String(input.value).replace(/[^0-9.\-]/g, '');
  if (!isFinite(value)) return { error: `I need a number for ${metric}.` };
  const d = db();
  let unit; [value, unit] = convert(metric, value, input.unit || d.units[metric]); value = r2(value);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(input.date || '')) ? input.date : dayOf(tz);
  const e = { id: Math.random().toString(36).slice(2, 9), metric, value, unit, ...(input.note ? { note: String(input.note).slice(0, 120) } : {}), date, at: Date.now() };
  d.entries.push(e); if (!meta(metric) && unit) d.units[metric] = unit; save(d);
  const out = await show({ metric, period: 'month' }, { tz });
  const s = out.stats; let say;
  if (s.kind === 'level') {
    const dl = s.delta_last;
    say = `Logged ${withUnit(value, unit)}${dl ? `, ${dl < 0 ? 'down' : 'up'} ${withUnit(Math.abs(dl), unit)} since last time` : ''}.`;
    if (s.goal) say += s.goal.left ? ` ${withUnit(Math.abs(s.goal.left), unit)} to go to ${num(s.goal.target)}.` : ' Goal hit.';
  } else {
    const today = s.series.find(x => x.d === date);
    const what = metric === 'run' || metric === 'gym' ? `That's ${s.count} ${metric === 'run' ? 'run' : 'session'}${s.count === 1 ? '' : 's'} this month${metric === 'run' ? `, ${withUnit(s.total, 'km')} in total` : ''}.`
      : today && today.n > 1 ? `That's ${withUnit(today.v, unit)} today.` : '';
    say = `Logged ${metric === 'run' ? `a ${withUnit(value, unit)} run` : withUnit(value, unit) + (meta(metric) || unit ? '' : ' ' + metric)}. ${what}${s.streak > 2 ? ` ${s.streak} days in a row.` : ''}`.trim();
  }
  return { logged: { metric, value, unit, date }, say, show: out.show };
}

export async function show({ metric = '', period = 'month' } = {}, { tz } = {}) {
  tz = tz || localTz(); const today = dayOf(tz);
  const d = db(); period = ['week', 'month', 'year', 'all'].includes(period) ? period : 'month';
  metric = normMetric(metric);
  if (!metric || metric === 'all' || metric === 'everything' || metric === 'overview') return overview(d, today);
  const list = d.entries.filter(e => e.metric === metric).sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at);
  if (!list.length) return { error: `Nothing logged for ${metric} yet.${d.entries.length ? ' Tracking: ' + [...new Set(d.entries.map(e => e.metric))].join(', ') + '.' : ''}` };
  const unit = unitOf(d, metric), kind = kindOf(metric, unit), w = span(period, kind, today);
  const inWin = list.filter(e => (!w.from || e.date >= w.from) && e.date <= w.to);
  const { step, series } = buckets(inWin.length ? inWin : list.slice(-1), kind, w.from ? w : { ...w, from: list[0].date });
  const latest = list.at(-1), prev = list.at(-2), first = list[0];
  const goalRaw = d.goals[metric];
  const stats = { metric, label: label(metric), unit, kind, period, period_name: w.name, step, series, today, latest: { value: latest.value, date: latest.date }, count: inWin.length, entries_total: list.length };
  if (kind === 'level') {
    stats.prev = prev ? { value: prev.value, date: prev.date } : null; stats.start = { value: first.value, date: first.date };
    stats.delta_last = prev ? r2(latest.value - prev.value) : 0; stats.delta_start = r2(latest.value - first.value);
    const vs = inWin.map(e => e.value); stats.avg = vs.length ? r2(vs.reduce((s, x) => s + x, 0) / vs.length) : null;
    stats.min = vs.length ? Math.min(...vs) : null; stats.max = vs.length ? Math.max(...vs) : null;
  } else {
    stats.total = r2(inWin.reduce((s, e) => s + e.value, 0));
    const active = series.filter(x => x.v); stats.avg = active.length ? r2(stats.total / active.length) : 0;
    stats.streak = streak(list, today);
    const todayB = series.find(x => x.d === today); stats.today_value = todayB ? todayB.v : null;
  }
  if (goalRaw) {
    const ref = kind === 'level' ? latest.value : stats.avg;
    const down = goalRaw.target < (goalRaw.start ?? ref);
    const left = r2(goalRaw.target - ref);
    const moving = kind === 'level' ? (stats.delta_last === 0 ? null : (stats.delta_last < 0) === down) : null;
    const hit = kind === 'level' ? (down ? ref <= goalRaw.target : ref >= goalRaw.target) : (down ? ref <= goalRaw.target : ref >= goalRaw.target);
    stats.goal = { target: goalRaw.target, start: goalRaw.start ?? null, direction: down ? 'down' : 'up', left: hit ? 0 : left, toward: moving, hit, progress: kind === 'sum' && !down ? Math.max(0, Math.min(1, ref / (goalRaw.target || 1))) : goalRaw.start != null && goalRaw.start !== goalRaw.target ? Math.max(0, Math.min(1, (goalRaw.start - ref) / (goalRaw.start - goalRaw.target))) : hit ? 1 : null };
  }
  const say = sayShow(stats);
  return { say, stats, show: { tool: 'show_panel', input: { type: 'tracker', id: 'tracker', title: `${stats.label} · ${w.name}`, mode: 'metric', metrics: null, prev: null, start: null, delta_last: null, delta_start: null, total: null, streak: 0, today_value: null, goal: null, min: null, max: null, ...stats } } };
}

function sayShow(s) {
  const u = s.unit;
  if (s.kind === 'level') {
    let t = `${s.label} is ${withUnit(s.latest.value, u)}`;
    if (s.delta_start && s.entries_total > 1) t += `, ${s.delta_start < 0 ? 'down' : 'up'} ${withUnit(Math.abs(s.delta_start), u)} since you started`;
    if (s.delta_last) t += ` and ${s.delta_last < 0 ? 'down' : 'up'} ${withUnit(Math.abs(s.delta_last), u)} on last time`;
    t += '.';
    if (s.goal) t += s.goal.hit ? ` You've hit your goal of ${num(s.goal.target)}.` : ` ${withUnit(Math.abs(s.goal.left), u)} to go to ${num(s.goal.target)}.`;
    return t;
  }
  if (s.metric === 'run' || s.metric === 'gym' || s.metric === 'walk' || s.metric === 'cycle' || s.metric === 'swim') {
    const noun = { run: 'run', gym: 'gym session', walk: 'walk', cycle: 'ride', swim: 'swim' }[s.metric];
    return `${s.count || 'No'} ${noun}${s.count === 1 ? '' : 's'} ${s.period_name}${s.unit === 'km' && s.total ? `, ${withUnit(s.total, 'km')} in total` : ''}.${s.streak > 2 ? ` ${s.streak} days in a row.` : ''}`;
  }
  const perDay = s.step === 'day' ? `, about ${withUnit(s.avg, u)} a day when you log it` : '';
  return `${withUnit(s.total, u)}${meta(s.metric) || u ? '' : ' ' + s.metric} ${s.period_name}${perDay}.${s.streak > 2 ? ` ${s.streak} days in a row.` : ''}${s.goal ? s.goal.hit ? ' On target.' : ` Target ${num(s.goal.target)} a day.` : ''}`;
}

function overview(d, today) {
  const by = new Map(); for (const e of d.entries) { if (!by.has(e.metric)) by.set(e.metric, []); by.get(e.metric).push(e) }
  if (!by.size) return { error: 'Nothing tracked yet. He can say things like "I weigh 82 kilos" or "log a 5k run".' };
  const metrics = [...by.entries()].map(([m, list]) => {
    list.sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at);
    const unit = unitOf(d, m), kind = kindOf(m, unit), { series } = buckets(list, kind, { from: iso(ms(today) - 29 * DAY), to: today, step: 'day' });
    const latest = list.at(-1), prev = list.at(-2);
    const lastDay = kind === 'sum' ? r2(list.filter(e => e.date === latest.date).reduce((s, e) => s + e.value, 0)) : latest.value;
    return { metric: m, label: label(m), unit, kind, latest: lastDay, date: latest.date, delta: kind === 'level' && prev ? r2(latest.value - prev.value) : null,
      total_30: kind === 'sum' ? r2(series.reduce((s, x) => s + (x.v || 0), 0)) : null, spark: series.map(x => x.v), streak: kind === 'sum' ? streak(list, today) : 0, goal: d.goals[m]?.target ?? null, last_at: latest.at };
  }).sort((a, b) => b.last_at - a.last_at);
  const say = `You're tracking ${metrics.length === 1 ? metrics[0].metric : metrics.slice(0, -1).map(x => x.metric).join(', ') + ' and ' + metrics.at(-1).metric}. ${metrics[0].kind === 'level' ? `Latest ${metrics[0].metric} ${withUnit(metrics[0].latest, metrics[0].unit)}.` : ''}`.trim();
  return { say, metrics: metrics.map(({ spark, ...x }) => x), show: { tool: 'show_panel', input: { type: 'tracker', id: 'tracker', title: 'Tracking', mode: 'overview', metric: '', today, metrics } } };
}

export async function setGoal({ metric, target } = {}, { tz } = {}) {
  metric = normMetric(metric); const t = +String(target ?? '').replace(/[^0-9.\-]/g, '');
  if (!metric) return { error: 'Which metric is the goal for?' };
  if (!isFinite(t) || String(target ?? '') === '') return { error: 'I need a target number.' };
  const d = db(); const list = d.entries.filter(e => e.metric === metric);
  const unit = unitOf(d, metric); const [val] = convert(metric, t, unit);
  const kind = kindOf(metric, unit);
  let start = null;
  if (list.length) { if (kind === 'level') start = list.sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at).at(-1).value; else { const days = new Map(); for (const e of list.slice(-60)) days.set(e.date, (days.get(e.date) || 0) + e.value); start = r2([...days.values()].reduce((s, x) => s + x, 0) / days.size) } }
  d.goals[metric] = { target: r2(val), start, set: Date.now() }; save(d);
  if (!list.length) return { saved: true, say: `Goal set: ${metric} ${withUnit(val, unit)}. Log your first one and I'll track it.` };
  const out = await show({ metric, period: 'month' }, { tz });
  const g = out.stats.goal;
  return { saved: true, say: `Goal set: ${withUnit(val, unit)}${kind === 'sum' ? ' a day' : ''}.${g && !g.hit && kind === 'level' ? ` That's ${withUnit(Math.abs(g.left), unit)} to go.` : g?.hit ? ' You are already there.' : ''}`, show: out.show };
}

const safe = fn => async (input, ctx) => { try { const r = await fn(input || {}, { tz: tzFor(ctx) }); if (r && r.stats) { const { series, ...rest } = r.stats; r.stats = rest } return r } catch (e) { return { error: 'Tracker failed: ' + e.message } } };

registerTools([
  {
    name: 'track_log',
    description: 'Log a personal metric: "I weigh 82.4 kilos", "log a 5k run", "I drank 2 litres of water", "slept 7 hours", "had 3 coffees", "gym done". date YYYY-MM-DD only if not today.',
    input_schema: { type: 'object', properties: { metric: { type: 'string', description: 'e.g. weight, water, steps, sleep, run, gym, coffee, mood' }, value: { type: 'number' }, unit: { type: 'string', description: 'e.g. kg, lb, L, ml, km, miles, h' }, note: { type: 'string' }, date: { type: 'string' } }, required: ['metric'] },
    run: safe(logMetric),
  },
  {
    name: 'track_show',
    description: 'Show a tracked metric\'s trend: "how\'s my weight going", "how many runs this month", "my sleep this week". No metric = overview of everything tracked.',
    input_schema: { type: 'object', properties: { metric: { type: 'string' }, period: { type: 'string', enum: ['week', 'month', 'year', 'all'] } } },
    run: safe(show),
  },
  {
    name: 'track_goal',
    description: 'Set a goal for a tracked metric: "my goal weight is 78", "aim for 10,000 steps", "2 litres of water a day".',
    input_schema: { type: 'object', properties: { metric: { type: 'string' }, target: { type: 'number' } }, required: ['metric', 'target'] },
    run: safe(setGoal),
  },
]);

const okTz = tz => { try { if (!tz) return ''; new Intl.DateTimeFormat('en-GB', { timeZone: tz }); return tz } catch { return '' } };
// Voice follow-ups from the open panel: "this month", "this year", "set my goal to 78".
export function mount(app, auth) {
  app.post('/api/everyday/tracker', auth, async (req, res) => {
    const b = req.body || {}, ctx = { tz: okTz(b.tz) || localTz() };
    try { res.json(b.op === 'goal' ? await setGoal(b, ctx) : b.op === 'log' ? await logMetric(b, ctx) : await show(b, ctx)) } catch (e) { res.status(500).json({ error: e.message }) }
  });
}
