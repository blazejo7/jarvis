// Jarvis "brain": the orchestrator. Without a key, Jarvis uses its built-in commands.
// With a Claude API key, Claude decides which abilities (tools) to use for each request.
// Later phases add more providers and specialist agents behind this same interface.
import Anthropic from 'https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.16.0/+esm';

const $ = s => document.querySelector(s);
const KEY = 'jarvis.claudeKey';
const getKey = () => { try { return localStorage.getItem(KEY) || '' } catch { return '' } };

let client = null;
function connect() {
  const k = getKey();
  client = k ? new Anthropic({ apiKey: k, dangerouslyAllowBrowser: true }) : null;
  const s4 = $('#s4'); if (s4 && client) s4.title = 'Claude brain online';
}
connect();

// Abilities the brain can use. Each maps to a function in the HUD (window.J).
const tools = [
  { name: 'web_lookup', description: 'Search encyclopedic sources and show the results on the holographic display. Use when the user wants to see information about a person, place, thing or topic.', input_schema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'], additionalProperties: false }, strict: true },
  { name: 'show_map', description: 'Show a dark tactical map flying to a place. Use for "map of X", "where is X", directions-style requests.', input_schema: { type: 'object', properties: { place: { type: 'string' } }, required: ['place'], additionalProperties: false }, strict: true },
  { name: 'show_globe', description: 'Show the spinning 3D globe, optionally locking onto a place. Pass an empty string for the whole globe.', input_schema: { type: 'object', properties: { place: { type: 'string' } }, required: ['place'], additionalProperties: false }, strict: true },
  { name: 'show_weather', description: 'Show current weather and a 6 day forecast for a city.', input_schema: { type: 'object', properties: { place: { type: 'string' } }, required: ['place'], additionalProperties: false }, strict: true },
  { name: 'close_display', description: 'Close whatever is on the holographic display.', input_schema: { type: 'object', properties: {}, additionalProperties: false }, strict: true },
];

async function runTool(name, input) {
  const J = window.J;
  try {
    if (name === 'web_lookup') await J.lookup(input.query);
    else if (name === 'show_map') await J.showMap(input.place);
    else if (name === 'show_globe') await J.showGlobe(input.place || null);
    else if (name === 'show_weather') await J.weather(input.place);
    else if (name === 'close_display') J.closeHolo();
    return { ok: true };
  } catch (e) { return { ok: false, error: String(e.message || e) } }
}

const history = [];
const system = () => `You are Jarvis, a witty, calm, British-butler style AI assistant with a futuristic holographic HUD.
The user's name is ${window.J.name()}. Local time: ${new Date().toString()}.
Your replies are spoken aloud, so keep them to one to three short sentences, no markdown, no lists.
You have display tools. When the user asks to see, show, look up, map, or find something, call the right tool; the display then shows the detail, so your spoken reply should add a short remark, not repeat it.
Abilities you do not have yet (phone calls, email, calendar, bookings such as taxis, smart home) are planned: say so briefly and suggest what you can do now. Never claim to have done something you did not do.`;

// Speed: a fast model for the voice layer, streamed, spoken sentence by sentence,
// with an instant filler line so there is never dead air.
const VOICE_MODEL = 'claude-haiku-5-5';

// Self-improvement: remember which abilities answered a phrase, replay them instantly next time.
const SC = 'jarvis.shortcuts';
const norm = t => t.toLowerCase().replace(/^(hey |ok )?jarvis[,.!]?\s*/, '').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
const loadSC = () => { try { return JSON.parse(localStorage.getItem(SC)) || {} } catch { return {} } };
const saveSC = o => { try { localStorage.setItem(SC, JSON.stringify(o)) } catch {} };

async function ask(text) {
  const J = window.J;
  const key = norm(text), sc = loadSC();
  if (sc[key]) { // instant path: no AI round-trip
    sc[key].hits = (sc[key].hits || 0) + 1; saveSC(sc);
    for (const c of sc[key].calls) await runTool(c.name, c.input);
    return;
  }
  const usedCalls = [];
  const filler = J.filler(); // spoken immediately, before the network round-trip
  J.log('j', filler);
  history.push({ role: 'user', content: text });
  for (let step = 0; step < 5; step++) {
    let buf = '', said = '';
    const flush = (all) => {
      const m = all ? [buf, buf] : buf.match(/^([\s\S]*?[.!?])(\s|$)/);
      if (m && m[1].trim()) { J.queueSpeak(m[1].trim()); said += m[1].trim() + ' '; buf = buf.slice(m[1].length).trimStart(); return true }
      return false;
    };
    const stream = client.messages.stream({
      model: VOICE_MODEL,
      max_tokens: 2000,
      output_config: { effort: 'low' },
      system: system(),
      tools,
      messages: history,
    });
    stream.on('text', t => { buf += t; while (flush(false)); });
    const res = await stream.finalMessage();
    flush(true);
    if (said.trim()) J.log('j', said.trim());
    history.push({ role: 'assistant', content: res.content });
    if (res.stop_reason === 'refusal') return J.say("I'm afraid I can't help with that one.");
    const calls = res.content.filter(b => b.type === 'tool_use');
    if (!calls.length) break;
    const results = [];
    for (const c of calls) usedCalls.push({ name: c.name, input: c.input });
    for (const c of calls) results.push({ type: 'tool_result', tool_use_id: c.id, content: JSON.stringify(await runTool(c.name, c.input)) });
    history.push({ role: 'user', content: results });
  }
  if (usedCalls.length && usedCalls.length <= 3) { const o = loadSC(); o[key] = { calls: usedCalls, hits: 0 }; saveSC(o) }
  while (history.length > 40) history.shift();
  while (history.length && (history[0].role !== 'user' || typeof history[0].content !== 'string')) history.shift();
}

window.brain = { ready: () => !!client, ask: async t => { try { return await ask(t) } catch (e) { console.error(e); history.length = 0; return window.J.say('My brain link failed: ' + (e.status === 401 ? 'that API key was rejected.' : (e.message || 'unknown error'))) } } };

// Settings dialog
const cfg = $('#cfg');
$('#gear').onclick = () => { $('#cname').value = window.J.name(); $('#ckey').value = getKey(); cfg.hidden = false; $('#cname').focus() };
$('#ccancel').onclick = () => cfg.hidden = true;
$('#cfgf').onsubmit = e => {
  e.preventDefault();
  const n = $('#cname').value.trim(); if (n) window.J.setName(n);
  try { const k = $('#ckey').value.trim(); k ? localStorage.setItem(KEY, k) : localStorage.removeItem(KEY) } catch {}
  connect(); cfg.hidden = true;
  window.J.say(client ? 'Neural link established. I can think for myself now.' : 'Settings saved. Running on built-in commands.');
};
