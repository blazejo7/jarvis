// Live-data skills (free, no keys): news, earthquakes on the globe, on this day, timers and reminders.
// Each skill registers its own voice/chat phrases through J.addIntent, so new skills are one file away.
(() => {
  const J = window.J; if (!J) return;
  const { holo, getJSON, esc, say } = J;
  const T = s => s.replace(/\b\w/g, c => c.toUpperCase());

  /* ---- News: top stories, or stories about a topic ---- */
  async function news(topic) {
    J.setStatus('SCANNING NEWS'); J.setMode('think');
    let items;
    if (topic) {
      const d = await getJSON(`https://hn.algolia.com/api/v1/search_by_date?tags=story&hitsPerPage=10&query=${encodeURIComponent(topic)}`);
      items = d.hits.filter(h => h.title).map(h => ({ title: h.title, url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`, meta: `${h.points || 0} points · ${new Date(h.created_at).toLocaleDateString()}` }));
    } else {
      const ids = (await getJSON('https://hacker-news.firebaseio.com/v0/topstories.json')).slice(0, 10);
      items = (await Promise.all(ids.map(id => getJSON(`https://hacker-news.firebaseio.com/v0/item/${id}.json`).catch(() => null)))).filter(Boolean)
        .map(h => ({ title: h.title, url: h.url || `https://news.ycombinator.com/item?id=${h.id}`, meta: `${h.score} points · ${h.descendants || 0} comments` }));
    }
    if (!items.length) return say(`Nothing fresh on ${topic} right now.`);
    holo('NEWS FEED' + (topic ? ' · ' + topic.toUpperCase() : ''), `<div class="pad"><div class="hits" style="grid-template-columns:minmax(0,1fr)">${items.map((n, i) => `<a href="${esc(n.url)}" target="_blank" rel="noopener" style="display:block;text-decoration:none;color:inherit;border:1px solid color-mix(in srgb,var(--c) 30%,transparent);padding:10px 12px;animation:in .4s both;animation-delay:${i * .06}s"><b style="color:var(--c2)">${esc(n.title)}</b><br><span style="font-size:13px;opacity:.7">${esc(n.meta)}</span></a>`).join('')}</div><p style="font-size:13px;opacity:.6">Tech and world headlines from Hacker News. Say "research" plus a topic for a full briefing.</p></div>`, 'news');
    return say(`Top story${topic ? ' on ' + topic : ''}: ${items[0].title}.`);
  }

  /* ---- On this day ---- */
  async function onThisDay() {
    const d = new Date(), mm = String(d.getMonth() + 1).padStart(2, '0'), dd = String(d.getDate()).padStart(2, '0');
    const r = await getJSON(`https://en.wikipedia.org/api/rest_v1/feed/onthisday/selected/${mm}/${dd}`);
    const ev = r.selected.slice(0, 8);
    holo('ON THIS DAY · ' + d.toLocaleDateString([], { day: 'numeric', month: 'long' }).toUpperCase(), `<div class="pad">${ev.map((e, i) => `<p style="font-size:17px;animation:in .4s both;animation-delay:${i * .07}s"><b style="font:700 20px Orbitron;color:var(--c)">${e.year}</b> · ${esc(e.text)}</p>`).join('')}</div>`, 'history');
    return say(`On this day in ${ev[0].year}: ${ev[0].text}`);
  }

  /* ---- Timers and reminders (this device) ---- */
  const timers = [];
  function parseDur(n, unit) { const v = parseFloat(n) || 1; return v * ({ s: 1, m: 60, h: 3600 }[unit[0]] || 60) * 1000 }
  function timerWin() {
    let wb = document.querySelector('.win[data-kind="timers"] .wb');
    if (!wb) wb = holo('TIMERS', '<div class="pad"><div class="tl"></div></div>', 'timers');
    return wb.querySelector('.tl');
  }
  function addTimer(ms, label) {
    const t = { end: Date.now() + ms, label, id: Math.random() };
    timers.push(t);
    const tick = () => {
      const tl = document.querySelector('.win[data-kind="timers"] .tl');
      if (tl) tl.innerHTML = timers.map(x => { const s = Math.max(0, Math.round((x.end - Date.now()) / 1000)); return `<div style="display:flex;justify-content:space-between;align-items:baseline;gap:16px;border-bottom:1px solid color-mix(in srgb,var(--c) 25%,transparent);padding:10px 0"><span style="font-size:18px">${esc(x.label)}</span><b style="font:700 clamp(28px,6cqw,56px) Orbitron;color:#fff;text-shadow:0 0 14px var(--c)">${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}</b></div>` }).join('') || '<p>No timers running.</p>';
    };
    timerWin(); tick();
    const iv = setInterval(() => {
      tick();
      if (Date.now() >= t.end) {
        clearInterval(iv); timers.splice(timers.indexOf(t), 1); tick();
        for (let i = 0; i < 4; i++) setTimeout(() => J.sfx.listen(), i * 400);
        J.queueSpeak(label.startsWith('Reminder') ? label : `${label} is done.`);
        J.log('j', label.startsWith('Reminder') ? label : `${label} is done.`);
      }
    }, 1000);
  }

  // Phrases (checked before the built-in ones)
  J.addIntent(/^(?:set (?:a |an )?)?timer (?:for )?(\d+(?:\.\d+)?) ?(seconds?|secs?|minutes?|mins?|hours?|hrs?)$|^(\d+(?:\.\d+)?) ?(seconds?|minutes?|mins?|hours?) timer$/, m => {
    const n = m[1] || m[3], u = m[2] || m[4]; addTimer(parseDur(n, u), `${n} ${u} timer`); return say(`Timer set for ${n} ${u}.`);
  });
  J.addIntent(/^remind me (?:in|after) (\d+(?:\.\d+)?) ?(seconds?|minutes?|mins?|hours?) (?:to )?(.+)$/, m => {
    addTimer(parseDur(m[1], m[2]), `Reminder: ${m[3]}`); return say(`I'll remind you in ${m[1]} ${m[2]}.`);
  });
  J.addIntent(/^(?:on this day|this day in history|what happened (?:on this day|today in history))$/, () => onThisDay());
  J.addIntent(/^(?:what(?:'s| is) the )?(?:latest )?(?:news|headlines)(?: (?:about|on) (.+))?$|^(?:show me )?(?:the )?news$/, m => news(m[1] ? m[1].trim() : null));
  ['News', 'On this day', 'Timer 5 minutes'].reverse().forEach(t => J.addTry(t));
  Object.assign(J, { news, onThisDay, addTimer, T });
})();
