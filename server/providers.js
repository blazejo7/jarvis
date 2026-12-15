// Multi-AI router. Claude is the main brain; other providers join automatically
// when their key is set. "council" asks every available AI in parallel.
// Model names are env-configurable because other providers rename models often.
const OPENAI_COMPAT = {
  chatgpt: { key: 'OPENAI_API_KEY', url: 'https://api.openai.com/v1/chat/completions', model: process.env.OPENAI_MODEL || 'gpt-5-mini' },
  gemini: { key: 'GEMINI_API_KEY', url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', model: process.env.GEMINI_MODEL || 'gemini-2.5-flash' },
  grok: { key: 'XAI_API_KEY', url: 'https://api.x.ai/v1/chat/completions', model: process.env.XAI_MODEL || 'grok-4-fast' },
};

export function available() {
  const list = process.env.ANTHROPIC_API_KEY ? ['claude'] : [];
  for (const [name, p] of Object.entries(OPENAI_COMPAT)) if (process.env[p.key]) list.push(name);
  return list;
}

async function askCompat(name, question, signal) {
  const p = OPENAI_COMPAT[name];
  const r = await fetch(p.url, {
    method: 'POST',
    signal,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env[p.key]}` },
    body: JSON.stringify({ model: p.model, messages: [{ role: 'system', content: 'Answer in at most 4 sentences.' }, { role: 'user', content: question }] }),
  });
  if (!r.ok) throw new Error(`${name} HTTP ${r.status}`);
  const j = await r.json();
  return j.choices?.[0]?.message?.content?.trim() || '';
}

// Ask every other AI at once (12s cap each); Claude then merges the answers.
export async function council(question) {
  const others = available().filter(n => n !== 'claude');
  const results = await Promise.all(others.map(async name => {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), 12000);
    try { return { name, answer: await askCompat(name, question, ac.signal) } }
    catch (e) { return { name, error: String(e.message || e) } }
    finally { clearTimeout(t) }
  }));
  return { asked: others, results };
}
