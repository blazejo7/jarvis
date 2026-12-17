// Jarvis's eyes: camera vision ("what am I looking at"), reading text (OCR) and scanning QR/barcodes.
// Vision uses Claude on the Jarvis server and marks what it sees with live labelled boxes.
// OCR (tesseract.js, Apache-2.0) and code scanning (BarcodeDetector, or the MIT barcode-detector polyfill)
// run entirely in the browser, free and offline.
(() => {
  const J = window.J; if (!J) return;
  const { esc, say, holo } = J;
  const tok = () => { try { return localStorage.getItem('jarvis.serverToken') || '' } catch { return '' } };
  const api = (p, body) => fetch('api/' + p, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok() }, body: JSON.stringify(body) })
    .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status); return j });

  const css = document.createElement('style');
  css.textContent = `
.eye{position:relative;width:100%;height:100%;min-height:240px;background:#000;overflow:hidden;font-family:var(--hp-font)}
.eye video,.eye canvas.still{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
.eye .ov{position:absolute;inset:0;pointer-events:none}
.eye .ret{position:absolute;inset:12%;border:.5px solid rgba(var(--c-rgb),.45)}
.eye .ret:before,.eye .ret:after{content:'';position:absolute;width:26px;height:26px;border:1.5px solid rgba(var(--c-rgb),1)}
.eye .ret:before{left:-1px;top:-1px;border-right:0;border-bottom:0}.eye .ret:after{right:-1px;bottom:-1px;border-left:0;border-top:0}
.eye .scan{position:absolute;left:0;right:0;height:2px;background:linear-gradient(90deg,transparent,rgba(var(--c-rgb),1),transparent);box-shadow:0 0 14px rgba(var(--c-rgb),.8);animation:eyescan 1.6s ease-in-out infinite alternate}
@keyframes eyescan{from{top:8%}to{top:92%}}
.eye .bx{position:absolute;border:1.5px solid rgba(var(--c-rgb),1);border-radius:4px;box-shadow:0 0 0 1px rgba(0,0,0,.35),0 0 12px rgba(var(--c-rgb),.45);animation:bxin .5s cubic-bezier(.2,1.4,.4,1) both}
.eye .bx b{position:absolute;left:-1.5px;bottom:calc(100% + 6px);white-space:nowrap;background:var(--hp-plate);border:.5px solid var(--hp-line);border-left:2px solid rgba(var(--c-rgb),1);border-radius:6px;padding:5px 10px;font:600 14px/1.25 var(--hp-font);color:var(--hp-hi);box-shadow:0 4px 16px rgba(0,0,0,.5)}
.eye .bx small{display:block;font:500 12.5px/1.35 var(--hp-font);color:var(--hp-dim);max-width:240px;white-space:normal}
.eye .bx.in b{bottom:auto;top:6px;left:6px}
.eye .bx.hide b{visibility:hidden}
@keyframes bxin{from{opacity:0;transform:scale(1.4)}to{opacity:1;transform:none}}
.eye .wd{position:absolute;background:rgba(var(--c-rgb),.28);outline:1px solid rgba(var(--c-rgb),.9);border-radius:2px;animation:bxin .35s both}
.eye .foot{position:absolute;left:12px;right:12px;bottom:36px;display:grid;gap:10px;pointer-events:none}
.eye .bar{display:flex;gap:8px;flex-wrap:wrap;pointer-events:auto;height:auto;margin:0;overflow:visible;background:none}
.eye .bar:empty{display:none}
.eye .bar button{background:var(--hp-plate);border:.5px solid rgba(var(--c-rgb),.7);border-radius:8px;color:var(--hp-hi);font:600 12.5px/1 var(--hp-font);letter-spacing:.04em;padding:9px 14px;cursor:pointer}
.eye .cap{pointer-events:auto;padding:12px 16px;font:400 15px/1.5 var(--hp-font);color:var(--hp-hi);animation:fadein .4s both;max-height:42cqh;overflow:auto;scrollbar-width:thin}
.eye .cap.txt{white-space:pre-wrap}
.eye .cap .hp-kicker{display:block;margin-bottom:4px}
.eye .tag{position:absolute;right:12px;top:12px;padding:6px 11px;border-radius:999px;font:600 11.5px/1 var(--hp-font);letter-spacing:.14em;color:var(--hp-hi);background:var(--hp-plate);border:.5px solid var(--hp-line)}
.eye .tag.live{color:#ff6b6b;animation:blink 1.4s steps(2) infinite}
@keyframes blink{50%{opacity:.35}}`;
  document.head.append(css);

  /* ---- camera panel shared by all three skills ---- */
  let facing = 'environment';
  async function cameraPanel(title, kind) {
    const body = holo(title, `<div class="eye"><video playsinline muted autoplay></video><div class="ov"><div class="ret"></div><div class="scan"></div></div><span class="tag live">● LIVE</span><div class="foot"><div class="bar"></div></div></div>`, kind);
    const eye = body.querySelector('.eye'), video = eye.querySelector('video');
    let stream;
    const stop = () => { stream?.getTracks().forEach(t => t.stop()); stream = null };
    const start = async () => {
      stop();
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      video.srcObject = stream; await video.play().catch(() => {});
      if (!video.videoWidth) await new Promise(r => video.addEventListener('loadeddata', r, { once: true }));
    };
    // Stop the camera when the panel goes away, whichever window manager closed it.
    const watch = setInterval(() => { if (!eye.isConnected) { stop(); clearInterval(watch) } }, 800);
    await start();
    const btn = (label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = fn; eye.querySelector('.bar').append(b); return b };
    btn('Flip camera', async () => { facing = facing === 'environment' ? 'user' : 'environment'; await start() });
    return { eye, video, stop, start, btn, ov: eye.querySelector('.ov') };
  }

  function frame(video, max = 1024) {
    const s = Math.min(1, max / Math.max(video.videoWidth, video.videoHeight));
    const c = document.createElement('canvas'); c.width = Math.round(video.videoWidth * s); c.height = Math.round(video.videoHeight * s);
    c.getContext('2d').drawImage(video, 0, 0, c.width, c.height); return c;
  }
  // Freeze a captured frame over the video so labels line up with what was analysed.
  function freeze(cam, canvas) {
    cam.eye.querySelector('canvas.still')?.remove();
    canvas.className = 'still'; cam.eye.insertBefore(canvas, cam.ov);
    const tg = cam.eye.querySelector('.tag'); tg.textContent = 'ANALYSED'; tg.classList.remove('live'); cam.ov.querySelector('.ret')?.remove();
  }
  // Map image fractions to the panel, accounting for object-fit: contain letterboxing.
  function placer(eye, w, h) {
    const W = eye.clientWidth, H = eye.clientHeight, s = Math.min(W / w, H / h), ox = (W - w * s) / 2, oy = (H - h * s) / 2;
    return (x, y, bw, bh) => [ox + x * w * s, oy + y * h * s, bw * w * s, bh * h * s];
  }
  // Marks store their position as fractions of the analysed image, so they stay on target when panels re-tile.
  function mark(eye, cls, f, html = '', delay = 0) {
    const d = document.createElement('div'); d.className = cls; d.dataset.f = f.join(','); d.style.animationDelay = delay + 's'; d.innerHTML = html;
    eye.querySelector('.ov').append(d); place(eye, d); return d;
  }
  function place(eye, d) {
    const [x, y, w, h] = d.dataset.f.split(',').map(Number), at = placer(eye, +eye.dataset.iw || 1, +eye.dataset.ih || 1);
    const [l, t, bw, bh] = at(x, y, w, h);
    Object.assign(d.style, { left: l + 'px', top: t + 'px', width: bw + 'px', height: bh + 'px' });
    d.classList.toggle('in', t < 44); // no room above: tuck the label inside the box
  }
  // labels must not sit on each other: a clashing label moves inside its box, or hides if it still clashes
  function unclash(eye) {
    const taken = [], hit = r => taken.some(o => r.left < o.right + 3 && r.right > o.left - 3 && r.top < o.bottom + 3 && r.bottom > o.top - 3);
    eye.querySelectorAll('.bx').forEach(d => {
      const b = d.querySelector('b'); if (!b) return; d.classList.remove('hide');
      let r = b.getBoundingClientRect();
      if (hit(r) && !d.classList.contains('in')) { d.classList.add('in'); r = b.getBoundingClientRect() }
      if (hit(r)) d.classList.add('hide'); else taken.push(r);
    });
  }
  function track(eye, w, h) {
    eye.dataset.iw = w; eye.dataset.ih = h;
    if (!eye._ro) { eye._ro = new ResizeObserver(() => { eye.querySelectorAll('[data-f]').forEach(d => place(eye, d)); unclash(eye) }); eye._ro.observe(eye) }
  }
  const clearMarks = ov => ov.parentNode.querySelectorAll('.bx,.wd,.cap').forEach(n => n.remove());
  // captions sit on a solid plate at the foot of the view, above the buttons
  const caption = (eye, cls = '') => { const c = document.createElement('div'); c.className = 'cap hp-plate ' + cls; eye.querySelector('.foot').prepend(c); return c };
  const camErr = e => say(/Permission|NotAllowed/i.test(e.name + e.message) ? 'I need permission to use the camera.' : 'I could not open a camera: ' + e.message);

  /* ---- 1. What am I looking at ---- */
  async function look(question) {
    let cam;
    try { cam = await cameraPanel('VISUAL ANALYSIS', 'vision') } catch (e) { return camErr(e) }
    const go = async () => {
      clearMarks(cam.ov); cam.eye.querySelector('canvas.still')?.remove(); const tg = cam.eye.querySelector('.tag'); tg.textContent = '● LIVE'; tg.classList.add('live');
      cam.ov.querySelector('.scan').style.display = '';
      await new Promise(r => setTimeout(r, 700)); // let exposure settle
      const c = frame(cam.video); freeze(cam, c);
      J.setStatus('ANALYSING'); J.setMode('think');
      let r;
      try { r = await api('lab/vision', { image: c.toDataURL('image/jpeg', .75), question: question || 'What am I looking at?' }) }
      catch (e) { cam.ov.querySelector('.scan').style.display = 'none'; return say(/401|token/i.test(e.message) ? 'Vision runs on the Jarvis server. Paste the server token in settings first.' : 'Vision failed: ' + e.message) }
      cam.ov.querySelector('.scan').style.display = 'none';
      track(cam.eye, c.width, c.height);
      r.objects.forEach((o, i) => { if (o.box) mark(cam.eye, 'bx', o.box, `<b>${esc(o.label)}${o.detail ? `<small>${esc(o.detail)}</small>` : ''}</b>`, i * .15) });
      setTimeout(() => unclash(cam.eye), r.objects.length * 150 + 600); // after the boxes have landed
      caption(cam.eye).textContent = r.answer;
      cam.stop();
      return say(r.answer || 'I could not make that out.');
    };
    cam.btn('Look again', async () => { await cam.start(); go() });
    return go();
  }

  /* ---- 2. Read text (OCR) ---- */
  async function ocrImage(canvas, eye, lang = 'eng') {
    await J.lib('https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js');
    J.setStatus('READING'); J.setMode('think');
    const { data } = await Tesseract.recognize(canvas, lang);
    track(eye, canvas.width, canvas.height);
    const W = canvas.width, H = canvas.height;
    const words = (data.words || []).filter(w => w.confidence > 55 && w.text.trim());
    words.slice(0, 400).forEach((w, i) => mark(eye, 'wd', [w.bbox.x0 / W, w.bbox.y0 / H, (w.bbox.x1 - w.bbox.x0) / W, (w.bbox.y1 - w.bbox.y0) / H], '', Math.min(i * .012, 2.5)));
    return (data.text || '').replace(/\n{3,}/g, '\n\n').trim();
  }
  function showText(eye, text) {
    caption(eye, 'txt').textContent = text;
  }
  async function readText() {
    let cam;
    try { cam = await cameraPanel('OPTICAL READER', 'ocr') } catch (e) { return camErr(e) }
    let last = '';
    const go = async () => {
      clearMarks(cam.ov); cam.ov.querySelector('.scan').style.display = '';
      await new Promise(r => setTimeout(r, 600));
      const c = frame(cam.video, 1600); freeze(cam, c); cam.stop();
      try { last = await ocrImage(c, cam.eye) } catch (e) { return say('Reading failed: ' + e.message) }
      cam.ov.querySelector('.scan').style.display = 'none';
      if (!last) return say("I can't make out any text. Hold it closer, with good light.");
      showText(cam.eye, last);
      const words = last.split(/\s+/).length;
      return say(words > 60 ? `I count about ${words} words. It begins: ${last.split(/\s+/).slice(0, 30).join(' ')}.` : `It reads: ${last}`);
    };
    cam.btn('Read again', async () => { await cam.start(); go() });
    cam.btn('Copy', () => navigator.clipboard?.writeText(last).then(() => say('Copied.', { silent: true })));
    cam.btn('Save to knowledge', async () => {
      if (!last) return;
      try { await fetch('api/knowledge', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok() }, body: JSON.stringify({ title: 'Scanned text ' + new Date().toLocaleString(), text: last, source: 'camera' }) }); say('Saved to your knowledge dump.') }
      catch { say('I could not reach the server to save it.') }
    });
    return go();
  }

  /* ---- 3. Scan QR codes and barcodes ---- */
  async function detector() {
    if ('BarcodeDetector' in window) {
      try { const f = await BarcodeDetector.getSupportedFormats(); if (f.includes('qr_code')) return new BarcodeDetector() } catch {}
    }
    const m = await import('https://cdn.jsdelivr.net/npm/barcode-detector@3/+esm');
    return new m.BarcodeDetector();
  }
  async function scanCode() {
    let cam;
    try { cam = await cameraPanel('CODE SCANNER', 'scan') } catch (e) { return camErr(e) }
    let det;
    try { det = await detector() } catch (e) { cam.stop(); return say('The code scanner failed to load.') }
    J.setStatus('SCANNING');
    const started = Date.now();
    return new Promise(done => {
      const tick = async () => {
        if (!cam.eye.isConnected) return done();
        if (Date.now() - started > 60000) { cam.stop(); done(say('Nothing found in a minute. Say scan again when ready.')); return }
        let codes = [];
        try { codes = await det.detect(cam.video) } catch {}
        if (!codes.length) return setTimeout(tick, 180);
        const c = codes[0], VW = cam.video.videoWidth, VH = cam.video.videoHeight;
        const xs = c.cornerPoints.map(p => p.x / VW), ys = c.cornerPoints.map(p => p.y / VH);
        track(cam.eye, VW, VH);
        mark(cam.eye, 'bx', [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)], `<b>${esc(c.format === 'qr_code' ? 'QR code' : c.format.replace(/_/g, ' '))}</b>`);
        const f = frame(cam.video); freeze(cam, f); cam.stop(); cam.ov.querySelector('.scan').style.display = 'none';
        J.sfx?.open?.();
        const v = c.rawValue, isUrl = /^https?:\/\//i.test(v);
        caption(cam.eye).innerHTML = `<span class="hp-kicker">${isUrl ? 'Link' : 'Decoded'}</span>${esc(v)}`;
        if (isUrl) cam.btn('Open link', () => J.browse ? J.browse(v) : window.open(v, '_blank', 'noopener'));
        cam.btn('Copy', () => navigator.clipboard?.writeText(v));
        cam.btn('Scan another', () => { J.closeHolo('scan'); scanCode() });
        const wifi = /^WIFI:/i.test(v) && v.match(/S:([^;]*)/);
        done(say(isUrl ? `It's a link to ${new URL(v).hostname}. Shall I open it?` : wifi ? `That's a Wi-Fi code for the network ${wifi[1]}.` : `It reads: ${v.slice(0, 200)}`));
      };
      tick();
    });
  }

  /* ---- 4. Read text from an image file or a photo you pick ---- */
  function pickImage() {
    return new Promise(ok => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = () => ok(i.files[0]); i.click() });
  }
  async function readFile() {
    const f = await pickImage(); if (!f) return;
    const img = await createImageBitmap(f);
    const c = document.createElement('canvas'); const s = Math.min(1, 2000 / Math.max(img.width, img.height));
    c.width = img.width * s; c.height = img.height * s; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const body = holo('OPTICAL READER · ' + f.name.toUpperCase(), `<div class="eye"><div class="ov"><div class="scan"></div></div><span class="tag">FILE</span><div class="foot"><div class="bar"></div></div></div>`, 'ocr');
    const eye = body.querySelector('.eye'); c.className = 'still'; eye.insertBefore(c, eye.firstChild);
    await new Promise(r => setTimeout(r, 400));
    const text = await ocrImage(c, eye);
    eye.querySelector('.scan').style.display = 'none';
    if (!text) return say('No readable text in that image.');
    showText(eye, text);
    return say(`Read ${text.split(/\s+/).length} words. It begins: ${text.split(/\s+/).slice(0, 25).join(' ')}.`);
  }

  J.addIntent(/^(?:what (?:am i|are we) (?:looking at|holding|seeing)|what(?:'s| is) (?:this|that|in front of (?:me|you))|look at (?:this|that|me)|what do you see|use (?:the |your )?(?:camera|eyes)|(?:can you )?see this)(?:\??)$/, () => look());
  J.addIntent(/^(?:look at this and |camera,? )(.+)\??$/, m => look(m[1]));
  J.addIntent(/^(?:read (?:this|that|it|the text|this (?:page|sign|label|document|letter))(?: (?:out|for me|to me))?|scan (?:this|the) (?:text|document|page))\??$/, () => readText());
  J.addIntent(/^(?:read (?:text from )?(?:an?|this) (?:image|photo|picture|screenshot)|ocr)\??$/, () => readFile());
  J.addIntent(/^(?:scan (?:this |the |a )?(?:qr|q r|bar|barcode|code)(?: code)?|scan (?:this|it)|qr (?:code )?scan(?:ner)?|what does this (?:qr )?code say)\??$/, () => scanCode());
  J.addTry?.('What am I looking at?');
  J.addTry?.('Scan this QR code');
  J.addTry?.('Read this');
  Object.assign(J, { look, readText, scanCode, readFile });
})();
