// Phrases abroad (server/everyday/translate.js, tool show_translation): the native script glows in letter by
// letter, the romanisation sits underneath, and the phrase is spoken in a native voice (th-TH etc.) before
// Jarvis carries on. While it is open: "say it again", "slower", "bigger" / "show the waiter", "smaller",
// "another way", "how do I reply".
(() => {
  const J = window.J, UI = window.JarvisUI, EV = window.EV; if (!J || !UI || !EV) return;
  const esc = EV.esc;
  const css = document.createElement('style');
  css.textContent = `
.ph{padding-top:30px;padding-bottom:38px}
.ph{justify-content:center;text-align:center;align-items:center}
.ph .ev-k{opacity:.9}
.ph-nat{font:200 clamp(40px,8vw,92px)/1.25 var(--evf);color:#fff;letter-spacing:.01em;max-width:100%;white-space:nowrap}
.ph-nat .w{display:inline-block;white-space:nowrap}
.ph-nat span{display:inline-block;white-space:pre;opacity:0;animation:phin .7s cubic-bezier(.3,.7,.2,1) forwards;animation-delay:calc(var(--i)*45ms + .1s);text-shadow:0 0 26px rgba(var(--c-rgb),.95),0 0 4px rgba(var(--c-rgb),.8)}
@keyframes phin{0%{opacity:0;filter:blur(10px);transform:translateY(.15em) scale(1.25)}60%{opacity:1;text-shadow:0 0 40px #fff,0 0 12px rgba(var(--c-rgb),1)}100%{opacity:1;filter:none;transform:none}}
.ph-nat.say span{animation:phsay .5s ease both;animation-delay:calc(var(--i)*var(--sp,60ms))}
@keyframes phsay{50%{color:rgba(var(--a-rgb),1);text-shadow:0 0 30px rgba(var(--a-rgb),1)}}
.ph-rom{font:300 clamp(18px,2.6vw,26px)/1.3 var(--evf);color:rgba(var(--c-rgb),1);letter-spacing:.04em;animation:evin .8s both .5s}
.ph-en{font:300 14px/1.4 var(--evf);color:rgba(var(--c2-rgb),.8);animation:evin .8s both .7s}
.ph-en::before,.ph-en::after{content:"";display:inline-block;width:38px;height:.5px;background:rgba(var(--c-rgb),.6);vertical-align:middle;margin:0 12px}
.ph-note{font:300 12px/1.5 var(--evf);color:rgba(var(--c2-rgb),.7);max-width:520px;animation:evin .8s both .9s}
.ph-alt{display:flex;flex-wrap:wrap;justify-content:center;gap:10px 30px;margin-top:4px}
.ph-alt div{animation:evin .7s both;animation-delay:calc(1s + var(--i)*.12s)}
.ph-alt b{display:block;font:300 22px/1.2 var(--evf);color:#fff;text-shadow:0 0 12px rgba(var(--c-rgb),.8)}
.ph-alt small{font:400 11px var(--evf);color:rgba(var(--c-rgb),1);letter-spacing:.06em}
.ph-alt i{display:block;font:300 11px var(--evf);font-style:normal;color:rgba(var(--c2-rgb),.6);letter-spacing:.14em;text-transform:uppercase}
.ph-alt .on b{color:rgba(var(--a-rgb),1);text-shadow:0 0 16px rgba(var(--a-rgb),1)}
.ph-wave{width:120px;height:18px;display:flex;gap:3px;align-items:center;justify-content:center;opacity:0;transition:opacity .3s}
.ph-wave i{width:2px;height:100%;background:rgba(var(--c-rgb),1);box-shadow:0 0 6px rgba(var(--c-rgb),1);animation:phw .9s ease-in-out infinite;animation-delay:calc(var(--i)*-.13s);transform:scaleY(.2)}
.ph.talking .ph-wave{opacity:1}
@keyframes phw{50%{transform:scaleY(1)}}
/* narrow (phone): the script fills the width, ready to hold up */
.ph.narrow .ph-nat{font-size:clamp(44px,13vw,84px)}
.ph.narrow .ph-note,.ph.narrow .ph-alt{display:none}
/* show the waiter: high contrast, as big as it goes */
.ph.show{background:#000;-webkit-mask:none;mask:none;gap:3vh;padding:6% 5%}
.ph.show .ph-nat{font-weight:300;font-size:min(22vw,26vh);width:100%;line-height:1.15;color:#fff}
.ph.show .ph-nat span{text-shadow:none}
.ph.show .ph-rom{font-size:min(6vw,5vh);color:#fff}
.ph.show .ph-en{font-size:min(4.5vw,3.6vh);color:#ccc}
.ph.show .ph-note,.ph.show .ph-alt,.ph.show .ev-k,.ph.show .ev-foot{display:none}`;
  document.head.append(css);

  const seg = t => { try { return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(t)].map(s => s.segment) } catch { return [...t] } };
  // Words stay whole (Thai has no spaces, so the whole phrase is one word); letters animate one by one.
  const glyphs = t => { let i = 0; return String(t).split(/(\s+)/).map(w => /^\s+$/.test(w) ? ' ' : `<span class="w">${seg(w).map(g => `<span style="--i:${i++}">${esc(g)}</span>`).join('')}</span>`).join('') };
  // Shrink the script until it fits the panel width (one line where it can, wrapping between words otherwise).
  // offsetWidth ignores the letters' animated transforms, so measure the natural width against the panel's content box.
  const fitText = (el, wrap) => {
    const box = el?.parentElement; if (!el?.isConnected || !box || box.clientWidth < 60) return;
    const cs = getComputedStyle(box), avail = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    el.style.fontSize = ''; el.style.whiteSpace = 'nowrap'; el.style.width = 'max-content';
    let fs = parseFloat(getComputedStyle(el).fontSize), n = 0; const min = wrap ? fs * .5 : 18;
    while (el.offsetWidth > avail && fs > min && n++ < 40) { fs *= .93; el.style.fontSize = fs + 'px' }
    el.style.width = ''; if (el.offsetWidth > avail) el.style.whiteSpace = 'normal';
  };

  /* ---------- native speech, queued ahead of Jarvis's own voice ---------- */
  let voices = [];
  const loadVoices = () => { try { voices = speechSynthesis.getVoices() } catch {} };
  if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.addEventListener?.('voiceschanged', loadVoices) }
  const voiceFor = code => { if (!code) return null; const c = code.toLowerCase(), p = c.split('-')[0]; const vs = voices.filter(v => v.lang && (v.lang.toLowerCase().replace('_', '-') === c || v.lang.toLowerCase().startsWith(p))); return vs.find(v => /google|natural|neural|premium|enhanced/i.test(v.name)) || vs.find(v => v.lang.toLowerCase().replace('_', '-') === c) || vs[0] || null };
  function speakNative(text, code, rate = .9) {
    return new Promise(res => {
      if (!('speechSynthesis' in window) || !text) return res(false);
      if (!voices.length) loadVoices();
      const v = voiceFor(code); if (!v) return res(false);
      const u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; u.rate = rate;
      // Jarvis's say() cancels whatever is speaking; hold cancel off while the phrase plays so his reply queues after it.
      const ss = window.speechSynthesis; let done = false;
      const hold = () => {}; ss.cancel = hold;
      const end = ok => { if (done) return; done = true; if (ss.cancel === hold) delete ss.cancel; clearTimeout(t); onState(false); res(ok) };
      const t = setTimeout(() => end(false), 4000 + text.length * 400 / rate);
      u.onstart = () => onState(true, rate); u.onend = () => end(true); u.onerror = () => end(false);
      try { J.pauseRec?.() } catch {}
      ss.speak(u);
    }).finally(() => { try { J.resumeRec?.() } catch {} });
  }
  const onState = (on, rate = 1) => { if (!cur) return; cur.root.classList.toggle('talking', on); const n = cur.root.querySelector('.ph-nat'); if (!n) return; n.classList.remove('say'); if (on) { n.style.setProperty('--sp', Math.round(70 / rate) + 'ms'); void n.offsetWidth; n.classList.add('say') } };

  let cur = null; // { d, h, root, spoken }
  UI.registerPanel('phrase', (b, d, h) => {
    const alts = Array.isArray(d.alternatives) ? d.alternatives : [];
    b.innerHTML = `<div class="ev ph"><div class="ev-k">${esc(d.lang || 'Phrase')}</div>
      <div class="ph-nat" lang="${esc(d.code || '')}">${glyphs(d.translation || '')}</div>
      <div class="ph-wave">${Array.from({ length: 14 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</div>
      ${d.romanised ? `<div class="ph-rom">${esc(d.romanised)}</div>` : ''}
      <div class="ph-en">${esc(d.text_en || '')}</div>
      ${d.polite_note || d.literal ? `<div class="ph-note">${d.literal ? `Literally “${esc(d.literal)}”. ` : ''}${esc(d.polite_note || '')}</div>` : ''}
      ${alts.length ? `<div class="ph-alt">${alts.map((a, i) => `<div style="--i:${i}" data-i="${i}"><i>${esc(a.when || 'or')}</i><b lang="${esc(d.code || '')}">${esc(a.translation)}</b><small>${esc(a.romanised || '')}</small></div>`).join('')}</div>` : ''}
      <div class="ev-foot">Say <b>again</b> · <b>slower</b> · <b>bigger</b> · <b>how do I reply</b></div></div>`;
    const root = b.firstChild;
    const fit = () => { root.classList.toggle('narrow', !EV.wide(root)); fitText(root.querySelector('.ph-nat'), root.classList.contains('show')) }; const ro = new ResizeObserver(fit); ro.observe(root); fit();
    const same = cur && cur.d.translation === d.translation && cur.d.code === d.code;
    cur = { d, h, root, show: same ? cur.show : false, alt: -1 };
    if (cur.show) root.classList.add('show');
    h.cleanup.push(() => { ro.disconnect(); if (cur?.h === h) cur = null });
    if (!same) setTimeout(() => cur?.h === h && speakNative(d.translation, d.code), 350); // a fresh phrase is said once, natively
  }, { safe: true });

  const open = () => !!(cur && document.body.contains(cur.h.body));
  const whenOpen = re => ({ [Symbol.match]: t => open() ? String(t).toLowerCase().trim().replace(/[.!?]+$/, '').match(re) : null });
  const again = rate => { cur.h.touch?.(); return speakNative(cur.d.translation, cur.d.code, rate).then(ok => ok || J.say(cur.d.romanised || cur.d.translation)) };
  const bigger = on => { cur.show = on; cur.root.classList.toggle('show', on); setTimeout(() => cur && fitText(cur.root.querySelector('.ph-nat'), on), 60); setTimeout(() => cur && fitText(cur.root.querySelector('.ph-nat'), on), 700); cur.h.maximize?.(on); cur.h.touch?.(); if (on) cur.h.pin?.(true); else cur.h.pin?.(false) };
  J.addIntent(whenOpen(/^(?:say (?:it|that) (?:again|once more)|again|repeat(?: it| that)?|one more time|what was (?:it|that)(?: again)?|pardon)(?: please)?$/), () => again(.9));
  J.addIntent(whenOpen(/^(?:(?:say it |say that |a bit |bit |much )?slow(?:er|ly)(?: please)?|(?:can you )?say it slow(?:er|ly)?(?: please)?|slow (?:it )?down)$/), () => again(.6));
  J.addIntent(whenOpen(/^(?:bigger|make it bigger|full ?screen|show (?:the |them|him|her|it to )?(?:waiter|waitress|driver|them|him|her)?|show mode|big mode|let me show (?:them|him|her|the \w+))(?: please)?$/), () => { bigger(true); return again(.85) });
  J.addIntent(whenOpen(/^(?:smaller|normal(?: size)?|shrink it|make it smaller|exit full ?screen)(?: please)?$/), () => bigger(false));
  J.addIntent(whenOpen(/^(?:another way|other ways?|(?:the )?alternative|something else|is there another way(?: to say it)?)(?: please)?$/), () => {
    const alts = cur.d.alternatives || []; if (!alts.length) return J.say("That's the usual way to say it.");
    cur.alt = (cur.alt + 1) % alts.length; const a = alts[cur.alt];
    cur.root.querySelectorAll('.ph-alt>div').forEach(el => el.classList.toggle('on', +el.dataset.i === cur.alt)); cur.h.touch?.();
    return speakNative(a.translation, cur.d.code).then(ok => ok || J.say(a.romanised || a.translation));
  });
  J.addIntent(whenOpen(/^(?:how do i (?:reply|respond|answer)|what (?:do i|should i) (?:say back|reply)|what will they say|what might they say(?: back)?|what do they say back)(?: to (?:that|it))?$/), () => {
    const q = `In ${cur.d.lang}, after I say "${cur.d.text_en}", what will they most likely say back, and what's my reply? Show my reply with show_translation.`;
    return window.brain?.ready() ? window.brain.ask(q) : J.say('I need my brain linked for that one.');
  });

  J.phrase = { speak: speakNative, voiceFor, test: { seg } };
})();
