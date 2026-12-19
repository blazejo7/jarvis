import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { logTurn, readTurns, localDate, signalsFor, dayStats } from '../turnlog.js';
import { review, digest, parsePlan, readPlan, scrub } from '../improve.js';
import { converse } from '../brain.js';

test('signals: corrections, rephrases, errors, unsupported, slow', () => {
  assert.deepEqual(signalsFor({ user: "no that's not what I meant", said: 'Sorry.', ms: 900, firstMs: 400 }), ['correction']);
  const prev = { user: 'find me a coffee shop near the old city', at: Date.now() - 20e3 };
  assert.ok(signalsFor({ user: 'find a coffee shop near the old city please', said: 'Here.', ms: 800, firstMs: 300 }, prev).includes('rephrase'));
  assert.ok(signalsFor({ user: 'book a train', said: "I can't book trains yet.", ms: 900, firstMs: 300 }).includes('unsupported'));
  assert.ok(signalsFor({ user: 'x', said: 'My brain hit a problem.', ms: 500, firstMs: 100 }).includes('error'));
  assert.ok(signalsFor({ user: 'weather', said: 'Sunny.', ms: 16000, firstMs: 5000, tools: [{ name: 'weather', ms: 15000, error: 'timeout' }] }).join() === 'tool_error,slow_start,slow');
  assert.deepEqual(signalsFor({ user: 'what time is it', said: "It's ten past three.", ms: 700, firstMs: 300 }), []);
});

test('logTurn writes a redacted daily file, skips self-test, and a review produces a ranked plan', async () => {
  logTurn({ sessionId: 'selftest:x', user: 'ignored', said: 'x', ms: 10 });
  logTurn({ sessionId: 'web:a', user: 'show me cafes near Nimman', said: 'Here are three.', ms: 2000, firstMs: 800, tools: [{ name: 'find_places', ms: 1800 }] });
  const r = logTurn({ sessionId: 'web:a', user: "no that's not what I meant, cafes near Nimman with wifi", said: "I can't check wifi.", ms: 4000, firstMs: 4000, tools: [] });
  assert.ok(r.signals.includes('correction') && r.signals.includes('unsupported') && r.signals.includes('slow_start'));
  assert.equal(r.prevUser, 'show me cafes near Nimman');
  logTurn({ sessionId: 'web:b', user: 'my key is sk-ant-api03-ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', said: 'ok', ms: 100, firstMs: 50 });
  const day = localDate(), turns = readTurns(day);
  assert.equal(turns.length, 3);
  assert.ok(!JSON.stringify(turns).includes('ABCDEFGHIJKLMNOP'), 'secrets redacted');
  const s = dayStats(turns);
  assert.equal(s.turns, 3); assert.equal(s.flagged, 1);
  assert.match(digest(turns), /#2 .*signals: correction/);
  let asked = '';
  const plan = await review({ date: day, ask: async (sys, user) => { asked = user; return 'Sure: {"summary":"one miss","items":[{"title":"Cafe search ignores wifi; mail me at a@b.com","problem":"x","evidence":["#2"],"fix":"add amenity filter","area":"server/life.js","verify":"test","impact":4,"effort":"small","autoFix":true}]}' } });
  assert.match(asked, /cafes near Nimman with wifi/);
  assert.equal(plan.items.length, 1); assert.equal(plan.items[0].rank, 1);
  assert.ok(!plan.items[0].title.includes('a@b.com'));
  assert.equal(readPlan().date, day);
});

test('a quiet day needs no model call', async () => {
  const p = await review({ date: '2000-01-01', ask: async () => { throw new Error('should not be called') } });
  assert.equal(p.items.length, 0);
});

test('parsePlan clamps and scrubs', () => {
  const p = parsePlan('{"items":[{"title":"call +44 7700 900123","impact":9,"effort":"huge","autoFix":false}]}');
  assert.equal(p.items[0].impact, 5); assert.equal(p.items[0].effort, 'medium'); assert.equal(p.items[0].autoFix, false);
  assert.ok(!p.items[0].title.includes('7700'));
  assert.equal(scrub('see https://x.y/z'), 'see [link]');
});

test('converse logs each turn even with no brain configured', async () => {
  const before = readTurns(localDate()).length;
  await converse({ sessionId: 'web:z', text: 'hello there', channel: 'web' });
  const t = readTurns(localDate());
  assert.equal(t.length, before + 1);
  assert.equal(t.at(-1).user, 'hello there');
  assert.ok(t.at(-1).said.length > 0);
});

test('live voice transcripts are logged as turns, without the bare wake word or asks the brain already logged', async () => {
  const { logVoiceTurns } = await import('../turnlog.js');
  const before = readTurns(localDate()).length;
  logTurn({ sessionId: 'web:live1', live: true, user: 'show me the weather in Chiang Mai tomorrow', said: 'Sunny, 31.', ms: 2000, firstMs: 900 });
  const r = logVoiceTurns([
    { role: 'user', text: 'Jarvis.' },
    { role: 'user', text: 'how are you doing' }, { role: 'assistant', text: 'Good, thanks.' },
    { role: 'user', text: 'show me the weather in Chiang Mai tomorrow' }, { role: 'assistant', text: 'Sunny, 31.' },
    { role: 'user', text: "no, I said Bangkok" }, { role: 'assistant', text: "Sorry, I didn't catch that." },
  ]);
  assert.deepEqual(r.map(t => t.user), ['how are you doing', 'no, I said Bangkok']);
  assert.equal(r[0].channel, 'voice'); assert.deepEqual(r[0].signals, []);
  assert.ok(r[1].signals.includes('correction') && r[1].signals.includes('misheard'));
  assert.equal(readTurns(localDate()).length, before + 3);
  assert.deepEqual(logVoiceTurns('junk'), []);
});
