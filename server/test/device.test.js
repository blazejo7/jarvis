import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-dev-'));
process.env.JARVIS_TOKEN = 'test-token-device';
globalThis.fetch = async u => { throw new Error('no network in tests: ' + u) };

const dev = await import('../bookings/device.js');
const { answerPending, listPending } = await import('../approvals.js');
const { registerTools, runRegistered } = await import('../tools.js');
const { parseUI } = await import('../../phone-bridge/jarvis-phone.mjs');

const UI = [
  { text: 'GrabCar', desc: '', b: [0, 100, 500, 200], cx: 250, cy: 150, click: true },
  { text: 'Book GrabCar', desc: '', b: [0, 1800, 1080, 1950], cx: 540, cy: 1875, click: true },
];

test('the bridge parses Android UI dumps into tappable elements', () => {
  const xml = '<hierarchy><node text="Where to?" resource-id="com.grab:id/search" class="android.widget.EditText" clickable="true" bounds="[40,300][1040,420]" /><node text="" class="android.view.View" clickable="false" bounds="[0,0][1080,2400]" /><node text="Book GrabCar" content-desc="" clickable="true" bounds="[0,1800][1080,1950]" /></hierarchy>';
  const ui = parseUI(xml);
  assert.equal(ui.length, 2);
  assert.deepEqual([ui[0].edit, ui[0].cx, ui[0].cy], [true, 540, 360]);
  assert.equal(ui[1].text, 'Book GrabCar');
});

test('gate blocks booking taps (by element or coordinates) until approved', () => {
  const t = { approved: false };
  assert.equal(dev.gate(t, { name: 'tap', input: { element: 0 } }, UI), null);
  assert.match(dev.gate(t, { name: 'tap', input: { element: 1 } }, UI), /Blocked/);
  assert.match(dev.gate(t, { name: 'tap_xy', input: { x: 500, y: 1900 } }, UI), /Blocked/);
  assert.equal(dev.gate({ approved: true }, { name: 'tap', input: { element: 1 } }, UI), null);
});

test('full ride: drive the app, stop at the price, book only after "yes"', async () => {
  dev._test.setBridge({ seen: Date.now(), platform: 'android', model: 'Pixel' });
  registerTools(dev.DEVICE_TOOLS);
  const started = await runRegistered('phone_app_task', { app: 'grab', goal: 'Book a GrabCar to the airport', destination: '', pickup: '' }, { sessionId: 'web:s1', channel: 'web' });
  assert.equal(started.started, true);
  const t = dev._test.tasks.get(started.task_id);

  const script = [
    { name: 'tap', input: { element: 0 } },                       // choose GrabCar
    { name: 'tap', input: { element: 1 } },                       // tries to book without asking: blocked
    { name: 'ask_confirmation', input: { summary: 'GrabCar to Suvarnabhumi Airport', price: '฿420' } },
    { name: 'tap', input: { element: 1 } },                       // after approval: allowed
    { name: 'done', input: { result: 'Driver Somchai, white Toyota Altis 1กข 2345, 4 min away' } },
  ];
  dev._test.setThinker(async () => script.shift());
  const screen = { ui: UI, width: 1080, height: 2400 };

  assert.deepEqual(await dev.step(t, screen), { name: 'tap_xy', input: { x: 250, y: 150 } });
  const blocked = await dev.step(t, screen);
  assert.equal(blocked.name, 'wait');
  assert.match(t.history.at(-1), /Blocked/);

  const ask = await dev.step(t, screen);
  assert.equal(ask.name, 'wait');
  assert.equal(t.status, 'awaiting_approval');
  const p = listPending().find(x => x.tool === 'phone_app_confirm');
  assert.match(p.summary, /GrabCar to Suvarnabhumi Airport for ฿420/);
  // While waiting, the phone just waits; the model is not asked.
  assert.equal((await dev.step(t, screen)).name, 'wait');
  assert.equal(script.length, 2);

  const yes = await answerPending('web:s1', 'yes');
  assert.equal(yes.done, true);
  assert.equal(t.approved, true);
  assert.deepEqual(await dev.step(t, screen), { name: 'tap_xy', input: { x: 540, y: 1875 } });
  assert.deepEqual(await dev.step(t, screen), { name: 'stop', status: 'done' });
  assert.match(t.result, /Somchai/);
});

test('saying no cancels the approval and nothing is tapped', async () => {
  const t = dev.createTask({ app: 'uber', goal: 'Uber to Heathrow', sessionId: 'web:s2', channel: 'web' });
  dev._test.setThinker(async () => ({ name: 'ask_confirmation', input: { summary: 'UberX to Heathrow', price: '£48.20' } }));
  await dev.step(t, { ui: UI });
  const r = await answerPending('web:s2', 'no');
  assert.equal(r.cancelled, true);
  assert.equal(t.approved, false);
});

test('phone tools only appear when the phone bridge is online', () => {
  dev._test.setBridge({ seen: 0 });
  assert.equal(dev.DEVICE_TOOLS[0].enabled(), false);
});
