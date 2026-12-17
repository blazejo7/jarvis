// Google accounts via OAuth: Gmail (REST) and Google Calendar.
// Needs a Google Cloud OAuth client (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET, or saved in the vault
// as "google:client"). Set the consent screen to "In production" so refresh tokens don't expire after 7 days.
import crypto from 'node:crypto';
import nodemailer from 'nodemailer';

const composer = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'unix' }); // builds MIME, sends nothing
import * as vault from '../vault.js';
import * as accounts from './accounts.js';
import { localTz, localCity } from '../here.js';

export const SCOPES = ['openid', 'email', 'https://www.googleapis.com/auth/gmail.modify', 'https://www.googleapis.com/auth/calendar.events', 'https://www.googleapis.com/auth/calendar.readonly'];
const states = new Map(); // state -> { at, label }

export function client() {
  const v = vault.get('google:client') || {};
  return { id: process.env.GOOGLE_CLIENT_ID || v.client_id, secret: process.env.GOOGLE_CLIENT_SECRET || v.client_secret };
}
export const configured = () => !!(client().id && client().secret);

export function authUrl(base, label) {
  const { id } = client();
  if (!id) throw new Error('Google OAuth client is not set up yet (GOOGLE_CLIENT_ID).');
  const state = crypto.randomBytes(16).toString('hex');
  states.set(state, { at: Date.now(), label });
  const q = new URLSearchParams({ client_id: id, redirect_uri: base + '/oauth/google/callback', response_type: 'code', scope: SCOPES.join(' '), access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state });
  return 'https://accounts.google.com/o/oauth2/v2/auth?' + q;
}

export async function handleCallback(base, { code, state, error }) {
  const s = states.get(state);
  states.delete(state);
  if (!s || Date.now() - s.at > 15 * 60 * 1000) throw new Error('Sign-in link expired. Start again from Jarvis.');
  if (error) throw new Error(error);
  const { id, secret } = client();
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ code, client_id: id, client_secret: secret, redirect_uri: base + '/oauth/google/callback', grant_type: 'authorization_code' }) });
  const t = await r.json();
  if (!r.ok) throw new Error(t.error_description || t.error || 'token exchange failed');
  const who = await (await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { authorization: 'Bearer ' + t.access_token } })).json();
  return accounts.save({ type: 'google', id: 'google-' + who.email, label: s.label || who.email, address: who.email, refresh_token: t.refresh_token, access_token: t.access_token, expires: Date.now() + (t.expires_in - 60) * 1000 });
}

async function token(a) {
  if (a.access_token && a.expires > Date.now()) return a.access_token;
  const { id, secret } = client();
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ client_id: id, client_secret: secret, refresh_token: a.refresh_token, grant_type: 'refresh_token' }) });
  const t = await r.json();
  if (!r.ok) throw new Error(`Google sign-in for ${a.address} needs renewing (${t.error}). Reconnect it in Connections.`);
  a.access_token = t.access_token; a.expires = Date.now() + (t.expires_in - 60) * 1000;
  accounts.update(a.id, { access_token: a.access_token, expires: a.expires });
  return a.access_token;
}

export async function api(a, url, init = {}) {
  const r = await fetch(url, { ...init, headers: { authorization: 'Bearer ' + (await token(a)), 'content-type': 'application/json', ...(init.headers || {}) } });
  if (r.status === 204) return {};
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Google ${r.status}: ${j.error?.message || 'request failed'}`);
  return j;
}

// ---- Gmail ----
const G = 'https://gmail.googleapis.com/gmail/v1/users/me';
const header = (m, n) => m.payload?.headers?.find(h => h.name.toLowerCase() === n)?.value || '';
const b64 = s => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');

function bodyText(part) {
  if (!part) return '';
  if (part.mimeType === 'text/plain' && part.body?.data) return b64(part.body.data);
  for (const p of part.parts || []) { const t = bodyText(p); if (t) return t }
  if (part.mimeType === 'text/html' && part.body?.data) return htmlToText(b64(part.body.data));
  return '';
}
export const htmlToText = h => h.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>|<\/p>|<\/div>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\n{3,}/g, '\n\n').trim();

export async function gmailSearch(a, { query = 'in:inbox', unread_only = false, limit = 10 }) {
  const q = (query || 'in:inbox') + (unread_only ? ' is:unread' : '');
  const list = await api(a, `${G}/messages?` + new URLSearchParams({ q, maxResults: String(Math.min(limit || 10, 25)) }));
  return Promise.all((list.messages || []).map(async ({ id }) => {
    const m = await api(a, `${G}/messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject&metadataHeaders=Date`);
    return { account: a.label, id, from: header(m, 'from'), to: header(m, 'to'), subject: header(m, 'subject'), date: header(m, 'date'), unread: (m.labelIds || []).includes('UNREAD'), snippet: m.snippet };
  }));
}
export async function gmailRead(a, id) {
  const m = await api(a, `${G}/messages/${encodeURIComponent(id)}?format=full`);
  return { account: a.label, id, threadId: m.threadId, messageId: header(m, 'message-id'), from: header(m, 'from'), to: header(m, 'to'), cc: header(m, 'cc'), subject: header(m, 'subject'), date: header(m, 'date'), body: bodyText(m.payload).slice(0, 12000) };
}
export async function gmailSend(a, { to, cc, subject, body, reply_to_id }) {
  let threadId, headers = {};
  if (reply_to_id) {
    const orig = await gmailRead(a, reply_to_id);
    threadId = orig.threadId;
    headers = { 'In-Reply-To': orig.messageId, References: orig.messageId };
  }
  const { message: raw } = await composer.sendMail({ from: a.address, to, cc: cc || undefined, subject, text: body, headers });
  const r = await api(a, `${G}/messages/send`, { method: 'POST', body: JSON.stringify({ raw: raw.toString('base64url'), threadId }) });
  return { sent: true, id: r.id };
}
export const gmailTrash = (a, id) => api(a, `${G}/messages/${encodeURIComponent(id)}/trash`, { method: 'POST' }).then(() => ({ trashed: true }));

// ---- Google Calendar ----
const C = 'https://www.googleapis.com/calendar/v3';
export async function calList(a, { from, to, query }) {
  const q = new URLSearchParams({ timeMin: from, timeMax: to, singleEvents: 'true', orderBy: 'startTime', maxResults: '50' });
  if (query) q.set('q', query);
  const j = await api(a, `${C}/calendars/primary/events?` + q);
  return (j.items || []).map(e => ({ calendar: a.label, id: e.id, title: e.summary, start: e.start?.dateTime || e.start?.date, end: e.end?.dateTime || e.end?.date, location: e.location, attendees: (e.attendees || []).map(x => x.email), link: e.hangoutLink }));
}
export async function calCreate(a, { title, start, end, location, description, attendees = [] }) {
  const tz = localTz();
  const e = await api(a, `${C}/calendars/primary/events`, { method: 'POST', body: JSON.stringify({ summary: title, location, description, start: { dateTime: start, timeZone: tz }, end: { dateTime: end, timeZone: tz }, attendees: attendees.map(email => ({ email })) }) });
  return { created: true, id: e.id, link: e.htmlLink };
}
export const calDelete = (a, id) => api(a, `${C}/calendars/primary/events/${encodeURIComponent(id)}`, { method: 'DELETE' }).then(() => ({ deleted: true }));
