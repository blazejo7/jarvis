// Plug-in router. Loads only the small catalog at boot; a pack's code is imported the first
// time one of its skills is used. Expert (AI) skills and skills made by the forge live here too.
import CATALOG from './catalog.js';
import { k } from './kit.js';

// Phrases other parts of Jarvis own. Plug-ins never take these.
const RESERVED = /^(research|news|headlines|timer|set a timer|remind me|reminder|close|clear|mute|unmute|next|previous|back|hi|hello|hey|thanks|call me|when i say|if i say|forget)\b/;

const compiled = CATALOG.map(e => ({ ...e, rx: new RegExp(e.re, e.flags || '') }));
// Names, descriptions and examples load on demand (skills panel, search, the brain's hints).
let META = null;
export async function meta() {
  if (!META) { META = (await import('./catalog-meta.js')).default; for (const e of compiled) Object.assign(e, META[e.id]) }
  return META;
}
let custom = [];
const packs = {};
const loadPack = p => packs[p] || (packs[p] = import(`./packs/${p}.js`).then(m => m.skills || m.default));

function loadCustom() {
  try { custom = (JSON.parse(localStorage.getItem('jarvis.pk.custom')) || []).map(c => ({ ...c, custom: true, rx: new RegExp(c.re, 'i') })) } catch { custom = [] }
}
loadCustom();

export function match(clean) {
  if (RESERVED.test(clean)) return null;
  for (const e of custom) { const m = clean.match(e.rx); if (m) return { e, m } }
  for (const e of compiled) { const m = clean.match(e.rx); if (m) return { e, m } }
  return null;
}

export async function exec({ e, m }, text) {
  if (e.custom || e.expert) {
    const { runExpert } = await import('./expert.js');
    return runExpert(e, (m[e.arg || 1] || text || '').trim(), text);
  }
  const list = await loadPack(e.pack);
  const s = list.find(x => x.id === e.id);
  if (!s) throw new Error('skill ' + e.id + ' is missing');
  return s.run(m, k, { text });
}

// For the Claude brain's use_skill tool: run a phrase, or say what's close.
export async function tryPhrase(phrase) {
  const clean = String(phrase || '').toLowerCase().replace(/[.!?]+$/, '').replace(/\s+/g, ' ').trim();
  const r = match(clean);
  if (!r) { await meta(); return { ok: false, error: 'no skill matched that phrase', try_these: search(clean).slice(0, 8).map(e => e.examples[0]) } }
  await exec(r, phrase);
  return { ok: true, skill: r.e.id };
}

export function search(q) {
  const w = String(q || '').toLowerCase().split(/\W+/).filter(x => x.length > 2);
  const all = [...custom, ...compiled];
  if (!w.length) return all;
  return all.map(e => {
    const cat = String(e.cat || e.pack).toLowerCase(), name = String(e.name || '').toLowerCase(), rest = (e.id + ' ' + (e.desc || '') + ' ' + (e.examples || []).join(' ')).toLowerCase();
    return [w.reduce((n, x) => n + (cat.includes(x) ? 4 : 0) + (name.includes(x) ? 3 : 0) + (rest.includes(x) ? 1 : 0), 0), e];
  })
    .filter(x => x[0]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
}

export function addCustom(def) {
  const list = (() => { try { return JSON.parse(localStorage.getItem('jarvis.pk.custom')) || [] } catch { return [] } })().filter(c => c.id !== def.id);
  list.unshift(def); localStorage.setItem('jarvis.pk.custom', JSON.stringify(list)); loadCustom();
}
export const count = () => compiled.length + custom.length;
export const all = () => [...custom, ...compiled];

window.plugins = { match, exec, tryPhrase, search, addCustom, count, all, meta, reload: loadCustom };
// Sync skills made on other devices (server mode).
(async () => {
  try {
    const tok = localStorage.getItem('jarvis.serverToken'); if (!tok) return;
    const r = await fetch('api/skills', { headers: { authorization: 'Bearer ' + tok } }); if (!r.ok) return;
    const { skills } = await r.json(); if (!Array.isArray(skills)) return;
    const mine = (() => { try { return JSON.parse(localStorage.getItem('jarvis.pk.custom')) || [] } catch { return [] } })();
    const ids = new Set(mine.map(s => s.id));
    localStorage.setItem('jarvis.pk.custom', JSON.stringify([...mine, ...skills.filter(s => !ids.has(s.id))])); loadCustom();
  } catch {}
})();
