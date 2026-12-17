// Google accounts via OAuth: Gmail (REST) and Google Calendar.
// Needs a Google Cloud OAuth client (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET, or saved in the vault
// as "google:client"). Set the consent screen to "In production" so refresh tokens don't expire after 7 days.
import crypto from 'node:crypto';
import nodemailer from 'nodemailer';

const composer = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'unix' }); // builds MIME, sends nothing
import * as vault from '../vault.js';
import * as accounts from './accounts.js';
import { localTz } from '../here.js';
import { toRfc3339 } from './util.js';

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
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ code, client_id: id, client_secret: secret, redirect_uri: base + '/oauth/google/callback', grant_type: 'authorization_code' }), signal: AbortSignal.timeout(15000) });
  const t = await r.json();
  if (!r.ok) throw new Error(t.error_description || t.error || 'token exchange failed');
  const who = await (await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { authorization: 'Bearer ' + t.access_token }, signal: AbortSignal.timeout(15000) })).json();
  const saved = accounts.save({ type: 'google', id: 'google-' + who.email, label: s.label || who.email, address: who.email, refresh_token: t.refresh_token, access_token: t.access_token, expires: Date.now() + (t.expires_in - 60) * 1000 });
  fresh.delete(saved.id); // a re-sign-in replaces any cached token from the old grant
  return saved;
}

// One refresh per account at a time: a brief fans out ~10 Gmail calls at once, and each used to refresh on its own.
const fresh = new Map(); // account id -> { token, expires } (env/read-only accounts can't be written back)
const refreshing = new Map();
const who = a => a.address || a.label || 'Google';
export const reconnect = (a, why) => Object.assign(new Error(`Gmail ${who(a)} needs reconnecting (${why}). Sign in again on the Connections page.`), { reconnect: true });

async function token(a, force = false) {
  const hit = fresh.get(a.id);
  if (!force && hit && hit.expires > Date.now()) return hit.token;
  if (!force && a.access_token && a.expires > Date.now()) return a.access_token;
  if (refreshing.has(a.id)) return refreshing.get(a.id);
  const p = (async () => {
    const { id, secret } = client();
    if (!id || !secret) throw new Error('Google sign-in is not set up on the server (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).');
    if (!a.refresh_token) throw reconnect(a, 'no refresh token saved');
    let r, t;
    try {
      r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ client_id: id, client_secret: secret, refresh_token: a.refresh_token, grant_type: 'refresh_token' }), signal: AbortSignal.timeout(8000) });
      t = await r.json().catch(() => ({}));
    } catch (e) { throw new Error(`Couldn't reach Google to renew ${who(a)} (${e.name === 'TimeoutError' ? 'timed out' : e.message}).`) }
    // invalid_grant = revoked, password changed, or a 7-day "testing" consent screen; only a fresh sign-in fixes it.
    if (!r.ok || !t.access_token) throw r.status >= 500 ? new Error(`Google is having trouble renewing ${who(a)} (HTTP ${r.status}).`) : reconnect(a, t.error === 'invalid_grant' ? 'access expired or revoked' : t.error || 'HTTP ' + r.status);
    const expires = Date.now() + (Math.max(120, +t.expires_in || 3600) - 60) * 1000;
    fresh.set(a.id, { token: t.access_token, expires });
    a.access_token = t.access_token; a.expires = expires;
    try { accounts.update(a.id, { access_token: a.access_token, expires }) } catch {} // a locked vault must not fail the read
    return t.access_token;
  })().finally(() => refreshing.delete(a.id));
  refreshing.set(a.id, p);
  return p;
}
export const _resetTokens = () => { fresh.clear(); refreshing.clear() };

const GOOGLE_WHY = { 401: 'sign-in rejected', 403: 'permission denied', 404: 'not found', 429: 'rate limited, try again shortly' };
export async function api(a, url, init = {}, retried = false) {
  const tok = await token(a, retried);
  let r;
  try { r = await fetch(url, { ...init, headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json', ...(init.headers || {}) }, signal: AbortSignal.timeout(init.timeout || 8000) }) }
  catch (e) { throw new Error(`Google didn't answer for ${who(a)} (${e.name === 'TimeoutError' ? 'timed out' : e.message}).`) }
  // A token can die before its expiry (revoked, password change): renew once, then it's a real reconnect.
  if (r.status === 401 && !retried) return api(a, url, init, true);
  if (r.status === 204) return {};
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) throw reconnect(a, 'sign-in rejected');
  if (!r.ok) throw new Error(`Google ${r.status} for ${who(a)}: ${String(j.error?.message || GOOGLE_WHY[r.status] || 'request failed').slice(0, 160)}`);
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
  const list = await api(a, `${G}/messages?` + new URLSearchParams({ q, maxResults: String(Math.max(1, Math.min(+limit || 10, 25))) }));
  // One unreadable message (deleted mid-search, a 5xx) shouldn't sink the whole search.
  const got = await Promise.all((list.messages || []).map(async ({ id }) => {
    try {
      const m = await api(a, `${G}/messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject&metadataHeaders=Date`);
      return { account: a.label, id, from: header(m, 'from'), to: header(m, 'to'), subject: header(m, 'subject'), date: header(m, 'date'), unread: (m.labelIds || []).includes('UNREAD'), snippet: m.snippet };
    } catch { return null }
  }));
  return got.filter(Boolean);
}
// Spoken answers need the new text, not the quoted thread, signature and legal footer underneath it.
export function summariseBody(text, max = 2500) {
  let t = String(text || '').replace(/\r/g, '');
  const cut = t.search(/^(On .{5,200}wrote:|-----Original Message-----|From: .+\nSent: |_{10,})/m);
  if (cut > 40) t = t.slice(0, cut);
  t = t.split('\n').filter(l => !/^\s*>/.test(l)).join('\n').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim();
  return t.length > max ? { body: t.slice(0, max).replace(/\s+\S*$/, '') + ' …', truncated: true, chars: t.length } : { body: t };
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
export async function calList(a, { from, to, query, tz = localTz() }) {
  const q = new URLSearchParams({ timeMin: toRfc3339(from, tz), timeMax: toRfc3339(to, tz), singleEvents: 'true', orderBy: 'startTime', maxResults: '50' });
  if (query) q.set('q', query);
  const j = await api(a, `${C}/calendars/primary/events?` + q);
  return (j.items || []).map(e => ({ calendar: a.label, id: e.id, title: e.summary, start: e.start?.dateTime || e.start?.date, end: e.end?.dateTime || e.end?.date, location: e.location, attendees: (e.attendees || []).map(x => x.email), link: e.hangoutLink }));
}
export async function calCreate(a, { title, start, end, location, description, attendees = [], tz = localTz() }) {
  // Wall-clock times are sent with the user's live zone; an explicit offset is honoured as is.
  const day = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v).trim());
  const when = v => (day(v) ? { date: String(v).trim() } : /[zZ]$|[+-]\d\d:?\d\d$/.test(String(v)) ? { dateTime: toRfc3339(v, tz) } : { dateTime: String(v).trim().replace(' ', 'T'), timeZone: tz });
  if (day(start) && day(end) && end <= start) end = new Date(Date.parse(start + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10); // all-day end is exclusive
  if (Number.isNaN(Date.parse(toRfc3339(start, tz))) || Number.isNaN(Date.parse(toRfc3339(end, tz)))) throw new Error('start and end must be times like 2026-12-17T14:00');
  if (Date.parse(toRfc3339(end, tz)) <= Date.parse(toRfc3339(start, tz))) throw new Error('the event must end after it starts');
  const e = await api(a, `${C}/calendars/primary/events`, { method: 'POST', body: JSON.stringify({ summary: title, location, description, start: when(start), end: when(end), attendees: (attendees || []).filter(Boolean).map(email => ({ email })) }) });
  return { created: true, id: e.id, link: e.htmlLink };
}
export const calDelete = (a, id) => api(a, `${C}/calendars/primary/events/${encodeURIComponent(id)}`, { method: 'DELETE' }).then(() => ({ deleted: true }));
