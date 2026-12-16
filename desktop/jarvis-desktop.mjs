#!/usr/bin/env node
// Jarvis desktop agent (command-line version): lets Jarvis control this computer (open sites
// and apps, volume, media keys, lock, notifications, and, after you say yes, sleep/restart/shutdown).
// It dials OUT to your Jarvis server, so no ports are opened on this machine, and it only
// knows a fixed list of actions (see app/agent.mjs): Jarvis cannot run arbitrary commands here.
//
//   node jarvis-desktop.mjs https://your-jarvis.up.railway.app YOUR_JARVIS_TOKEN
//
// (or set JARVIS_URL and JARVIS_TOKEN). Needs Node 20+. No npm install.
// Optional: jarvis-apps.json next to this file maps names to commands, e.g.
//   { "spotify": "C:/Users/me/AppData/Roaming/Spotify/Spotify.exe", "code": "code" }
// The desktop app (desktop/app) has this agent built in: you only need this file without the app.
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runAgent, loadApps } from './app/agent.mjs';

const URL_ = (process.argv[2] || process.env.JARVIS_URL || '').replace(/\/$/, '');
const TOKEN = process.argv[3] || process.env.JARVIS_TOKEN || '';
if (!URL_ || !TOKEN) { console.error('Usage: node jarvis-desktop.mjs <JARVIS_URL> <JARVIS_TOKEN>'); process.exit(1) }

loadApps(path.join(path.dirname(fileURLToPath(import.meta.url)), 'jarvis-apps.json'));
console.log(`Jarvis desktop agent: connecting to ${URL_} as ${os.hostname()} (${process.platform}). Ctrl+C to stop.`);
const r = await runAgent({ url: URL_, token: TOKEN });
if (r === 'bad-token') { console.error('Wrong JARVIS_TOKEN.'); process.exit(1) }
