import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { demoHome, resolve, plan, parseCommand, sceneSteps, sceneId, RISKY, summary, autoLayout } from '../../skills/home-core.mjs';
import { fromHA, act, scene, getHome } from '../home.js';

const h = demoHome();
const ids = list => list.map(x => x.id).sort();

test('phrases resolve to the right devices', () => {
  assert.deepEqual(ids(resolve(h, 'living room lights')), ['light.floor_lamp', 'light.living_ceiling']);
  assert.deepEqual(ids(resolve(h, 'the gate')), ['cover.driveway_gate']);
  assert.deepEqual(ids(resolve(h, 'front door')), ['lock.front_door']);
  assert.deepEqual(ids(resolve(h, 'heating')), ['climate.thermostat']);
  assert.deepEqual(ids(resolve(h, 'bedroom blinds')), ['cover.bedroom_blinds']);
  assert.deepEqual(ids(resolve(h, 'tv')), ['media_player.tv']);
  assert.deepEqual(ids(resolve(h, 'coffee machine')), ['switch.coffee']);
  assert.equal(resolve(h, 'all lights').length, 7);
  assert.ok(!resolve(h, 'everything').some(x => x.domain === 'lock' || x.domain === 'cover'));
  assert.deepEqual(resolve(h, 'spaceship'), []);
});

test('spoken commands parse', () => {
  assert.deepEqual(parseCommand('turn off the living room lights'), { action: 'off', target: 'living room lights' });
  assert.deepEqual(parseCommand('turn the tv on'), { action: 'on', target: 'tv' });
  assert.deepEqual(parseCommand('set the heating to 21'), { action: 'set_temp', target: 'heating', value: 21 });
  assert.deepEqual(parseCommand('dim the bedroom lights to 20%'), { action: 'dim', target: 'bedroom lights', value: 20 });
  assert.deepEqual(parseCommand('make the floor lamp purple'), { action: 'color', target: 'floor lamp', value: 'purple' });
  assert.deepEqual(parseCommand('open the gate'), { action: 'open', target: 'gate' });
  assert.deepEqual(parseCommand('unlock the front door'), { action: 'unlock', target: 'front door' });
  assert.equal(parseCommand('movie mode').scene, 'movie');
  assert.equal(parseCommand("I'm leaving").scene, 'away');
  assert.equal(parseCommand('what is the capital of france'), null);
});

test('plans map to Home Assistant services', () => {
  const lamp = h.devices.find(x => x.id === 'light.floor_lamp');
  assert.deepEqual(plan(lamp, 'dim', 40).service, ['turn_on', { brightness_pct: 40 }]);
  assert.deepEqual(plan(lamp, 'color', 'red').service, ['turn_on', { rgb_color: [255, 40, 40] }]);
  const th = h.devices.find(x => x.domain === 'climate');
  assert.deepEqual(plan(th, 'set_temp', 21.3).service, ['set_temperature', { temperature: 21.5 }]);
  const gate = h.devices.find(x => x.id === 'cover.driveway_gate');
  assert.equal(plan(gate, 'toggle').service[0], 'open_cover');
  assert.equal(plan(h.devices.find(x => x.domain === 'lock'), 'toggle').service[0], 'unlock');
  assert.equal(plan(lamp, 'lock'), null);
  assert.ok(RISKY('open', [gate]) && RISKY('unlock', []) && !RISKY('open', [h.devices.find(x => x.id === 'cover.living_blinds')]));
});

test('scenes expand to real steps', () => {
  assert.equal(sceneId('good night house'), 'goodnight');
  const steps = sceneSteps(h, 'goodnight');
  assert.ok(steps.some(([d, a]) => d.id === 'lock.front_door' && a === 'lock'));
  assert.ok(steps.some(([d, a]) => d.id === 'cover.driveway_gate' && a === 'close'));
  assert.match(summary(h), /lights? on/);
});

test('Home Assistant states become rooms and devices', () => {
  const states = [
    { entity_id: 'light.kitchen', state: 'on', attributes: { friendly_name: 'Kitchen', brightness: 128, rgb_color: [255, 0, 0] } },
    { entity_id: 'cover.gate', state: 'closed', attributes: { friendly_name: 'Gate', device_class: 'gate' } },
    { entity_id: 'sensor.cpu', state: '3', attributes: {} },
    { entity_id: 'sensor.t', state: '19', attributes: { device_class: 'temperature', unit_of_measurement: '°C' } },
    { entity_id: 'scene.relax', state: 'x', attributes: { friendly_name: 'Relax' } },
    { entity_id: 'switch.dead', state: 'unavailable', attributes: {} },
  ];
  const r = fromHA(states, [{ id: 'kitchen', name: 'Kitchen', e: ['light.kitchen', 'sensor.t'] }]);
  assert.deepEqual(r.devices.map(x => x.id), ['light.kitchen', 'cover.gate', 'sensor.t']);
  assert.equal(r.devices[0].attrs.brightness, 50);
  assert.equal(r.devices[1].room, 'other');
  assert.ok(r.devices[1].attrs.gate);
  assert.deepEqual(r.scenes, [{ id: 'scene.relax', name: 'Relax' }]);
  assert.equal(r.rooms.length, 2);
  assert.ok(r.rooms.every(x => x.w > 0 && x.h > 0));
  assert.equal(autoLayout([], []).length, 0);
});

test('demo house acts and runs scenes', async () => {
  delete process.env.HA_URL;
  let out = await act({ target: 'living room lights', action: 'off' });
  assert.equal(out.changed.length, 2);
  assert.ok((await getHome()).devices.filter(x => x.room === 'living' && x.domain === 'light').every(x => x.state === 'off'));
  out = await scene('movie');
  assert.equal(out.scene, 'Movie night');
  assert.equal((await getHome()).devices.find(x => x.id === 'media_player.tv').state, 'on');
  out = await act({ target: 'spaceship', action: 'on' });
  assert.ok(out.error);
});
