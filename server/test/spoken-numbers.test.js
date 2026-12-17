import test from 'node:test';
import assert from 'node:assert/strict';
await import('../../skills/spoken-numbers.js');
const say = globalThis.spokenNumbers;

test('money and counts are said as words, the way a person says them', () => {
  assert.equal(say('£1075 today'), 'one thousand and seventy-five pounds today');
  assert.equal(say('Seven orders, £1,715 in total.'), 'Seven orders, one thousand seven hundred and fifteen pounds in total.');
  assert.equal(say('It costs £5.50'), 'It costs five pounds fifty');
  assert.equal(say('5000 THB'), 'five thousand baht');
  assert.equal(say('You have 64,514 unread'), 'You have sixty-four thousand five hundred and fourteen unread');
  assert.equal(say('£1 only'), 'one pound only');
});
test('years, times, refs, decimals and phone numbers are left alone', () => {
  for (const t of ['In 2026 order #1832 at 11:56', 'Call +1 217 434 3511', 'It is 29.6 degrees', 'on 17/12']) assert.equal(say(t), t);
});
