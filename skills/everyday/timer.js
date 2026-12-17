// Timer panel (type 'timer'): server-kept timers (server/everyday/timer.js) so every screen shows the same
// countdown. Big rings sweep down with thin mm:ss digits, several side by side; the last ten seconds pulse
// scarlet; at zero the ring bursts and a chime plays. The server rings the phone / other screens itself.
// While it is open: "how long left", "add 5 minutes", "add 2 minutes to the pasta", "cancel the timer",
// "cancel all timers". (skills/live.js still has its own offline timer for when no brain is linked.)
(() => {
  const J = window.J, UI = window.JarvisUI, EV = window.EV; if (!J || !UI || !EV) return;
  const esc = EV.esc;
  const tok = () => { try { return localStorage.getItem('jarvis.serverToken') || '' } catch { return '' } };
  const api = async body => {
    const r = await fetch('api/everyday/timer', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok() }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status); return j;
  };

  const css = document.createElement('style');
  css.textContent = `
.tm-row{flex:1;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:18px 46px;min-height:0}
.tm-u{position:relative;display:flex;flex-direction:column;align-items:center;gap:10px;animation:evin .7s both;animation-delay:calc(var(--i)*.12s);transition:opacity .6s,transform .6s}
.tm-ring{position:relative;width:var(--s);height:var(--s)}
.tm-ring svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.tm-arc{transition:stroke-dashoffset .9s cubic-bezier(.3,.7,.2,1),stroke .4s}
.tm-u.tm-live .tm-arc{transition:stroke .4s}
.tm-t{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;font:100 calc(var(--s)*.25)/1 var(--evf);color:#fff;letter-spacing:.02em;font-variant-numeric:tabular-nums;text-shadow:0 0 18px rgba(var(--c-rgb),.9)}
.tm-t small{font:400 calc(var(--s)*.045) var(--evf);letter-spacing:.26em;color:rgba(var(--c-rgb),1);margin-top:calc(var(--s)*.05);text-transform:uppercase}
.tm-l{font:300 17px var(--evf);color:rgba(var(--c2-rgb),1);letter-spacing:.04em;text-transform:capitalize;text-align:center;max-width:var(--s)}
.tm-tick{stroke:rgba(var(--c-rgb),.35)}
.tm-head{fill:#fff;filter:drop-shadow(0 0 6px rgba(var(--c-rgb),1))}
.tm-u.tm-hot .tm-arc{stroke:rgba(var(--a-rgb),1)!important}
.tm-u.tm-hot .tm-t{color:rgba(var(--a-rgb),1);text-shadow:0 0 22px rgba(var(--a-rgb),1);animation:tmbeat 1s infinite}
.tm-u.tm-hot .tm-ring{animation:tmglow 1s infinite}
.tm-u.tm-hot .tm-head{fill:rgba(var(--a-rgb),1)}
.tm-u.tm-boom .tm-ring svg{animation:tmburst 1.2s cubic-bezier(.2,.7,.2,1) forwards}
.tm-u.tm-boom .tm-t{color:rgba(var(--a-rgb),1);animation:tmbeat .5s 3}
.tm-spark{position:absolute;left:50%;top:50%;width:2px;height:calc(var(--s)*.12);margin-left:-1px;background:linear-gradient(rgba(var(--a-rgb),1),transparent);transform-origin:50% 0;transform:rotate(var(--r)) translateY(calc(var(--s)*.42));opacity:0;animation:tmspark 1s cubic-bezier(.1,.7,.2,1) forwards;pointer-events:none}
.tm-shock{position:absolute;inset:0;border-radius:50%;border:1px solid rgba(var(--a-rgb),1);box-shadow:0 0 30px rgba(var(--a-rgb),.8);animation:tmshock 1.2s ease-out forwards;pointer-events:none}
.tm-u.tm-gone{opacity:0;transform:scale(.7)}
.tm-none{font:200 34px var(--evf);color:rgba(var(--c2-rgb),.8);animation:evin .6s both}
@keyframes tmbeat{50%{opacity:.55}}
@keyframes tmglow{50%{filter:drop-shadow(0 0 16px rgba(var(--a-rgb),.9))}}
@keyframes tmburst{0%{transform:scale(1);opacity:1}30%{transform:scale(1.12);opacity:1}100%{transform:scale(1.45);opacity:0}}
@keyframes tmspark{0%{opacity:1;transform:rotate(var(--r)) translateY(calc(var(--s)*.42))}100%{opacity:0;transform:rotate(var(--r)) translateY(calc(var(--s)*.85))}}
@keyframes tmshock{from{transform:scale(.9);opacity:1}to{transform:scale(1.9);opacity:0}}`;
  document.head.append(css);

  const fired = new Set(); // timer ids that already burst on this screen
  let cur = null, actx = null;
  function chime() {
    if (J.sfx?.chime) return J.sfx.chime();
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume();
      [[880, 0], [1320, .16], [1760, .32], [1320, .7], [1760, .86]].forEach(([f, t]) => {
        const o = actx.createOscillator(), g = actx.createGain(), at = actx.currentTime + t;
        o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(.16, at + .02); g.gain.exponentialRampToValueAtTime(.001, at + .9);
        o.connect(g).connect(actx.destination); o.start(at); o.stop(at + 1);
      });
    } catch {}
  }
  const clock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` };
  const ends = ms => { try { return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) } catch { return '' } };

  UI.registerPanel('timer', (body, d, h) => {
    cur = { h, d };
    const skew = (d.now || Date.now()) - Date.now(), now = () => Date.now() + skew;
    const list = (d.timers || []).filter(t => t.end > now() - 2500 && !fired.has(t.id));
    const n = list.length, R = 46, C = 2 * Math.PI * R;
    body.innerHTML = `<div class="ev"><div><div class="ev-k">${n > 1 ? n + ' timers' : 'Timer'}</div></div><div class="tm-row"></div><div class="ev-foot">Say <b>how long left</b> · <b>add 5 minutes</b> · <b>cancel</b></div></div>`;
    const root = body.firstChild, row = root.querySelector('.tm-row');
    if (!n) { row.innerHTML = '<div class="tm-none">No timers running</div>'; const t = setTimeout(() => h.close?.(), 3500); h.cleanup.push(() => clearTimeout(t)); return }
    const size = () => { const w = row.clientWidth || root.clientWidth || 600, hh = row.clientHeight || 300; return Math.max(120, Math.min(n === 1 ? 300 : 220, (w - 46 * (Math.min(n, 3) - 1)) / Math.min(n, 3) - 10, hh - 50)) };
    const ticks = Array.from({ length: 60 }, (_, i) => { const a = i / 60 * 2 * Math.PI, r1 = i % 5 ? 52.5 : 51.5; return `<line class="tm-tick" x1="${50 + Math.sin(a) * r1}" y1="${50 - Math.cos(a) * r1}" x2="${50 + Math.sin(a) * 54}" y2="${50 - Math.cos(a) * 54}" stroke-width="${i % 5 ? .25 : .5}"/>` }).join('');
    row.innerHTML = list.map((t, i) => `<div class="tm-u" data-id="${esc(t.id)}" style="--i:${i}"><div class="tm-ring"><svg viewBox="0 0 100 100">${ticks}<circle cx="50" cy="50" r="${R}" fill="none" stroke="rgba(var(--c-rgb),.12)" stroke-width="1.6"/><circle cx="50" cy="50" r="${R - 4}" fill="none" stroke="rgba(var(--c-rgb),.18)" stroke-width=".3"/>
      <circle class="tm-arc ev-glow" cx="50" cy="50" r="${R}" fill="none" stroke="rgba(var(--c-rgb),1)" stroke-width="1.8" stroke-linecap="round" transform="rotate(-90 50 50)" stroke-dasharray="${C}" stroke-dashoffset="${C}"/><circle class="tm-head" r="1.6" cx="50" cy="${50 - R}"/></svg>
      <div class="tm-t"><span>${clock(t.end - now())}</span><small>ends ${esc(ends(t.end - skew))}</small></div></div><div class="tm-l">${esc(t.label)}</div></div>`).join('');
    const fit = () => row.style.setProperty('--s', size() + 'px'); fit();
    const ro = new ResizeObserver(fit); ro.observe(root);
    const units = list.map(t => { const el = row.querySelector(`[data-id="${CSS.escape(t.id)}"]`); return { t, el, arc: el.querySelector('.tm-arc'), head: el.querySelector('.tm-head'), txt: el.querySelector('.tm-t span'), done: false } });
    let live = false; const liveT = setTimeout(() => { live = true; units.forEach(u => u.el.classList.add('tm-live')) }, 1000);
    let raf = 0;
    const frame = () => {
      const t0 = now();
      for (const u of units) {
        if (u.done) continue;
        const left = u.t.end - t0, f = Math.max(0, Math.min(1, left / (u.t.total || 1)));
        u.arc.style.strokeDashoffset = C * (1 - f);
        if (live || f >= 1) { const a = -f * 2 * Math.PI; u.head.setAttribute('cx', 50 + Math.sin(-a) * R); u.head.setAttribute('cy', 50 - Math.cos(a) * R) }
        const s = clock(left); if (u.txt.textContent !== s) u.txt.textContent = s;
        u.el.classList.toggle('tm-hot', left > 0 && left <= 10500);
        if (left <= 0) burst(u);
      }
      raf = requestAnimationFrame(frame);
    };
    function burst(u) {
      u.done = true; u.el.classList.remove('tm-hot'); u.el.classList.add('tm-boom'); u.txt.textContent = 'DONE'; u.head.style.display = 'none';
      const ring = u.el.querySelector('.tm-ring');
      ring.insertAdjacentHTML('beforeend', '<i class="tm-shock"></i>' + Array.from({ length: 16 }, (_, i) => `<i class="tm-spark" style="--r:${i * 22.5}deg;animation-delay:${(i % 2) * .08}s"></i>`).join(''));
      if (!fired.has(u.t.id)) {
        fired.add(u.t.id); chime(); h.touch?.();
        // The server rings his other screens and phone (and this screen's alert card speaks); speak here only offline.
        if (!tok()) J.say(`${u.t.label.replace(/^\w/, c => c.toUpperCase())} timer's done.`);
      }
      setTimeout(() => u.el.classList.add('tm-gone'), 2600);
      if (units.every(x => x.done)) { const t = setTimeout(() => h.close?.(), 6000); h.cleanup.push(() => clearTimeout(t)) }
    }
    raf = requestAnimationFrame(frame);
    // Keep in step with the other screens (a timer added or cancelled elsewhere).
    const sig = l => l.filter(t => t.end > now() + 2000).map(t => t.id + ':' + Math.round(t.end / 1000)).sort().join();
    const poll = tok() ? setInterval(async () => { try { const r = await api({ action: 'status' }); if (r.show && sig(r.show.timers || []) !== sig(list)) h.update(r.show) } catch {} }, 15000) : 0;
    h.cleanup.push(() => { cancelAnimationFrame(raf); clearTimeout(liveT); clearInterval(poll); ro.disconnect() });
  }, { safe: true });

  /* ---------- voice follow-ups while the panel is open ---------- */
  const open = () => !!(cur && document.body.contains(cur.h.body));
  const whenOpen = re => ({ [Symbol.match]: t => open() ? String(t).toLowerCase().replace(/[.!?]+$/, '').match(re) : null });
  async function control(body) {
    if (!tok()) return J.say('Timers live on my server. Link this device first.');
    try { const r = await api(body); if (r.show) UI.show(r.show); return J.say(r.say || 'Done.') }
    catch (e) { return J.say(`I couldn't do that: ${e.message}.`) }
  }
  const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30, 'a couple of': 2, 'a few': 3 };
  const num = s => isFinite(+s) ? +s : NUM[s] || 0;
  J.addIntent(whenOpen(/^(?:how long(?: is)?(?: it)?(?: got)? left|how (?:much|long) (?:time )?(?:is )?left|time left|how long to go|how long now|status)(?: on (?:the |my )?(.+?)(?: timer)?)?$/), m => control({ action: 'status', label: m[1] || '' }));
  J.addIntent(whenOpen(/^cancel(?: (?:it|that|that one))?$|^(?:stop|kill|scrap) (?:it|that|that one)$/), () => control({ action: 'cancel', label: '' }));
  J.addIntent(whenOpen(/^(?:cancel|stop|kill|end|clear|scrap|delete|turn off) (?:the |my )?(?:(all|every|both) (?:of )?(?:the |my )?)?(?:(.+?) )?timers?$/), m => control({ action: 'cancel', label: m[1] ? 'all' : (m[2] || '') }));
  J.addIntent(whenOpen(/^(?:add|another|plus|give (?:it|me)(?: another)?)(?: another)? (\d+(?:\.\d+)?|an?|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|a couple of|a few) (?:more )?(minutes?|mins?|seconds?|secs?|hours?)(?: more)?(?: (?:to|on) (?:the |my )?(.+?)(?: timer)?)?$/), m => {
    const n = num(m[1]), min = /^s/.test(m[2]) ? n / 60 : /^h/.test(m[2]) ? n * 60 : n;
    return control({ action: 'add', minutes: min, label: m[3] || '' });
  });
  J.everydayTimer = { open, control, chime };
})();
