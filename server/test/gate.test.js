import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../../skills/gate/model.js';

test('parses a spoken driveway gate', () => {
  const s = G.parse('pair of 3.6m by 1.8m driveway gates with spear tops in anthracite');
  assert.equal(s.W, 3600); assert.equal(s.H, 1800); assert.equal(s.leaves, 2);
  assert.equal(s.style, 'bars'); assert.equal(s.finials, 'spear'); assert.equal(s.colour, 'anthracite');
});

test('sliding timber slatted gate with automation', () => {
  const s = G.parse('sliding gate 4 metres wide with horizontal cedar slats and automation');
  assert.equal(s.type, 'sliding'); assert.equal(s.leaves, 1); assert.equal(s.style, 'slats'); assert.equal(s.infill, 'timber'); assert.ok(s.automation);
  const b = G.build(s), q = G.quote(s, b);
  assert.ok(b.timberArea > 3); assert.ok(q.lines.some(l => l.k === 'motor'));
});

test('follow-ups change the previous design', () => {
  let s = G.parse('pair of 3.6m by 1.8m gates');
  s = G.parse('make it sliding', s); assert.equal(s.type, 'sliding'); assert.equal(s.W, 3600);
  s = G.parse('make it swing gates', s); assert.equal(s.type, 'swing'); assert.equal(s.leaves, 2);
  s = G.parse('in white with ball tops', s); assert.equal(s.colour, 'white'); assert.equal(s.finials, 'ball');
  s = G.parse('make it 4 metres wide', s); assert.equal(s.W, 4000); assert.equal(s.H, 1800);
});

test('quote adds up and is in a sensible range', () => {
  const s = G.parse('pair of 3.6 by 1.8 metre gates'), b = G.build(s), q = G.quote(s, b);
  const sum = q.lines.reduce((a, l) => a + l.v, 0);
  assert.ok(Math.abs(sum - q.net) < 0.01); assert.ok(Math.abs(q.total - q.net * 1.2) < 0.01);
  assert.ok(b.kg > 150 && b.kg < 450, `kg ${b.kg}`); assert.ok(q.total > 1500 && q.total < 6000, `total ${q.total}`);
});

test('rate overrides change the price', () => {
  const s = G.parse('3m by 1.8m gates'), b = G.build(s);
  assert.deepEqual(G.rateFromText('set labour rate to 45'), { key: 'labourPerHour', value: 45 });
  assert.ok(G.quote(s, b, { labourPerHour: 60 }).net > G.quote(s, b).net);
});

test('every style builds without NaN', () => {
  for (const t of ['garden gate 900 by 1200 arched with ball tops', '4m x 2m close boarded timber gates bow top', 'mesh security gate 1m by 2m', 'sliding 5m gate arched steel slats galvanised']) {
    const s = G.parse(t), b = G.build(s);
    for (const p of b.parts) for (const v of [...(p.p || []), ...p.s]) assert.ok(Number.isFinite(v), `${t}: ${p.k}`);
    assert.ok(Number.isFinite(G.quote(s, b).total));
  }
});

test('"a 4 metre sliding gate" reads 4 m as the width', () => {
  const s = G.parse('design a 4 metre sliding gate with horizontal cedar slats');
  assert.equal(s.W, 4000); assert.equal(s.type, 'sliding');
});
