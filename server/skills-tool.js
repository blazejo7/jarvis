// The use_skill display tool: lets the brain run any of the web app's plug-in skills
// (plugins/, about 600 of them) by phrasing a command the way the user would say it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function hints() {
  try {
    const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../plugins/catalog-meta.js');
    const src = fs.readFileSync(file, 'utf8');
    const meta = JSON.parse(src.slice(src.indexOf('{'), src.lastIndexOf('}') + 1));
    const byCat = {};
    for (const m of Object.values(meta)) (byCat[m.cat] ||= []).push(m.examples[0]);
    return Object.entries(byCat).map(([c, ex]) => `${c}: "${ex.slice(0, 4).join('", "')}"`).join('; ');
  } catch { return '' }
}

export const SKILL_TOOL = {
  name: 'use_skill',
  description: `Run one of Jarvis's ~600 plug-in skills on the display. Live data skills show rich panels (sports scores, F1, stocks and crypto, currency charts, recipes, cocktails, nutrition, space and launches, aurora, air quality, wildlife, holidays, world clocks, unit conversions, calculators, QR codes, countries, places near me, tube status, flights, games, jokes, trivia, translation, art, books, music, radio, poems). Expert skills write or design with a specialist (SEO, copywriting, emails, social posts, ads, UI and UX design, logos, sketches and drawings, diagrams, website mock-ups, prompts, business plans, quotes, code, workout and meal plans, travel itineraries). "command" is the request phrased like the user would say it, close to these examples: ${hints()}. Prefer this over answering in words when a skill fits. Say "make a skill for X" to create a new skill when nothing fits.`,
  input_schema: { type: 'object', properties: { command: { type: 'string' } }, required: ['command'], additionalProperties: false },
};
