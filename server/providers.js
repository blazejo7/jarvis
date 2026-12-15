// AI providers.
// - Claude is the senior brain (Anthropic SDK, in brain.js).
// - FREE models answer the quick, everyday stuff: Groq, NVIDIA Nemotron, OpenRouter ":free",
//   and a local Ollama as a last resort. Each joins automatically when its key is set,
//   tried in that order (fastest first), falling over to the next on any error.
// - Paid "second opinion" AIs (ChatGPT, Gemini, Grok) join the council.
// Model names are env-configurable because free tiers change often; when not set,
// the server asks each provider which models it has and picks the best match.
import { redact } from './safety.js';

export const FREE = {
  groq: {
    label: 'Groq', key: 'GROQ_API_KEY', base: 'https://api.groq.com/openai/v1', modelEnv: 'GROQ_MODEL',
    prefer: ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile', 'moonshotai/kimi-k2-instruct', 'qwen/qwen3-32b', 'meta-llama/llama-4-scout-17b-16e-instruct'],
  },
  nvidia: {
    label: 'NVIDIA Nemotron', key: 'NVIDIA_API_KEY', base: 'https://integrate.api.nvidia.com/v1', modelEnv: 'NVIDIA_MODEL',
    prefer: ['nvidia/nemotron-3-super-120b-a12b', 'nvidia/nemotron-3-nano-30b-a3b', 'nvidia/llama-3.3-nemotron-super-49b-v1.5', 'nvidia/nemotron-3-ultra-550b-a55b'],
  },
  openrouter: {
    label: 'OpenRouter', key: 'OPENROUTER_API_KEY', base: 'https://openrouter.ai/api/v1', modelEnv: 'OPENROUTER_MODEL',
    prefer: ['openrouter/free'], // OpenRouter's own router: picks a free model that supports tools
  },
  ollama: {
    label: 'Ollama (local)', key: 'OLLAMA_URL', base: null, modelEnv: 'OLLAMA_MODEL', prefer: ['qwen3.5:2b'], noKey: true,
  },
};

const chosen = {}; // provider -> model id, filled by discover()
const baseOf = name => FREE[name].base || (process.env.OLLAMA_URL || '').replace(/\/$/, '') + '/v1';
export const modelOf = name => process.env[FREE[name].modelEnv] || chosen[name] || FREE[name].prefer[0];

export function freeProviders() {
  const order = (process.env.FREE_ORDER || 'groq,nvidia,openrouter,ollama').split(',').map(s => s.trim());
  return order.filter(n => FREE[n] && process.env[FREE[n].key]);
}

// Ask each provider which models exist and pick the first preferred one that does.
export async function discover() {
  await Promise.all(freeProviders().map(async name => {
    const p = FREE[name];
    if (process.env[p.modelEnv]) return;
    try {
      const r = await fetch(baseOf(name) + '/models', { headers: p.noKey ? {} : { authorization: `Bearer ${process.env[p.key]}` }, signal: AbortSignal.timeout(8000) });
      if (!r.ok) return;
      const ids = new Set(((await r.json()).data || []).map(m => m.id));
      const hit = p.prefer.find(m => ids.has(m));
      if (hit) chosen[name] = hit;
      else if (name === 'ollama' && ids.size) chosen[name] = [...ids][0];
    } catch {}
  }));
  return Object.fromEntries(freeProviders().map(n => [n, modelOf(n)]));
}

// Anthropic tool definitions -> OpenAI function tools.
export const toOpenAITools = tools => tools.map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.input_schema } }));

// Some free models write tool calls as text: <function=name><parameter=x>v</parameter></function>
// (idea from OpenUltron). Turn those into real calls.
export function textToolCalls(content) {
  const calls = [];
  for (const m of String(content || '').matchAll(/<function=([\w.-]+)>([\s\S]*?)<\/function>/g)) {
    const args = {};
    for (const p of m[2].matchAll(/<parameter=([\w.-]+)>([\s\S]*?)<\/parameter>/g)) args[p[1]] = p[2].trim();
    calls.push({ id: 'txt' + calls.length, type: 'function', function: { name: m[1], arguments: JSON.stringify(args) } });
  }
  return calls;
}

/**
 * Stream one chat completion from one free provider (OpenAI-compatible).
 * Every message is redacted first. Calls onText(delta) as text arrives.
 * Returns { content, tool_calls }.
 */
export async function streamFree(name, { messages, tools, maxTokens = 700, onText = () => {}, signal }) {
  const p = FREE[name];
  const body = {
    model: modelOf(name), stream: true, max_tokens: maxTokens, temperature: 0.4,
    messages: messages.map(m => ({ ...m, content: typeof m.content === 'string' ? redact(m.content) : m.content })),
  };
  if (tools?.length) body.tools = toOpenAITools(tools);
  const r = await fetch(baseOf(name) + '/chat/completions', {
    method: 'POST', signal,
    headers: { 'content-type': 'application/json', ...(p.noKey ? {} : { authorization: `Bearer ${process.env[p.key]}` }), ...(name === 'openrouter' ? { 'x-title': 'Jarvis' } : {}) },
    body: JSON.stringify(body),
  });
  if (!r.ok || !r.body) throw new Error(`${name} HTTP ${r.status}`);
  const reader = r.body.getReader(), dec = new TextDecoder();
  let buf = '', content = '', hidden = false;
  const calls = {};
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') continue;
      let j; try { j = JSON.parse(data) } catch { continue }
      if (j.error) throw new Error(`${name}: ${j.error.message || 'error'}`);
      const d = j.choices?.[0]?.delta || {};
      if (d.content) {
        content += d.content;
        if (!hidden && /<(tool_call|function=)/.test(content)) hidden = true; // a text tool call: don't speak it
        if (!hidden) onText(d.content);
      }
      for (const tc of d.tool_calls || []) {
        const s = calls[tc.index ?? Object.keys(calls).length] ||= { id: '', type: 'function', function: { name: '', arguments: '' } };
        if (tc.id) s.id = tc.id;
        if (tc.function?.name) s.function.name ||= tc.function.name;
        if (tc.function?.arguments) s.function.arguments += tc.function.arguments;
      }
    }
  }
  let tool_calls = Object.keys(calls).sort((a, b) => a - b).map(k => calls[k]);
  if (!tool_calls.length) tool_calls = textToolCalls(content);
  if (tool_calls.length) content = content.replace(/<tool_call>[\s\S]*?(<\/tool_call>|$)|<function=[\s\S]*?(<\/function>|$)/g, '').trim();
  return { content, tool_calls };
}

// --- Second-opinion council (paid keys, optional) ---------------------------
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
    method: 'POST', signal,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env[p.key]}` },
    body: JSON.stringify({ model: p.model, messages: [{ role: 'system', content: 'Answer in at most 4 sentences.' }, { role: 'user', content: question }] }),
  });
  if (!r.ok) throw new Error(`${name} HTTP ${r.status}`);
  const j = await r.json();
  return j.choices?.[0]?.message?.content?.trim() || '';
}

// Ask every other AI at once (12s cap each), free models included; the caller merges.
export async function council(question) {
  const others = available().filter(n => n !== 'claude');
  const free = freeProviders().filter(n => n !== 'ollama');
  const jobs = [
    ...others.map(name => ac => askCompat(name, question, ac.signal).then(answer => ({ name, answer }))),
    ...free.map(name => ac => streamFree(name, { messages: [{ role: 'system', content: 'Answer in at most 4 sentences.' }, { role: 'user', content: question }], signal: ac.signal }).then(r => ({ name: FREE[name].label, answer: r.content }))),
  ];
  const results = await Promise.all(jobs.map(async job => {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), 12000);
    try { return await job(ac) } catch (e) { return { error: String(e.message || e) } } finally { clearTimeout(t) }
  }));
  return { asked: [...others, ...free], results };
}
