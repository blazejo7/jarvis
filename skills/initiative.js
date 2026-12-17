// Jarvis's own brain, on screen: wake-up alarms that ring loud (escalating sound, voice, vibration,
// full-screen shockwave overlay), nightstand mode to keep a phone awake by the bed, phone push
// notifications, and proactive check-ins that slide in and get spoken. The server decides and
// schedules (server/initiative.js); without a server, alarms still work on this device.
(() => {
  const J = window.J; if (!J) return;
  const { esc, say } = J;
  const tok = () => { try { return localStorage.getItem('jarvis.serverToken') || '' } catch { return '' } };
  let server = false; // true once /api/live answers
  const api = (path, opt = {}) => fetch('api/' + path, { ...opt, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok(), ...(opt.headers || {}) }, body: opt.body && JSON.stringify(opt.body) }).then(r => r.json());
  const pad = n => String(n).padStart(2, '0');
  const MIN = 60000;

  /* ---------------- styles ---------------- */
  const css = document.createElement('style');
  css.textContent = `
#alarmX{position:fixed;inset:0;z-index:99990;display:none;place-items:center;background:radial-gradient(circle at 50% 45%,rgba(255,70,30,.28),rgba(2,6,12,.96) 60%);backdrop-filter:blur(6px);overflow:hidden;color:#fff;font-family:Rajdhani,sans-serif;touch-action:manipulation}
#alarmX.on{display:grid;animation:axflash 1.2s ease-in-out infinite}
@keyframes axflash{50%{background-color:rgba(255,40,20,.12)}}
#alarmX .wave{position:absolute;left:50%;top:45%;width:20vmin;height:20vmin;margin:-10vmin;border-radius:50%;border:3px solid #ff5a2a;box-shadow:0 0 40px #ff5a2a,inset 0 0 30px #ff5a2a;animation:axwave 2.4s cubic-bezier(.2,.6,.3,1) infinite;opacity:0}
#alarmX .wave:nth-child(2){animation-delay:.6s}#alarmX .wave:nth-child(3){animation-delay:1.2s}#alarmX .wave:nth-child(4){animation-delay:1.8s}
@keyframes axwave{0%{transform:scale(.4);opacity:1}100%{transform:scale(6);opacity:0}}
#alarmX .core{position:relative;text-align:center;z-index:2}
#alarmX .t{font:900 clamp(72px,22vmin,240px)/1 Orbitron,sans-serif;letter-spacing:.04em;text-shadow:0 0 30px #ff5a2a,0 0 80px #ff2d3d;animation:axbeat 1.2s ease-in-out infinite}
@keyframes axbeat{0%,100%{transform:scale(1)}12%{transform:scale(1.06)}}
#alarmX .l{font:600 clamp(18px,3.4vmin,30px) Orbitron;letter-spacing:.3em;color:#ffb199;margin:.6em 0 .2em;text-transform:uppercase}
#alarmX .s{font-size:clamp(16px,2.6vmin,22px);opacity:.8;min-height:1.4em}
#alarmX .b{display:flex;gap:18px;justify-content:center;margin-top:7vmin;flex-wrap:wrap}
#alarmX button{font:700 clamp(18px,3vmin,26px) Orbitron;letter-spacing:.12em;padding:22px 34px;min-width:200px;border-radius:999px;cursor:pointer;border:2px solid #ffb199;background:rgba(255,90,42,.12);color:#fff}
#alarmX button.up{background:#ff5a2a;border-color:#ff5a2a;box-shadow:0 0 40px #ff5a2a}
#alarmX .lvl{position:absolute;left:0;bottom:0;height:6px;background:linear-gradient(90deg,#ffd23f,#ff2d3d);box-shadow:0 0 20px #ff2d3d;transition:width 1s linear}
#nightX{position:fixed;inset:0;z-index:99980;display:none;place-items:center;background:#000;color:#7fdcff;font-family:Rajdhani,sans-serif;cursor:none}
#nightX.on{display:grid}
#nightX .ring{position:absolute;left:50%;top:50%;width:62vmin;height:62vmin;margin:-31vmin;border-radius:50%;border:1px solid rgba(79,216,255,.25);box-shadow:0 0 60px rgba(79,216,255,.12),inset 0 0 60px rgba(79,216,255,.08);animation:nbreathe 6s ease-in-out infinite}
@keyframes nbreathe{50%{transform:scale(1.05);box-shadow:0 0 90px rgba(79,216,255,.2),inset 0 0 90px rgba(79,216,255,.14)}}
#nightX .c{position:relative;text-align:center;opacity:.55}
#nightX .t{font:700 clamp(64px,20vmin,220px)/1 Orbitron;letter-spacing:.05em}
#nightX .n{font:600 clamp(14px,2.6vmin,22px) Orbitron;letter-spacing:.25em;margin-top:1em}
#nightX .x{position:absolute;right:18px;top:14px;font:600 14px Orbitron;letter-spacing:.2em;opacity:.35;background:none;border:1px solid currentColor;color:inherit;padding:10px 14px;cursor:pointer}
#iniCard{position:fixed;left:50%;top:18px;z-index:99970;width:min(560px,calc(100vw - 24px));transform:translate(-50%,-140%);transition:transform .55s cubic-bezier(.2,1.3,.4,1);background:rgba(2,14,24,.92);border:1px solid var(--c,#4fd8ff);box-shadow:0 0 30px color-mix(in srgb,var(--c,#4fd8ff) 50%,transparent),inset 0 0 30px color-mix(in srgb,var(--c,#4fd8ff) 12%,transparent);padding:14px 16px 12px 70px;color:#e8fbff;font:17px/1.35 Rajdhani,sans-serif;clip-path:polygon(0 0,calc(100% - 16px) 0,100% 16px,100% 100%,16px 100%,0 calc(100% - 16px))}
#iniCard.on{transform:translate(-50%,0)}
#iniCard .ic{position:absolute;left:14px;top:14px;width:42px;height:42px;border-radius:50%;border:2px solid var(--c,#4fd8ff);box-shadow:0 0 16px var(--c,#4fd8ff);animation:icp 1.6s ease-in-out infinite}
#iniCard .ic:after{content:'';position:absolute;inset:9px;border-radius:50%;background:var(--c,#4fd8ff);opacity:.8}
@keyframes icp{50%{transform:scale(1.12);box-shadow:0 0 30px var(--c,#4fd8ff)}}
#iniCard .k{font:700 11px Orbitron;letter-spacing:.3em;color:var(--c,#4fd8ff)}
#iniCard .x{min-height:1.35em;margin:.25em 0 .5em}
#iniCard .x i{display:inline-block;width:.5em;height:1em;background:var(--c,#4fd8ff);vertical-align:-2px;animation:ib .8s steps(2) infinite;margin-left:2px}
@keyframes ib{50%{opacity:0}}
#iniCard .a{display:flex;gap:8px}
#iniCard button{font:600 12px Orbitron;letter-spacing:.15em;background:none;color:inherit;border:1px solid color-mix(in srgb,var(--c,#4fd8ff) 60%,transparent);padding:8px 14px;cursor:pointer;min-height:36px}
#iniCard button:first-child{background:color-mix(in srgb,var(--c,#4fd8ff) 20%,transparent)}
#iniCard .tm{position:absolute;left:0;bottom:0;height:2px;background:var(--c,#4fd8ff);animation:itm 45s linear forwards}
@keyframes itm{from{width:100%}to{width:0}}
#alarmChip{position:fixed;z-index:9000;left:50%;top:26px;transform:translateX(-50%);display:none;align-items:center;gap:8px;font:600 12px Orbitron;letter-spacing:.12em;color:var(--c,#4fd8ff);background:rgba(2,12,20,.8);border:1px solid color-mix(in srgb,var(--c,#4fd8ff) 45%,transparent);padding:6px 10px;cursor:pointer}
#alarmChip.on{display:flex}
@media(max-width:700px){#alarmChip{left:12px;top:auto;bottom:92px;transform:none}}
#alarmChip i{width:8px;height:8px;border-radius:50%;background:var(--c,#4fd8ff);box-shadow:0 0 8px var(--c,#4fd8ff);animation:icp 2s infinite}
.alm{position:absolute;inset:0;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:18px;align-items:center;padding:18px;container-type:inline-size}
.alm .dial{position:relative;aspect-ratio:1;max-height:100%;justify-self:center;width:min(100%,360px)}
.alm svg{width:100%;height:100%;transform:rotate(-90deg)}
.alm .arc{transition:stroke-dashoffset 1s linear;filter:drop-shadow(0 0 8px var(--c))}
.alm .mid{position:absolute;inset:0;display:grid;place-content:center;text-align:center}
.alm .mid b{font:900 clamp(34px,11cqw,76px)/1 Orbitron;color:#fff;text-shadow:0 0 20px var(--c)}
.alm .mid small{font:600 clamp(11px,2.4cqw,15px) Orbitron;letter-spacing:.2em;color:var(--c);margin-top:.5em}
.alm .side h3{font:700 13px Orbitron;letter-spacing:.25em;color:var(--c);margin:0 0 8px}
.alm .row{display:flex;justify-content:space-between;gap:10px;padding:9px 0;border-bottom:1px solid color-mix(in srgb,var(--c) 20%,transparent);font-size:16px}
.alm .row b{font:700 15px Orbitron;color:#fff}
.alm .row button{background:none;border:0;color:#ff8a7a;cursor:pointer;font:600 11px Orbitron;letter-spacing:.1em}
.alm .ch{display:flex;flex-wrap:wrap;gap:6px;margin:14px 0}
.alm .ch span{font:600 11px Orbitron;letter-spacing:.1em;padding:5px 8px;border:1px solid color-mix(in srgb,var(--c) 40%,transparent);opacity:.45}
.alm .ch span.ok{opacity:1;background:color-mix(in srgb,var(--c) 18%,transparent)}
.alm .acts{display:flex;flex-wrap:wrap;gap:8px}
.alm .acts button{font:600 12px Orbitron;letter-spacing:.12em;padding:10px 12px;min-height:40px;background:color-mix(in srgb,var(--c) 14%,transparent);border:1px solid color-mix(in srgb,var(--c) 55%,transparent);color:#fff;cursor:pointer}
@container (max-width:520px){.alm{grid-template-columns:1fr;align-content:start;overflow:auto}.alm .dial{width:min(70%,260px)}}
@media(prefers-reduced-motion:reduce){#alarmX .wave,#nightX .ring,#alarmX.on,#alarmX .t{animation:none}}`;
  document.head.append(css);

  /* ---------------- state ---------------- */
  const LKEY = 'jarvis.localAlarms';
  let alarms = []; // from server, or local
  let channels = {};
  const local = { get: () => { try { return JSON.parse(localStorage.getItem(LKEY)) || [] } catch { return [] } }, set: v => { try { localStorage.setItem(LKEY, JSON.stringify(v)) } catch {} } };

  /* ---------------- alarm sound: escalating, unmistakable ---------------- */
  let ac, master, beepT, level = 0, ringing = null, speakT, levelT;
  function startSound(label, time) {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume();
      master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination);
    } catch { return }
    level = .12;
    const burst = () => {
      const t0 = ac.currentTime;
      for (let k = 0; k < 4; k++) { // four rising chirps per burst
        const o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain();
        o.type = 'square'; o2.type = 'sine';
        const s = t0 + k * .16;
        o.frequency.setValueAtTime(880, s); o.frequency.exponentialRampToValueAtTime(1760, s + .12);
        o2.frequency.setValueAtTime(440, s); o2.frequency.exponentialRampToValueAtTime(880, s + .12);
        g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(.5, s + .01); g.gain.exponentialRampToValueAtTime(.001, s + .14);
        o.connect(g); o2.connect(g); g.connect(master); o.start(s); o2.start(s); o.stop(s + .15); o2.stop(s + .15);
      }
      const b = ac.createOscillator(), bg = ac.createGain(); // sub thump
      b.frequency.setValueAtTime(90, t0); b.frequency.exponentialRampToValueAtTime(40, t0 + .3);
      bg.gain.setValueAtTime(.9, t0); bg.gain.exponentialRampToValueAtTime(.001, t0 + .35);
      b.connect(bg); bg.connect(master); b.start(t0); b.stop(t0 + .4);
      master.gain.setTargetAtTime(level, t0, .05);
      navigator.vibrate?.([400, 120, 400, 120, 400]);
    };
    burst(); beepT = setInterval(burst, 1400);
    levelT = setInterval(() => { level = Math.min(1, level + .03); const bar = document.querySelector('#alarmX .lvl'); if (bar) bar.style.width = Math.round(level * 100) + '%' }, 1000);
    const greet = () => {
      const h = new Date().getHours();
      const u = new SpeechSynthesisUtterance(`${h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'}, ${J.name()}. It's ${time}. ${label ? label + '. ' : ''}Time to get up.`);
      u.rate = 1; u.volume = 1; master && master.gain.setTargetAtTime(level * .25, ac.currentTime, .1);
      u.onend = () => master && master.gain.setTargetAtTime(level, ac.currentTime, .1);
      try { speechSynthesis.cancel(); speechSynthesis.speak(u) } catch {}
    };
    setTimeout(greet, 2500); speakT = setInterval(greet, 20000);
  }
  function stopSound() { clearInterval(beepT); clearInterval(speakT); clearInterval(levelT); try { master && master.disconnect() } catch {} master = null; try { speechSynthesis.cancel() } catch {} navigator.vibrate?.(0) }

  /* ---------------- wake lock (screen stays on for nightstand and ringing) ---------------- */
  let lock;
  async function keepAwake(on) { try { if (on && !lock && navigator.wakeLock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => lock = null) } else if (!on && lock) { await lock.release(); lock = null } } catch {} }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && (night.classList.contains('on') || ringing)) { lock = null; keepAwake(true) } });

  /* ---------------- full-screen alarm ---------------- */
  const ax = document.createElement('div'); ax.id = 'alarmX';
  ax.innerHTML = `<div class="wave"></div><div class="wave"></div><div class="wave"></div><div class="wave"></div><div class="core"><div class="t"></div><div class="l"></div><div class="s"></div><div class="b"><button type="button" class="sn">SNOOZE 9</button><button type="button" class="up">I'M UP</button></div></div><div class="lvl" style="width:12%"></div>`;
  document.body.append(ax);
  ax.querySelector('.sn').onclick = () => ack('snooze');
  ax.querySelector('.up').onclick = () => ack('stop');
  ax.addEventListener('pointerdown', () => ac && ac.resume());
  function ring(a) {
    if (ringing && ringing.id === a.id) { ax.querySelector('.s').textContent = a.stage ? 'Escalating: messaging and calling your phone' : ''; return }
    ringing = a;
    ax.querySelector('.t').textContent = a.time;
    ax.querySelector('.l').textContent = a.label || 'WAKE UP';
    ax.querySelector('.s').textContent = '';
    ax.classList.add('on'); night.classList.remove('on');
    keepAwake(true); startSound(a.label, a.time);
    J.setStatus('ALARM');
  }
  function hush() { stopSound(); ax.classList.remove('on'); ringing = null; J.setStatus('STANDBY') }
  async function ack(action) {
    const a = ringing; if (!a) return; hush();
    if (a.local) {
      const list = local.get().map(x => x.id !== a.id ? x : action === 'snooze' ? { ...x, next: Date.now() + 9 * MIN } : { ...x, next: x.repeat === 'once' ? null : localNext(x, Date.now() + MIN) }).filter(x => x.next);
      local.set(list); refresh();
      return say(action === 'snooze' ? 'Snoozing for 9 minutes.' : `Good ${new Date().getHours() < 12 ? 'morning' : 'day'}, ${J.name()}.`);
    }
    try {
      const r = await api(`alarms/${a.id}/ack`, { method: 'POST', body: { action, minutes: 9 } });
      if (action === 'snooze') return say('Snoozing for 9 minutes.');
      if (r.brief) window.dispatchEvent(new CustomEvent('jarvis:brief', { detail: { brief: r.brief } })); // skills/brief.js
      else if (r.say) say(r.say); else say(`Good ${new Date().getHours() < 12 ? 'morning' : 'day'}, ${J.name()}.`);
    } catch { say('Alarm stopped.') }
  }
  // Only while an alarm rings, so they answer instantly on this screen even with the brain linked.
  const whileRinging = re => ({ [Symbol.match]: t => ringing ? String(t).match(re) : null });
  J.addIntent(whileRinging(/^(?:(?:ok |okay |alright )?(?:stop(?: the)? alarm|turn (?:it |the alarm )?off|turn off(?: the)? alarm|i'?m up|i'?m awake|alarm off|stop(?: it)?))$/), () => ack('stop'));
  J.addIntent(whileRinging(/^snooze(?: the alarm| it)?(?: for (\d+) minutes?)?$/), () => ack('snooze'));

  /* ---------------- nightstand mode ---------------- */
  const night = document.createElement('div'); night.id = 'nightX';
  night.innerHTML = '<div class="ring"></div><div class="c"><div class="t"></div><div class="n"></div></div><button type="button" class="x">EXIT</button>';
  document.body.append(night);
  night.querySelector('.x').onclick = () => { night.classList.remove('on'); keepAwake(false) };
  setInterval(() => {
    if (!night.classList.contains('on')) return;
    const d = new Date(); night.querySelector('.t').textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    const n = alarms[0]; night.querySelector('.n').textContent = n ? `ALARM ${n.time} · IN ${until(n.next)}` : 'NO ALARM SET';
  }, 1000);
  function nightstand() {
    night.classList.add('on'); keepAwake(true); try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume() } catch {}
    try { document.documentElement.requestFullscreen?.() } catch {}
    return say(`Nightstand mode. Keep me plugged in and on this screen and I'll wake you${alarms[0] ? ' at ' + alarms[0].time : ''}.`);
  }
  J.addIntent(/^(?:nightstand|bedside|night|sleep) mode$|^(?:i'?m going to|going to) (?:bed|sleep)$/, () => nightstand());

  /* ---------------- alarm panel (big animated dial) ---------------- */
  const until = t => { const m = Math.max(0, Math.round((t - Date.now()) / MIN)); return m < 60 ? `${m}M` : `${Math.floor(m / 60)}H ${pad(m % 60)}M` };
  let panelT;
  function panel() {
    let root = document.querySelector('.win[data-kind="alarms"] .alm');
    if (!root) root = J.holo('ALARMS · WAKE-UP SYSTEM', '<div class="alm"></div>', 'alarms').querySelector('.alm');
    const draw = () => {
      if (!root.isConnected) return clearInterval(panelT);
      const n = alarms[0], R = 46, C = 2 * Math.PI * R;
      const total = n ? Math.max(MIN, n.next - (n.setAt || n.next - 12 * 3600e3)) : 1, frac = n ? Math.min(1, Math.max(0, 1 - (n.next - Date.now()) / total)) : 0;
      root.innerHTML = `<div class="dial"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="${R}" fill="none" stroke="color-mix(in srgb,var(--c) 18%,transparent)" stroke-width="3"/><circle class="arc" cx="50" cy="50" r="${R}" fill="none" stroke="var(--c)" stroke-width="3" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - frac)}"/>${Array.from({ length: 60 }, (_, i) => `<line x1="50" y1="2" x2="50" y2="${i % 5 ? 4 : 6}" stroke="var(--c)" stroke-opacity="${i % 5 ? .3 : .7}" transform="rotate(${i * 6} 50 50)"/>`).join('')}</svg>
        <div class="mid">${n ? `<b>${n.time}</b><small>RINGS IN ${until(n.next)}</small><small>${esc([n.repeat !== 'once' ? n.repeat.toUpperCase() : '', n.label || ''].filter(Boolean).join(' · '))}</small>` : '<b>--:--</b><small>NO ALARM SET</small>'}</div></div>
        <div class="side"><h3>UPCOMING</h3>${alarms.map(a => `<div class="row"><span><b>${a.time}</b> ${esc(a.label || '')}</span><span>${esc(a.repeat === 'once' ? (a.at || '').split(',')[0] : a.repeat)} <button type="button" data-x="${a.id}">CANCEL</button></span></div>`).join('') || '<p>Say "wake me up at 7".</p>'}
        <div class="ch"><span class="ok">THIS SCREEN</span><span class="${channels.phones_with_push ? 'ok' : ''}">PHONE PUSH</span><span class="${channels.telegram ? 'ok' : ''}">TELEGRAM</span><span class="${channels.phone_call ? 'ok' : ''}">PHONE CALL</span></div>
        <div class="acts"><button type="button" data-a="night">NIGHTSTAND MODE</button>${'Notification' in window && Notification.permission !== 'granted' && server ? '<button type="button" data-a="push">ALERTS ON THIS PHONE</button>' : ''}<button type="button" data-a="test">TEST ALARM</button></div></div>`;
      root.querySelectorAll('[data-x]').forEach(b => b.onclick = () => cancel(b.dataset.x));
      root.querySelector('[data-a=night]').onclick = () => nightstand();
      root.querySelector('[data-a=push]')?.addEventListener('click', () => enablePush().then(ok => say(ok ? "Alerts are on for this device. I'll reach you even when Jarvis is closed." : "I couldn't turn on alerts here. On iPhone, add Jarvis to your home screen first.")));
      root.querySelector('[data-a=test]').onclick = () => ring({ id: 'test', local: true, time: `${pad(new Date().getHours())}:${pad(new Date().getMinutes())}`, label: 'Test alarm' });
    };
    clearInterval(panelT); draw(); panelT = setInterval(draw, 15000);
  }
  J.alarms = { panel, nightstand, ring, hush };

  /* ---------------- set / list / cancel ---------------- */
  function parseTime(h, m, ap, wake) {
    h = +h; m = +(m || 0); ap = (ap || '').replace(/\./g, '');
    if (ap === 'pm' && h < 12) h += 12; if (ap === 'am' && h === 12) h = 0;
    if (!ap && h <= 12 && !wake && h < 7) h += 12; // "alarm for 3" in the day means 15:00
    if (h > 23 || m > 59) return null;
    return `${pad(h)}:${pad(m)}`;
  }
  function localNext(a, from = Date.now()) {
    const [h, m] = a.time.split(':').map(Number);
    for (let k = 0; k < 9; k++) {
      const d = new Date(from); d.setDate(d.getDate() + k); d.setHours(h, m, 0, 0);
      if (d.getTime() <= from) continue; const wd = d.getDay();
      if (a.repeat === 'weekdays' && (wd === 0 || wd === 6)) continue; if (a.repeat === 'weekends' && wd > 0 && wd < 6) continue;
      return d.getTime();
    }
    return null;
  }
  async function setAlarm({ time, repeat = 'once', label = '', date = '' }) {
    if (server) {
      const r = await api('alarms', { method: 'POST', body: { time, repeat, label, date } });
      if (r.error) return say(`I couldn't set that: ${r.error}.`);
      channels = r.channels || channels; await refresh(); panel();
      maybeAskPush();
      return say(`Alarm set for ${time}${repeat !== 'once' ? ' ' + (repeat === 'daily' ? 'every day' : 'on ' + repeat) : ''}, that's in ${r.in}. ${channels.phones_with_push || channels.telegram ? "I'll ring here and on your phone." : "I'll ring on any open Jarvis screen. Say nightstand mode to keep this one awake."}`);
    }
    const a = { id: Math.random().toString(36).slice(2), time, repeat, label, local: true, setAt: Date.now() };
    a.next = localNext(a); local.set([...local.get(), a]); await refresh(); panel();
    return say(`Alarm set for ${time} on this device, in ${until(a.next).toLowerCase().replace('h', ' hours').replace('m', ' minutes')}. Keep Jarvis open, or say nightstand mode.`);
  }
  async function cancel(match = 'all') {
    if (server) { const r = await api('alarms/' + encodeURIComponent(match), { method: 'DELETE' }); await refresh(); if (document.querySelector('.alm')) panel(); return say(r.cancelled ? `Cancelled ${r.cancelled === 1 ? 'that alarm' : r.cancelled + ' alarms'}.` : 'No matching alarm.') }
    const before = local.get(), keep = match === 'all' ? [] : before.filter(a => a.id !== match && a.time !== match);
    local.set(keep); await refresh(); if (document.querySelector('.alm')) panel();
    return say(before.length - keep.length ? 'Alarm cancelled.' : 'No matching alarm.');
  }
  async function refresh() {
    if (server) { try { const r = await api('alarms'); alarms = r.alarms.filter(a => !a.ringing); channels = r.channels } catch {} }
    else alarms = local.get().filter(a => a.next).sort((a, b) => a.next - b.next);
    alarms.forEach(a => { a.setAt = a.setAt || (JSON.parse(sessionStorage.getItem('alm.' + a.id) || 'null')) || Date.now(); sessionStorage.setItem('alm.' + a.id, a.setAt) });
    chip();
  }
  const chipEl = document.createElement('div'); chipEl.id = 'alarmChip'; chipEl.onclick = () => panel(); document.body.append(chipEl);
  function chip() { const n = alarms[0]; chipEl.classList.toggle('on', !!n); if (n) chipEl.innerHTML = `<i></i>ALARM ${n.time}` }

  const T = "(\\d{1,2})(?:[:.](\\d{2}))? ?(a\\.?m\\.?|p\\.?m\\.?|am|pm)?(?: o'?clock)?";
  const REP = "(?: (every ?day|daily|every weekday|on weekdays|weekdays|every weekend|on weekends|weekends))?";
  const rep = s => !s ? 'once' : /week ?day/.test(s) ? 'weekdays' : /weekend/.test(s) ? 'weekends' : 'daily';
  const tomorrow = () => { const d = new Date(Date.now() + 86400000); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` };
  // "wake me up at 7", "wake me at 6:30 am tomorrow", "wake me up at 7 every weekday"
  J.addIntent(new RegExp(`^(?:can you )?wake me(?: up)? (?:at |for )?${T}( tomorrow)?${REP}(?: (?:for|to) (.+))?$`), m => setAlarm({ time: parseTime(m[1], m[2], m[3], true), repeat: rep(m[5]), label: m[6] || '', date: '' }) );
  // "set an alarm for 6:45", "alarm at 7 every day", "set alarm 5pm for the gym"
  J.addIntent(new RegExp(`^(?:set (?:an? |my )?)?alarm (?:for |at )?${T}( tomorrow)?${REP}(?: (?:for|to|called) (.+))?$`), m => { const t = parseTime(m[1], m[2], m[3], false); return t ? setAlarm({ time: t, repeat: rep(m[5]), label: m[6] || '' }) : say("I didn't catch the time.") });
  // "wake me in 20 minutes", "alarm in 2 hours"
  J.addIntent(/^(?:wake me(?: up)?|set (?:an )?alarm|alarm) in (\d+(?:\.\d+)?) ?(minutes?|mins?|hours?|hrs?)$/, m => { const d = new Date(Date.now() + parseFloat(m[1]) * (/^h/.test(m[2]) ? 60 : 1) * MIN); return setAlarm({ time: `${pad(d.getHours())}:${pad(d.getMinutes())}`, label: 'Nap over' }) });
  J.addIntent(/^(?:cancel|delete|remove|clear|turn off) (?:all )?(?:my |the )?alarms?(?: (?:for |at )?(\d{1,2}(?:[:.]\d{2})?))?$/, m => cancel(m[1] ? m[1].replace('.', ':').padStart(5, '0') : 'all'));
  J.addIntent(/^(?:show |list |what are )?(?:my |the )?alarms?$|^when(?:'s| is) my (?:next )?alarm$|^what time (?:is my alarm|am i waking up)$/, async () => { await refresh(); panel(); return say(alarms.length ? `Your next alarm is ${alarms[0].time}, in ${until(alarms[0].next).toLowerCase()}${alarms.length > 1 ? `, plus ${alarms.length - 1} more` : ''}.` : 'No alarms set. Say wake me up at 7.') });
  J.addTry('Wake me up at 7');

  /* ---------------- proactive check-ins ---------------- */
  const card = document.createElement('div'); card.id = 'iniCard';
  card.innerHTML = '<div class="ic"></div><div class="k"></div><div class="x"></div><div class="a"><button type="button" class="r">REPLY</button><button type="button" class="d">LATER</button></div><div class="tm"></div>';
  document.body.append(card);
  let cardT;
  card.querySelector('.r').onclick = () => { card.classList.remove('on'); const q = document.querySelector('#q'); q && q.focus(); };
  card.querySelector('.d').onclick = () => card.classList.remove('on');
  function chime() { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); const t = ac.currentTime;[660, 990, 1320].forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0, t + i * .09); g.gain.linearRampToValueAtTime(.15, t + i * .09 + .02); g.gain.exponentialRampToValueAtTime(.001, t + i * .09 + .5); o.connect(g); g.connect(ac.destination); o.start(t + i * .09); o.stop(t + i * .09 + .55) }) } catch {} }
  function showInitiative(e) {
    if (ringing) return;
    clearTimeout(cardT); chime();
    card.querySelector('.k').textContent = e.title || 'JARVIS';
    card.querySelector('.d').textContent = e.kind === 'question' ? 'LATER' : 'GOT IT';
    card.querySelector('.r').style.display = e.kind === 'question' || e.kind === 'briefing' ? '' : 'none';
    const tm = card.querySelector('.tm'); tm.style.animation = 'none'; void tm.offsetWidth; tm.style.animation = '';
    const x = card.querySelector('.x'); x.innerHTML = '<i></i>';
    card.classList.add('on');
    let i = 0; const txt = e.text, iv = setInterval(() => { i += 2; x.innerHTML = esc(txt.slice(0, i)) + (i < txt.length ? '<i></i>' : ''); if (i >= txt.length) clearInterval(iv) }, 22);
    setTimeout(() => (window.JLive && window.JLive.speakFirst(txt, e.at + ':' + txt.slice(0, 24))) || say(txt), 350); // the live voice opens a conversation; else spoken + in the comms log
    cardT = setTimeout(() => card.classList.remove('on'), 45000);
  }
  J.addIntent(/^(?:check in(?: with me)?(?: now)?|ask me (?:something|a question)|what(?:'s| is) on your mind|anything for me)$/, async () => {
    if (!server) return say('I need my server link for that. Add the server token in settings.');
    J.setStatus('THINKING'); const r = await api('initiative/now', { method: 'POST' });
    return r.result ? null : say("Nothing pressing right now. I'll speak up when something matters.");
  });
  J.addIntent(/^(?:stop|don'?t|no more) (?:checking in|messaging me|bothering me|asking me (?:things|questions))(?: today)?$|^(?:be quiet|leave me alone) (?:for )?today$/, async () => { if (server) await api('initiative', { method: 'POST', body: { on: false } }); return say("Understood. I'll stay quiet until you tell me to check in again. Alarms and reminders still ring.") });
  J.addIntent(/^(?:you can )?(?:start )?check(?:ing)? in (?:again|on me)$|^(?:resume|turn on) check[- ]?ins$/, async () => { if (server) await api('initiative', { method: 'POST', body: { on: true } }); return say("I'm back on watch. I'll check in when there's something worth saying.") });

  J.alarms.card = showInitiative;

  /* ---------------- phone push (works with Jarvis closed) ---------------- */
  const b64 = s => { const p = '='.repeat((4 - s.length % 4) % 4), r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...r].map(c => c.charCodeAt(0))) };
  let swReg = null;
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').then(r => swReg = r).catch(() => {});
  async function enablePush() {
    try {
      if (!swReg || !('PushManager' in window)) return false;
      if ((await Notification.requestPermission()) !== 'granted') return false;
      const { key } = await api('push/key');
      const sub = (await swReg.pushManager.getSubscription()) || await swReg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) });
      const r = await api('push/subscribe', { method: 'POST', body: sub.toJSON() });
      channels.phones_with_push = r.devices; return true;
    } catch (e) { console.warn('push', e); return false }
  }
  let asked = false;
  function maybeAskPush() { if (asked || !('Notification' in window) || Notification.permission !== 'default') return; asked = true; enablePush() }
  J.addIntent(/^(?:enable|turn on) (?:alerts|notifications|push)(?: on this (?:phone|device))?$/, async () => say((await enablePush()) ? "Alerts are on. I'll reach this device even when Jarvis is closed." : 'Alerts could not be turned on here. On iPhone, add Jarvis to your home screen and open it from there first.'));
  // taps on a notification's buttons land here
  navigator.serviceWorker?.addEventListener('message', e => { const d = e.data || {}; if (d.alarmAction) { if (!ringing) ringing = { id: d.id }; ack(d.alarmAction) } });
  const qs = new URLSearchParams(location.search);
  if (qs.get('alarm') && qs.get('do')) setTimeout(() => { ringing = { id: qs.get('alarm') }; ack(qs.get('do')); history.replaceState(null, '', location.pathname) }, 1500);

  /* ---------------- live link to the server brain ---------------- */
  function on(e) {
    if (e.type === 'hello') { server = true; alarms = (e.alarms || []).filter(a => !a.ringing); chip() }
    else if (e.type === 'alarms') { alarms = e.alarms.filter(a => !a.ringing); chip() }
    else if (e.type === 'alarm') { ring(e); if (e.stage) ax.querySelector('.s').textContent = 'Escalating: messaging and calling your phone' }
    else if (e.type === 'alarm-off') { if (ringing && ringing.id === e.id) hush(); refresh() }
    else if (e.type === 'brief') window.dispatchEvent(new CustomEvent('jarvis:brief', { detail: { brief: e.brief } })); // skills/brief.js
    else if (e.type === 'initiative') showInitiative(e);
    else if (e.type === 'pair') window.J?.say(e.say); // another device asked to link: read its code out here
    else if (e.type === 'learned') dispatchEvent(new CustomEvent('jarvis:learned', { detail: e })); // skills/memory.js
  }
  async function listen() {
    let wait = 2000;
    for (;;) {
      try {
        if (!tok()) { server = false; await new Promise(r => setTimeout(r, 8000)); continue }
        const r = await fetch('api/live', { headers: { authorization: 'Bearer ' + tok() }, cache: 'no-store' });
        if (r.status === 404) { server = false; return }
        if (!r.ok || !r.body) throw new Error('HTTP ' + r.status);
        wait = 2000;
        const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
        for (;;) {
          const { value, done } = await rd.read(); if (done) break;
          buf += dec.decode(value, { stream: true }); let i;
          while ((i = buf.indexOf('\n\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 2); if (line.startsWith('data: ')) { try { on(JSON.parse(line.slice(6))) } catch {} } }
        }
      } catch {}
      await new Promise(r => setTimeout(r, wait)); wait = Math.min(wait * 2, 30000);
    }
  }
  // local alarms (no server) ring from this tab
  setInterval(() => { if (server || ringing) return; const due = local.get().find(a => a.next && a.next <= Date.now()); if (due) ring(due) }, 2000);
  refresh(); listen();
})();
