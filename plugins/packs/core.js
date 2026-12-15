// Core plug-in skills: the skills catalogue, the skill forge and "surprise me".
export const category = 'core';
export const skills = [
  {
    id: 'skills_catalog', name: 'Skills catalogue', cat: 'core', pri: 10,
    desc: 'Browse and search every skill Jarvis has.',
    re: /^(?:what can you do|what (?:skills|abilities) do you have|(?:list|show)(?: me)?(?: all)?(?: your| the)? (?:skills|abilities|plugins)|skills?(?: list| catalogue| catalog)?|(?:do you have )?(?:a )?skills? (?:for|about) (.+))$/,
    examples: ['what can you do', 'show me your skills', 'skills for seo', 'list all skills'],
    async run(m, k) {
      const P = window.plugins, q = m[1] || ''; await P.meta();
      const list = q ? P.search(q) : P.all();
      const cats = {}; for (const e of P.all()) cats[e.cat] = (cats[e.cat] || 0) + 1;
      const wb = k.panel(q ? 'SKILLS · ' + q : `SKILLS · ${P.count()} LOADED`, `
        ${k.ui.h(q ? `${list.length} skills for “${q}”` : `${P.count()} skills online`, 'Tap any skill to run its example. Say “make a skill for …” to add a new one.')}
        <input type="search" placeholder="Search skills…" value="${k.esc(q)}" style="width:100%;padding:10px;background:rgba(0,0,0,.35);border:1px solid var(--c);color:#fff;font:inherit;margin-bottom:8px">
        ${q ? '' : k.ui.chips(Object.keys(cats).sort().map(c => 'skills for ' + c))}
        <div class="res-list"></div>`, 'skills');
      const box = wb.querySelector('.res-list'), inp = wb.querySelector('input');
      const draw = arr => { box.innerHTML = k.ui.list(arr.slice(0, 120).map(e => ({ title: e.name, sub: e.desc + ' · “' + e.examples[0] + '”', meta: e.expert || e.custom ? 'AI' : e.cat, run: e.examples[0] }))) };
      draw(list); inp.oninput = () => draw(inp.value.trim() ? P.search(inp.value) : P.all());
      return k.say(q ? (list.length ? `I have ${list.length} skills for ${q}. The top one is ${list[0].name}.` : `I have nothing for ${q} yet. Say: make a skill for ${q}.`) : `I have ${P.count()} skills across ${Object.keys(cats).length} categories. They're on the display.`);
    },
  },
  {
    id: 'skill_forge', name: 'Skill forge', cat: 'core', pri: 10,
    desc: 'Creates a brand-new expert skill from a description and keeps it.',
    re: /^(?:make|create|build|add|forge|learn|teach yourself)(?: me)?(?: a)?(?: new)? skill (?:for|to|that|which|about) (.+)$/,
    examples: ['make a skill for writing wedding speeches', 'create a skill to plan gym workouts', 'add a skill for naming products'],
    async run(m, k) {
      k.say('Forging a new skill. This takes a few seconds.');
      const { forge } = await import('../expert.js');
      const def = await forge(m[1]);
      k.panel('NEW SKILL · ' + def.name, `${k.ui.h(def.name, def.desc)}${k.ui.kv([['Category', def.cat], ['Output', def.kind], ['Trigger', def.examples[0]]])}${k.ui.chips(def.examples)}${k.ui.note('Saved on this device' + (localStorage.getItem('jarvis.serverToken') ? ' and on your Jarvis server, so every device has it.' : '.'))}`, 'skills');
      return k.say(`New skill online: ${def.name}. Try saying: ${def.examples[0]}.`);
    },
  },
  {
    id: 'forget_skill', name: 'Remove a made skill', cat: 'core', pri: 10,
    desc: 'Deletes a skill you made with the forge.',
    re: /^(?:delete|remove|drop|uninstall) (?:the |my )?(.+?) skill$/,
    examples: ['delete the wedding speech skill'],
    async run(m, k) {
      const q = m[1].toLowerCase(); let list = []; try { list = JSON.parse(localStorage.getItem('jarvis.pk.custom')) || [] } catch {}
      const hit = list.find(s => s.name.toLowerCase().includes(q) || s.id.includes(q.replace(/\s+/g, '_')));
      if (!hit) return k.say(`I can only remove skills you made, and none is called ${m[1]}.`);
      localStorage.setItem('jarvis.pk.custom', JSON.stringify(list.filter(s => s !== hit))); window.plugins.reload();
      const tok = localStorage.getItem('jarvis.serverToken'); if (tok) fetch('api/skills/' + encodeURIComponent(hit.id), { method: 'DELETE', headers: { authorization: 'Bearer ' + tok } }).catch(() => {});
      return k.say(`${hit.name} removed.`);
    },
  },
  {
    id: 'surprise_me', name: 'Surprise me', cat: 'core', pri: 10,
    desc: 'Runs a random skill.',
    re: /^(?:surprise me|random skill|show me something (?:cool|interesting|random)|i'?m bored)$/,
    examples: ['surprise me', "i'm bored"],
    async run(m, k) {
      await window.plugins.meta(); const pool = window.plugins.all().filter(e => !e.expert && !e.custom && e.cat !== 'core');
      const e = k.pick(pool); return k.run(e.examples[0]);
    },
  },
];
export default skills;
