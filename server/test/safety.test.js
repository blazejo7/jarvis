import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { redact, persona, HIDDEN, YES, NO } from '../safety.js';

test('redacts keys, OTPs, passwords, cards and own env secrets', () => {
  process.env.DEMO_API_KEY = 'zzzz-my-own-key-value-123';
  const cases = {
    'key sk-or-v1-abcdefghijklmnopqrstuvwx end': 'sk-or',
    'nvapi-AbCdEfGhIjKlMnOpQrStUvWx12': 'nvapi',
    'groq gsk_abcdefghijklmnopqrstuvwxyz123': 'gsk_',
    'bot 1234567890:AAHabcdefghijklmnopqrstuvwxyz0123456': 'AAH',
    'Your OTP is 482913, valid 10 minutes': '482913',
    'verification code: 5521': '5521',
    'my password: hunter2!': 'hunter2',
    'card 4111 1111 1111 1111 exp': '4111',
    'env zzzz-my-own-key-value-123 here': 'zzzz',
  };
  for (const [raw, gone] of Object.entries(cases)) {
    const out = redact(raw);
    assert.ok(!out.includes(gone) && out.includes(HIDDEN), `${raw} -> ${out}`);
  }
  for (const safe of ['Meeting at 10:30 on 12 March 2026', 'Order 1234567812345678 shipped', "It's 24 degrees in Bangkok"]) assert.equal(redact(safe), safe);
});

test('persona keeps the Jarvis name', () => {
  assert.equal(persona("I'm Nemotron, a large language model trained by NVIDIA."), "I'm Jarvis, a large language model built for you.");
});

test('yes / no detection', () => {
  assert.ok(YES.test('yes please')); assert.ok(YES.test('go ahead')); assert.ok(!YES.test('yesterday was fun'));
  assert.ok(NO.test('no thanks')); assert.ok(NO.test('cancel that'));
});
