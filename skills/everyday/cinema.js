// Cinema panel ('cinema'): the top pick as a big poster with its showtimes as glowing pills (past ones dimmed, the
// next one pulsing), then the rest as a row of posters sliding in over a reflective floor, each with its own pills,
// cinema and distance. Voice while open: "tell me about the second one", "take me to the cinema" / "take me to the
// third one", "anything later", "which one's in English".
(() => {
  const J = window.J, UI = window.JarvisUI, EV = window.EV; if (!J || !UI || !EV) return;
  const esc = EV.esc;
  const css = document.createElement('style');
  css.textContent = `
.cn-top{display:grid;grid-template-columns:auto 1fr;gap:4%;align-items:end;flex:0 0 auto;animation:evin .7s both}
.cn-post{position:relative;aspect-ratio:2/3;border-radius:3px;overflow:visible;-webkit-box-reflect:below 5px linear-gradient(transparent 76%,rgba(0,0,0,.3))}
.cn-post img,.cn-post .cn-blank{display:block;width:100%;height:100%;object-fit:cover;border-radius:3px;box-shadow:0 0 28px rgba(var(--c-rgb),.35),0 0 0 .5px rgba(var(--c-rgb),.5)}
.cn-blank{display:flex!important;align-items:center;justify-content:center;text-align:center;padding:8px;font:200 18px/1.2 var(--evf);color:#fff;background:radial-gradient(circle at 50% 30%,rgba(var(--c-rgb),.35),rgba(var(--c-rgb),.05) 70%)}
.cn-big{width:var(--tw,180px)}
.cn-top{margin-bottom:calc(var(--tw,180px)*.38)}
.cn-n{position:absolute;top:-10px;left:-10px;font:200 26px/1 var(--evf);color:#fff;text-shadow:0 0 12px rgba(var(--c-rgb),1)}
.cn-info{min-width:0;padding-bottom:6px}
.cn-info .ev-h{font-size:clamp(22px,3.2vw,34px)}
.cn-meta{font:400 10px var(--evf);letter-spacing:.2em;text-transform:uppercase;color:rgba(var(--c-rgb),1);margin:6px 0}
.cn-why{font:300 15px/1.4 var(--evf);color:rgba(var(--c2-rgb),.9);max-width:46ch}
.cn-where{font:300 13px var(--evf);color:#fff;margin:10px 0 8px}.cn-where small{color:rgba(var(--c2-rgb),.65);letter-spacing:.06em}
.cn-lang{display:inline-block;font:400 10px var(--evf);letter-spacing:.14em;text-transform:uppercase;color:rgba(var(--a-rgb),1);margin-left:8px}
.cn-pills{display:flex;flex-wrap:wrap;gap:6px}
.cn-pill{font:300 13px/1 var(--evf);font-variant-numeric:tabular-nums;padding:5px 9px;border-radius:99px;color:#fff;border:.5px solid rgba(var(--c-rgb),.7);box-shadow:0 0 10px rgba(var(--c-rgb),.35),inset 0 0 8px rgba(var(--c-rgb),.25);animation:evin .5s both;animation-delay:calc(var(--j)*.05s + .5s)}
.cn-pill.past{opacity:.28;box-shadow:none;text-decoration:line-through;text-decoration-thickness:.5px}
.cn-pill.next{border-color:rgba(var(--a-rgb),1);box-shadow:0 0 14px rgba(var(--a-rgb),.8),inset 0 0 10px rgba(var(--a-rgb),.4);animation:evin .5s both .5s,cnpulse 1.6s infinite 1s}
.cn-row{flex:1 1 0;min-height:0;display:flex;gap:3.4%;align-items:flex-start;padding-top:18px;border-top:.5px solid rgba(var(--c-rgb),.2);overflow:hidden;scrollbar-width:none}
.cn-f{flex:0 1 auto;width:max(var(--pw,120px),180px);min-width:0;animation:cnslide .9s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--i)*.12s + .3s);transition:transform .4s,filter .4s}
.cn-f .cn-post{width:var(--pw,120px);max-width:100%}
.cn-f b{display:block;margin-top:calc(var(--pw,120px)*.4);font:400 13px/1.25 var(--evf);color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cn-f small{display:block;font:300 11px/1.3 var(--evf);color:rgba(var(--c2-rgb),.7);margin:2px 0 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cn-f .cn-pill{font-size:11px;padding:3px 7px}
.cn-f.on{transform:translateY(-6px) scale(1.04);filter:drop-shadow(0 0 14px rgba(var(--c-rgb),.8))}
.cn-top.on .cn-post img{box-shadow:0 0 40px rgba(var(--c-rgb),.7),0 0 0 .5px rgba(var(--c-rgb),1)}
.cn-narrow .cn-top{grid-template-columns:auto 1fr;gap:16px;--tw:110px}
.cn-narrow .cn-why{font-size:13px}
.cn-narrow .cn-row{flex:0 0 auto;overflow:visible;display:grid;grid-template-columns:repeat(2,1fr);gap:20px 16px;--pw:96px}
.cn-narrow .cn-f{width:auto}
.cn-compact .cn-f{display:grid;grid-template-columns:var(--pw) 1fr;gap:0 12px;align-items:start;width:auto;flex:1 1 0}
.cn-compact .cn-post{-webkit-box-reflect:unset}.cn-compact .cn-f b{margin-top:0}.cn-compact .cn-f .cn-pills{grid-column:2}.cn-compact .cn-f small{grid-column:2}.cn-compact .cn-f b{grid-column:2;grid-row:1}
.cn-compact .cn-f .cn-post{grid-row:1/span 3}
@keyframes cnslide{from{opacity:0;transform:translateX(60px) rotateY(-25deg);filter:blur(6px)}}
@keyframes cnpulse{0%,100%{box-shadow:0 0 8px rgba(var(--a-rgb),.5),inset 0 0 6px rgba(var(--a-rgb),.3)}50%{box-shadow:0 0 20px rgba(var(--a-rgb),1),inset 0 0 12px rgba(var(--a-rgb),.55)}}`;
  document.head.append(css);

  let cur = null;
  const nowHM = tz => { try { return new Date().toLocaleTimeString('en-GB', { timeZone: tz || undefined, hour: '2-digit', minute: '2-digit', hour12: false }) } catch { return new Date().toTimeString().slice(0, 5) } };
  const isToday = d => !d.day || /^(today|tonight|this evening|now|later)/i.test(d.day);
  // The next showtime still to come today (or the first one on another day).
  const nextOf = (f, d) => { const now = isToday(d) ? nowHM(d.tz) : '00:00'; return f.times.find(t => t >= now) || null };
  const img = f => { const u = /^https:\/\//.test(f.poster || '') ? UI.safeUrl(f.poster) : ''; return u ? `<img src="${esc(u)}" alt="${esc(f.title)}" loading="eager">` : `<div class="cn-blank">${esc(f.title)}</div>` };
  const pills = (f, d) => {
    const now = isToday(d) ? nowHM(d.tz) : '', nx = nextOf(f, d);
    return f.times.length ? `<div class="cn-pills">${f.times.map((t, j) => `<span class="cn-pill${now && t < now ? ' past' : ''}${t === nx ? ' next' : ''}" data-f="${f.n}" data-t="${esc(t)}" style="--j:${j}">${esc(t)}</span>`).join('')}</div>` : `<div class="cn-where"><small>times not listed, check the cinema</small></div>`;
  };
  const dist = f => f.km != null ? ` · ${f.km < 1 ? Math.round(f.km * 1000) + ' m' : f.km + ' km'}` : '';

  // Posters are sized from the room there is, so the whole row (titles and pills too) always fits on a laptop panel.
  function size(b) {
    const ev = b.firstElementChild, row = b.querySelector('.cn-row'); if (!ev) return;
    if (ev.classList.contains('cn-narrow')) return;
    const H = b.clientHeight || 600, W = b.clientWidth || 900;
    ev.style.setProperty('--tw', Math.round(Math.max(90, Math.min(210, W * .17, H * .34 / 1.5))) + 'px');
    if (!row) return;
    const n = row.children.length, gap = W * .034, avail = row.clientHeight - 18 - 64; // title, cinema, pills under each
    let pw = Math.min(160, avail / 1.5 / 1.28, (row.clientWidth - gap * (n - 1)) / n);
    // A short panel: each film becomes a small poster with its title and pills beside it.
    const compact = pw < 80; row.classList.toggle('cn-compact', compact);
    if (compact) pw = Math.max(40, Math.min(90, (row.clientHeight - 26) / 1.5));
    row.style.setProperty('--pw', Math.round(pw) + 'px');
  }
  // Voice-only: when it doesn't all fit (phone column), drift down to show the rest, then back up.
  function drift(get, h) {
    let dir = 1, t = setTimeout(function go() {
      const el = get(); if (!el?.isConnected) return; const over = el.scrollHeight - el.clientHeight;
      if (over > 8) { el.scrollTo({ top: dir > 0 ? over : 0, behavior: 'smooth' }); dir = -dir }
      t = setTimeout(go, dir < 0 ? 7000 : 9000);
    }, 4500);
    h.cleanup.push(() => clearTimeout(t));
  }
  function render(b, d) {
    const narrow = !EV.wide(b), [top, ...rest] = d.films;
    b.innerHTML = `<div class="ev${narrow ? ' cn-narrow' : ''}">
      <div><div class="ev-k">Cinema · ${esc(d.area || '')}${d.day ? ' · ' + esc(d.day) : ''}</div><div class="ev-h">${d.film ? `Where ${esc(d.film)} is showing` : `${d.films.length} film${d.films.length === 1 ? '' : 's'} worth seeing${d.day ? ' ' + esc(d.day) : ''}`}</div></div>
      <div class="cn-top" data-n="1"><div class="cn-post cn-big">${img(top)}<span class="cn-n">1</span></div>
        <div class="cn-info"><div class="ev-k" style="color:rgba(var(--a-rgb),1)">Top pick</div><div class="ev-h">${esc(top.title)}</div>
          <div class="cn-meta">${[top.genre, top.runtime, top.rating].filter(Boolean).map(esc).join(' · ')}</div>
          <div class="cn-why">${esc(top.why || '')}</div>
          <div class="cn-where">${esc(top.cinema)}<small>${esc(dist(top))}</small>${top.language ? `<span class="cn-lang">${esc(top.language)}</span>` : ''}</div>${pills(top, d)}</div></div>
      ${rest.length ? `<div class="cn-row">${rest.map((f, i) => `<div class="cn-f" data-n="${f.n}" style="--i:${i}"><div class="cn-post">${img(f)}<span class="cn-n" style="font-size:18px">${f.n}</span></div>
        <b>${esc(f.title)}</b><small>${esc(f.cinema)}${esc(dist(f))}${f.language ? ' · ' + esc(f.language) : ''}</small>${pills(f, d)}</div>`).join('')}</div>` : '<div style="flex:1"></div>'}
      <div class="ev-foot">Say <b>tell me about the second one</b> · <b>take me to the cinema</b> · <b>anything later</b></div></div>`;
    // A dead poster link becomes the title card instead of a broken image.
    size(b);
    b.querySelectorAll('.cn-post img').forEach(i => { i.onerror = () => { const x = document.createElement('div'); x.className = 'cn-blank'; x.textContent = i.alt; i.replaceWith(x) } });
  }

  UI.registerPanel('cinema', (b, d, h) => {
    if (!d?.films?.length) { b.innerHTML = `<div class="ev"><div class="ev-h">Nothing showing that I could find.</div></div>`; return }
    render(b, d);
    let wasWide = EV.wide(b);
    const ro = new ResizeObserver(() => { const w = EV.wide(b); if (w !== wasWide) { wasWide = w; render(b, d); focus(cur?.on || 0) } else size(b) });
    drift(() => b.firstElementChild, h);
    ro.observe(b);
    // Keep the pills honest while it stays open: a showtime passing dims, the next one starts pulsing.
    const tick = setInterval(() => {
      if (!isToday(d)) return; const now = nowHM(d.tz);
      b.querySelectorAll('.cn-pill[data-t]').forEach(p => { const f = d.films.find(x => x.n === +p.dataset.f); p.classList.toggle('past', p.dataset.t < now); p.classList.toggle('next', !!f && nextOf(f, d) === p.dataset.t) });
    }, 30e3);
    h.cleanup.push(() => { ro.disconnect(); clearInterval(tick); if (cur?.h === h) cur = null });
    cur = { d, h, on: 0 };
  }, { safe: true });

  /* ---------- voice follow-ups while the panel is open ---------- */
  const open = () => !!(cur && document.body.contains(cur.h.body));
  const whenOpen = re => ({ [Symbol.match]: s => open() ? String(s).toLowerCase().match(re) : null });
  const ORD = { first: 1, one: 1, top: 1, '1st': 1, second: 2, two: 2, '2nd': 2, third: 3, three: 3, '3rd': 3, fourth: 4, four: 4, '4th': 4, fifth: 5, five: 5, '5th': 5, sixth: 6, six: 6, '6th': 6 };
  const pickN = s => { s = String(s || '').toLowerCase(); const m = s.match(/\b(\d)\b/); if (m) return +m[1]; if (/\blast\b/.test(s)) return cur.d.films.length; for (const [w, n] of Object.entries(ORD)) if (new RegExp('\\b' + w + '\\b').test(s)) return n; const f = cur.d.films.find(x => s.includes(x.title.toLowerCase())); return f ? f.n : 0 };
  function focus(n) {
    if (!cur) return; cur.on = n; const b = cur.h.body;
    b.querySelectorAll('[data-n]').forEach(el => el.classList.toggle('on', +el.dataset.n === n));
  }
  const film = n => cur.d.films.find(f => f.n === n);
  const spoken = (f, d) => { const nx = nextOf(f, d); return nx ? `next showing at ${nx}` : f.times.length ? `last showing was ${f.times.at(-1)}` : 'no times listed' };

  J.addIntent(whenOpen(/^(?:tell me (?:more )?about|more (?:about|on)|what(?:'s| is) |what about |describe )\s*(?:the )?(?:number )?(.+?)(?: one| film| movie)?\??$/), m => {
    const n = pickN(m[1]); const f = n && film(n); if (!f) return window.brain?.ready() ? window.brain.ask(m.input) : J.say("Which one? Say the first, second or third.");
    focus(n); cur.h.touch?.();
    return J.say(`${f.title}. ${f.why || f.genre}.${f.runtime ? ' It runs ' + f.runtime + '.' : ''} It's at ${f.cinema}, ${spoken(f, cur.d)}${f.language ? ', ' + f.language : ''}.`);
  });
  J.addIntent(whenOpen(/^(?:(?:take|get) me|directions|navigate|how do i get|let'?s go)(?: to)? (?:the )?(cinema|there|it|that one|(?:number )?\w+(?: one)?)$/), m => {
    const n = /cinema|there|it|that one/.test(m[1]) ? (cur.on || 1) : pickN(m[1]); const f = film(n) || film(1);
    focus(f.n); return J.run(`directions to ${f.cinema}, ${f.address}`, true);
  });
  J.addIntent(whenOpen(/^(?:is there )?(?:anything|something|any) later\b|^(?:what(?:'s| is) )?the (?:latest|last) (?:showing|one|film)|later (?:showings|times)$/), () => {
    const later = cur.d.films.flatMap(f => f.times.map(t => ({ f, t }))).filter(x => x.t >= '20:00').sort((a, b) => b.t.localeCompare(a.t));
    cur.h.touch?.();
    if (!later.length) return J.say("Nothing much late tonight. The last one I've got is " + (() => { const all = cur.d.films.flatMap(f => f.times.map(t => ({ f, t }))).sort((a, b) => b.t.localeCompare(a.t)); return all[0] ? `${all[0].f.title} at ${all[0].t}.` : 'nothing listed.' })());
    const seen = new Set(), top = later.filter(x => !seen.has(x.f.n) && seen.add(x.f.n)).slice(0, 3);
    focus(top[0].f.n);
    return J.say(`Latest is ${top[0].f.title} at ${top[0].t}${top[1] ? `, or ${top[1].f.title} at ${top[1].t}` : ''}${top[2] ? `, and ${top[2].f.title} at ${top[2].t}` : ''}.`);
  });
  J.addIntent(whenOpen(/\b(english|subtitle|subtitles|subbed|dubbed|original (?:language|soundtrack))\b/), () => {
    const en = cur.d.films.filter(f => /english|original|soundtrack|\ben\b|eng\b/i.test(f.language || ''));
    cur.h.touch?.();
    if (!en.length) return J.say("I can't see the language on these listings, so check with the cinema before you go.");
    focus(en[0].n);
    return J.say(`${en.map(f => f.title).slice(0, 3).join(', ')} ${en.length === 1 ? 'is' : 'are'} in English. ${en[0].title}'s ${spoken(en[0], cur.d)} at ${en[0].cinema}.`);
  });
})();
