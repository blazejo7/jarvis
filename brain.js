// Jarvis "brain": the orchestrator. Without a key, Jarvis uses its built-in commands.
// With a Claude API key, Claude decides which abilities (tools) to use for each request.
// Later phases add more providers and specialist agents behind this same interface.
import Anthropic from 'https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.16.0/+esm';

const $ = s => document.querySelector(s);
const KEY = 'jarvis.claudeKey';
const getKey = () => { try { return localStorage.getItem(KEY) || '' } catch { return '' } };

// Server mode: when Jarvis is served by its own server, keys live there, memory is shared
// across devices, and the phone line works. Needs the JARVIS_TOKEN pasted in settings.
const TOK = 'jarvis.serverToken';
const getTok = () => { try { return localStorage.getItem(TOK) || '' } catch { return '' } };
let server = null; // { ais, phone }
async function probeServer() {
  try { const r = await fetch('api/health', { cache: 'no-store' }); if (!r.ok) return; const j = await r.json(); if (j.ok && j.brain) server = j } catch {}
}
probeServer();
const sid = (() => { try { let v = localStorage.getItem('jarvis.sid'); if (!v) { v = Math.random().toString(36).slice(2); localStorage.setItem('jarvis.sid', v) } return v } catch { return 'web' } })();

async function askServer(text) {
  const J = window.J;
  const filler = J.filler(); J.log('j', filler);
  const r = await fetch('api/chat', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + getTok() }, body: JSON.stringify({ text, sessionId: sid, name: J.name(), context: J.roomContext(), where: { tz: Intl.DateTimeFormat().resolvedOptions().timeZone, ...(J.life?.cached() || {}) } }) });
  if (r.status === 401) return J.say('The server needs your Jarvis token. Add it in settings.');
  if (!r.ok || !r.body) throw new Error('server HTTP ' + r.status);
  const reader = r.body.getReader(), dec = new TextDecoder();
  let buf = '', said = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const line = buf.slice(0, i).replace(/^data: /, ''); buf = buf.slice(i + 2);
      let ev; try { ev = JSON.parse(line) } catch { continue }
      if (ev.type === 'say') { J.queueSpeak(ev.text); said += ev.text + ' ' }
      else onServerEvent(ev);
    }
  }
  if (said.trim()) J.log('j', said.trim());
}
// Everything the server brain streams besides speech: panels, approvals, model badge, memory sparks.
// Also used by the live voice (skills/live-voice.js) for requests it hands to the brain.
function onServerEvent(ev) {
  if (ev.type === 'show' && ev.tool === 'approval') showApproval(ev.input)
  else if (ev.type === 'show' && ev.tool === 'booking_options') showBooking(ev.input)
  else if (ev.type === 'show' && ev.tool === 'morning_brief') window.dispatchEvent(new CustomEvent('jarvis:brief', { detail: { brief: ev.input } })) // skills/brief.js plays and reads it
  else if (ev.type === 'show') { runTool(SERVER_TOOL_MAP[ev.tool] || ev.tool, ev.input) }
  else if (ev.type === 'tier') showTier(ev)
  else if (ev.type === 'recall') dispatchEvent(new CustomEvent('jarvis:recall', { detail: ev })) // long-term memory spark
  else if (ev.type === 'panel') { window.JarvisUI?.show(ev.panel || ev) } // rich panels: map, globe, slides, cards, table, tasks, stats...
}
const SERVER_TOOL_MAP = {};

// Model hierarchy badge: which brain took this request (free model, Claude, or deep Claude).
function showTier(t) {
  const el = $('#s6'); if (!el) return;
  el.textContent = t.tier === 'free' ? 'FREE · ' + String(t.provider || '').split(' ')[0].toUpperCase() : t.tier === 'deep' ? 'CLAUDE · DEEP' : 'CLAUDE';
  el.title = `${t.provider} ${t.model || ''}${t.why ? ' (' + t.why + ')' : ''}`;
  el.style.color = t.tier === 'free' ? 'var(--c2)' : '';
}

// Approval card for actions with side effects (send email, deploy, change data...).
// Tapping Approve is the same as saying "yes"; the server runs the action only then.
function showApproval({ id, say }) {
  // Voice first: Jarvis reads this out and you answer "yes" or "no" out loud (the server hears it).
  // The card is just a hologram read-back; YES / NO can be tapped as a fallback, nothing needs holding.
  document.querySelector('#approval')?.remove();
  const d = document.createElement('div');
  d.id = 'approval'; d.className = 'jcard'; d.setAttribute('role', 'alertdialog'); d.setAttribute('aria-live', 'polite');
  const p = document.createElement('p'); p.textContent = say.replace(/ Say yes to confirm\.$/, '').replace(/\?*$/, '?');
  const row = document.createElement('div'); row.className = 'row';
  let poll = 0;
  const bye = () => { clearInterval(poll); d.classList.add('bye'); setTimeout(() => d.remove(), 520) };
  const send = async approve => {
    const r = await (await fetch('api/approvals/' + id, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + getTok() }, body: JSON.stringify({ approve }) })).json();
    window.J.say(r.say || (r.done ? 'Done.' : r.cancelled ? 'Cancelled.' : 'That did not work: ' + (r.error || 'unknown error')));
    return !r.error;
  };
  const yes = document.createElement('button'); yes.type = 'button'; yes.className = 'yes'; yes.textContent = 'YES';
  const or = document.createElement('span'); or.textContent = 'say';
  const no = document.createElement('button'); no.type = 'button'; no.textContent = 'NO';
  const or2 = document.createElement('span'); or2.textContent = 'or';
  row.append(or, yes, or2, no);
  no.onclick = () => { bye(); send(false).catch(() => window.J.say('I could not reach the server.')) };
  yes.onclick = () => {
    clearInterval(poll); no.remove(); or.remove(); or2.remove();
    const work = send(true).catch(() => { window.J.say('I could not reach the server.'); return false });
    const C = window.JarvisCraft;
    (C ? C.progress(yes, work) : work).finally(() => setTimeout(bye, 900));
  };
  // answered by voice: the approval leaves the server's pending list, so the card dissolves by itself
  poll = setInterval(async () => {
    if (!d.isConnected) return clearInterval(poll);
    try { const r = await fetch('api/approvals', { headers: { authorization: 'Bearer ' + getTok() } }); if (r.ok && !(await r.json()).some(x => x.id === id)) bye() } catch {}
  }, 1500);
  d.append(p, row);
  document.body.append(d);
}

// Booking card: ride apps, booking sites, and priced options Jarvis can book (after you approve).
function showBooking({ title, subtitle, options = [], quotes = [] }) {
  document.querySelector('#booking')?.remove();
  const d = document.createElement('div');
  d.id = 'booking';
  d.style.cssText = 'position:fixed;right:24px;top:84px;z-index:55;width:min(380px,92vw);max-height:70vh;overflow:auto;padding:16px;background:rgba(2,14,24,.92);border:1px solid rgba(79,216,255,.6);border-radius:14px;color:#cfefff;font-size:15px;box-shadow:0 0 30px rgba(79,216,255,.25);animation:fadein .3s';
  const h = document.createElement('div'); h.textContent = title || 'Booking'; h.style.cssText = 'font-size:18px;letter-spacing:.06em;text-transform:uppercase;color:#4fd8ff';
  const sub = document.createElement('div'); sub.textContent = subtitle || ''; sub.style.cssText = 'opacity:.75;margin:4px 0 12px';
  const x = document.createElement('button'); x.textContent = '×'; x.setAttribute('aria-label', 'Close'); x.style.cssText = 'position:absolute;right:10px;top:6px;background:none;border:0;color:inherit;font-size:22px;cursor:pointer'; x.onclick = () => d.remove();
  d.append(x, h, sub);
  const btn = (label, onclick, strong) => { const b = document.createElement('button'); b.textContent = label; b.onclick = onclick; b.style.cssText = 'display:block;width:100%;text-align:left;margin:6px 0;padding:10px 12px;border-radius:10px;border:1px solid rgba(79,216,255,.5);background:' + (strong ? 'rgba(79,216,255,.22)' : 'transparent') + ';color:inherit;font-size:15px;cursor:pointer'; return b };
  for (const q of quotes) d.append(btn(q.summary, () => { d.remove(); askServer(`Book option ${q.id}: ${q.summary}`) }, true));
  for (const o of options) d.append(btn('Open ' + o.name, () => {
    // App links (bolt://, grab://) fall back to the website if the app is not installed.
    if (/^https?:/.test(o.url)) return window.open(o.url, '_blank', 'noopener');
    location.href = o.url;
    if (o.fallback) setTimeout(() => { if (!document.hidden) window.open(o.fallback, '_blank', 'noopener') }, 1500);
  }));
  document.body.append(d);
}

// Approvals that arrive outside a chat turn (e.g. the spare phone reached the price screen).
const seenApprovals = new Set();
setInterval(async () => {
  if (!getTok() || document.hidden) return;
  try {
    const r = await fetch('api/approvals', { headers: { authorization: 'Bearer ' + getTok() } });
    if (!r.ok) return;
    for (const p of await r.json()) if (p.tool === 'phone_app_confirm' && !seenApprovals.has(p.id)) {
      seenApprovals.add(p.id);
      const say = `Shall I ${p.summary}? Say yes to confirm.`;
      window.J.queueSpeak(say); showApproval({ id: p.id, say });
    }
  } catch {}
}, 5000);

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
  { name: 'design_gate', description: 'Steel and Sap gate designer: render a gate in 3D on the display with a priced quote. Use for any request to design, visualise, show, quote or price a gate, and for changes to the gate on screen ("make it sliding", "add spear tops", "in anthracite"). description = the gate in the user\'s words (size, pair/single/sliding, bars/slats/boards, top shape, finials, colour, automation).', input_schema: { type: 'object', properties: { description: { type: 'string' } }, required: ['description'], additionalProperties: false }, strict: true },
  { name: 'close_display', description: 'Close whatever is on the holographic display.', input_schema: { type: 'object', properties: {}, additionalProperties: false }, strict: true },
  { name: 'use_skill', description: 'Run one of Jarvis\'s ~600 plug-in skills, phrased the way the user would say it. Live data: "premier league table", "when is the next f1 race", "recipe for pad thai", "upcoming rocket launches", "air quality in delhi", "time in tokyo and new york", "convert 5 miles to km", "coffee shops near me", "tube status", "tell me a joke", "let\'s play trivia", "translate thank you to thai", "paintings by monet", "play jazz radio". Experts that write or design: "seo for steel gates", "write an email to my accountant about the vat return", "design a logo for steel and sap", "sketch a fox", "design a dashboard for my orders", "improve this prompt: ...", "business plan for ...", "workout plan for ...". If it returns try_these, retry with the closest phrasing. "make a skill for X" creates a new skill.', input_schema: { type: 'object', properties: { command: { type: 'string' } }, required: ['command'], additionalProperties: false }, strict: true },
];

async function runTool(name, input) {
  const J = window.J;
  try {
    if (name === 'web_lookup') await J.lookup(input.query);
    else if (name === 'show_map') await J.showMap(input.place);
    else if (name === 'show_globe') await J.showGlobe(input.place || null);
    else if (name === 'show_weather') await J.weather(input.place);
    else if (name === 'design_gate') { if (!J.gate) return { ok: false, error: 'gate designer still loading' }; await (J.gate.current && !/\b(design|new|another)\b/i.test(input.description) ? J.gate.change(input.description) : J.gate.design(input.description)) }
    else if (name === 'close_display') J.closeHolo();
    else if (name === 'make_slides') await J.slides(input.topic);
    else if (name === 'open_browser') await J.openSite(input.target);
    else if (name === 'use_skill') { if (!window.plugins) return { ok: false, error: 'skills still loading' }; return await window.plugins.tryPhrase(input.command) }
    else if (name === 'show_panel' && window.JarvisUI) window.JarvisUI.show(input);
    else if (name === 'show_home' && J.home) await J.home.show(input);
    else if (name === 'show_memory') window.JarvisMemory?.show(input.focus || '');
    else if (name === 'panel_command') return await J.panelCommand(input.command);
    return { ok: true };
  } catch (e) { return { ok: false, error: String(e.message || e) } }
}

const history = [];
const system = () => `You are Jarvis, a witty, calm, British-butler style AI assistant with a futuristic holographic HUD.
The user's name is ${window.J.name()}. Local time: ${new Date().toString()}.
Your replies are spoken aloud, so keep them to one to three short sentences, no markdown, no lists.
What the user says comes through speech recognition and may be misheard: work out the most likely everyday meaning (a personal assistant for daily life and work), never answer with an unrelated encyclopedia topic, and ask one short question if you can't tell.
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
  showTier({ tier: 'claude', provider: 'Claude (browser key)', model: VOICE_MODEL });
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

window.brain = { event: onServerEvent, server: () => server, ready: () => !!(server && getTok()) || !!client, ask: async t => { try { return server && getTok() ? await askServer(t) : await ask(t) } catch (e) { console.error(e); history.length = 0; return window.J.say('My brain link failed: ' + (e.status === 401 ? 'that API key was rejected.' : (e.message || 'unknown error'))) } } };

// Link a device to the brain by voice (no typing the token): see server/pair.js.
const WORDS = { zero: 0, oh: 0, o: 0, nought: 0, one: 1, won: 1, two: 2, to: 2, too: 2, three: 3, four: 4, for: 4, five: 5, six: 6, seven: 7, eight: 8, ate: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 2, thirty: 3, forty: 4, fifty: 5, sixty: 6, seventy: 7, eighty: 8, ninety: 9 };
// "48 15 22 90", "four eight one five...", "forty eight fifteen twenty two ninety" all become "48152290".
const digitsIn = t => { const w = String(t).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean); let out = '';
  for (let i = 0; i < w.length; i++) { const x = w[i];
    if (/^\d+$/.test(x)) out += x;
    else if (x in TENS) { const n = WORDS[w[i + 1]]; if (n > 0 && n < 10) { out += TENS[x] + '' + n; i++ } else out += TENS[x] + '0' }
    else if (x in WORDS) out += String(WORDS[x]) }
  return out };
let awaitingCode = 0;
async function postJSON(path, body, tok) {
  const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(body || {}) });
  return { status: r.status, ...(await r.json().catch(() => ({}))) };
}
async function claimCode(text) {
  const J = window.J, code = digitsIn(text);
  if (code.length !== 8) return J.say(`I heard ${code.length} digits. The code has eight; read it again in pairs.`);
  const r = await postJSON('api/pair/claim', { code });
  if (!r.token) return J.say(r.error || 'That did not work. Ask for a new code.');
  awaitingCode = 0;
  try { localStorage.setItem(TOK, r.token) } catch {}
  return J.say('Linked. My brain is online on this device. Ask me anything.');
}
function pairIntents() {
  const J = window.J; if (!J?.addIntent) return setTimeout(pairIntents, 200);
  J.addIntent(/^(?:link|pair|connect) (?:this|my|the) (?:device|phone|laptop|computer|screen|browser|tablet|ipad)(?: to (?:you|your brain|the brain|the server))?$|^link (?:me|up)$|^(?:link|connect) (?:to )?(?:your|the) brain$/, async () => {
    if (!server) await probeServer();
    if (!server) return J.say('I cannot reach my server from here. Open Jarvis at its server address and try again.');
    if (getTok()) return J.say('This device is already linked. To link another one, say link a new device.');
    const r = await postJSON('api/pair/request');
    if (!r.ok) return J.say(r.error || 'My server would not give me a code just now.');
    awaitingCode = Date.now() + 10 * 60e3;
    return J.say('I have put an eight digit code on your linked screens, and in my server log on Railway. Read it to me.');
  });
  J.addIntent(/^(?:link|pair|connect) (?:a |an |another |a new |my other )?(?:new )?(?:device|phone|laptop|computer|screen|tablet|ipad)$|^(?:give me|what(?:'s| is)) (?:a |the )?(?:link|pairing) code$/, async () => {
    if (!getTok()) return J.say('This device is not linked yet itself. Say link this device.');
    const r = await postJSON('api/pair/start', {}, getTok());
    return J.say(r.say || r.error || 'My server would not give me a code just now.');
  });
  // The code itself: "my code is 48 15 22 90", or just the digits while a code is expected.
  J.addIntent({ [Symbol.match]: t => (awaitingCode > Date.now() && digitsIn(t).length >= 6) || /^(?:the |my )?(?:link |pairing )?code(?: is)? [a-z0-9 ]+$/.test(t) ? [t] : null }, m => claimCode(m[0]));
}
pairIntents();

// Link a device to the brain by voice (no typing the token): see server/pair.js.
const WORDS = { zero: 0, oh: 0, o: 0, nought: 0, one: 1, won: 1, two: 2, to: 2, too: 2, three: 3, four: 4, for: 4, five: 5, six: 6, seven: 7, eight: 8, ate: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 2, thirty: 3, forty: 4, fifty: 5, sixty: 6, seventy: 7, eighty: 8, ninety: 9 };
// "48 15 22 90", "four eight one five...", "forty eight fifteen twenty two ninety" all become "48152290".
const digitsIn = t => { const w = String(t).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean); let out = '';
  for (let i = 0; i < w.length; i++) { const x = w[i];
    if (/^\d+$/.test(x)) out += x;
    else if (x in TENS) { const n = WORDS[w[i + 1]]; if (n > 0 && n < 10) { out += TENS[x] + '' + n; i++ } else out += TENS[x] + '0' }
    else if (x in WORDS) out += String(WORDS[x]) }
  return out };
let awaitingCode = 0;
async function postJSON(path, body, tok) {
  const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json', ...(tok ? { authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(body || {}) });
  return { status: r.status, ...(await r.json().catch(() => ({}))) };
}
async function claimCode(text) {
  const J = window.J, code = digitsIn(text);
  if (code.length !== 8) return J.say(`I heard ${code.length} digits. The code has eight; read it again in pairs.`);
  const r = await postJSON('api/pair/claim', { code });
  if (!r.token) return J.say(r.error || 'That did not work. Ask for a new code.');
  awaitingCode = 0;
  try { localStorage.setItem(TOK, r.token) } catch {}
  return J.say('Linked. My brain is online on this device. Ask me anything.');
}
function pairIntents() {
  const J = window.J; if (!J?.addIntent) return setTimeout(pairIntents, 200);
  J.addIntent(/^(?:link|pair|connect) (?:this|my|the) (?:device|phone|laptop|computer|screen|browser|tablet|ipad)(?: to (?:you|your brain|the brain|the server))?$|^link (?:me|up)$|^(?:link|connect) (?:to )?(?:your|the) brain$/, async () => {
    if (!server) await probeServer();
    if (!server) return J.say('I cannot reach my server from here. Open Jarvis at its server address and try again.');
    if (getTok()) return J.say('This device is already linked. To link another one, say link a new device.');
    const r = await postJSON('api/pair/request');
    if (!r.ok) return J.say(r.error || 'My server would not give me a code just now.');
    awaitingCode = Date.now() + 10 * 60e3;
    return J.say('I have put an eight digit code on your linked screens, and in my server log on Railway. Read it to me.');
  });
  J.addIntent(/^(?:link|pair|connect) (?:a |an |another |a new |my other )?(?:new )?(?:device|phone|laptop|computer|screen|tablet|ipad)$|^(?:give me|what(?:'s| is)) (?:a |the )?(?:link|pairing) code$/, async () => {
    if (!getTok()) return J.say('This device is not linked yet itself. Say link this device.');
    const r = await postJSON('api/pair/start', {}, getTok());
    return J.say(r.say || r.error || 'My server would not give me a code just now.');
  });
  // The code itself: "my code is 48 15 22 90", or just the digits while a code is expected.
  J.addIntent({ [Symbol.match]: t => (awaitingCode > Date.now() && digitsIn(t).length >= 6) || /^(?:the |my )?(?:link |pairing )?code(?: is)? [a-z0-9 ]+$/.test(t) ? [t] : null }, m => claimCode(m[0]));
}
pairIntents();

// Settings dialog
const cfg = $('#cfg');
$('#gear').onclick = () => { $('#cname').value = window.J.name(); $('#ckey').value = getKey(); $('#ctok').value = getTok(); $('#srv').textContent = server ? `Server online. Fast brain: ${(server.free || []).map(f => f.provider).join(', ') || 'none (add a free key)'}. Senior brain: ${server.claude ? 'Claude' : 'none'}.${server.phone ? ' Phone line ready.' : ''}${server.telegram ? ' Telegram ' + server.telegram + '.' : ''}${server.desktop ? ' PC connected.' : ''}` : 'No Jarvis server here (that is fine: built-in commands and the key below still work).'; $('#croom').checked = !!window.J.store.get('room', false); cfg.hidden = false; $('#cname').focus() };
$('#ccancel').onclick = () => cfg.hidden = true;
$('#cfgf').onsubmit = e => {
  e.preventDefault();
  const n = $('#cname').value.trim(); if (n) window.J.setName(n);
  try { const k = $('#ckey').value.trim(); k ? localStorage.setItem(KEY, k) : localStorage.removeItem(KEY) } catch {}
  try { const k = $('#ctok').value.trim(); k ? localStorage.setItem(TOK, k) : localStorage.removeItem(TOK) } catch {}
  window.J.store.set('room', $('#croom').checked);
  connect(); cfg.hidden = true;
  window.J.say(server && getTok() ? 'Linked to my server. Memory and the phone line are shared across your devices.' : client ? 'Neural link established. I can think for myself now.' : 'Settings saved. Running on built-in commands.');
};

// --- Knowledge dump: paste, link, files (PDFs are read here in the browser) or drag and drop anywhere ---
const dump = $('#dump'), dmsg = t => { $('#dmsg').textContent = t };
const api = (path, opts = {}) => fetch(path, { ...opts, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + getTok(), ...(opts.headers || {}) } }).then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status); return j });
const escH = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
async function refreshDump() {
  if (!(server && getTok())) { $('#dlist').innerHTML = ''; return dmsg('The knowledge dump lives on your Jarvis server. Open Jarvis from your server address and add the token in settings.') }
  try {
    const { items } = await api('api/knowledge');
    $('#dlist').innerHTML = items.length ? items.map(i => `<div><span title="${escH(i.preview)}">${escH(i.title)} <small style="opacity:.6">${i.at.slice(0, 10)}</small></span><button type="button" data-id="${i.id}" aria-label="Delete ${escH(i.title)}">✕</button></div>`).join('') : '<p style="opacity:.6">Nothing filed yet.</p>';
    $('#dlist').querySelectorAll('button').forEach(b => b.onclick = async () => { await api('api/knowledge/' + b.dataset.id, { method: 'DELETE' }); refreshDump() });
  } catch (e) { dmsg(e.message) }
}
async function fileText(f) {
  if (/pdf$/i.test(f.type) || /\.pdf$/i.test(f.name)) {
    const pdfjs = await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
    const doc = await pdfjs.getDocument({ data: await f.arrayBuffer() }).promise;
    const pages = [];
    for (let i = 1; i <= Math.min(doc.numPages, 300); i++) pages.push((await (await doc.getPage(i)).getTextContent()).items.map(x => x.str).join(' '));
    return pages.join('\n\n');
  }
  return f.text();
}
async function feedFiles(files) {
  for (const f of files) {
    if (f.size > 20e6) { dmsg(`${f.name} is over 20 MB.`); continue }
    dmsg(`Reading ${f.name}…`);
    try { const r = await api('api/knowledge', { method: 'POST', body: JSON.stringify({ title: f.name, text: await fileText(f), source: 'file: ' + f.name }) }); dmsg(`Filed ${r.title} (${r.chunks} parts).`); window.J.log('j', `Filed "${r.title}" in my knowledge.`) } catch (e) { dmsg(`${f.name}: ${e.message}`) }
  }
  refreshDump();
}
function openDump() { dump.hidden = false; dmsg(''); refreshDump(); $('#dtext').focus() }
$('#dumpb').onclick = openDump;
$('#dclose').onclick = () => dump.hidden = true;
$('#dfile').onchange = e => { feedFiles([...e.target.files]); e.target.value = '' };
$('#dumpf').onsubmit = async e => {
  e.preventDefault();
  const text = $('#dtext').value.trim(), url = $('#durl').value.trim();
  if (!text && !url) return dmsg('Paste something or add a link first.');
  try {
    if (url) { dmsg('Reading the page…'); const r = await api('api/knowledge', { method: 'POST', body: JSON.stringify({ url }) }); dmsg(`Filed ${r.title}.`); $('#durl').value = '' }
    if (text) { const r = await api('api/knowledge', { method: 'POST', body: JSON.stringify({ text }) }); dmsg(`Filed "${r.title}".`); $('#dtext').value = '' }
    window.J.say('Filed. Ask me about it any time.');
    refreshDump();
  } catch (err) { dmsg(err.message) }
};
let dragN = 0;
addEventListener('dragenter', e => { if (e.dataTransfer?.types?.includes('Files')) { dragN++; document.body.classList.add('dragging') } });
addEventListener('dragleave', () => { if (--dragN <= 0) { dragN = 0; document.body.classList.remove('dragging') } });
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); dragN = 0; document.body.classList.remove('dragging'); const f = [...(e.dataTransfer?.files || [])]; if (f.length) { openDump(); feedFiles(f) } });
