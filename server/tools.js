// Tool registry: modules plug tools into the brain without editing brain.js.
// Shape: { name, description, input_schema, sideEffect (bool or fn(input)), run(input, ctx), preview?(input) -> {summary}, enabled?() }
// Shared interface with the "model hierarchy + approvals" work; keep names stable.
import { requestApproval } from './approvals.js';
import { logAction } from './actions.js';

const registry = new Map();
export function registerTools(list) { for (const t of list) registry.set(t.name, t) }
export const registeredTools = () => [...registry.values()].filter(t => !t.enabled || t.enabled());
export const hasTool = name => registry.has(name);

// Schemas for the model (strict mode needs additionalProperties:false everywhere, which callers supply).
export const toolSchemas = () => registeredTools().map(({ name, description, input_schema }) => ({ name, description, input_schema }));

// Runs a registered tool. Side effects never run here: they become a pending approval.
export async function runRegistered(name, input, ctx = {}) {
  const t = registry.get(name);
  if (!t) return { error: 'unknown tool' };
  const sideEffect = typeof t.sideEffect === 'function' ? t.sideEffect(input) : t.sideEffect;
  if (sideEffect) {
    const preview = t.preview ? await t.preview(input, ctx) : { summary: `${name} ${JSON.stringify(input).slice(0, 200)}` };
    return requestApproval({
      sessionId: ctx.sessionId, channel: ctx.channel, tool: name, summary: preview.summary, details: preview.details ?? input,
      run: async () => {
        const result = await t.run(input, ctx);
        logAction({ channel: ctx.channel, tool: name, args: input, result });
        return result;
      },
    });
  }
  const result = await t.run(input, ctx);
  logAction({ channel: ctx.channel, tool: name, args: input, result: { ok: !result?.error } });
  return result;
}
