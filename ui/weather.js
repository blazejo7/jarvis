/* Jarvis UI: animated weather panel. The whole panel is a live scene: rain, snow, storms with lightning,
   drifting clouds, fog, sun rays or a starry night, blown by the real wind.
   {type:'weather', place, temp, feels, humidity, wind, windDir, code (WMO), isDay, desc,
    hourly:[{t:'14:00', temp, pop, code}], daily:[{day:'Mon', max, min, code}]} */
(() => {
  const UI = window.JarvisUI; if (!UI) return;
  const { esc } = UI;
  const cat = c => c == null ? 'clear' : c === 0 ? 'clear' : c <= 2 ? 'partly' : c === 3 ? 'cloudy' : c <= 48 ? 'fog' : c <= 57 ? 'drizzle' : c <= 67 ? 'rain' : c <= 77 ? 'snow' : c <= 82 ? 'rain' : c <= 86 ? 'snow' : 'storm';
  UI.weatherCat = cat;

  // small animated icons
  const ICONS = {
    clear: '<svg viewBox="0 0 64 64" class="wi sun"><g class="rays">' + Array.from({ length: 8 }, (_, i) => `<line x1="32" y1="6" x2="32" y2="13" transform="rotate(${i * 45} 32 32)"/>`).join('') + '</g><circle cx="32" cy="32" r="12"/></svg>',
    night: '<svg viewBox="0 0 64 64" class="wi moon"><path d="M40 12a20 20 0 1 0 12 30A16 16 0 0 1 40 12z"/></svg>',
    partly: '<svg viewBox="0 0 64 64" class="wi"><g class="sun"><g class="rays">' + Array.from({ length: 8 }, (_, i) => `<line x1="24" y1="4" x2="24" y2="9" transform="rotate(${i * 45} 24 22)"/>`).join('') + '</g><circle cx="24" cy="22" r="9"/></g><path class="cl" d="M18 50h30a10 10 0 0 0 0-20 14 14 0 0 0-27 3 9 9 0 0 0-3 17z"/></svg>',
    cloudy: '<svg viewBox="0 0 64 64" class="wi"><path class="cl" d="M14 48h34a11 11 0 0 0 0-22 15 15 0 0 0-29 3 10 10 0 0 0-5 19z"/></svg>',
    fog: '<svg viewBox="0 0 64 64" class="wi fogi"><line x1="10" y1="24" x2="54" y2="24"/><line x1="6" y1="34" x2="50" y2="34"/><line x1="14" y1="44" x2="58" y2="44"/></svg>',
    drizzle: '<svg viewBox="0 0 64 64" class="wi"><path class="cl" d="M14 38h34a11 11 0 0 0 0-22 15 15 0 0 0-29 3 10 10 0 0 0-5 19z"/><g class="drops"><line x1="22" y1="44" x2="20" y2="50"/><line x1="36" y1="44" x2="34" y2="50"/></g></svg>',
    rain: '<svg viewBox="0 0 64 64" class="wi"><path class="cl" d="M14 36h34a11 11 0 0 0 0-22 15 15 0 0 0-29 3 10 10 0 0 0-5 19z"/><g class="drops"><line x1="18" y1="42" x2="14" y2="54"/><line x1="30" y1="42" x2="26" y2="54"/><line x1="42" y1="42" x2="38" y2="54"/></g></svg>',
    snow: '<svg viewBox="0 0 64 64" class="wi"><path class="cl" d="M14 36h34a11 11 0 0 0 0-22 15 15 0 0 0-29 3 10 10 0 0 0-5 19z"/><g class="flakes"><circle cx="20" cy="46" r="2.4"/><circle cx="32" cy="52" r="2.4"/><circle cx="44" cy="46" r="2.4"/></g></svg>',
    storm: '<svg viewBox="0 0 64 64" class="wi"><path class="cl" d="M14 36h34a11 11 0 0 0 0-22 15 15 0 0 0-29 3 10 10 0 0 0-5 19z"/><path class="bolt" d="M32 38l-6 12h6l-4 10 12-15h-6l4-7z"/></svg>',
  };
  const icon = (c, day = true) => { const k = cat(c); return k === 'clear' && !day ? ICONS.night : ICONS[k] };
  UI.weatherIcon = icon;

  function scene(cv, d) {
    const cx = cv.getContext('2d'); let W = 0, H = 0, raf = 0, alive = true, flash = 0, bolt = null;
    const k = cat(d.code), day = d.isDay !== false && d.isDay !== 0;
    const wind = Math.max(0, +d.wind || 0), dir = (+d.windDir || 270) * Math.PI / 180;
    const wx = -Math.sin(dir) * Math.min(1, wind / 40) * 3; // horizontal drift
    const rainN = { drizzle: 90, rain: 260, storm: 380 }[k] || 0, snowN = k === 'snow' ? 180 : 0;
    const cloudN = { clear: 0, partly: 3, cloudy: 7, fog: 4, drizzle: 6, rain: 8, snow: 7, storm: 9 }[k];
    const R = Math.random;
    let drops = [], flakes = [], clouds = [], stars = [];
    const resize = () => {
      const dpr = Math.min(1.5, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; if (!W || !H) return;
      cv.width = W * dpr; cv.height = H * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drops = Array.from({ length: Math.round(rainN * W * H / 6e5) + (rainN ? 20 : 0) }, () => ({ x: R() * W, y: R() * H, l: 10 + R() * 16, v: 11 + R() * 9, z: .4 + R() * .6 }));
      flakes = Array.from({ length: Math.round(snowN * W * H / 6e5) + (snowN ? 20 : 0) }, () => ({ x: R() * W, y: R() * H, r: 1 + R() * 2.6, v: .5 + R() * 1.1, p: R() * 6 }));
      clouds = Array.from({ length: cloudN }, (_, i) => ({ x: R() * W * 1.2 - W * .1, y: H * (.05 + R() * (k === 'fog' ? .8 : .35)), s: (k === 'fog' ? 1.4 : .7) + R() * .8, v: .15 + R() * .25 + wind / 120 }));
      stars = day ? [] : Array.from({ length: 90 }, () => ({ x: R() * W, y: R() * H * .7, r: R() * 1.3, p: R() * 6 }));
    };
    const ro = new ResizeObserver(resize); ro.observe(cv); resize();
    const col = () => getComputedStyle(document.documentElement).getPropertyValue('--c-rgb').trim() || '79,216,255';
    let c = col(); const onTheme = () => { c = col() }; addEventListener('jarvis:theme', onTheme);
    const sky = () => {
      const g = cx.createLinearGradient(0, 0, 0, H);
      const top = { clear: day ? `rgba(${c},.28)` : 'rgba(10,20,60,.55)', storm: 'rgba(30,30,50,.7)', rain: 'rgba(30,45,70,.55)', snow: 'rgba(150,170,200,.25)', fog: 'rgba(120,130,140,.3)' }[k] || (day ? `rgba(${c},.18)` : 'rgba(10,15,40,.5)');
      g.addColorStop(0, top); g.addColorStop(1, 'rgba(2,10,18,0)'); return g;
    };
    function cloud(x, y, s, a) {
      cx.save(); cx.translate(x, y); cx.scale(s, s);
      const shade = k === 'storm' ? '70,75,95' : k === 'rain' ? '120,135,160' : day ? '225,235,245' : '120,130,160';
      for (const [dx, dy, r] of [[0, 0, 46], [40, -18, 40], [80, 0, 42], [38, 14, 44]]) { const g = cx.createRadialGradient(dx, dy, 0, dx, dy, r); g.addColorStop(0, `rgba(${shade},${a})`); g.addColorStop(1, `rgba(${shade},0)`); cx.fillStyle = g; cx.beginPath(); cx.arc(dx, dy, r, 0, 7); cx.fill() }
      cx.restore();
    }
    function frame(now) {
      if (!alive) return; raf = requestAnimationFrame(frame);
      if (!W || !H || document.hidden || !cv.offsetParent) return;
      const t = now / 1000; cx.clearRect(0, 0, W, H); cx.fillStyle = sky(); cx.fillRect(0, 0, W, H);
      // sun or moon + stars
      if (k === 'clear' || k === 'partly') {
        const sx = W * .82, sy = H * .2, sr = Math.min(W, H) * .09;
        if (day) {
          cx.save(); cx.translate(sx, sy); cx.rotate(t * .08);
          for (let i = 0; i < 14; i++) { cx.rotate(Math.PI / 7); const g = cx.createLinearGradient(0, 0, sr * 5, 0); g.addColorStop(0, 'rgba(255,220,140,.25)'); g.addColorStop(1, 'rgba(255,220,140,0)'); cx.fillStyle = g; cx.beginPath(); cx.moveTo(0, 0); cx.lineTo(sr * 5, -sr * .25); cx.lineTo(sr * 5, sr * .25); cx.fill() }
          cx.restore();
          const g = cx.createRadialGradient(sx, sy, 0, sx, sy, sr * 2.4); g.addColorStop(0, 'rgba(255,250,220,1)'); g.addColorStop(.35, 'rgba(255,200,90,.9)'); g.addColorStop(1, 'rgba(255,170,60,0)'); cx.fillStyle = g; cx.beginPath(); cx.arc(sx, sy, sr * 2.4 * (1 + Math.sin(t * 1.3) * .03), 0, 7); cx.fill();
        } else {
          for (const s of stars) { cx.fillStyle = `rgba(255,255,255,${.3 + .5 * Math.abs(Math.sin(t * 1.5 + s.p))})`; cx.fillRect(s.x, s.y, s.r + .4, s.r + .4) }
          const g = cx.createRadialGradient(sx, sy, sr * .6, sx, sy, sr * 2.2); g.addColorStop(0, 'rgba(230,240,255,.95)'); g.addColorStop(.45, 'rgba(180,200,255,.25)'); g.addColorStop(1, 'rgba(180,200,255,0)'); cx.fillStyle = g; cx.beginPath(); cx.arc(sx, sy, sr * 2.2, 0, 7); cx.fill();
        }
      }
      // clouds drift with the wind
      for (const cl of clouds) { cl.x += cl.v * (wx >= 0 ? 1 : -1) * .6; if (cl.x > W + 150) cl.x = -200; if (cl.x < -220) cl.x = W + 120; cloud(cl.x, cl.y, cl.s, k === 'fog' ? .22 : .5) }
      if (k === 'fog') for (let i = 0; i < 4; i++) { const y = H * (.3 + i * .18) + Math.sin(t * .4 + i) * 8; const g = cx.createLinearGradient(0, y - 30, 0, y + 30); g.addColorStop(0, 'rgba(200,210,220,0)'); g.addColorStop(.5, 'rgba(200,210,220,.13)'); g.addColorStop(1, 'rgba(200,210,220,0)'); cx.fillStyle = g; cx.fillRect(0, y - 30, W, 60) }
      // rain
      if (drops.length) {
        cx.strokeStyle = `rgba(${k === 'storm' ? '200,215,255' : '170,210,255'},.55)`; cx.lineWidth = 1.2; cx.beginPath();
        for (const p of drops) { p.y += p.v * p.z; p.x += wx * p.z; if (p.y > H) { p.y = -p.l; p.x = R() * W } if (p.x > W) p.x -= W; if (p.x < 0) p.x += W; cx.moveTo(p.x, p.y); cx.lineTo(p.x + wx * 2 * p.z, p.y + p.l * p.z) }
        cx.stroke();
      }
      // snow
      if (flakes.length) { cx.fillStyle = 'rgba(255,255,255,.85)'; for (const f of flakes) { f.y += f.v; f.x += Math.sin(t + f.p) * .5 + wx * .3; if (f.y > H) { f.y = -5; f.x = R() * W } if (f.x > W) f.x -= W; if (f.x < 0) f.x += W; cx.beginPath(); cx.arc(f.x, f.y, f.r, 0, 7); cx.fill() } }
      // lightning
      if (k === 'storm') {
        if (flash <= 0 && R() < .006) { flash = 1; let x = W * (.2 + R() * .6), y = 0; bolt = [[x, y]]; while (y < H * .75) { y += 18 + R() * 26; x += (R() - .5) * 40; bolt.push([x, y]) } }
        if (flash > 0) {
          cx.fillStyle = `rgba(220,230,255,${flash * .35})`; cx.fillRect(0, 0, W, H);
          if (bolt) { cx.strokeStyle = `rgba(255,255,255,${flash})`; cx.lineWidth = 2.5; cx.shadowBlur = 18; cx.shadowColor = '#cfe0ff'; cx.beginPath(); bolt.forEach(([x, y], i) => i ? cx.lineTo(x, y) : cx.moveTo(x, y)); cx.stroke(); cx.shadowBlur = 0 }
          flash -= .06;
        }
      }
    }
    raf = requestAnimationFrame(frame);
    return () => { alive = false; cancelAnimationFrame(raf); ro.disconnect(); removeEventListener('jarvis:theme', onTheme) };
  }

  UI.registerPanel('weather', (b, d, h) => {
    const day = d.isDay !== false && d.isDay !== 0;
    const hr = (d.hourly || []).slice(0, 24);
    let curve = '';
    if (hr.length > 1) {
      const ts = hr.map(x => +x.temp), mn = Math.min(...ts), mx = Math.max(...ts), sp = mx - mn || 1;
      const pts = ts.map((v, i) => [i / (ts.length - 1) * 100, 34 - (v - mn) / sp * 26]);
      const path = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(2) + ',' + p[1].toFixed(2)).join('');
      curve = `<div class="wx-curve"><svg viewBox="0 0 100 44" preserveAspectRatio="none">
        ${hr.map((x, i) => x.pop ? `<rect x="${(i / (hr.length - 1) * 100 - .9).toFixed(2)}" y="${44 - x.pop / 100 * 12}" width="1.8" height="${x.pop / 100 * 12}" class="pop" style="--i:${i}"/>` : '').join('')}
        <path d="${path} L100,44 L0,44Z" class="area"/><path d="${path}" class="line"/></svg>
        <div class="wx-hours">${hr.filter((_, i) => i % 3 === 0).map(x => `<span><b>${Math.round(x.temp)}°</b>${esc(x.t)}</span>`).join('')}</div></div>`;
    }
    b.innerHTML = `<div class="wxp wx-${cat(d.code)}"><canvas class="wx-sky"></canvas><div class="wx-fg">
      <div class="wx-now"><div class="wx-ic">${icon(d.code, day)}</div><div><div class="wx-t" data-t="${Math.round(+d.temp || 0)}">${Math.round(+d.temp || 0)}°</div><div class="wx-d">${esc(d.desc || '')}</div><div class="wx-p">${esc(d.place || '')}</div></div></div>
      <div class="wx-chips">${d.feels != null ? `<span>Feels <b>${Math.round(d.feels)}°</b></span>` : ''}${d.humidity != null ? `<span>Humidity <b>${Math.round(d.humidity)}%</b></span>` : ''}${d.wind != null ? `<span>Wind <b>${Math.round(d.wind)} km/h</b> <i class="wx-arrow" style="--r:${(+d.windDir || 0) + 180}deg">↑</i></span>` : ''}</div>
      ${curve}
      <div class="wx-days">${(d.daily || []).map((x, i) => `<div style="--i:${i}"><b>${esc(x.day)}</b>${icon(x.code, true)}<span>${Math.round(x.max)}° <small>${Math.round(x.min)}°</small></span></div>`).join('')}</div>
    </div></div>`;
    h.cleanup.push(scene(b.querySelector('.wx-sky'), d));
    const el = b.querySelector('.wx-t'), n = +el.dataset.t, t0 = performance.now();
    const f = now => { const k = Math.min(1, (now - t0) / 1100), e = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(n * e) + '°'; if (k < 1) requestAnimationFrame(f) }; requestAnimationFrame(f);
  });
})();
