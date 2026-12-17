// Tracker panel (type 'tracker'): any personal metric and its trend, from the brain's track_log / track_show /
// track_goal tools (server/everyday/tracker.js). One metric: the latest value (or the period total for things that
// add up) counts up, deltas vs last time and vs the start glow green when moving toward the goal, the chart draws
// in (a line for levels like weight, bars for counts like water) with the goal as a hairline, and daily habits get
// a streak. No metric: small multiples of everything tracked with sparklines.
// While it is open: "this week", "this month", "this year", "all time", "set my goal to 78", "show everything",
// "what about my sleep".
(() => {
  const J = window.J, UI = window.JarvisUI, EV = window.EV; if (!J || !UI || !EV) return;
  const esc = EV.esc;
  const tok = () => { try { return localStorage.getItem('jarvis.serverToken') || '' } catch { return '' } };
  const api = async body => {
    const r = await fetch('api/everyday/tracker', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok() }, body: JSON.stringify({ tz: Intl.DateTimeFormat().resolvedOptions().timeZone, ...body }) });
    const j = await r.json().catch(() => ({})); if (!r.ok || j.error) throw new Error(j.error || 'HTTP ' + r.status); return j;
  };

  const css = document.createElement('style');
  css.textContent = `
.tk-head{display:flex;justify-content:space-between;align-items:flex-end;gap:10px 28px;flex-wrap:wrap}
.tk-val{display:flex;align-items:baseline;gap:10px}
.tk-val .ev-big{font-size:clamp(48px,8vw,86px)}
.tk-val .tk-u{font:200 22px var(--evf);color:rgba(var(--c2-rgb),.85)}
.tk-val .tk-of{font:300 13px var(--evf);color:rgba(var(--c2-rgb),.7);margin-left:4px}
.tk-d{display:flex;gap:6px 22px;flex-wrap:wrap;align-items:baseline}
.tk-d>span{display:flex;flex-direction:column;gap:3px;animation:evin .6s both;animation-delay:calc(.4s + var(--i)*.12s)}
.tk-d b{font:300 18px var(--evf);color:#fff;font-variant-numeric:tabular-nums}
.tk-d b.tk-good{color:#5fe3a1;text-shadow:0 0 12px rgba(95,227,161,.6)}
.tk-d b.tk-bad{color:rgba(var(--a-rgb),1);text-shadow:0 0 12px rgba(var(--a-rgb),.6)}
.tk-d small{font:400 9px var(--evf);letter-spacing:.2em;text-transform:uppercase;color:rgba(var(--c-rgb),1)}
.tk-goal{display:flex;align-items:center;gap:12px;animation:evin .6s both .5s}
.tk-goal svg{width:64px;height:64px}
.tk-ch{position:relative;flex:1;min-height:120px;margin:8px 0 0}
.tk-ch svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.tk-ch text{font-family:Inter,system-ui,sans-serif}
.tk-bar{transform-box:fill-box;transform-origin:50% 100%;transform:scaleY(0);transition:transform 1s cubic-bezier(.2,.8,.2,1);transition-delay:calc(.3s + var(--i)*.03s)}
.tk-grow .tk-bar{transform:none}
.tk-dot{animation:evin .4s both;animation-delay:calc(.4s + var(--i)*.04s)}
.tk-last{transform-box:fill-box;transform-origin:center;animation:tkping 1.8s ease-out infinite 1.6s}
@keyframes tkping{0%{transform:scale(1);opacity:.9}100%{transform:scale(3.6);opacity:0}}
.tk-streak{display:flex;align-items:center;gap:10px;animation:evin .6s both .6s}
.tk-streak i{width:9px;height:9px;border-radius:50%;border:.5px solid rgba(var(--c-rgb),.5);display:inline-block}
.tk-streak i.on{background:rgba(var(--a-rgb),1);border-color:transparent;box-shadow:0 0 10px rgba(var(--a-rgb),.9)}
.tk-streak b{font:200 26px var(--evf);color:#fff}
.tk-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:16px 28px;overflow:auto;scrollbar-width:none;flex:1;min-height:0;align-content:start}
.tk-grid::-webkit-scrollbar{display:none}
.tk-m{display:flex;flex-direction:column;gap:4px;padding-bottom:10px;border-bottom:.5px solid rgba(var(--c-rgb),.22);animation:evin .6s both;animation-delay:calc(var(--i)*.09s)}
.tk-m .tk-mv{font:200 32px/1 var(--evf);color:#fff;text-shadow:0 0 14px rgba(var(--c-rgb),.8);font-variant-numeric:tabular-nums}
.tk-m .tk-mv small{font:300 13px var(--evf);color:rgba(var(--c2-rgb),.8);margin-left:5px;text-shadow:none}
.tk-m .tk-sp{height:46px;margin-top:4px;-webkit-mask:linear-gradient(90deg,transparent,#000 10%);mask:linear-gradient(90deg,transparent,#000 10%)}
.tk-m .ev-sub{font-size:12px}`;
  document.head.append(css);

  const UNIT = { kg: 'kg', L: 'litres', km: 'km', h: 'hours', min: 'min', '%': '%', '/10': '/ 10', bpm: 'bpm', kcal: 'kcal', cups: 'coffees', cigarettes: 'cigarettes', sessions: 'sessions', drinks: 'drinks', steps: 'steps' };
  const un = u => UNIT[u] ?? u ?? '';
  const dp = (v, u) => u === 'steps' || u === 'kcal' || Math.abs(v) >= 1000 || Number.isInteger(+v) ? 0 : Math.abs(v) < 10 && u !== 'kg' ? (Number.isInteger(v * 10) ? 1 : 2) : 1;
  const fmt = (v, u) => Number(v).toLocaleString('en-GB', { minimumFractionDigits: dp(v, u), maximumFractionDigits: dp(v, u) });
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const lab = (k, step) => { const [y, m, d] = k.split('-').map(Number); return step === 'month' ? MON[m - 1] + (m === 1 ? ' ' + String(y).slice(2) : '') : `${d} ${MON[m - 1]}` };
  const dayLab = k => { if (!k) return ''; const [, m, d] = k.split('-').map(Number); return `${d} ${MON[m - 1]}` };

  /* ---------- the chart ---------- */
  function chart(el, d) {
    const W = Math.max(260, el.clientWidth || 600), H = Math.max(120, el.clientHeight || 200), padL = 34, padR = 18, padT = 18, padB = 22;
    const S = d.series || [], n = S.length; if (!n) { el.innerHTML = ''; return }
    const vals = S.map(x => x.v).filter(v => v != null);
    const goal = d.goal?.target, showGoal = goal != null && (d.kind === 'level' || d.step === 'day');
    let lo = d.kind === 'sum' ? 0 : Math.min(...vals, ...(showGoal ? [goal] : [])), hi = Math.max(...vals, ...(showGoal ? [goal] : []), d.kind === 'sum' ? 1 : -Infinity);
    if (d.kind === 'level') { const pad = (hi - lo) * .12 || Math.max(1, Math.abs(hi) * .02); lo -= pad; hi += pad }
    else hi *= 1.12;
    const X = i => padL + (n === 1 ? (W - padL - padR) / 2 : i / (n - 1) * (W - padL - padR)), Y = v => padT + (1 - (v - lo) / (hi - lo || 1)) * (H - padT - padB);
    const bw = Math.max(2, Math.min(26, (W - padL - padR) / n * .62));
    const ticks = [0, Math.floor((n - 1) / 2), n - 1].filter((v, i, a) => a.indexOf(v) === i).map((i, k, a) => `<text x="${X(i).toFixed(1)}" y="${H - 4}" text-anchor="${a.length > 1 && k === 0 ? 'start' : a.length > 1 && k === a.length - 1 ? 'end' : 'middle'}" fill="rgba(var(--c2-rgb),.55)" style="font-size:9px;letter-spacing:.12em">${esc(lab(S[i].d, d.step).toUpperCase())}</text>`).join('');
    const yl = [hi, (hi + lo) / 2, lo].map(v => `<text x="${padL - 8}" y="${(Y(v) + 3).toFixed(1)}" text-anchor="end" fill="rgba(var(--c2-rgb),.45)" style="font-size:9px">${esc(fmt(v, d.unit))}</text><line x1="${padL}" x2="${W - padR}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="rgba(var(--c-rgb),.1)" stroke-width=".5"/>`).join('');
    const gl = showGoal ? `<line x1="${padL}" x2="${W - padR}" y1="${Y(goal).toFixed(1)}" y2="${Y(goal).toFixed(1)}" stroke="#5fe3a1" stroke-width=".6" stroke-dasharray="3 4" style="animation:evin .8s both 1.2s"/><text x="${W - padR}" y="${(Y(goal) - 6).toFixed(1)}" text-anchor="end" fill="#5fe3a1" style="font-size:9px;letter-spacing:.16em;animation:evin .8s both 1.3s">GOAL ${esc(fmt(goal, d.unit))}</text>` : '';
    let marks = '';
    if (d.kind === 'sum') {
      const today = S.findIndex(x => x.d === d.today || x.d === (d.today || '').slice(0, 7)), top = S.reduce((m, x, i) => (x.v || 0) > (S[m].v || 0) ? i : m, 0);
      marks = S.map((x, i) => x.v ? `<rect class="tk-bar" style="--i:${i}" x="${(X(i) - bw / 2).toFixed(1)}" y="${Y(x.v).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, Y(0) - Y(x.v)).toFixed(1)}" rx="1" fill="url(#tkg${i === today ? 'a' : 'c'})" style="--i:${i};filter:drop-shadow(0 0 6px rgba(var(${i === today ? '--a-rgb' : '--c-rgb'}),.5))"/>` : x.v === 0 ? `<line x1="${(X(i) - bw / 2).toFixed(1)}" x2="${(X(i) + bw / 2).toFixed(1)}" y1="${Y(0)}" y2="${Y(0)}" stroke="rgba(var(--c-rgb),.35)" stroke-width=".5"/>` : '').join('')
        + [top, today].filter((i, k, a) => i >= 0 && S[i].v && a.indexOf(i) === k).map(i => `<text x="${X(i).toFixed(1)}" y="${(Y(S[i].v) - 7).toFixed(1)}" text-anchor="middle" fill="#fff" style="font-size:10.5px;font-weight:300;animation:evin .5s both 1.3s">${esc(fmt(S[i].v, d.unit))}</text>`).join('');
    } else {
      const pts = S.map((x, i) => x.v == null ? null : [X(i), Y(x.v), x]).filter(Boolean);
      const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
      const last = pts.at(-1);
      marks = (pts.length > 1 ? `<path d="${line}L${pts.at(-1)[0].toFixed(1)} ${H - padB}L${pts[0][0].toFixed(1)} ${H - padB}Z" fill="url(#tkf)" style="animation:evin 1.2s both .6s"/><path d="${line}" fill="none" stroke="rgba(var(--c-rgb),1)" stroke-width="2" stroke-linejoin="round" pathLength="2000" class="ev-draw" style="filter:drop-shadow(0 0 6px rgba(var(--c-rgb),.9))"/>` : '')
        + (pts.length <= 40 ? pts.map((p, i) => `<circle class="tk-dot" style="--i:${i}" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="2.2" fill="rgba(var(--c-rgb),1)"/>`).join('') : '')
        + (last ? `<circle class="tk-last" cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="4" fill="none" stroke="#fff"/><circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="4.5" fill="#fff" style="animation:evin .4s both 1.4s"/><text x="${last[0].toFixed(1)}" y="${(last[1] - 11).toFixed(1)}" text-anchor="${last[0] > W - padR - 30 ? 'end' : 'middle'}" fill="#fff" style="font-size:11px;font-weight:300;animation:evin .5s both 1.5s">${esc(fmt(last[2].v, d.unit))}</text>` : '');
    }
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}"><defs>
      <linearGradient id="tkf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(var(--c-rgb),.3)"/><stop offset="1" stop-color="rgba(var(--c-rgb),0)"/></linearGradient>
      <linearGradient id="tkgc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(var(--c-rgb),.95)"/><stop offset="1" stop-color="rgba(var(--c-rgb),.08)"/></linearGradient>
      <linearGradient id="tkga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(var(--a-rgb),1)"/><stop offset="1" stop-color="rgba(var(--a-rgb),.1)"/></linearGradient></defs>
      ${yl}<line x1="${padL}" x2="${W - padR}" y1="${H - padB}" y2="${H - padB}" stroke="rgba(var(--c-rgb),.35)" stroke-width=".5"/>${ticks}${gl}${marks}</svg>`;
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('tk-grow')));
  }

  // Delta styling: green when it moves toward the goal, accent when away, plain when there is no goal.
  const tone = (delta, d) => !delta || !d.goal ? '' : (delta < 0) === (d.goal.direction === 'down') ? 'tk-good' : 'tk-bad';
  const arrow = v => v > 0 ? '▲' : v < 0 ? '▼' : '';
  const sgn = (v, u) => `${arrow(v)} ${fmt(Math.abs(v), u)}`;

  function metricView(root, d, h) {
    const sum = d.kind === 'sum', u = d.unit;
    const big = sum ? (d.total || 0) : d.latest.value;
    const cnt = d.metric === 'run' || d.metric === 'gym' || d.metric === 'walk' || d.metric === 'cycle' || d.metric === 'swim';
    const deltas = sum ? [
      cnt ? [String(d.count), (d.metric === 'gym' ? 'sessions' : d.metric + 's') + ' ' + d.period_name] : null,
      d.today_value != null && d.step === 'day' ? [fmt(d.today_value, u), 'today'] : null,
      d.avg ? [fmt(d.avg, u), 'avg on logged ' + (d.step === 'month' ? 'months' : 'days')] : null,
      [fmt(d.latest.value, u), 'last · ' + dayLab(d.latest.date)],
    ] : [
      d.prev ? [sgn(d.delta_last, u), 'vs last · ' + dayLab(d.prev.date), tone(d.delta_last, d)] : null,
      d.start && d.entries_total > 1 ? [sgn(d.delta_start, u), 'vs start · ' + dayLab(d.start.date), tone(d.delta_start, d)] : null,
      d.min != null && d.max != null && d.max !== d.min ? [`${fmt(d.min, u)}–${fmt(d.max, u)}`, 'range · ' + d.period_name] : null,
    ];
    const g = d.goal;
    const gp = g ? (g.progress != null ? g.progress : g.hit ? 1 : sum && g.target ? Math.min(1, (d.avg || 0) / g.target) : 0) : 0;
    // last 7 days lit for streaks
    const days = sum && d.step === 'day' ? (() => { const out = [], t = Date.parse(d.today + 'T00:00:00Z'), have = new Set((d.series || []).filter(x => x.v).map(x => x.d)); for (let k = 6; k >= 0; k--) out.push(have.has(new Date(t - k * 864e5).toISOString().slice(0, 10))); return out })() : null;
    root.innerHTML = `<div class="ev-k">Tracker · ${esc(d.label)} · ${esc(d.period_name)}</div>
      <div class="tk-head"><div class="tk-val"><span class="ev-big tk-big">0</span><span class="tk-u">${esc(un(u))}</span>${sum ? `<span class="tk-of">${esc(d.period_name)}</span>` : ''}</div>
        ${g ? `<div class="tk-goal">${EV.ring(gp, { size: 64, stroke: 2, col: g.hit || g.toward ? '95,227,161' : 'var(--c-rgb)', label: Math.round(gp * 100) + '%' })}<div><div class="ev-k">Goal ${esc(fmt(g.target, u))}${sum ? ' a ' + (d.step === 'month' ? 'month' : 'day') : ''}</div><div class="ev-sub">${g.hit ? 'Reached' : sum ? `${fmt(Math.abs(g.left), u)} ${g.direction === 'down' ? 'over' : 'short'} on average` : `${fmt(Math.abs(g.left), u)} ${esc(un(u))} to go`}</div></div></div>` : ''}
        ${days && d.streak > 1 ? `<div class="tk-streak"><b>${d.streak}</b><div><div class="ev-k">day streak</div><div>${days.map(x => `<i class="${x ? 'on' : ''}"></i>`).join(' ')}</div></div></div>` : ''}</div>
      <div class="tk-d">${deltas.filter(Boolean).map((x, i) => `<span style="--i:${i}"><b class="${x[2] || ''}">${esc(x[0])}</b><small>${esc(x[1])}</small></span>`).join('')}</div>
      <div class="tk-ch"></div>
      <div class="ev-foot">Say <b>this week</b> · <b>this year</b> · <b>set my goal to ${esc(g ? fmt(g.target, u) : d.metric === 'weight' ? '78' : d.metric === 'step' ? '10000' : '…')}</b> · <b>show everything</b></div>`;
    const el = root.querySelector('.tk-big');
    EV.countUp(el, big, { dp: dp(big, u), ms: 1300, from: sum ? 0 : big * .9 });
    EV.sweep(root);
    const ch = root.querySelector('.tk-ch');
    let w = 0; const draw = () => { const nw = Math.round(ch.clientWidth); if (Math.abs(nw - w) < 8) return; w = nw; chart(ch, d) };
    const ro = new ResizeObserver(draw); ro.observe(ch); draw(); h.cleanup.push(() => ro.disconnect());
  }

  function overview(root, d) {
    const ms = d.metrics || [];
    root.innerHTML = `<div class="ev-k">Tracker · everything · last 30 days</div>
      <div class="ev-h">${ms.length} thing${ms.length === 1 ? '' : 's'} tracked</div>
      <div class="tk-grid">${ms.map((m, i) => {
        // Levels carry forward over empty days so the sparkline reads as a trend; counts stay per day.
        let last = null; const sp = (m.spark || []).map(v => v == null ? (m.kind === 'level' ? last : 0) : (last = v)).filter(v => v != null);
        const sub = m.kind === 'level' ? (m.delta ? `${arrow(m.delta)} ${fmt(Math.abs(m.delta), m.unit)} vs last` : 'latest') + ` · ${dayLab(m.date)}` : `${m.date === d.today ? 'today' : dayLab(m.date)} · ${fmt(m.total_30 || 0, m.unit)} in 30 days${m.streak > 1 ? ` · ${m.streak}-day streak` : ''}`;
        return `<div class="tk-m" style="--i:${i}"><div class="ev-k">${esc(m.label)}${m.goal != null ? ` · goal ${esc(fmt(m.goal, m.unit))}` : ''}</div>
          <div class="tk-mv"><span data-v="${m.latest}" data-u="${esc(m.unit)}">0</span><small>${esc(un(m.unit))}</small></div>
          <div class="ev-sub">${esc(sub)}</div><div class="tk-sp">${sp.length > 1 ? EV.spark(sp, { w: 200, h: 46 }) : ''}</div></div>` }).join('')}</div>
      <div class="ev-foot">Say <b>show my ${esc(ms[0]?.metric || 'weight')}</b> · <b>log 2 litres of water</b></div>`;
    root.querySelectorAll('[data-v]').forEach((el, i) => EV.countUp(el, +el.dataset.v, { dp: dp(+el.dataset.v, el.dataset.u), ms: 1000 + i * 120 }));
  }

  let cur = null;
  UI.registerPanel('tracker', (body, d, h) => {
    cur = { h, d };
    body.innerHTML = '<div class="ev"></div>';
    const root = body.firstChild;
    if (d.mode === 'overview') overview(root, d); else metricView(root, d, h);
    h.cleanup.push(() => { if (cur?.h === h) cur = null });
  }, { safe: true });

  /* ---------- voice follow-ups while the panel is open ---------- */
  const open = () => !!(cur && document.body.contains(cur.h.body));
  const whenOpen = re => ({ [Symbol.match]: t => open() ? String(t).toLowerCase().trim().replace(/[.!?]+$/, '').replace(/,/g, '').match(re) : null });
  async function ask(body) {
    if (!tok()) return window.brain?.ready?.() ? window.brain.ask(body.op === 'goal' ? `set my ${body.metric} goal to ${body.target}` : `show my ${body.metric || 'tracked stats'} ${body.period === 'all' ? 'all time' : 'this ' + (body.period || 'month')}`) : J.say('Your tracker lives on my server. Link this device first.');
    try { const r = await api(body); if (r.show) UI.show(r.show.input || r.show); return J.say(r.say || 'Done.') }
    catch (e) { return J.say(e.message) }
  }
  const PER = { week: 'week', month: 'month', year: 'year' };
  J.addIntent(whenOpen(/^(?:(?:and |what about |how about |show(?: me)? |over |for )?(?:this|the last|last|the past|past) (week|month|year)|(?:show(?: me)? |over )?(?:all time|all of it|since (?:i|the) start(?:ed)?|ever|from the start))$/), m => {
    if (cur.d.mode === 'overview') return J.say('Which one? Say show my weight, for example.');
    return ask({ metric: cur.d.metric, period: PER[m[1]] || 'all' });
  });
  J.addIntent(whenOpen(/^(?:(?:set|make|change) (?:my |the )?(?:(\w+(?: \w+)?) )?(?:goal|target)(?: weight)?(?: to| at)?|(?:my )?(?:goal|target)(?: weight)? (?:is|of)|aim for|i want to (?:get to|hit|reach))\s+(\d+(?:\.\d+)?)\s*(k|kg|kgs|kilos?|km|l|litres?|liters?|steps|hours?)?(?: a day| per day| daily)?$/), m => {
    const metric = m[1] && !/^(my|the)$/.test(m[1]) ? m[1] : cur.d.metric;
    if (!metric) return J.say('Which one is the goal for?');
    return ask({ op: 'goal', metric, target: +m[2] });
  });
  J.addIntent(whenOpen(/^(?:show(?: me)? )?(?:everything|all(?: of)? my (?:stats|metrics|tracking)|all metrics|the overview|overview|all of them)$/), () => ask({}));
  J.addIntent(whenOpen(/^(?:what about|how about|and|show(?: me)?|switch to) (?:my )?(?!(?:me|it|that|this|them|those|everything|all|the|last|past)\b)([a-z][a-z ]{1,24}?)(?: this (week|month|year))?$/), m => {
    return ask({ metric: m[1], period: PER[m[2]] || cur.d.period || 'month' });
  });
  J.everydayTracker = { open, ask };
})();
