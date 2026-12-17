import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
const { e164 } = await import('../phone.js');
test('phone numbers typed any way become E.164 for Twilio', () => {
  for (const x of ['+44 07700 900123', '07700900123', '+44(0)7700 900123', '+447700900123', '0044 7700 900123']) assert.equal(e164(x), '+447700900123');
  assert.equal(e164('+1 (217) 434-3511'), '+12174343511');
  assert.equal(e164('+66 081 234 5678'), '+66812345678');
});
