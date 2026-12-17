// Live voice: talk to Jarvis like a person. Say "Jarvis" and a real-time speech-to-speech model takes over:
// replies start in about half a second, you can interrupt him mid-sentence, and he keeps the thread of the
// conversation. The voice model only talks. When something needs doing (panels, places, email, alarms,
// bookings, memory...), it hands the request to Jarvis's own brain on the server, which runs the right tools,
// opens the panels here, and passes back the result for the voice to say.
//
// Flow: wake word (browser speech recognition, free, on-device) -> WebRTC session (server swaps the offer for
// the provider's answer, so no key ever reaches the browser) -> conversation -> after ~40 s of quiet the
// session closes (you only pay while talking) and the wake word listens again.
// Unprompted messages (check-ins, briefings, nudges) open a session and Jarvis speaks first.
// Say "live voice off" / "live voice on" to switch. Without a live voice key, everything works as before.
(() => {
  const J = window.J; if (!J) return;
  const { store } = J;
  const tok = () => { try { return localStorage.getItem('jarvis.serverToken') || '' } catch { return '' } };
  const sid = () => { try { return localStorage.getItem('jarvis.sid') || 'web' } catch { return 'web' } };
  const IDLE_MS = () => Math.max(15, +store.get('live.idle', 40) || 40) * 1000;

  let provider = null, probedAt = 0;
  async function probe() {
    if (!tok()) return null;
    probedAt = Date.now();
    try { const r = await fetch('api/voice', { headers: { authorization: 'Bearer ' + tok() }, cache: 'no-store' }); if (r.ok) provider = (await r.json()).provider || null } catch {}
    return provider;
  }
  probe();
  const supported = () => !!(window.RTCPeerConnection && navigator.mediaDevices?.getUserMedia);
  const enabled = () => {
    if (!provider && tok() && Date.now() - probedAt > 60000) probe(); // the key may have been added since
    return !!provider && !!tok() && store.get('live', true) !== false && supported();
  };

  /* ---------------- session state ---------------- */
  let st = 'off'; // off | connecting | live | closing
  let pc = null, dc = null, mic = null, audioEl = null, prov = null, kick = null, voiceChanged = false;
  let lastActivity = 0, busy = 0, idleT = 0, closeT = 0, opener = null;
  let turns = [], saved = 0, delegated = 0; // conversation transcript; index of the last user turn handed to the brain
  let lastUserDelta = 0, sink = null; // sink: collects what skills say while the brain works, to send back as one result
  const queue = []; // things to say once connected
  const gemSrc = new Map(); // gemini transcript_id -> source

  // Tell the server why a conversation failed, so it can be diagnosed without looking at this screen.
  let openedAt = 0, heardAny = false, warned = false;
  const report = why => { console.warn('[live]', why); try { fetch('api/voice/error', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok() }, body: JSON.stringify({ error: String(why).slice(0, 300) }) }) } catch {} };
  const send = obj => { try { if (dc && dc.readyState === 'open') { dc.send(JSON.stringify(obj)); return true } } catch {} return false };
  const touch = () => { lastActivity = Date.now() };
  const caption = (text, who) => { try { J.ui?.caption?.(text.length > 140 ? '…' + text.slice(-140) : text, who) } catch {} };

  function addText(role, delta) {
    if (!delta) return;
    const last = turns[turns.length - 1];
    if (last && last.role === role && !last.done) last.text += delta;
    else { if (last) last.done = true; turns.push({ role, text: delta.replace(/^\s+/, '') }) }
    const t = turns[turns.length - 1];
    heardAny = true;
    if (role === 'user') { lastUserDelta = Date.now(); const h = document.querySelector('#heard'); if (h) h.textContent = '“' + t.text.trim() + '”'; J.setMode('listen') }
    else { caption(t.text.trim().split(/(?<=[.!?])\s+/).pop(), 'j'); J.setMode('speak'); J.ui?.orb?.pulse?.() }
    touch();
  }

  /* ---------------- open / close ---------------- */
  async function iceDone(conn) {
    if (conn.iceGatheringState === 'complete') return;
    await new Promise(res => { const t = setTimeout(res, 2500); conn.addEventListener('icegatheringstatechange', () => { if (conn.iceGatheringState === 'complete') { clearTimeout(t); res() } }) });
  }
  function where() {
    const panels = (window.JarvisUI?.list?.() || []).filter(p => !p.min).map(p => p.kind || p.title).filter(Boolean).slice(0, 6).join(', ');
    return { tz: Intl.DateTimeFormat().resolvedOptions().timeZone, ...(J.life?.cached?.() || {}), ...(panels ? { panels } : {}) };
  }

  async function open(op = {}) {
    if (st !== 'off') return false;
    st = 'connecting'; opener = op; openedAt = Date.now(); heardAny = false; turns = turns.slice(-12); saved = Math.min(saved, turns.length); delegated = turns.length;
    J.pauseRec?.(); J.setMode('think'); J.setStatus('CONNECTING');
    try {
      pc = new RTCPeerConnection();
      if (!audioEl) { audioEl = document.createElement('audio'); audioEl.autoplay = true; audioEl.setAttribute('playsinline', ''); audioEl.style.display = 'none'; document.body.append(audioEl) }
      pc.ontrack = e => { const s = e.streams?.[0] || new MediaStream([e.track]); audioEl.srcObject = s; audioEl.play().catch(() => {}); try { J.ui?.orb?.attachStream?.(s) } catch {} };
      pc.onconnectionstatechange = () => { if (pc && ['failed', 'closed'].includes(pc.connectionState) && st !== 'off') teardown('connection ' + pc.connectionState) };
      mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      for (const t of mic.getAudioTracks()) pc.addTrack(t, mic);
      dc = pc.createDataChannel(provider === 'gemini' ? 'events' : 'oai-events');
      dc.onmessage = e => { let ev; try { ev = JSON.parse(e.data) } catch { return } try { onEvent(ev) } catch (err) { console.warn('[live]', err) } };
      dc.onclose = () => { if (st !== 'off') teardown('channel closed') };
      await pc.setLocalDescription(await pc.createOffer());
      await iceDone(pc);
      const r = await fetch('api/voice/session', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok() }, body: JSON.stringify({ sdp: pc.localDescription.sdp, name: J.name(), where: where(), heard: op.heard || '', say: op.say || '' }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.sdp) throw new Error(j.error || 'HTTP ' + r.status);
      prov = j.provider; kick = j.kick || null;
      await pc.setRemoteDescription({ type: 'answer', sdp: j.sdp });
      touch();
      clearInterval(idleT); idleT = setInterval(idleCheck, 2000);
      setTimeout(() => { if (st === 'connecting') teardown('no start') }, 12000);
      return true;
    } catch (e) {
      report('could not start: ' + (e && (e.name ? e.name + ' ' : '') + (e.message || e)));
      const op2 = opener; teardown('failed');
      if (!warned) { warned = true; J.say("My live voice couldn't connect just now, so I'm using my standard voice.") }
      if (/no live voice key/.test(String(e.message))) provider = null;
      // Fall back to the classic path so nothing is lost.
      if (op2?.heard) J.run(op2.heard); else if (op2?.say) J.say(op2.say); else if (op2 && 'heard' in op2) J.say('Yes?');
      return false;
    }
  }

  function started() {
    st = 'live'; touch();
    J.setStatus('LIVE'); J.setMode('idle');
    if (prov === 'gemini' && kick) { sendText(kick); kick = null }
    while (queue.length) sayLive(queue.shift());
  }

  function idleCheck() {
    if (st !== 'live') return;
    if (busy || Date.now() - lastActivity < IDLE_MS()) return;
    close('idle');
  }

  function close(why = 'asked') {
    if (st === 'off' || st === 'closing') return;
    if (st === 'connecting') { console.warn('[live] ignored a close while connecting:', why); return }
    st = 'closing';
    if (!send(prov === 'gemini' ? { event_type: 'interaction.complete' } : { type: 'session.close' })) return teardown('closed (' + why + ', channel not open)');
    clearTimeout(closeT); closeT = setTimeout(() => teardown('close timeout'), 5000);
  }

  function teardown(why) {
    if (st === 'off' && !pc) return;
    console.log('[live] ended:', why);
    const normal = /close_requested/.test(why) || why === 'closed: ' || why === 'failed';
    if (!normal && (!heardAny || Date.now() - openedAt < 15000)) report(`ended after ${Math.round((Date.now() - openedAt) / 1000)} s (${heardAny ? 'after talking' : 'before hearing anything'}): ${why}`);
    st = 'off'; clearInterval(idleT); clearTimeout(closeT);
    try { mic?.getTracks().forEach(t => t.stop()) } catch {}
    try { dc?.close() } catch {}
    try { pc?.close() } catch {}
    pc = dc = mic = null; busy = 0; sink = null; queue.length = 0;
    if (audioEl) audioEl.srcObject = null;
    saveTurns();
    J.setMode('idle'); J.setStatus(J.wakeOn?.() ? 'LISTENING FOR "JARVIS"' : 'STANDBY');
    J.resumeRec?.();
  }

  function saveTurns() {
    const fresh = turns.slice(saved).filter(t => t.text.trim()).map(t => ({ role: t.role, text: t.text.trim() }));
    saved = turns.length;
    if (!fresh.length || !tok()) return;
    for (const t of fresh) J.log?.(t.role === 'user' ? 'u' : 'j', t.text);
    fetch('api/voice/turns', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok() }, body: JSON.stringify({ turns: fresh }) }).catch(() => {});
  }
  addEventListener('pagehide', () => { if (st !== 'off') { close('page closed'); saveTurns() } });

  /* ---------------- speaking ---------------- */
  function sendText(text) { // gemini: a discrete text turn
    return send({ event_type: 'input', content: [{ type: 'text', text }] });
  }
  function sayLive(text) {
    touch();
    if (prov === 'gemini') return sendText(`(Jarvis, say this to the user now, briefly, in your own words: "${text}")`);
    return send({ type: 'session.instructions.append', event_id: 'say_' + Date.now().toString(36), delegation_id: null, content: `Say this to the user now, briefly and in your own words: "${String(text).slice(0, 1500)}"` });
  }

  /* ---------------- handing work to the brain ---------------- */
  let onTool = null;
  async function askBrain(text, context) {
    const r = await fetch('api/voice/ask', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok() }, body: JSON.stringify({ text, context, sessionId: sid(), name: J.name(), where: where() }) });
    if (!r.ok || !r.body) throw new Error('HTTP ' + r.status + ' ' + (await r.text().catch(() => '')).slice(0, 120));
    const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '', said = '';
    for (;;) {
      const { value, done } = await rd.read(); if (done) break;
      buf += dec.decode(value, { stream: true }); let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const line = buf.slice(0, i).replace(/^data: /, ''); buf = buf.slice(i + 2);
        let ev; try { ev = JSON.parse(line) } catch { continue }
        if (ev.type === 'say') said += ev.text + ' ';
        else if (ev.type === 'voice_changed') voiceChanged = true;
        else if (ev.type === 'tool') { onTool?.(ev.name); }
        else if (ev.type !== 'done') { try { window.brain?.event?.(ev) } catch (e) { console.warn(e) } } // panels, approvals, badges
      }
      touch();
    }
    return said.trim();
  }

  const PROGRESS = [
    [/place|food|ride|route|direction/, ['checking what is good and open near them', 'pinning the best ones on the map']],
    [/mail|inbox|gmail/, ['going through their inbox', 'pulling out what matters']],
    [/calendar|brief|day/, ['pulling their day together', 'nearly there']],
    [/business|shop|order|dashboard/, ['pulling the latest numbers', 'putting it on screen']],
    [/web_search|search|news|research/, ['looking it up', 'checking a couple of sources']],
    [/swarm|council|agent/, ['the agents are on it', 'still working through it']],
  ];
  function progressLine(tool, n) {
    const hit = PROGRESS.find(([re]) => re.test(tool || ''));
    return (hit ? hit[1] : ['still working on it', 'almost done'])[Math.min(n - 1, 1)];
  }

  async function delegate(id, request) {
    busy++; touch(); J.setMode('think');
    try {
      let text = request;
      if (!text) {
        // GPT-Live's delegation event carries no words: take what the user said since the last hand-over,
        // after the transcript settles for a moment.
        const t0 = Date.now();
        while (Date.now() - lastUserDelta < 200 && Date.now() - t0 < 700) await new Promise(r => setTimeout(r, 80));
        const asks = turns.slice(delegated).filter(t => t.role === 'user').map(t => t.text.trim()).filter(Boolean);
        delegated = turns.length;
        text = asks.join(' ') || [...turns].reverse().find(t => t.role === 'user')?.text.trim() || opener?.heard || '';
      }
      if (!text) text = '(The user asked for something but the words were not caught. Ask them to repeat it briefly.)';
      const context = turns.slice(-12, -1).map(t => (t.role === 'user' ? 'User: ' : 'Jarvis: ') + t.text.trim()).join('\n');
      const mine = sink = [];
      let said = '';
      try {
        // A follow-up for a panel that's open ("next", "make it sliding") runs right here, no model needed.
        let local = null;
        try { local = await J.panelCommand?.(text, true) } catch (e) { report('panel command failed: ' + (e.message || e)) }
        if (!local?.handled) {
          // Quiet note so the voice doesn't fill the wait with guesses; the result follows as commentary.
          // No dead air: the voice gives its own quick acknowledgement, then if the work runs long it says what's
          // happening ("looking through your inbox") instead of going quiet.
          const t0 = Date.now(); let tool = '', updates = 0;
          onTool = n => { tool = n };
          const tick = setInterval(() => {
            const el = Date.now() - t0;
            if (prov === 'gemini' || !id || updates >= 2 || el < 3500 + updates * 5000) return;
            updates++;
            send({ type: 'session.commentary.append', event_id: 'wip_' + Date.now().toString(36), delegation_id: id, content: `Progress only, not the result: ${progressLine(tool, updates)}. Say this in a few natural words, then wait for the result.` });
          }, 500);
          try { said = await askBrain(text, context) }
          catch (e) { report('brain request failed, retrying: ' + (e.message || e)); await new Promise(r => setTimeout(r, 600)); said = await askBrain(text, context) }
          finally { clearInterval(tick); onTool = null }
        }
      } catch (e) { console.warn('[live] brain failed', e); report('brain request failed: ' + (e.message || e)); said = 'I could not reach my server just then. Ask again in a moment.' }
      if (sink === mine) sink = null;
      const result = [...mine, said].filter(Boolean).join(' ').trim() || 'Done.';
      if (prov === 'gemini') send({ event_type: 'function_result', call_id: id, name: 'ask_jarvis', is_error: false, result: { say: result } });
      else send({ type: 'session.commentary.append', event_id: 'res_' + Date.now().toString(36), delegation_id: id, content: (window.spokenNumbers ? window.spokenNumbers(result) : result).slice(0, 1800) }); // amounts read as words, not digits
      turns.push({ role: 'assistant', text: '', done: true }); // keep the next user words separate
      if (voiceChanged) { // a voice is fixed per session: reconnect with the new one and let it speak
        voiceChanged = false;
        setTimeout(() => { close('voice change'); const t0 = Date.now(); const again = () => st === 'off' ? open({ say: 'This is my new voice. Better?' }) : Date.now() - t0 < 8000 && setTimeout(again, 200); setTimeout(again, 300) }, 2500);
      }
    } finally { busy = Math.max(0, busy - 1); touch() }
  }

  /* ---------------- provider events ---------------- */
  function onEvent(ev) {
    if (prov === 'gemini') return onGemini(ev);
    switch (ev.type) {
      case 'session.started': return started();
      case 'session.input_transcript.delta': return addText('user', ev.delta);
      case 'session.output_transcript.delta': return addText('assistant', ev.delta);
      case 'session.delegation.created': return void delegate(ev.delegation?.id, '');
      case 'session.closed': return teardown('closed: ' + (ev.reason || ''));
      case 'session.resumed': case 'session.paused': return touch();
      case 'error': report('provider error: ' + (ev.error?.code || '') + ' ' + (ev.error?.message || '')); if (ev.error?.code === 'content') teardown('moderation'); return;
    }
  }
  function onGemini(ev) {
    switch (ev.event_type) {
      case 'interaction.connected': return started();
      case 'output.transcript.start': gemSrc.set(ev.transcript_id, ev.source || 'model'); return;
      case 'output.transcript.delta': if (ev.transcription_type === 'interim' || !ev.text) return touch(); return addText(gemSrc.get(ev.transcript_id) === 'user' ? 'user' : 'assistant', (/^\s/.test(ev.text) ? '' : ' ') + ev.text);
      case 'output.transcript.stop': gemSrc.delete(ev.transcript_id); return;
      case 'function_call': { let a = ev.arguments; if (typeof a === 'string') { try { a = JSON.parse(a) } catch { a = {} } } return void delegate(ev.call_id, a?.request || '') }
      case 'interaction.status_update': if (['completed', 'failed', 'cancelled'].includes(ev.status)) teardown(ev.status); else touch(); return;
      case 'interaction.completed': case 'interaction.cancelled': return teardown(ev.event_type);
      case 'interaction.requires_reconnection': return; // connection drains; the idle close or next wake starts afresh
      case 'error': console.warn('[live] error', ev.error); return;
    }
  }

  /* ---------------- hooks used by the core app (index.html) ---------------- */
  window.JLive = {
    ready: () => enabled(),
    on: () => st !== 'off',
    // Wake word heard. cmd = the words after "Jarvis" ('' for just the name). True = the live voice has it.
    wake(cmd) {
      if (!enabled()) return false;
      if (st !== 'off') return true;
      // A follow-up for something on screen right now (alarm ringing, "next" on the brief) answers instantly here.
      if (cmd) { const t = String(cmd).toLowerCase().replace(/[.!?]+$/, '').trim(); if (J.panelCommandSync?.(t)) return true }
      open({ heard: cmd || '' });
      return true;
    },
    // Anything the app wants to say while a conversation is live goes through the live voice.
    speak(text) {
      if (!text || !String(text).trim()) return false;
      if (sink) { sink.push(String(text).trim()); return true }
      if (st === 'live') { sayLive(String(text)); return true }
      if (st === 'connecting') { queue.push(String(text)); return true }
      return false;
    },
    // Jarvis speaking up by himself: one device claims it, then opens a conversation and talks first.
    speakFirst(text, key) {
      if (!enabled() || document.visibilityState !== 'visible') return false;
      if (st === 'live' || st === 'connecting') return this.speak(text);
      fetch('api/voice/claim', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok() }, body: JSON.stringify({ key: String(key || text).slice(0, 80) }) })
        .then(r => r.json()).then(j => { if (j.ok) open({ say: text }) }).catch(() => J.say(text));
      return true;
    },
    end: why => close(why || 'end'),
    status: () => ({ provider, state: st, turns: turns.length }),
  };

  // Voice switches (these run locally even with the brain linked: context-free on purpose).
  const sw = re => ({ [Symbol.match]: t => String(t).match(re) });
  J.addIntent(sw(/^(?:turn )?(?:the )?live voice (on|off)$|^(?:turn )?(on|off) (?:the )?live voice$/), m => {
    const on = (m[1] || m[2]) === 'on'; store.set('live', on);
    if (!on && st !== 'off') close('live voice off');
    return J.say(on ? (provider ? 'Live voice on. Say Jarvis and just talk to me.' : 'Live voice is on, but my server has no live voice key yet, so I will use my standard voice.') : 'Live voice off. I will use my standard voice.');
  });
  J.addIntent(sw(/^(?:that'?s all|that will be all|goodbye|bye|stop listening|go to sleep)$/), () => { if (st !== 'off') { close('goodbye'); return } return J.say('Very good.') });
})();
