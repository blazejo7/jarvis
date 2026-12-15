// Background agents on the Jarvis server: start them by voice, watch them work, get a briefing.
(() => {
  const J = window.J; if (!J) return;
  const { esc, say } = J;
  const tok = () => { try { return localStorage.getItem('jarvis.serverToken') || '' } catch { return '' } };
  const api = (p, o = {}) => fetch('api/' + p, { ...o, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok(), ...(o.headers || {}) } });
  const seen = new Set(), shown = new Set();
  let haveServer = false;

  // Agent tracker chips above the input bar
  const bar = document.createElement('div');
  bar.id = 'agentbar';
  bar.style.cssText = 'position:absolute;left:8px;top:8px;z-index:9;display:flex;flex-direction:column;gap:6px;max-width:min(360px,60%);pointer-events:none';
  document.querySelector('#center').append(bar);
  const css = document.createElement('style');
  css.textContent = `#agentbar div{background:rgba(2,14,24,.85);border:1px solid var(--c);padding:6px 10px;font-size:13px;display:flex;gap:8px;align-items:center;animation:in .4s}
#agentbar i{width:10px;height:10px;border-radius:50%;border:2px solid var(--c);border-top-color:transparent;animation:spin 1s linear infinite;flex:none}
#agentbar b{font:600 10px Orbitron;letter-spacing:.12em;color:var(--c)}@keyframes spin{to{transform:rotate(360deg)}}`;
  document.head.append(css);

  function render(jobs) {
    const live = jobs.filter(j => j.status === 'running');
    bar.innerHTML = live.map(j => `<div><i></i><span><b>AGENT</b> ${esc(j.task.slice(0, 60))}<br><small style="opacity:.7">${esc(j.step || '')} · ${Math.round((Date.now() - j.startedAt) / 1000)}s</small></span></div>`).join('');
  }

  function showBriefing(job) {
    const b = job.result;
    const slides = [...b.slides];
    const wb = J.holo('AGENT BRIEFING · ' + b.title.toUpperCase(), `<div class="slides" tabindex="0">${slides.map((s, i) => `<section class="slide"><h3>${esc(s.heading)}</h3><ul>${s.bullets.map((x, k) => `<li style="animation-delay:${.15 + k * .2}s">${esc(x)}</li>`).join('')}</ul><div class="n">${i + 1} / ${slides.length + 1}</div></section>`).join('')}<section class="slide"><h3>Sources</h3><ul>${b.sources.slice(0, 10).map(s => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener" style="color:var(--c2)">${esc(s.title)}</a></li>`).join('')}</ul><div class="n">${slides.length + 1} / ${slides.length + 1}</div></section></div>`, 'slides');
    const sc = wb.firstChild; let cur = 0;
    const go = i => { cur = Math.max(0, Math.min(slides.length, i)); sc.scrollTo({ left: sc.clientWidth * cur, behavior: 'smooth' }) };
    sc.onclick = () => go(cur + 1);
    sc.onkeydown = e => { if (e.key === 'ArrowRight') go(cur + 1); if (e.key === 'ArrowLeft') go(cur - 1) };
    J.sfx.open();
    J.queueSpeak(`Your briefing on ${b.title} is ready. ${b.spoken_summary}`);
    J.log('j', `Briefing ready: ${b.title}. ${b.spoken_summary}`);
  }

  async function poll() {
    if (!haveServer || !tok()) return;
    try {
      const r = await api('agents'); if (!r.ok) return;
      const { jobs } = await r.json();
      render(jobs);
      for (const j of jobs) {
        seen.add(j.id);
        if (j.status !== 'running' && !shown.has(j.id) && (Date.now() - (j.finishedAt || 0)) < 10 * 60e3) {
          shown.add(j.id);
          if (j.status === 'done') { const d = await (await api('agents/' + j.id)).json(); if (d.result) showBriefing(d) }
          else if (j.status === 'error') J.queueSpeak(`The research on ${j.task} failed: ${j.error}`);
        }
      }
      // first poll: don't replay old finished jobs
      setTimeout(poll, jobs.some(j => j.status === 'running') ? 3000 : 15000);
    } catch { setTimeout(poll, 15000) }
  }
  let firstPoll = true;
  (async () => {
    try { const h = await (await fetch('api/health', { cache: 'no-store' })).json(); haveServer = !!(h.ok && h.brain) } catch {}
    if (!haveServer || !tok()) return;
    try { const r = await api('agents'); if (r.ok) (await r.json()).jobs.forEach(j => { if (j.status !== 'running') shown.add(j.id) }) } catch {}
    firstPoll = false; poll();
  })();

  async function research(task) {
    if (!haveServer || !tok()) {
      return J.slides ? J.slides(task) : say('Research agents need the Jarvis server.');
    }
    const r = await api('agents', { method: 'POST', body: JSON.stringify({ task }) });
    if (!r.ok) return say('I could not start the research agent.');
    setTimeout(poll, 1500);
    return say(`Research agent deployed on ${task}. I'll put the briefing up when it's ready. Carry on.`);
  }

  J.addIntent(/^(?:research|deep dive (?:on|into)|investigate|find out (?:about|everything about)|dig into) (.+)$/, m => research(m[1]));
  J.addIntent(/^(?:agent status|what are (?:the |my )?agents doing|status report)$/, async () => {
    if (!haveServer || !tok()) return say('No agents are connected on this device.');
    const { jobs } = await (await api('agents')).json();
    const live = jobs.filter(j => j.status === 'running');
    return say(live.length ? `${live.length} agent${live.length > 1 ? 's' : ''} working: ${live.map(j => j.task).join('; ')}.` : 'All agents are idle.');
  });
  J.addTry('Research the best electric cars of 2026');
  Object.assign(J, { research });
})();
