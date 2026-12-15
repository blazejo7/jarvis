// Health pack: body calculators, running pace, sleep cycles, breathing, stretches, first aid,
// medicine labels (openFDA) and an exercise library (wger). Calculators run locally.
export const category = 'health';

// ---- parsing helpers -------------------------------------------------------------------------
const n = s => parseFloat(String(s).replace(',', '.'));
// Pull weight (kg), height (cm), age, sex and activity out of free text, merged with what we remember.
function body(text, k) {
  const t = ' ' + String(text || '').toLowerCase() + ' ', o = {};
  let m;
  if ((m = t.match(/(\d+(?:[.,]\d+)?)\s*(?:st|stone)(?:\s*(?:and\s*)?(\d+(?:\.\d+)?)\s*(?:lbs?|pounds?)?)?/))) o.kg = (n(m[1]) * 14 + (m[2] ? n(m[2]) : 0)) * 0.45359;
  else if ((m = t.match(/(\d+(?:[.,]\d+)?)\s*(?:kg|kgs|kilos?|kilograms?)\b/))) o.kg = n(m[1]);
  else if ((m = t.match(/(\d+(?:[.,]\d+)?)\s*(?:lbs?|pounds?)\b/))) o.kg = n(m[1]) * 0.45359;
  if ((m = t.match(/(\d+(?:[.,]\d+)?)\s*(?:cm|cms|centimet(?:er|re)s?)\b/))) o.cm = n(m[1]);
  else if ((m = t.match(/\b([12][.,]\d{1,2})\s*(?:m|metres?|meters?)\b/))) o.cm = n(m[1]) * 100;
  else if ((m = t.match(/\b([3-7])\s*(?:'|ft|foot|feet)\s*(?:(\d{1,2})\s*(?:"|''|in|inch|inches)?)?/))) o.cm = (n(m[1]) * 12 + (m[2] ? n(m[2]) : 0)) * 2.54;
  if ((m = t.match(/(\d{1,3})\s*(?:-?\s*years?|yrs?|y\/?o)\b/) || t.match(/\bage(?:d)?\s*(\d{1,3})\b/) || t.match(/\bi(?:'m| am) (\d{2})\b(?!\s*(?:kg|cm|st|lb|min|km))/))) o.age = n(m[1]);
  if (/\b(?:female|woman|women|girl|lady|she)\b/.test(t)) o.sex = 'f'; else if (/\b(?:male|man|men|boy|guy|he)\b/.test(t)) o.sex = 'm';
  if ((m = t.match(/\b(sedentary|desk job|lightly active|light|moderately active|moderate|very active|extra active|athlete|active)\b/))) o.act = m[1];
  const saved = k.store.get('hl.body', {});
  const out = { ...saved, ...o }; k.store.set('hl.body', { ...saved, ...o });
  return out;
}
const ACT = [['sedentary', 1.2, 'Little or no exercise'], ['light', 1.375, 'Exercise 1 to 3 days a week'], ['moderate', 1.55, 'Exercise 3 to 5 days a week'], ['active', 1.725, 'Hard exercise 6 to 7 days a week'], ['very active', 1.9, 'Physical job or twice-daily training']];
const actOf = a => !a ? ACT[2] : /sedentary|desk/.test(a) ? ACT[0] : /light/.test(a) ? ACT[1] : /moderate/.test(a) ? ACT[2] : /very|extra|athlete/.test(a) ? ACT[4] : ACT[3];
const bmrOf = b => 10 * b.kg + 6.25 * b.cm - 5 * (b.age || 30) + (b.sex === 'f' ? -161 : 5);
const r0 = v => Math.round(v); const r1 = v => Math.round(v * 10) / 10;
const ftIn = cm => { const i = Math.round(cm / 2.54); return `${Math.floor(i / 12)} ft ${i % 12} in` };
const stLb = kg => { const lb = Math.round(kg / 0.45359); return `${Math.floor(lb / 14)} st ${lb % 14} lb` };
const need = (what, eg) => new Error(`I need your ${what}, for example: ${eg}`);

// "25 minutes", "1:45:00", "3 hours 30", "4 hour", "25:30" -> seconds
function dur(s) {
  s = String(s).trim(); let m;
  if ((m = s.match(/^(\d+):(\d{2}):(\d{2})$/))) return +m[1] * 3600 + +m[2] * 60 + +m[3];
  if ((m = s.match(/^(\d+):(\d{2})$/))) return +m[1] * 60 + +m[2];
  let t = 0, hit = false;
  if ((m = s.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hours?)\b/))) { t += n(m[1]) * 3600; hit = true }
  if ((m = s.match(/(\d+(?:\.\d+)?)\s*(?:m|min|mins|minutes?)\b/))) { t += n(m[1]) * 60; hit = true }
  else if (hit && (m = s.match(/(?:h|hr|hrs|hours?)\s*(?:and\s*)?(\d{1,2})\b/))) t += +m[1] * 60;
  if ((m = s.match(/(\d+(?:\.\d+)?)\s*(?:s|sec|secs|seconds?)\b/))) { t += n(m[1]); hit = true }
  return hit ? t : null;
}
const fmt = sec => { sec = Math.round(sec); const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}` };
const spoken = sec => { sec = Math.round(sec); const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60; return [h && `${h} hour${h > 1 ? 's' : ''}`, m && `${m} minute${m > 1 ? 's' : ''}`, s && !h && `${s} second${s > 1 ? 's' : ''}`].filter(Boolean).join(' ') || '0 seconds' };
const DIST = { '1k': 1, '1 mile': 1.609344, mile: 1.609344, '5k': 5, '10k': 10, '15k': 15, '10 mile': 16.09344, 'half marathon': 21.0975, half: 21.0975, marathon: 42.195, '50k': 50 };
function km(s) {
  s = String(s).trim().replace(/^(?:a|the) /, '');
  if (DIST[s] != null) return DIST[s];
  let m = s.match(/^(\d+(?:\.\d+)?)\s*(?:k|km|kms|kilomet(?:er|re)s?)$/); if (m) return n(m[1]);
  m = s.match(/^(\d+(?:\.\d+)?)\s*(?:mi|miles?)$/); if (m) return n(m[1]) * 1.609344;
  return null;
}

const MET = [['running', 9.8, /run|jog/], ['fast running', 11.5, /sprint|fast run/], ['walking', 3.5, /walk/], ['brisk walking', 4.3, /brisk|power walk/], ['hiking', 6, /hik|trek/], ['cycling', 7.5, /cycl|bik/], ['swimming', 7, /swim/], ['rowing', 7, /row/], ['yoga', 2.5, /yoga/], ['pilates', 3, /pilates/], ['weightlifting', 5, /weight|lift|gym|strength/], ['dancing', 5, /danc/], ['football', 7, /football|soccer/], ['tennis', 7.3, /tennis/], ['basketball', 6.5, /basketball/], ['skipping', 11, /skip|jump rope/], ['climbing stairs', 8, /stair/], ['gardening', 3.8, /garden/], ['housework', 3.3, /housework|clean|hoover|vacuum/], ['boxing', 7.8, /box/], ['skiing', 7, /ski/], ['golf', 4.8, /golf/], ['hiit', 8, /hiit|interval|circuit/], ['elliptical', 5, /elliptical|cross trainer/], ['climbing', 8, /climb|boulder/], ['sex', 1.8, /\bsex\b/], ['sleeping', 0.95, /sleep/]];

const STRETCH = {
  'lower back': [['Child\'s pose', '45 s', 'Kneel, sit back on your heels and reach your arms forward.'], ['Cat-cow', '10 slow rounds', 'On all fours, arch then round your back with the breath.'], ['Knee to chest', '30 s each side', 'Lying down, hug one knee to your chest.'], ['Supine twist', '30 s each side', 'Lying down, drop bent knees to one side, look the other way.'], ['Glute bridge hold', '5 × 10 s', 'Lift your hips, squeeze, lower slowly.'], ['Figure four', '30 s each side', 'Ankle over the opposite knee, pull the leg towards you.']],
  neck: [['Chin tucks', '10 reps', 'Glide the chin straight back, making a double chin.'], ['Ear to shoulder', '20 s each side', 'Tilt the head, keep the shoulders down.'], ['Neck rotation', '20 s each side', 'Turn to look over each shoulder.'], ['Levator stretch', '20 s each side', 'Nose towards armpit, gentle pull with the hand.'], ['Shoulder rolls', '10 back, 10 forward', 'Big slow circles.']],
  shoulders: [['Cross-body stretch', '30 s each side', 'Pull one arm across the chest.'], ['Doorway chest stretch', '30 s', 'Forearms on the frame, lean gently through.'], ['Overhead triceps', '30 s each side', 'Hand down the back, ease the elbow back.'], ['Thread the needle', '30 s each side', 'On all fours, slide one arm under the other.'], ['Wall angels', '10 reps', 'Back to the wall, slide the arms up and down.']],
  hips: [['Hip flexor lunge', '40 s each side', 'Kneeling lunge, tuck the pelvis, lean forward.'], ['Pigeon pose', '45 s each side', 'Front shin across, back leg long.'], ['Butterfly', '45 s', 'Soles together, knees fall out, sit tall.'], ['90-90 switch', '10 switches', 'Rotate both knees side to side while seated.'], ['Frog', '45 s', 'On all fours, widen the knees and sink back.']],
  legs: [['Standing quad', '30 s each side', 'Heel to bottom, knees together.'], ['Hamstring fold', '45 s', 'Soft knees, hinge forward from the hips.'], ['Calf on the wall', '30 s each side', 'Back heel down, lean into the wall.'], ['Low lunge', '30 s each side', 'Back knee down, hips forward.'], ['Seated straddle', '45 s', 'Legs wide, walk the hands forward.']],
  desk: [['Seated twist', '20 s each side', 'Hold the chair back and turn gently.'], ['Neck side stretch', '20 s each side', 'Ear towards shoulder.'], ['Chest opener', '30 s', 'Clasp hands behind you and lift the chest.'], ['Wrist flexor stretch', '20 s each hand', 'Arm out, palm up, pull the fingers back.'], ['Seated figure four', '30 s each side', 'Ankle on knee, lean forward.'], ['Stand and reach', '5 breaths', 'Stand, reach both arms high, then fold.']],
  'full body': [['Neck rolls', '30 s', 'Slow half circles, chin to chest.'], ['Arm circles', '30 s', 'Small to large, both directions.'], ['Standing side bend', '20 s each side', 'Reach up and over.'], ['Forward fold', '45 s', 'Soft knees, let the head hang.'], ['Low lunge', '30 s each side', 'Back knee down, hips forward.'], ['Downward dog', '45 s', 'Hips high, pedal the heels.'], ['Cobra', '30 s', 'Hips down, lift the chest.'], ['Child\'s pose', '45 s', 'Sit back, arms long, breathe.']],
};
const STRETCH_ALIAS = [[/back|spine/, 'lower back'], [/neck/, 'neck'], [/shoulder|chest|upper/, 'shoulders'], [/hip|glute/, 'hips'], [/leg|hamstring|quad|calf|calves|runner|running/, 'legs'], [/desk|office|work|sitting|computer/, 'desk']];

const FIRST_AID = {
  burns: ['Burns', ['Cool the burn under cool running water for at least 20 minutes.', 'Remove rings, watches or clothing near the burn unless stuck to it.', 'Cover loosely with cling film or a clean non-fluffy dressing.', 'Do not use ice, butter or creams, and do not burst blisters.', 'Seek help for burns larger than the hand, on the face, hands, feet or groin, or for any chemical or electrical burn.']],
  bleeding: ['Severe bleeding', ['Press firmly on the wound with a clean pad or cloth.', 'Keep pressure on; if blood soaks through, add more on top.', 'Raise the injured part above the heart if you can.', 'Bandage firmly once the bleeding slows.', 'Call emergency services for heavy bleeding that will not stop.']],
  cuts: ['Cuts and grazes', ['Clean your hands, then rinse the cut under running water.', 'Press with a clean pad until bleeding stops.', 'Pat dry and cover with a plaster or sterile dressing.', 'See a nurse if it is deep, gaping, dirty, or from a bite.']],
  choking: ['Choking (adult)', ['Encourage them to cough.', 'If they cannot, give up to 5 sharp back blows between the shoulder blades.', 'Then up to 5 abdominal thrusts: fist above the navel, pull sharply inwards and upwards.', 'Repeat back blows and thrusts.', 'Call emergency services if the blockage does not clear; start CPR if they become unresponsive.']],
  cpr: ['CPR (adult)', ['Check for danger, then for a response and normal breathing.', 'Call emergency services and send someone for a defibrillator (AED).', 'Push hard and fast in the centre of the chest: 5 to 6 cm deep, 100 to 120 a minute.', 'If trained, give 2 rescue breaths after every 30 compressions; otherwise keep compressing.', 'Use the AED as soon as it arrives and follow its voice.']],
  'heart attack': ['Heart attack', ['Call emergency services immediately.', 'Sit them down, leaning back with knees bent.', 'If not allergic, have them slowly chew one 300 mg aspirin.', 'Keep them calm and watch their breathing.', 'Be ready to start CPR if they become unresponsive.']],
  stroke: ['Stroke: think FAST', ['Face: has one side drooped?', 'Arms: can they lift both and keep them there?', 'Speech: is it slurred or muddled?', 'Time: call emergency services at once, and note when symptoms began.']],
  sprain: ['Sprains and strains', ['Protect: stop the activity.', 'Rest the joint for two or three days.', 'Ice: wrapped ice for 15 to 20 minutes every few hours.', 'Compress with a bandage, not too tight.', 'Elevate above the heart. Seek help if you cannot bear weight.']],
  fracture: ['Broken bones', ['Keep the injured part still; support it in the position found.', 'Do not try to straighten it.', 'Control any bleeding with pressure around, not on, the bone.', 'Call emergency services for a suspected broken leg, hip, spine or open fracture.']],
  nosebleed: ['Nosebleed', ['Sit down and lean forward, not back.', 'Pinch the soft part of the nose for 10 to 15 minutes.', 'Breathe through the mouth and spit out any blood.', 'Seek help if it lasts over 30 minutes or follows a head injury.']],
  stings: ['Bee and wasp stings', ['Scrape the sting out sideways with a fingernail or card.', 'Wash and apply a cold compress.', 'Raise the area to reduce swelling.', 'Call emergency services at any sign of anaphylaxis: swelling of the face or throat, wheezing or faintness.']],
  anaphylaxis: ['Severe allergic reaction', ['Call emergency services.', 'Use their adrenaline auto-injector into the outer thigh.', 'Lie them down with legs raised, or sit up if breathing is hard.', 'A second injector may be given after 5 minutes if no better.']],
  fainting: ['Fainting', ['Lie them down and raise their legs.', 'Loosen tight clothing and give fresh air.', 'They should come round within a minute or two.', 'Call for help if they do not, or if they are injured.']],
  'heat stroke': ['Heatstroke', ['Move them somewhere cool.', 'Remove excess clothing; cool the skin with water and fan them.', 'Give sips of water if they are conscious.', 'Call emergency services if they are confused, not sweating, or have a fit.']],
  hypothermia: ['Hypothermia', ['Move them somewhere warm and dry; replace wet clothes.', 'Warm the body core gradually with blankets.', 'Give warm, non-alcoholic drinks if they are alert.', 'Do not rub the limbs or use direct heat. Call for help.']],
  seizure: ['Seizures', ['Keep them safe: move hard objects away, cushion the head.', 'Do not restrain them or put anything in the mouth.', 'Time the seizure.', 'When it stops, put them in the recovery position.', 'Call emergency services if it lasts over 5 minutes or another follows.']],
  'head injury': ['Head injury', ['Sit them down and hold a cold compress to the injury.', 'Watch for drowsiness, vomiting, confusion or a worsening headache.', 'Call emergency services if they were knocked out or show those signs.']],
};
const FA_ALIAS = [[/burn|scald/, 'burns'], [/bleed|blood/, 'bleeding'], [/cut|graze|scrape|wound/, 'cuts'], [/chok/, 'choking'], [/cpr|unresponsive|not breathing|cardiac arrest|resuscitat/, 'cpr'], [/heart attack|chest pain/, 'heart attack'], [/stroke(?! heat)/, 'stroke'], [/heat ?stroke|heat exhaustion|sunstroke/, 'heat stroke'], [/sprain|strain|twisted/, 'sprain'], [/broken|fracture|break/, 'fracture'], [/nose ?bleed/, 'nosebleed'], [/sting|bee|wasp/, 'stings'], [/anaphyla|allergic/, 'anaphylaxis'], [/faint|passed out/, 'fainting'], [/hypotherm|too cold|frostbite/, 'hypothermia'], [/seizure|fit|epilep/, 'seizure'], [/head|concussion/, 'head injury']];
const faKey = s => { const t = String(s); for (const [re, key] of FA_ALIAS) if (re.test(t)) return key; return null };

const WGER_CAT = { abs: 10, core: 10, stomach: 10, arms: 8, back: 12, calves: 14, cardio: 15, chest: 11, pecs: 11, legs: 9, shoulders: 13 };
const WGER_MUSCLE = { biceps: 1, triceps: 5, glutes: 8, bum: 8, butt: 8, hamstrings: 11, quads: 10, quadriceps: 10, lats: 12, traps: 9, obliques: 14, delts: 2 };

const isDom = () => typeof window !== 'undefined' && typeof document !== 'undefined';

export const skills = [
  {
    id: 'hl_bmi', name: 'BMI calculator',
    desc: 'Body mass index from your weight and height, in metric or imperial.',
    re: /^(?:(?:what(?:'s| is)|calculate|work out|check) my (?:bmi|body mass index)|(?:bmi|body mass index))(?: (?:if|when) i(?:'m| am)?(?: weigh)? (.+)| (?:i(?:'m| am)|i weigh) (.+))?$|^(?:what(?:'s| is)|calculate|work out) my (?:bmi|body mass index)$|^(?:body mass index) (?:for|of) (.+)$/,
    examples: ["what's my bmi if i weigh 12 stone and am 5 foot 10", 'bmi if i weigh 80 kg and am 180 cm', 'body mass index for 65kg 1.68m'],
    async run(m, k) {
      const b = body(m[1] || m[2] || m[3], k);
      if (!b.kg || !b.cm) throw need('weight and height', 'BMI if I weigh 80 kilos and am 180 centimetres');
      const bmi = b.kg / (b.cm / 100) ** 2;
      const [cat, col] = bmi < 18.5 ? ['underweight', '#7db8ff'] : bmi < 25 ? ['a healthy weight', '#7dffb0'] : bmi < 30 ? ['overweight', '#f0e641'] : ['obese', '#ff7d7d'];
      const lo = 18.5 * (b.cm / 100) ** 2, hi = 24.9 * (b.cm / 100) ** 2;
      k.panel('BMI', k.ui.h('Body mass index', `${r1(b.kg)} kg (${stLb(b.kg)}) · ${r0(b.cm)} cm (${ftIn(b.cm)})`)
        + k.ui.gauge(r1(bmi), 40, 'BMI · ' + cat, col)
        + `<div class="big" style="color:${col};text-shadow:0 0 24px ${col}">${r1(bmi)}<small>${k.esc(cat)}</small></div>`
        + k.ui.bars([{ label: 'Under 18.5', value: 18.5, show: 'underweight' }, { label: '18.5 to 24.9', value: 24.9, show: 'healthy' }, { label: '25 to 29.9', value: 29.9, show: 'overweight' }, { label: '30 and over', value: 35, show: 'obese' }, { label: 'You', value: Math.min(bmi, 40), show: String(r1(bmi)) }])
        + k.ui.kv([['Healthy range', `${r0(lo)} to ${r0(hi)} kg`], ['In stone', `${stLb(lo)} to ${stLb(hi)}`]])
        + k.ui.note('BMI ignores muscle, age and build; treat it as a rough guide, not a diagnosis.') + k.ui.chips(['daily calories for me', 'ideal weight for me']));
      return k.say(`Your BMI is ${r1(bmi)}, which counts as ${cat}. The healthy range for your height is ${r0(lo)} to ${r0(hi)} kilos.`);
    },
  },
  {
    id: 'hl_bmr', name: 'BMR (resting calories)',
    desc: 'Basal metabolic rate by the Mifflin-St Jeor equation.',
    re: /^(?:what(?:'s| is) my |calculate (?:my )?|work out (?:my )?)?(?:bmr|basal metabolic rate|resting (?:metabolic rate|calories|metabolism))(?: (?:for|of|with|i(?:'m| am)))?(?: (.+))?$/,
    examples: ['bmr for a 30 year old male 80 kg 180 cm', 'calculate my bmr female 35 years 62 kg 165 cm', 'basal metabolic rate'],
    async run(m, k) {
      const b = body(m[1], k);
      if (!b.kg || !b.cm) throw need('weight, height, age and sex', 'BMR for a 30 year old man, 80 kilos, 180 centimetres');
      const bmr = bmrOf(b);
      k.panel('BMR', k.ui.h('Basal metabolic rate', `Mifflin-St Jeor · ${b.sex === 'f' ? 'female' : 'male'}, ${b.age || 30} years, ${r1(b.kg)} kg, ${r0(b.cm)} cm`) + k.ui.gauge(r0(bmr), 3000, 'kcal at rest', 'var(--c)') + k.ui.big(r0(bmr), 'kcal a day at rest')
        + k.ui.table(['Activity', 'Calories a day'], ACT.map(([a, f, d]) => [`${k.cap(a)} · ${d}`, r0(bmr * f)]))
        + (b.age ? '' : k.ui.note('No age given, so I assumed 30.')) + k.ui.note('An estimate; individual metabolism varies by around 10 percent.'));
      return k.say(`Your body burns about ${r0(bmr)} calories a day at complete rest. With moderate exercise, that's roughly ${r0(bmr * 1.55)}.`);
    },
  },
  {
    id: 'hl_calories', name: 'Daily calorie needs',
    desc: 'Calories to maintain, lose or gain weight, with a macro split.',
    re: /^(?:how many calories (?:do i need|should i (?:eat|have))(?: a day| per day| daily)?(?: to (lose|gain|maintain|build)(?: weight| muscle)?)?|(?:daily|my) (?:calorie|calories)(?: (?:needs|intake|target|goal))?|tdee|calorie (?:needs|target|calculator))(?: (?:for|for a|for me|i(?:'m| am)|with))?(?: (.+))?$/,
    examples: ['how many calories do i need a day', 'how many calories should i eat to lose weight 85 kg 178 cm male 40 years', 'daily calories for me', 'tdee for female 28 years 60 kg 170 cm active'],
    async run(m, k) {
      const b = body(m[2], k);
      if (!b.kg || !b.cm) throw need('weight, height, age and sex', 'daily calories for a 30 year old woman, 60 kilos, 168 centimetres, moderately active');
      const [aname, f, adesc] = actOf(b.act), tdee = bmrOf(b) * f, goal = m[1];
      const plan = [['Lose 0.5 kg a week', tdee - 500], ['Lose 0.25 kg a week', tdee - 250], ['Maintain', tdee], ['Lean gain', tdee + 300]];
      const target = goal === 'lose' ? tdee - 500 : goal === 'gain' || goal === 'build' ? tdee + 300 : tdee;
      const prot = b.kg * 1.8, fat = target * 0.28 / 9, carb = (target - prot * 4 - fat * 9) / 4;
      k.panel('DAILY CALORIES', k.ui.h('Daily calories', `${k.cap(aname)}: ${adesc}`) + k.ui.gauge(r0(target), 4000, 'kcal a day', goal === 'lose' ? '#7db8ff' : goal ? '#ffd166' : '#7dffb0') + k.ui.big(r0(target), 'kcal a day' + (goal ? ' to ' + goal : ''))
        + k.ui.p('Macros a day') + k.ui.bars([{ label: 'Protein', value: prot * 4, show: `${r0(prot)} g · ${r0(prot * 4)} kcal` }, { label: 'Carbs', value: Math.max(carb, 0) * 4, show: `${r0(Math.max(carb, 0))} g · ${r0(Math.max(carb, 0) * 4)} kcal` }, { label: 'Fat', value: fat * 9, show: `${r0(fat)} g · ${r0(fat * 9)} kcal` }])
        + k.ui.p('By goal') + k.ui.bars(plan.map(([l, v]) => ({ label: l, value: v, show: r0(v) + ' kcal' })))
        + k.ui.kv([['Protein', r0(prot) + ' g'], ['Fat', r0(fat) + ' g'], ['Carbs', r0(Math.max(carb, 0)) + ' g'], ['BMR', r0(bmrOf(b)) + ' kcal']])
        + k.ui.note('Mifflin-St Jeor with an activity factor. Never go below about 1,200 kcal without medical advice.'));
      return k.say(`To ${goal ? (goal === 'build' ? 'build muscle' : goal + ' weight') : 'maintain your weight'}, aim for about ${r0(target)} calories a day, sir, with around ${r0(prot)} grams of protein.`);
    },
  },
  {
    id: 'hl_ideal_weight', name: 'Ideal weight',
    desc: 'Healthy weight range for a height, with the classic formulas.',
    re: /^(?:what(?:'s| is| should be) my |what should i weigh|my )?(?:ideal|healthy|target) (?:body )?weight(?: (?:for|at|if i(?:'m| am))(?: me)?)?(?: (.+))?$|^what should i weigh(?: (?:at|for|if i(?:'m| am)) (.+))?$/,
    examples: ['ideal weight for 175 cm', 'healthy weight for 5 foot 6 female', 'what should i weigh at 6 foot'],
    async run(m, k) {
      const b = body(m[1] || m[2], k);
      if (!b.cm) throw need('height', 'ideal weight for 175 centimetres');
      const inch = Math.max(b.cm / 2.54 - 60, 0), f = b.sex === 'f';
      const devine = (f ? 45.5 : 50) + 2.3 * inch, robinson = (f ? 49 : 52) + (f ? 1.7 : 1.9) * inch, miller = (f ? 53.1 : 56.2) + (f ? 1.36 : 1.41) * inch, hamwi = (f ? 45.5 : 48) + (f ? 2.2 : 2.7) * inch;
      const lo = 18.5 * (b.cm / 100) ** 2, hi = 24.9 * (b.cm / 100) ** 2;
      k.panel('IDEAL WEIGHT', k.ui.h('Healthy weight', `${r0(b.cm)} cm (${ftIn(b.cm)}) · ${f ? 'female' : 'male'}`) + k.ui.big(`${r0(lo)}–${r0(hi)}`, 'kg')
        + k.ui.bars([['Devine', devine], ['Robinson', robinson], ['Miller', miller], ['Hamwi', hamwi]].map(([l, v]) => ({ label: l, value: v, show: `${r1(v)} kg · ${stLb(v)}` })))
        + k.ui.note('The range is a BMI of 18.5 to 24.9. Frame, muscle and age all shift the real answer.'));
      return k.say(`For ${ftIn(b.cm).replace(' ft ', ' foot ').replace(/ 0 in$/, '').replace(' in', '')}, a healthy weight is roughly ${r0(lo)} to ${r0(hi)} kilos.`);
    },
  },
  {
    id: 'hl_water', name: 'Water intake',
    desc: 'How much water to drink a day, adjusted for weight, exercise and heat.',
    re: /^(?:how much water should i (?:drink|have)(?: a day| per day| daily| today)?|(?:daily )?water intake|hydration (?:needs|target|calculator))(?: (?:for|if i(?:'m| am)?(?: weigh)?|i(?:'m| am)|with))?(?: (.+))?$/,
    examples: ['how much water should i drink a day', 'water intake for 90 kg', 'how much water should i drink if i weigh 60 kg and exercise for an hour'],
    async run(m, k) {
      const b = body(m[1], k), kg = b.kg || 70, t = String(m[1] || '');
      const ex = dur(t) || (/\b(?:exercise|train|run|gym|workout)\b/.test(t) ? 1800 : 0), hot = /\bhot|heat|summer|tropical\b/.test(t);
      const base = kg * 33, extra = ex / 1800 * 350 + (hot ? 500 : 0), total = base + extra;
      k.panel('WATER', k.ui.h('Daily water', `${r0(kg)} kg${ex ? ` · ${spoken(ex)} of exercise` : ''}${hot ? ' · hot day' : ''}`) + k.ui.gauge(r0(total), 5000, 'ml a day', '#5ab4ff') + k.ui.big(r1(total / 1000), 'litres a day')
        + k.ui.kv([['Glasses (250 ml)', r0(total / 250)], ['Pints', r1(total / 568)], ['Fl oz (US)', r0(total / 29.57)], ['From exercise', r0(extra) + ' ml']])
        + k.ui.p('About a fifth usually comes from food. Pale straw-coloured urine means you are doing well.')
        + (b.kg ? '' : k.ui.note('No weight given, so I assumed 70 kg.')));
      return k.say(`About ${r1(total / 1000)} litres a day, sir, or roughly ${r0(total / 250)} glasses.`);
    },
  },
  {
    id: 'hl_hr_zones', name: 'Heart rate zones',
    desc: 'Training heart rate zones by age, with Karvonen if you give a resting pulse.',
    re: /^(?:my |what are my |calculate (?:my )?)?(?:heart rate|hr|training|pulse) zones?(?: (?:for|at)(?: age)?| i(?:'m| am))?(?: (.+))?$|^(?:what(?:'s| is) my )?max(?:imum)? heart rate(?: (?:for|at)(?: age)?| i(?:'m| am))?(?: (.+))?$/,
    examples: ['heart rate zones for age 40', 'my heart rate zones i am 35 years old resting 60', 'max heart rate for 50 year old', 'training zones'],
    async run(m, k) {
      const txt = m[1] || m[2] || '', b = body(txt, k);
      const lead = txt.match(/^(?:age )?(\d{2})\b(?!\s*(?:kg|cm|bpm))/), age = lead ? +lead[1] : b.age;
      if (lead) k.store.set('hl.body', { ...k.store.get('hl.body', {}), age });
      if (!age) throw need('age', 'heart rate zones for age 40');
      const rest = +((txt.match(/rest(?:ing)?(?: heart rate| pulse| hr)?(?: of| is)? (\d{2,3})/) || [])[1] || 0);
      const max = 208 - 0.7 * age;
      const Z = [['Zone 1 · recovery', .5, .6], ['Zone 2 · endurance', .6, .7], ['Zone 3 · tempo', .7, .8], ['Zone 4 · threshold', .8, .9], ['Zone 5 · maximum', .9, 1]];
      const hr = p => rest ? rest + (max - rest) * p : max * p;
      k.panel('HEART RATE ZONES', k.ui.h('Heart rate zones', `Age ${age}${rest ? ` · resting ${rest} bpm (Karvonen)` : ''} · max ${r0(max)} bpm (Tanaka)`) + k.ui.gauge(r0(max), 220, 'bpm max', '#ff6b6b') + k.ui.big(r0(max), 'bpm max')
        + `<style>@keyframes hlBeat{0%,100%{transform:scale(1)}15%{transform:scale(1.25)}30%{transform:scale(1)}45%{transform:scale(1.15)}}</style><div style="display:flex;height:34px;margin:10px 0;border:1px solid color-mix(in srgb,var(--c) 35%,transparent)">${Z.map(([l, a, z], i) => `<div title="${k.esc(l)}" style="flex:1;display:grid;place-items:center;background:${['#5ab4ff', '#7dffb0', '#ffd166', '#ff9f5a', '#ff6b6b'][i]};color:#000;font:700 11px Orbitron,sans-serif;transform-origin:left;animation:pkGrow .6s ${(i * .12).toFixed(2)}s both${i === 1 ? ',hlBeat 1.1s 1s infinite' : ''}">Z${i + 1} · ${r0(hr(a))}</div>`).join('')}</div>`
        + k.ui.bars(Z.map(([l, a, z]) => ({ label: l, value: hr(z), show: `${r0(hr(a))}–${r0(hr(z))} bpm` })))
        + k.ui.p('Most training should sit in zone 2: you can still hold a conversation.') + k.ui.note('Estimates; a lab or field test gives your true maximum.'));
      return k.say(`At ${age}, your maximum heart rate is about ${r0(max)}. Zone 2, for steady endurance, is ${r0(hr(.6))} to ${r0(hr(.7))} beats a minute.`);
    },
  },
  {
    id: 'hl_pace', name: 'Running pace calculator',
    desc: 'Pace per km and per mile for a target time, with splits and race predictions.',
    re: /^(?:what )?pace (?:do i need |is needed |for |to run |to do )?(?:for |to run )?(?:an? |the )?(5k|10k|15k|half marathon|marathon|half|mile|1 mile|10 mile|50k|\d+(?:\.\d+)? ?(?:k|km|kms|miles?|mi)) (?:in|under|of|at) (.+)$|^(?:running )?pace (?:for|of) (?:an? )?(.+?) (5k|10k|15k|half marathon|marathon|half|mile|10 mile|50k|\d+(?:\.\d+)? ?(?:k|km|miles?))$/,
    examples: ['pace for a 5k in 25 minutes', 'what pace do i need for a marathon in 3 hours 30', 'pace for a 1:45:00 half marathon', 'pace to run 10k in 50 minutes'],
    async run(m, k) {
      const dk = km(m[1] || m[4]), sec = dur(m[2] || m[3]);
      if (!dk || !sec) throw new Error('I need a distance and a time, for example: pace for a 10k in 50 minutes');
      const pk = sec / dk, pm = pk * 1.609344;
      const splits = []; for (let i = 1; i <= Math.floor(dk); i += dk > 21 ? 5 : 1) splits.push([i + ' km', fmt(pk * i)]); if (splits[splits.length - 1]?.[0] !== dk + ' km') splits.push([r1(dk) + ' km', fmt(sec)]);
      const pred = [['5k', 5], ['10k', 10], ['Half marathon', 21.0975], ['Marathon', 42.195]].map(([l, d]) => ({ label: l, value: sec * (d / dk) ** 1.06 / 60, show: fmt(sec * (d / dk) ** 1.06) }));
      k.panel('PACE', k.ui.h('Running pace', `${r1(dk)} km in ${fmt(sec)}`) + k.ui.big(fmt(pk), 'per km')
        + k.ui.kv([['Per mile', fmt(pm)], ['Speed', r1(dk / sec * 3600) + ' km/h'], ['Speed', r1(dk / 1.609344 / sec * 3600) + ' mph'], ['400 m lap', fmt(pk * 0.4)]])
        + k.ui.table(['Split', 'Time'], splits.slice(0, 22)) + k.ui.p('Equivalent race times (Riegel)') + k.ui.bars(pred));
      return k.say(`You'll need ${spoken(pk)} per kilometre, or ${spoken(pm)} per mile.`);
    },
  },
  {
    id: 'hl_race_time', name: 'Finish time from pace',
    desc: 'How long a distance takes at a given pace per km or mile.',
    re: /^(?:how long (?:will it take|does it take|would it take) to (?:run|do|jog) |finish time for |race time for )(?:an? |the )?(5k|10k|15k|half marathon|marathon|half|mile|10 mile|50k|\d+(?:\.\d+)? ?(?:k|km|kms|miles?|mi)) (?:at|with)(?: an?)? (\d+(?::\d{2})?|\d+ min(?:ute)?s?(?: \d+(?: sec(?:ond)?s?)?)?) ?(?:min(?:ute)?s? )?(?:per|a|\/) ?(km|kilomet(?:er|re)|mile|mi)(?: pace)?$/,
    examples: ['how long will it take to run a marathon at 5:30 per km', 'finish time for 10k at 8 minutes per mile', 'how long does it take to run a half marathon at 6:00 per km'],
    async run(m, k) {
      const dk = km(m[1]); let p = /:/.test(m[2]) ? dur(m[2]) : dur(/min/.test(m[2]) ? m[2] : m[2] + ' min');
      if (!dk || !p) throw new Error('I need a distance and a pace, for example: how long to run a 10k at 5:30 per km');
      const perKm = /mi/.test(m[3]) ? p / 1.609344 : p, tot = perKm * dk;
      k.panel('FINISH TIME', k.ui.h('Finish time', `${r1(dk)} km at ${fmt(perKm)} per km (${fmt(perKm * 1.609344)} per mile)`) + k.ui.big(fmt(tot), 'h:m:s')
        + k.ui.bars([['5k', 5], ['10k', 10], ['Half marathon', 21.0975], ['Marathon', 42.195]].map(([l, d]) => ({ label: l, value: perKm * d, show: fmt(perKm * d) }))));
      return k.say(`At that pace you'd finish in ${spoken(tot)}.`);
    },
  },
  {
    id: 'hl_burn', name: 'Calories burned',
    desc: 'Calories burned by an activity for a duration, from MET values.',
    re: /^(?:how many )?calories (?:burned|burnt|do i burn|does|will i burn|would i burn)(?: by| from| when| while| in)? (.+?)(?: burn)?(?: (?:for|in) (an? hour|half an hour|\d+(?:\.\d+)? ?(?:h|hrs?|hours?|m|mins?|minutes?)(?: \d+ ?(?:m|mins?|minutes?))?))?$/,
    examples: ['calories burned running for 30 minutes', 'how many calories do i burn swimming for an hour', 'calories burned cycling for 45 minutes', 'how many calories do i burn walking for 1 hour'],
    async run(m, k) {
      const act = MET.find(([, , re]) => re.test(m[1]));
      if (!act) throw new Error(`I don't have a figure for ${m[1]}. Try running, cycling, swimming, walking, yoga or weightlifting`);
      const tt = m[2] || '1 hour', sec = /half an hour/.test(tt) ? 1800 : /^an? hour/.test(tt) ? 3600 : dur(tt) || 3600;
      const b = body('', k), kg = b.kg || 70, kcal = act[1] * kg * sec / 3600;
      const others = MET.filter(x => x !== act && x[0] !== 'sleeping').sort((a, c) => c[1] - a[1]).slice(0, 7);
      k.panel('CALORIES BURNED', k.ui.h(`${k.cap(act[0])} · ${spoken(sec)}`, `${r0(kg)} kg · MET ${act[1]}`) + k.ui.gauge(r0(kcal), Math.max(1000, kcal), 'kcal burned', '#ff9f5a') + k.ui.big(r0(kcal), 'kcal')
        + k.ui.p('Same time, other activities') + k.ui.bars([act, ...others].map(([l, v]) => ({ label: k.cap(l), value: v * kg * sec / 3600, show: r0(v * kg * sec / 3600) + ' kcal' })))
        + (b.kg ? '' : k.ui.note('Assuming 70 kg. Say "bmi for 80 kg 180 cm" and I will remember your weight.')) + k.ui.note('MET values from the Compendium of Physical Activities; real burn varies with effort.'));
      return k.say(`${k.cap(act[0])} for ${spoken(sec)} burns roughly ${r0(kcal)} calories.`);
    },
  },
  {
    id: 'hl_steps', name: 'Steps to distance',
    desc: 'Converts steps to distance, time and calories.',
    re: /^(?:how (?:far|many (?:km|kilometres|kilometers|miles)) is |how long (?:is|does it take to walk) |convert )?(\d[\d,]*) steps(?: (?:in|to) (?:km|kilometres|kilometers|miles|distance|calories))?$/,
    examples: ['how far is 10000 steps', '8000 steps in km', 'how long does it take to walk 5000 steps'],
    async run(m, k) {
      const steps = +m[1].replace(/,/g, ''), b = body('', k), stride = (b.cm || 170) * 0.414 / 100, d = steps * stride / 1000, kg = b.kg || 70;
      k.panel('STEPS', k.ui.h(`${steps.toLocaleString('en-GB')} steps`, `Stride ${r0(stride * 100)} cm`) + k.ui.gauge(steps, Math.max(10000, steps), steps >= 10000 ? 'goal reached' : 'of 10,000 goal', steps >= 10000 ? '#7dffb0' : '#ffd166') + k.ui.big(r1(d), 'km')
        + k.ui.kv([['Miles', r1(d / 1.609)], ['Walking time', spoken(steps / 100 * 60)], ['Calories', r0(3.5 * kg * steps / 100 / 60)]]) + k.ui.note('Stride estimated as 41 percent of height.'));
      return k.say(`${steps.toLocaleString('en-GB')} steps is about ${r1(d)} kilometres, or ${r1(d / 1.609)} miles.`);
    },
  },
  {
    id: 'hl_one_rep', name: 'One-rep max',
    desc: 'Estimated one-rep max from a set, with a percentage table.',
    re: /^(?:what(?:'s| is) my )?(?:one rep max|1 ?rep max|1rm|max lift)(?: (?:for|from|if i (?:lift|can do)))? (\d+(?:\.\d+)?) ?(kg|kgs|kilos?|lbs?|pounds?)? (?:for|x|times) (\d+)(?: reps?)?$/,
    examples: ['one rep max 100 kg for 5 reps', '1rm 225 lbs x 3', 'what is my one rep max if i lift 60 kg for 10 reps'],
    async run(m, k) {
      const w = n(m[1]), u = /lb|pound/.test(m[2] || '') ? 'lb' : 'kg', reps = +m[3];
      if (reps < 1 || reps > 30) throw new Error('give me a set of between 1 and 30 reps');
      const epley = reps === 1 ? w : w * (1 + reps / 30), brzycki = reps === 1 ? w : w * 36 / (37 - reps), orm = (epley + brzycki) / 2;
      k.panel('ONE-REP MAX', k.ui.h('Estimated one-rep max', `${w} ${u} × ${reps}`) + k.ui.big(r1(orm), u)
        + k.ui.table(['% of max', 'Weight', 'About'], [[100, 1], [95, 2], [90, 4], [85, 6], [80, 8], [75, 10], [70, 12], [65, 15], [60, 20]].map(([p, r]) => [p + ' %', r1(orm * p / 100) + ' ' + u, r + ' reps']))
        + k.ui.note('Average of Epley and Brzycki. Use a spotter for true maximal lifts.'));
      return k.say(`Your estimated one-rep max is about ${r0(orm)} ${u === 'kg' ? 'kilos' : 'pounds'}.`);
    },
  },
  {
    id: 'hl_sleep', name: 'Sleep cycle calculator',
    desc: 'Best times to fall asleep or wake up, in 90-minute cycles.',
    re: /^(?:if i (?:wake|get up|need to (?:wake|get up)|have to (?:wake|get up))(?: up)? at (.+?) when should i (?:go to )?(?:sleep|bed)|when should i (?:go to )?(?:sleep|bed)(?: to (?:wake|get) up)? (?:at|for|by) (.+)|(?:what time should i go to bed|bedtime) (?:to wake (?:up )?at|for|if i wake (?:up )?at) (.+)|(?:if i (?:go to )?(?:sleep|bed) (?:now|at (.+?)) when should i (?:wake|get) up|when should i wake up if i (?:sleep|go to bed) (?:now|at (.+))))$/,
    examples: ['if i wake at 6:30 when should i sleep', 'when should i go to bed to wake up at 7', 'if i go to bed now when should i wake up', 'bedtime to wake at 5:45 am'],
    async run(m, k) {
      const parse = s => { const x = String(s).trim().match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|in the morning|at night|in the evening)?$/); if (!x) return null; let h = +x[1] % 12; if (/pm|night|evening/.test(x[3] || '') || (!x[3] && +x[1] === 12)) h += 12; if (!x[3] && +x[1] > 12) h = +x[1]; return h * 60 + (+x[2] || 0) };
      const show = mins => { mins = ((mins % 1440) + 1440) % 1440; const h = Math.floor(mins / 60), mm = mins % 60; return `${h % 12 || 12}:${String(mm).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}` };
      const wake = m[1] || m[2] || m[3];
      let rows, head, say;
      if (wake) {
        const w = parse(wake); if (w == null) throw new Error(`I didn't catch the time ${wake}`);
        rows = [6, 5, 4, 3].map(c => [show(w - c * 90 - 15), `${c} cycles`, `${c * 1.5} h sleep`]);
        head = `To wake at ${show(w)}`; say = `To wake at ${show(w)}, aim to be asleep by ${rows[1][0]} or ${rows[0][0]}. I've allowed fifteen minutes to drift off.`;
      } else {
        const now = new Date(), s = m[4] || m[5] ? parse(m[4] || m[5]) : now.getHours() * 60 + now.getMinutes();
        if (s == null) throw new Error("I didn't catch that time");
        rows = [6, 5, 4, 3].map(c => [show(s + 15 + c * 90), `${c} cycles`, `${c * 1.5} h sleep`]);
        head = `Sleeping at ${show(s)}`; say = `If you're in bed at ${show(s)}, set the alarm for ${rows[1][0]} or ${rows[0][0]}, to wake between cycles.`;
      }
      k.panel('SLEEP CYCLES', k.ui.h(head, 'Each cycle lasts about 90 minutes; waking between them feels easier.') + k.ui.big(rows[1][0], wake ? 'lights out' : 'alarm')
        + k.ui.table([wake ? 'Fall asleep by' : 'Wake at', 'Cycles', 'Sleep'], rows) + k.ui.note('Adults need 7 to 9 hours: 5 or 6 cycles is ideal.'));
      return k.say(say);
    },
  },
  {
    id: 'hl_breathe', name: 'Breathing exercise',
    desc: 'An animated guided breathing exercise: box, 4-7-8 or coherent breathing.',
    re: /^(?:start (?:a |the )?|let'?s do (?:a |some )?|guide me through (?:a |some )?|do (?:a |some )?)?(box breathing|4 ?7 ?8 breathing|coherent breathing|calm breathing|breathing exercises?|breathe with me|help me breathe|deep breathing|calming breaths?)(?: exercise)?(?: for (\d+) minutes?)?$/,
    examples: ['box breathing', 'start a breathing exercise', '4 7 8 breathing', 'breathe with me for 3 minutes'],
    async run(m, k) {
      const kind = /4 ?7 ?8/.test(m[1]) ? '478' : /coherent/.test(m[1]) ? 'coh' : 'box';
      const P = { box: ['Box breathing', [['Breathe in', 4, 1], ['Hold', 4, 1], ['Breathe out', 4, 0], ['Hold', 4, 0]]], 478: ['4-7-8 breathing', [['Breathe in', 4, 1], ['Hold', 7, 1], ['Breathe out', 8, 0]]], coh: ['Coherent breathing', [['Breathe in', 5.5, 1], ['Breathe out', 5.5, 0]]] }[kind];
      const mins = Math.min(+(m[2] || 2), 20), cycle = P[1].reduce((a, s) => a + s[1], 0);
      const wb = k.panel('BREATHE', `${k.ui.h(P[0], P[1].map(s => `${s[0].toLowerCase()} ${s[1]}`).join(' · ') + ` · ${mins} min`)}
        <div style="display:flex;flex-direction:column;align-items:center;gap:14px;margin:14px 0">
          <div class="hl-orb" style="width:min(240px,55cqw);aspect-ratio:1;border-radius:50%;border:2px solid var(--c);box-shadow:0 0 40px var(--c),inset 0 0 40px var(--c);background:radial-gradient(circle,color-mix(in srgb,var(--c) 35%,transparent),transparent 70%);transform:scale(.55);transition:transform 4s ease-in-out"></div>
          <div class="hl-say" style="font:700 clamp(20px,5cqw,34px) Orbitron,sans-serif;color:#fff;text-shadow:0 0 14px var(--c)">Get comfortable</div>
          <div class="hl-count sub" style="font-size:22px"></div>
        </div>${k.ui.note('Stop if you feel dizzy. Breathe through the nose if you can.')}`, 'breathe');
      if (isDom() && wb && wb.querySelector) {
        const orb = wb.querySelector('.hl-orb'), say = wb.querySelector('.hl-say'), cnt = wb.querySelector('.hl-count');
        if (orb && say && cnt) {
          const end = Date.now() + mins * 60000 + 3000; let step = -1, left = 0, scale = .55;
          const tick = () => {
            if (!orb.isConnected || Date.now() > end) { clearInterval(iv); if (orb.isConnected) { say.textContent = 'Well done'; cnt.textContent = ''; orb.style.transform = 'scale(.7)' } return }
            if (left <= 0) { step = (step + 1) % P[1].length; const [label, secs, big] = P[1][step]; left = secs; say.textContent = label; orb.style.transitionDuration = secs + 's'; if (label !== 'Hold') { scale = big ? 1 : .55; orb.style.transform = `scale(${scale})` } }
            cnt.textContent = Math.ceil(left); left -= 1;
          };
          const iv = setInterval(tick, 1000); setTimeout(tick, 2500);
        }
      }
      return k.say(`Let's do ${P[0].toLowerCase()} for ${mins} minutes. Follow the circle, sir.`);
    },
  },
  {
    id: 'hl_stretch', name: 'Stretch routine',
    desc: 'A short guided stretch routine for your back, neck, hips, legs, shoulders or desk.',
    re: /^(?:give me |start |do )?(?:an? )?(?:(?:quick|short|morning|evening|daily|full body) )?(?:stretch(?:es|ing)?(?: routine| session)?|mobility routine)(?: for (?:my |the |a )?(.+))?$|^(?:desk|office|lower back|back|neck|hip|leg|shoulder|runner'?s?) stretch(?:es|ing)?(?: routine)?$/,
    examples: ['stretch routine', 'stretches for lower back', 'desk stretches', 'stretching for my hips'],
    async run(m, k) {
      const t = m[1] || m[0];
      const key = (STRETCH_ALIAS.find(([re]) => re.test(t)) || [, 'full body'])[1];
      const list = STRETCH[key];
      k.panel('STRETCH · ' + key, k.ui.h(`${k.cap(key)} stretch routine`, `${list.length} moves · about ${Math.round(list.length * 1.1)} minutes`)
        + k.ui.list(list.map(([title, meta, sub]) => ({ title, sub, meta })))
        + k.ui.chips(Object.keys(STRETCH).filter(x => x !== key).map(x => 'stretches for ' + x)) + k.ui.note('Ease in, breathe, never bounce. Stop if anything hurts sharply.'));
      return k.say(`Here's a ${key} routine, ${list.length} moves. Start with ${list[0][0].toLowerCase()}, ${list[0][1]}.`);
    },
  },
  {
    id: 'hl_first_aid', name: 'First aid',
    desc: 'First aid basics for burns, bleeding, choking, CPR, sprains, stroke and more.',
    re: /^(?:first aid (?:for|on) (?:a |an |the )?(.+)|first aid|how (?:do i|to|should i) (?:treat|help with|deal with) (?:a |an |the |someone (?:with|having) (?:a |an )?)?(.+)|what (?:do i|to|should i) do (?:if|when) (?:someone |somebody |a person )?(?:is |has |gets |got |are )?(?:a |an )?(.+)|how (?:do i|to) (?:do|perform|give) cpr|cpr)$/,
    examples: ['first aid for burns', 'how to treat a sprain', 'what to do if someone is choking', 'how to do cpr'],
    async run(m, k) {
      const t = m[1] || m[2] || m[3] || (/cpr/.test(m[0]) ? 'cpr' : '');
      const key = faKey(t);
      if (!key) {
        k.panel('FIRST AID', k.ui.h('First aid', 'In an emergency call 999 (UK), 112 (EU) or 911 (US) first.') + k.ui.chips(Object.keys(FIRST_AID).map(x => 'first aid for ' + x)));
        return k.say(t ? `I don't have first aid notes for ${t}. If it's serious, call emergency services now.` : 'Which emergency, sir? If it is serious, call emergency services now.');
      }
      const [title, steps] = FIRST_AID[key];
      k.panel('FIRST AID · ' + title, `<div class="big down" style="font-size:clamp(18px,4.5cqw,28px)">CALL 999 · 112 · 911 IF SERIOUS</div>` + k.ui.h(title, 'Basic first aid')
        + k.ui.list(steps.map((s, i) => ({ title: `${i + 1}. ${s}` })))
        + k.ui.note('General guidance only, not a substitute for training or professional medical help. If in doubt, call emergency services.'));
      return k.say(`${title}. First: ${steps[0]} If it's serious, call emergency services.`);
    },
  },
  {
    id: 'hl_medicine', name: 'Medicine information',
    desc: 'What a medicine is for, its active ingredient, warnings and dosage label (openFDA, US labels).',
    re: /^(?:medicine|medication|drug|tablet|pill) (?:info|information|facts|label|leaflet)(?: (?:on|for|about))? (.+)$|^(?:side effects|warnings|dosage|dose|uses) (?:of|for) (.+)$|^what (?:is|are) (.+?) (?:used|prescribed|taken|good) for$/,
    examples: ['medicine info ibuprofen', 'side effects of tylenol', 'what is zyrtec used for', 'drug information on loratadine'],
    async run(m, k) {
      const q = (m[1] || m[2] || m[3]).replace(/^(?:the|a|an) /, '').replace(/ (?:tablets?|pills?|capsules?)$/, '').trim();
      const qq = q.replace(/"/g, '');
      k.status('READING THE LABEL');
      const d = await k.get(`https://api.fda.gov/drug/label.json?search=${['brand_name', 'generic_name', 'substance_name'].map(f => `openfda.${f}:${encodeURIComponent(`"${qq}"`)}`).join('+')}&limit=5`, { ttl: 86400 }).catch(e => { if (/404/.test(e.message)) throw new Error(`I couldn't find a label for ${q}. Try the generic name, such as paracetamol's American name, acetaminophen`); throw e });
      const rs = d.results || []; const r = rs.find(x => x.indications_and_usage) || rs[0]; if (!r) throw new Error(`I couldn't find a label for ${q}`);
      const o = r.openfda || {}, clip = (a, nch = 600) => { const s = k.strip(Array.isArray(a) ? a.join(' ') : a || '').replace(/\s+/g, ' ').trim(); return s.length > nch ? s.slice(0, nch).replace(/\s\S*$/, '') + '…' : s };
      const uses = clip(r.indications_and_usage || r.purpose, 500).replace(/^(?:\d+\s*)?(?:indications and usage|uses)\s*/i, '');
      k.panel('MEDICINE · ' + (o.brand_name?.[0] || q), `<div class="big down" style="font-size:clamp(16px,4cqw,24px)">NOT MEDICAL ADVICE</div>`
        + k.ui.h(o.brand_name?.[0] || k.cap(q), [o.generic_name?.[0], o.manufacturer_name?.[0]].filter(Boolean).join(' · '))
        + k.ui.kv([['Type', (o.product_type?.[0] || '').replace('HUMAN ', '').toLowerCase()], ['Route', (o.route || []).join(', ').toLowerCase()], ['Active', clip(r.active_ingredient, 80).replace(/^active ingredients?\s*(\(in each[^)]*\))?\s*/i, '')]])
        + (uses ? `<h3 style="font-size:16px">Uses</h3>` + k.ui.p(uses) : '')
        + (r.warnings || r.boxed_warning ? `<h3 style="font-size:16px">Warnings</h3>` + k.ui.p(clip(r.boxed_warning || r.warnings, 700)) : '')
        + (r.dosage_and_administration ? `<h3 style="font-size:16px">Directions</h3>` + k.ui.p(clip(r.dosage_and_administration, 500)) : '')
        + k.ui.note('From the US FDA product label. Not medical advice: always read your own packet and ask a pharmacist or doctor before taking any medicine.'));
      const short = uses.split(/\s*:/)[0].split(/(?<=[.;])\s/)[0].slice(0, 150).replace(/[;.,•]+$/, '').replace(/\s+(?:due to|such as|of|for|the)$/i, '').trim();
      const gen = (o.generic_name?.[0] || '').toLowerCase();
      return k.say(`${k.cap(q)}${gen && !gen.includes(q.toLowerCase()) ? `, or ${gen}` : ''}: ${short ? 'the label says it ' + short.toLowerCase().replace(/^(?:it |this (?:product|medicine|drug) )?(?:is )?/, '') : 'the label is on screen'}. Do check with a pharmacist, sir; this isn't medical advice.`);
    },
  },
  {
    id: 'hl_exercises', name: 'Exercise library',
    desc: 'Exercises for a muscle group or body part, with equipment (wger).',
    re: /^(?:give me |list |find |suggest )?(?:some |good |the best )?(?:exercises|workouts?|moves|gym exercises) (?:for|to (?:train|work|build|strengthen|tone)) (?:my |the |your )?(abs|core|stomach|arms|back|calves|cardio|chest|pecs|legs|shoulders|biceps|triceps|glutes|bum|butt|hamstrings|quads|quadriceps|lats|traps|obliques|delts)(?: (?:with|using) (?:an? |my )?(.+))?$/,
    examples: ['exercises for chest', 'exercises for my glutes', 'workouts for abs', 'exercises to build biceps with dumbbells'],
    async run(m, k) {
      const part = m[1], cat = WGER_CAT[part], mus = WGER_MUSCLE[part];
      k.status('OPENING THE EXERCISE LIBRARY');
      const d = await k.get(`https://wger.de/api/v2/exerciseinfo/?limit=100&${cat ? 'category=' + cat : 'muscles=' + mus}`, { ttl: 86400 });
      let ex = (d.results || []).map(x => ({ x, t: (x.translations || []).find(t => t.language === 2) })).filter(e => e.t && e.t.name);
      const eq = (m[2] || '').replace(/s$/, '');
      if (eq) { const f = ex.filter(e => e.x.equipment.some(q => q.name.toLowerCase().includes(eq.slice(0, 5)))); if (f.length) ex = f }
      const seen = new Set(); ex = ex.filter(e => { const key = e.t.name.toLowerCase(); if (seen.has(key)) return false; seen.add(key); return true });
      ex.sort((a, b) => (b.x.images.length - a.x.images.length) || a.t.name.localeCompare(b.t.name));
      if (!ex.length) throw new Error(`I found no exercises for ${part}`);
      const pick = ex.slice(0, 14);
      k.panel('EXERCISES · ' + part, k.ui.h(`Exercises for ${part}${eq ? ' with ' + m[2] : ''}`, `${ex.length} in the library`)
        + k.ui.list(pick.map(e => ({ title: e.t.name, sub: [e.x.category?.name, e.x.muscles.map(mm => mm.name_en || mm.name).filter(Boolean).join(', '), e.x.equipment.map(q => q.name).join(', ')].filter(Boolean).join(' · '), img: e.x.images[0]?.image, href: `https://wger.de/en/exercise/${e.x.id}/view-base` })))
        + k.ui.note('Warm up first and keep good form. Source: wger.de'));
      return k.say(`For ${part}, try ${pick.slice(0, 3).map(e => e.t.name.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' and $1')}. ${ex.length > 3 ? `Another ${ex.length - 3} are on screen.` : ''}`);
    },
  },
];
export default skills;
