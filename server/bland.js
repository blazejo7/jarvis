// Jarvis on the phone through Bland AI: natural, low-latency voice with interruptions, instead of
// Twilio's say-then-listen turns. Bland runs the live conversation; anything that needs Jarvis's real
// brain (memory, tools, email, bookings...) goes through the ask_jarvis tool back to this server.
// Optional: set BLAND_API_KEY. Without it, calls use the Twilio line in phone.js.
import crypto from 'node:crypto';
import { converse, endSession } from './brain.js';
import { facts, logEvent } from './memory.js';
import { localTz, localCity } from './here.js';

const env = k => process.env[k] || '';
const API = process.env.BLAND_API_URL || 'https://api.bland.ai/v1';
export const blandReady = () => !!env('BLAND_API_KEY');
const base = () => (env('PUBLIC_URL') || (env('RAILWAY_PUBLIC_DOMAIN') ? 'https://' + env('RAILWAY_PUBLIC_DOMAIN') : '')).replace(/\/$/, '');
const TZ = () => localTz();
// Bland can't sign requests, so the tool and webhook URLs carry a secret derived from the server token.
const secret = () => crypto.createHash('sha256').update('bland:' + (env('JARVIS_TOKEN') || env('BLAND_API_KEY'))).digest('hex').slice(0, 32);
const safeEq = (a, b) => typeof a === 'string' && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const pinOk = p => !env('JARVIS_PHONE_PIN') || String(p || '').replace(/\D/g, '') === env('JARVIS_PHONE_PIN');

async function bland(path, body, method = 'POST') {
  const r = await fetch(API + path, { method, headers: { authorization: env('BLAND_API_KEY'), 'content-type': 'application/json' }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(20000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.status === 'error') throw new Error(`Bland ${r.status}: ${j.message || j.errors?.[0]?.message || JSON.stringify(j).slice(0, 200)}`);
  return j;
}

function persona(kind, message) {
  const now = new Date().toLocaleString('en-GB', { timeZone: TZ(), dateStyle: 'full', timeStyle: 'short' });
  const name = env('MY_NAME') || 'sir';
  return `You are Jarvis, ${name}'s personal AI assistant, like J.A.R.V.I.S. from Iron Man: calm, quick, dry British wit, warm. Speak in short spoken sentences, never lists. Local time: ${now}.
${kind === 'outbound' ? `You are calling ${name} yourself. Reason for the call: ${message}\nDeliver that first, briefly, then ask if there's anything they need.` : `${name} is calling you on your own phone line.${env('JARVIS_PHONE_PIN') ? ' Before using ask_jarvis, ask for their passcode and pass it as pin. If it is wrong, politely decline to help with anything personal.' : ''}`}
For anything beyond small talk (questions, their emails, calendar, reminders, alarms, bookings, notes, what you remember, the web, controlling their computer), call the ask_jarvis tool with their request in their own words and speak its answer naturally. Never invent personal facts; ask_jarvis knows them. If ask_jarvis says something needs approval, read the question back and pass their yes or no to ask_jarvis.
Things you already know about them: ${facts().slice(-25).join('; ') || 'not much yet'}.
When they say goodbye or that's all, say a short goodbye and end the call.`;
}

const tool = (kind, key) => ({
  name: 'ask_jarvis',
  description: "Jarvis's full brain: memory, tools, email, calendar, reminders, alarms, bookings, web and computer control. Use for any real request.",
  url: `${base()}/bland/ask?k=${secret()}&c=${key}`,
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: { request: '{{input.request}}', pin: kind === 'inbound' ? '{{input.pin}}' : '' },
  input_schema: {
    example: { speech: 'One moment.', request: 'what is on my calendar tomorrow', ...(kind === 'inbound' ? { pin: '1234' } : {}) },
    type: 'object',
    properties: { speech: 'string', request: "the user's request in their own words", ...(kind === 'inbound' ? { pin: 'the passcode they gave, digits only' } : {}) },
  },
  speech: 'One moment.',
  response: { answer: '$.answer' },
});

/** Jarvis calls the owner (alarms, briefings, alerts, finished jobs). Returns the Bland call id. */
export async function blandCall(message, to = env('MY_PHONE_NUMBER').replace(/[\s\-().]/g, '')) {
  if (!blandReady() || !to || !base()) throw new Error('Bland calling needs BLAND_API_KEY, MY_PHONE_NUMBER and a public URL');
  const key = 'out' + crypto.randomBytes(6).toString('hex');
  const r = await bland('/calls', {
    phone_number: to,
    ...(env('BLAND_PHONE_NUMBER') ? { from: env('BLAND_PHONE_NUMBER') } : {}),
    task: persona('outbound', message),
    first_sentence: String(message).slice(0, 400),
    voice: env('BLAND_VOICE') || undefined,
    tools: [tool('outbound', key)],
    webhook: `${base()}/bland/done?k=${secret()}`,
    max_duration: 15,
    record: false,
    metadata: { jarvis: 'outbound' },
  });
  logEvent('phone', 'outgoing call (Bland): ' + message);
  return r.call_id;
}

/** Point Jarvis's own Bland number at this server so calling it reaches Jarvis. */
export async function wireBlandNumber() {
  if (!blandReady() || !env('BLAND_PHONE_NUMBER') || !base()) return;
  try {
    await bland('/inbound/' + encodeURIComponent(env('BLAND_PHONE_NUMBER')), {
      prompt: persona('inbound'),
      first_sentence: 'Jarvis here. What can I do for you?',
      voice: env('BLAND_VOICE') || undefined,
      tools: [tool('inbound', 'in')],
      webhook: `${base()}/bland/done?k=${secret()}`,
      timezone: TZ(),
      max_duration: 30,
      record: false,
    });
    console.log('Bland number wired to Jarvis');
  } catch (e) { console.error('Bland wiring failed:', e.message) }
}

export function mountBland(app) {
  // Bland's ask_jarvis tool: run the request through the real brain (same memory and tools as every channel).
  app.post('/bland/ask', async (req, res) => {
    if (!safeEq(req.query.k, secret())) return res.status(403).json({ answer: 'Access denied.' });
    const b = req.body || {}, c = String(req.query.c || 'call').slice(0, 20);
    if (c === 'in' && !pinOk(b.pin)) return res.json({ answer: 'That passcode is not right, so I cannot help with personal matters on this call.' });
    const text = String(b.request || '').slice(0, 2000).trim();
    if (!text) return res.json({ answer: 'What would you like me to do?' });
    try {
      const answer = await Promise.race([
        converse({ sessionId: 'bland:' + c, text, channel: 'phone', name: env('MY_NAME') }),
        new Promise(r => setTimeout(() => r("I'm still working on that. I'll message you when it's done."), 25000)),
      ]);
      res.json({ answer: answer || 'Done.' });
    } catch (e) { console.error('bland ask', e.message); res.json({ answer: 'My systems hiccupped. Could you say that again?' }) }
  });
  // Post-call webhook: keep a summary of the call in memory, and end the brain session.
  app.post('/bland/done', (req, res) => {
    if (!safeEq(req.query.k, secret())) return res.status(403).end();
    const b = req.body || {};
    const summary = b.summary || (b.concatenated_transcript || '').slice(0, 400);
    if (summary) logEvent('phone', `call ${b.inbound ? 'from' : 'to'} owner (${Math.round((b.call_length || 0) * 60)}s): ${summary}`);
    endSession('bland:in');
    res.json({ ok: true });
  });
}
