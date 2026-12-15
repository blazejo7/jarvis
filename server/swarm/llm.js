// One way for every agent in the swarm to talk to any AI.
// Named providers (claude, chatgpt, gemini, grok) give the council different minds.
// Cheap sub-tasks go through the brain's tier router (askTier 'free') when it exists,
// so the free-model routing lives in one place (server/brain.js).
import Anthropic from '@anthropic-ai/sdk';

const env = process.env;
export const MODELS = {
  fast: () => env.SWARM_FAST_MODEL || env.VOICE_MODEL || 'claude-haiku-5-5',
  deep: () => env.SWARM_DEEP_MODEL || 'claude-opus-5-5',
};

const COMPAT = {
  chatgpt: { key: 'OPENAI_API_KEY', url: 'https://api.openai.com/v1/chat/completions', model: () => env.OPENAI_MODEL || 'gpt-5-mini', label: 'ChatGPT' },
  gemini: { key: 'GEMINI_API_KEY', url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', model: () => env.GEMINI_MODEL || 'gemini-2.5-flash', label: 'Gemini' },
  grok: { key: 'XAI_API_KEY', url: 'https://api.x.ai/v1/chat/completions', model: () => env.XAI_MODEL || 'grok-4-fast', label: 'Grok' },
};
export const LABELS = { claude: 'Claude', free: 'Free model', ...Object.fromEntries(Object.entries(COMPAT).map(([k, v]) => [k, v.label])) };

/** Providers with a key set, Claude first. */
export function providers() {
  const list = env.ANTHROPIC_API_KEY ? ['claude'] : [];
  for (const [name, p] of Object.entries(COMPAT)) if (env[p.key]) list.push(name);
  return list;
}

let anthropic;
const claude = () => (anthropic ||= new Anthropic());

let tierFn; // askTier from server/brain.js, if that version is deployed
async function tier() {
  if (tierFn !== undefined) return tierFn;
  try { const m = await import('../brain.js'); tierFn = typeof m.askTier === 'function' ? m.askTier : null } catch { tierFn = null }
  return tierFn;
}

function withTimeout(ms, outer) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(new Error('timed out')), ms);
  outer?.addEventListener?.('abort', () => ac.abort(outer.reason));
  return { signal: ac.signal, done: () => clearTimeout(t) };
}

function parseJson(text) {
  const s = String(text || '').trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
  try { return JSON.parse(s) } catch {}
  const m = s.match(/\{[\s\S]*\}/);
  if (m) try { return JSON.parse(m[0]) } catch {}
  return null;
}

/**
 * ask(provider, { system, prompt, schema, deep, maxTokens, timeoutMs, signal })
 * provider: 'claude' | 'chatgpt' | 'gemini' | 'grok' | 'free'
 * web: give Claude live web search (other providers ignore it)
 * Returns { text, json, provider, model, ms }. json is set when a schema was given.
 */
export async function ask(provider, { system = '', prompt, schema, deep = false, web = false, maxTokens = 1500, timeoutMs = 45000, signal } = {}) {
  const t0 = Date.now();
  const sys = schema ? `${system}\nReply with JSON only, matching this JSON schema: ${JSON.stringify(schema)}` : system;
  const out = (text, model) => ({ text: String(text || '').trim(), json: schema ? parseJson(text) : undefined, provider, model, ms: Date.now() - t0 });

  if (web && env.ANTHROPIC_API_KEY) provider = 'claude'; // only Claude has built-in web search here
  if (provider === 'free') {
    const fn = await tier();
    if (fn) return out(await fn('free', { system: sys, messages: [{ role: 'user', content: prompt }], maxTokens }), 'free-tier');
    provider = 'claude';
  }

  const to = withTimeout(timeoutMs, signal);
  try {
    if (provider === 'claude') {
      const model = deep ? MODELS.deep() : MODELS.fast();
      const messages = [{ role: 'user', content: prompt }];
      const req = {
        model, max_tokens: maxTokens, system: system || undefined,
        output_config: { effort: deep ? 'medium' : 'low', ...(schema ? { format: { type: 'json_schema', schema } } : {}) },
        ...(web ? { tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: Number(env.SWARM_WEB_SEARCHES) || 4 }] } : {}),
        messages,
      };
      let res, text = '', container;
      for (let i = 0; i < 4; i++) { // web search may pause a long turn; resume it
        res = await claude().messages.create({ ...req, ...(container ? { container } : {}) }, { signal: to.signal });
        if (res.container?.id) container = res.container.id;
        text += res.content.filter(b => b.type === 'text').map(b => b.text).join('');
        if (res.stop_reason !== 'pause_turn') break;
        messages.push({ role: 'assistant', content: res.content });
      }
      if (res.stop_reason === 'refusal') throw new Error('Claude declined');
      return out(text, model + (web ? '+web' : ''));
    }
    const p = COMPAT[provider];
    if (!p || !env[p.key]) throw new Error(`${provider} is not connected`);
    const r = await fetch(p.url, {
      method: 'POST', signal: to.signal,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${env[p.key]}` },
      body: JSON.stringify({
        model: p.model(), max_tokens: maxTokens,
        ...(schema ? { response_format: { type: 'json_object' } } : {}),
        messages: [...(sys ? [{ role: 'system', content: sys }] : []), { role: 'user', content: prompt }],
      }),
    });
    if (!r.ok) throw new Error(`${p.label} HTTP ${r.status}`);
    const j = await r.json();
    return out(j.choices?.[0]?.message?.content, p.model());
  } finally { to.done() }
}

/** Try providers in order until one answers. */
export async function askAny(order, opts) {
  let last;
  for (const p of order) { try { return await ask(p, opts) } catch (e) { last = e } }
  throw last || new Error('no AI is connected');
}

export { parseJson };
