// PC control, through a tiny agent you run on your computer (desktop/jarvis-desktop.mjs).
// The agent dials OUT to this server (no ports opened on your PC), picks up commands,
// and only knows a fixed list of safe actions. Risky ones (shutdown, restart, sleep,
// closing apps) go through the approval gate first. Idea from OpenUltron's pc_control.
const queue = []; // commands waiting for the agent
const waiters = new Map(); // id -> resolve(result)
let lastSeen = 0, agentInfo = null, poller = null;

export const RISKY = new Set(['shutdown', 'restart', 'sleep', 'close_app']);
export const ACTIONS = ['open_url', 'open_app', 'close_app', 'volume', 'media', 'lock', 'notify', 'shutdown', 'restart', 'sleep', 'status'];
export const desktopOnline = () => Date.now() - lastSeen < 45000;
export const desktopInfo = () => (desktopOnline() ? agentInfo : null);

/** Send one command to the PC and wait for its answer (8s). */
export function sendToDesktop(action, args = {}) {
  if (!desktopOnline()) return Promise.resolve({ error: 'Your computer is not connected. Run the Jarvis desktop agent on it (see README).' });
  const id = Math.random().toString(36).slice(2);
  queue.push({ id, action, args });
  if (poller) { const p = poller; poller = null; p() }
  return new Promise(res => {
    const t = setTimeout(() => { waiters.delete(id); res({ error: 'The computer did not answer in time.' }) }, 8000);
    waiters.set(id, r => { clearTimeout(t); res(r) });
  });
}

export function mountDesktop(app, auth) {
  // Long poll: the agent waits up to 25s for the next command.
  app.post('/api/desktop/poll', auth, async (req, res) => {
    lastSeen = Date.now();
    agentInfo = { platform: String(req.body?.platform || ''), host: String(req.body?.host || '').slice(0, 60), apps: (req.body?.apps || []).slice(0, 100).map(String) };
    if (!queue.length) await new Promise(r => { if (poller) poller(); poller = r; setTimeout(r, 25000) });
    lastSeen = Date.now();
    res.json({ commands: queue.splice(0) });
  });
  app.post('/api/desktop/result', auth, (req, res) => {
    const { id, result } = req.body || {};
    waiters.get(id)?.(result ?? { ok: true });
    waiters.delete(id);
    res.json({ ok: true });
  });
}
