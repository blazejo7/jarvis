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
.eye{position:relative;width:100%;height:100%;min-height:240px;background:#000;overflow:hidden}
.eye video,.eye canvas.still{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
.eye .ov{position:absolute;inset:0;pointer-events:none}
.eye .ret{position:absolute;inset:12%;border:1px solid color-mix(in srgb,var(--c) 50%,transparent);box-shadow:0 0 30px color-mix(in srgb,var(--c) 25%,transparent) inset}
.eye .ret:before,.eye .ret:after{content:'';position:absolute;width:26px;height:26px;border:3px solid var(--c)}
.eye .ret:before{left:-3px;top:-3px;border-right:0;border-bottom:0}.eye .ret:after{right:-3px;bottom:-3px;border-left:0;border-top:0}
.eye .scan{position:absolute;left:0;right:0;height:3px;background:linear-gradient(90deg,transparent,var(--c),transparent);box-shadow:0 0 18px var(--c);animation:eyescan 1.6s ease-in-out infinite alternate}
@keyframes eyescan{from{top:8%}to{top:92%}}
.eye .bx{position:absolute;border:2px solid var(--c);box-shadow:0 0 14px var(--c);animation:bxin .5s cubic-bezier(.2,1.4,.4,1) both}
.eye .bx b{position:absolute;left:-2px;bottom:100%;margin-bottom:3px;white-space:nowrap;background:rgba(2,14,24,.88);border:1px solid var(--c);padding:2px 7px;font:600 11px Orbitron,sans-serif;letter-spacing:.06em;color:var(--c2,#fff)}
.eye .bx small{display:block;font:12px system-ui;letter-spacing:0;opacity:.85;max-width:240px;white-space:normal}
@keyframes bxin{from{opacity:0;transform:scale(1.6)}to{opacity:1;transform:none}}
.eye .wd{position:absolute;background:color-mix(in srgb,var(--c) 35%,transparent);outline:1px solid var(--c);animation:bxin .35s both}
.eye .bar{position:absolute;left:0;right:0;bottom:0;display:flex;gap:6px;flex-wrap:wrap;padding:8px;background:linear-gradient(transparent,rgba(0,0,0,.85));pointer-events:auto}
.eye .bar button{background:rgba(2,14,24,.8);border:1px solid var(--c);color:var(--c);font:600 11px Orbitron,sans-serif;padding:6px 10px;cursor:pointer}
.eye .cap{position:absolute;left:10px;right:10px;top:10px;background:rgba(2,14,24,.85);border-left:3px solid var(--c);padding:8px 10px;font-size:14px;animation:in .4s both}
.eye .tag{position:absolute;right:10px;top:10px;font:600 10px Orbitron,sans-serif;letter-spacing:.15em;color:var(--c);animation:blink 1s steps(2) infinite}
@keyframes blink{50%{opacity:.2}}`;
  document.head.append(css);

  /* ---- camera panel shared by all three skills ---- */
  let facing = 'environment';
  async function cameraPanel(title, kind) {
    const body = holo(title, `<div class="eye"><video playsinline muted autoplay></video><div class="ov"><div class="ret"></div><div class="scan"></div></div><span class="tag">● LIVE</span><div class="bar"></div></div>`, kind);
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
    btn('FLIP', async () => { facing = facing === 'environment' ? 'user' : 'environment'; await start() });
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
    cam.eye.querySelector('.tag').textContent = '■ ANALYSED'; cam.ov.querySelector('.ret')?.remove();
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
  }
  function track(eye, w, h) {
    eye.dataset.iw = w; eye.dataset.ih = h;
    if (!eye._ro) { eye._ro = new ResizeObserver(() => eye.querySelectorAll('[data-f]').forEach(d => place(eye, d))); eye._ro.observe(eye) }
  }
  const clearMarks = ov => ov.querySelectorAll('.bx,.wd,.cap').forEach(n => n.remove());
  const camErr = e => say(/Permission|NotAllowed/i.test(e.name + e.message) ? 'I need permission to use the camera.' : 'I could not open a camera: ' + e.message);

  /* ---- 1. What am I looking at ---- */
  async function look(question) {
    let cam;
    try { cam = await cameraPanel('VISUAL ANALYSIS', 'vision') } catch (e) { return camErr(e) }
    const go = async () => {
      clearMarks(cam.ov); cam.eye.querySelector('canvas.still')?.remove(); cam.eye.querySelector('.tag').textContent = '● LIVE';
      cam.ov.querySelector('.scan').style.display = '';
      await new Promise(r => setTimeout(r, 700)); // let exposure settle
      const c = frame(cam.video); freeze(cam, c);
      J.setStatus('ANALYSING'); J.setMode('think');
      let r;
      try { r = await api('lab/vision', { image: c.toDataURL('image/jpeg', .75), question: question || 'What am I looking at?' }) }
      catch (e) { cam.ov.querySelector('.scan').style.display = 'none'; return say(/401|token/i.test(e.message) ? 'Vision runs on the Jarvis server. Paste the server token in settings first.' : 'Vision failed: ' + e.message) }
      cam.ov.querySelector('.scan').style.display = 'none';
      track(cam.eye, c.width, c.height);
      r.objects.forEach((o, i) => { if (o.box) mark(cam.eye, 'bx', o.box, `<b>${esc(o.label.toUpperCase())}${o.detail ? `<small>${esc(o.detail)}</small>` : ''}</b>`, i * .15) });
      const cap = document.createElement('div'); cap.className = 'cap'; cap.textContent = r.answer; cam.ov.append(cap);
      cam.stop();
      return say(r.answer || 'I could not make that out.');
    };
    cam.btn('LOOK AGAIN', async () => { await cam.start(); go() });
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
    const cap = document.createElement('div'); cap.className = 'cap';
    cap.style.cssText = 'max-height:45%;overflow:auto;white-space:pre-wrap;pointer-events:auto;font-size:13px';
    cap.textContent = text; eye.querySelector('.ov').append(cap);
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
    cam.btn('READ AGAIN', async () => { await cam.start(); go() });
    cam.btn('COPY', () => navigator.clipboard?.writeText(last).then(() => say('Copied.', { silent: true })));
    cam.btn('SAVE TO KNOWLEDGE', async () => {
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
        mark(cam.eye, 'bx', [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)], `<b>${esc(c.format.replace(/_/g, ' ').toUpperCase())}</b>`);
        const f = frame(cam.video); freeze(cam, f); cam.stop(); cam.ov.querySelector('.scan').style.display = 'none';
        J.sfx?.open?.();
        const v = c.rawValue, isUrl = /^https?:\/\//i.test(v);
        const cap = document.createElement('div'); cap.className = 'cap'; cap.style.pointerEvents = 'auto';
        cap.innerHTML = `<b style="font:600 11px Orbitron;color:var(--c)">DECODED</b><br>${esc(v)}`; cam.ov.append(cap);
        if (isUrl) cam.btn('OPEN LINK', () => J.browse ? J.browse(v) : window.open(v, '_blank', 'noopener'));
        cam.btn('COPY', () => navigator.clipboard?.writeText(v));
        cam.btn('SCAN ANOTHER', () => { J.closeHolo('scan'); scanCode() });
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
    const body = holo('OPTICAL READER · ' + f.name.toUpperCase(), `<div class="eye"><div class="ov"><div class="scan"></div></div><span class="tag">■ FILE</span><div class="bar"></div></div>`, 'ocr');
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
