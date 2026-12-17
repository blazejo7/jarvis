// Server-side tools, usable on every channel (web, phone, Telegram), whichever model answers.
// Plug-in style: other modules add tools with registerTools([...]).
// A tool with sideEffect: true is held for your approval before it runs.
import { remember, forget, kv } from './memory.js';
import { council } from './providers.js';
import { searchKnowledge, addKnowledge } from './knowledge.js';
import { sendToDesktop, RISKY, ACTIONS, desktopInfo } from './desktop.js';
import { requestApproval } from './approvals.js';
import { logAction } from './actions.js';
import { localTz, localCity, nearOf } from './here.js';

const obj = (props, req = Object.keys(props)) => ({ type: 'object', properties: props, required: req, additionalProperties: false });
const str = { type: 'string' }, num = { type: 'number' };
const getJSON = async (url, ms = 8000) => { const r = await fetch(url, { signal: AbortSignal.timeout(ms), headers: { 'user-agent': 'Jarvis/1.0' } }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json() };
const TZ = () => localTz();

const registry = new Map();
export function registerTools(list) { for (const t of list) registry.set(t.name, t) }
// Tool shape: { name, description, input_schema, sideEffect?: bool | fn(input), summary?: fn(input) -> string,
//   preview?: async fn(input, ctx) -> { summary, details }, enabled?: fn() -> bool, strict?: bool, run(input, ctx) }
export const serverTools = () => [...registry.values()].filter(t => !t.enabled || (typeof t.enabled === 'function' ? t.enabled() : t.enabled));
export const registeredTools = serverTools;
export const getTool = name => registry.get(name);
export const hasTool = name => registry.has(name);
// No strict mode for registered tools: the API allows at most 20 strict tools (and 24 optional parameters) per
// request, and with ~40 registered tools every Claude call was rejected ("my brain link failed").
// Only the handful of display tools in brain.js stay strict.
export const toolDefs = list => list.map(({ name, description, input_schema }) => ({ name, description, input_schema }));
export const toolSchemas = () => toolDefs(serverTools());
export const isSideEffect = (t, input) => (typeof t.sideEffect === 'function' ? !!t.sideEffect(input) : !!t.sideEffect);

/** Run a registered tool. Side effects never run here: they become a pending approval with a code-written read-back. */
export async function runRegistered(name, input, ctx = {}) {
  const t = registry.get(name);
  if (!t) return { error: 'unknown tool ' + name };
  if (isSideEffect(t, input)) {
    const preview = t.preview ? await t.preview(input, ctx) : { summary: t.summary?.(input) || `run ${name.replace(/_/g, ' ')} with ${JSON.stringify(input).slice(0, 200)}` };
    return requestApproval({
      sessionId: ctx.sessionId, channel: ctx.channel, tool: name, summary: preview.summary, details: preview.details ?? input,
      run: async () => { const result = await t.run(input, ctx); logAction({ channel: ctx.channel, tool: name, args: input, result }); return result },
    });
  }
  let out;
  try { out = await t.run(input, ctx) } catch (e) { out = { error: String(e.message || e) } }
  logAction({ channel: ctx.channel, tool: name, args: input, result: out });
  return out;
}

const WMO = { 0: 'clear sky', 1: 'mainly clear', 2: 'partly cloudy', 3: 'overcast', 45: 'fog', 48: 'fog', 51: 'light drizzle', 53: 'drizzle', 55: 'heavy drizzle', 61: 'light rain', 63: 'rain', 65: 'heavy rain', 71: 'light snow', 73: 'snow', 75: 'heavy snow', 80: 'rain showers', 81: 'rain showers', 82: 'violent showers', 95: 'thunderstorm', 96: 'thunderstorm with hail', 99: 'thunderstorm with hail' };

// Weather for a named place, or for where the user is (empty place / "here"): the device's live position first,
// then the last reported one, then HOME_CITY. Never a fixed default city, and never a thrown error: the brain
// reads { error } out loud, so it is one short human sentence.
const HERE_WORDS = /^(|here|my location|current location|where i am|near me|nearby|outside|local|my area)$/i;
async function placeFor(place) {
  const g = await getJSON('https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name=' + encodeURIComponent(place), 6000).catch(() => null);
  const p = g?.results?.[0];
  if (p) return { lat: p.latitude, lon: p.longitude, name: `${p.name}, ${p.country || ''}`.replace(/, $/, '') };
  // Open-Meteo only knows town names ("Old City, Chiang Mai" or a street finds nothing); Photon knows the rest.
  const f = (await getJSON(`https://photon.komoot.io/api/?limit=1&lang=en&q=${encodeURIComponent(place)}`, 6000).catch(() => null))?.features?.[0];
  return f ? { lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], name: [f.properties.name, f.properties.city, f.properties.country].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(', ') } : null;
}
export async function getWeather(place, where = {}) {
  place = String(place || '').trim();
  let at = null;
  if (HERE_WORDS.test(place)) {
    const n = nearOf({ where });
    if (n) at = { ...n, name: where?.city || localCity() || 'your location' };
    else if (localCity()) place = localCity();
    else return { error: "I don't know where you are yet. Which city should I check?" };
  }
  if (!at) { at = await placeFor(place); if (!at) return { error: `I couldn't find ${place} on the map.` } }
  let w;
  try { w = await getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${at.lat}&longitude=${at.lon}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,relative_humidity_2m&daily=temperature_2m_max,temperature_2m_min,weather_code,precipitation_probability_max&forecast_days=3&timezone=auto`) }
  catch (e) { return { error: /timeout|abort/i.test(e.name + e.message) ? 'The weather service did not answer in time.' : 'The weather service is not answering right now.' } }
  if (!w?.current || !w?.daily?.time) return { error: 'The weather service sent nothing back.' };
  return {
    place: at.name,
    now: { temp_c: w.current.temperature_2m, feels_c: w.current.apparent_temperature, sky: WMO[w.current.weather_code] || '', wind_kmh: w.current.wind_speed_10m, humidity: w.current.relative_humidity_2m },
    next_days: w.daily.time.map((d, i) => ({ day: d, max_c: w.daily.temperature_2m_max[i], min_c: w.daily.temperature_2m_min[i], sky: WMO[w.daily.weather_code[i]] || '', rain_pct: w.daily.precipitation_probability_max[i] })),
  };
}

export async function webSearch(query) {
  const [ddg, wiki] = await Promise.allSettled([
    getJSON('https://api.duckduckgo.com/?format=json&no_html=1&skip_disambig=1&q=' + encodeURIComponent(query)),
    getJSON('https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrlimit=3&prop=extracts&exintro=1&explaintext=1&exsentences=3&gsrsearch=' + encodeURIComponent(query)),
  ]);
  const out = [];
  const d = ddg.value;
  if (d?.AbstractText) out.push({ source: d.AbstractSource || 'DuckDuckGo', title: d.Heading, text: d.AbstractText, url: d.AbstractURL });
  if (d?.Answer) out.push({ source: 'DuckDuckGo', text: String(d.Answer) });
  for (const p of Object.values(wiki.value?.query?.pages || {}).sort((a, b) => a.index - b.index)) out.push({ source: 'Wikipedia', title: p.title, text: p.extract });
  return out.length ? out.slice(0, 4) : { note: 'No results. This search covers encyclopedic facts, not breaking news.' };
}

// Reminders: Jarvis pings you on Telegram (or calls you) when they're due.
let notifier = async () => false;
export const setNotifier = fn => { notifier = fn };
export function startReminders() {
  setInterval(async () => {
    const list = kv.get('reminders') || [];
    const due = list.filter(r => r.due <= Date.now());
    if (!due.length) return;
    kv.set('reminders', list.filter(r => r.due > Date.now()));
    for (const r of due) { try { await notifier(`Reminder: ${r.text}`) } catch (e) { console.error('reminder failed', e.message) } }
  }, 15000);
}

registerTools([
  { name: 'remember', description: 'Save a short lasting fact about the user (preferences, people, places, routines) so you know it next time.', input_schema: obj({ fact: str }), run: i => ({ saved: true, total: remember(i.fact) }) },
  { name: 'forget', description: 'Delete remembered facts containing this text.', input_schema: obj({ match: str }), run: i => ({ removed: forget(i.match) }) },
  { name: 'ask_other_ais', description: 'Ask the other connected AIs (free models, ChatGPT, Gemini, Grok) the same question in parallel to compare. Use for a second opinion or "ask all the AIs".', input_schema: obj({ question: str }), run: i => council(i.question) },
  { name: 'search_knowledge', description: "Search the user's knowledge dump: notes, documents, links and files they gave you. Use whenever they ask about something they told you, saved, or uploaded, or about their own business, projects or plans.", input_schema: obj({ query: str }), run: i => { const r = searchKnowledge(i.query); return r.length ? r.map(x => ({ title: x.title, saved: x.at.slice(0, 10), text: x.text })) : { note: 'Nothing in the knowledge dump matches.' } } },
  { name: 'save_note', description: 'Save a longer note, idea, plan or piece of information to the knowledge dump when the user says "note this", "remember this", "save this", or dumps information on you.', input_schema: obj({ title: str, text: str }), run: i => ({ saved: addKnowledge({ title: i.title, text: i.text, source: 'conversation' }) }) },
  { name: 'get_weather', description: 'Current weather and a 3 day forecast, as data you can speak. place = a city or area, or empty for where the user is right now.', input_schema: obj({ place: str }), run: (i, ctx) => getWeather(i.place, ctx?.where) },
  { name: 'web_search', description: 'Look up facts on the web (encyclopedic, not breaking news). Use for questions you are unsure of rather than guessing.', input_schema: obj({ query: str }), run: i => webSearch(i.query) },
  {
    name: 'set_reminder', description: 'Remind the user about something later: Jarvis messages them on Telegram, or calls them. minutes_from_now is counted from the current local time.',
    input_schema: obj({ minutes_from_now: num, text: str }),
    run: i => {
      const mins = Math.max(1, Math.min(60 * 24 * 60, Number(i.minutes_from_now) || 0));
      const due = Date.now() + mins * 60000;
      kv.set('reminders', [...(kv.get('reminders') || []), { due, text: String(i.text).slice(0, 300) }]);
      return { set: true, at: new Date(due).toLocaleString('en-GB', { timeZone: TZ(), weekday: 'short', hour: '2-digit', minute: '2-digit' }) };
    },
  },
  { name: 'list_reminders', description: 'List upcoming reminders.', input_schema: obj({}), run: () => (kv.get('reminders') || []).map(r => ({ at: new Date(r.due).toLocaleString('en-GB', { timeZone: TZ() }), text: r.text })) },
  {
    name: 'pc_control',
    description: `Control the user's computer through the Jarvis desktop agent. Actions: open_url (target=URL), open_app (target=app name), close_app (target=app name), volume (target="up"|"down"|"mute"|a number 0-100), media (target="play_pause"|"next"|"previous"), lock, notify (target=message), status, sleep, restart, shutdown. Risky actions are confirmed with the user automatically.`,
    input_schema: obj({ action: { type: 'string', enum: ACTIONS }, target: str }),
    sideEffect: i => RISKY.has(i.action),
    summary: i => ({ shutdown: 'shut down your computer', restart: 'restart your computer', sleep: 'put your computer to sleep', close_app: `close ${i.target} on your computer` }[i.action]),
    run: i => sendToDesktop(i.action, { target: i.target }),
  },
].map(t => ({ ...t, strict: true }))); // built-in schemas are strict-ready

export const desktopNote = () => { const d = desktopInfo(); return d ? `The user's computer (${d.platform}, ${d.host}) is connected for pc_control${d.apps.length ? '; known apps: ' + d.apps.slice(0, 30).join(', ') : ''}.` : 'The desktop agent is not connected, so pc_control will fail; say so if asked.' };
