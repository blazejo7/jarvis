// Knowledge dump: paste notes, drop files, send links or just say "remember this: ...".
// Everything is chunked and indexed so Jarvis can search it later (search_knowledge tool).
// Plain keyword search (BM25) keeps it free and instant; no embedding API needed.
import fs from 'node:fs';
import path from 'node:path';
import dns from 'node:dns/promises';
import net from 'node:net';
import crypto from 'node:crypto';
import { DATA_DIR } from './memory.js';

const FILE = path.join(DATA_DIR, 'knowledge.json');
let docs = [];
try { docs = JSON.parse(fs.readFileSync(FILE, 'utf8')) } catch {}
let timer;
const save = () => { clearTimeout(timer); timer = setTimeout(() => { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(docs)) }, 300) };

const MAX_DOC = 400_000; // characters per item
const words = t => String(t).toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(w => w.length > 1);

function chunk(text, size = 900) {
  const paras = String(text).replace(/\r/g, '').split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
  const out = [];
  let cur = '';
  for (const p of paras) {
    if ((cur + '\n\n' + p).length > size && cur) { out.push(cur); cur = '' }
    if (p.length > size) { for (let i = 0; i < p.length; i += size) out.push(p.slice(i, i + size)); continue }
    cur = cur ? cur + '\n\n' + p : p;
  }
  if (cur) out.push(cur);
  return out;
}

export function addKnowledge({ title, text, source = 'note' }) {
  const body = String(text || '').trim().slice(0, MAX_DOC);
  if (!body) throw new Error('Nothing to save.');
  const doc = { id: crypto.randomUUID().slice(0, 8), title: String(title || body.split('\n')[0]).slice(0, 120), source: String(source).slice(0, 300), at: new Date().toISOString(), chars: body.length, chunks: chunk(body) };
  docs.push(doc);
  save();
  return { id: doc.id, title: doc.title, chunks: doc.chunks.length };
}

export const listKnowledge = () => docs.map(({ chunks, ...d }) => ({ ...d, preview: chunks[0]?.slice(0, 160) || '' })).reverse();
export function deleteKnowledge(id) { const n = docs.length; docs = docs.filter(d => d.id !== id); save(); return n - docs.length }

/** BM25 over all chunks. Returns the best few passages with their source. */
export function searchKnowledge(query, k = 4) {
  const q = [...new Set(words(query))];
  if (!q.length || !docs.length) return [];
  const all = docs.flatMap(d => d.chunks.map(c => ({ d, c, w: words(d.title + ' ' + c) })));
  const N = all.length, avg = all.reduce((s, x) => s + x.w.length, 0) / N || 1;
  const df = Object.fromEntries(q.map(t => [t, all.filter(x => x.w.includes(t)).length]));
  return all.map(x => {
    let s = 0;
    for (const t of q) {
      const f = x.w.filter(w => w === t).length;
      if (!f) continue;
      const idf = Math.log(1 + (N - df[t] + 0.5) / (df[t] + 0.5));
      s += idf * (f * 2.2) / (f + 1.2 * (0.25 + 0.75 * x.w.length / avg));
    }
    return { score: s, title: x.d.title, source: x.d.source, at: x.d.at, text: x.c };
  }).filter(r => r.score > 0).sort((a, b) => b.score - a.score).slice(0, k);
}

// --- Links: fetch the page server-side, refusing anything on a private network ---
function privateIp(ip) {
  if (net.isIPv6(ip)) return /^(::1?$|f[cd]|fe80|::ffff:(10|127|169\.254|192\.168|172\.(1[6-9]|2\d|3[01]))\.)/i.test(ip);
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}
export async function assertPublicUrl(raw) {
  const u = new URL(raw);
  if (!/^https?:$/.test(u.protocol)) throw new Error('Only http and https links.');
  const ips = net.isIP(u.hostname) ? [u.hostname] : (await dns.lookup(u.hostname, { all: true })).map(a => a.address);
  if (!ips.length || ips.some(privateIp)) throw new Error('That address is on a private network.');
  return u;
}

export function htmlToText(html) {
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]?.trim() || '';
  const text = html
    .replace(/<(script|style|noscript|svg|nav|footer|header|form)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/h\d|\/li|\/tr|\/section|\/article)[^>]*>/gi, '\n\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n\s*(\n\s*)+/g, '\n\n').trim();
  return { title: title.replace(/\s+/g, ' '), text };
}

export async function addUrl(raw, title) {
  let u = await assertPublicUrl(raw);
  let r;
  for (let hop = 0; hop < 4; hop++) { // follow redirects by hand so each hop is checked
    r = await fetch(u, { redirect: 'manual', headers: { 'user-agent': 'Mozilla/5.0 (Jarvis knowledge fetcher)' }, signal: AbortSignal.timeout(15000) });
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { u = await assertPublicUrl(new URL(r.headers.get('location'), u).href); continue }
    break;
  }
  if (!r.ok) throw new Error(`That page answered HTTP ${r.status}.`);
  const type = r.headers.get('content-type') || '';
  if (!/text|html|json|xml/.test(type)) throw new Error('I can only read web pages and text from links. Drop PDFs and files in directly.');
  const body = (await r.text()).slice(0, 2_000_000);
  const page = /html/.test(type) ? htmlToText(body) : { title: '', text: body };
  return addKnowledge({ title: title || page.title || u.hostname, text: page.text, source: u.href });
}
