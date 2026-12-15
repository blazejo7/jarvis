// Expert skills and the skill forge on the server: the key stays here, and skills you make
// are shared by all your devices.
import Anthropic from '@anthropic-ai/sdk';
import fs from 'node:fs';
import path from 'node:path';

const client = new Anthropic();
const EXPERT_MODEL = process.env.EXPERT_MODEL || 'claude-opus-5-5';
const FILE = path.join(process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || './data', 'custom-skills.json');
const read = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')) } catch { return [] } };
const write = list => { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(list, null, 1)) };

export function mountExperts(app, auth) {
  // Streams {type:'text', text} deltas, then {type:'done'}.
  app.post('/api/expert', auth, async (req, res) => {
    const { system, input } = req.body || {};
    if (typeof system !== 'string' || typeof input !== 'string' || !input.trim()) return res.status(400).json({ error: 'system and input required' });
    res.set({ 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
    res.flushHeaders();
    const send = o => res.write(`data: ${JSON.stringify(o)}\n\n`);
    try {
      const stream = client.beta.messages.stream({
        model: EXPERT_MODEL,
        max_tokens: 32000,
        output_config: { effort: process.env.EXPERT_EFFORT || 'medium' },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system: system.slice(0, 20000),
        messages: [{ role: 'user', content: input.slice(0, 20000) }],
      });
      stream.on('text', t => send({ type: 'text', text: t }));
      const fin = await stream.finalMessage();
      if (fin.stop_reason === 'refusal') send({ type: 'error', error: 'that request was declined' });
    } catch (e) {
      console.error('expert', e);
      send({ type: 'error', error: e instanceof Anthropic.AuthenticationError ? 'the server key was rejected' : 'the expert failed, please try again' });
    }
    send({ type: 'done' });
    res.end();
  });

  app.get('/api/skills', auth, (req, res) => res.json({ skills: read() }));
  app.post('/api/skills', auth, (req, res) => {
    const s = req.body || {};
    if (!/^my_[a-z0-9_]{2,60}$/.test(String(s.id)) || typeof s.re !== 'string' || typeof s.system !== 'string') return res.status(400).json({ error: 'bad skill' });
    try { new RegExp(s.re, 'i') } catch { return res.status(400).json({ error: 'bad trigger' }) }
    const clean = { id: s.id, name: String(s.name).slice(0, 80), cat: String(s.cat || 'custom').slice(0, 30), desc: String(s.desc || '').slice(0, 300), re: s.re.slice(0, 500), examples: (s.examples || []).slice(0, 5).map(x => String(x).slice(0, 200)), kind: ['doc', 'svg', 'html', 'code'].includes(s.kind) ? s.kind : 'doc', system: s.system.slice(0, 8000), made: new Date().toISOString() };
    write([clean, ...read().filter(x => x.id !== clean.id)].slice(0, 500));
    res.json({ ok: true });
  });
  app.delete('/api/skills/:id', auth, (req, res) => { const list = read(); write(list.filter(x => x.id !== req.params.id)); res.json({ removed: list.length - read().length }) });
}
