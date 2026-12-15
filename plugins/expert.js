// Expert skills: AI specialists (SEO, copywriting, UX, design, prompting, sketching...).
// Each expert is a system prompt plus an output kind:
//   doc  - formatted write-up with copy button      svg  - a drawing/illustration/logo rendered live
//   html - a live UI mockup/page in a sandbox        code - code with copy button
// Runs on the Jarvis server (/api/expert, keys stay there) or, without a server, on the
// Claude key saved in this browser.
import { k } from './kit.js';

const KIND_RULES = {
  doc: 'Write in clean Markdown (headings, short paragraphs, bullet lists, tables where useful). Start with the deliverable itself, not a preamble.',
  svg: 'Output ONE complete, self-contained <svg> element with a viewBox (about 800x600 unless the subject needs otherwise), no external assets, no scripts. Use rich shapes, gradients and layering so it looks polished. After the </svg>, add one short line describing it.',
  html: 'Output ONE complete, self-contained HTML document (inline CSS, optional inline JS, no external assets except Google Fonts), responsive, realistic content, polished modern visual design. After </html>, add one short line describing it.',
  code: 'Output the code in one fenced block with the language named, then at most 3 short bullet notes.',
};
const ROLE = 'You are one of Jarvis\'s expert skills, working for Szymon (co-owner of Steel and Sap, a gate manufacturer). Be world-class at your specialty: concrete, specific, immediately usable. Never say you are an AI. If the request is vague, make sensible assumptions, state them in one line, and deliver anyway.';

async function loadDef(e) {
  if (e.system) return e;
  const mod = await import(`./${e.pack}.js`);
  const def = (mod.experts || mod.default).find(x => x.id === e.id);
  return { ...e, ...def };
}

function md(src) {
  const esc = k.esc; const lines = String(src).split('\n'); let out = '', inCode = false, code = '', list = null, table = [];
  const inline = s => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*]+)\*/g, '$1<i>$2</i>').replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  const flushList = () => { if (list) { out += `</${list}>`; list = null } };
  const flushTable = () => { if (table.length) { const rows = table.filter(r => !/^\s*\|?\s*:?-{2,}/.test(r)).map(r => r.replace(/^\s*\||\|\s*$/g, '').split('|').map(c => c.trim())); out += '<table><thead><tr>' + rows[0].map(c => `<th>${inline(c)}</th>`).join('') + '</tr></thead><tbody>' + rows.slice(1).map(r => '<tr>' + r.map(c => `<td>${inline(c)}</td>`).join('') + '</tr>').join('') + '</tbody></table>'; table = [] } };
  for (const l of lines) {
    if (/^```/.test(l)) { if (inCode) { out += `<pre class="code">${esc(code)}</pre>`; code = ''; inCode = false } else { flushList(); flushTable(); inCode = true } continue }
    if (inCode) { code += l + '\n'; continue }
    if (/^\s*\|.*\|\s*$/.test(l)) { flushList(); table.push(l); continue } else flushTable();
    let m;
    if ((m = l.match(/^(#{1,4})\s+(.*)/))) { flushList(); const n = Math.min(m[1].length + 1, 5); out += `<h${n}>${inline(m[2])}</h${n}>`; continue }
    if ((m = l.match(/^\s*[-*•]\s+(.*)/))) { if (list !== 'ul') { flushList(); out += '<ul>'; list = 'ul' } out += `<li>${inline(m[1])}</li>`; continue }
    if ((m = l.match(/^\s*\d+[.)]\s+(.*)/))) { if (list !== 'ol') { flushList(); out += '<ol>'; list = 'ol' } out += `<li>${inline(m[1])}</li>`; continue }
    if (/^\s*>\s?/.test(l)) { flushList(); out += `<blockquote>${inline(l.replace(/^\s*>\s?/, ''))}</blockquote>`; continue }
    if (/^\s*---+\s*$/.test(l)) { flushList(); out += '<hr>'; continue }
    flushList(); if (l.trim()) out += `<p>${inline(l)}</p>`;
  }
  if (inCode) out += `<pre class="code">${esc(code)}</pre>`; flushList(); flushTable();
  return out;
}

let styled = false;
function style() {
  if (styled) return; styled = true;
  const s = document.createElement('style');
  s.textContent = `.xp{font-size:16px;line-height:1.5}.xp h2,.xp h3,.xp h4,.xp h5{font-family:Orbitron,sans-serif;color:var(--c);letter-spacing:.06em;margin:16px 0 6px}.xp h2{font-size:20px;color:#fff}.xp h3{font-size:17px}.xp h4,.xp h5{font-size:14px}
.xp pre.code{background:rgba(0,0,0,.45);border:1px solid color-mix(in srgb,var(--c) 30%,transparent);padding:10px;overflow:auto;font:13px/1.4 ui-monospace,Menlo,monospace;color:#cfefff;white-space:pre-wrap}
.xp code{background:rgba(0,0,0,.35);padding:1px 4px;font-size:.92em}.xp blockquote{border-left:3px solid var(--warn);margin:8px 0;padding:4px 12px;color:#fff}
.xp ul,.xp ol{padding-left:22px}.xp li{margin:3px 0}.xp hr{border:0;border-top:1px solid color-mix(in srgb,var(--c) 30%,transparent)}
.xpbar{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px}.xpbar button{background:none;border:1px solid var(--c);color:var(--c2);padding:5px 12px;cursor:pointer;font:inherit}
.xpbar button:hover{background:color-mix(in srgb,var(--c) 20%,transparent)}.xpart{background:#fff;border:1px solid var(--c);min-height:200px;display:flex;align-items:center;justify-content:center}.xpart svg{width:100%;height:auto;max-height:62vh}
.xpframe{width:100%;height:62vh;border:1px solid var(--c);background:#fff}.xpwait{font-family:Orbitron;letter-spacing:.2em;color:var(--c2);animation:xpPulse 1.2s infinite}@keyframes xpPulse{50%{opacity:.35}}`;
  document.head.append(s);
}

// Streams text from the server, or from the browser Claude key. Calls onText(fullTextSoFar).
async function stream(system, user, onText) {
  const tok = (() => { try { return localStorage.getItem('jarvis.serverToken') || '' } catch { return '' } })();
  if (tok) {
    const r = await fetch('api/expert', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok }, body: JSON.stringify({ system, input: user }) }).catch(() => null);
    if (r && r.ok && r.body) {
      const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '', all = '';
      for (;;) { const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i;
        while ((i = buf.indexOf('\n\n')) >= 0) { const line = buf.slice(0, i).replace(/^data: /, ''); buf = buf.slice(i + 2); let ev; try { ev = JSON.parse(line) } catch { continue }
          if (ev.type === 'text') { all += ev.text; onText(all) } else if (ev.type === 'error') throw new Error(ev.error) } }
      return all;
    }
    if (r && r.status === 401) throw new Error('the server rejected the Jarvis token');
  }
  const key = (() => { try { return localStorage.getItem('jarvis.claudeKey') || '' } catch { return '' } })();
  if (!key) throw new Error('expert skills need the brain. Add the Jarvis server token or a Claude key in settings');
  const { default: Anthropic } = await import('https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.16.0/+esm');
  const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true });
  let all = '';
  const s = client.messages.stream({ model: 'claude-opus-5-5', max_tokens: 32000, output_config: { effort: 'medium' }, system, messages: [{ role: 'user', content: user }] });
  s.on('text', t => { all += t; onText(all) });
  const fin = await s.finalMessage();
  if (fin.stop_reason === 'refusal') throw new Error('that request was declined');
  return all;
}

export function systemFor(def) { return `${ROLE}\n\nYOUR SPECIALTY: ${def.name}.\n${def.system}\n\nOUTPUT FORMAT: ${KIND_RULES[def.kind || 'doc']}` }

export async function runExpert(e, input, raw) {
  style();
  const def = await loadDef(e);
  const kind = def.kind || 'doc';
  const task = input || raw;
  k.status(def.name.toUpperCase());
  const wb = k.panel(def.name + ' · ' + task.slice(0, 40), `<div class="xpbar"><button type="button" data-a="copy">Copy</button><button type="button" data-a="again">Another version</button>${kind === 'svg' || kind === 'html' ? '<button type="button" data-a="save">Download</button><button type="button" data-a="src">Source</button>' : ''}</div><div class="xpbody"><p class="xpwait">${k.esc(def.name.toUpperCase())} AT WORK…</p></div>`, 'expert');
  const body = wb.querySelector('.xpbody');
  k.say(k.pick(['On it.', 'Right away.', 'Working on it now.', 'Give me a moment.']) + ` ${def.name} engaged.`);
  let text = '', shown = 0, showSrc = false;
  const render = (final) => {
    if (kind === 'doc' || kind === 'code') { if (final || Date.now() - shown > 120) { shown = Date.now(); body.innerHTML = `<div class="xp">${md(text)}</div>`; body.closest('.wb').scrollTop = 1e9 } return }
    const tag = kind === 'svg' ? /<svg[\s\S]*?<\/svg>/i : /<!doctype[\s\S]*?<\/html>|<html[\s\S]*?<\/html>/i;
    const m = text.match(tag);
    if (!final) { body.innerHTML = `<p class="xpwait">${kind === 'svg' ? 'SKETCHING' : 'BUILDING'}… ${Math.round(text.length / 100) / 10}k</p>`; return }
    if (!m) { body.innerHTML = `<div class="xp">${md(text)}</div>`; return }
    const note = text.slice(text.indexOf(m[0]) + m[0].length).trim();
    if (showSrc) body.innerHTML = `<pre class="code" style="white-space:pre-wrap">${k.esc(m[0])}</pre>`;
    else if (kind === 'svg') { const safe = m[0].replace(/<script[\s\S]*?<\/script>/gi, '').replace(/\son\w+="[^"]*"/gi, '').replace(/(href)\s*=\s*"javascript:[^"]*"/gi, ''); body.innerHTML = `<div class="xpart">${safe}</div>${note ? `<p class="note">${k.esc(note)}</p>` : ''}` }
    else { body.innerHTML = `<iframe class="xpframe" sandbox="allow-scripts" title="${k.esc(def.name)}"></iframe>${note ? `<p class="note">${k.esc(note)}</p>` : ''}`; body.querySelector('iframe').srcdoc = m[0] }
  };
  const go = async (extra = '') => {
    text = ''; body.innerHTML = `<p class="xpwait">${k.esc(def.name.toUpperCase())} AT WORK…</p>`;
    try {
      text = await stream(systemFor(def), task + extra, t => { text = t; render(false) });
      render(true);
      const first = kind === 'doc' ? text.replace(/[#*`>|_-]/g, '').split('\n').map(s => s.trim()).filter(s => s.length > 20)[0] : '';
      k.say(kind === 'svg' ? 'Drawing complete.' : kind === 'html' ? 'Mock-up ready.' : first ? `Done. ${first.split(/(?<=[.!?])\s/)[0].slice(0, 180)}` : 'Done. It\'s on the display.');
    } catch (err) { body.innerHTML = `<p>${k.esc(err.message)}.</p>`; k.say(`I couldn't finish that: ${err.message}.`) }
  };
  wb.querySelector('.xpbar').addEventListener('click', ev => {
    const a = ev.target.closest('button')?.dataset.a; if (!a) return;
    if (a === 'copy') navigator.clipboard?.writeText(text).then(() => k.say('Copied.', { silent: true }));
    if (a === 'again') go('\n\n(Give a fresh, different take from your previous answer.)');
    if (a === 'src') { showSrc = !showSrc; render(true) }
    if (a === 'save') { const m = text.match(kind === 'svg' ? /<svg[\s\S]*?<\/svg>/i : /<!doctype[\s\S]*?<\/html>|<html[\s\S]*?<\/html>/i); if (!m) return; const b = new Blob([m[0]], { type: kind === 'svg' ? 'image/svg+xml' : 'text/html' }); const u = URL.createObjectURL(b); const l = document.createElement('a'); l.href = u; l.download = def.id + (kind === 'svg' ? '.svg' : '.html'); l.click(); setTimeout(() => URL.revokeObjectURL(u), 5000) }
  });
  return go();
}

// The skill forge: designs a brand-new expert skill from a plain description and saves it.
export async function forge(what) {
  const system = `You design new skills for Jarvis, a voice assistant. Given what the user wants, output ONLY a JSON object (no code fence) with:
{"id": snake_case unique id, "name": short title-case name, "cat": one category word, "desc": one sentence,
 "re": a JavaScript regex SOURCE string (no slashes) matched against the lowercased spoken command; it must have ONE capture group for the subject, start with ^, and be specific enough not to catch unrelated commands,
 "examples": 3 example commands that the regex matches,
 "kind": "doc" | "svg" | "html" | "code",
 "system": a detailed expert system prompt (150-400 words) that makes the skill world-class: role, method/framework, quality bar, structure of the deliverable}`;
  k.status('FORGING SKILL');
  const out = await stream(system, 'Make a skill for: ' + what, () => {});
  const j = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1));
  const rx = new RegExp(j.re, 'i');
  if (!j.examples.some(x => rx.test(x.toLowerCase()))) throw new Error('the new skill\'s trigger did not match its own examples');
  const def = { id: 'my_' + j.id, name: j.name, cat: j.cat || 'custom', desc: j.desc, re: j.re, examples: j.examples, kind: j.kind || 'doc', system: j.system, made: new Date().toISOString() };
  window.plugins.addCustom(def);
  const tok = (() => { try { return localStorage.getItem('jarvis.serverToken') || '' } catch { return '' } })();
  if (tok) fetch('api/skills', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok }, body: JSON.stringify(def) }).catch(() => {});
  return def;
}
