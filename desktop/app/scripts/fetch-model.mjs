// Downloads the small offline English speech model (Vosk, Apache-2.0, ~40 MB) and repacks it as
// assets/model.tar.gz, the format vosk-browser loads. Run once before building: npm run model
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const NAME = 'vosk-model-small-en-us-0.15';
const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, '..', 'assets', 'model.tar.gz');
if (fs.existsSync(out) && fs.statSync(out).size > 30e6) { console.log('model already there:', out); process.exit(0) }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vosk-'));
const zip = path.join(tmp, 'model.zip');
console.log('downloading', NAME);
const r = await fetch(`https://alphacephei.com/vosk/models/${NAME}.zip`);
if (!r.ok) throw new Error('download failed: HTTP ' + r.status);
fs.writeFileSync(zip, Buffer.from(await r.arrayBuffer()));
// bsdtar (macOS, Windows 10+) reads zip; on Linux fall back to unzip.
try { execFileSync('tar', ['-xf', zip, '-C', tmp], { stdio: 'inherit' }) } catch { execFileSync('unzip', ['-q', zip, '-d', tmp], { stdio: 'inherit' }) }
if (!fs.existsSync(path.join(tmp, NAME, 'am'))) throw new Error('unexpected model layout');
fs.mkdirSync(path.dirname(out), { recursive: true });
execFileSync('tar', ['-czf', out, '-C', tmp, NAME], { stdio: 'inherit' });
fs.rmSync(tmp, { recursive: true, force: true });
console.log('wrote', out, (fs.statSync(out).size / 1e6).toFixed(1), 'MB');
