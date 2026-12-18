// Jarvis's phone line (Twilio). You call its number and talk; it can call you.
// No dead air: while the brain thinks, Jarvis says a filler line, then gives the answer.
import twilio from 'twilio';
import { converse, compose, endSession } from './brain.js';
import { logEvent } from './memory.js';
import '../skills/spoken-numbers.js'; // sets globalThis.spokenNumbers (shared with the browser)
const spokenNumbers = t => globalThis.spokenNumbers(t);
import { blandReady, blandCall } from './bland.js';
import { phoneLiveReady, streamTwiml } from './phone-live.js';
import { registerTools } from './tools.js';
import { kv } from './memory.js';
import { localTz, localCity } from './here.js';

const env = k => process.env[k] || '';
// Phone numbers as typed into Railway ("+44 07700 900123", "07700900123", "+44(0)7700...") -> E.164, which Twilio needs
// (it rejected the raw value with 13224 "invalid phone number"). A leading 0 without a country code is taken as UK.
export function e164(raw) {
  let n = String(raw || '').trim().replace(/[\s\-().]/g, '');
  if (!n) return '';
  if (n.startsWith('00')) n = '+' + n.slice(2);
  if (!n.startsWith('+')) n = n.startsWith('0') ? '+44' + n.slice(1) : '+' + n;
  n = n.replace(/^\+(44|66|48|61|353|33|49|39|34)0/, '+$1'); // national trunk 0 after the country code
  return /^\+\d{8,15}$/.test(n) ? n : String(raw || '').trim();
}
const MINE = () => e164(env('MY_PHONE_NUMBER'));
const VOICE = { voice: env('TWILIO_VOICE') || 'Polly.Brian', language: 'en-GB' };
const FILLERS = ['One moment.', 'Right away.', 'Let me check.', 'On it.', 'Give me a second.'];
const pending = new Map(); // CallSid -> Promise<reply>
// Last phone problem and what happened, shown on /api/health (no secrets).
export const phoneStatus = { last: '', at: 0, webhook: '', call: kv.get('phoneLastCall') || '' };
const note = msg => { phoneStatus.last = String(msg).slice(0, 300); phoneStatus.at = Date.now(); console.log('[phone]', phoneStatus.last) };

// Can Jarvis ring the owner? Bland AI (natural voice) if BLAND_API_KEY is set, else the Twilio line.
export const canCallMe = () => !!env('MY_PHONE_NUMBER') && (blandReady() || phoneReady());
export const phoneReady = () => !!(env('TWILIO_ACCOUNT_SID') && env('TWILIO_AUTH_TOKEN') && env('TWILIO_PHONE_NUMBER'));
const base = () => (env('PUBLIC_URL') || (env('RAILWAY_PUBLIC_DOMAIN') ? 'https://' + env('RAILWAY_PUBLIC_DOMAIN') : '')).replace(/\/$/, '');

// Only accept requests Twilio really signed.
export function verifyTwilio(req, res, next) {
  if (env('TWILIO_SKIP_VERIFY') === '1') return next(); // local testing only
  const ok = twilio.validateRequest(env('TWILIO_AUTH_TOKEN'), req.get('x-twilio-signature') || '', base() + req.originalUrl, req.body || {});
  return ok ? next() : res.status(403).send('bad signature');
}

const gather = (vr, prompt) => {
  const g = vr.gather({ input: 'speech', action: '/voice/turn', method: 'POST', speechTimeout: 'auto', language: 'en-GB', actionOnEmptyResult: true });
  if (prompt) g.say(VOICE, prompt);
  return vr;
};
const send = (res, vr) => res.type('text/xml').send(vr.toString());
const isOwner = from => !env('MY_PHONE_NUMBER') || e164(from) === MINE();

export function mountPhone(app) {
  app.post('/voice/incoming', verifyTwilio, (req, res) => {
    const vr = new twilio.twiml.VoiceResponse();
    if (!isOwner(req.body.From)) { vr.say(VOICE, 'This is a private line. Goodbye.'); vr.hangup(); return send(res, vr) }
    logEvent('phone', 'incoming call');
    // Live voice on the phone: same Jarvis as on screen, answers instantly and can be interrupted.
    if (phoneLiveReady()) return res.type('text/xml').send(streamTwiml());
    const h = Number(new Date().toLocaleString('en-GB', { hour: 'numeric', hour12: false, timeZone: localTz() }));
    send(res, gather(vr, `${h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'}. Jarvis here. What can I do for you?`));
  });

  app.post('/voice/turn', verifyTwilio, (req, res) => {
    const sid = req.body.CallSid, said = (req.body.SpeechResult || '').trim();
    const vr = new twilio.twiml.VoiceResponse();
    if (!said) return send(res, gather(vr, 'Are you still there?'));
    if (/^(bye|goodbye|that'?s all|hang up|nothing)\b/i.test(said)) { vr.say(VOICE, 'Very good. Goodbye.'); vr.hangup(); endSession('call:' + sid); return send(res, vr) }
    // Start thinking now, answer straight away with a filler so there is no silence.
    pending.set(sid, converse({ sessionId: 'call:' + sid, text: said, channel: 'phone', name: env('MY_NAME') }).catch(() => 'Apologies, my systems hiccupped. Could you say that again?'));
    vr.say(VOICE, FILLERS[Math.floor(Math.random() * FILLERS.length)]);
    vr.redirect({ method: 'POST' }, '/voice/answer');
    send(res, vr);
  });

  app.post('/voice/answer', verifyTwilio, async (req, res) => {
    const sid = req.body.CallSid, vr = new twilio.twiml.VoiceResponse();
    const p = pending.get(sid);
    if (!p) return send(res, gather(vr, 'What else can I do?'));
    const reply = await Promise.race([p, new Promise(r => setTimeout(() => r(null), 9000))]);
    if (reply === null) { vr.say(VOICE, 'Still working on it.'); vr.redirect({ method: 'POST' }, '/voice/answer'); return send(res, vr) }
    pending.delete(sid);
    vr.say(VOICE, spokenNumbers(reply || 'Done.'));
    send(res, gather(vr));
  });
}

// Jarvis calls you. Used by /api/call-me and the daily briefing.
export async function callMe(message, { plain = false } = {}) {
  if (blandReady() && env('PHONE_PROVIDER') !== 'twilio') {
    try { return await blandCall(message) } catch (e) { if (!phoneReady()) throw e; console.error('Bland call failed, using Twilio:', e.message) }
  }
  if (!phoneReady() || !env('MY_PHONE_NUMBER') || !base()) throw new Error('phone not configured');
  let twiml;
  if (phoneLiveReady() && !plain) twiml = streamTwiml({ say: message });
  else { const vr = new twilio.twiml.VoiceResponse(); vr.say(VOICE, spokenNumbers(message)); gather(vr, 'Anything you need?'); twiml = vr.toString() }
  const client = twilio(env('TWILIO_ACCOUNT_SID'), env('TWILIO_AUTH_TOKEN'));
  let call;
  try { call = await client.calls.create({ to: MINE(), from: e164(env('TWILIO_PHONE_NUMBER')), twiml }) }
  catch (e) { note('call failed: ' + (e.code ? e.code + ' ' : '') + e.message); throw e }
  logEvent('phone', 'outgoing call: ' + message); note('called you (' + call.sid + ')');
  return call.sid;
}

// Optional daily briefing call, e.g. DAILY_BRIEFING_TIME=08:00 (in TZ).
export function scheduleBriefing(getBrief) {
  const at = env('DAILY_BRIEFING_TIME');
  if (!at || !canCallMe()) return;
  let lastDay = '';
  setInterval(async () => {
    const now = new Date().toLocaleString('en-GB', { timeZone: localTz(), hour: '2-digit', minute: '2-digit', day: '2-digit', hour12: false });
    const [day, hm] = now.split(', ');
    if (hm !== at || day === lastDay) return;
    lastDay = day;
    try { await callMe((getBrief && await getBrief().catch(() => '')) || await compose('Give me a cheerful 30 second morning briefing: the date, a motivating line, and anything you remember I care about.')) }
    catch (e) { console.error('briefing failed', e.message) }
  }, 20000);
}

// On start, point Jarvis's number at this server so nobody has to paste webhook URLs.
export async function wireNumber() {
  if (!phoneReady() || !base()) return;
  try {
    const client = twilio(env('TWILIO_ACCOUNT_SID'), env('TWILIO_AUTH_TOKEN'));
    const [num] = await client.incomingPhoneNumbers.list({ phoneNumber: e164(env('TWILIO_PHONE_NUMBER')), limit: 1 });
    if (!num) return note('Twilio number not found on this account: ' + env('TWILIO_PHONE_NUMBER'));
    const voiceUrl = base() + '/voice/incoming';
    if (num.voiceUrl !== voiceUrl) { await client.incomingPhoneNumbers(num.sid).update({ voiceUrl, voiceMethod: 'POST' }); console.log('Phone number wired to', voiceUrl) }
    phoneStatus.webhook = voiceUrl;
  } catch (e) { note('could not set the number\'s webhook: ' + e.message) }
}

// "Jarvis, call me": he rings your mobile and carries on the conversation there.
registerTools([{
  name: 'call_me',
  description: 'Phone the user on their mobile now (e.g. "call me", "ring me", "give me a call in a sec"). message: what to open the call with, briefly.',
  input_schema: { type: 'object', properties: { message: { type: 'string' } } },
  enabled: () => canCallMe(),
  async run({ message = '' }) { const sid = await callMe(String(message || 'You asked me to call.').slice(0, 500)); return { ok: true, callSid: sid, say: 'Calling you now.' } },
}]);

// Test call until the live phone line has really worked once (Szymon 2026-12-17: "it can call me whenever").
// The flag is set only after Twilio reports the call connected, so a deploy that restarts mid-wait just tries again.
// Each attempt's outcome (Twilio status and error code) shows on /api/health as phoneLast.
export function firstCallTest(delay = 20e3) {
  if (kv.get('phoneLiveOk')) return;
  if (!canCallMe() || !phoneLiveReady() || !base()) return note(`test call skipped: ${!env('MY_PHONE_NUMBER') ? 'MY_PHONE_NUMBER missing' : !phoneReady() ? 'Twilio vars missing' : !base() ? 'no public URL' : 'live voice off'}`);
  const day = new Date().toISOString().slice(0, 10), tries = kv.get('phoneTestTries5') || {};
  if ((tries[day] || 0) >= 12) return; // enough for one day
  setTimeout(async () => {
    if (kv.get('phoneLiveOk')) return;
    kv.set('phoneTestTries5', { [day]: (tries[day] || 0) + 1 });
    let sid;
    try { sid = await callMe('This is your test call on my new phone line, using my live voice. Talk to me like on the screen, and tell me how I sound.') }
    catch (e) { note('test call failed: ' + (e.code ? e.code + ' ' : '') + e.message + (e.moreInfo ? ' ' + e.moreInfo : '')); return firstCallTest(15 * 60e3) }
    setTimeout(async () => {
      try {
        const c = await twilio(env('TWILIO_ACCOUNT_SID'), env('TWILIO_AUTH_TOKEN')).calls(sid).fetch();
        let why = '';
        if (c.status === 'failed' || c.status === 'canceled') {
          // Twilio's debugger says why (e.g. 13227 geo permissions, 21219 trial unverified number).
          try { const al = await twilio(env('TWILIO_ACCOUNT_SID'), env('TWILIO_AUTH_TOKEN')).monitor.v1.alerts.list({ limit: 3 }); why = (al.length ? '' : 'no Twilio alerts') + al.slice(0, 3).map(a => `${a.errorCode} ${a.dateCreated ? new Date(a.dateCreated).toISOString().slice(11, 16) : ''}: ${String(a.alertText || '').replace(/\s+/g, ' ').slice(0, 160)}`).join(' | ') } catch (e) { why = 'alerts unreadable: ' + e.message }
        }
        // Account + number facts that explain an instant failure (no secrets, no full numbers).
        try {
          const tw = twilio(env('TWILIO_ACCOUNT_SID'), env('TWILIO_AUTH_TOKEN'));
          const acct = await tw.api.v2010.accounts(env('TWILIO_ACCOUNT_SID')).fetch();
          try { const b = await tw.balance.fetch(); why += ` | balance ${b.balance} ${b.currency}` } catch (e) { why += ' | balance n/a' }
          const ids = await tw.outgoingCallerIds.list({ limit: 50 }).catch(() => []);
          const mine = MINE();
          const tail = x => String(x || '').slice(-3);
          why += ` | account ${acct.type}/${acct.status}; called ${String(c.to || '').slice(0, 4)}…${tail(c.to)} (${String(c.to || '').length} chars) from …${tail(c.from)}; verified caller IDs ${ids.length}${acct.type === 'Trial' ? `, mine verified: ${ids.some(i => i.phoneNumber === mine)}` : ''}; raw MY_PHONE_NUMBER ${env('MY_PHONE_NUMBER').length} chars${/[^+\d]/.test(env('MY_PHONE_NUMBER')) ? ' with spaces/symbols' : ''}`;
          // The carrier's reason: SIP response / Q.850 cause from Voice Insights, plus Twilio's own call events.
          try { const sm = await tw.insights.v1.calls(sid).summary().fetch(); const p = sm.properties || {}, ce = sm.carrierEdge?.properties || sm.carrier_edge?.properties || {};
            why += ` | insights: ${sm.callState || ''} sip ${p.last_sip_response_num || p.lastSipResponseNum || ce.last_sip_response_num || '?'} q850 ${ce.q850_cause || p.q850_cause || '?'} disconnected by ${p.disconnected_by || '?'} ${p.direction || ''}` } catch (e) { why += ' | insights n/a: ' + e.message.slice(0, 80) }
          try { const ns = await tw.calls(sid).notifications.list({ limit: 3 }); why += ' | call notices: ' + (ns.map(n => `${n.errorCode} ${decodeURIComponent(String(n.messageText || '').replace(/\+/g, ' ')).slice(0, 160)}`).join(' ; ') || 'none') } catch (e) { why += ' | notices n/a: ' + e.message.slice(0, 60) }
          setTimeout(async () => { try { const sm = await tw.insights.v1.calls(sid).summary().fetch(); phoneStatus.call += ` | insights(3m): ${JSON.stringify({ state: sm.callState, p: sm.properties, edge: sm.carrierEdge?.properties }).slice(0, 400)}`; kv.set('phoneLastCall', phoneStatus.call) } catch (e) { phoneStatus.call += ' | insights(3m) n/a' } }, 180e3);
          try { const evs = await tw.calls(sid).events.list({ limit: 5 }); why += ' | events: ' + evs.map(ev => `${ev.request?.method || ''} ${String(ev.request?.url || '').replace(/^https?:\/\/[^/]+/, '')} -> ${ev.response?.response_code || ev.response?.responseCode || ''}`).join(' ; ') } catch (e) { why += ' | events n/a' }
          const al = await tw.monitor.v1.alerts.list({ startDate: new Date(Date.now() - 3600e3), limit: 5 }).catch(() => []);
          if (al.length) why += ' | alerts last hour: ' + al.map(a => `${a.errorCode} ${String(a.alertText || '').replace(/\s+/g, ' ').slice(0, 120)}`).join(' ; ');
          else why += ' | no alerts in the last hour';
        } catch (e) { why += ' | account check failed: ' + e.message }
        const cc = (MINE().match(/^\+\d{1,3}/) || ['not +international'])[0].slice(0, 4);
        phoneStatus.call = `${new Date().toISOString().slice(11, 16)} ${c.status}${c.errorCode ? ' ' + c.errorCode : ''}${why ? ' | ' + why : ''}`; kv.set('phoneLastCall', phoneStatus.call);
        note(`test call ${sid}: ${c.status}${c.errorCode ? ' error ' + c.errorCode + ' ' + (c.errorMessage || '') : ''}${c.duration ? ' ' + c.duration + 's' : ''} to ${cc}...${why ? ' | ' + why : ''}`);
        if (c.status === 'in-progress' || (c.status === 'completed' && +c.duration > 0)) kv.set('phoneLiveOk', Date.now());
        else {
          // Isolate the cause: is the number itself OK (Twilio Lookup), and does a plain spoken call (no live stream) ring?
          try { const lk = await twilio(env('TWILIO_ACCOUNT_SID'), env('TWILIO_AUTH_TOKEN')).lookups.v2.phoneNumbers(MINE()).fetch(); phoneStatus.call += ` | lookup: valid ${lk.valid}${lk.validationErrors?.length ? ' ' + lk.validationErrors.join(',') : ''} ${lk.countryCode || ''}` } catch (e) { phoneStatus.call += ' | lookup n/a: ' + e.message.slice(0, 60) }
          if (!kv.get('plainProbe')) {
            kv.set('plainProbe', Date.now());
            try {
              const psid = await callMe('Quick test from Jarvis. If you can hear this, the phone line works.', { plain: true });
              setTimeout(async () => { try { const pc = await twilio(env('TWILIO_ACCOUNT_SID'), env('TWILIO_AUTH_TOKEN')).calls(psid).fetch(); phoneStatus.call += ` | plain call: ${pc.status} ${pc.duration || 0}s${pc.errorCode ? ' ' + pc.errorCode : ''}`; kv.set('phoneLastCall', phoneStatus.call) } catch {} }, 60e3);
            } catch (e) { phoneStatus.call += ' | plain call rejected: ' + (e.code || '') + ' ' + e.message.slice(0, 80) }
          }
          kv.set('phoneLastCall', phoneStatus.call);
          firstCallTest(15 * 60e3);
        }
      } catch (e) { note('test call status unknown: ' + e.message) }
    }, 75e3);
  }, delay);
}
