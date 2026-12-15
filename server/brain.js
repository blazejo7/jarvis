// The brain, shared by the web app and the phone line.
// Speed first: Claude Haiku 5.5 at low effort, streamed sentence by sentence.
// Display tools are run by the web app; the server only tells it what to show.
import Anthropic from '@anthropic-ai/sdk';
import { remember, forget, facts, logEvent } from './memory.js';
import { available, council } from './providers.js';
import { toolSchemas, runRegistered, hasTool } from './tools.js';
import { answerPending } from './approvals.js';
import { integrationsPrompt } from './integrations/index.js';
import { bookingsPrompt } from './bookings/index.js';

const client = new Anthropic(); // reads ANTHROPIC_API_KEY
export const MODEL = process.env.VOICE_MODEL || 'claude-haiku-5-5';

const obj = (props, req = Object.keys(props)) => ({ type: 'object', properties: props, required: req, additionalProperties: false });
const str = { type: 'string' };

// Tools the web app draws on screen. On the phone they are skipped.
export const DISPLAY_TOOLS = [
  { name: 'web_lookup', description: 'Search encyclopedic sources and show the results on the display.', input_schema: obj({ query: str }) },
  { name: 'show_map', description: 'Show a map flying to a place.', input_schema: obj({ place: str }) },
  { name: 'show_globe', description: 'Show the 3D globe, optionally locked onto a place (empty string for whole globe).', input_schema: obj({ place: str }) },
  { name: 'show_weather', description: 'Show weather and forecast for a city.', input_schema: obj({ place: str }) },
  { name: 'make_slides', description: 'Build a narrated slide briefing (overview/presentation) about a topic.', input_schema: obj({ topic: str }) },
  { name: 'open_browser', description: 'Open a website or search in the in-app browser panel.', input_schema: obj({ target: str }) },
  { name: 'close_display', description: 'Close panels on the display.', input_schema: obj({}) },
].map(t => ({ ...t, strict: true }));

// Tools the server runs itself, on every channel.
const SERVER_TOOLS = [
  { name: 'remember', description: 'Save a lasting fact about the user (preferences, people, places, routines) so you know it next time.', input_schema: obj({ fact: str }) },
  { name: 'forget', description: 'Delete remembered facts containing this text.', input_schema: obj({ match: str }) },
  { name: 'ask_other_ais', description: 'Ask the other connected AIs (ChatGPT, Gemini, Grok) the same question in parallel and get their answers to compare. Use when the user asks for a second opinion, a comparison, or "ask all the AIs".', input_schema: obj({ question: str }) },
].map(t => ({ ...t, strict: true }));

function system(channel, name) {
  const f = facts();
  return `You are Jarvis, a witty, calm, British-butler style AI assistant. The user's name is ${name || 'sir'}.
Local time: ${new Date().toLocaleString('en-GB', { timeZone: process.env.TZ || 'Asia/Bangkok' })}.
Channel: ${channel === 'phone' ? 'a phone call. You cannot show anything; describe things in words.' : 'a holographic web display with tools to show panels.'}
Your words are spoken aloud: one to three short sentences, no markdown, no lists. Start with the answer.
When the user asks to see or open something and you have a display tool for it, call it, then add a short remark instead of repeating what the panel shows.
Save lasting personal facts with remember when the user shares them.
Connected AIs: ${available().join(', ') || 'none'}.
${integrationsPrompt()}
${bookingsPrompt()}
Not available yet: smart home, WhatsApp, photos. Say so briefly; never claim you did something you did not do.
${f.length ? 'What you know about the user:\n- ' + f.join('\n- ') : ''}`;
}

const sessions = new Map(); // conversation history per device or call
function historyFor(id) {
  if (!sessions.has(id)) sessions.set(id, []);
  return sessions.get(id);
}
function trim(h) {
  while (h.length > 40) h.shift();
  while (h.length && (h[0].role !== 'user' || typeof h[0].content !== 'string')) h.shift();
}

async function runServerTool(name, input, ctx) {
  if (hasTool(name)) return runRegistered(name, input, ctx);
  if (name === 'remember') return { saved: true, total: remember(input.fact) };
  if (name === 'forget') return { removed: forget(input.match) };
  if (name === 'ask_other_ais') return council(input.question);
  return { error: 'unknown tool' };
}

/**
 * One user turn. Calls onSentence(text) as each sentence is ready, and onDisplay(name, input)
 * when the web app should open a panel. Returns the full spoken reply.
 */
export async function converse({ sessionId, text, channel = 'web', name, onSentence = () => {}, onDisplay = () => {} }) {
  const h = historyFor(sessionId);
  // A pending action (send, delete, deploy...) is approved or cancelled by the user's own words, in code, never by the model.
  const ap = await answerPending(sessionId, text);
  if (ap) text += ap.done ? `\n[Jarvis system: the user approved "${ap.summary}". It is done. Result: ${JSON.stringify(ap.result).slice(0, 1500)}]`
    : ap.error ? `\n[Jarvis system: the user approved "${ap.summary}" but it failed: ${ap.error}]`
    : `\n[Jarvis system: "${ap.summary}" was ${ap.cancelled ? 'cancelled by the user' : 'dropped because the user did not say yes'}. Nothing was done.]`;
  h.push({ role: 'user', content: text });
  logEvent(channel, 'user: ' + text);
  const tools = [...(channel === 'web' ? DISPLAY_TOOLS : []), ...SERVER_TOOLS, ...toolSchemas()];
  let spoken = '';
  for (let step = 0; step < 10; step++) {
    let buf = '';
    const flush = all => {
      const m = all ? [buf, buf] : buf.match(/^([\s\S]*?[.!?])(\s|$)/);
      if (m && m[1].trim()) { onSentence(m[1].trim()); spoken += m[1].trim() + ' '; buf = buf.slice(m[1].length).trimStart(); return true }
      return false;
    };
    const stream = client.messages.stream({
      model: MODEL,
      max_tokens: 2000,
      output_config: { effort: 'low' },
      system: system(channel, name),
      tools,
      messages: h,
    });
    stream.on('text', t => { buf += t; while (flush(false)); });
    const res = await stream.finalMessage();
    flush(true);
    h.push({ role: 'assistant', content: res.content });
    if (res.stop_reason === 'refusal') { onSentence("I'm afraid I can't help with that one."); break }
    const calls = res.content.filter(b => b.type === 'tool_use');
    if (!calls.length || res.stop_reason === 'max_tokens') break;
    const results = await Promise.all(calls.map(async c => {
      let out;
      if (DISPLAY_TOOLS.some(t => t.name === c.name)) { onDisplay(c.name, c.input); out = { shown: true } }
      else { try { out = await runServerTool(c.name, c.input, { sessionId, channel }) } catch (e) { out = { error: String(e.message || e) } } }
      // A tool can ask the web display to open a panel (e.g. ride options) without the model calling a display tool.
      if (out?.show) { if (channel === 'web') onDisplay(out.show.tool, out.show.input); const { show, ...rest } = out; out = rest }
      return { type: 'tool_result', tool_use_id: c.id, content: JSON.stringify(out) };
    }));
    h.push({ role: 'user', content: results });
    // An action waiting for approval: speak the code-written read-back verbatim and stop here.
    const ask = results.map(r => JSON.parse(r.content)).find(o => o?.pending && o.say);
    if (ask) { onSentence(ask.say); spoken += ask.say; h.push({ role: 'assistant', content: ask.say }); onDisplay('approval', { id: ask.id, say: ask.say }); break }
  }
  trim(h);
  logEvent(channel, 'jarvis: ' + spoken.trim());
  return spoken.trim();
}

/** One-shot text for calls Jarvis places (briefings, alerts). */
export async function compose(prompt) {
  const res = await client.messages.create({
    model: MODEL, max_tokens: 800, output_config: { effort: 'low' },
    system: system('phone'), messages: [{ role: 'user', content: prompt }],
  });
  return res.content.filter(b => b.type === 'text').map(b => b.text).join(' ').trim();
}

export const endSession = id => sessions.delete(id);
