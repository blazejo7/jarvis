import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanVision, parseJSONLoose } from '../lab.js';

test('vision output is parsed, clamped and capped', () => {
  const v = cleanVision('```json\n{"answer":"A mug, sir.","objects":[{"label":"mug","detail":"blue, says GATES","box":[0.1,0.2,1.4,-1]},{"label":""},{"label":"desk","box":[1,2]}]}\n```');
  assert.equal(v.answer, 'A mug, sir.');
  assert.equal(v.objects.length, 2);
  assert.deepEqual(v.objects[0].box, [0.1, 0.2, 1, 0]);
  assert.equal(v.objects[1].box, null);
});

test('non-JSON vision output falls back to plain answer', () => {
  assert.deepEqual(cleanVision('Just a wall.'), { answer: 'Just a wall.', objects: [] });
});

test('loose JSON finds an object inside prose', () => {
  assert.deepEqual(parseJSONLoose('Sure! {"fns":["sin(x)"],"x":[-5,5]} hope that helps'), { fns: ['sin(x)'], x: [-5, 5] });
  assert.equal(parseJSONLoose('nope'), null);
});
