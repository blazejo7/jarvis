import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';

// The scout: Claude (faked) searches and calls picks; every pick is geocoded; the result is a places panel.
process.env.ANTHROPIC_API_KEY = 'sk-ant-test';
const asked = [];
const PICKS = { title: 'Dinner near Soho', say: 'Dishoom is the one, sir.', places: [
  { name: 'Dishoom Carnaby', tag: 'Bombay café', why: 'Famous black daal and bacon naan', address: '22 Kingly St, London', price: '££', rating: '4.7', time: '' },
  { name: 'Far Away Place', tag: 'Odd', why: 'Geocoder puts it in Australia', address: 'Somewhere', price: '', rating: '', time: '' }] };
let slowWeb = false;
globalThis.fetch = async (url, opts) => {
  const u = String(url);
  if (u.includes('api.anthropic.com')) {
    const b = JSON.parse(opts.body); asked.push(b);
    const web = b.tools.some(t => t.type === 'web_search_20260318');
    if (slowWeb && web) await new Promise(r => setTimeout(r, 300));
    return Response.json({ id: 'm', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', stop_reason: 'tool_use', usage: { input_tokens: 1, output_tokens: 1 },
      content: [{ type: 'server_tool_use', id: 's1', name: 'web_search', input: { query: 'best dinner soho' } }, { type: 'tool_use', id: 't1', name: 'picks', input: slowWeb ? { ...PICKS, title: web ? 'web' : 'quick' } : PICKS }] });
  }
  if (u.includes('photon.komoot.io/reverse')) return Response.json({ features: [{ properties: { district: 'Soho', city: 'London', countrycode: 'gb' } }] });
  if (u.includes('photon.komoot.io/api')) return Response.json({ features: [u.includes('Far%20Away') || u.includes('Somewhere') ? { geometry: { coordinates: [151.2, -33.8] }, properties: { countrycode: 'au' } } : { geometry: { coordinates: [-0.1393, 51.5126] }, properties: { countrycode: 'gb' } }] });
  throw new Error('unexpected fetch ' + u);
};
const { findPlaces } = await import('../life.js');
const { getTool } = await import('../tools.js');

test('picks are searched, mapped, measured from the user and shown as a places panel', async () => {
  const v = await findPlaces({ what: 'a good place for food', near: { lat: 51.5136, lon: -0.1365 }, tz: 'Europe/London' });
  assert.equal(v.type, 'places');
  assert.equal(v.area, 'Soho, London');
  assert.equal(v.cc, 'GB');
  assert.deepEqual(v.rides, ['uber', 'bolt']);
  assert.equal(v.places[0].n, 1);
  assert.ok(v.places[0].km < 1);
  assert.equal(v.places[1].lat, null); // geocoded to the wrong continent: card kept, pin dropped
  const req = asked.find(r => r.tools.some(t => t.type === 'web_search_20260318'));
  assert.ok(req, 'the web scout ran');
  // ...alongside a quick scout that answers from memory with a forced picks call, for speed.
  const quick = asked.find(r => r.tool_choice?.name === 'picks');
  assert.ok(quick && !quick.tools.some(t => t.type === 'web_search_20260318'));
  assert.match(req.messages[0].content, /Soho, London/);
});

test('slow web picks: the quick picks answer first, then the web picks fill the cache', async () => {
  process.env.PLACES_WEB_WAIT_MS = '50';
  slowWeb = true; const fp = findPlaces;
  const t0 = Date.now();
  const v = await fp({ what: 'noodles', near: { lat: 51.5136, lon: -0.1365 } });
  assert.equal(v.title, 'quick'); assert.ok(Date.now() - t0 < 280);
  await new Promise(r => setTimeout(r, 400));
  const again = await fp({ what: 'noodles', near: { lat: 51.5136, lon: -0.1365 } });
  assert.equal(again.title, 'web');
  slowWeb = false; delete process.env.PLACES_WEB_WAIT_MS;
});

test('the brain tool opens the panel and hands Claude the line to say', async () => {
  const out = await getTool('find_places').run({ what: 'thai takeaway', area: 'Shoreditch', mode: 'takeaway' }, { where: { tz: 'Europe/London' } });
  assert.equal(out.show.tool, 'show_panel');
  assert.equal(out.show.input.mode, 'takeaway');
  assert.ok(out.show.input.delivery.some(d => d.name === 'Deliveroo'));
  assert.equal(out.said_for_you, 'Dishoom is the one, sir.');
});
