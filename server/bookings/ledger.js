// Quotes and bookings. A quote is a priced offer Jarvis found; only a stored quote can be booked,
// so the price Szymon approves is the one the provider gave, never a number the model typed.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const FILE = path.join(process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || './data', 'bookings.json');
const QUOTE_TTL = 30 * 60 * 1000;
const quotes = new Map();
let bookings = [];
try { bookings = JSON.parse(fs.readFileSync(FILE, 'utf8')) } catch {}

let timer;
function save() {
  clearTimeout(timer);
  timer = setTimeout(() => { try { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(bookings, null, 1)) } catch (e) { console.error('bookings save', e.message) } }, 200);
}

/** q: { provider, kind, summary, amount?, currency?, data } -> stored quote with id */
export function addQuote(q) {
  const now = Date.now();
  for (const [id, x] of quotes) if (now - x.at > QUOTE_TTL) quotes.delete(id);
  const id = 'q_' + crypto.randomBytes(4).toString('hex');
  const quote = { ...q, id, at: now };
  quotes.set(id, quote);
  return quote;
}
export function getQuote(id) {
  const q = quotes.get(String(id));
  if (!q || Date.now() - q.at > QUOTE_TTL) throw new Error('That option has expired or does not exist. Search again for a fresh price.');
  return q;
}
export const publicQuote = ({ data, at, ...q }) => q;

export function record(entry) {
  const b = { id: 'b_' + crypto.randomBytes(4).toString('hex'), at: new Date().toISOString(), ...entry };
  bookings.push(b); bookings = bookings.slice(-500); save();
  return b;
}
export function update(id, patch) {
  const b = bookings.find(x => x.id === id);
  if (b) { Object.assign(b, patch, { updated: new Date().toISOString() }); save() }
  return b;
}
export const list = (n = 20) => bookings.slice(-n).reverse();
export const _reset = () => { quotes.clear(); bookings = [] };
