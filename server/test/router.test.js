import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { route, score, learnEscalation } from '../router.js';

const both = { free: true, claude: true };
test('quick asks go to the free tier', () => {
  for (const t of ['hello', 'what is the time', 'show me a map of Tokyo', 'weather in London', 'bitcoin price', 'who is Elon Musk']) assert.equal(route(t, both).tier, 'free', t);
});
test('hard asks go to deep Claude, normal ones to Claude', () => {
  assert.equal(route('Explain step by step how I should structure my business plan, then compare the pros and cons of each option', both).tier, 'deep');
  assert.equal(route('ask Claude what it thinks', both).tier, 'deep');
  assert.equal(route('write a short email to my landlord about the broken heating', both).tier, 'claude');
  assert.ok(score('solve this integral and write python code for it') > score('hi'));
});
test('falls back to whatever brain exists', () => {
  assert.equal(route('explain quantum physics in detail', { free: true, claude: false }).tier, 'free');
  assert.equal(route('hi', { free: false, claude: true }).tier, 'claude');
});
test('learns from escalations', () => {
  const t = 'recommend a good restaurant near Sukhumvit for tonight';
  assert.equal(route(t, both).tier, 'free');
  learnEscalation(t);
  assert.equal(route('recommend a restaurant near Sukhumvit for Saturday', both).tier, 'claude');
});
