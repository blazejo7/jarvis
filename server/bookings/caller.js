// Jarvis rings a business (restaurant, salon, garage, hotel desk) and books by voice, then reports back.
// Uses the same Twilio number as the phone line. Every call is approved by Szymon first, and on the
// call Jarvis never agrees to pay, gives card details, or commits to anything outside the request.
import twilio from 'twilio';
import Anthropic from '@anthropic-ai/sdk';
import { verifyTwilio, phoneReady } from '../phone.js';
import * as ledger from './ledger.js';

const env = k => process.env[k] || '';
const VOICE = { voice: env('TWILIO_VOICE') || 'Polly.Brian', language: 'en-GB' };
const base = () => (env('PUBLIC_URL') || (env('RAILWAY_PUBLIC_DOMAIN') ? 'https://' + env('RAILWAY_PUBLIC_DOMAIN') : '')).replace(/\/$/, '');
const MODEL = process.env.CALLER_MODEL || process.env.VOICE_MODEL || 'claude-haiku-5-5';
const MAX_TURNS = 14;
const jobs = new Map(); // job id -> { bookingId, request, business, transcript: [] }
let claude;

export const callerReady = () => phoneReady() && !!base();
export const E164 = /^\+[1-9]\d{6,14}$/;

function system(job) {
  const me = env('MY_NAME') || 'my client';
  return `You are Jarvis, an AI assistant phoning ${job.business} on behalf of ${me}. You are on a live phone call; your words are spoken aloud.
Goal: ${job.request}
Details you may share: the name "${me}"${job.share_number && env('MY_PHONE_NUMBER') ? ` and the callback number ${env('MY_PHONE_NUMBER').replace(/(\d)(?=(\d{3})+$)/g, '$1 ')}` : ''}.
Rules: be brief, warm and polite, one or two short sentences per turn. Say you are an automated assistant if asked.
If the exact request is not possible, ask what is closest (other times within an hour either way are fine) but do not accept anything further from the goal; say ${me} will call back.
Never agree to pay, a deposit, a cancellation fee or card details: say ${me} will handle payment directly. Never invent details you were not given.
When the call is finished (booked, refused, or nothing more to do), say goodbye and end your reply with [[END: one-line outcome, including any time, name or reference they gave]].`;
}

async function think(job) {
  claude ||= new Anthropic();
  const res = await claude.messages.create({
    model: MODEL, max_tokens: 300, output_config: { effort: 'low' }, system: system(job),
    messages: job.transcript.length ? job.transcript : [{ role: 'user', content: '(The call has connected. Someone answered. Open the conversation.)' }],
  });
  return res.content.filter(b => b.type === 'text').map(b => b.text).join(' ').trim();
}

const gather = vr => vr.gather({ input: 'speech', method: 'POST', speechTimeout: 'auto', language: 'en-GB', actionOnEmptyResult: true });

function finish(job, outcome, status = 'done') {
  if (job.closed) return;
  job.closed = true;
  ledger.update(job.bookingId, { status, outcome, transcript: job.transcript.map(m => `${m.role === 'user' ? 'Them' : 'Jarvis'}: ${m.content}`).join('\n').slice(-4000) });
  // Tell Szymon by text message, so he hears back even if Jarvis is closed.
  textMe(`Jarvis: call to ${job.business}: ${outcome}`).catch(e => console.error('outcome sms failed', e.message));
}

/** Texts Szymon's own mobile (never anyone else). Resolves false when the phone line is not set up. */
export async function textMe(body) {
  if (!env('MY_PHONE_NUMBER') || !phoneReady()) return false;
  await twilio(env('TWILIO_ACCOUNT_SID'), env('TWILIO_AUTH_TOKEN')).messages.create({ to: env('MY_PHONE_NUMBER'), from: env('TWILIO_PHONE_NUMBER'), body: String(body).slice(0, 1500) });
  return true;
}

async function speakTurn(job, res) {
  const vr = new twilio.twiml.VoiceResponse();
  let reply = '';
  try { reply = await Promise.race([think(job), new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 11000))]) }
  catch { reply = 'Sorry, could you say that once more?' }
  const end = reply.match(/\[\[END:\s*([\s\S]*?)\]\]/);
  const spoken = reply.replace(/\[\[END:[\s\S]*?\]\]/, '').trim();
  job.transcript.push({ role: 'assistant', content: spoken || '...' });
  if (spoken) vr.say(VOICE, spoken);
  if (end || job.transcript.length >= MAX_TURNS * 2) { vr.hangup(); finish(job, end ? end[1].trim() : 'Call ran long; ended without a clear answer.') }
  else gather(vr);
  res.type('text/xml').send(vr.toString());
}

export function mountCaller(app) {
  app.post('/voice/agent', verifyTwilio, async (req, res) => {
    const job = jobs.get(String(req.query.job));
    if (!job || job.closed) { const vr = new twilio.twiml.VoiceResponse(); vr.hangup(); return res.type('text/xml').send(vr.toString()) }
    const heard = (req.body.SpeechResult || '').trim();
    if (job.started) {
      // Keep strict user/assistant alternation for the model.
      const last = job.transcript.at(-1);
      const text = heard || '(silence)';
      if (last?.role === 'user') last.content += ' ' + text; else job.transcript.push({ role: 'user', content: text });
    }
    job.started = true;
    await speakTurn(job, res);
  });
  app.post('/voice/agent/status', verifyTwilio, (req, res) => {
    const job = jobs.get(String(req.query.job));
    if (job && !job.closed) finish(job, req.body.CallStatus === 'completed' ? 'They hung up before anything was agreed.' : `Call ${req.body.CallStatus || 'failed'} (no answer or busy).`, 'failed');
    res.status(204).end();
  });
}

/** Places the call. Returns the ledger entry; the outcome arrives later (ledger + SMS). */
export async function placeCall({ business, phone, request, share_number = true }) {
  if (!callerReady()) throw new Error('My phone line is not set up yet, so I cannot make calls.');
  if (!E164.test(phone)) throw new Error('I need the number in international format, like +442071234567.');
  const entry = ledger.record({ kind: 'call', provider: 'phone', status: 'calling', summary: `Call ${business}: ${request}`, business, phone });
  const id = entry.id;
  jobs.set(id, { bookingId: id, business, request, share_number, transcript: [] });
  const client = twilio(env('TWILIO_ACCOUNT_SID'), env('TWILIO_AUTH_TOKEN'));
  const call = await client.calls.create({
    to: phone, from: env('TWILIO_PHONE_NUMBER'),
    url: `${base()}/voice/agent?job=${id}`, method: 'POST',
    statusCallback: `${base()}/voice/agent/status?job=${id}`, statusCallbackEvent: ['completed'], statusCallbackMethod: 'POST',
    timeLimit: 600,
  });
  ledger.update(id, { callSid: call.sid });
  return { booking_id: id, status: 'calling', note: 'The call is under way. I will text you the outcome, and you can ask me for it.', say: `Calling ${business} now. I'll let you know how it goes.` };
}
