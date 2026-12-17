import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.fetch = async u => { throw new Error('unexpected fetch ' + u) };
await import('../everyday/translate.js');
const { getTool } = await import('../tools.js');
const t = () => getTool('show_translation');

test('defaults to the local language where he is (Thai in Chiang Mai) and opens the phrase panel', async () => {
  const out = await t().run({ text_en: 'No spice please', translation: 'ไม่เผ็ดครับ', romanised: 'mai phet khrap', polite_note: 'khrap makes it polite',
    alternatives: [{ translation: 'เผ็ดน้อย', romanised: 'phet noi', when: 'a little spicy' }] }, { where: { tz: 'Asia/Bangkok' } });
  const s = out.show.input;
  assert.equal(s.type, 'phrase');
  assert.equal(s.lang, 'Thai');
  assert.equal(s.code, 'th-TH');
  assert.equal(s.translation, 'ไม่เผ็ดครับ');
  assert.equal(s.alternatives.length, 1);
});

test('named languages map to a speech voice code; missing translation is an error', async () => {
  const out = await t().run({ text_en: 'The bill please', target_lang: 'Japanese', translation: 'お会計お願いします', romanised: 'okaikei onegaishimasu' }, { where: { tz: 'Asia/Bangkok' } });
  assert.equal(out.show.input.code, 'ja-JP');
  assert.ok((await t().run({ text_en: 'hi', translation: '', romanised: '' })).error);
});
