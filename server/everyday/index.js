// Everyday asks (Dec 2026): the things a busy person says to an assistant all day, each a brain tool with its own
// animated hologram panel (skills/everyday/*.js). Every module registers its tools with registerTools on import;
// modules with HTTP routes export mount(app, auth).
const MODULES = ['news', 'markets', 'lists', 'spending', 'timer', 'visa', 'parcel', 'shopping', 'answer', 'translate', 'money', 'dates', 'tracker', 'outdoors', 'callplan', 'cinema', 'trip'];

import { serverTools } from '../tools.js';

// A module may return its panel spec bare as `show`; the brain only opens { tool: 'show_panel', input }.
const asPanel = out => (out?.show && !out.show.tool && out.show.type ? { ...out, show: { tool: 'show_panel', input: out.show } } : out);

export async function mountEveryday(app, auth) {
  const before = new Set(serverTools().map(t => t.name));
  for (const name of MODULES) {
    try { const m = await import(`./${name}.js`); m.mount?.(app, auth) }
    catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') console.error(`[everyday] ${name}:`, e.message) }
  }
  for (const t of serverTools()) if (!before.has(t.name) && !t._everyday) { const run = t.run; t.run = async (i, c) => asPanel(await run.call(t, i, c)); t._everyday = true }
}
