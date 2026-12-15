// Nature pack: air quality, pollen, UV, the sea, snow, rivers, climate, rain radar and wildlife.
// APIs: Open-Meteo (air quality, marine, flood, forecast), NASA POWER (history, climate),
// RainViewer (radar tiles), iNaturalist (observations, taxa). All keyless and CORS-enabled.
export const category = 'nature';

const OM = 'https://api.open-meteo.com/v1/forecast';
const AQ = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const MARINE = 'https://marine-api.open-meteo.com/v1/marine';
const POWER = 'https://power.larc.nasa.gov/api/temporal';
const INAT = 'https://api.inaturalist.org/v1';
const HERE = /^(?:me|here|my location|my area|us|around here|where i am)$/;

// A place name, or the user's location for "near me" / nothing.
async function where(k, s) {
  s = String(s || '').trim().replace(/^(?:the )/, '');
  if (!s || HERE.test(s)) return k.here();
  try { return await k.geocode(s) } catch (e) { throw e.message === 'nowhere' ? new Error(`I couldn't find ${s} on the map`) : e }
}
const label = p => p.country && p.name !== 'your location' ? `${p.name}, ${p.country}` : p.name;
const ll = p => `latitude=${(+p.lat).toFixed(3)}&longitude=${(+p.lon).toFixed(3)}`;
const day = (iso, o = { weekday: 'short', day: 'numeric' }) => new Date(iso + 'T12:00:00').toLocaleDateString('en-GB', o);
const hm = iso => String(iso).slice(11, 16);
const round = (v, dp = 0) => v == null || !isFinite(v) ? '—' : Number(v).toFixed(dp);
const compass = deg => deg == null ? '' : ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(((deg % 360) + 360) % 360 / 45) % 8];

// A big glowing number in a given colour (for indices like AQI and UV).
const bigC = (k, v, small, col) => `<div class="big" style="color:${col};text-shadow:0 0 24px ${col}">${k.esc(v)}${small ? `<small>${k.esc(small)}</small>` : ''}</div>`;

const EAQI = [[20, 'good', '#50f0e6'], [40, 'fair', '#50ccaa'], [60, 'moderate', '#f0e641'], [80, 'poor', '#ff5050'], [100, 'very poor', '#960032'], [1e9, 'extremely poor', '#7d2181']];
const USAQI = [[50, 'good', '#00e400'], [100, 'moderate', '#ffff00'], [150, 'unhealthy for sensitive groups', '#ff7e00'], [200, 'unhealthy', '#ff0000'], [300, 'very unhealthy', '#8f3f97'], [1e9, 'hazardous', '#7e0023']];
const band = (tbl, v) => tbl.find(b => v <= b[0]) || tbl[tbl.length - 1];
const AQ_ADVICE = { good: 'A fine day for a stroll.', fair: 'Perfectly pleasant for being outdoors.', moderate: 'Sensitive lungs may wish to take it easy.', poor: 'I would keep strenuous exercise indoors today.', 'very poor': 'Best to limit time outdoors, I am afraid.', 'extremely poor': 'I would strongly advise staying indoors.' };

const UVB = [[2, 'low', '#4eb400'], [5, 'moderate', '#f7e400'], [7, 'high', '#f85900'], [10, 'very high', '#d8001d'], [1e9, 'extreme', '#6b49c8']];
const UV_ADVICE = { low: 'No sunscreen needed to speak of.', moderate: 'A spot of sunscreen at midday would be wise.', high: 'Sunscreen, a hat and some shade around midday.', 'very high': 'Factor 50 and stay in the shade at midday.', extreme: 'Avoid the midday sun entirely, if you can.' };

const POLLEN = [['grass_pollen', 'Grass'], ['birch_pollen', 'Birch'], ['alder_pollen', 'Alder'], ['ragweed_pollen', 'Ragweed'], ['mugwort_pollen', 'Mugwort'], ['olive_pollen', 'Olive']];
const pollenLevel = v => v == null ? 'no data' : v < 1 ? 'none' : v < 20 ? 'low' : v < 50 ? 'moderate' : v < 200 ? 'high' : 'very high';

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const MONTH_NAMES = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

// "12 march 2015", "march 12th 2015", "2015-03-12", "12/03/2015", "yesterday", "last year" -> YYYY-MM-DD
function parseDate(s) {
  s = String(s).trim().replace(/,/g, '').replace(/(\d)(?:st|nd|rd|th)\b/g, '$1');
  const p = n => String(n).padStart(2, '0'); const iso = d => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  if (s === 'yesterday') { const d = new Date(); d.setDate(d.getDate() - 1); return iso(d) }
  if (/^(?:this day |today )?last year$/.test(s)) { const d = new Date(); d.setFullYear(d.getFullYear() - 1); return iso(d) }
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/); if (m) return `${m[1]}-${p(m[2])}-${p(m[3])}`;
  m = s.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/); if (m) return `${m[3]}-${p(m[2])}-${p(m[1])}`;
  const mi = w => MONTH_NAMES.findIndex(n => n.startsWith(w.slice(0, 3)));
  m = s.match(/^(?:the )?(\d{1,2}) (?:of )?([a-z]+) (\d{4})$/); if (m && mi(m[2]) >= 0) return `${m[3]}-${p(mi(m[2]) + 1)}-${p(m[1])}`;
  m = s.match(/^([a-z]+) (\d{1,2}) (\d{4})$/); if (m && mi(m[1]) >= 0) return `${m[3]}-${p(mi(m[1]) + 1)}-${p(m[2])}`;
  return null;
}

async function inatObs(k, p, extra = '') {
  const url = `${INAT}/observations?lat=${(+p.lat).toFixed(3)}&lng=${(+p.lon).toFixed(3)}&radius=15&order=desc&order_by=observed_on&photos=true&quality_grade=research&per_page=24&locale=en${extra}`;
  const d = await k.get(url, { ttl: 900 });
  return (d.results || []).filter(o => o.taxon);
}
const obsPhoto = o => (o.photos?.[0]?.url || o.taxon?.default_photo?.square_url || '').replace('square', 'small');
const taxonName = t => t ? k_cap(t.preferred_common_name || t.name) : 'Unknown';
const k_cap = s => String(s || '').replace(/(^|[\s-])\w/g, c => c.toUpperCase());

export const skills = [
  {
    id: 'nt_air_quality', name: 'Air quality now',
    desc: 'Live air quality index, PM2.5, PM10 and ozone for a place, colour-coded.',
    re: /^(?:what(?:'s| is) the )?(?:air quality|air pollution|aqi|pollution level)(?: index)?(?: like)?(?: (?:in|at|for|near|around) (.+?))?(?: today| now| right now)?$/,
    examples: ['air quality in london', 'what is the air quality in delhi', 'aqi in beijing', 'air quality near me'],
    async run(m, k) {
      k.status('SAMPLING THE AIR');
      const p = await where(k, m[1]);
      const d = await k.get(`${AQ}?${ll(p)}&current=european_aqi,us_aqi,pm2_5,pm10,ozone,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide,dust&hourly=european_aqi&forecast_days=2&timezone=auto`, { ttl: 900 });
      const c = d.current || {}; const v = c.european_aqi, us = c.us_aqi;
      if (v == null && us == null) throw new Error(`there's no air quality reading for ${p.name}`);
      const [, word, col] = band(EAQI, v ?? 0); const [, usWord, usCol] = band(USAQI, us ?? 0);
      const hrs = (d.hourly?.european_aqi || []).slice(0, 36).filter(x => x != null);
      k.panel('AIR QUALITY · ' + p.name, k.ui.h('Air quality · ' + label(p), 'European AQI · ' + word) + bigC(k, round(v), word, col)
        + `<p style="color:${usCol}">US AQI ${round(us)} · ${k.esc(usWord)}</p>`
        + k.ui.kv([['PM2.5', round(c.pm2_5, 1) + ' µg/m³'], ['PM10', round(c.pm10, 1) + ' µg/m³'], ['Ozone', round(c.ozone) + ' µg/m³'], ['NO₂', round(c.nitrogen_dioxide, 1) + ' µg/m³'], ['SO₂', round(c.sulphur_dioxide, 1) + ' µg/m³'], ['Dust', round(c.dust) + ' µg/m³']])
        + (hrs.length > 2 ? k.ui.p('European AQI, next 36 hours') + k.ui.spark(hrs, ['now', '+36 h']) : '')
        + k.ui.chips([`air quality forecast for ${p.name}`, `pollen count in ${p.name}`, `uv index in ${p.name}`]) + k.ui.note('Source: Open-Meteo / CAMS'));
      return k.say(`The air in ${p.name} is ${word} at the moment, with a European index of ${round(v)}. ${AQ_ADVICE[word]}`);
    },
  },
  {
    id: 'nt_air_forecast', name: 'Air quality forecast',
    desc: 'Daily worst air quality for the next five days, as bars.',
    re: /^air (?:quality|pollution) (?:forecast|outlook|this week|for the week)(?: (?:in|at|for|near) (.+))?$/,
    examples: ['air quality forecast for paris', 'air quality outlook in madrid', 'air pollution forecast'],
    async run(m, k) {
      k.status('MODELLING THE AIR');
      const p = await where(k, m[1]);
      const d = await k.get(`${AQ}?${ll(p)}&hourly=european_aqi,pm2_5&forecast_days=5&timezone=auto`, { ttl: 1800 });
      const t = d.hourly?.time || [], a = d.hourly?.european_aqi || [], days = {};
      t.forEach((x, i) => { const dd = x.slice(0, 10); if (a[i] != null) days[dd] = Math.max(days[dd] ?? 0, a[i]) });
      const rows = Object.entries(days); if (!rows.length) throw new Error(`there's no air quality outlook for ${p.name}`);
      const worst = rows.reduce((b, r) => r[1] > b[1] ? r : b);
      k.panel('AIR OUTLOOK · ' + p.name, k.ui.h('Air quality outlook · ' + label(p), 'Worst European AQI each day')
        + k.ui.bars(rows.map(([dd, v]) => ({ label: day(dd), value: v, show: `${round(v)} · ${band(EAQI, v)[1]}` })))
        + k.ui.spark(a.filter(x => x != null), ['today', '+5 days']) + k.ui.note('Below 40 is fair or better; above 60 is poor. Source: Open-Meteo / CAMS'));
      return k.say(`The worst air in ${p.name} this week looks to be ${day(worst[0], { weekday: 'long' })}, at ${round(worst[1])}, which is ${band(EAQI, worst[1])[1]}.`);
    },
  },
  {
    id: 'nt_pollen', name: 'Pollen count',
    desc: 'Grass, birch, alder, ragweed, mugwort and olive pollen (Europe).',
    re: /^(?:what(?:'s| is) the )?(?:pollen(?: count| levels?| forecast)?|hay ?fever(?: forecast| risk)?)(?: (?:in|at|for|near|around) (.+?))?(?: today| now)?$/,
    examples: ['pollen count in london', 'pollen in berlin', 'hay fever forecast for paris', 'what is the pollen count'],
    async run(m, k) {
      k.status('COUNTING POLLEN');
      const p = await where(k, m[1]);
      const keys = POLLEN.map(x => x[0]).join(',');
      const d = await k.get(`${AQ}?${ll(p)}&current=${keys}&hourly=${keys}&forecast_days=3&timezone=auto`, { ttl: 1800 });
      const c = d.current || {};
      if (POLLEN.every(([key]) => c[key] == null)) throw new Error(`pollen data only covers Europe, and ${p.name} is outside it`);
      const peak = POLLEN.map(([key, n]) => ({ n, now: c[key] ?? 0, max: Math.max(0, ...(d.hourly?.[key] || []).filter(v => v != null)) }));
      const top = peak.reduce((a, b) => b.max > a.max ? b : a);
      k.panel('POLLEN · ' + p.name, k.ui.h('Pollen · ' + label(p), 'grains per cubic metre')
        + k.ui.big(pollenLevel(top.now) === 'none' && top.max < 1 ? 'NONE' : pollenLevel(top.max).toUpperCase(), top.max >= 1 ? top.n + ' peak' : 'all types')
        + k.ui.table(['Pollen', 'Now', 'Peak, 3 days', 'Level'], peak.map(x => [x.n, round(x.now, 1), round(x.max, 1), pollenLevel(x.max)]))
        + k.ui.bars(peak.map(x => ({ label: x.n, value: x.max, show: round(x.max, 1) })))
        + k.ui.note('Europe only. Under 20 grains is low, over 50 is high. Source: Open-Meteo / CAMS'));
      return k.say(top.max < 1 ? `Good news for the sneezers: there's next to no pollen in ${p.name} over the next three days.` : `${top.n} pollen is the main culprit in ${p.name}, peaking ${pollenLevel(top.max)} over the next three days.`);
    },
  },
  {
    id: 'nt_uv', name: 'UV index',
    desc: 'Today\'s UV index with sun-protection advice and the hourly curve.',
    re: /^(?:what(?:'s| is) the )?(?:uv(?: index| level| rating)?|do i need (?:sunscreen|sun cream|suncream)|sunburn risk)(?: (?:in|at|for|near) (.+?))?(?: today| now| right now)?$/,
    examples: ['uv index in sydney', 'what is the uv index today', 'do i need sunscreen in barcelona', 'uv in miami'],
    async run(m, k) {
      k.status('MEASURING THE SUN');
      const p = await where(k, m[1]);
      const d = await k.get(`${OM}?${ll(p)}&current=uv_index&hourly=uv_index&daily=uv_index_max,uv_index_clear_sky_max,sunrise,sunset&forecast_days=3&timezone=auto`, { ttl: 1800 });
      const max = d.daily?.uv_index_max?.[0], now = d.current?.uv_index;
      if (max == null) throw new Error(`there's no UV reading for ${p.name}`);
      const [, word, col] = band(UVB, max);
      const hrs = (d.hourly?.uv_index || []).slice(0, 24);
      k.panel('UV INDEX · ' + p.name, k.ui.h('UV index · ' + label(p), 'Today\'s peak · ' + word) + bigC(k, round(max, 1), word, col)
        + k.ui.kv([['Right now', round(now, 1)], ['Clear-sky peak', round(d.daily.uv_index_clear_sky_max?.[0], 1)], ['Tomorrow', round(d.daily.uv_index_max?.[1], 1)], ['Sunrise', hm(d.daily.sunrise?.[0])], ['Sunset', hm(d.daily.sunset?.[0])]])
        + (hrs.length > 2 ? k.ui.p('Hourly UV today') + k.ui.spark(hrs, ['00:00', '23:00']) : '') + k.ui.p(UV_ADVICE[word]) + k.ui.note('Source: Open-Meteo'));
      return k.say(`The UV index in ${p.name} peaks at ${round(max)} today, which is ${word}. ${UV_ADVICE[word]}`);
    },
  },
  {
    id: 'nt_waves', name: 'Waves and sea state',
    desc: 'Wave height, swell, period and sea temperature for a coastal place, with a week ahead.',
    re: /^(?:how (?:big|high|rough) are the )?(?:waves|sea state|sea conditions|marine conditions|swell|wave height)(?: (?:in|at|for|near|off|around) (.+?))?(?: today| now| this week)?$/,
    examples: ['waves in biarritz', 'sea conditions in brighton', 'swell at newquay', 'how big are the waves in nazare'],
    async run(m, k) {
      k.status('READING THE SEA');
      const p = await where(k, m[1]);
      const d = await k.get(`${MARINE}?${ll(p)}&current=wave_height,wave_direction,wave_period,swell_wave_height,swell_wave_period,swell_wave_direction,wind_wave_height,sea_surface_temperature&daily=wave_height_max,swell_wave_height_max,wave_period_max&hourly=wave_height&forecast_days=7&timezone=auto`, { ttl: 1800 });
      const c = d.current || {};
      if (c.wave_height == null) throw new Error(`${p.name} doesn't seem to be on the coast, so I have no sea readings`);
      k.panel('SEA STATE · ' + p.name, k.ui.h('Sea state · ' + label(p), 'Waves coming from the ' + compass(c.wave_direction)) + k.ui.big(round(c.wave_height, 1), 'm waves')
        + k.ui.kv([['Period', round(c.wave_period, 1) + ' s'], ['Swell', round(c.swell_wave_height, 1) + ' m'], ['Swell period', round(c.swell_wave_period, 1) + ' s'], ['Swell from', compass(c.swell_wave_direction)], ['Wind waves', round(c.wind_wave_height, 1) + ' m'], ['Sea temp', round(c.sea_surface_temperature, 1) + ' °C']])
        + k.ui.p('Highest waves each day') + k.ui.bars((d.daily?.time || []).map((t, i) => ({ label: day(t), value: d.daily.wave_height_max[i] ?? 0, show: round(d.daily.wave_height_max[i], 1) + ' m' })))
        + k.ui.chips([`surf conditions in ${p.name}`, `sea temperature in ${p.name}`]) + k.ui.note('Source: Open-Meteo Marine'));
      return k.say(`Waves off ${p.name} are about ${round(c.wave_height, 1)} metres from the ${compass(c.wave_direction)}, every ${round(c.wave_period)} seconds. The sea is ${round(c.sea_surface_temperature)} degrees.`);
    },
  },
  {
    id: 'nt_sea_temp', name: 'Sea temperature',
    desc: 'Sea surface temperature now and over the next week for a coastal place.',
    re: /^(?:what(?:'s| is) the )?(?:sea|water|ocean|sea surface) temperature(?: (?:in|at|for|near|off|around) (.+?))?(?: today| now)?$|^how (?:warm|cold) is the (?:sea|water|ocean)(?: (?:in|at|near|off|around) (.+?))?(?: today| now)?$/,
    examples: ['sea temperature in nice', 'water temperature at santa monica', 'how warm is the sea in palma', 'how cold is the water in brighton'],
    async run(m, k) {
      k.status('DIPPING A THERMOMETER');
      const p = await where(k, m[1] || m[2]);
      const d = await k.get(`${MARINE}?${ll(p)}&current=sea_surface_temperature&hourly=sea_surface_temperature&forecast_days=7&timezone=auto`, { ttl: 3600 });
      const t = d.current?.sea_surface_temperature;
      if (t == null) throw new Error(`${p.name} doesn't seem to be on the coast, so I have no sea temperature`);
      const feel = t < 12 ? 'bracing, wetsuit territory' : t < 17 ? 'fresh, for the hardy' : t < 21 ? 'pleasant for a swim' : t < 26 ? 'lovely and warm' : 'like a warm bath';
      const hrs = (d.hourly?.sea_surface_temperature || []).filter(v => v != null);
      k.panel('SEA TEMPERATURE · ' + p.name, k.ui.h('Sea temperature · ' + label(p), feel) + k.ui.big(round(t, 1), '°C')
        + k.ui.kv([['Fahrenheit', round(t * 9 / 5 + 32) + ' °F'], ['Week low', round(Math.min(...hrs), 1) + ' °C'], ['Week high', round(Math.max(...hrs), 1) + ' °C']])
        + k.ui.spark(hrs, ['now', '+7 days']) + k.ui.note('Source: Open-Meteo Marine'));
      return k.say(`The sea at ${p.name} is ${round(t)} degrees. That's ${feel}.`);
    },
  },
  {
    id: 'nt_surf', name: 'Surf conditions',
    desc: 'A surf rating from swell height, period and wind, with the best day this week.',
    re: /^(?:surf(?: conditions| report| check| forecast)?|is the surf (?:good|up|any good)|(?:is it )?good surf|can i surf)(?: (?:in|at|for|near|off) (.+?))?(?: today| now| this week)?$/,
    examples: ['surf conditions in newquay', 'surf report for hossegor', 'is the surf good in bondi', 'surf in ericeira'],
    async run(m, k) {
      k.status('CHECKING THE BREAK');
      const p = await where(k, m[1]);
      const [s, w] = await Promise.all([
        k.get(`${MARINE}?${ll(p)}&current=swell_wave_height,swell_wave_period,swell_wave_direction,wave_height&daily=swell_wave_height_max,swell_wave_period_max&forecast_days=7&timezone=auto`, { ttl: 1800 }),
        k.get(`${OM}?${ll(p)}&current=wind_speed_10m,wind_direction_10m,temperature_2m&daily=wind_speed_10m_max&forecast_days=7&timezone=auto&wind_speed_unit=kmh`, { ttl: 1800 }),
      ]);
      const c = s.current || {};
      if (c.swell_wave_height == null) throw new Error(`${p.name} doesn't seem to be on the coast, so there's no surf to report`);
      const score = (h, per, wind) => Math.max(0, Math.min(10, Math.round((Math.min(h, 3) / 3 * 5) + (Math.min(Math.max(per - 6, 0), 8) / 8 * 4) + (wind < 15 ? 1 : wind > 30 ? -2 : 0))));
      const now = score(c.swell_wave_height, c.swell_wave_period, w.current?.wind_speed_10m ?? 20);
      const days = (s.daily?.time || []).map((t, i) => ({ t, v: score(s.daily.swell_wave_height_max[i] ?? 0, s.daily.swell_wave_period_max[i] ?? 0, w.daily?.wind_speed_10m_max?.[i] ?? 20) }));
      const best = days.reduce((a, b) => b.v > a.v ? b : a, days[0] || { t: '', v: 0 });
      const word = now >= 8 ? 'firing' : now >= 6 ? 'good' : now >= 4 ? 'fair' : now >= 2 ? 'poor' : 'flat';
      k.panel('SURF · ' + p.name, k.ui.h('Surf · ' + label(p), 'Rating out of ten · ' + word) + bigC(k, now + '/10', word, now >= 6 ? '#7dffb0' : now >= 4 ? '#f0e641' : '#ff7d7d')
        + k.ui.kv([['Swell', round(c.swell_wave_height, 1) + ' m'], ['Period', round(c.swell_wave_period, 1) + ' s'], ['Swell from', compass(c.swell_wave_direction)], ['Wind', round(w.current?.wind_speed_10m) + ' km/h ' + compass(w.current?.wind_direction_10m)], ['Air', round(w.current?.temperature_2m) + ' °C']])
        + k.ui.p('Surf rating by day') + k.ui.bars(days.map(x => ({ label: day(x.t), value: x.v, show: x.v + '/10' })))
        + k.ui.note('A rough guide from swell height, period and wind; local banks and tides matter too. Source: Open-Meteo'));
      return k.say(`Surf at ${p.name} is ${word} right now, ${now} out of ten, with ${round(c.swell_wave_height, 1)} metre swell. The best day this week looks like ${best.t ? day(best.t, { weekday: 'long' }) : 'today'}.`);
    },
  },
  {
    id: 'nt_history', name: 'Weather on a past date',
    desc: 'Temperature, rain, wind and sunshine on any date since 1981.',
    re: /^(?:historical weather|what was the weather(?: like)?|how (?:hot|cold|warm) was it|was it (?:raining|sunny|hot|cold)) (?:in|at|for) (.+?) on (.+)$/,
    examples: ['what was the weather in london on 12 march 2015', 'historical weather in new york on july 4 2019', 'how hot was it in paris on 2019-07-25'],
    async run(m, k) {
      k.status('OPENING THE ARCHIVE');
      const date = parseDate(m[2]); if (!date) throw new Error(`I didn't understand the date ${m[2]}`);
      if (date < '1981-01-01') throw new Error('my records only go back to 1981');
      const p = await where(k, m[1]);
      const ds = date.replace(/-/g, '');
      const d = await k.get(`${POWER}/daily/point?parameters=T2M_MAX,T2M_MIN,T2M,PRECTOTCORR,WS2M,RH2M,ALLSKY_SFC_SW_DWN&community=RE&longitude=${(+p.lon).toFixed(3)}&latitude=${(+p.lat).toFixed(3)}&start=${ds}&end=${ds}&format=JSON`, { ttl: 86400 });
      const P = d.properties?.parameter || {}; const g = key => { const v = P[key]?.[ds]; return v == null || v <= -999 ? null : v };
      if (g('T2M_MAX') == null) throw new Error(`there's no record yet for ${date}; the archive runs a few days behind`);
      const rain = g('PRECTOTCORR'); const nice = day(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      k.panel('ON THIS DATE · ' + p.name, k.ui.h(label(p), nice) + k.ui.big(round(g('T2M_MAX')), '°C high')
        + k.ui.kv([['Low', round(g('T2M_MIN')) + ' °C'], ['Average', round(g('T2M'), 1) + ' °C'], ['Rain', round(rain, 1) + ' mm'], ['Wind', round(g('WS2M') * 3.6) + ' km/h'], ['Humidity', round(g('RH2M')) + ' %'], ['Sunlight', round(g('ALLSKY_SFC_SW_DWN'), 1) + ' kWh/m²']])
        + k.ui.note('Reanalysis data for the area, not a single station. Source: NASA POWER'));
      return k.say(`On ${nice}, ${p.name} reached ${round(g('T2M_MAX'))} degrees with a low of ${round(g('T2M_MIN'))}, and ${rain > 1 ? `about ${round(rain)} millimetres of rain` : 'barely any rain'}.`);
    },
  },
  {
    id: 'nt_climate', name: 'Climate of a place',
    desc: 'Average temperature, rain and sunshine month by month, from 25 years of data.',
    re: /^(?:what(?:'s| is) the )?(?:climate|average temperatures?|climate averages) (?:of|in|for|like in) (.+?)(?: like| by month| through the year)?$/,
    examples: ['climate of lisbon', 'average temperature in bangkok', 'what is the climate like in cape town'],
    async run(m, k) {
      k.status('AVERAGING 25 YEARS');
      const p = await where(k, m[1]);
      const c = await climate(k, p);
      const warm = MONTHS.reduce((a, b) => c.T2M[b] > c.T2M[a] ? b : a), wet = MONTHS.reduce((a, b) => c.PRECTOTCORR[b] > c.PRECTOTCORR[a] ? b : a);
      k.panel('CLIMATE · ' + p.name, k.ui.h('Climate · ' + label(p), '25-year monthly averages') + k.ui.big(round(c.T2M.ANN, 1), '°C year round')
        + k.ui.p('Average temperature by month') + k.ui.bars(MONTHS.map(mo => ({ label: k_cap(mo.toLowerCase()), value: c.T2M[mo] + 30, show: round(c.T2M[mo], 1) + ' °C' })))
        + k.ui.table(['Month', 'Avg °C', 'Rain mm', 'Sun kWh/m²'], MONTHS.map(mo => [k_cap(mo.toLowerCase()), round(c.T2M[mo], 1), round(c.PRECTOTCORR[mo] * 30), round(c.ALLSKY_SFC_SW_DWN[mo], 1)]))
        + k.ui.note('Source: NASA POWER climatology, 2001 to 2025'));
      return k.say(`${p.name} averages ${round(c.T2M.ANN)} degrees over the year. ${k_cap(MONTH_NAMES[MONTHS.indexOf(warm)])} is warmest at ${round(c.T2M[warm])} degrees, and ${k_cap(MONTH_NAMES[MONTHS.indexOf(wet)])} is the wettest.`);
    },
  },
  {
    id: 'nt_climate_compare', name: 'Compare two climates',
    desc: 'Side-by-side average temperature, rainfall and sunshine for two cities.',
    re: /^(?:compare (?:the )?(?:climates?|climate) (?:of |in |between )?(.+?) (?:and|with|to|vs|versus) (.+)|(?:climate|weather) (?:comparison|compared) (?:of |between )?(.+?) (?:and|with|to|vs|versus) (.+)|climate (?:of |in )?(.+?) (?:vs|versus) (.+))$/,
    examples: ['compare climate of london and madrid', 'compare the climate of oslo with rome', 'climate london vs sydney'],
    async run(m, k) {
      k.status('COMPARING CLIMATES');
      const a1 = m[1] || m[3] || m[5], a2 = m[2] || m[4] || m[6];
      const [p1, p2] = await Promise.all([where(k, a1), where(k, a2)]);
      const [c1, c2] = await Promise.all([climate(k, p1), climate(k, p2)]);
      const row = (name, key, f, unit) => [[`${p1.name} · ${name}`, f(c1[key].ANN), unit], [`${p2.name} · ${name}`, f(c2[key].ANN), unit]];
      const rows = [...row('avg temp', 'T2M', v => v, '°C'), ...row('rain a year', 'PRECTOTCORR', v => v * 365, 'mm'), ...row('sunlight', 'ALLSKY_SFC_SW_DWN', v => v, 'kWh/m² a day'), ...row('humidity', 'RH2M', v => v, '%')];
      k.panel(`CLIMATE · ${p1.name} vs ${p2.name}`, k.ui.h(`${p1.name} vs ${p2.name}`, '25-year averages')
        + k.ui.bars(rows.map(([l, v, u]) => ({ label: l, value: Math.max(v, 0.1), show: `${round(v, u === '°C' ? 1 : 0)} ${u}` })))
        + k.ui.table(['Month', p1.name + ' °C', p2.name + ' °C', p1.name + ' rain', p2.name + ' rain'], MONTHS.map(mo => [k_cap(mo.toLowerCase()), round(c1.T2M[mo], 1), round(c2.T2M[mo], 1), round(c1.PRECTOTCORR[mo] * 30) + ' mm', round(c2.PRECTOTCORR[mo] * 30) + ' mm']))
        + k.ui.note('Source: NASA POWER climatology, 2001 to 2025'));
      const diff = c1.T2M.ANN - c2.T2M.ANN, wetter = c1.PRECTOTCORR.ANN > c2.PRECTOTCORR.ANN ? p1.name : p2.name;
      const warmer = diff >= 0 ? p1.name : p2.name;
      return k.say(`${warmer} is warmer on average by ${round(Math.abs(diff), 1)} degrees, and ${wetter === warmer ? 'the wetter one too' : `${wetter} is the wetter of the two`}.`);
    },
  },
  {
    id: 'nt_flood', name: 'Flood risk',
    desc: 'River discharge for the nearest large river, against its usual level, for the next fortnight.',
    re: /^(?:flood (?:risk|warning|warnings|outlook|forecast)|river (?:levels?|discharge|flow)|(?:is|are) (?:there|we) (?:at risk of |going to )?flood(?:ing)?|will it flood)(?: (?:in|at|for|near|around) (.+))?$/,
    examples: ['flood risk in koblenz', 'river levels in cologne', 'flood risk near me', 'river discharge in budapest'],
    async run(m, k) {
      k.status('GAUGING THE RIVERS');
      const p = await where(k, m[1]);
      const d = await k.get(`https://flood-api.open-meteo.com/v1/flood?${ll(p)}&daily=river_discharge,river_discharge_mean,river_discharge_max&past_days=7&forecast_days=21`, { ttl: 3600 });
      const t = d.daily?.time || [], q = d.daily?.river_discharge || [], mean = d.daily?.river_discharge_mean || [];
      const today = t.findIndex(x => x >= new Date().toISOString().slice(0, 10));
      const now = q[today >= 0 ? today : 7], avg = mean.filter(v => v != null).reduce((a, b) => a + b, 0) / (mean.filter(v => v != null).length || 1);
      if (now == null) throw new Error(`there's no river near ${p.name} in the flood model`);
      const peakI = q.reduce((b, v, i) => i >= today && v > (q[b] ?? -1) ? i : b, today >= 0 ? today : 0), peak = q[peakI];
      const ratio = avg ? peak / avg : 1;
      const risk = ratio > 3 ? 'high' : ratio > 1.8 ? 'elevated' : ratio > 1.2 ? 'slightly raised' : 'low';
      k.panel('RIVER FLOW · ' + p.name, k.ui.h('River flow · ' + label(p), 'Nearest modelled river, cubic metres a second') + bigC(k, round(now), 'm³/s now', risk === 'high' ? '#ff5050' : risk === 'elevated' ? '#ff9e3d' : '#7dffb0')
        + k.ui.kv([['Usual flow', round(avg) + ' m³/s'], ['Peak ahead', round(peak) + ' m³/s'], ['Peak on', day(t[peakI])], ['Risk', risk]])
        + k.ui.spark(q.filter(v => v != null), ['last week', '+3 weeks'])
        + k.ui.note('A model of large rivers (GloFAS), not an official warning. Always heed local flood alerts. Source: Open-Meteo Flood'));
      return k.say(`The river near ${p.name} is flowing at ${round(now, now < 10 ? 1 : 0)} cubic metres a second. Flood risk looks ${risk}, with a peak around ${day(t[peakI], { weekday: 'long', day: 'numeric', month: 'long' })}.`);
    },
  },
  {
    id: 'nt_radar', name: 'Rain radar',
    desc: 'Live animated rain radar on a map.',
    re: /^(?:show (?:me )?(?:the )?)?(?:rain|precipitation|live rain) radar(?: (?:for|in|over|near|around) (.+))?$/,
    examples: ['rain radar', 'show me the rain radar', 'rain radar for manchester', 'precipitation radar over france'],
    async run(m, k) {
      k.status('SWEEPING THE RADAR');
      const [d, p] = await Promise.all([k.get('https://api.rainviewer.com/public/weather-maps.json', { ttl: 300 }), where(k, m[1])]);
      const frames = [...(d.radar?.past || []), ...(d.radar?.nowcast || [])];
      if (!frames.length) throw new Error('the radar feed is empty just now');
      const last = new Date(frames[frames.length - 1].time * 1000).toTimeString().slice(0, 5);
      const wb = k.panel('RAIN RADAR · ' + p.name, `<div class="nt-map" style="height:min(62vh,560px);min-height:300px;border:1px solid var(--c)"></div><p class="nt-time sub" style="margin-top:6px"></p>` + k.ui.note('Radar animation for the last two hours. Source: RainViewer, map © OpenStreetMap, CARTO'), 'radar');
      if (typeof window !== 'undefined' && typeof document !== 'undefined' && wb && wb.querySelector) {
        try {
          await k.lib('https://unpkg.com/leaflet@1.9.4/dist/leaflet.js', 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css');
          const L = window.L, el = wb.querySelector('.nt-map'), tl = wb.querySelector('.nt-time');
          if (L && el) {
            const map = L.map(el, { zoomControl: true, attributionControl: false }).setView([p.lat, p.lon], 6);
            L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', { maxZoom: 12 }).addTo(map);
            L.circleMarker([p.lat, p.lon], { radius: 5, color: '#fff' }).addTo(map);
            const layers = frames.map(f => L.tileLayer(`${d.host}${f.path}/256/{z}/{x}/{y}/2/1_1.png`, { opacity: 0, maxNativeZoom: 7, maxZoom: 12, zIndex: 5 }).addTo(map));
            let i = frames.length - 1; const show = () => { layers.forEach((l, j) => l.setOpacity(j === i ? 0.75 : 0)); if (tl) tl.textContent = new Date(frames[i].time * 1000).toTimeString().slice(0, 5) };
            show(); setTimeout(() => map.invalidateSize(), 300);
            const iv = setInterval(() => { if (!el.isConnected) return clearInterval(iv); i = (i + 1) % frames.length; show() }, 700);
          }
        } catch { /* map failed to load; the panel still explains */ }
      }
      return k.say(`Here's the rain radar${m[1] ? ` around ${p.name}` : ''}, sir, up to ${last}.`);
    },
  },
  {
    id: 'nt_wildlife', name: 'Wildlife sightings',
    desc: 'Recent verified wildlife sightings near a place, with photos (iNaturalist).',
    re: /^(?:recent )?(?:wildlife|animal|nature) (?:sightings|spotted|seen|observations|nearby)(?: (?:in|at|near|around) (.+))?$|^(?:what )?(?:wildlife|animals) (?:have been |were )?(?:seen|spotted)? ?(?:near|in|around) (.+)$/,
    examples: ['wildlife sightings near me', 'wildlife sightings in yellowstone', 'animals spotted near brighton', 'wildlife seen near london'],
    async run(m, k) {
      k.status('SCANNING iNATURALIST');
      const p = await where(k, m[1] || m[2]);
      const obs = await inatObs(k, p, '&iconic_taxa=Mammalia,Aves,Reptilia,Amphibia,Insecta,Actinopterygii,Arachnida,Mollusca');
      if (!obs.length) throw new Error(`no one has logged any wildlife near ${p.name} lately`);
      k.panel('WILDLIFE · ' + p.name, k.ui.h('Wildlife near ' + label(p), `${obs.length} recent verified sightings`)
        + k.ui.grid(obs.slice(0, 18).map(o => ({ src: obsPhoto(o), caption: `${taxonName(o.taxon)} · ${o.observed_on || ''}`, href: o.uri })))
        + k.ui.note('Community observations within 15 km. Source: iNaturalist'));
      const names = [...new Set(obs.map(o => taxonName(o.taxon)))].slice(0, 3);
      return k.say(`Recent sightings near ${p.name} include ${names.slice(0, -1).join(', ')}${names.length > 1 ? ' and ' : ''}${names[names.length - 1]}.`);
    },
  },
  {
    id: 'nt_birds', name: 'Birds seen nearby',
    desc: 'Recent verified bird sightings near a place, with photos (iNaturalist).',
    re: /^(?:recent )?(?:birds?|bird sightings|birdwatching|birding)(?: (?:seen|spotted|sightings|to see))? (?:near|in|around|at) (.+)$|^what birds (?:can i see|are about|have been seen|are around)(?: (?:near|in|around|at) (.+))?$/,
    examples: ['birds seen near me', 'bird sightings in central park', 'birds spotted around oxford', 'what birds can i see near cambridge'],
    async run(m, k) {
      k.status('LISTENING FOR BIRDSONG');
      const p = await where(k, m[1] || m[2]);
      const obs = await inatObs(k, p, '&iconic_taxa=Aves');
      if (!obs.length) throw new Error(`no birds have been logged near ${p.name} lately`);
      const counts = {}; obs.forEach(o => { const n = taxonName(o.taxon); counts[n] = (counts[n] || 0) + 1 });
      k.panel('BIRDS · ' + p.name, k.ui.h('Birds near ' + label(p), `${Object.keys(counts).length} species in recent sightings`)
        + k.ui.grid(obs.slice(0, 18).map(o => ({ src: obsPhoto(o), caption: `${taxonName(o.taxon)} · ${o.observed_on || ''}`, href: o.uri })))
        + k.ui.note('Verified community observations within 15 km. Source: iNaturalist'));
      const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]);
      return k.say(`Birdwatchers near ${p.name} have lately spotted ${top.slice(0, -1).join(', ')}${top.length > 1 ? ' and ' : ''}${top[top.length - 1]}.`);
    },
  },
  {
    id: 'nt_common_species', name: 'Most common species',
    desc: 'The most observed species in an area (iNaturalist species counts).',
    re: /^(?:most )?common (?:species|wildlife|animals|plants|birds|insects)(?: (?:in|near|around|at) (.+))?$|^what (?:lives|grows) (?:in|near|around) (.+)$/,
    examples: ['common species in london', 'common plants near me', 'what lives in the scottish highlands', 'most common birds in dublin'],
    async run(m, k) {
      k.status('TALLYING SPECIES');
      const p = await where(k, m[1] || m[2]);
      const kind = (m[0].match(/\b(plants|birds|insects|animals)\b/) || [])[1];
      const it = { plants: '&iconic_taxa=Plantae', birds: '&iconic_taxa=Aves', insects: '&iconic_taxa=Insecta', animals: '&iconic_taxa=Mammalia,Aves,Reptilia,Amphibia' }[kind] || '';
      const d = await k.get(`${INAT}/observations/species_counts?lat=${(+p.lat).toFixed(3)}&lng=${(+p.lon).toFixed(3)}&radius=25&quality_grade=research&per_page=15&locale=en${it}`, { ttl: 86400 });
      const r = (d.results || []).filter(x => x.taxon); if (!r.length) throw new Error(`I have no species records near ${p.name}`);
      k.panel('SPECIES · ' + p.name, k.ui.h(`Most recorded ${kind || 'species'} · ${label(p)}`, `${round(d.total_results)} species on record within 25 km`)
        + k.ui.list(r.map(x => ({ title: taxonName(x.taxon), sub: x.taxon.name + (x.taxon.iconic_taxon_name ? ' · ' + x.taxon.iconic_taxon_name : ''), meta: round(x.count) + ' obs', img: x.taxon.default_photo?.square_url, run: 'species info ' + (x.taxon.preferred_common_name || x.taxon.name) })))
        + k.ui.note('Source: iNaturalist'));
      return k.say(`The most recorded ${kind ? kind.replace(/s$/, '') : 'species'} near ${p.name} is the ${taxonName(r[0].taxon).toLowerCase()}, followed by the ${taxonName(r[1]?.taxon || r[0].taxon).toLowerCase()}.`);
    },
  },
  {
    id: 'nt_species', name: 'Species info',
    desc: 'Facts, photo, classification and conservation status for a plant or animal species.',
    re: /^(?:species (?:info|facts|profile)(?: (?:on|for|about))?|tell me about the (?:species|animal|plant|bird|insect|tree)|(?:animal|plant|bird|insect) (?:facts|info) (?:on|about|for)) (.+)$/,
    examples: ['species info red fox', 'tell me about the animal axolotl', 'bird facts about the puffin', 'species facts on monarch butterfly'],
    async run(m, k) {
      k.status('CONSULTING THE NATURALISTS');
      const q = m[1].replace(/^(?:the|a|an) /, '');
      const d = await k.get(`${INAT}/taxa/autocomplete?q=${encodeURIComponent(q)}&per_page=5&locale=en&is_active=true`, { ttl: 86400 });
      const rs = d.results || [], lq = q.toLowerCase();
      const t = rs.find(r => (r.preferred_common_name || '').toLowerCase() === lq) || rs[0]; if (!t) throw new Error(`I couldn't find a species called ${q}`);
      const full = (await k.get(`${INAT}/taxa/${t.id}?locale=en`, { ttl: 86400 })).results?.[0] || t;
      const anc = (full.ancestors || []).filter(a => ['kingdom', 'phylum', 'class', 'order', 'family', 'genus'].includes(a.rank));
      const status = full.conservation_status?.status_name || full.conservation_statuses?.[0]?.status_name;
      const blurb = k.strip(full.wikipedia_summary || '').slice(0, 700);
      k.panel('SPECIES · ' + taxonName(full), k.ui.h(taxonName(full), `${full.name} · ${full.rank}`) + (full.default_photo?.medium_url ? k.ui.img(full.default_photo.medium_url, full.name) : '')
        + (blurb ? k.ui.p(blurb) : '')
        + k.ui.kv([['Observations', round(full.observations_count)], ['Group', full.iconic_taxon_name], ['Status', status ? k_cap(status) : ''], ...anc.map(a => [a.rank, a.preferred_common_name ? `${a.name} (${a.preferred_common_name})` : a.name])])
        + k.ui.links([['iNaturalist', `https://www.inaturalist.org/taxa/${full.id}`], ...(full.wikipedia_url ? [['Wikipedia', full.wikipedia_url]] : [])]) + k.ui.note('Source: iNaturalist'));
      const first = blurb.split(/(?<=\.)\s/)[0];
      return k.say(first && first.length < 240 ? first : `The ${taxonName(full).toLowerCase()}, ${full.name}, has been recorded ${round(full.observations_count)} times on iNaturalist.`);
    },
  },
  {
    id: 'nt_snow', name: 'Snow and ski conditions',
    desc: 'Snow depth, fresh snowfall and the week ahead for a resort or mountain.',
    re: /^(?:snow (?:depth|report|conditions|cover)|ski (?:conditions|report)|(?:how much|is there) (?:fresh )?snow|fresh snow|snowfall)(?: (?:in|at|on|for|near) (.+?))?(?: today| now| this week)?$/,
    examples: ['snow depth in zermatt', 'ski conditions in chamonix', 'is there snow in val thorens', 'snow report for whistler'],
    async run(m, k) {
      k.status('PROBING THE SNOWPACK');
      const p = await where(k, m[1]);
      const d = await k.get(`${OM}?${ll(p)}&current=snow_depth,snowfall,temperature_2m,freezing_level_height,wind_speed_10m&daily=snowfall_sum,temperature_2m_max,temperature_2m_min&past_days=3&forecast_days=7&timezone=auto`, { ttl: 1800 });
      const c = d.current || {}, dl = d.daily || {};
      const t = dl.time || [], sf = dl.snowfall_sum || [];
      const past = sf.slice(0, 3).reduce((a, b) => a + (b || 0), 0), ahead = sf.slice(3).reduce((a, b) => a + (b || 0), 0);
      const depth = (c.snow_depth || 0) * 100;
      k.panel('SNOW · ' + p.name, k.ui.h('Snow · ' + label(p), `Model at ${round(d.elevation)} m`) + k.ui.big(round(depth), 'cm on the ground')
        + k.ui.kv([['Last 3 days', round(past) + ' cm'], ['Next 7 days', round(ahead) + ' cm'], ['Temperature', round(c.temperature_2m) + ' °C'], ['Freezing level', round(c.freezing_level_height) + ' m'], ['Wind', round(c.wind_speed_10m) + ' km/h']])
        + k.ui.p('Fresh snow by day') + k.ui.bars(t.map((x, i) => ({ label: day(x) + (i < 3 ? ' (past)' : ''), value: sf[i] || 0, show: round(sf[i], 1) + ' cm' })))
        + k.ui.note('Modelled for the grid point, not the piste. Check the resort for lifts and runs. Source: Open-Meteo'));
      return k.say(depth < 1 && ahead < 1 ? `I'm afraid there's no snow to speak of at ${p.name}, and none expected this week.` : `${p.name} has about ${round(depth)} centimetres of snow on the ground, ${ahead >= 1 ? `with ${round(ahead)} more expected this week` : 'and no fresh snow expected this week'}.`);
    },
  },
  {
    id: 'nt_garden', name: 'Garden conditions',
    desc: 'Soil moisture and temperature, recent rain and evaporation: should you water the garden?',
    re: /^(?:should i water (?:the|my) (?:garden|plants|lawn)|garden(?:ing)? conditions|soil (?:moisture|temperature|conditions))(?: (?:in|at|for|near) (.+?))?(?: today)?$/,
    examples: ['should i water the garden', 'soil moisture in leeds', 'garden conditions in bristol', 'should i water my lawn'],
    async run(m, k) {
      k.status('TESTING THE SOIL');
      const p = await where(k, m[1]);
      const d = await k.get(`${OM}?${ll(p)}&current=soil_temperature_0cm,soil_moisture_0_to_1cm&hourly=soil_moisture_1_to_3cm,soil_temperature_6cm&daily=precipitation_sum,et0_fao_evapotranspiration&past_days=3&forecast_days=3&timezone=auto`, { ttl: 1800 });
      const dl = d.daily || {}, rain = dl.precipitation_sum || [], et = dl.et0_fao_evapotranspiration || [];
      const sum = a => a.reduce((x, y) => x + (y || 0), 0);
      const pastRain = sum(rain.slice(0, 3)), futRain = sum(rain.slice(3)), pastEt = sum(et.slice(0, 3));
      const moist = d.current?.soil_moisture_0_to_1cm;
      const water = futRain < 3 && (pastRain < pastEt || (moist != null && moist < 0.2));
      k.panel('GARDEN · ' + p.name, k.ui.h('Garden · ' + label(p), water ? 'A drink would do them good' : 'No need to water') + k.ui.big(water ? 'WATER' : 'SKIP', water ? 'the garden' : 'the watering')
        + k.ui.kv([['Soil moisture', moist == null ? '—' : round(moist * 100) + ' %'], ['Soil temp', round(d.current?.soil_temperature_0cm, 1) + ' °C'], ['Rain, last 3 days', round(pastRain, 1) + ' mm'], ['Evaporation, 3 days', round(pastEt, 1) + ' mm'], ['Rain, next 3 days', round(futRain, 1) + ' mm']])
        + k.ui.bars((dl.time || []).map((t, i) => ({ label: day(t) + (i < 3 ? ' (past)' : ''), value: rain[i] || 0, show: round(rain[i], 1) + ' mm rain' })))
        + k.ui.note('Rule of thumb: water when evaporation beats rainfall and no rain is due. Source: Open-Meteo'));
      return k.say(water ? `I'd water the garden, sir. Only ${round(pastRain)} millimetres of rain lately and little more on the way.` : futRain >= 3 ? `Save yourself the trouble: about ${round(futRain)} millimetres of rain is due over the next three days.` : `The soil is moist enough for now; no need to water today.`);
    },
  },
  {
    id: 'nt_wind', name: 'Wind conditions',
    desc: 'Wind speed, gusts and direction now and through the day, with the Beaufort scale.',
    re: /^(?:how windy is it|wind (?:speed|conditions|strength|gusts)|is it windy|beaufort)(?: (?:in|at|for|near) (.+?))?(?: today| now| right now)?$/,
    examples: ['how windy is it in edinburgh', 'wind speed in chicago', 'is it windy today', 'wind gusts at dover'],
    async run(m, k) {
      k.status('READING THE ANEMOMETER');
      const p = await where(k, m[1]);
      const d = await k.get(`${OM}?${ll(p)}&current=wind_speed_10m,wind_gusts_10m,wind_direction_10m&hourly=wind_speed_10m,wind_gusts_10m&forecast_days=1&timezone=auto&wind_speed_unit=kmh`, { ttl: 900 });
      const c = d.current || {}; const v = c.wind_speed_10m;
      if (v == null) throw new Error(`there's no wind reading for ${p.name}`);
      const B = [[1, 'calm'], [5, 'light air'], [11, 'light breeze'], [19, 'gentle breeze'], [28, 'moderate breeze'], [38, 'fresh breeze'], [49, 'strong breeze'], [61, 'near gale'], [74, 'gale'], [88, 'severe gale'], [102, 'storm'], [117, 'violent storm'], [1e9, 'hurricane force']];
      const bi = B.findIndex(b => v < b[0]);
      const hrs = d.hourly?.wind_gusts_10m || [];
      k.panel('WIND · ' + p.name, k.ui.h('Wind · ' + label(p), `Force ${bi} · ${B[bi][1]}`) + k.ui.big(round(v), 'km/h from the ' + compass(c.wind_direction_10m))
        + k.ui.kv([['Gusts', round(c.wind_gusts_10m) + ' km/h'], ['mph', round(v / 1.609)], ['Knots', round(v / 1.852)], ['Max gust today', round(Math.max(...hrs.filter(x => x != null), 0)) + ' km/h']])
        + k.ui.p('Gusts through the day') + k.ui.spark(hrs, ['00:00', '23:00']) + k.ui.note('Source: Open-Meteo'));
      return k.say(`It's a ${B[bi][1]} in ${p.name}, ${round(v)} kilometres an hour from the ${compass(c.wind_direction_10m)}, gusting ${round(c.wind_gusts_10m)}.`);
    },
  },
];

// 25-year monthly climatology from NASA POWER.
async function climate(k, p) {
  const d = await k.get(`${POWER}/climatology/point?parameters=T2M,PRECTOTCORR,ALLSKY_SFC_SW_DWN,RH2M&community=RE&longitude=${(+p.lon).toFixed(3)}&latitude=${(+p.lat).toFixed(3)}&format=JSON`, { ttl: 604800 });
  const c = d.properties?.parameter; if (!c?.T2M) throw new Error(`there's no climate record for ${p.name}`);
  return c;
}

export default skills;
