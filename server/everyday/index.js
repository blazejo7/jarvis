// Everyday asks (Dec 2026): the things a busy person says to an assistant all day, each a brain tool with its own
// animated hologram panel (skills/everyday/*.js). Every module registers its tools with registerTools on import;
// modules with HTTP routes export mount(app, auth).
const MODULES = ['news', 'markets', 'lists', 'spending', 'timer', 'visa', 'parcel', 'shopping', 'answer', 'translate', 'money'];

export async function mountEveryday(app, auth) {
  for (const name of MODULES) {
    try { const m = await import(`./${name}.js`); m.mount?.(app, auth) }
    catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') console.error(`[everyday] ${name}:`, e.message) }
  }
}
