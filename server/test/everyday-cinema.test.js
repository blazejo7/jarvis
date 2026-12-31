import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';

// Cinema: Claude (faked) searches listings and calls showings; posters come from Wikipedia (fallback iTunes),
// cinemas are geocoded for a distance, and the result is a cinema panel.
process.env.ANTHROPIC_API_KEY = 'sk-ant-test';
const asked = [], hits = [];
let fail = false, empties = 0;
const SHOWINGS = { title: 'Tonight in Chiang Mai', say: 'Dune Part Three at Maya, 19:30 in English.', films: [
  { title: 'Dune: Part Three', year: '2026', rating: '8.4 IMDb', runtime: '2h 46m', genre: 'Sci-fi epic', why: 'Villeneuve closes the saga', cinema: 'Major Cineplex Maya', address: 'Maya Mall, Nimman, Chiang Mai', times: ['22:15', '13.00', '19:30', 'late'], language: 'English, Thai subs' },
  { title: 'Obscure Indie', year: '', rating: '', runtime: '', genre: 'Drama', why: 'Quiet and lovely', cinema: 'SFX Central Festival', address: 'Central Festival, Chiang Mai', times: ['20:00'], language: 'Thai dub' }] };
globalThis.fetch = async (url, opts) => {
  const u = String(url); hits.push(u);
  if (u.includes('api.anthropic.com')) {
    if (fail) return new Response(JSON.stringify({ type: 'error', error: { type: 'api_error', message: 'down' } }), { status: 500, headers: { 'content-type': 'application/json' } });
    asked.push(JSON.parse(opts.body));
    if (empties > 0) { empties--; return Response.json({ id: 'm', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', stop_reason: 'tool_use', usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'tool_use', id: 'e1', name: 'showings', input: { title: '', say: '', films: [] } }] }) }
    return Response.json({ id: 'm', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', stop_reason: 'tool_use', usage: { input_tokens: 1, output_tokens: 1 },
      content: [{ type: 'server_tool_use', id: 's1', name: 'web_search', input: { query: 'cinema chiang mai' } }, { type: 'tool_use', id: 't1', name: 'showings', input: SHOWINGS }] });
  }
  if (u.includes('wikipedia.org')) {
    if (u.includes('Dune%3A_Part_Three_(2026_film)') || u.includes('Dune:_Part_Three_(2026_film)')) return Response.json({ type: 'standard', description: '2026 film', thumbnail: { source: 'https://upload.wikimedia.org/dune.jpg' } });
    return new Response('{}', { status: 404 });
  }
  if (u.includes('itunes.apple.com')) return Response.json({ results: [{ artworkUrl100: 'https://is1.mzstatic.com/x/100x100bb.jpg' }] });
  if (u.includes('photon.komoot.io/reverse')) return Response.json({ features: [{ properties: { district: 'Nimman', city: 'Chiang Mai', countrycode: 'th' } }] });
  if (u.includes('photon.komoot.io/api')) return Response.json({ features: [{ geometry: { coordinates: [98.9675, 18.8025] }, properties: { countrycode: 'th' } }] });
  throw new Error('unexpected fetch ' + u);
};
const { cinemaTimes } = await import('../everyday/cinema.js');
const { getTool } = await import('../tools.js');

test('what\'s on: searched near him, posters found, times cleaned and sorted, distance measured', async () => {
  const out = await getTool('cinema_times').run({ day: 'tonight' }, { where: { lat: 18.796, lon: 98.968, tz: 'Asia/Bangkok', city: 'Chiang Mai' } });
  assert.equal(out.show.tool, 'show_panel');
  const v = out.show.input;
  assert.equal(v.type, 'cinema');
  assert.equal(v.area, 'Nimman, Chiang Mai');
  assert.deepEqual(v.films[0].times, ['13:00', '19:30', '22:15']);
  assert.equal(v.films[0].poster, 'https://upload.wikimedia.org/dune.jpg');
  assert.equal(v.films[1].poster, 'https://is1.mzstatic.com/x/600x600bb.jpg'); // Wikipedia had nothing: iTunes, upscaled
  assert.ok(v.films[0].km < 2);
  assert.match(out.said_for_you, /Dune/);
  assert.equal(out.films[1].n, 2);
  const req = asked.at(-1);
  assert.ok(req.tools.some(t => t.type === 'web_search_20260318'));
  assert.match(req.messages[0].content, /Nimman, Chiang Mai tonight/);
});

test('a second ask within the hour comes from the cache', async () => {
  const n = asked.length;
  await cinemaTimes({ day: 'tonight', near: { lat: 18.796, lon: 98.968 }, tz: 'Asia/Bangkok' });
  assert.equal(asked.length, n);
});

test('search failure comes back as a spoken error, not a throw', async () => {
  fail = true;
  const out = await getTool('cinema_times').run({ film: 'Paddington 4', area: 'Leeds' }, { where: { tz: 'Europe/London' } });
  assert.match(out.error, /cinema search/);
  fail = false;
});

test('an empty "what\'s on" gets one more look for films now running', async () => {
  const n = asked.length; empties = 1;
  const out = await getTool('cinema_times').run({ day: 'tonight', area: 'Lampang' }, { where: { tz: 'Asia/Bangkok' } });
  assert.equal(out.films.length, 2);
  assert.equal(asked.length, n + 2);
  const back = asked.at(-1).messages.at(-1).content[0];
  assert.equal(back.type, 'tool_result'); assert.equal(back.tool_use_id, 'e1');
  assert.match(back.content, /times empty/);
});

test('still empty after the second look, or a named film not showing: an honest miss, no endless search', async () => {
  let n = asked.length; empties = 2;
  assert.match((await getTool('cinema_times').run({ day: 'tonight', area: 'Phrae' }, {})).error, /cinema listings for Phrae/);
  assert.equal(asked.length, n + 2);
  n = asked.length; empties = 1;
  assert.match((await getTool('cinema_times').run({ film: 'Wicked', area: 'Phrae' }, {})).error, /Wicked showing near Phrae/);
  assert.equal(asked.length, n + 1); empties = 0;
});

test('without a Claude key it says so', async () => {
  const key = process.env.ANTHROPIC_API_KEY; delete process.env.ANTHROPIC_API_KEY;
  const out = await getTool('cinema_times').run({ film: 'Wicked', area: 'Leeds' }, {});
  process.env.ANTHROPIC_API_KEY = key;
  assert.match(out.error, /Claude key/);
});
