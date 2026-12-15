// The Hive: a live view of Jarvis's agent swarm and AI council.
// Self-contained: listens to /api/swarm/events on the Jarvis server, draws the agents as an
// animated constellation (boss in the middle, sub-agents orbiting, coloured by AI), and speaks
// the result when a job finishes. Works only when Jarvis runs on its server with a token.
const TOKEN_KEY = 'jarvis.serverToken';
const tok = () => { try { return localStorage.getItem(TOKEN_KEY) || '' } catch { return '' } };
const COLORS = { claude: '#ff9d4d', chatgpt: '#3dffb5', gemini: '#5aa8ff', grok: '#e05cff', free: '#ffe55c', boss: '#4fd8ff' };
const NAMES = { claude: 'Claude', chatgpt: 'ChatGPT', gemini: 'Gemini', grok: 'Grok', free: 'Free model' };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const css = `
#hive{position:fixed;left:14px;bottom:14px;width:min(360px,calc(100vw - 28px));z-index:60;font:13px/1.35 system-ui,sans-serif;color:#cfefff;
 background:rgba(2,14,24,.78);border:1px solid rgba(79,216,255,.35);border-radius:14px;backdrop-filter:blur(8px);box-shadow:0 0 30px rgba(79,216,255,.15);
 transform:translateY(calc(100% + 20px));transition:transform .5s cubic-bezier(.2,.9,.3,1.2)}
#hive.on{transform:none}
#hive header{display:flex;align-items:center;gap:8px;padding:8px 12px;cursor:pointer;letter-spacing:.12em;font-size:11px;text-transform:uppercase}
#hive header b{flex:1;color:#4fd8ff}
#hive .dot{width:8px;height:8px;border-radius:50%;background:#4fd8ff;box-shadow:0 0 10px #4fd8ff;animation:hivep 1.2s infinite}
#hive.idle .dot{animation:none;opacity:.4}
@keyframes hivep{50%{transform:scale(1.8);opacity:.4}}
#hive canvas{display:block;width:100%;height:170px}
#hive .goal{padding:0 12px 4px;color:#fff;font-size:14px;max-height:38px;overflow:hidden}
#hive .log{max-height:110px;overflow:auto;padding:4px 12px 10px;font-size:12px;opacity:.85}
#hive .log div{animation:hivein .4s ease-out}
@keyframes hivein{from{opacity:0;transform:translateX(-8px)}}
#hive .acts{display:flex;gap:6px;padding:0 12px 10px}
#hive button{flex:1;background:rgba(79,216,255,.12);border:1px solid rgba(79,216,255,.4);color:#cfefff;border-radius:8px;padding:6px;font:inherit;cursor:pointer}
#hive.min canvas,#hive.min .log,#hive.min .acts,#hive.min .goal{display:none}
#hivereport{position:fixed;inset:6vh 6vw;z-index:70;background:rgba(2,12,20,.95);border:1px solid rgba(79,216,255,.45);border-radius:16px;padding:22px 26px;overflow:auto;color:#dff6ff;font:15px/1.5 system-ui,sans-serif;display:none}
#hivereport.on{display:block;animation:hivein .35s}
#hivereport h1,#hivereport h2,#hivereport h3{color:#4fd8ff;margin:.8em 0 .3em}
#hivereport .x{position:sticky;top:0;float:right;background:none;border:1px solid #4fd8ff;color:#4fd8ff;border-radius:8px;padding:4px 10px;cursor:pointer}
#hivereport .ans{border-left:3px solid;padding:4px 12px;margin:10px 0;background:rgba(255,255,255,.03)}
`;

function md(s) { // tiny, safe markdown: escape first, then format
  return esc(s).replace(/^### (.*)$/gm, '<h3>$1</h3>').replace(/^## (.*)$/gm, '<h2>$1</h2>').replace(/^# (.*)$/gm, '<h1>$1</h1>')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^[-*] (.*)$/gm, '• $1').replace(/\n/g, '<br>');
}

const state = { jobs: {}, current: null, agents: new Map(), phase: '', t0: performance.now() };
let el, cv, ctx, logEl, goalEl;

function build() {
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  el = document.createElement('div'); el.id = 'hive'; el.className = 'idle';
  el.innerHTML = `<header><span class="dot"></span><b>Hive</b><span class="ph"></span></header><div class="goal"></div><canvas></canvas><div class="log"></div><div class="acts"><button data-a="report">Open report</button><button data-a="hide">Hide</button></div>`;
  document.body.appendChild(el);
  const rep = document.createElement('div'); rep.id = 'hivereport'; document.body.appendChild(rep);
  rep.addEventListener('click', e => { if (e.target.classList.contains('x')) rep.classList.remove('on') });
  cv = el.querySelector('canvas'); ctx = cv.getContext('2d'); logEl = el.querySelector('.log'); goalEl = el.querySelector('.goal');
  el.querySelector('header').onclick = () => el.classList.toggle('min');
  el.querySelector('[data-a=hide]').onclick = () => el.classList.remove('on');
  el.querySelector('[data-a=report]').onclick = () => showReport(state.current);
  requestAnimationFrame(draw);
}

function log(text, color = '#cfefff') {
  const d = document.createElement('div'); d.style.color = color; d.textContent = text;
  logEl.appendChild(d); while (logEl.children.length > 60) logEl.firstChild.remove();
  logEl.scrollTop = logEl.scrollHeight;
}

function showReport(id) {
  const j = state.jobs[id]; if (!j?.report) return;
  const rep = document.getElementById('hivereport');
  const answers = (j.answers || []).map(a => `<div class="ans" style="border-color:${COLORS[a.name] || '#4fd8ff'}"><b>${esc(a.label)}</b><br>${md(a.text)}</div>`).join('');
  rep.innerHTML = `<button class="x">Close</button><h2>${esc(j.goal)}</h2>${md(j.report)}${answers ? '<h3>What each AI said</h3>' + answers : ''}`;
  rep.classList.add('on');
}

function draw(now) {
  requestAnimationFrame(draw);
  if (!el.classList.contains('on') || el.classList.contains('min')) return;
  const w = cv.clientWidth, h = cv.clientHeight, dpr = devicePixelRatio || 1;
  if (cv.width !== w * dpr) { cv.width = w * dpr; cv.height = h * dpr }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
  const t = (now - state.t0) / 1000, cx = w / 2, cy = h / 2, agents = [...state.agents.values()];
  const busy = state.phase && state.phase !== 'done';
  agents.forEach((a, i) => {
    const ang = (i / Math.max(agents.length, 1)) * Math.PI * 2 + t * (busy ? 0.25 : 0.05);
    const r = Math.min(w, h) * 0.38 + Math.sin(t * 2 + i) * 4;
    a.x = cx + Math.cos(ang) * r * 1.5; a.y = cy + Math.sin(ang) * r;
    const col = COLORS[a.provider] || COLORS.boss;
    ctx.strokeStyle = col + (a.status === 'working' ? 'cc' : '44'); ctx.lineWidth = a.status === 'working' ? 1.6 : 1;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(a.x, a.y); ctx.stroke();
    if (a.status === 'working') { // data packets flowing to the agent
      const k = (t * 1.4 + i * 0.3) % 1; ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(cx + (a.x - cx) * k, cy + (a.y - cy) * k, 2.4, 0, 7); ctx.fill();
    }
  });
  for (const a of agents) {
    const col = COLORS[a.provider] || COLORS.boss, pulse = a.status === 'working' ? 3 * Math.sin(t * 6) : 0;
    ctx.shadowColor = col; ctx.shadowBlur = a.status === 'done' ? 6 : 16;
    ctx.fillStyle = a.status === 'error' ? '#ff4d6d' : col;
    ctx.globalAlpha = a.status === 'waiting' ? 0.35 : 1;
    ctx.beginPath(); ctx.arc(a.x, a.y, 7 + pulse, 0, 7); ctx.fill();
    ctx.globalAlpha = 1; ctx.shadowBlur = 0; ctx.fillStyle = '#dff6ff'; ctx.font = '10px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(a.label.slice(0, 18), a.x, a.y + 20);
    if (a.votes) ctx.fillText('★'.repeat(a.votes), a.x, a.y - 13);
  }
  const br = 16 + (busy ? 3 * Math.sin(t * 3) : 0); // the boss: a small breathing orb
  const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, br * 1.8);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, COLORS.boss); g.addColorStop(1, 'rgba(79,216,255,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, br * 1.8, 0, 7); ctx.fill();
}

function on(e) {
  if (e.type === 'hello') { // opened mid-job: replay the newest running one
    const live = (e.jobs || []).find(x => x.status === 'running');
    if (live) fetch('api/swarm/' + live.id, { headers: { authorization: 'Bearer ' + tok() } }).then(r => r.json()).then(full => (full.events || []).forEach(on)).catch(() => {});
    return;
  }
  const j = (state.jobs[e.job] ||= { goal: '', kind: '' });
  if (e.type === 'job_start') {
    state.current = e.job; state.agents.clear(); j.goal = e.goal; j.kind = e.kind; state.phase = 'starting';
    goalEl.textContent = e.goal; logEl.innerHTML = ''; el.classList.add('on'); el.classList.remove('idle', 'min');
    log(`${e.kind === 'swarm' ? 'Swarm deployed' : 'Council convened'}`, COLORS.boss);
  }
  if (e.job !== state.current) return;
  const ph = el.querySelector('.ph');
  switch (e.type) {
    case 'phase': state.phase = e.phase; ph.textContent = e.phase; break;
    case 'plan': for (const s of e.subtasks) state.agents.set(s.id, { label: (s.web ? '🌐 ' : '') + s.role, provider: s.provider, status: 'waiting' }); log(`Boss split it into ${e.subtasks.length} tasks`, COLORS.boss); break;
    case 'council': for (const m of e.members) state.agents.set(m, { label: NAMES[m] || m, provider: m, status: 'waiting' }); break;
    case 'agent_start': { const a = state.agents.get(e.id) || { label: e.role, provider: e.provider }; a.status = 'working'; state.agents.set(e.id, a); log(`${a.label} → ${NAMES[e.provider] || e.provider}`, COLORS[e.provider]); break }
    case 'agent_done': { const a = state.agents.get(e.id); if (a) { a.status = 'done'; if (e.by) a.provider = e.by } log(`✓ ${a?.label || e.id} (${(e.ms / 1000).toFixed(1)}s)`, COLORS[e.by]); break }
    case 'agent_error': { const a = state.agents.get(e.id); if (a) a.status = 'error'; log(`✗ ${a?.label || e.id}: ${e.error}`, '#ff4d6d'); break }
    case 'critique': log(`Reviewed by ${NAMES[e.critic] || e.critic}: ${e.score}/10${e.issues?.length ? ' · ' + e.issues[0] : ''}`, COLORS[e.critic]); break;
    case 'refined': log(`Revised (round ${e.round})`, COLORS.claude); break;
    case 'vote': { log(`${NAMES[e.voter] || e.voter} votes ${e.best}`, COLORS[e.voter]); break }
    case 'job_done': {
      state.phase = 'done'; ph.textContent = 'done'; el.classList.add('idle'); j.report = e.report; j.spoken = e.spoken;
      log('★ ' + (e.spoken || 'Finished'), '#fff');
      fetch('api/swarm/' + e.job, { headers: { authorization: 'Bearer ' + tok() } }).then(r => r.json()).then(full => { j.answers = full.result?.answers }).catch(() => {});
      if (e.spoken && window.J?.queueSpeak) { window.J.queueSpeak(e.spoken); window.J.log?.('j', e.spoken) }
      break;
    }
    case 'job_error': state.phase = 'done'; el.classList.add('idle'); log('Failed: ' + e.error, '#ff4d6d'); break;
  }
}

async function listen() {
  let wait = 2000;
  for (;;) {
    try {
      if (!tok()) { await new Promise(r => setTimeout(r, 10000)); continue }
      const r = await fetch('api/swarm/events', { headers: { authorization: 'Bearer ' + tok() }, cache: 'no-store' });
      if (r.status === 404) return; // no server here (e.g. GitHub Pages)
      if (!r.ok || !r.body) throw new Error('HTTP ' + r.status);
      wait = 2000;
      const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
      for (;;) {
        const { value, done } = await rd.read(); if (done) break;
        buf += dec.decode(value, { stream: true }); let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const line = buf.slice(0, i); buf = buf.slice(i + 2);
          if (!line.startsWith('data: ')) continue;
          try { on(JSON.parse(line.slice(6))) } catch {}
        }
      }
    } catch {}
    await new Promise(r => setTimeout(r, wait)); wait = Math.min(wait * 2, 60000);
  }
}

// Public hook so other parts of the UI can launch a job: Hive.deploy('goal', 'swarm'|'council'|'debate')
window.Hive = {
  deploy: (goal, kind = 'swarm') => fetch('api/swarm', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok() }, body: JSON.stringify({ goal, kind }) }).then(r => r.json()),
  open: () => el.classList.add('on'),
};

(async () => {
  try { const h = await fetch('api/health', { cache: 'no-store' }); if (!h.ok) return } catch { return }
  build(); listen();
})();
