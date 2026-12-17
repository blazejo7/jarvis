// Jarvis's phone line with the live voice. Twilio streams the call audio (G.711 μ-law, 8 kHz) to this server over
// a WebSocket, and this server streams it to GPT-Live and back, untouched (GPT-Live speaks μ-law natively).
// So a call sounds exactly like Jarvis on screen: answers in about half a second, can be interrupted, and hands
// real work to the same brain (converse) with every tool, which can also text or email details afterwards.
// Needs OPENAI_API_KEY plus the Twilio variables. Without OPENAI_API_KEY, phone.js keeps its older turn-based line.
//
//   You call Jarvis:  Twilio -> POST /voice/incoming -> TwiML <Connect><Stream> -> wss /voice/stream -> GPT-Live
//   Jarvis calls you: callMe() -> Twilio call with the same TwiML, and GPT-Live opens with the message.
import crypto from 'node:crypto';
import WebSocket, { WebSocketServer } from 'ws';
import { converse } from './brain.js';
import { logEvent } from './memory.js';
import '../skills/spoken-numbers.js'; // sets globalThis.spokenNumbers (shared with the browser)
const spokenNumbers = t => globalThis.spokenNumbers(t);
import { openaiSession, dayContext, saveTurns } from './voice.js';

const env = k => process.env[k] || '';
export const phoneLiveReady = () => !!env('OPENAI_API_KEY') && env('PHONE_LIVE') !== 'off' && (env('LIVE_PROVIDER') || 'openai') !== 'gemini';
const base = () => (env('PUBLIC_URL') || (env('RAILWAY_PUBLIC_DOMAIN') ? 'https://' + env('RAILWAY_PUBLIC_DOMAIN') : '')).replace(/\/$/, '');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));

// One-time tickets: the TwiML (from a Twilio-signed request, or our own outgoing call) names a ticket, and only a
// stream presenting a live ticket is bridged. Keeps strangers off the paid voice line.
const tickets = new Map();
export function ticket(data = {}) {
  const id = crypto.randomBytes(16).toString('hex');
  tickets.set(id, { ...data, at: Date.now() });
  for (const [k, v] of tickets) if (Date.now() - v.at > 5 * 60e3) tickets.delete(k);
  return id;
}
const take = id => { const t = tickets.get(id); tickets.delete(id); return t && Date.now() - t.at < 5 * 60e3 ? t : null };

/** TwiML that connects a call to the live voice. say = what Jarvis opens with on a call he places. */
export function streamTwiml({ say = '' } = {}) {
  const url = base().replace(/^http/, 'ws') + '/voice/stream';
  return `<?xml version="1.0" encoding="UTF-8"?><Response><Connect><Stream url="${esc(url)}"><Parameter name="t" value="${ticket({ say })}"/></Stream></Connect></Response>`;
}

/* ---------- the bridge ---------- */
export function bridge(twilioWs, { openaiUrl = 'wss://api.openai.com/v1/live/sessions', log = console } = {}) {
  let ai = null, streamSid = '', started = false, closed = false;
  const turns = [], pendingIn = [];
  let delegated = 0, lastUserDelta = 0, lastOut = 0;
  // Output pacing: keep only ~300 ms queued at Twilio, so an interruption doesn't leave old speech playing.
  let outQ = Buffer.alloc(0), sentAhead = 0, lastTick = Date.now();
  const tick = setInterval(() => {
    const now = Date.now(); sentAhead = Math.max(0, sentAhead - (now - lastTick) * 8); lastTick = now; // 8 bytes per ms at 8 kHz μ-law
    while (outQ.length && sentAhead < 2400 && twilioWs.readyState === 1 && streamSid) {
      const chunk = outQ.subarray(0, 800); outQ = outQ.subarray(chunk.length); sentAhead += chunk.length;
      twilioWs.send(JSON.stringify({ event: 'media', streamSid, media: { payload: chunk.toString('base64') } }));
    }
  }, 50);
  const toAi = o => { if (ai?.readyState === 1 && started) ai.send(JSON.stringify(o)); else if (o.type !== 'session.input_audio.append') pendingIn.push(o) };
  const addText = (role, d) => {
    if (!d) return;
    const last = turns[turns.length - 1];
    if (last && last.role === role && !last.done) last.text += d; else { if (last) last.done = true; turns.push({ role, text: d.replace(/^\s+/, '') }) }
    if (role === 'user') {
      lastUserDelta = Date.now();
      // The caller is talking over Jarvis and he has stopped: drop what's still queued so they don't hear stale words.
      if (Date.now() - lastOut > 250 && (outQ.length || sentAhead)) { outQ = Buffer.alloc(0); sentAhead = 0; if (streamSid) twilioWs.send(JSON.stringify({ event: 'clear', streamSid })) }
    }
  };

  async function delegate(id) {
    const t0 = Date.now();
    while (Date.now() - lastUserDelta < 350 && Date.now() - t0 < 1200) await new Promise(r => setTimeout(r, 80));
    const asks = turns.slice(delegated).filter(t => t.role === 'user').map(t => t.text.trim()).filter(Boolean);
    delegated = turns.length;
    const text = asks.join(' ') || [...turns].reverse().find(t => t.role === 'user')?.text.trim() || '(The caller asked for something but the words were not caught. Ask them to repeat it.)';
    const context = turns.slice(-12, -1).map(t => (t.role === 'user' ? 'User: ' : 'Jarvis: ') + t.text.trim()).join('\n');
    let said = '';
    try { said = await converse({ sessionId: 'call:' + (streamSid || 'live'), text, channel: 'phone', live: true, name: env('MY_NAME'), context }) }
    catch (e) { log.error?.('[phone] brain failed', e.message); said = 'My brain link failed just then. Ask me again in a moment.' }
    toAi({ type: 'session.commentary.append', event_id: 'res_' + Date.now().toString(36), delegation_id: id, content: spokenNumbers(String(said || 'Done.')).slice(0, 1800) }); // amounts read as words, not digits
    turns.push({ role: 'assistant', text: '', done: true });
  }

  async function start(params) {
    const t = take(params?.t);
    if (!t) { log.warn?.('[phone] stream without a valid ticket'); return end('no valid ticket') }
    const day = await dayContext({}).catch(() => '');
    const session = openaiSession({ name: env('MY_NAME'), day, opener: t.say ? { say: t.say } : {}, phone: true });
    ai = new WebSocket(openaiUrl, { headers: { authorization: 'Bearer ' + env('OPENAI_API_KEY') } });
    ai.on('open', () => ai.send(JSON.stringify({ type: 'session.start', event_id: 'start', session })));
    ai.on('message', raw => {
      let ev; try { ev = JSON.parse(raw.toString()) } catch { return }
      switch (ev.type) {
        case 'session.started': started = true; while (pendingIn.length) ai.send(JSON.stringify(pendingIn.shift())); logEvent('phone', `live call ${t.say ? 'out' : 'in'} (${ev.session?.id || ''})`); return;
        case 'session.output_audio.delta': lastOut = Date.now(); outQ = Buffer.concat([outQ, Buffer.from(ev.delta || '', 'base64')]); return;
        case 'session.input_transcript.delta': return addText('user', ev.delta);
        case 'session.output_transcript.delta': return addText('assistant', ev.delta);
        case 'session.delegation.created': return void delegate(ev.delegation?.id);
        case 'session.closed': return end('session closed: ' + (ev.reason || ''));
        case 'error': log.warn?.('[phone] GPT-Live error', ev.error?.code, ev.error?.message); return;
      }
    });
    ai.on('close', () => end('GPT-Live closed'));
    ai.on('error', e => { log.error?.('[phone] GPT-Live socket', e.message); end('GPT-Live error') });
  }

  function end(why) {
    if (closed) return; closed = true;
    clearInterval(tick);
    log.log?.('[phone] call ended:', why);
    if (turns.length) saveTurns(turns.filter(t => t.text.trim()).map(t => ({ role: t.role, text: t.text.trim() })));
    try { if (ai?.readyState === 1) ai.send(JSON.stringify({ type: 'session.close' })) } catch {}
    setTimeout(() => { try { ai?.close() } catch {} }, 3000);
    try { twilioWs.close() } catch {}
  }

  twilioWs.on('message', raw => {
    let m; try { m = JSON.parse(raw.toString()) } catch { return }
    if (m.event === 'start') { streamSid = m.start?.streamSid || m.streamSid || ''; start(m.start?.customParameters || {}) }
    else if (m.event === 'media' && started) ai.send(JSON.stringify({ type: 'session.input_audio.append', audio: m.media.payload }));
    else if (m.event === 'stop') end('caller hung up');
  });
  twilioWs.on('close', () => end('Twilio stream closed'));
  return { end };
}

/** Accept Twilio's media stream WebSockets on the HTTP server at /voice/stream. */
export function attachPhoneStream(server) {
  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (req, socket, head) => {
    if (new URL(req.url, 'http://x').pathname !== '/voice/stream') return;
    wss.handleUpgrade(req, socket, head, ws => bridge(ws));
  });
  return wss;
}
