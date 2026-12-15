// Fun pack: jokes, facts, animal pictures, quotes, pop-culture lookups and other light relief.
// All APIs are free, keyless and send CORS headers. Everything is kept family-friendly.
export const category = 'fun';

const an = w => /^[aeiou]/i.test(w) ? 'an' : 'a';
// DummyJSON quotes Arrive In Title Case; turn them back into sentences when they do.
const sentence = t => (t.match(/\b[A-Z]/g) || []).length > t.split(' ').length * 0.7 ? t.toLowerCase().replace(/(^|[.!?]\s+)([a-z])/g, (x, a, b) => a + b.toUpperCase()).replace(/\bi\b/g, 'I').replace(/\bi'/g, "I'") : t;
const JOKE_FLAGS = 'safe-mode&blacklistFlags=nsfw,religious,political,racist,sexist,explicit';
const tellJoke = async (k, cat, title) => {
  k.status('FETCHING A JOKE');
  const j = await k.get(`https://v2.jokeapi.dev/joke/${cat}?${JOKE_FLAGS}`, { ttl: 0 });
  if (j.error) throw new Error('the joke archive is closed for refurbishment');
  const html = j.type === 'twopart' ? k.ui.quote(j.setup) + k.ui.p('… ' + j.delivery) : k.ui.quote(j.joke);
  k.panel(title, html + k.ui.chips(['another ' + (cat === 'Any' ? 'joke' : cat === 'Pun' ? 'pun' : 'programming joke'), 'dad joke']), 'fun');
  return k.say(j.type === 'twopart' ? `${j.setup} ... ${j.delivery}` : j.joke);
};

const KNOCK = [
  ['Lettuce', 'Lettuce in, it\'s cold out here!'], ['Boo', 'No need to cry, it\'s only a joke.'], ['Olive', 'Olive you, and I don\'t care who knows it.'],
  ['Cow says', 'No, a cow says moo.'], ['Tank', 'You\'re welcome.'], ['Atch', 'Bless you.'], ['Interrupting cow', 'Moo!'],
  ['Annie', 'Annie thing you can do, I can do better.'], ['Harry', 'Harry up and answer the door!'], ['Wooden shoe', 'Wooden shoe like to hear another joke?'],
  ['Figs', 'Figs the doorbell, it\'s broken.'], ['Ice cream', 'Ice cream every time I see a ghost!'], ['Nobel', 'No bell, that\'s why I knocked.'],
  ['Spell', 'W, H, O.'], ['Justin', 'Justin time for dinner.'], ['Dishes', 'Dishes your butler, open up.'],
];
const AFFIRM = [
  'You are more capable than you give yourself credit for.', 'Today, you are allowed to be proud of small victories.', 'Your ideas are worth sharing.',
  'You have survived every bad day so far. That is a perfect record.', 'You are learning, and learning is never wasted.', 'You bring something to the room nobody else can.',
  'Progress, not perfection.', 'You are calm, focused and quite magnificent.', 'Rest is productive too.', 'You deserve the kindness you give to others.',
  'Your curiosity is a superpower.', 'You can do hard things, and you have before.', 'Mistakes are simply data with feelings attached.', 'You are exactly where you need to be to take the next step.',
  'You are enough, precisely as you are.', 'Your future self is grateful for what you do today.',
];
const COMPLIMENTS = [
  'Your taste in artificial intelligence is impeccable.', 'You have the sort of laugh that makes rooms brighter.', 'If you were a vegetable, you would be a cute-cumber.',
  'You make debugging look like an art form.', 'Your questions are sharper than my best kitchen knives.', 'Frankly, the household runs better with you in it.',
  'You have impeccable timing. You called me just as I was getting bored.', 'Your curiosity is genuinely inspiring.', 'You are the human equivalent of a perfectly brewed cup of tea.',
  'Even your typos have charm.', 'You would make an excellent superhero. The cape is optional.', 'You are proof that good things come in human-shaped packages.',
  'Your kindness is a rare and excellent upgrade.', 'You light up my sensors, quite literally.', 'You are cooler than a server room in January.',
];
const INSULTS = [
  'You are the reason the instructions on shampoo bottles say rinse and repeat.', 'You have the navigational instincts of a Roomba with a hangover.',
  'Your playlist is a crime against the ears, but a charming one.', 'You are about as subtle as a brass band in a library.', 'I have seen toasters with better time management.',
  'You make a fine argument for autocorrect.', 'Your cooking could be classified as a science experiment.', 'You are the human equivalent of a loading spinner.',
  'If procrastination were an Olympic sport, you would turn up tomorrow.', 'You have the fashion sense of a startled scarecrow, but you wear it with confidence.',
  'You are as useful as a chocolate teapot, and twice as sweet.', 'Your sense of direction makes satnav weep quietly.', 'Your dance moves are best described as a software update gone wrong.',
];

const BREEDS = 'husk(?:y|ies)|corgi|pug|labrador|lab|beagle|poodle|dachshund|shiba(?: inu)?|golden retriever|retriever|chihuahua|dalmatian|samoyed|german shepherd|border collie|collie|french bulldog|bulldog|boxer|rottweiler|greyhound|whippet|terrier|spaniel|akita|malamute|pomeranian|schnauzer|doberman|great dane|newfoundland|labradoodle|cockapoo|shih tzu|maltese|vizsla|weimaraner|bernese(?: mountain dog)?|sheepdog|mastiff|basset(?: hound)?|bloodhound|saint bernard|st bernard|papillon|pekinese|chow|airedale|westie|sheltie|staffie|cavapoo|pitbull|shiba';
const DOG_ALIAS = { lab: 'labrador', huskies: 'husky', staffie: 'terrier/staffordshire', westie: 'terrier/westhighland', sheltie: 'sheepdog/shetland', saintbernard: 'stbernard', shibainu: 'shiba', bernese: 'mountain/bernese', bernesemountaindog: 'mountain/bernese', basset: 'hound/basset', bassethound: 'hound/basset', bloodhound: 'hound/blood', greatdane: 'dane/great', frenchbulldog: 'bulldog/french', goldenretriever: 'retriever/golden', airedale: 'terrier/airedale', cavapoo: 'cockapoo', shihtzu: 'shihtzu' };
async function dogPath(k, phrase) {
  let n = phrase.replace(/[^a-z]/g, ''); if (DOG_ALIAS[n]) return DOG_ALIAS[n];
  const all = (await k.get('https://dog.ceo/api/breeds/list/all', { ttl: 86400 })).message;
  for (const c of [n, n.replace(/s$/, ''), n.replace(/ies$/, 'y')]) for (const [b, subs] of Object.entries(all)) {
    if (c === b) return b;
    for (const s of subs) if (c === s + b || c === b + s) return b + '/' + s;
  }
  return null;
}

const ANIMAL_PRE = '(?:(?:show|send|give) me |i want to see |)(?:an? |some |another )?(?:random |cute |fluffy )?(?:(?:picture|photo|pic|image)s? of (?:an? |some )?(?:random |cute )?)?';
const PIC_SUF = '(?: (?:picture|photo|pic|image)s?)?';

const roman = n => { if (n < 1 || n > 3999) return null; const t = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]; let s = ''; for (const [v, r] of t) while (n >= v) { s += r; n -= v } return s };
const isPrime = n => { if (n < 2) return false; for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true };
const FAMOUS = {
  0: 'Zero was only accepted as a number in its own right around the 7th century, in India.', 1: 'One is neither prime nor composite, a number of rare independence.',
  3: 'Three is the only prime that is one less than a perfect square.', 7: 'Seven is the most commonly chosen "random" number by humans.',
  12: 'Twelve is the largest number with a single-syllable name in English.', 13: 'Fear of the number thirteen is called triskaidekaphobia.',
  42: 'Forty-two is, according to Douglas Adams, the answer to life, the universe and everything.', 100: 'A hundred is the sum of the first nine primes.',
  365: 'Three hundred and sixty-five is the sum of three consecutive squares, and of two more consecutive squares.', 1729: '1729 is the Hardy-Ramanujan number, the smallest expressible as the sum of two cubes in two different ways.',
  8: 'Eight is the largest cube in the Fibonacci sequence.', 9: 'Any number whose digits add up to a multiple of nine is itself divisible by nine.',
  64: 'There are sixty-four squares on a chess board.', 101: 'One hundred and one is the room in Orwell\'s Nineteen Eighty-Four that contains the worst thing in the world.',
  1000: 'A thousand is the smallest number containing the letter a when spelt out in English.', 2: 'Two is the only even prime number.', 10: 'Ten is the base of our number system, most likely because of our fingers.',
};

export const skills = [
  {
    id: 'fun_joke', name: 'Tell a joke', desc: 'A random family-friendly joke.',
    re: /^(?:tell me |give me |say |know any |got any |do you know )?(?:a |an |another |some )?(?:random |good |funny )?jokes?$|^make me laugh$/,
    examples: ['tell me a joke', 'make me laugh', 'another joke'],
    run: (m, k) => tellJoke(k, 'Any', 'JOKE'),
  },
  {
    id: 'fun_dadjoke', name: 'Dad joke', desc: 'A groan-worthy dad joke from icanhazdadjoke.',
    re: /^(?:tell me |give me |say )?(?:a |an |another |some )?(?:good |bad |terrible )?dad jokes?$/,
    examples: ['tell me a dad joke', 'dad joke', 'another dad joke'],
    async run(m, k) {
      k.status('CONSULTING THE DADS');
      const j = await k.get('https://icanhazdadjoke.com/', { ttl: 0, headers: { Accept: 'application/json' } });
      k.panel('DAD JOKE', k.ui.quote(j.joke) + k.ui.chips(['another dad joke', 'tell me a joke']), 'fun');
      return k.say(j.joke);
    },
  },
  {
    id: 'fun_progjoke', name: 'Programming joke', desc: 'A joke for developers.',
    re: /^(?:tell me |give me |say )?(?:a |an |another |some )?(?:programming|coding|developer|programmer|nerd|geek|computer) jokes?$/,
    examples: ['tell me a programming joke', 'coding joke', 'another programming joke'],
    run: (m, k) => tellJoke(k, 'Programming', 'PROGRAMMING JOKE'),
  },
  {
    id: 'fun_pun', name: 'Pun', desc: 'A pun, for better or worse.',
    re: /^(?:tell me |give me |say )?(?:a |an |another |some )?(?:good |bad |terrible )?puns?$/,
    examples: ['tell me a pun', 'another pun', 'give me a terrible pun'],
    run: (m, k) => tellJoke(k, 'Pun', 'PUN'),
  },
  {
    id: 'fun_chuck', name: 'Chuck Norris joke', desc: 'A Chuck Norris fact from chucknorris.io.',
    re: /^(?:tell me |give me |say )?(?:a |an |another |some )?chuck norris(?: jokes?| facts?)?$/,
    examples: ['tell me a chuck norris joke', 'chuck norris fact', 'chuck norris'],
    async run(m, k) {
      const cat = k.pick(['animal', 'career', 'dev', 'fashion', 'food', 'history', 'money', 'movie', 'music', 'science', 'sport', 'travel']);
      const j = await k.get('https://api.chucknorris.io/jokes/random?category=' + cat, { ttl: 0 });
      k.panel('CHUCK NORRIS', k.ui.img(j.icon_url || 'https://api.chucknorris.io/img/avatar/chuck-norris.png', 'Chuck Norris').replace('class="hero"', 'class="hero" style="max-height:80px"') + k.ui.quote(j.value) + k.ui.chips(['another chuck norris joke']), 'fun');
      return k.say(j.value);
    },
  },
  {
    id: 'fun_knock', name: 'Knock knock joke', desc: 'A classic knock knock joke.',
    re: /^(?:tell me |give me |say )?(?:a |an |another )?knock[ -]knock(?: jokes?)?$/,
    examples: ['tell me a knock knock joke', 'knock knock'],
    async run(m, k) {
      const [who, punch] = k.pick(KNOCK);
      k.panel('KNOCK KNOCK', k.ui.p('Knock knock.') + k.ui.p('Who\'s there?') + k.ui.p(who + '.') + k.ui.p(who + ' who?') + k.ui.quote(punch) + k.ui.chips(['another knock knock joke']), 'fun');
      return k.say(`Knock knock. Who's there? ${who}. ${who} who? ${punch}`);
    },
  },
  {
    id: 'fun_fact', name: 'Random fact', desc: 'A random, delightfully useless fact.',
    re: /^(?:tell me |give me )?(?:a |an |another |some )?(?:random|useless|fun|interesting|weird|cool) facts?$|^tell me something (?:interesting|i don'?t know)$/,
    examples: ['tell me a random fact', 'fun fact', 'tell me something i don\'t know'],
    async run(m, k) {
      const f = await k.get('https://uselessfacts.jsph.pl/api/v2/facts/random?language=en', { ttl: 0 });
      const t = f.text.trim().replace(/\s+/g, ' ');
      k.panel('RANDOM FACT', k.ui.quote(t) + k.ui.note('Source: ' + (f.source || 'uselessfacts')) + k.ui.chips(['another random fact', 'cat fact']), 'fun');
      return k.say(t);
    },
  },
  {
    id: 'fun_catfact', name: 'Cat fact', desc: 'A fact about cats.',
    re: /^(?:tell me |give me )?(?:a |an |another |some )?(?:random )?(?:cat|kitty|kitten|feline) facts?$|^(?:tell me )?(?:a )?facts? about cats$/,
    examples: ['tell me a cat fact', 'cat facts', 'fact about cats'],
    async run(m, k) {
      const f = await k.get('https://catfact.ninja/fact', { ttl: 0 });
      k.panel('CAT FACT', k.ui.quote(f.fact) + k.ui.chips(['another cat fact', 'show me a cat']), 'fun');
      return k.say(f.fact);
    },
  },
  {
    id: 'fun_dogfact', name: 'Dog fact', desc: 'A fact about dogs.',
    re: /^(?:tell me |give me )?(?:a |an |another |some )?(?:random )?(?:dog|doggy|puppy|canine) facts?$|^(?:tell me )?(?:a )?facts? about dogs$/,
    examples: ['tell me a dog fact', 'dog facts', 'fact about dogs'],
    async run(m, k) {
      const f = await k.get('https://dogapi.dog/api/v2/facts?limit=1', { ttl: 0 });
      const t = f.data[0].attributes.body;
      k.panel('DOG FACT', k.ui.quote(t) + k.ui.chips(['another dog fact', 'show me a dog']), 'fun');
      return k.say(t);
    },
  },
  {
    id: 'fun_dog', name: 'Dog pictures', desc: 'Dog photos, by breed if you like (dog.ceo).',
    re: new RegExp(`^${ANIMAL_PRE}(?:(${BREEDS})(?:e?s)?(?: (?:dog|pupp(?:y|ie)|pup)s?)?|(?:dog|doggo|doggie|pupp(?:y|ie)|pup)s?)${PIC_SUF}$`),
    examples: ['show me a husky', 'golden retriever puppy', 'show me a dog', 'picture of a corgi', 'dog photos'],
    async run(m, k) {
      k.status('FETCHING A GOOD BOY');
      const path = m[1] ? await dogPath(k, m[1]) : null;
      const d = await k.get(`https://dog.ceo/api/${path ? 'breed/' + path : 'breeds'}/images/random/4`, { ttl: 0 });
      const pics = d.message;
      const breed = path ? path.split('/').reverse().join(' ') : (pics[0].match(/breeds\/([^/]+)/) || [, 'dog'])[1].split('-').reverse().join(' ');
      k.panel('DOGS · ' + breed, k.ui.img(pics[0], breed) + k.ui.grid(pics.slice(1).map(src => ({ src, href: src }))) + k.ui.chips(['show me a dog', 'dog fact']), 'fun');
      if (m[1] && !path) return k.say(`I couldn't find that breed, so here are some fine dogs of other persuasions.`);
      return k.say(k.pick([`A ${breed}, as requested. Very good dog.`, `Here is a ${breed}. Ten out of ten, would pat.`, `One ${breed}, delivered with the utmost dignity.`]));
    },
  },
  {
    id: 'fun_cat', name: 'Cat pictures', desc: 'A random cat picture (The Cat API).',
    re: new RegExp(`^${ANIMAL_PRE}(?:cat|cats|kitty|kitties|kitten|kittens)${PIC_SUF}$`),
    examples: ['show me a cat', 'cat picture', 'show me some kittens'],
    async run(m, k) {
      k.status('SUMMONING A CAT');
      let src;
      try { src = (await k.get('https://api.thecatapi.com/v1/images/search', { ttl: 0 }))[0].url } catch { src = (await k.get('https://cataas.com/cat?json=true', { ttl: 0 })).url }
      k.panel('CAT', k.ui.img(src, 'A cat') + k.ui.chips(['show me another cat', 'cat fact']), 'fun');
      return k.say(k.pick(['A cat, sir. It is judging you.', 'One cat, as requested. It refused to sign the release form.', 'Here is a cat. It appears to own the place.']));
    },
  },
  {
    id: 'fun_fox', name: 'Fox pictures', desc: 'A random fox (randomfox.ca).',
    re: new RegExp(`^${ANIMAL_PRE}(?:fox|foxes|floof)${PIC_SUF}$`),
    examples: ['show me a fox', 'fox picture', 'random fox'],
    async run(m, k) {
      const f = await k.get('https://randomfox.ca/floof/', { ttl: 0 });
      k.panel('FOX', k.ui.img(f.image, 'A fox') + k.ui.chips(['show me another fox', 'show me a duck']), 'fun');
      return k.say(k.pick(['A fox, looking suspiciously pleased with itself.', 'One fox. Do keep an eye on the chickens.']));
    },
  },
  {
    id: 'fun_duck', name: 'Duck pictures', desc: 'A random duck (random-d.uk images).',
    re: new RegExp(`^${ANIMAL_PRE}(?:duck|ducks|duckling|ducklings)${PIC_SUF}$`),
    examples: ['show me a duck', 'duck picture', 'random duck'],
    async run(m, k) {
      const n = 1 + (Math.random() * 559 | 0);
      k.panel('DUCK', k.ui.img(`https://random-d.uk/api/v2/${n}.jpg`, 'A duck') + k.ui.chips(['show me another duck', 'show me a fox']), 'fun');
      return k.say(k.pick(['A duck. Quackers, I know.', 'One duck, served without orange sauce.', 'Here is a duck. It has no comment at this time.']));
    },
  },
  {
    id: 'fun_quote', name: 'Quote', desc: 'An inspiring quote (DummyJSON).',
    re: /^(?:give me |tell me |share |say )?(?:an? |another )?(?:random |inspirational |inspiring |motivational |famous |good )?quote(?: of the day)?$|^inspire me$/,
    examples: ['give me a quote', 'inspirational quote', 'inspire me', 'quote of the day'],
    async run(m, k) {
      const q = await k.get('https://dummyjson.com/quotes/random', { ttl: 0 }); q.quote = sentence(q.quote);
      k.panel('QUOTE', k.ui.quote(q.quote, q.author) + k.ui.chips(['another quote', 'give me some advice']), 'fun');
      return k.say(`${q.quote} That was ${q.author.replace(/\.$/, '')}.`);
    },
  },
  {
    id: 'fun_advice', name: 'Advice', desc: 'A random piece of advice (Advice Slip).',
    re: /^(?:give me |i need |share )?(?:some |a piece of |a bit of |any )?(?:random |good |life )?advice$|^(?:got any|any) advice for me$/,
    examples: ['give me some advice', 'i need advice', 'life advice'],
    async run(m, k) {
      const a = await k.get('https://api.adviceslip.com/advice?t=' + Date.now(), { ttl: 0 });
      k.panel('ADVICE', k.ui.quote(a.slip.advice) + k.ui.chips(['give me some advice', 'inspire me']), 'fun');
      return k.say(a.slip.advice);
    },
  },
  {
    id: 'fun_affirm', name: 'Affirmation', desc: 'A positive affirmation.',
    re: /^(?:give me |i need |say |tell me )?(?:an? |some |another )?(?:positive |daily )?affirmations?$|^(?:hype me up|boost my confidence|encourage me)$/,
    examples: ['give me an affirmation', 'hype me up', 'daily affirmation'],
    async run(m, k) {
      const a = k.pick(AFFIRM);
      k.panel('AFFIRMATION', k.ui.quote(a) + k.ui.chips(['another affirmation', 'compliment me']), 'fun');
      return k.say(a);
    },
  },
  {
    id: 'fun_compliment', name: 'Compliment', desc: 'A heartfelt compliment.',
    re: /^(?:compliment me|give me a compliment|pay me a compliment|say something nice(?: about me)?|make me feel good)$/,
    examples: ['compliment me', 'say something nice', 'give me a compliment'],
    async run(m, k) {
      const c = k.pick(COMPLIMENTS);
      k.panel('COMPLIMENT', k.ui.quote(c) + k.ui.chips(['give me a compliment', 'roast me']), 'fun');
      return k.say(c);
    },
  },
  {
    id: 'fun_insult', name: 'Gentle roast', desc: 'A playful, harmless insult.',
    re: /^(?:insult me|roast me|gently roast me|roast me gently|give me an? (?:gentle |playful )?(?:insult|roast))$/,
    examples: ['roast me', 'insult me', 'give me a playful insult'],
    async run(m, k) {
      const c = k.pick(INSULTS);
      k.panel('A GENTLE ROAST', k.ui.quote(c) + k.ui.note('Delivered with affection.') + k.ui.chips(['roast me', 'compliment me']), 'fun');
      return k.say(c);
    },
  },
  {
    id: 'fun_pokemon', name: 'Pokémon lookup', desc: 'Pokédex entry with artwork and base stats (PokeAPI).',
    re: /^(?:pokemon|pokémon|pokedex|pokédex)(?: lookup| entry| stats| info)?(?: for| on)? ([a-z0-9 .'-]+)$|^(?:show me |tell me about )?(?:the )?(?:pokemon|pokémon) ([a-z0-9 .'-]+)$|^(random) (?:pokemon|pokémon)$/,
    examples: ['pokemon pikachu', 'pokedex entry for charizard', 'random pokemon'],
    async run(m, k) {
      let q = (m[1] || m[2] || m[3]).trim();
      q = q === 'random' ? String(1 + (Math.random() * 1025 | 0)) : q.replace(/[.']/g, '').replace(/\s+/g, '-');
      k.status('OPENING THE POKÉDEX');
      let p; try { p = await k.get('https://pokeapi.co/api/v2/pokemon/' + encodeURIComponent(q), { ttl: 86400 }) } catch { throw new Error(`the Pokédex has no record of ${q.replace(/-/g, ' ')}`) }
      let flavour = '';
      try { const s = await k.get(p.species.url, { ttl: 86400 }); flavour = (s.flavor_text_entries.find(e => e.language.name === 'en') || {}).flavor_text || '' } catch {}
      flavour = flavour.replace(/[\f\n\s]+/g, ' ').replace(/POKéMON/g, 'Pokémon');
      const name = k.cap(p.name.replace(/-/g, ' ')), types = p.types.map(t => k.cap(t.type.name)).join(' / ');
      const art = p.sprites.other?.['official-artwork']?.front_default || p.sprites.front_default;
      k.panel('POKÉDEX · ' + name, k.ui.h(`#${p.id} ${name}`, types) + (art ? k.ui.img(art, name) : '') + (flavour ? k.ui.p(flavour) : '')
        + k.ui.kv([['Height', p.height / 10 + ' m'], ['Weight', p.weight / 10 + ' kg'], ['Abilities', p.abilities.map(a => a.ability.name.replace(/-/g, ' ')).join(', ')]])
        + k.ui.bars(p.stats.map(s => ({ label: s.stat.name.replace('special-', 'sp. ').replace(/-/g, ' '), value: s.base_stat }))) + k.ui.chips(['random pokemon']), 'fun');
      return k.say(`${name}, ${an(types)} ${types} type Pokémon.` + (flavour ? ' ' + flavour.split('. ')[0].replace(/\.$/, '') + '.' : ''));
    },
  },
  {
    id: 'fun_starwars', name: 'Star Wars character', desc: 'Star Wars character facts (SWAPI).',
    re: /^(?:star wars character|swapi) ([a-z0-9 .'-]+)$|^(?!who |what |where )(?:tell me about )?([a-z0-9 .'-]+?) from star wars$|^(random) star wars character$/,
    examples: ['star wars character luke skywalker', 'tell me about yoda from star wars', 'random star wars character'],
    async run(m, k) {
      const q = (m[1] || m[2] || '').trim(); k.status('CONSULTING THE JEDI ARCHIVES');
      let c;
      if (m[3]) { const all = await k.get('https://swapi.info/api/people', { ttl: 86400 }); c = k.pick(all) }
      else {
        try { c = (await k.get('https://swapi.dev/api/people/?search=' + encodeURIComponent(q), { ttl: 86400 })).results[0] }
        catch { c = (await k.get('https://swapi.info/api/people', { ttl: 86400 })).find(p => p.name.toLowerCase().includes(q)) }
      }
      if (!c) throw new Error(`the Jedi archives have no record of ${q}. Perhaps it was erased`);
      let world = ''; try { world = (await k.get(c.homeworld, { ttl: 86400 })).name } catch {}
      k.panel('STAR WARS · ' + c.name, k.ui.h(c.name, world ? 'Homeworld: ' + world : '') + k.ui.kv([['Born', c.birth_year], ['Height', c.height + ' cm'], ['Mass', c.mass + ' kg'], ['Gender', c.gender], ['Hair', c.hair_color], ['Eyes', c.eye_color], ['Films', c.films.length]]) + k.ui.chips(['random star wars character']), 'fun');
      return k.say(`${c.name}${world && world !== 'unknown' ? ', of ' + world : ''}, born ${c.birth_year}, appearing in ${c.films.length} film${c.films.length === 1 ? '' : 's'}.`);
    },
  },
  {
    id: 'fun_rickmorty', name: 'Rick and Morty character', desc: 'Rick and Morty characters with pictures.',
    re: /^rick and morty character(?: ([a-z0-9 .'-]+))?$|^(?!who |what |where )(?:tell me about )?([a-z0-9 .'-]+?) from rick and morty$|^random rick and morty character$/,
    examples: ['rick and morty character birdperson', 'random rick and morty character', 'tell me about squanchy from rick and morty'],
    async run(m, k) {
      const q = (m[1] || m[2] || '').trim(); let list;
      if (q) { try { list = (await k.get('https://rickandmortyapi.com/api/character/?name=' + encodeURIComponent(q), { ttl: 86400 })).results } catch { throw new Error(`there is no ${q} in any dimension I can reach`) } }
      else list = [await k.get('https://rickandmortyapi.com/api/character/' + (1 + (Math.random() * 826 | 0)), { ttl: 86400 })];
      const c = list[0];
      k.panel('RICK AND MORTY · ' + c.name, k.ui.h(c.name, `${c.species} · ${c.status}`) + k.ui.img(c.image, c.name) + k.ui.kv([['Origin', c.origin.name], ['Last seen', c.location.name], ['Episodes', c.episode.length], ['Gender', c.gender]])
        + (list.length > 1 ? k.ui.list(list.slice(1, 6).map(x => ({ title: x.name, sub: `${x.species} · ${x.status}`, img: x.image }))) : '') + k.ui.chips(['random rick and morty character']), 'fun');
      return k.say(`${c.name}: ${c.species.toLowerCase()}, origin ${c.origin.name}, status ${c.status.toLowerCase()}.`);
    },
  },
  {
    id: 'fun_hp', name: 'Harry Potter character', desc: 'Harry Potter characters: house, wand, patronus.',
    re: /^harry potter character(?: ([a-z .'-]+))?$|^(?!who |what |where )(?:tell me about )?([a-z .'-]+?) from harry potter$|^random harry potter character$/,
    examples: ['harry potter character hermione', 'tell me about snape from harry potter', 'random harry potter character'],
    async run(m, k) {
      const q = (m[1] || m[2] || '').trim(); k.status('CONSULTING HOGWARTS');
      const all = await k.get('https://hp-api.onrender.com/api/characters', { ttl: 86400 });
      const c = q ? all.find(x => x.name.toLowerCase().includes(q) || (x.alternate_names || []).some(a => a.toLowerCase().includes(q))) : k.pick(all.filter(x => x.image));
      if (!c) throw new Error(`no ${q} appears on the Hogwarts register`);
      const wand = c.wand && c.wand.wood ? `${c.wand.wood}, ${c.wand.core}${c.wand.length ? ', ' + c.wand.length + ' inches' : ''}` : '';
      k.panel('HARRY POTTER · ' + c.name, k.ui.h(c.name, [c.house, c.ancestry, c.species].filter(Boolean).join(' · ')) + (c.image ? k.ui.img(c.image, c.name) : '')
        + k.ui.kv([['House', c.house], ['Born', c.dateOfBirth], ['Patronus', c.patronus], ['Wand', wand], ['Actor', c.actor], ['Alive', c.alive ? 'Yes' : 'No']]) + k.ui.chips(['random harry potter character', 'who is in gryffindor']), 'fun');
      return k.say(`${c.name}${c.house ? ', of ' + c.house : ''}${c.patronus ? ', whose patronus is ' + an(c.patronus) + ' ' + c.patronus : ''}${c.actor ? ', played by ' + c.actor : ''}.`);
    },
  },
  {
    id: 'fun_hphouse', name: 'Hogwarts house', desc: 'Members of a Hogwarts house.',
    re: /^(?:who is in |members of |students in |list )?(?:the )?(gryffindor|slytherin|hufflepuff|ravenclaw)(?: house)?(?: members| students)?$/,
    examples: ['who is in gryffindor', 'slytherin house members', 'ravenclaw'],
    async run(m, k) {
      const list = await k.get('https://hp-api.onrender.com/api/characters/house/' + m[1], { ttl: 86400 });
      k.panel('HOGWARTS · ' + m[1], k.ui.h(k.cap(m[1]), list.length + ' known members') + k.ui.list(list.slice(0, 30).map(c => ({ title: c.name, sub: [c.actor, c.patronus && 'patronus: ' + c.patronus].filter(Boolean).join(' · '), img: c.image || undefined, run: 'harry potter character ' + c.name.toLowerCase() }))), 'fun');
      return k.say(`${k.cap(m[1])} counts ${list.length} known members, including ${list.slice(0, 3).map(c => c.name).join(', ')}.`);
    },
  },
  {
    id: 'fun_ghibli', name: 'Studio Ghibli films', desc: 'Studio Ghibli films: list, random pick or details.',
    re: /^(?:(?:list|show me) )?(?:the |all )?(?:studio )?ghibli (?:films|movies)$|^(?:random|recommend a|recommend me a|pick a|suggest a) (?:studio )?ghibli (?:film|movie)$|^(?:studio )?ghibli (?:film|movie) ([a-z0-9 .'-]+)$/,
    examples: ['studio ghibli films', 'recommend a ghibli film', 'ghibli film spirited away'],
    async run(m, k) {
      const films = await k.get('https://ghibliapi.vercel.app/films', { ttl: 86400 });
      const q = m[1], rand = /^(?:random|recommend|pick|suggest)/.test(m.input || '');
      const f = q ? films.find(x => x.title.toLowerCase().includes(q.trim())) : rand ? k.pick(films) : null;
      if (q && !f) throw new Error(`I can't find a Ghibli film called ${q}`);
      if (f) {
        k.panel('GHIBLI · ' + f.title, k.ui.h(f.title, `${f.original_title} · ${f.release_date}`) + k.ui.img(f.movie_banner || f.image, f.title) + k.ui.p(f.description)
          + k.ui.kv([['Director', f.director], ['Year', f.release_date], ['Running time', f.running_time + ' min'], ['Rotten Tomatoes', f.rt_score + '%']]) + k.ui.chips(['recommend a ghibli film', 'studio ghibli films']), 'fun');
        return k.say(`${f.title}, directed by ${f.director} in ${f.release_date}. Rotten Tomatoes gives it ${f.rt_score} percent.`);
      }
      k.panel('STUDIO GHIBLI', k.ui.h('Studio Ghibli', films.length + ' films') + k.ui.list(films.map(x => ({ title: x.title, sub: x.director, meta: x.release_date, img: x.image, run: 'ghibli film ' + x.title.toLowerCase() }))), 'fun');
      return k.say(`Studio Ghibli has ${films.length} films on file. Tap one for the details.`);
    },
  },
  {
    id: 'fun_activity', name: 'Activity idea', desc: 'A suggestion for something to do (Bored API).',
    re: /^(?:give me |suggest )?(?:something to do|an activity(?: idea)?|activity ideas?)$|^what should i do for fun$|^(?:suggest|give me) something (social|educational|relaxing|recreational|creative|charitable|musical|to cook) to do$/,
    examples: ['give me something to do', 'suggest an activity', 'what should i do for fun', 'suggest something social to do'],
    async run(m, k) {
      const types = { social: 'social', educational: 'education', relaxing: 'relaxation', recreational: 'recreational', creative: 'diy', charitable: 'charity', musical: 'music', 'to cook': 'cooking' };
      const a = await k.get('https://www.boredapi.com/api/activity' + (m[1] ? '?type=' + types[m[1]] : ''), { ttl: 0 });
      if (!a.activity) throw new Error('my list of pastimes has run dry');
      k.panel('SOMETHING TO DO', k.ui.quote(a.activity) + k.ui.kv([['Type', k.cap(a.type)], ['People', a.participants], ['Cost', a.price === 0 ? 'Free' : a.price < 0.3 ? 'Cheap' : 'Some'], ]) + k.ui.chips(['give me something to do', 'suggest something social to do']), 'fun');
      return k.say(`Might I suggest: ${a.activity.replace(/\.$/, '')}.`);
    },
  },
  {
    id: 'fun_fakeid', name: 'Fake identity', desc: 'A random fake person for testing (randomuser.me).',
    re: /^(?:generate |make |create |give me )?(?:an? )?(?:random|fake|test|dummy) (?:user|person|identity|profile)(?: for testing)?$/,
    examples: ['generate a fake identity', 'random user', 'fake person for testing'],
    async run(m, k) {
      const u = (await k.get('https://randomuser.me/api/?noinfo', { ttl: 0 })).results[0];
      const name = `${u.name.first} ${u.name.last}`, l = u.location;
      k.panel('FAKE IDENTITY', k.ui.h(name, 'Fictional test data') + k.ui.img(u.picture.large, name).replace('class="hero"', 'class="hero" style="max-height:140px"')
        + k.ui.kv([['Email', u.email], ['Phone', u.phone], ['Born', u.dob.date.slice(0, 10)], ['Age', u.dob.age], ['Username', u.login.username], ['Street', `${l.street.number} ${l.street.name}`], ['City', l.city], ['Country', l.country], ['Postcode', l.postcode]])
        + k.ui.chips(['generate a fake identity']), 'fun');
      return k.say(`Meet ${name}, aged ${u.dob.age}, of ${l.city}, ${l.country}. Entirely fictional, I assure you.`);
    },
  },
  {
    id: 'fun_memes', name: 'Meme templates', desc: 'Popular meme templates (Imgflip).',
    re: /^(?:show me |list )?(?:the )?(?:popular |top |random )?meme templates?$|^(?:random|popular|top) memes?$/,
    examples: ['meme templates', 'popular memes', 'random meme'],
    async run(m, k) {
      const all = (await k.get('https://api.imgflip.com/get_memes', { ttl: 3600 })).data.memes;
      if (/random/.test(m.input || '')) { const x = k.pick(all.slice(0, 100)); k.panel('MEME · ' + x.name, k.ui.h(x.name, x.box_count + ' caption boxes') + k.ui.img(x.url, x.name) + k.ui.chips(['random meme', 'meme templates']), 'fun'); return k.say(`${x.name}. A classic of the genre.`) }
      k.panel('MEME TEMPLATES', k.ui.grid(all.slice(0, 24).map(x => ({ src: x.url, caption: x.name, href: x.url }))), 'fun');
      return k.say(`The top meme templates, led by ${all[0].name}. Use them wisely.`);
    },
  },
  {
    id: 'fun_xkcd', name: 'xkcd comic', desc: 'The latest, a random or a numbered xkcd.',
    re: /^(?:show me )?(?:the )?(?:latest |random |today'?s )?xkcd(?: comic)?(?: (?:number |#|no )?(\d+))?$/,
    examples: ['xkcd', 'random xkcd', 'xkcd 353'],
    async run(m, k) {
      let n = m[1];
      if (!n && /random/.test(m.input || '')) { const latest = await k.get('https://xkcd.vercel.app/?comic=latest', { ttl: 3600 }); n = 1 + (Math.random() * latest.num | 0); if (n === 404) n = 405 }
      const c = await k.get('https://xkcd.vercel.app/?comic=' + (n || 'latest'), { ttl: 3600 });
      k.panel('XKCD #' + c.num, k.ui.h(c.safe_title, `#${c.num} · ${c.year}-${c.month}-${c.day}`) + k.ui.img(c.img, c.alt) + k.ui.note(c.alt) + k.ui.links([['Open on xkcd.com', 'https://xkcd.com/' + c.num + '/']]) + k.ui.chips(['random xkcd']), 'fun');
      return k.say(`xkcd number ${c.num}: ${c.safe_title}.`);
    },
  },
  {
    id: 'fun_number', name: 'Number trivia', desc: 'Facts about any number: primes, Roman numerals, binary and more.',
    re: /^(?:tell me )?(?:a |some )?(?:fun )?facts? about (?:the )?number (\d{1,12})$|^number (?:fact|trivia)(?: for| about)? (\d{1,12})$|^(?:random |a )?number (?:fact|trivia)$/,
    examples: ['facts about the number 42', 'number fact 7', 'random number fact'],
    async run(m, k) {
      const n = Number(m[1] || m[2] || k.pick(Object.keys(FAMOUS)));
      const facts = [];
      if (FAMOUS[n]) facts.push(FAMOUS[n]);
      facts.push(isPrime(n) ? `${n} is a prime number.` : n > 1 ? `${n} is ${n % 2 ? 'odd' : 'even'} and not prime.` : `${n} is ${n % 2 ? 'odd' : 'even'}.`);
      const sq = Math.round(Math.sqrt(n)); if (sq * sq === n && n > 1) facts.push(`${n} is a perfect square, ${sq} squared.`);
      const cb = Math.round(Math.cbrt(n)); if (cb ** 3 === n && n > 1) facts.push(`${n} is a perfect cube, ${cb} cubed.`);
      let a = 0, b = 1; while (b < n) [a, b] = [b, a + b]; if (b === n && n > 1) facts.push(`${n} is a Fibonacci number.`);
      const t = (Math.sqrt(8 * n + 1) - 1) / 2; if (Number.isInteger(t) && n > 1) facts.push(`${n} is a triangular number: you can stack it as a neat triangle of ${t} rows.`);
      const s = String(n); if (s.length > 1 && s === [...s].reverse().join('')) facts.push(`${n} is a palindrome.`);
      const r = roman(n);
      const divs = n > 0 && n < 1e6 ? Array.from({ length: n }, (_, i) => i + 1).filter(i => n % i === 0) : [];
      k.panel('NUMBER · ' + n, k.ui.big(k.num(n, 0)) + facts.map(k.ui.p).join('') + k.ui.kv([['Binary', n.toString(2)], ['Hex', n.toString(16).toUpperCase()], ['Roman', r], ['Digit sum', [...s].reduce((x, y) => x + +y, 0)], ['Squared', k.num(n * n, 0)], ['Divisors', divs.length ? divs.length : '']]) + k.ui.chips(['random number fact']), 'fun');
      return k.say(facts[0] + (r && !FAMOUS[n] ? ` In Roman numerals, it's ${r.split('').join(' ')}.` : ''));
    },
  },
];
export default skills;
