import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { addKnowledge, searchKnowledge, listKnowledge, deleteKnowledge, assertPublicUrl, htmlToText } from '../knowledge.js';

test('dump, search and delete knowledge', () => {
  const a = addKnowledge({ title: 'Bylo pricing', text: 'Bylo charges 49 pounds per month for the starter plan.\n\nEnterprise is custom.' });
  addKnowledge({ title: 'Gym', text: 'Leg day is Tuesday and Friday.' });
  const r = searchKnowledge('how much is the bylo starter plan');
  assert.equal(r[0].title, 'Bylo pricing');
  assert.match(r[0].text, /49 pounds/);
  assert.equal(listKnowledge().length, 2);
  assert.equal(deleteKnowledge(a.id), 1);
  assert.equal(searchKnowledge('bylo').length, 0);
});
test('refuses private network links', async () => {
  await assert.rejects(assertPublicUrl('http://127.0.0.1:8080/'));
  await assert.rejects(assertPublicUrl('http://192.168.1.1/'));
  await assert.rejects(assertPublicUrl('file:///etc/passwd'));
});
test('html to text', () => {
  const p = htmlToText('<html><title>Hi</title><script>x()</script><p>One</p><p>Two &amp; three</p></html>');
  assert.equal(p.title, 'Hi'); assert.match(p.text, /One\s+Two & three/); assert.doesNotMatch(p.text, /x\(\)/);
});
