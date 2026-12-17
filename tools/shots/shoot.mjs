// Panel screenshot harness: node tools/shots/shoot.mjs [filter] [--out dir]
// Serves the repo, opens Jarvis with stubbed network calls to the server, opens each fixture panel
// and screenshots it at laptop (1440x900) and phone (390x844) sizes.
import { chromium } from 'playwright';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import url from 'node:url';
const root = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2); const oi = args.indexOf('--out');
const out = path.resolve(oi >= 0 ? args.splice(oi, 2)[1] : '/tmp/shots'); const filter = args[0] || '';
fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/json' };
const srv = http.createServer((q, r) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0])); const f = p.endsWith('/') ? p + 'index.html' : p; fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); r.end(b) }) });
await new Promise(r => srv.listen(0, r)); const base = `http://127.0.0.1:${srv.address().port}/`;
const fixtures = [];
for (const f of fs.readdirSync(path.join(root, 'tools/shots/fixtures')).filter(f => f.endsWith('.mjs')).sort()) {
  const m = await import(path.join(root, 'tools/shots/fixtures', f)); for (const fx of m.default) if (!filter || fx.name.includes(filter)) fixtures.push(fx);
}
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
const sizes = [['laptop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844, isMobile: true, deviceScaleFactor: 2, hasTouch: true }]];
for (const [tag, vp] of sizes) {
  const { width, height, ...rest } = vp;
  const ctx = await browser.newContext({ viewport: { width, height }, ...rest, geolocation: { latitude: 18.79, longitude: 98.99 }, permissions: ['geolocation'] });
  await ctx.addInitScript(() => { localStorage.setItem('jarvis.serverToken', '"t"'); localStorage.setItem('jarvis.navyDefault', 'true'); localStorage.setItem('jarvis.panelTTL', '0'); });
  await ctx.route(/\/api\//, r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await ctx.route(/\/(socket|ws)\b/, r => r.abort());
  for (const fx of fixtures) {
    const page = await ctx.newPage();
    page.on('pageerror', e => console.log(`  [${fx.name}/${tag}] pageerror: ${e.message}`));
    await page.goto(base + 'index.html?stay' + (fx.theme ? '' : ''), { waitUntil: 'domcontentloaded' });
    await page.evaluate(t => { if (t) window.JarvisUI.theme.set(t) }, fx.theme || 'navy');
    await page.waitForTimeout(800);
    await page.evaluate(() => { document.getElementById('boot')?.click(); try { speechSynthesis.cancel = () => {}; } catch {} });
    await page.waitForTimeout(900);
    try { await page.evaluate(fx.run); } catch (e) { console.log(`  [${fx.name}/${tag}] run failed: ${e.message}`) }
    await page.waitForTimeout(fx.wait || 3500);
    await page.screenshot({ path: path.join(out, `${fx.name}-${tag}.png`) });
    console.log('shot', fx.name, tag);
    await page.close();
  }
  await ctx.close();
}
await browser.close(); srv.close();
