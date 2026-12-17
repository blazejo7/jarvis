// Phrases abroad: "how do I say no spice in Thai", "what's 'how much' in Thai", "translate 'can I have the bill'
// for the waiter". The brain writes the translation itself in the tool input (no extra model call); the panel
// shows the native script huge, speaks it in a native voice, and has a big "show the waiter" mode.
import { registerTools } from '../tools.js';
import { localeOf } from './money.js';

const LANGS = { thai: 'th-TH', english: 'en-GB', polish: 'pl-PL', french: 'fr-FR', german: 'de-DE', spanish: 'es-ES', italian: 'it-IT', portuguese: 'pt-PT', dutch: 'nl-NL',
  greek: 'el-GR', turkish: 'tr-TR', japanese: 'ja-JP', korean: 'ko-KR', chinese: 'zh-CN', mandarin: 'zh-CN', 'mandarin chinese': 'zh-CN', cantonese: 'zh-HK', vietnamese: 'vi-VN',
  khmer: 'km-KH', lao: 'lo-LA', malay: 'ms-MY', indonesian: 'id-ID', filipino: 'fil-PH', tagalog: 'fil-PH', hindi: 'hi-IN', arabic: 'ar-AE', russian: 'ru-RU', ukrainian: 'uk-UA', czech: 'cs-CZ', swedish: 'sv-SE' };
const s = (v, n = 300) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const cap = t => t.charAt(0).toUpperCase() + t.slice(1);

export function langOf(target, ctx) {
  const t = s(target, 40).toLowerCase();
  if (!t) { const l = localeOf(ctx); return l.lang.startsWith('en') ? { name: 'Thai', code: 'th-TH' } : { name: l.langName, code: l.lang } }
  if (LANGS[t]) return { name: cap(t), code: LANGS[t] };
  if (/^[a-z]{2,3}(-[a-z]{2})?$/i.test(t)) { const hit = Object.entries(LANGS).find(([, c]) => c.toLowerCase().startsWith(t)); return { name: hit ? cap(hit[0]) : t, code: hit ? hit[1] : t } }
  return { name: cap(t), code: '' };
}

export function phraseSpec(input = {}, ctx) {
  const lang = langOf(input.target_lang, ctx);
  return {
    type: 'phrase', id: 'phrase', kind: 'phrase', title: `${lang.name} · ${s(input.text_en, 60)}`,
    text_en: s(input.text_en), lang: lang.name, code: lang.code, translation: s(input.translation), romanised: s(input.romanised),
    polite_note: s(input.polite_note), literal: s(input.literal),
    alternatives: (Array.isArray(input.alternatives) ? input.alternatives : []).slice(0, 4).map(a => ({ translation: s(a?.translation), romanised: s(a?.romanised), when: s(a?.when, 120) })).filter(a => a.translation),
  };
}

registerTools([{
  name: 'show_translation',
  description: 'Translate a phrase for him to say or show someone ("how do I say no spice in Thai", "what\'s how much in Thai", "translate can I have the bill"): shows it big and speaks it natively. You write the translation. target_lang defaults to the local language where he is.',
  input_schema: {
    type: 'object', required: ['text_en', 'translation', 'romanised'],
    properties: {
      text_en: { type: 'string' }, target_lang: { type: 'string', description: 'Language name, e.g. Thai' },
      translation: { type: 'string', description: 'Native script, polite form a man would use (e.g. Thai ending khrap)' },
      romanised: { type: 'string', description: 'Easy pronunciation for an English speaker' },
      polite_note: { type: 'string' }, literal: { type: 'string' },
      alternatives: { type: 'array', items: { type: 'object', properties: { translation: { type: 'string' }, romanised: { type: 'string' }, when: { type: 'string' } }, required: ['translation'] } },
    },
  },
  async run(input, ctx) {
    const show = phraseSpec(input, ctx);
    if (!show.translation) return { error: 'No translation given.' };
    return { show: { tool: 'show_panel', input: show }, shown: true, note: `On screen, and the display says it aloud in ${show.lang}. Just add the romanised version and any tip in one short sentence.` };
  },
}]);
