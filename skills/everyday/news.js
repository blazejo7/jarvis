// News panel ('news', from the brain tool news_headlines in server/everyday/news.js): a hero story whose picture
// fades into the dark, a cascading stream of headlines with source and time, and a slow ticker of the rest.
// While it is open: "read me the first one", "tell me more about number three", "more" / "next", "back",
// "open the second one".
(() => {
  const J = window.J, UI = window.JarvisUI, EV = window.EV; if (!J || !UI || !EV) return;
  const esc = EV.esc;
  const tok = () => { try { return localStorage.getItem('jarvis.serverToken') || '' } catch { return '' } };
  const api = async (path, body) => {
    const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok() }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'HTTP ' + r.status), { status: r.status }); return j;
  };

  const css = document.createElement('style');
  css.textContent = `
.nw{gap:0;padding:0 0 22px}
.nw-grid{position:relative;flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:0 4%;padding:16px 5% 0}
.nw-hero{position:relative;min-height:0;display:flex;flex-direction:column;justify-content:flex-end;padding:0 0 18px;cursor:pointer}
.nw-pic{position:absolute;inset:-16px -10% 0 -12%;background-size:cover;background-position:center 30%;opacity:0;animation:nwpic 1.6s .15s forwards,nwkb 26s linear infinite alternate;
  -webkit-mask:radial-gradient(ellipse 50% 50% at 50% 42%,#000 45%,transparent 100%);mask:radial-gradient(ellipse 50% 50% at 50% 42%,#000 45%,transparent 100%);filter:saturate(.7) contrast(1.05) brightness(.9)}
.nw-pic::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,transparent 25%,rgba(var(--bg-rgb,2,8,15),.75) 62%,rgba(var(--bg-rgb,2,8,15),.95) 85%),linear-gradient(90deg,rgba(var(--c-rgb),.12),transparent 60%)}
.nw-scan{position:absolute;inset:-16px -10% 0 -12%;pointer-events:none;background:repeating-linear-gradient(0deg,rgba(var(--c-rgb),.05) 0 1px,transparent 1px 3px);-webkit-mask:radial-gradient(ellipse 50% 50% at 50% 42%,#000 40%,transparent 100%);mask:radial-gradient(ellipse 50% 50% at 50% 42%,#000 40%,transparent 100%)}
.nw-orb{position:absolute;left:4%;top:8%;width:min(46%,260px);aspect-ratio:1;border-radius:50%;border:.5px solid rgba(var(--c-rgb),.45);box-shadow:0 0 60px rgba(var(--c-rgb),.18) inset;animation:evin 1s both}
.nw-orb::before,.nw-orb::after{content:"";position:absolute;inset:16%;border-radius:50%;border:.5px solid rgba(var(--c-rgb),.3)}
.nw-orb::after{inset:-1px;border:0;background:conic-gradient(from 0deg,rgba(var(--c-rgb),.35),transparent 25%);animation:nwspin 6s linear infinite;-webkit-mask:radial-gradient(circle,transparent 60%,#000 61%);mask:radial-gradient(circle,transparent 60%,#000 61%)}
.nw-txt{position:relative;animation:evin .9s both .2s}
.nw-k{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap}
.nw-k em{font:400 10px var(--evf);font-style:normal;letter-spacing:.24em;text-transform:uppercase;color:rgba(var(--a-rgb),1)}
.nw-hl{font:300 clamp(20px,2.5vw,30px)/1.18 var(--evf);color:#fff;text-shadow:0 0 18px rgba(var(--c-rgb),.55),0 1px 2px rgba(0,0,0,.8);margin:8px 0 8px;letter-spacing:.005em}
.nw-bl{font:300 13.5px/1.45 var(--evf);color:rgba(var(--c2-rgb),.88);max-width:46em;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.nw-src{font:400 11px var(--evf);letter-spacing:.06em;color:rgba(var(--c-rgb),1)}
.nw-src i{font-style:normal;color:rgba(var(--c2-rgb),.6)}
.nw-sum{font:300 14px/1.5 var(--evf);color:rgba(var(--c2-rgb),1);margin-top:8px;padding-left:10px;border-left:.5px solid rgba(var(--a-rgb),.9)}
.nw-sum.wait{color:rgba(var(--c-rgb),.9);animation:evpulse 1.2s infinite}
.nw-list{min-height:0;overflow:auto;scrollbar-width:none;padding:4px 0 26px;-webkit-mask:linear-gradient(transparent,#000 14px,#000 calc(100% - 40px),transparent);mask:linear-gradient(transparent,#000 14px,#000 calc(100% - 40px),transparent)}
.nw-list::-webkit-scrollbar{display:none}
.nw-r{position:relative;display:grid;grid-template-columns:2.1em 1fr;gap:3px 10px;padding:11px 4px 11px 0;cursor:pointer;animation:nwin .7s cubic-bezier(.2,.7,.2,1) both;animation-delay:calc(.25s + var(--i)*.09s);transition:background .3s}
.nw-r::after{content:"";position:absolute;left:0;right:0;bottom:0;height:.5px;background:linear-gradient(90deg,rgba(var(--c-rgb),.55),rgba(var(--c-rgb),.12) 70%,transparent);transform-origin:left;transform:scaleX(0);animation:nwline .9s cubic-bezier(.3,.7,.2,1) forwards;animation-delay:calc(.35s + var(--i)*.09s)}
.nw-r.on{background:linear-gradient(90deg,rgba(var(--c-rgb),.13),transparent 80%)}
.nw-r.on::before{content:"";position:absolute;left:-8px;top:12%;bottom:12%;width:1.5px;background:rgba(var(--a-rgb),1);box-shadow:0 0 10px rgba(var(--a-rgb),1)}
.nw-n{grid-row:span 2;font:200 22px/1 var(--evf);color:rgba(var(--c-rgb),1);text-shadow:0 0 10px rgba(var(--c-rgb),.7);font-variant-numeric:tabular-nums}
.nw-t{font:400 14.5px/1.32 var(--evf);color:#fff}
.nw-m{font:400 10.5px var(--evf);letter-spacing:.06em;color:rgba(var(--c-rgb),.95);display:flex;gap:8px;flex-wrap:wrap;align-items:baseline}
.nw-m span{color:rgba(var(--c2-rgb),.55)}
.nw-tag{font:400 9px var(--evf);letter-spacing:.2em;text-transform:uppercase;color:rgba(var(--a-rgb),1)}
.nw-r .nw-sum{grid-column:2}
.nw-tick{position:relative;height:30px;flex:none;overflow:hidden;border-top:.5px solid rgba(var(--c-rgb),.22);-webkit-mask:linear-gradient(90deg,transparent,#000 10%,#000 90%,transparent);mask:linear-gradient(90deg,transparent,#000 10%,#000 90%,transparent);margin:0 3%}
.nw-tick div{position:absolute;left:0;top:8px;white-space:nowrap;font:300 11.5px var(--evf);letter-spacing:.04em;color:rgba(var(--c2-rgb),.7);animation:nwtick var(--dur,90s) linear infinite}
.nw-tick b{font-weight:400;color:rgba(var(--c-rgb),1);margin:0 6px 0 22px;letter-spacing:.14em;font-size:9.5px;text-transform:uppercase}
.nw-foot{display:flex;justify-content:space-between;gap:12px;padding:6px 5% 10px;flex:none}
.nw-live{display:inline-block;width:6px;height:6px;border-radius:50%;background:rgba(var(--a-rgb),1);box-shadow:0 0 8px rgba(var(--a-rgb),1);margin-right:8px;animation:evpulse 1.4s infinite;vertical-align:1px}
.nw.narrow .nw-grid{grid-template-columns:1fr;grid-template-rows:minmax(150px,46%) minmax(0,1fr);padding:10px 5% 0}
.nw.narrow .nw-hero{padding-bottom:10px}
.nw.narrow .nw-hl{font-size:19px;margin:5px 0;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.nw.narrow .nw-bl{display:none}
.nw.narrow .nw-r{padding:8px 4px 8px 0}
.nw.narrow .nw-t{font-size:13.5px}
.nw.narrow .nw-foot .ev-foot+.ev-foot{display:none}
.nw.noimg .nw-hero{justify-content:center}
@keyframes nwpic{to{opacity:.95}}
@keyframes nwkb{from{transform:scale(1.02) translate(0,0)}to{transform:scale(1.12) translate(-2%,-1.5%)}}
@keyframes nwin{from{opacity:0;transform:translateY(14px);filter:blur(5px)}}
@keyframes nwline{to{transform:scaleX(1)}}
@keyframes nwtick{from{transform:translateX(0)}to{transform:translateX(-50%)}}
@keyframes nwspin{to{transform:rotate(360deg)}}`;
  document.head.append(css);

  const PAGE = 8;
  let cur = null; // { d, h, root, page, on }
  const open = () => !!(cur && cur.d && !cur.d.loading && cur.h.body && document.body.contains(cur.h.body));
  const shown = () => (cur.d.items || []).slice(cur.page * PAGE, cur.page * PAGE + PAGE);
  const meta = x => `<span class="nw-src">${esc(x.source || '')}</span>${x.ago ? `<span>${esc(x.ago)}</span>` : ''}${x.tag ? `<em class="nw-tag">${esc(x.tag)}</em>` : ''}`;

  function render() {
    const { d, root } = cur, items = shown(), hero = items[0];
    if (!hero) { root.innerHTML = `<div class="nw-grid"><div class="ev-sub">No headlines just now.</div></div>`; return }
    const img = hero.image ? UI.safeUrl(hero.image) : '';
    root.classList.toggle('noimg', !img);
    const rest = items.slice(1);
    const all = d.items || [];
    const tick = all.map(x => `<b>${esc(x.source || '')}</b>${esc(x.title)}`).join('');
    root.innerHTML = `<div class="nw-grid">
      <div class="nw-hero" data-n="${hero.n}">${img ? `<div class="nw-pic" style="background-image:url('${esc(img).replace(/'/g, '%27')}')"></div><div class="nw-scan"></div>` : '<div class="nw-orb"></div>'}
        <div class="nw-txt"><div class="nw-k"><span class="ev-k">${cur.page ? 'Page ' + (cur.page + 1) : 'Top story'}</span>${hero.tag ? `<em>${esc(hero.tag)}</em>` : ''}</div>
          <div class="nw-hl"><span class="ev-n" style="font-size:.8em;margin-right:.35em">${hero.n}</span>${esc(hero.title)}</div>
          ${hero.blurb ? `<div class="nw-bl">${esc(hero.blurb)}</div>` : ''}
          <div class="nw-m" style="margin-top:8px">${meta(hero)}</div><div class="nw-x"></div></div></div>
      <div class="nw-list">${rest.map((x, i) => `<div class="nw-r" data-n="${x.n}" style="--i:${i}"><div class="nw-n">${x.n}</div><div class="nw-t">${esc(x.title)}</div><div class="nw-m">${meta(x)}</div></div>`).join('')}</div></div>
      <div class="nw-tick" style="--dur:${Math.max(60, all.length * 9)}s"><div>${tick}${tick}</div></div>
      <div class="nw-foot"><span class="ev-foot"><i class="nw-live"></i>Updated <b>${esc(EV.ago(d.at || Date.now()))}</b>${all.length > PAGE ? ` · ${cur.page * PAGE + 1}-${Math.min(all.length, cur.page * PAGE + PAGE)} of ${all.length}` : ''}</span><span class="ev-foot">Say <b>read me the first one</b> · <b>${(cur.page + 1) * PAGE < all.length ? 'more' : 'back'}</b></span></div>`;
    root.querySelector('.nw-hero').onclick = () => story(hero.n);
    root.querySelectorAll('.nw-r').forEach(r => r.onclick = () => story(+r.dataset.n));
    if (cur.on) mark(cur.on, cur.sum);
  }
  function mark(n, sum) {
    if (!cur?.root) return; cur.on = n; cur.sum = sum;
    cur.root.querySelectorAll('.nw-r').forEach(r => r.classList.toggle('on', +r.dataset.n === n));
    cur.root.querySelectorAll('.nw-sum').forEach(s => s.remove());
    const heroN = +cur.root.querySelector('.nw-hero')?.dataset.n;
    const host = heroN === n ? cur.root.querySelector('.nw-x') : cur.root.querySelector(`.nw-r[data-n="${n}"]`);
    if (!host || sum == null) return;
    host.insertAdjacentHTML('beforeend', `<div class="nw-sum${sum === '' ? ' wait' : ''}">${sum === '' ? 'Reading the story…' : esc(sum)}</div>`);
    if (heroN !== n) host.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  UI.registerPanel('news', (b, d, h) => {
    b.innerHTML = '<div class="ev nw"></div>';
    const root = b.firstChild;
    const fit = () => root.classList.toggle('narrow', !EV.wide(root)); const ro = new ResizeObserver(fit); ro.observe(root); fit();
    cur = { d, h, root, page: cur?.h === h ? cur.page : 0, on: null, sum: null };
    if ((cur.page * PAGE) >= (d.items || []).length) cur.page = 0;
    h.cleanup.push(() => { ro.disconnect(); if (cur?.h === h) cur = null });
    render();
  }, { safe: true });

  /* ---------- voice ---------- */
  const ORD = { one: 1, first: 1, '1st': 1, top: 1, two: 2, second: 2, '2nd': 2, three: 3, third: 3, '3rd': 3, four: 4, fourth: 4, '4th': 4, five: 5, fifth: 5, '5th': 5, six: 6, sixth: 6, '6th': 6, seven: 7, seventh: 7, eight: 8, eighth: 8, nine: 9, ten: 10, last: -1 };
  // Ordinals count from the top of what is on screen ("the first one" on page two is the hero there).
  const pickN = t => {
    const items = shown(); if (!items.length) return null;
    const m = String(t).match(/\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|first|second|third|fourth|fifth|sixth|seventh|eighth|1st|2nd|3rd|4th|5th|6th|top|last)\b/);
    if (!m) return null;
    const v = /^\d+$/.test(m[1]) ? +m[1] : ORD[m[1]];
    if (v === -1) return items.at(-1).n;
    if (/^\d+$/.test(m[1]) && (cur.d.items || []).some(x => x.n === v) && v > PAGE) return v; // "number twelve" as listed
    return items[v - 1]?.n ?? null;
  };
  async function story(n) {
    if (!open()) return;
    const x = (cur.d.items || []).find(i => i.n === n); if (!x) return J.say("There isn't one with that number.");
    cur.h.touch?.(); mark(n, '');
    J.filler?.();
    try {
      const r = await api('api/everyday/news/story', { url: x.direct || x.url, title: x.title, source: x.source });
      if (open()) { mark(n, r.summary); cur.h.touch?.() }
      return J.say(r.summary);
    } catch (e) {
      mark(n, x.blurb || null);
      return J.say(x.blurb ? x.blurb : e.status === 401 ? 'Link this device to my server and I can read stories to you.' : `I couldn't open that one. The headline is: ${x.title}.`);
    }
  }
  function page(dir) {
    const n = (cur.d.items || []).length, max = Math.max(0, Math.ceil(n / PAGE) - 1);
    const p = Math.max(0, Math.min(max, cur.page + dir));
    if (p === cur.page) return J.say(dir > 0 ? "That's all the headlines I have. Ask about a topic for more." : "You're at the top already.");
    cur.page = p; cur.on = null; cur.sum = null; render(); cur.h.touch?.();
    const top = shown()[0]; return J.say(`${dir > 0 ? 'Next up' : 'Back to the top'}: ${top.title}.`);
  }
  const whenOpen = re => ({ [Symbol.match]: t => open() ? String(t).toLowerCase().trim().replace(/[.!?]+$/, '').match(re) : null });
  const N = '(?:number |no\\.? )?(\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|first|second|third|fourth|fifth|sixth|seventh|eighth|1st|2nd|3rd|4th|5th|6th|top|last)';
  J.addIntent(whenOpen(new RegExp(`^(?:(?:can you |could you )?(?:read|tell) (?:me )?(?:more )?(?:about )?|more (?:on|about) |what(?:'s| is) |summari[sz]e |go (?:to|into) |expand )?(?:the )?${N}(?: one| story| headline| article| item| news story)?(?: about| say| saying| please)?$`)), m => { const n = pickN(m[0]); return n ? story(n) : J.say("I'm not sure which story you mean.") });
  J.addIntent(whenOpen(/^(?:tell me more|more on that|what'?s that about|read (?:it|that)(?: to me)?|go on|details)$/), () => story(cur.on || shown()[0]?.n));
  J.addIntent(whenOpen(/^(?:(?:show me |give me )?(?:some )?more(?: headlines| stories| news)?|next(?: page| ones?| headlines| stories)?|keep going|what else)$/), () => page(1));
  J.addIntent(whenOpen(/^(?:back|go back|previous(?: page)?|the top|first page|start again)$/), () => page(-1));
  J.addIntent(whenOpen(new RegExp(`^open (?:up )?(?:the )?${N}(?: one| story| article| link)?$|^open (?:it|that)(?: up)?$`)), m => {
    const n = m[1] ? pickN(m[0]) : (cur.on || shown()[0]?.n); const x = (cur.d.items || []).find(i => i.n === n); if (!x) return J.say("I'm not sure which one.");
    const u = UI.safeUrl(x.direct || x.url); if (!u) return J.say("That one has no link."); const w = window.open(u, '_blank'); if (w) { try { w.opener = null } catch {} } return J.say(w ? 'Opening it.' : 'Your browser blocked the new tab.');
  });
})();
