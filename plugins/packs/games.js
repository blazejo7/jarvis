// Games pack: trivia, word games and playable panel games (hangman, tic-tac-toe, scramble...).
// Mostly local. Online: Open Trivia DB (fallback The Trivia API) and flagcdn.com. All keyless and CORS-enabled.
export const category = 'games';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rnd = n => Math.random() * n | 0;
const pick = a => a[rnd(a.length)];
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]] } return a };
const an = w => /^[aeiou]/i.test(w) ? 'an' : 'a';

const CSS = `<style>
.gm-btns{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}
.gm-b{background:none;border:1px solid var(--c);color:#fff;padding:10px 14px;cursor:pointer;font:inherit;min-width:44px;text-align:left}
.gm-b:hover:not(:disabled){background:color-mix(in srgb,var(--c) 20%,transparent)}
.gm-b:disabled{opacity:.45;cursor:default}
.gm-b.ok{background:#1d6b3a;border-color:#7dffb0;opacity:1}.gm-b.no{background:#6b1d1d;border-color:#ff7d7d;opacity:1}
.gm-col{flex-direction:column}.gm-col .gm-b{width:100%}
.gm-msg{font-size:18px;min-height:1.4em;margin:8px 0;color:var(--warn)}
.gm-word{font:700 clamp(22px,7cqw,44px) Orbitron,sans-serif;letter-spacing:.25em;color:#fff;margin:10px 0;word-break:break-all}
.gm-keys .gm-b{min-width:38px;padding:8px 0;text-align:center;font:600 15px Orbitron,sans-serif}
.gm-ttt{display:grid;grid-template-columns:repeat(3,min(84px,22cqw));gap:6px;margin:12px 0}
.gm-ttt .gm-b{height:min(84px,22cqw);font:700 38px Orbitron,sans-serif;text-align:center;padding:0}
.gm-ttt .gm-b.x{color:var(--c2)}.gm-ttt .gm-b.o{color:var(--warn)}
.gm-in{padding:10px;background:rgba(0,0,0,.35);border:1px solid var(--c);color:#fff;font:inherit;width:8em}
.gm-flag{max-width:min(320px,90%);border:1px solid color-mix(in srgb,var(--c) 40%,transparent);margin:8px 0;display:block}
</style>`;
const btn = (label, attrs = '', cls = '') => `<button type="button" class="gm-b ${cls}" ${attrs}>${esc(label)}</button>`;
// Event delegation on the panel body: works for re-rendered content, and is a no-op on the test stub.
const on = (wb, sel, fn) => wb && wb.addEventListener && wb.addEventListener('click', e => { const b = e.target && e.target.closest && e.target.closest(sel); if (b && !b.disabled) fn(b, e) });
const set = (wb, sel, html) => { const el = wb && wb.querySelector && wb.querySelector(sel); if (el) el.innerHTML = html };
const all = (wb, sel) => (wb && wb.querySelectorAll ? [...wb.querySelectorAll(sel)] : []);

// Multiple choice: mcHtml renders buttons with data-i; mcBind reveals right/wrong on click.
const mcHtml = opts => `<div class="gm-btns gm-col">${opts.map((o, i) => btn(o, `data-i="${i}"`)).join('')}</div><div class="gm-msg"></div>`;
function mcBind(k, wb, opts, correct, { onAnswer, right, wrong } = {}) {
  on(wb, '[data-i]', b => {
    const i = +b.dataset.i, ok = i === correct;
    all(wb, '[data-i]').forEach(x => { x.disabled = true; if (+x.dataset.i === correct) x.classList.add('ok') });
    if (!ok) b.classList.add('no');
    const line = ok ? pick(right || ['Correct. Splendid work.', 'Quite right. I am almost impressed.', 'Correct. You may have a biscuit.']) : (typeof wrong === 'function' ? wrong(opts[correct]) : `I'm afraid not. The answer is ${String(opts[correct]).replace(/\.$/, '')}.`);
    set(wb, '.gm-msg', esc(line)); k.say(line); onAnswer && onAnswer(ok);
  });
}

// ---------- Trivia ----------
const CATS = {
  'general knowledge': [9, 'general_knowledge'], general: [9, 'general_knowledge'], book: [10, 'arts_and_literature'], books: [10, 'arts_and_literature'], literature: [10, 'arts_and_literature'],
  film: [11, 'film_and_tv'], films: [11, 'film_and_tv'], movie: [11, 'film_and_tv'], movies: [11, 'film_and_tv'], music: [12, 'music'], television: [14, 'film_and_tv'], tv: [14, 'film_and_tv'],
  'video game': [15, 'sport_and_leisure'], 'video games': [15, 'sport_and_leisure'], gaming: [15, 'sport_and_leisure'], science: [17, 'science'], nature: [17, 'science'],
  computer: [18, 'science'], computers: [18, 'science'], mythology: [20, 'society_and_culture'], sport: [21, 'sport_and_leisure'], sports: [21, 'sport_and_leisure'],
  geography: [22, 'geography'], history: [23, 'history'], art: [25, 'arts_and_literature'], animal: [27, 'science'], animals: [27, 'science'], vehicle: [28, 'general_knowledge'], vehicles: [28, 'general_knowledge'], cars: [28, 'general_knowledge'],
  comic: [29, 'arts_and_literature'], comics: [29, 'arts_and_literature'], anime: [31, 'film_and_tv'], food: [null, 'food_and_drink'], cooking: [null, 'food_and_drink'],
};
const CAT_RE = Object.keys(CATS).sort((a, b) => b.length - a.length).join('|');
const TF_LOCAL = [
  ['The Great Wall of China is visible from the Moon with the naked eye.', false], ['Octopuses have three hearts.', true], ['Bananas are berries.', true], ['Strawberries are berries.', false],
  ['Venus is the hottest planet in the solar system.', true], ['Goldfish have a three-second memory.', false], ['A group of flamingos is called a flamboyance.', true], ['Lightning never strikes the same place twice.', false],
  ['Honey never spoils.', true], ['Humans only use ten percent of their brains.', false], ['Sound travels faster in water than in air.', true], ['Bats are blind.', false],
  ['The Eiffel Tower can grow taller in summer.', true], ['Mount Everest is the tallest mountain measured from base to peak.', false], ['Wombat poo is cube-shaped.', true],
];
async function trivia(k, cat, type) {
  const dec = s => decodeURIComponent(s);
  if (cat === undefined || cat[0] !== null) {
    try {
      const d = await k.get(`https://opentdb.com/api.php?amount=1&encode=url3986${type ? '&type=' + type : ''}${cat ? '&category=' + cat[0] : ''}`, { ttl: 0 });
      if (d.response_code === 0 && d.results[0]) { const q = d.results[0]; return { q: dec(q.question), right: dec(q.correct_answer), wrong: q.incorrect_answers.map(dec), cat: dec(q.category), diff: q.difficulty } }
    } catch {}
  }
  if (type === 'boolean') { const [q, a] = pick(TF_LOCAL); return { q, right: a ? 'True' : 'False', wrong: [a ? 'False' : 'True'], cat: 'General knowledge', diff: 'medium' } }
  const d = await k.get('https://the-trivia-api.com/v2/questions?limit=1' + (cat ? '&categories=' + cat[1] : ''), { ttl: 0 });
  const q = d[0]; return { q: q.question.text, right: q.correctAnswer, wrong: q.incorrectAnswers, cat: q.category.replace(/_/g, ' '), diff: q.difficulty };
}
async function playTrivia(k, cat, type, again) {
  k.status('SHUFFLING QUESTION CARDS');
  const t = await trivia(k, cat, type);
  const opts = type === 'boolean' ? ['True', 'False'] : shuffle([t.right, ...t.wrong]);
  const correct = opts.indexOf(t.right);
  const score = k.store.get('gm.trivia', { right: 0, total: 0 });
  const wb = k.panel(type === 'boolean' ? 'TRUE OR FALSE' : 'TRIVIA', CSS + k.ui.h(t.q, `${k.cap(t.cat)} · ${t.diff} · score ${score.right}/${score.total}`) + mcHtml(opts) + k.ui.chips([again, 'trivia score']), 'game');
  mcBind(k, wb, opts, correct, { onAnswer: ok => { const s = k.store.get('gm.trivia', { right: 0, total: 0 }); s.total++; if (ok) s.right++; k.store.set('gm.trivia', s) } });
  return k.say(type === 'boolean' ? `True or false: ${t.q}` : `${t.q} Your options are on the display.`);
}

// ---------- Local content ----------
const RIDDLES = [
  ['What has keys but can\'t open locks?', 'A piano'], ['What has a head and a tail but no body?', 'A coin'], ['What gets wetter the more it dries?', 'A towel'],
  ['What has hands but cannot clap?', 'A clock'], ['What can you catch but not throw?', 'A cold'], ['What has many teeth but cannot bite?', 'A comb'],
  ['What goes up but never comes down?', 'Your age'], ['What has one eye but cannot see?', 'A needle'], ['What runs but never walks, has a mouth but never talks?', 'A river'],
  ['The more you take, the more you leave behind. What are they?', 'Footsteps'], ['What has a neck but no head?', 'A bottle'], ['What belongs to you, but others use it more than you?', 'Your name'],
  ['What can travel around the world while staying in a corner?', 'A stamp'], ['What has cities but no houses, forests but no trees, and water but no fish?', 'A map'],
  ['What is full of holes but still holds water?', 'A sponge'], ['What month of the year has 28 days?', 'All of them'], ['What is always in front of you but can\'t be seen?', 'The future'],
  ['What can\'t talk but will reply when spoken to?', 'An echo'], ['What has legs but doesn\'t walk?', 'A table'], ['What building has the most stories?', 'A library'],
  ['What gets bigger the more you take away from it?', 'A hole'], ['I\'m tall when I\'m young and short when I\'m old. What am I?', 'A candle'],
  ['What has a thumb and four fingers but is not alive?', 'A glove'], ['What can you break without touching it?', 'A promise'], ['What has words but never speaks?', 'A book'],
  ['What comes once in a minute, twice in a moment, but never in a thousand years?', 'The letter M'], ['What kind of band never plays music?', 'A rubber band'],
  ['What has a bottom at the top?', 'Your legs'], ['What has four wheels and flies?', 'A rubbish lorry'], ['What can fill a room but takes up no space?', 'Light'],
  ['If you drop me I\'m sure to crack, but smile at me and I\'ll smile back. What am I?', 'A mirror'], ['What is so fragile that saying its name breaks it?', 'Silence'],
  ['What goes through cities and fields but never moves?', 'A road'], ['What has an eye but cannot see, and is the calmest part of a storm?', 'The eye of a hurricane'],
  ['What can you hold in your right hand but never in your left?', 'Your left elbow'], ['What starts with T, ends with T, and has T in it?', 'A teapot'],
  ['Where does today come before yesterday?', 'In the dictionary'], ['What is black when you buy it, red when you use it, and grey when you throw it away?', 'Charcoal'],
  ['What invention lets you look right through a wall?', 'A window'], ['What has 13 hearts but no other organs?', 'A deck of cards'], ['What tastes better than it smells?', 'Your tongue'],
  ['What five-letter word becomes shorter when you add two letters to it?', 'Short'], ['What can run but never walks, and has a bed but never sleeps?', 'A river'],
];
const WYR = [
  ['be able to fly', 'be able to turn invisible'], ['live without music', 'live without television'], ['always be ten minutes late', 'always be twenty minutes early'],
  ['talk to animals', 'speak every human language'], ['have a pet dragon', 'have a pet unicorn'], ['explore space', 'explore the deep ocean'],
  ['never eat chocolate again', 'never eat cheese again'], ['be the funniest person in the room', 'be the smartest'], ['live in a treehouse', 'live in a houseboat'],
  ['have a rewind button for your life', 'have a pause button'], ['only whisper', 'only shout'], ['have unlimited pizza', 'have unlimited ice cream'],
  ['be a famous musician', 'be a famous scientist'], ['travel to the past', 'travel to the future'], ['have super strength', 'have super speed'],
  ['never be cold again', 'never be too hot again'], ['live by the sea', 'live in the mountains'], ['have a personal chef', 'have a personal chauffeur'],
  ['be able to breathe underwater', 'be able to see in the dark'], ['read minds', 'see the future'], ['have no homework ever', 'have no chores ever'],
  ['be a wizard', 'be a superhero'], ['always have to sing instead of speak', 'always have to dance instead of walk'], ['have a robot butler', 'have a self-driving car'],
  ['eat only sweet food', 'eat only savoury food'], ['be invisible at will', 'be able to teleport'], ['live in a world without phones', 'live in a world without cars'],
  ['have a photographic memory', 'be able to forget anything you want'], ['go on a safari', 'go on a cruise'], ['spend a day as a cat', 'spend a day as a dog'],
  ['be able to shrink to ant size', 'grow to giant size'], ['win the lottery', 'live twice as long'], ['meet your ancestors', 'meet your descendants'],
  ['never have to sleep', 'never have to eat'], ['have a lifetime of free travel', 'a lifetime of free food'], ['be the best player on a losing team', 'the worst player on a winning team'],
  ['have a house made of sweets', 'a house made of books'], ['only be able to use emojis', 'only be able to use rhymes'], ['ride a giant tortoise to work', 'ride an ostrich to work'],
  ['have fingers as long as your legs', 'legs as long as your fingers'], ['know the end of every film', 'never be able to watch the end of a film'], ['be an astronaut', 'be an Olympic athlete'],
];
const TRUTHS = [
  'What is the most embarrassing song on your playlist?', 'What is the silliest thing you were scared of as a child?', 'Who was your first celebrity crush?',
  'What is the weirdest food combination you secretly enjoy?', 'Have you ever pretended to be ill to skip something?', 'What is your most-used emoji?',
  'What is the strangest dream you can remember?', 'What is a talent nobody knows you have?', 'What is the last thing you searched for online?',
  'What is the funniest thing that happened to you at school?', 'Which cartoon character would you most like to be?', 'What is your guilty pleasure TV show?',
  'Have you ever laughed so hard you snorted?', 'What is the worst gift you have ever received?', 'If you could swap lives with someone for a day, who would it be?',
  'What is the most childish thing you still do?', 'What is the longest you have gone without showering?', 'What is the most trouble you have ever been in?',
  'What is your secret comfort food?', 'What is something you are irrationally afraid of?', 'Have you ever talked to yourself in the mirror?',
];
const DARES = [
  'Do your best impression of a chicken for ten seconds.', 'Speak in a pirate voice until your next turn.', 'Do ten star jumps right now.',
  'Sing the chorus of your favourite song.', 'Balance a spoon on your nose for five seconds.', 'Tell a joke with a completely straight face.',
  'Walk like a penguin across the room.', 'Talk without closing your mouth for thirty seconds.', 'Do your best robot dance.',
  'Say the alphabet backwards as fast as you can.', 'Pretend to be a news reader and report what you had for breakfast.', 'Hop on one foot for twenty seconds.',
  'Make the silliest face you can and hold it for ten seconds.', 'Do an impression of someone in the room. Kindly.', 'Speak only in questions until your next turn.',
  'Try to lick your elbow.', 'Give a dramatic speech about your favourite sandwich.', 'Pretend you are a cat for one minute.',
  'Say a tongue twister three times fast.', 'Do your best opera singing for ten seconds.', 'Narrate what you are doing like a nature documentary for thirty seconds.',
];
const TWISTERS = [
  'She sells seashells by the seashore.', 'Peter Piper picked a peck of pickled peppers.', 'Red lorry, yellow lorry.', 'Unique New York, unique New York.',
  'How much wood would a woodchuck chuck if a woodchuck could chuck wood?', 'Fred fed Ted bread, and Ted fed Fred bread.', 'Six slippery snails slid slowly seaward.',
  'Irish wristwatch, Swiss wristwatch.', 'A proper copper coffee pot.', 'Betty Botter bought some butter, but she said the butter\'s bitter.', 'Toy boat, toy boat, toy boat.',
  'Truly rural, truly rural.', 'Eleven benevolent elephants.', 'Fuzzy Wuzzy was a bear. Fuzzy Wuzzy had no hair.', 'Which witch is which?',
  'I scream, you scream, we all scream for ice cream.', 'Lesser leather never weathered wetter weather better.', 'Pad kid poured curd pulled cod.',
  'Can you can a can as a canner can can a can?', 'Freshly fried flying fish.', 'Greek grapes, Greek grapes, Greek grapes.', 'Rolling red wagons.',
];
const WORDS = ['planet', 'rocket', 'garden', 'puzzle', 'castle', 'dragon', 'jungle', 'pirate', 'wizard', 'banana', 'orange', 'pencil', 'monkey', 'turtle', 'window',
  'bridge', 'butler', 'cookie', 'guitar', 'island', 'kitten', 'ladder', 'magnet', 'number', 'parrot', 'rabbit', 'silver', 'tomato', 'violin', 'yellow',
  'blanket', 'chicken', 'diamond', 'giraffe', 'kingdom', 'library', 'mystery', 'octopus', 'penguin', 'rainbow', 'sandwich', 'treasure', 'umbrella', 'volcano',
  'whistle', 'elephant', 'dinosaur', 'computer', 'mountain', 'sunshine', 'football', 'pancake', 'teapot', 'balloon', 'compass', 'lantern', 'meadow', 'harbour', 'biscuit', 'crumpet'];
const HANG = [['astronaut', 'Space'], ['telescope', 'Space'], ['galaxy', 'Space'], ['elephant', 'Animals'], ['kangaroo', 'Animals'], ['penguin', 'Animals'], ['octopus', 'Animals'],
  ['crocodile', 'Animals'], ['butterfly', 'Animals'], ['spaghetti', 'Food'], ['pineapple', 'Food'], ['chocolate', 'Food'], ['croissant', 'Food'], ['marmalade', 'Food'],
  ['umbrella', 'Things'], ['bicycle', 'Things'], ['keyboard', 'Things'], ['lighthouse', 'Places'], ['volcano', 'Places'], ['waterfall', 'Places'], ['library', 'Places'],
  ['football', 'Sport'], ['badminton', 'Sport'], ['cricket', 'Sport'], ['gymnastics', 'Sport'], ['trumpet', 'Music'], ['saxophone', 'Music'], ['orchestra', 'Music'],
  ['wizard', 'Fantasy'], ['dragon', 'Fantasy'], ['unicorn', 'Fantasy'], ['treasure', 'Adventure'], ['jungle', 'Adventure'], ['submarine', 'Vehicles'], ['helicopter', 'Vehicles'],
  ['snowflake', 'Weather'], ['thunderstorm', 'Weather'], ['rainbow', 'Weather'], ['photograph', 'Things'], ['robot', 'Technology'], ['satellite', 'Technology']];
const EMOJI = [['🦁👑', 'The Lion King'], ['❄️👸', 'Frozen'], ['🕷️🧑', 'Spider-Man'], ['🦈🌊', 'Jaws'], ['🧙‍♂️💍🌋', 'The Lord of the Rings'], ['🐠🔍', 'Finding Nemo'],
  ['🚢🧊💔', 'Titanic'], ['👻👻🔫', 'Ghostbusters'], ['🦖🏝️', 'Jurassic Park'], ['🧸🤠🚀', 'Toy Story'], ['🐀👨‍🍳', 'Ratatouille'], ['🏠🎈👴', 'Up'], ['🤖🌱❤️', 'WALL-E'],
  ['🧞‍♂️🪔🐒', 'Aladdin'], ['🐼🥋', 'Kung Fu Panda'], ['⚡👓🧙', 'Harry Potter'], ['🦇🧑', 'Batman'], ['🍫🏭🎩', 'Charlie and the Chocolate Factory'], ['👽📞🏠', 'E.T.'],
  ['🐝🎬', 'Bee Movie'], ['🧜‍♀️🔱', 'The Little Mermaid'], ['🚗⚡️🏁', 'Cars'], ['🐻🍯🎈', 'Winnie the Pooh'], ['👸🐸', 'The Princess and the Frog'], ['🏴‍☠️💀⚓', 'Pirates of the Caribbean']];
const EIGHT = ['It is certain.', 'Without a doubt.', 'Yes, definitely.', 'You may rely on it.', 'As I see it, yes.', 'Most likely.', 'Outlook good.', 'Signs point to yes.',
  'Reply hazy, try again.', 'Ask again later.', 'Better not tell you now.', 'Cannot predict now.', 'Concentrate and ask again.',
  'Don\'t count on it.', 'My reply is no.', 'My sources say no.', 'Outlook not so good.', 'Very doubtful.'];
const NUMW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, a: 1, an: 1 };
const FACE = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
const SUITS = [['♠', 'spades'], ['♥', 'hearts'], ['♦', 'diamonds'], ['♣', 'clubs']];
const RANKS = ['Ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Jack', 'Queen', 'King'];

// ---------- Tic-tac-toe AI ----------
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const winner = b => { for (const [a, c, d] of LINES) if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a]; return b.every(Boolean) ? 'draw' : null };
function minimax(b, me) {
  const w = winner(b); if (w === 'O') return { s: 10 }; if (w === 'X') return { s: -10 }; if (w === 'draw') return { s: 0 };
  let best = { s: me === 'O' ? -99 : 99 };
  for (let i = 0; i < 9; i++) if (!b[i]) { b[i] = me; const r = minimax(b, me === 'O' ? 'X' : 'O'); b[i] = null; r.s += me === 'O' ? -0.1 : 0.1; if (me === 'O' ? r.s > best.s : r.s < best.s) best = { s: r.s, i } }
  return best;
}

export const skills = [
  {
    id: 'gm_trivia', name: 'Trivia quiz', desc: 'A multiple-choice trivia question with clickable answers (Open Trivia DB).',
    re: /^(?:let'?s |can we |i want to )?play (?:a )?(?:game of )?trivia(?: quiz| game)?$|^(?:ask me |give me )?(?:a |another )?(?:random )?trivia(?: quiz| question| game)?$|^quiz me$/,
    examples: ["let's play trivia", 'trivia question', 'quiz me', 'another trivia question'],
    run: (m, k) => playTrivia(k, undefined, 'multiple', 'another trivia question'),
  },
  {
    id: 'gm_trivia_cat', name: 'Trivia by category', desc: 'Trivia on a topic: science, history, music, film, geography, sport, animals and more.',
    re: new RegExp(`^(?:let'?s play |play |give me |ask me )?(?:an? |another )?(${CAT_RE}) (?:trivia|quiz)(?: question| game)?$|^(?:give me |ask me )?(?:a )?trivia (?:question )?(?:about|on) (${CAT_RE})$`),
    examples: ['science trivia', 'ask me a history quiz question', 'trivia about music', 'play geography trivia'],
    run(m, k) { const c = m[1] || m[2]; return playTrivia(k, CATS[c], 'multiple', c + ' trivia') },
  },
  {
    id: 'gm_truefalse', name: 'True or false', desc: 'A true-or-false trivia question.',
    re: /^(?:let'?s play |play )?(?:a )?(?:game of )?true or false(?: game| quiz| question)?$|^(?:give me |ask me )(?:a |another )?true or false(?: question)?$/,
    examples: ['true or false', "let's play true or false", 'ask me a true or false question'],
    run: (m, k) => playTrivia(k, undefined, 'boolean', 'true or false'),
  },
  {
    id: 'gm_score', name: 'Trivia score', desc: 'Your running trivia score.',
    re: /^(?:what'?s |show me |show )?(?:my )?(?:trivia|quiz) score$|^reset (?:my )?(?:trivia|quiz) score$/,
    examples: ['trivia score', "what's my trivia score", 'reset my trivia score'],
    async run(m, k) {
      if (/^reset/.test(m.input || '')) { k.store.set('gm.trivia', { right: 0, total: 0 }); return k.say('Trivia score reset. A clean slate, sir.') }
      const s = k.store.get('gm.trivia', { right: 0, total: 0 }), pc = s.total ? Math.round(s.right / s.total * 100) : 0;
      k.panel('TRIVIA SCORE', k.ui.big(`${s.right}/${s.total}`, pc + '%') + k.ui.chips(['another trivia question', 'reset my trivia score']), 'game');
      return k.say(s.total ? `You've answered ${s.right} of ${s.total} correctly. That's ${pc} percent.` : 'No trivia answered yet. Shall we begin?');
    },
  },
  {
    id: 'gm_riddle', name: 'Riddle', desc: 'A riddle, with a button to reveal the answer.',
    re: /^(?:tell me |give me |ask me )?(?:a |another )?riddle$|^riddle me this$/,
    examples: ['tell me a riddle', 'riddle me this', 'another riddle'],
    async run(m, k) {
      const [q, a] = pick(RIDDLES);
      const wb = k.panel('RIDDLE', CSS + k.ui.quote(q) + `<div class="gm-btns">${btn('Reveal the answer', 'data-reveal')}</div><div class="gm-msg"></div>` + k.ui.chips(['another riddle']), 'game');
      on(wb, '[data-reveal]', b => { b.disabled = true; set(wb, '.gm-msg', esc(a + '.')); k.say(`The answer is: ${a.toLowerCase()}.`) });
      return k.say(`${q} Take your time.`);
    },
  },
  {
    id: 'gm_wyr', name: 'Would you rather', desc: 'A would-you-rather dilemma with two buttons.',
    re: /^(?:let'?s play |play )?(?:a |another )?(?:game of )?would you rather(?: game| question)?$|^(?:ask me |give me )(?:a |another )?would you rather(?: question)?$/,
    examples: ['would you rather', "let's play would you rather", 'ask me a would you rather question'],
    async run(m, k) {
      const [a, b] = pick(WYR);
      const wb = k.panel('WOULD YOU RATHER', CSS + k.ui.h('Would you rather…') + `<div class="gm-btns gm-col">${btn(k.cap(a), 'data-i="0"')}${btn(k.cap(b), 'data-i="1"')}</div><div class="gm-msg"></div>` + k.ui.chips(['would you rather']), 'game');
      on(wb, '[data-i]', el => {
        all(wb, '[data-i]').forEach(x => { x.disabled = true }); el.classList.add('ok');
        const pc = 35 + rnd(40), line = `${pick(['Bold choice.', 'Sensible.', 'A choice of rare distinction.', 'I would have chosen the same.', 'Interesting. I shall make a note.'])} I'd estimate ${pc} percent of people agree.`;
        set(wb, '.gm-msg', esc(line)); k.say(line);
      });
      return k.say(`Would you rather ${a}, or ${b}?`);
    },
  },
  {
    id: 'gm_truthdare', name: 'Truth or dare', desc: 'Family-friendly truth or dare.',
    re: /^(?:let'?s play |play )?truth or dare$|^(?:give me|ask me|i choose|i pick|i'?ll take|i'?ll pick) (?:a )?(truth|dare)$/,
    examples: ['truth or dare', "let's play truth or dare", 'i choose dare', 'give me a truth'],
    async run(m, k) {
      const give = w => w === 'truth' ? pick(TRUTHS) : pick(DARES);
      if (m[1]) { const t = give(m[1]); k.panel(m[1].toUpperCase(), CSS + k.ui.quote(t) + k.ui.chips(['give me a truth', 'give me a dare']), 'game'); return k.say(`${k.cap(m[1])}: ${t}`) }
      const wb = k.panel('TRUTH OR DARE', CSS + k.ui.h('Truth or dare?') + `<div class="gm-btns">${btn('Truth', 'data-td="truth"')}${btn('Dare', 'data-td="dare"')}</div><div class="gm-msg"></div>`, 'game');
      on(wb, '[data-td]', b => { const t = give(b.dataset.td); set(wb, '.gm-msg', esc(t)); k.say(t) });
      return k.say('Truth or dare? Choose wisely.');
    },
  },
  {
    id: 'gm_coin', name: 'Flip a coin', desc: 'Heads or tails.',
    re: /^(?:flip|toss) (?:a |the )?coin(?: for me)?$|^(?:coin (?:flip|toss)|heads or tails)$/,
    examples: ['flip a coin', 'heads or tails', 'toss a coin'],
    async run(m, k) {
      const h = Math.random() < 0.5, r = h ? 'Heads' : 'Tails';
      k.panel('COIN FLIP', k.ui.big(r) + k.ui.chips(['flip a coin']), 'game');
      return k.say(pick([`It's ${r.toLowerCase()}.`, `${r}. The coin has spoken.`, `${r}, I'm afraid. Or delighted, depending.`]));
    },
  },
  {
    id: 'gm_dice', name: 'Roll dice', desc: 'Roll any dice: a d20, 2d6, three dice...',
    re: /^(?:roll|throw) (?:me )?(?:an? |the |some )?(?:(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten) ?)?(?:d(\d{1,4})|(?:(\d{1,4})[- ]sided )?(?:dice|die))$/,
    examples: ['roll the dice', 'roll 2d6', 'roll a d20', 'roll two dice'],
    async run(m, k) {
      const n = Math.min(20, Math.max(1, m[1] ? (NUMW[m[1]] || +m[1]) : 1)), sides = Math.max(2, +(m[2] || m[3] || 6));
      const r = Array.from({ length: n }, () => 1 + rnd(sides)), sum = r.reduce((a, b) => a + b, 0);
      const show = sides === 6 ? r.map(x => FACE[x - 1]).join(' ') : r.join(' + ');
      k.panel(`DICE · ${n}D${sides}`, k.ui.big(sum, n > 1 ? 'total' : '') + `<p style="font-size:${sides === 6 ? 54 : 22}px;margin:6px 0">${esc(show)}</p>` + k.ui.chips([m.input || 'roll the dice']), 'game');
      return k.say(n === 1 ? `You rolled ${sum}.${sides === 20 && sum === 20 ? ' A natural twenty. Magnificent.' : sides === 20 && sum === 1 ? ' A one. Dreadfully sorry.' : ''}` : `${r.join(', ')}. That's ${sum} in total.`);
    },
  },
  {
    id: 'gm_8ball', name: 'Magic 8-ball', desc: 'Ask the magic 8-ball a yes-or-no question.',
    re: /^(?:ask )?(?:the )?magic (?:8|eight)[- ]?ball(?:,? (.+))?$|^(?:8|eight)[- ]ball,? (.+)$/,
    examples: ['magic 8 ball will i be rich', 'ask the magic eight ball', '8 ball should i get a cat'],
    async run(m, k) {
      const q = m[1] || m[2], a = pick(EIGHT);
      k.panel('MAGIC 8-BALL', (q ? k.ui.p('“' + k.cap(q.charAt(0)) + q.slice(1) + '?”') : '') + k.ui.big('🎱') + k.ui.quote(a) + k.ui.chips(['ask the magic eight ball']), 'game');
      return k.say(q ? `The eight ball says: ${a}` : `Ask your question silently. The eight ball says: ${a}`);
    },
  },
  {
    id: 'gm_rps', name: 'Rock paper scissors', desc: 'Rock, paper, scissors against Jarvis, with buttons.',
    re: /^(?:let'?s play |play )?rock,? paper,? scissors(?: with me)?$|^(?:rock,? paper,? scissors,? |i (?:choose|pick|play|go with|throw) )(rock|paper|scissors)$/,
    examples: ['rock paper scissors', "let's play rock paper scissors", 'i choose rock', 'rock paper scissors paper'],
    async run(m, k) {
      const E = { rock: '✊', paper: '✋', scissors: '✌️' }, beats = { rock: 'scissors', paper: 'rock', scissors: 'paper' };
      const st = { me: 0, you: 0 };
      const play = you => {
        const me = pick(Object.keys(E)); let line;
        if (me === you) line = `I chose ${me} too. A draw.`;
        else if (beats[you] === me) { st.you++; line = `I chose ${me}. You win, ${you} beats ${me}.` }
        else { st.me++; line = `I chose ${me}. I win, ${me} beats ${you}.` }
        return { line, html: `<p style="font-size:54px;margin:6px 0">${E[you]} <span style="font-size:20px">vs</span> ${E[me]}</p><p>${esc(line)}</p><p class="note">You ${st.you} · Jarvis ${st.me}</p>` };
      };
      const first = m[1] ? play(m[1]) : null;
      const wb = k.panel('ROCK PAPER SCISSORS', CSS + k.ui.h('Rock, paper, scissors', 'Pick your weapon') + `<div class="gm-btns">${Object.keys(E).map(x => btn(E[x] + ' ' + k.cap(x), `data-rps="${x}"`)).join('')}</div><div class="gm-r">${first ? first.html : ''}</div>`, 'game');
      on(wb, '[data-rps]', b => { const r = play(b.dataset.rps); set(wb, '.gm-r', r.html); k.say(r.line) });
      return k.say(first ? first.line : 'Rock, paper, scissors. Make your choice on the display.');
    },
  },
  {
    id: 'gm_picker', name: 'Pick for me', desc: 'Picks one option from a list you say aloud.',
    re: /^(?:help me )?(?:pick|choose|decide|select)(?: one)? (?:between|from|among|out of) (.+)$|^(?:pick|choose) one of (.+)$|^(?:pick|choose) for me,? (.+)$/,
    examples: ['pick between pizza, sushi and curry', 'choose between tea or coffee', 'help me decide between the beach and the mountains'],
    async run(m, k) {
      const opts = (m[1] || m[2] || m[3]).split(/\s*,\s*(?:and |or )?|\s+(?:and|or)\s+/).map(s => s.replace(/^(?:the|a|an) /, '').trim()).filter(Boolean);
      if (opts.length < 2) return k.say('I need at least two options to choose between, sir.');
      const c = pick(opts);
      k.panel('DECISION', k.ui.big(k.cap(c)) + k.ui.list(opts.map(o => ({ title: k.cap(o), meta: o === c ? '✓' : '' }))) + k.ui.chips([m.input || 'pick between yes and no']), 'game');
      return k.say(pick([`${k.cap(c)}. Decision made.`, `I'd go with ${c}.`, `${k.cap(c)}, without a shadow of a doubt.`]));
    },
  },
  {
    id: 'gm_twister', name: 'Tongue twister', desc: 'A tongue twister to try.',
    re: /^(?:tell me |give me |say )?(?:a |another )?tongue[- ]twisters?$/,
    examples: ['tell me a tongue twister', 'tongue twister', 'another tongue twister'],
    async run(m, k) {
      const t = pick(TWISTERS);
      k.panel('TONGUE TWISTER', k.ui.quote(t) + k.ui.note('Now say it three times, fast.') + k.ui.chips(['another tongue twister']), 'game');
      return k.say(`${t} Now you try it, three times fast.`);
    },
  },
  {
    id: 'gm_scramble', name: 'Word scramble', desc: 'Unscramble a word by tapping letters.',
    re: /^(?:let'?s play |play )?(?:a )?(?:word scramble|scramble|unscramble|anagram)(?: game)?$|^scrambled? words?(?: game)?$/,
    examples: ['word scramble', "let's play word scramble", 'anagram game'],
    async run(m, k) {
      let word, letters, used, guess, score = 0;
      const fresh = () => { word = pick(WORDS); do letters = shuffle([...word]); while (letters.join('') === word); used = []; guess = '' };
      const view = (msg = '') => `<div class="gm-word">${esc(guess.toUpperCase().padEnd(word.length, '_').split('').join(' '))}</div>
        <div class="gm-btns gm-keys">${letters.map((l, i) => btn(l.toUpperCase(), `data-l="${i}"${used.includes(i) ? ' disabled' : ''}`)).join('')}</div>
        <div class="gm-btns">${btn('Undo', 'data-a="undo"')}${btn('Clear', 'data-a="clear"')}${btn('Give up', 'data-a="give"')}${btn('New word', 'data-a="new"')}</div>
        <div class="gm-msg">${esc(msg)}</div><p class="note">Solved: ${score}</p>`;
      fresh();
      const wb = k.panel('WORD SCRAMBLE', CSS + k.ui.h('Unscramble the word', `${word.length} letters`) + `<div class="gm-s">${view()}</div>`, 'game');
      const draw = msg => set(wb, '.gm-s', view(msg));
      on(wb, '[data-l]', b => {
        const i = +b.dataset.l; used.push(i); guess += letters[i];
        if (guess.length < word.length) return draw();
        if (guess === word) { score++; const line = pick(['Correct. Splendidly unscrambled.', `${k.cap(word)}. Quite right.`, 'Bravo. Next word coming up.']); k.say(line); fresh(); draw(line + ' New word ready.') }
        else { used = []; guess = ''; draw('Not quite. Try again.'); k.say('Not quite. Do try again.') }
      });
      on(wb, '[data-a]', b => {
        const a = b.dataset.a;
        if (a === 'undo') { used.pop(); guess = guess.slice(0, -1); draw() }
        else if (a === 'clear') { used = []; guess = ''; draw() }
        else if (a === 'give') { const w = word; k.say(`The word was ${w}.`); fresh(); draw(`It was ${w.toUpperCase()}. New word ready.`) }
        else { fresh(); draw('New word ready.') }
      });
      return k.say(`Unscramble these ${word.length} letters. Tap them in order on the display.`);
    },
  },
  {
    id: 'gm_maths', name: 'Maths quiz', desc: 'Ten quick-fire arithmetic questions with buttons.',
    re: /^(?:let'?s play |play |give me |start )?(?:a )?(?:maths?|mental maths?|arithmetic|times tables?|sums) (?:quiz|game|challenge|test|questions?)$|^quiz me on (?:maths?|arithmetic|times tables|sums)$/,
    examples: ['maths quiz', 'give me a math challenge', 'quiz me on times tables'],
    async run(m, k) {
      const tables = /times/.test(m.input || '');
      let n = 0, right = 0, cur;
      const make = () => {
        const op = tables ? '×' : pick(['+', '−', '×', '÷']); let a, b, ans;
        if (op === '+') { a = 2 + rnd(98); b = 2 + rnd(98); ans = a + b } else if (op === '−') { a = 10 + rnd(90); b = 1 + rnd(a); ans = a - b }
        else if (op === '×') { a = 2 + rnd(11); b = 2 + rnd(11); ans = a * b } else { b = 2 + rnd(11); ans = 2 + rnd(11); a = b * ans }
        const opts = new Set([ans]); while (opts.size < 4) { const d = ans + (rnd(2) ? 1 : -1) * (1 + rnd(Math.max(3, Math.round(ans * 0.2)))); if (d >= 0) opts.add(d) }
        return { text: `${a} ${op} ${b}`, ans, opts: shuffle([...opts]) };
      };
      const view = (msg = '') => n >= 10 ? `<div class="big">${right}/10</div><p>${esc(msg)}</p>` : `${k.ui.h(`Question ${n + 1} of 10`, `Score ${right}`)}<div class="big">${esc(cur.text)} = ?</div><div class="gm-btns">${cur.opts.map(o => btn(String(o), `data-m="${o}"`)).join('')}</div><div class="gm-msg">${esc(msg)}</div>`;
      cur = make();
      const wb = k.panel(tables ? 'TIMES TABLES' : 'MATHS QUIZ', CSS + `<div class="gm-mq">${view()}</div>`, 'game');
      on(wb, '[data-m]', b => {
        const ok = +b.dataset.m === cur.ans; if (ok) right++;
        const msg = ok ? 'Correct.' : `No, ${cur.text} is ${cur.ans}.`; n++;
        if (n >= 10) { const end = `You scored ${right} out of 10. ${right >= 9 ? 'Positively Newtonian.' : right >= 6 ? 'Very respectable.' : 'Practice makes perfect, sir.'}`; set(wb, '.gm-mq', view(end) + k.ui.chips(['maths quiz'])); return k.say(end) }
        cur = make(); set(wb, '.gm-mq', view(msg)); if (!ok) k.say(msg);
      });
      return k.say(`Ten questions. First up: what is ${cur.text.replace('−', 'minus').replace('×', 'times').replace('÷', 'divided by')}?`);
    },
  },
  {
    id: 'gm_flag', name: 'Guess the flag', desc: 'Name the country from its flag (flagcdn.com).',
    re: /^(?:let'?s play |play )?(?:a )?(?:guess the flag|flags? quiz|flags? game|which country is this flag)$/,
    examples: ['guess the flag', "let's play guess the flag", 'flag quiz'],
    async run(m, k) {
      k.status('RAISING THE FLAGS');
      const codes = await k.get('https://flagcdn.com/en/codes.json', { ttl: 86400 });
      const pool = Object.entries(codes).filter(([c]) => c.length === 2 && !['eu', 'un', 'aq', 'um', 'bv', 'hm', 'sj'].includes(c));
      const four = shuffle(pool).slice(0, 4), right = four[0], opts = shuffle(four.map(x => x[1]));
      const wb = k.panel('GUESS THE FLAG', CSS + k.ui.h('Which country flies this flag?') + `<img class="gm-flag" src="https://flagcdn.com/w320/${right[0]}.png" alt="A flag">` + mcHtml(opts) + k.ui.chips(['guess the flag']), 'game');
      mcBind(k, wb, opts, opts.indexOf(right[1]), { wrong: c => `Not quite. That is the flag of ${c}.` });
      return k.say('Which country does this flag belong to?');
    },
  },
  {
    id: 'gm_hangman', name: 'Hangman', desc: 'Classic hangman, playable with letter buttons.',
    re: /^(?:let'?s play |play |start )?(?:a )?(?:game of )?hangman(?: game)?$/,
    examples: ['hangman', "let's play hangman", 'play a game of hangman'],
    async run(m, k) {
      const [word, hint] = pick(HANG); const got = new Set(), miss = new Set(); let over = false;
      const parts = ['<line x1="10" y1="140" x2="110" y2="140"/>', '<line x1="30" y1="140" x2="30" y2="10"/><line x1="30" y1="10" x2="90" y2="10"/><line x1="90" y1="10" x2="90" y2="28"/>',
        '<circle cx="90" cy="40" r="12"/>', '<line x1="90" y1="52" x2="90" y2="92"/>', '<line x1="90" y1="62" x2="72" y2="78"/><line x1="90" y1="62" x2="108" y2="78"/>', '<line x1="90" y1="92" x2="76" y2="118"/><line x1="90" y1="92" x2="104" y2="118"/>'];
      const view = msg => `<svg viewBox="0 0 130 150" width="130" height="150" style="stroke:var(--c);stroke-width:3;fill:none;filter:drop-shadow(0 0 4px var(--c))">${parts.slice(0, miss.size).join('')}</svg>
        <div class="gm-word">${[...word].map(c => got.has(c) || over ? c.toUpperCase() : '_').join(' ')}</div>
        <div class="gm-btns gm-keys">${[...'abcdefghijklmnopqrstuvwxyz'].map(c => btn(c.toUpperCase(), `data-h="${c}"${got.has(c) || miss.has(c) || over ? ' disabled' : ''}`, got.has(c) ? 'ok' : miss.has(c) ? 'no' : '')).join('')}</div>
        <div class="gm-msg">${esc(msg || `${6 - miss.size} lives left`)}</div>`;
      const wb = k.panel('HANGMAN', CSS + k.ui.h('Hangman', `Category: ${hint} · ${word.length} letters`) + `<div class="gm-h">${view()}</div>` + k.ui.chips(['play hangman']), 'game');
      on(wb, '[data-h]', b => {
        const c = b.dataset.h; (word.includes(c) ? got : miss).add(c);
        if ([...word].every(x => got.has(x))) { over = true; const l = `${word.toUpperCase()}. You win, and with ${6 - miss.size} lives to spare.`; set(wb, '.gm-h', view(l)); return k.say(`Splendid. You got ${word}.`) }
        if (miss.size >= 6) { over = true; const l = `Out of lives. The word was ${word.toUpperCase()}.`; set(wb, '.gm-h', view(l)); return k.say(`Hard luck. The word was ${word}.`) }
        set(wb, '.gm-h', view());
      });
      return k.say(`Hangman. ${word.length} letters, category ${hint.toLowerCase()}. Tap a letter to begin.`);
    },
  },
  {
    id: 'gm_ttt', name: 'Tic-tac-toe', desc: 'Noughts and crosses against Jarvis.',
    re: /^(?:let'?s play |play |start )?(?:a )?(?:game of )?(?:tic[- ]?tac[- ]?toe|noughts and crosses|naughts and crosses|x'?s and o'?s)(?: with me| against you)?$/,
    examples: ['tic tac toe', "let's play noughts and crosses", 'play tic-tac-toe with me'],
    async run(m, k) {
      let b = Array(9).fill(null), over = false; const st = k.store.get('gm.ttt', { you: 0, me: 0, draw: 0 });
      const view = msg => `<div class="gm-ttt">${b.map((v, i) => btn(v || '', `data-t="${i}"${v || over ? ' disabled' : ''}`, v === 'X' ? 'x' : v === 'O' ? 'o' : '')).join('')}</div><div class="gm-msg">${esc(msg)}</div><p class="note">You ${st.you} · Jarvis ${st.me} · Draws ${st.draw}</p>${over ? `<div class="gm-btns">${btn('Play again', 'data-again')}</div>` : ''}`;
      const end = w => { over = true; const line = w === 'X' ? pick(['You win. I demand a rematch.', 'Well played. I was clearly distracted.']) : w === 'O' ? pick(['I win. Do try not to take it personally.', 'Victory is mine. Again?']) : pick(['A draw. Honour is satisfied.', 'Stalemate. A gentleman\'s result.']); st[w === 'X' ? 'you' : w === 'O' ? 'me' : 'draw']++; k.store.set('gm.ttt', st); k.say(line); return line };
      const wb = k.panel('TIC-TAC-TOE', CSS + k.ui.h('Noughts and crosses', 'You are X. You go first.') + `<div class="gm-t">${view('Your move.')}</div>`, 'game');
      on(wb, '[data-t]', el => {
        if (over) return; const i = +el.dataset.t; if (b[i]) return; b[i] = 'X';
        let w = winner(b); if (w) return set(wb, '.gm-t', view(end(w)));
        const free = b.map((v, j) => v ? -1 : j).filter(j => j >= 0);
        const j = Math.random() < 0.2 ? pick(free) : minimax(b, 'O').i; b[j] = 'O';
        w = winner(b); set(wb, '.gm-t', view(w ? end(w) : 'Your move.'));
      });
      on(wb, '[data-again]', () => { b = Array(9).fill(null); over = false; set(wb, '.gm-t', view('New game. Your move.')) });
      return k.say(`Noughts and crosses. You're X, and you go first.`);
    },
  },
  {
    id: 'gm_card', name: 'Draw a card', desc: 'Draws a random playing card.',
    re: /^(?:draw|pick|deal) (?:me )?(?:a )?(?:random )?(?:playing )?card$/,
    examples: ['draw a card', 'pick a card', 'deal me a card'],
    async run(m, k) {
      const [s, sn] = pick(SUITS), r = pick(RANKS), red = s === '♥' || s === '♦';
      k.panel('YOUR CARD', `<div class="big" style="color:${red ? '#ff6b6b' : '#fff'}">${r.length > 2 ? r[0] : r}${s}</div>` + k.ui.p(`${r} of ${sn}`) + k.ui.chips(['draw a card']), 'game');
      return k.say(`The ${r.toLowerCase()} of ${sn}.`);
    },
  },
  {
    id: 'gm_higherlower', name: 'Higher or lower', desc: 'Guess whether the next card is higher or lower.',
    re: /^(?:let'?s play |play )?(?:a game of )?higher or lower(?: game)?$/,
    examples: ['higher or lower', "let's play higher or lower"],
    async run(m, k) {
      const draw = () => ({ v: 1 + rnd(13), s: pick(SUITS)[0] });
      const lab = c => (c.v === 1 ? 'A' : c.v > 10 ? 'JQK'[c.v - 11] : c.v) + c.s;
      const said = c => c.v === 1 ? 'an ace' : c.v > 10 ? ['a jack', 'a queen', 'a king'][c.v - 11] : (c.v === 8 ? 'an ' : 'a ') + c.v;
      let cur = draw(), streak = 0, best = k.store.get('gm.hl', 0);
      const view = msg => `<div class="big">${lab(cur)}</div><div class="gm-btns">${btn('▲ Higher', 'data-hl="up"')}${btn('▼ Lower', 'data-hl="down"')}</div><div class="gm-msg">${esc(msg)}</div><p class="note">Streak ${streak} · Best ${best}</p>`;
      const wb = k.panel('HIGHER OR LOWER', CSS + k.ui.h('Higher or lower?', 'Aces low. Equal cards count against you.') + `<div class="gm-hl">${view('')}</div>`, 'game');
      on(wb, '[data-hl]', b => {
        const nx = draw(), ok = b.dataset.hl === 'up' ? nx.v > cur.v : nx.v < cur.v; cur = nx;
        let msg; if (ok) { streak++; if (streak > best) { best = streak; k.store.set('gm.hl', best) } msg = `${lab(nx)}. Correct.` } else { msg = `${lab(nx)}. Unlucky, the streak ends at ${streak}.`; k.say(`Unlucky, it was ${said(nx)}. Streak over at ${streak}.`); streak = 0 }
        set(wb, '.gm-hl', view(msg));
      });
      return k.say(`Higher or lower. The first card is ${said(cur)}.`);
    },
  },
  {
    id: 'gm_guessnum', name: 'Guess my number', desc: 'Jarvis thinks of a number from 1 to 100; you guess.',
    re: /^(?:let'?s play |play )?(?:guess my number|guess the number|number guessing game)$/,
    examples: ['guess my number', "let's play guess the number"],
    async run(m, k) {
      const n = 1 + rnd(100); let tries = 0;
      const wb = k.panel('GUESS MY NUMBER', CSS + k.ui.h('I\'m thinking of a number', 'Between 1 and 100') + `<div class="gm-btns"><input class="gm-in" type="number" min="1" max="100" placeholder="1-100">${btn('Guess', 'data-g')}</div><div class="gm-msg"></div>`, 'game');
      const guess = () => {
        const inp = wb.querySelector && wb.querySelector('.gm-in'); const g = inp ? Math.round(+inp.value) : NaN; if (!g) return;
        tries++; const line = g === n ? `Correct, it was ${n}. You took ${tries} ${tries === 1 ? 'guess' : 'guesses'}.` : g < n ? `Higher than ${g}.` : `Lower than ${g}.`;
        set(wb, '.gm-msg', esc(line)); k.say(line); if (inp) { inp.value = ''; inp.focus && inp.focus() }
      };
      on(wb, '[data-g]', guess);
      if (wb && wb.addEventListener) wb.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target && e.target.classList && e.target.classList.contains('gm-in')) guess() });
      return k.say('I am thinking of a number between one and a hundred. Type your guess on the display.');
    },
  },
  {
    id: 'gm_emoji', name: 'Emoji film quiz', desc: 'Guess the film from emojis.',
    re: /^(?:let'?s play |play |give me )?(?:an? |another )?emoji (?:film|movie) (?:quiz|game|puzzle|riddle)$|^(?:guess the (?:film|movie) from (?:the )?emojis?)$/,
    examples: ['emoji movie quiz', 'guess the film from emojis', 'another emoji film puzzle'],
    async run(m, k) {
      const [e, film] = pick(EMOJI), opts = shuffle([film, ...shuffle(EMOJI.filter(x => x[1] !== film)).slice(0, 3).map(x => x[1])]);
      const wb = k.panel('EMOJI FILM QUIZ', CSS + `<div class="big">${esc(e)}</div>` + mcHtml(opts) + k.ui.chips(['another emoji film puzzle']), 'game');
      mcBind(k, wb, opts, opts.indexOf(film), { wrong: f => `Not quite. It was ${f.replace(/\.$/, '')}.` });
      return k.say('Which film is this? The emojis are on the display.');
    },
  },
];
export default skills;
