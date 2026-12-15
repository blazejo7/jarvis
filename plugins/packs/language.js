// Language and words: translation, phrasebook, word finding (Datamuse), spelling, etymology,
// pronunciation, slang, word games and codes (NATO, Morse, pig latin), emoji lookup.
export const category = 'language';

// ---------- languages: name -> [ISO code for translation, BCP-47 locale for speech] ----------
const LANGS = {
  afrikaans: ['af', 'af-ZA'], albanian: ['sq', 'sq-AL'], amharic: ['am', 'am-ET'], arabic: ['ar', 'ar-SA'], armenian: ['hy', 'hy-AM'],
  azerbaijani: ['az', 'az-AZ'], basque: ['eu', 'eu-ES'], belarusian: ['be', 'be-BY'], bengali: ['bn', 'bn-BD'], bosnian: ['bs', 'bs-BA'],
  bulgarian: ['bg', 'bg-BG'], burmese: ['my', 'my-MM'], catalan: ['ca', 'ca-ES'], chinese: ['zh-CN', 'zh-CN'], mandarin: ['zh-CN', 'zh-CN'],
  'simplified chinese': ['zh-CN', 'zh-CN'], 'traditional chinese': ['zh-TW', 'zh-TW'], cantonese: ['zh-TW', 'zh-HK'], croatian: ['hr', 'hr-HR'],
  czech: ['cs', 'cs-CZ'], danish: ['da', 'da-DK'], dutch: ['nl', 'nl-NL'], flemish: ['nl', 'nl-BE'], english: ['en', 'en-GB'], esperanto: ['eo', 'eo'],
  estonian: ['et', 'et-EE'], filipino: ['tl', 'fil-PH'], tagalog: ['tl', 'fil-PH'], finnish: ['fi', 'fi-FI'], french: ['fr', 'fr-FR'],
  galician: ['gl', 'gl-ES'], georgian: ['ka', 'ka-GE'], german: ['de', 'de-DE'], greek: ['el', 'el-GR'], gujarati: ['gu', 'gu-IN'],
  'haitian creole': ['ht', 'ht-HT'], hausa: ['ha', 'ha-NG'], hawaiian: ['haw', 'haw-US'], hebrew: ['he', 'he-IL'], hindi: ['hi', 'hi-IN'],
  hungarian: ['hu', 'hu-HU'], icelandic: ['is', 'is-IS'], igbo: ['ig', 'ig-NG'], indonesian: ['id', 'id-ID'], irish: ['ga', 'ga-IE'],
  italian: ['it', 'it-IT'], japanese: ['ja', 'ja-JP'], javanese: ['jv', 'jv-ID'], kannada: ['kn', 'kn-IN'], kazakh: ['kk', 'kk-KZ'],
  khmer: ['km', 'km-KH'], korean: ['ko', 'ko-KR'], kurdish: ['ku', 'ku-TR'], kyrgyz: ['ky', 'ky-KG'], lao: ['lo', 'lo-LA'], latin: ['la', 'it-IT'],
  latvian: ['lv', 'lv-LV'], lithuanian: ['lt', 'lt-LT'], luxembourgish: ['lb', 'lb-LU'], macedonian: ['mk', 'mk-MK'], malagasy: ['mg', 'mg-MG'],
  malay: ['ms', 'ms-MY'], malayalam: ['ml', 'ml-IN'], maltese: ['mt', 'mt-MT'], maori: ['mi', 'mi-NZ'], marathi: ['mr', 'mr-IN'],
  mongolian: ['mn', 'mn-MN'], nepali: ['ne', 'ne-NP'], norwegian: ['no', 'nb-NO'], pashto: ['ps', 'ps-AF'], persian: ['fa', 'fa-IR'],
  farsi: ['fa', 'fa-IR'], polish: ['pl', 'pl-PL'], portuguese: ['pt', 'pt-PT'], 'brazilian portuguese': ['pt-BR', 'pt-BR'], punjabi: ['pa', 'pa-IN'],
  romanian: ['ro', 'ro-RO'], russian: ['ru', 'ru-RU'], samoan: ['sm', 'sm-WS'], 'scottish gaelic': ['gd', 'gd-GB'], gaelic: ['gd', 'gd-GB'],
  serbian: ['sr', 'sr-RS'], sindhi: ['sd', 'sd-PK'], sinhala: ['si', 'si-LK'], slovak: ['sk', 'sk-SK'], slovenian: ['sl', 'sl-SI'],
  somali: ['so', 'so-SO'], spanish: ['es', 'es-ES'], 'mexican spanish': ['es', 'es-MX'], sundanese: ['su', 'su-ID'], swahili: ['sw', 'sw-KE'],
  swedish: ['sv', 'sv-SE'], tajik: ['tg', 'tg-TJ'], tamil: ['ta', 'ta-IN'], tatar: ['tt', 'tt-RU'], telugu: ['te', 'te-IN'], thai: ['th', 'th-TH'],
  turkish: ['tr', 'tr-TR'], turkmen: ['tk', 'tk-TM'], ukrainian: ['uk', 'uk-UA'], urdu: ['ur', 'ur-PK'], uyghur: ['ug', 'ug-CN'], uzbek: ['uz', 'uz-UZ'],
  vietnamese: ['vi', 'vi-VN'], welsh: ['cy', 'cy-GB'], xhosa: ['xh', 'xh-ZA'], yiddish: ['yi', 'yi'], yoruba: ['yo', 'yo-NG'], zulu: ['zu', 'zu-ZA'],
};
const LANG_RE = Object.keys(LANGS).sort((a, b) => b.length - a.length).join('|');
const CODE_NAME = {}; for (const [n, [c]] of Object.entries(LANGS)) { const b = c.split('-')[0]; if (!CODE_NAME[b]) CODE_NAME[b] = n; }
Object.assign(CODE_NAME, { zh: 'chinese', pt: 'portuguese', es: 'spanish', nl: 'dutch', tl: 'filipino', fa: 'persian', iw: 'hebrew', fil: 'filipino', nb: 'norwegian' });
const langName = code => { const c = String(code || '').toLowerCase().split(/[-_]/)[0]; return CODE_NAME[c] ? cap1(CODE_NAME[c]) : String(code || 'unknown').toUpperCase(); };
const cap1 = s => String(s).charAt(0).toUpperCase() + String(s).slice(1);
const joinAnd = a => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const clean = s => String(s || '').trim().replace(/^["'“‘]+|["'”’]+$/g, '').replace(/^the (?:word|phrase|letters) /, '').trim();

// ---------- speech in another language (browser only; harmless in Node) ----------
function voiceFor(locale) {
  if (typeof window === 'undefined' || !window.speechSynthesis) return null;
  const vs = window.speechSynthesis.getVoices() || [], L = locale.toLowerCase(), base = L.split('-')[0];
  return vs.find(v => v.lang && v.lang.replace('_', '-').toLowerCase() === L) || vs.find(v => v.lang && v.lang.toLowerCase().startsWith(base)) || null;
}
function speakIn(text, locale, rate = 0.85) {
  try {
    if (typeof window === 'undefined' || !window.speechSynthesis || typeof window.SpeechSynthesisUtterance === 'undefined') return false;
    const u = new window.SpeechSynthesisUtterance(text); u.lang = locale; u.rate = rate;
    const v = voiceFor(locale); if (v) u.voice = v;
    window.speechSynthesis.speak(u); return true;
  } catch { return false }
}
const canSpeak = locale => !!voiceFor(locale);
// Wire a "play" button in a panel, if the panel is a real element.
function wire(wb, sel, fn) { try { const b = wb && wb.querySelector && wb.querySelector(sel); if (b && b.addEventListener) b.addEventListener('click', e => { e.stopPropagation(); fn() }) } catch {} }
const playBtn = (label = '▶ Play') => `<div class="chips"><button type="button" class="lg-play">${label}</button></div>`;

// ---------- translation: MyMemory first, Google's keyless endpoint as a fallback ----------
async function translate(k, q, from, to) {
  const tcode = LANGS[to] ? LANGS[to][0] : to, fcode = from && LANGS[from] ? LANGS[from][0] : '';
  try {
    const d = await k.get(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(q)}&langpair=${fcode || 'autodetect'}|${tcode}`, { ttl: 86400 });
    const t = d && d.responseData && d.responseData.translatedText;
    if (d && +d.responseStatus === 200 && t && !/MYMEMORY WARNING|QUERY LENGTH LIMIT|INVALID/i.test(t)) {
      const det = d.responseData.detectedLanguage || fcode || (d.matches && d.matches[0] && d.matches[0].source) || '';
      return { text: k.strip(t), src: det, via: 'MyMemory' };
    }
  } catch {}
  const d = await k.get(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=${fcode || 'auto'}&tl=${tcode}&dt=t&dt=rm&q=${encodeURIComponent(q)}`, { ttl: 86400 });
  const segs = (d && d[0]) || [];
  const text = segs.filter(s => s && s[0] != null).map(s => s[0]).join('').trim();
  const rom = (segs.find(s => s && s[0] == null && s[2]) || [])[2] || '';
  if (!text) throw new Error('the translation service gave me nothing back');
  return { text, rom, src: d[2] || fcode, via: 'Google Translate' };
}

// ---------- Datamuse ----------
const dm = (k, qs, max = 24) => k.get(`https://api.datamuse.com/words?${qs}&max=${max}`, { ttl: 86400 }).then(r => Array.isArray(r) ? r : []);
const words = r => r.map(x => x.word).filter(w => w && !/[^a-z \-']/i.test(w));
async function wordPanel(k, { title, sub, list, word, phrase, empty, say }) {
  if (!list.length) { k.panel(title, k.ui.h(cap1(word), sub) + k.ui.p(empty)); return k.say(empty) }
  k.panel(title, k.ui.h(cap1(word), sub) + k.ui.list(list.slice(0, 18).map(w => ({ title: w, run: phrase ? phrase(w) : undefined }))) + k.ui.note('Source: Datamuse'));
  return k.say(say(list));
}

// ---------- local tables ----------
const PHRASES = ['Hello', 'Please', 'Thank you', 'Excuse me', 'How much is this?', 'Where is the toilet?'];
const BOOK = {
  spanish: ['es-ES', [['Hola'], ['Por favor'], ['Gracias'], ['Disculpe'], ['¿Cuánto cuesta?'], ['¿Dónde está el baño?']]],
  french: ['fr-FR', [['Bonjour'], ["S'il vous plaît"], ['Merci'], ['Excusez-moi'], ["C'est combien ?"], ['Où sont les toilettes ?']]],
  german: ['de-DE', [['Hallo'], ['Bitte'], ['Danke'], ['Entschuldigung'], ['Wie viel kostet das?'], ['Wo ist die Toilette?']]],
  italian: ['it-IT', [['Ciao'], ['Per favore'], ['Grazie'], ['Mi scusi'], ['Quanto costa?'], ["Dov'è il bagno?"]]],
  portuguese: ['pt-PT', [['Olá'], ['Por favor'], ['Obrigado'], ['Com licença'], ['Quanto custa?'], ['Onde é a casa de banho?']]],
  polish: ['pl-PL', [['Dzień dobry'], ['Proszę'], ['Dziękuję'], ['Przepraszam'], ['Ile to kosztuje?'], ['Gdzie jest toaleta?']]],
  dutch: ['nl-NL', [['Hallo'], ['Alstublieft'], ['Dank u wel'], ['Pardon'], ['Hoeveel kost het?'], ['Waar is het toilet?']]],
  greek: ['el-GR', [['Γειά σας', 'Yia sas'], ['Παρακαλώ', 'Parakaló'], ['Ευχαριστώ', 'Efcharistó'], ['Συγγνώμη', 'Signómi'], ['Πόσο κάνει;', 'Póso kánei?'], ['Πού είναι η τουαλέτα;', 'Poú íne i toualéta?']]],
  turkish: ['tr-TR', [['Merhaba'], ['Lütfen'], ['Teşekkür ederim'], ['Affedersiniz'], ['Bu ne kadar?'], ['Tuvalet nerede?']]],
  russian: ['ru-RU', [['Здравствуйте', 'Zdravstvuyte'], ['Пожалуйста', 'Pozhaluysta'], ['Спасибо', 'Spasibo'], ['Извините', 'Izvinite'], ['Сколько это стоит?', 'Skolko eto stoit?'], ['Где туалет?', 'Gde tualet?']]],
  japanese: ['ja-JP', [['こんにちは', 'Konnichiwa'], ['お願いします', 'Onegaishimasu'], ['ありがとうございます', 'Arigatō gozaimasu'], ['すみません', 'Sumimasen'], ['いくらですか？', 'Ikura desu ka?'], ['トイレはどこですか？', 'Toire wa doko desu ka?']]],
  chinese: ['zh-CN', [['你好', 'Nǐ hǎo'], ['请', 'Qǐng'], ['谢谢', 'Xièxie'], ['不好意思', 'Bù hǎoyìsi'], ['多少钱？', 'Duōshao qián?'], ['洗手间在哪里？', 'Xǐshǒujiān zài nǎlǐ?']]],
  korean: ['ko-KR', [['안녕하세요', 'Annyeonghaseyo'], ['주세요', 'Juseyo'], ['감사합니다', 'Gamsahamnida'], ['실례합니다', 'Sillyehamnida'], ['얼마예요?', 'Eolmayeyo?'], ['화장실이 어디예요?', 'Hwajangsiri eodiyeyo?']]],
  thai: ['th-TH', [['สวัสดีครับ / ค่ะ', 'Sawasdee khrap / kha'], ['กรุณา', 'Karuna'], ['ขอบคุณครับ / ค่ะ', 'Khop khun khrap / kha'], ['ขอโทษครับ / ค่ะ', 'Kho thot khrap / kha'], ['เท่าไหร่ครับ / คะ', 'Tao rai khrap / kha?'], ['ห้องน้ำอยู่ที่ไหน', 'Hong nam yu thi nai?']]],
  vietnamese: ['vi-VN', [['Xin chào'], ['Làm ơn'], ['Cảm ơn'], ['Xin lỗi'], ['Bao nhiêu tiền?'], ['Nhà vệ sinh ở đâu?']]],
  arabic: ['ar-SA', [['مرحبا', 'Marhaba'], ['من فضلك', 'Min fadlak'], ['شكرا', 'Shukran'], ['لو سمحت', 'Law samaht'], ['بكم هذا؟', 'Bikam hādhā?'], ['أين الحمام؟', 'Ayna al-hammām?']]],
  hindi: ['hi-IN', [['नमस्ते', 'Namaste'], ['कृपया', 'Kripya'], ['धन्यवाद', 'Dhanyavaad'], ['माफ़ कीजिए', 'Maaf kijiye'], ['यह कितने का है?', 'Yeh kitne ka hai?'], ['शौचालय कहाँ है?', 'Shauchalay kahan hai?']]],
  indonesian: ['id-ID', [['Halo'], ['Tolong'], ['Terima kasih'], ['Permisi'], ['Berapa harganya?'], ['Di mana toilet?']]],
};
const BOOK_ALIAS = { mandarin: 'chinese', spain: 'spanish', mexico: 'spanish', france: 'french', germany: 'german', austria: 'german', italy: 'italian', portugal: 'portuguese', brazil: 'portuguese', poland: 'polish', netherlands: 'dutch', holland: 'dutch', amsterdam: 'dutch', greece: 'greek', turkey: 'turkish', russia: 'russian', japan: 'japanese', china: 'chinese', korea: 'korean', 'south korea': 'korean', thailand: 'thai', bangkok: 'thai', vietnam: 'vietnamese', egypt: 'arabic', morocco: 'arabic', dubai: 'arabic', india: 'hindi', indonesia: 'indonesian', bali: 'indonesian' };
const BOOK_RE = [...Object.keys(BOOK), ...Object.keys(BOOK_ALIAS)].sort((a, b) => b.length - a.length).join('|');

const NUMS = {
  chinese: ['zh-CN', [['一', 'yī'], ['二', 'èr'], ['三', 'sān'], ['四', 'sì'], ['五', 'wǔ'], ['六', 'liù'], ['七', 'qī'], ['八', 'bā'], ['九', 'jiǔ'], ['十', 'shí']]],
  japanese: ['ja-JP', [['一', 'ichi'], ['二', 'ni'], ['三', 'san'], ['四', 'yon / shi'], ['五', 'go'], ['六', 'roku'], ['七', 'nana / shichi'], ['八', 'hachi'], ['九', 'kyū'], ['十', 'jū']]],
  thai: ['th-TH', [['หนึ่ง ๑', 'nùeng'], ['สอง ๒', 'sǎwng'], ['สาม ๓', 'sǎam'], ['สี่ ๔', 'sìi'], ['ห้า ๕', 'hâa'], ['หก ๖', 'hòk'], ['เจ็ด ๗', 'jèt'], ['แปด ๘', 'bpàet'], ['เก้า ๙', 'gâo'], ['สิบ ๑๐', 'sìp']]],
  korean: ['ko-KR', [['하나 · 일', 'hana · il'], ['둘 · 이', 'dul · i'], ['셋 · 삼', 'set · sam'], ['넷 · 사', 'net · sa'], ['다섯 · 오', 'daseot · o'], ['여섯 · 육', 'yeoseot · yuk'], ['일곱 · 칠', 'ilgop · chil'], ['여덟 · 팔', 'yeodeol · pal'], ['아홉 · 구', 'ahop · gu'], ['열 · 십', 'yeol · sip']]],
  vietnamese: ['vi-VN', [['một', 'mot'], ['hai', 'hai'], ['ba', 'ba'], ['bốn', 'bon'], ['năm', 'nam'], ['sáu', 'sau'], ['bảy', 'bay'], ['tám', 'tam'], ['chín', 'chin'], ['mười', 'muoi']]],
  hindi: ['hi-IN', [['एक', 'ek'], ['दो', 'do'], ['तीन', 'teen'], ['चार', 'chaar'], ['पाँच', 'paanch'], ['छह', 'chhah'], ['सात', 'saat'], ['आठ', 'aath'], ['नौ', 'nau'], ['दस', 'das']]],
};

const PROVERBS = [
  ['french', 'fr-FR', "Petit à petit, l'oiseau fait son nid.", 'Little by little, the bird builds its nest.', 'Patience gets things done.'],
  ['french', 'fr-FR', 'Quand on parle du loup, on en voit la queue.', 'Speak of the wolf and you see its tail.', 'Speak of the devil.'],
  ['german', 'de-DE', 'Ich verstehe nur Bahnhof.', 'I only understand train station.', "It's all Greek to me."],
  ['german', 'de-DE', 'Alles hat ein Ende, nur die Wurst hat zwei.', 'Everything has an end, only the sausage has two.', 'All good things come to an end.'],
  ['german', 'de-DE', 'Tomaten auf den Augen haben.', 'To have tomatoes on your eyes.', 'To miss the obvious.'],
  ['spanish', 'es-ES', 'No hay mal que por bien no venga.', 'There is no bad from which good does not come.', 'Every cloud has a silver lining.'],
  ['spanish', 'es-ES', 'Estar en las nubes.', 'To be in the clouds.', 'To be daydreaming.'],
  ['italian', 'it-IT', 'Chi dorme non piglia pesci.', 'Whoever sleeps catches no fish.', 'The early bird catches the worm.'],
  ['italian', 'it-IT', 'In bocca al lupo.', 'Into the mouth of the wolf.', 'Good luck, or break a leg.'],
  ['polish', 'pl-PL', 'Nie mój cyrk, nie moje małpy.', 'Not my circus, not my monkeys.', 'Not my problem.'],
  ['polish', 'pl-PL', 'Gdzie kucharek sześć, tam nie ma co jeść.', 'Where there are six cooks, there is nothing to eat.', 'Too many cooks spoil the broth.'],
  ['japanese', 'ja-JP', '猿も木から落ちる (Saru mo ki kara ochiru)', 'Even monkeys fall from trees.', 'Even experts make mistakes.'],
  ['japanese', 'ja-JP', '七転び八起き (Nana korobi ya oki)', 'Fall seven times, get up eight.', 'Never give up.'],
  ['japanese', 'ja-JP', '花より団子 (Hana yori dango)', 'Dumplings over flowers.', 'Substance over style.'],
  ['chinese', 'zh-CN', '千里之行，始于足下 (Qiānlǐ zhī xíng, shǐ yú zú xià)', 'A journey of a thousand miles begins beneath your feet.', 'Every great task starts with one step.'],
  ['chinese', 'zh-CN', '画蛇添足 (Huà shé tiān zú)', 'Drawing a snake and adding feet.', 'Spoiling something by overdoing it.'],
  ['thai', 'th-TH', 'น้ำขึ้นให้รีบตัก (Nam khuen hai rip tak)', 'When the water rises, hurry and scoop it.', 'Make hay while the sun shines.'],
  ['thai', 'th-TH', 'ไก่เห็นตีนงู งูเห็นนมไก่ (Kai hen tin ngu, ngu hen nom kai)', "The chicken sees the snake's feet and the snake sees the chicken's breasts.", "Two people who know each other's secrets."],
  ['russian', 'ru-RU', 'Без труда не вытащишь и рыбку из пруда. (Bez truda ne vytashchish i rybku iz pruda)', "Without effort you can't even pull a fish out of the pond.", 'No pain, no gain.'],
  ['swedish', 'sv-SE', 'Det är ingen ko på isen.', 'There is no cow on the ice.', 'No need to worry.'],
  ['dutch', 'nl-NL', 'Nu komt de aap uit de mouw.', 'Now the monkey comes out of the sleeve.', 'Now the truth comes out.'],
  ['portuguese', 'pt-PT', 'Quem não tem cão, caça com gato.', 'Whoever has no dog hunts with a cat.', 'Make do with what you have.'],
  ['korean', 'ko-KR', '고래 싸움에 새우 등 터진다 (Gorae ssaume saeu deung teojinda)', "When whales fight, the shrimp's back is broken.", 'The little people suffer when the powerful quarrel.'],
  ['turkish', 'tr-TR', 'Damlaya damlaya göl olur.', 'Drop by drop, a lake is formed.', 'Small efforts add up.'],
  ['welsh', 'cy-GB', 'Dyfal donc a dyr y garreg.', 'Persistent tapping breaks the stone.', 'Perseverance wins.'],
  ['greek', 'el-GR', 'Η γλώσσα κόκαλα δεν έχει και κόκαλα τσακίζει. (I glóssa kókala den échei kai kókala tsakízei)', 'The tongue has no bones, yet it breaks bones.', 'Words can wound.'],
  ['hindi', 'hi-IN', 'अब पछताए होत क्या जब चिड़िया चुग गई खेत (Ab pachhtaye hot kya jab chidiya chug gayi khet)', 'What use is regret once the birds have eaten the field?', "No use crying over spilt milk."],
  ['vietnamese', 'vi-VN', 'Có công mài sắt, có ngày nên kim.', 'Grind iron long enough and one day it becomes a needle.', 'Persistence pays.'],
];
const PROV_RE = [...new Set(PROVERBS.map(p => p[0]))].join('|');

const WOTD = 'serendipity ephemeral ebullient mellifluous quixotic sanguine laconic ineffable halcyon luminous ubiquitous eloquent gregarious magnanimous perspicacious sycophant verisimilitude zephyr lugubrious panacea ethereal effervescent resilience nefarious obfuscate penchant quintessential ruminate sagacious tenacious vicarious whimsical cacophony diaphanous epiphany felicity garrulous hubris idyllic juxtapose kismet labyrinth maverick nostalgia oblivion paradigm quandary reverie solitude talisman umbrage wanderlust zenith aplomb bucolic cajole dulcet eclectic fastidious gossamer harbinger imbroglio jubilant kaleidoscope languid mercurial nonchalant opulent palimpsest quagmire raconteur scintillating tranquil unequivocal vivacious wistful zealous alacrity beguile clandestine demure enigma flabbergast gallivant insouciant jocund knell meander nebulous obsequious plethora quell resplendent susurrus tryst uncanny verdant winsome yearn zest ameliorate bombastic conundrum discombobulate esoteric flummox gumption hullabaloo indefatigable juggernaut kerfuffle lollygag malarkey nincompoop onomatopoeia persnickety rambunctious skedaddle taciturn voracious wherewithal petrichor sonorous cogent dalliance ennui furtive gaffe hapless incandescent jovial lilt mirth nuance oeuvre pithy quip rapport serene tenuous unfettered vestige wane'.split(' ');

const NATO = { a: 'Alfa', b: 'Bravo', c: 'Charlie', d: 'Delta', e: 'Echo', f: 'Foxtrot', g: 'Golf', h: 'Hotel', i: 'India', j: 'Juliett', k: 'Kilo', l: 'Lima', m: 'Mike', n: 'November', o: 'Oscar', p: 'Papa', q: 'Quebec', r: 'Romeo', s: 'Sierra', t: 'Tango', u: 'Uniform', v: 'Victor', w: 'Whiskey', x: 'X-ray', y: 'Yankee', z: 'Zulu', 0: 'Zero', 1: 'One', 2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven', 8: 'Eight', 9: 'Niner' };
const MORSE = { a: '.-', b: '-...', c: '-.-.', d: '-..', e: '.', f: '..-.', g: '--.', h: '....', i: '..', j: '.---', k: '-.-', l: '.-..', m: '--', n: '-.', o: '---', p: '.--.', q: '--.-', r: '.-.', s: '...', t: '-', u: '..-', v: '...-', w: '.--', x: '-..-', y: '-.--', z: '--..', 0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.', '.': '.-.-.-', ',': '--..--', '?': '..--..', "'": '.----.', '!': '-.-.--', '/': '-..-.', '&': '.-...', ':': '---...', '=': '-...-', '+': '.-.-.', '-': '-....-', '@': '.--.-.' };
const DEMORSE = Object.fromEntries(Object.entries(MORSE).map(([a, b]) => [b, a]));
const SCRABBLE = { a: 1, e: 1, i: 1, o: 1, u: 1, l: 1, n: 1, s: 1, t: 1, r: 1, d: 2, g: 2, b: 3, c: 3, m: 3, p: 3, f: 4, h: 4, v: 4, w: 4, y: 4, k: 5, j: 8, x: 8, q: 10, z: 10 };

// 150 common emoji: "char name|keywords"
const EMOJI = `😀 grinning face|smile happy grin
😂 face with tears of joy|laugh lol funny crying laughing
🤣 rolling on the floor laughing|rofl laugh
😊 smiling face with smiling eyes|blush happy smile
😍 smiling face with heart eyes|love crush adore
😘 face blowing a kiss|kiss love
😉 winking face|wink flirt
😎 smiling face with sunglasses|cool sunglasses
🤔 thinking face|think hmm wonder
😐 neutral face|meh blank
🙄 face with rolling eyes|eye roll annoyed
😴 sleeping face|sleep tired zzz
😢 crying face|sad tear cry
😭 loudly crying face|sob cry sad
😡 enraged face|angry mad rage
😱 face screaming in fear|scared scream shock
🤯 exploding head|mind blown shocked
🥳 partying face|party celebrate birthday
🤩 star struck|excited wow amazed
😇 smiling face with halo|angel innocent
🙃 upside down face|silly sarcasm
😬 grimacing face|awkward eek
🤢 nauseated face|sick gross ill
🤮 face vomiting|vomit sick
🤧 sneezing face|sneeze cold flu
😷 face with medical mask|mask sick
🥶 cold face|cold freezing
🥵 hot face|hot heat sweating
🤓 nerd face|nerd geek glasses
🤗 hugging face|hug
🤫 shushing face|quiet secret shh
🤐 zipper mouth face|secret silent
😏 smirking face|smirk smug
🥺 pleading face|puppy eyes please
😤 face with steam from nose|frustrated triumph huff
🤠 cowboy hat face|cowboy
🤡 clown face|clown
👻 ghost|halloween spooky
💀 skull|dead death dying laughing
👽 alien|ufo extraterrestrial
🤖 robot|robot bot machine ai
💩 pile of poo|poop
👍 thumbs up|like yes approve good ok
👎 thumbs down|dislike no bad
👏 clapping hands|clap applause bravo
🙌 raising hands|hooray celebrate praise
🙏 folded hands|pray please thanks thank you
👋 waving hand|wave hello hi bye goodbye
✌️ victory hand|peace victory
🤞 crossed fingers|luck hope fingers crossed
👌 ok hand|ok perfect
🤝 handshake|deal agreement shake
💪 flexed biceps|strong muscle gym strength
👀 eyes|look see watching
🧠 brain|smart mind think
❤️ red heart|love heart
💔 broken heart|heartbreak sad
💕 two hearts|love
🔥 fire|hot lit flame
✨ sparkles|sparkle magic shiny
⭐ star|star favourite
🌟 glowing star|shine star
💯 hundred points|100 perfect score
✅ check mark button|done tick yes correct
❌ cross mark|no wrong cancel
⚠️ warning|caution alert
❓ question mark|question
❗ exclamation mark|exclamation important
💤 zzz|sleep sleeping
💡 light bulb|idea light
🎉 party popper|party celebrate congratulations tada
🎂 birthday cake|birthday cake
🎁 wrapped gift|present gift birthday christmas
🎄 christmas tree|christmas xmas holiday
🎃 jack o lantern|halloween pumpkin
🏆 trophy|win winner award champion
🥇 first place medal|gold medal winner
⚽ soccer ball|football soccer
🏀 basketball|basketball
🎾 tennis|tennis ball
🎮 video game|gaming game controller
🎵 musical note|music note song
🎸 guitar|guitar music rock
🎬 clapper board|film movie cinema
📷 camera|photo picture
📱 mobile phone|phone smartphone cell
💻 laptop|computer laptop
⌚ watch|watch time
⏰ alarm clock|alarm clock time wake
📅 calendar|date calendar schedule
📌 pushpin|pin
📎 paperclip|clip attachment
✏️ pencil|pencil write
📚 books|books study library read
📝 memo|note write memo
💰 money bag|money rich cash
💸 money with wings|spend money expensive
💳 credit card|card payment
🛒 shopping cart|shopping cart trolley
🔑 key|key lock
🔒 locked|lock secure
🔔 bell|bell notification
📢 loudspeaker|announcement loud
🚀 rocket|rocket launch space
✈️ airplane|plane flight travel aeroplane
🚗 automobile|car drive
🚲 bicycle|bike cycle
🚆 train|train rail
🚢 ship|ship boat cruise
🏠 house|home house
🏖️ beach with umbrella|beach holiday summer
⛰️ mountain|mountain
🌍 globe showing europe africa|earth world globe
🌙 crescent moon|moon night
☀️ sun|sun sunny weather
🌈 rainbow|rainbow pride
☁️ cloud|cloud cloudy
🌧️ cloud with rain|rain rainy
⛄ snowman|snow winter
❄️ snowflake|snow cold winter
⚡ high voltage|lightning electric power thunder
🌊 water wave|wave sea ocean surf
🌸 cherry blossom|flower blossom spring
🌹 rose|rose flower romance
🌻 sunflower|sunflower flower
🌵 cactus|cactus desert
🍀 four leaf clover|luck lucky clover irish
🌲 evergreen tree|tree forest
🐶 dog face|dog puppy
🐱 cat face|cat kitten
🐭 mouse face|mouse
🐰 rabbit face|rabbit bunny
🦊 fox|fox
🐻 bear|bear
🐼 panda|panda
🐨 koala|koala
🐯 tiger face|tiger
🦁 lion|lion
🐮 cow face|cow
🐷 pig face|pig
🐸 frog|frog
🐵 monkey face|monkey
🙈 see no evil monkey|monkey shy embarrassed
🐔 chicken|chicken hen
🐧 penguin|penguin
🐦 bird|bird
🦄 unicorn|unicorn magic
🐝 honeybee|bee
🦋 butterfly|butterfly
🐢 turtle|turtle tortoise slow
🐍 snake|snake
🐙 octopus|octopus
🐬 dolphin|dolphin
🐳 spouting whale|whale
🦈 shark|shark
🍎 red apple|apple fruit
🍌 banana|banana fruit
🍓 strawberry|strawberry fruit
🍉 watermelon|watermelon fruit
🍋 lemon|lemon sour
🥑 avocado|avocado
🍕 pizza|pizza food
🍔 hamburger|burger food
🍟 french fries|chips fries
🌮 taco|taco mexican
🍣 sushi|sushi japanese
🍜 steaming bowl|noodles ramen soup
🍝 spaghetti|pasta spaghetti
🍩 doughnut|donut doughnut
🍪 cookie|cookie biscuit
🍫 chocolate bar|chocolate
🍦 soft ice cream|ice cream
☕ hot beverage|coffee tea hot drink
🍵 teacup without handle|tea green tea
🍺 beer mug|beer pint
🍷 wine glass|wine red wine
🥂 clinking glasses|cheers toast champagne
🍾 bottle with popping cork|champagne celebrate
🇬🇧 flag united kingdom|uk britain british england
🇺🇸 flag united states|usa america american
🇹🇭 flag thailand|thailand thai
🇵🇱 flag poland|poland polish`.split('\n').map(l => { const i = l.indexOf(' '), [name, kw] = l.slice(i + 1).split('|'); return { c: l.slice(0, i), name, kw: (name + ' ' + kw).toLowerCase() } });

const BAD = /\b(?:fuck|shit|cunt|bitch|dick|cock|puss(?:y|ies)|sex|sexual|porn|nigg|fag|rape|whore|slut|cum|penis|vagina|anal|anus|nude|naked|ass|asshole|arse|retard|tit|tits|boob|horny|masturb|dildo|orgasm|jizz|kill yourself|suicide|nazi|incest|genital|erection|semen|bastard|wank|twat|prick|hooker|stripper|bdsm|orgy|faggot|tranny|spic|chink|kike)\w*/i;

const dist = (a, b) => { // optimal string alignment distance (counts swaps as one)
  const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
    const c = a[i - 1] === b[j - 1] ? 0 : 1;
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[m][n];
};
const freq = x => { const t = (x.tags || []).find(t => t.startsWith('f:')); return t ? +t.slice(2) : 0 };

async function dictEntry(k, w) {
  try { const d = await k.get('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(w), { ttl: 86400 }); return Array.isArray(d) ? d : [] } catch { return [] }
}

// ======================================================================================
export const skills = [
  // ---------------- translation ----------------
  {
    id: 'lg_translate', name: 'Translate', desc: 'Translates a word or phrase into any of 90 languages and says it in a native voice.',
    re: new RegExp(`^(?:(?:can you |please )?translate|how (?:do|would|can|should) (?:you|i) say|how to say) (.+?)(?: from (${LANG_RE}))? (?:in|into|to) (${LANG_RE})$|^(?:what(?:'s| is) )?the (${LANG_RE}) (?:word|phrase|expression) for (.+)$`),
    examples: ['translate good morning to thai', 'how do you say thank you in polish', 'translate where is the station into japanese', "what's the french word for butterfly", 'translate hola from spanish to english'],
    async run(m, k) {
      const q = clean(m[1] || m[5]), from = m[2] || '', to = m[3] || m[4];
      k.status('TRANSLATING');
      const r = await translate(k, q, from, to);
      const [, locale] = LANGS[to], src = langName(r.src || from || 'en');
      const wb = k.panel('TRANSLATE · ' + to.toUpperCase(), k.ui.h(r.text, r.rom || undefined) + k.ui.kv([['From', src], ['To', cap1(to)], ['Original', q]]) + playBtn('▶ Say it again') +
        k.ui.chips([`how do you say ${q} in ${to === 'japanese' ? 'korean' : 'japanese'}`, `basic ${to} phrases`]) + k.ui.note('Translation by ' + r.via));
      wire(wb, '.lg-play', () => speakIn(r.text, locale));
      if (canSpeak(locale)) return k.say(`In ${cap1(to)}, ${q} is:`).then(() => { speakIn(r.text, locale) });
      const rom = r.rom && !/[\u0300-\u036f]/.test(r.rom.normalize('NFD').replace(/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/g, 'a')) ? r.rom : '';
      return k.say(`In ${cap1(to)}, ${q} is ${rom || r.text}.`);
    },
  },
  {
    id: 'lg_detect', name: 'Detect a language', desc: 'Works out which language a phrase is in, and translates it.',
    re: /^(?:(?:what|which) language is (?!spoken|used|the official|best|easiest|hardest)(?:this |the phrase |the word )?(.+)|detect (?:the )?language (?:of )?(.+)|(?:what|which) language does (.+?) come from)$/,
    examples: ['what language is guten morgen', 'detect the language of obrigado', 'which language is dziękuję'],
    async run(m, k) {
      const q = clean(m[1] || m[2] || m[3]);
      k.status('DETECTING LANGUAGE');
      const r = await translate(k, q, '', 'english');
      const name = langName(r.src);
      k.panel('LANGUAGE DETECTED', k.ui.big(name, r.src ? String(r.src).toUpperCase() : '') + k.ui.kv([['Phrase', q], ['In English', r.text]]) + k.ui.note('Detection by ' + r.via));
      if (!r.src) return k.say(`I can't be certain of the language, ${k.name()}, but in English it reads: ${r.text}.`);
      return k.say(/^en/i.test(r.src) ? `That appears to be English already, ${k.name()}.` : `That's ${name}, ${k.name()}. It means: ${r.text}.`);
    },
  },
  {
    id: 'lg_languages', name: 'Translation languages', desc: 'Lists every language Jarvis can translate into.',
    re: /^(?:(?:what|which) languages (?:can|do) you (?:translate|speak|know|understand)(?: into)?|list (?:the |all )?(?:translation )?languages(?: you (?:can )?(?:translate|speak))?)$/,
    examples: ['what languages can you translate', 'which languages do you speak', 'list translation languages'],
    async run(m, k) {
      const names = Object.keys(LANGS).sort();
      k.panel('LANGUAGES · ' + names.length, k.ui.h(names.length + ' languages', 'Say “translate … to …” or “how do you say … in …”') +
        k.ui.table(['Language', 'Code', 'Voice'], names.map(n => [cap1(n), LANGS[n][0], LANGS[n][1]])));
      return k.say(`I can translate into ${names.length} languages, ${k.name()}, from Afrikaans to Zulu. The full list is on the display.`);
    },
  },
  {
    id: 'lg_phrasebook', name: 'Travel phrasebook', desc: 'Hello, please, thank you, how much and where is the toilet in 18 languages.',
    re: new RegExp(`^(?:(?:a |the |show )?(?:travel )?phrase ?book (?:for|in) (${BOOK_RE})|(?:some )?(?:basic|travel|useful|essential|key|common|survival) (${BOOK_RE}) phrases|(?:some )?(?:basic|travel|useful|essential|key|common|survival) phrases (?:for|in) (${BOOK_RE})|teach me (?:some |basic )?(${BOOK_RE})(?: phrases)?)$`),
    examples: ['phrasebook for thai', 'basic japanese phrases', 'travel phrases for poland', 'teach me some italian'],
    async run(m, k) {
      const key = m[1] || m[2] || m[3] || m[4], lang = BOOK[key] ? key : BOOK_ALIAS[key], [locale, rows] = BOOK[lang];
      const wb = k.panel('PHRASEBOOK · ' + lang.toUpperCase(), k.ui.h(cap1(lang) + ' for travellers', 'Tap play to hear each phrase') +
        k.ui.table(['English', cap1(lang), 'Say it'], rows.map((r, i) => [PHRASES[i], r[0], r[1] || r[0]])) + playBtn('▶ Hear them all') +
        k.ui.chips([`count to ten in ${NUMS[lang] ? lang : 'japanese'}`, `translate good evening to ${lang}`]));
      wire(wb, '.lg-play', () => rows.forEach(r => speakIn(r[0].replace(/ \/ .*/, ''), locale)));
      const hello = rows[0][1] || rows[0][0], thanks = rows[2][1] || rows[2][0];
      return k.say(`In ${cap1(lang)}, hello is ${hello.replace(/ \/ .*/, '')}, and thank you is ${thanks.replace(/ \/ .*/, '')}. The rest of your phrasebook is on the display, ${k.name()}.`);
    },
  },
  {
    id: 'lg_numbers', name: 'Count to ten', desc: 'Numbers one to ten in Chinese, Japanese, Thai, Korean, Vietnamese or Hindi, with pronunciation.',
    re: /^(?:(?:count|numbers?) (?:to|from (?:1|one) to) (?:10|ten) in|(?:1|one) to (?:10|ten) in|numbers in|how (?:do (?:you|i) |to )count(?: to (?:10|ten))? in) (chinese|mandarin|japanese|thai|korean|vietnamese|hindi)$/,
    examples: ['count to ten in japanese', 'numbers in thai', 'how do you count to 10 in chinese'],
    async run(m, k) {
      const lang = m[1] === 'mandarin' ? 'chinese' : m[1], [locale, rows] = NUMS[lang];
      const wb = k.panel('NUMBERS · ' + lang.toUpperCase(), k.ui.h(`One to ten in ${cap1(lang)}`, lang === 'korean' ? 'Native Korean · Sino-Korean' : 'Script and pronunciation') +
        k.ui.table(['#', cap1(lang), 'Say it'], rows.map((r, i) => [String(i + 1), r[0], r[1]])) + playBtn('▶ Count aloud'));
      const say = rows.map(r => r[0].split(' ')[0]).join(', ');
      wire(wb, '.lg-play', () => speakIn(say, locale, 0.7));
      if (canSpeak(locale)) return k.say(`Here we are, ${k.name()}. One to ten in ${cap1(lang)}:`).then(() => { speakIn(say, locale, 0.7) });
      return k.say(`One to ten in ${cap1(lang)}: ${rows.map(r => r[1].split(' / ')[0].split(' · ')[0]).join(', ')}.`);
    },
  },
  {
    id: 'lg_proverb', name: 'Proverb of the day', desc: 'A proverb or idiom from another language, with its literal meaning.',
    re: new RegExp(`^(?:(?:foreign |language )(?:quote|proverb|saying|idiom|phrase) of the day|(?:proverb|idiom) of the day|(?:give me |tell me |share )?an? (?:foreign|random foreign|(${PROV_RE})) (?:proverb|saying|idiom))$`),
    examples: ['proverb of the day', 'language quote of the day', 'tell me a japanese proverb', 'give me a foreign idiom'],
    async run(m, k) {
      const day = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / 864e5);
      const pool = m[1] ? PROVERBS.filter(p => p[0] === m[1]) : PROVERBS;
      const p = /of the day$/.test(m[0]) ? pool[day % pool.length] : k.pick(pool);
      const wb = k.panel('PROVERB · ' + p[0].toUpperCase(), k.ui.quote(p[2], cap1(p[0])) + k.ui.kv([['Literally', p[3]], ['Meaning', p[4]]]) + playBtn('▶ Hear it'));
      wire(wb, '.lg-play', () => speakIn(p[2].replace(/\s*\(.*\)\s*$/, ''), p[1]));
      return k.say(`A ${cap1(p[0])} saying, ${k.name()}: ${p[3]} In other words, ${p[4].charAt(0).toLowerCase() + p[4].slice(1)}`);
    },
  },

  // ---------------- word finding (Datamuse) ----------------
  {
    id: 'lg_synonyms', name: 'Synonyms', desc: 'Other words that mean the same thing.',
    re: /^(?:synonyms? (?:for|of)|(?:an)?other words? for|what(?:'s| is| are) (?:a |another |other |some )?(?:synonyms?|words?) for|a better word for|a fancier word for) (.+)$/,
    examples: ['synonyms for happy', "what's another word for tired", 'a fancier word for big'],
    async run(m, k) {
      const w = clean(m[1]); k.status('FINDING SYNONYMS');
      const [syn, ml] = await Promise.all([dm(k, 'rel_syn=' + encodeURIComponent(w) + '&md=f', 60), dm(k, 'ml=' + encodeURIComponent(w), 30)]);
      const list = [...new Set([...words(syn.sort((x, y) => freq(y) - freq(x))), ...words(ml)])].filter(x => x !== w && !x.includes(' '));
      return wordPanel(k, { title: 'SYNONYMS · ' + w, word: w, sub: 'Words with a similar meaning', list, phrase: x => 'synonyms for ' + x,
        empty: `I'm afraid I have no synonyms for ${w}, ${k.name()}.`, say: l => `A few alternatives to ${w}: ${joinAnd(l.slice(0, 4))}.` });
    },
  },
  {
    id: 'lg_antonyms', name: 'Antonyms', desc: 'Words with the opposite meaning.',
    re: /^(?:antonyms? (?:for|of)|opposites? (?:for|of)|what(?:'s| is) the opposite of|the opposite of) (.+)$/,
    examples: ['antonyms for generous', "what's the opposite of ancient", 'opposite of brave'],
    async run(m, k) {
      const w = clean(m[1]); k.status('FINDING OPPOSITES');
      const list = words(await dm(k, 'rel_ant=' + encodeURIComponent(w)));
      return wordPanel(k, { title: 'ANTONYMS · ' + w, word: w, sub: 'Words with the opposite meaning', list, phrase: x => 'synonyms for ' + x,
        empty: `I can't find a true opposite of ${w}, ${k.name()}.`, say: l => `The opposite of ${w} would be ${joinAnd(l.slice(0, 3))}.` });
    },
  },
  {
    id: 'lg_rhymes', name: 'Rhymes', desc: 'Words that rhyme, perfect and near.',
    re: /^(?:(?:what |which )?(?:words? )?(?:that |which )?rhymes? with|rhymes? for|find (?:me )?(?:a )?rhymes? for) (.+)$/,
    examples: ['what rhymes with orange', 'words that rhyme with moon', 'rhymes for love'],
    async run(m, k) {
      const w = clean(m[1]); k.status('FINDING RHYMES');
      let list = words(await dm(k, 'rel_rhy=' + encodeURIComponent(w), 30)), near = false;
      if (!list.length) { list = words(await dm(k, 'rel_nry=' + encodeURIComponent(w), 30)); near = true }
      return wordPanel(k, { title: 'RHYMES · ' + w, word: w, sub: near ? 'No perfect rhymes, so here are near rhymes' : 'Perfect rhymes', list, phrase: x => 'rhymes for ' + x,
        empty: `Nothing rhymes with ${w}, ${k.name()}. Poets have suffered for centuries.`, say: l => `${near ? 'Nothing quite rhymes, but close enough' : 'Rhymes for ' + w}: ${joinAnd(l.slice(0, 5))}.` });
    },
  },
  {
    id: 'lg_soundslike', name: 'Sounds like', desc: 'Words that sound like a word, including homophones.',
    re: /^(?:(?:what |which )?words? (?:that )?sounds? like|homophones? (?:of|for)|what sounds like) (.+)$/,
    examples: ['words that sound like knight', 'homophones of there', 'what sounds like flour'],
    async run(m, k) {
      const w = clean(m[1]); k.status('LISTENING');
      const list = words(await dm(k, 'sl=' + encodeURIComponent(w), 20)).filter(x => x !== w);
      return wordPanel(k, { title: 'SOUNDS LIKE · ' + w, word: w, sub: 'Words that sound alike', list,
        empty: `Nothing sounds quite like ${w}, ${k.name()}.`, say: l => `${cap1(w)} sounds rather like ${joinAnd(l.slice(0, 4))}.` });
    },
  },
  {
    id: 'lg_related', name: 'Related words', desc: 'Words associated with a topic, handy for brainstorming.',
    re: /^(?:words? (?:related|associated|connected) (?:to|with)|words? about|brainstorm words (?:for|about)) (.+)$/,
    examples: ['words related to ocean', 'words associated with winter', 'brainstorm words for coffee'],
    async run(m, k) {
      const w = clean(m[1]); k.status('BRAINSTORMING');
      let list = words(await dm(k, 'rel_trg=' + encodeURIComponent(w), 30));
      if (list.length < 6) list = [...new Set([...list, ...words(await dm(k, 'ml=' + encodeURIComponent(w), 30))])];
      return wordPanel(k, { title: 'RELATED · ' + w, word: w, sub: 'Words people associate with it', list, phrase: x => 'words related to ' + x,
        empty: `I'm drawing a blank on ${w}, ${k.name()}.`, say: l => `Words that go with ${w}: ${joinAnd(l.slice(0, 5))}.` });
    },
  },
  {
    id: 'lg_adjectives', name: 'Describing words', desc: 'Adjectives commonly used to describe a noun.',
    re: /^(?:adjectives (?:for|to describe|that describe|about)|describing words for|words to describe) (?:a |an |the )?(.+)$/,
    examples: ['adjectives for ocean', 'words to describe a sunset', 'describing words for autumn'],
    async run(m, k) {
      const w = clean(m[1]); k.status('FINDING ADJECTIVES');
      const list = words(await dm(k, 'rel_jjb=' + encodeURIComponent(w), 30));
      return wordPanel(k, { title: 'DESCRIBING · ' + w, word: w, sub: 'Adjectives often used with it', list,
        empty: `I couldn't find adjectives for ${w}, ${k.name()}.`, say: l => `${/^[aeiou]/.test(w) ? 'An' : 'A'} ${w} might be ${joinAnd(l.slice(0, 5))}.` });
    },
  },
  {
    id: 'lg_nouns', name: 'Things described as', desc: 'Nouns commonly described by an adjective.',
    re: /^(?:(?:things|nouns) (?:that (?:are|can be) (?:described as )?|described as )|what (?:things|nouns) (?:are|can be) (?:described as )?)(.+)$/,
    examples: ['things that are fluffy', 'nouns described as ancient', 'what things can be described as velvety'],
    async run(m, k) {
      const w = clean(m[1]); k.status('SEARCHING');
      const list = words(await dm(k, 'rel_jja=' + encodeURIComponent(w), 30));
      return wordPanel(k, { title: 'DESCRIBED AS · ' + w, word: w, sub: 'Things often called ' + w, list,
        empty: `Nothing is commonly called ${w}, it seems, ${k.name()}.`, say: l => `Things often described as ${w}: ${joinAnd(l.slice(0, 5))}.` });
    },
  },
  {
    id: 'lg_pattern', name: 'Words starting or ending with', desc: 'Finds words by their beginning or ending, for crosswords and word games.',
    re: /^words? (?:that )?(?:(?:start|begin)s? with ([a-z]+)(?: and end(?:s)? (?:with|in) ([a-z]+))?|end(?:s|ing)? (?:with|in) ([a-z]+)|ending (?:with|in) ([a-z]+))$/,
    examples: ['words that start with qu', 'words ending in ology', 'words that begin with ph and end with y'],
    async run(m, k) {
      const a = m[1] || '', b = m[2] || m[3] || m[4] || '', pat = a + '*' + b;
      k.status('SEARCHING WORDS');
      const list = words(await dm(k, 'sp=' + encodeURIComponent(pat) + '&md=f', 60)).filter(w => !w.includes(' '));
      const label = a && b ? `starting with ${a} and ending in ${b}` : a ? `starting with ${a}` : `ending in ${b}`;
      return wordPanel(k, { title: 'WORDS · ' + pat.toUpperCase(), word: 'Words ' + label, sub: list.length + ' found', list,
        empty: `I can't find any words ${label}, ${k.name()}.`, say: l => `Words ${label}: ${joinAnd(l.slice(0, 5))}.` });
    },
  },

  // ---------------- dictionary-ish ----------------
  {
    id: 'lg_spell', name: 'Spelling check', desc: 'Checks a spelling and suggests the right one.',
    re: /^(?:how (?:do|should) (?:you|i) spell|how is (.+?) spelt|how is (.+?) spelled|spell ?check|check (?:the )?spelling (?:of|for)|is (.+?) spel(?:led|t) (?:right|correctly)|is this spelled right|spell(?= )(?! .+ (?:backwards?|phonetically|in (?:the )?(?:nato|phonetic|military)(?: alphabet)?)$))\s*(.*)$/,
    examples: ['how do you spell necessary', 'spell check definately', 'is recieve spelled correctly', 'spell accommodation'],
    async run(m, k) {
      const w = clean(m[1] || m[2] || m[3] || m[4]).replace(/[^a-z' -]/g, '');
      if (!w) return k.say(`Which word shall I check, ${k.name()}?`);
      k.status('CHECKING SPELLING');
      const pat = w.length > 3 ? w[0] + '?'.repeat(w.length - 2) + w[w.length - 1] : w;
      const [a, b] = await Promise.all([dm(k, 'sp=' + encodeURIComponent(w) + '&md=f', 20), w.includes(' ') ? [] : dm(k, 'sp=' + encodeURIComponent(pat) + '&md=f', 1000).catch(() => [])]);
      const seen = new Map(); for (const x of [...a, ...b]) if (x.word && !x.word.includes(' ')) seen.set(x.word, x);
      const self = seen.get(w), selfF = self ? freq(self) : 0;
      const cands = [...seen.values()].filter(x => x.word !== w).map(x => ({ w: x.word, d: dist(w, x.word), f: freq(x) })).filter(x => x.d <= 2 && x.f >= 0.5).sort((x, y) => x.d - y.d || y.f - x.f);
      const ok = self && (selfF >= 1 || !cands.some(c => c.d === 1 && c.f > selfF * 50));
      const best = ok ? w : cands[0] && cands[0].w;
      const letters = (best || w).toUpperCase().split('').join(' ');
      k.panel('SPELLING · ' + w, (ok ? k.ui.big(w, '✓ correct', 'up') : best ? k.ui.big(best, 'not “' + w + '”', 'down') : k.ui.big(w, '? unknown', 'down')) +
        k.ui.p(letters) + (cands.length ? k.ui.h('Similar words') + k.ui.chips(cands.slice(0, 8).map(c => 'spell ' + c.w)) : ''));
      if (ok) return k.say(`${cap1(w)} is spelled correctly, ${k.name()}: ${letters}.`);
      if (best) return k.say(`I believe you mean ${best}, ${k.name()}. That's ${letters}.`);
      return k.say(`I don't recognise ${w}, ${k.name()}, and I have no sensible suggestion.`);
    },
  },
  {
    id: 'lg_wotd', name: 'Word of the day', desc: 'A rich English word to learn each day, with its definition.',
    re: /^(?:(?:the |today'?s )?word of the day|today'?s word|teach me a (?:new |fancy |big |random )?word|give me a (?:new |fancy |big |random )word|a random (?:fancy |big )?word)$/,
    examples: ['word of the day', 'teach me a new word', 'give me a fancy word'],
    async run(m, k) {
      const day = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / 864e5);
      const w = /day|today/.test(m[0]) ? WOTD[day % WOTD.length] : k.pick(WOTD);
      k.status('CONSULTING THE DICTIONARY');
      const d = await dictEntry(k, w), e = d[0] || {}, mean = (e.meanings || [])[0] || {}, def = (mean.definitions || [])[0] || {};
      const audio = ((e.phonetics || []).find(p => p.audio) || {}).audio;
      const wb = k.panel('WORD OF THE DAY', k.ui.big(w, e.phonetic || '') + (def.definition ? k.ui.kv([['Part of speech', mean.partOfSpeech]]) + k.ui.quote(def.definition) + (def.example ? k.ui.p('“' + def.example + '”') : '') : k.ui.p('No definition to hand, but it is a fine word to look up.')) +
        (audio ? `<audio controls src="${k.esc(audio)}" style="width:100%;margin:8px 0"></audio>` : '') + k.ui.chips([`synonyms for ${w}`, `etymology of ${w}`, `how do you pronounce ${w}`]));
      wire(wb, '.lg-play', () => {});
      return k.say(def.definition ? `Today's word is ${w}. It means ${def.definition.charAt(0).toLowerCase() + def.definition.slice(1).replace(/\.$/, '')}.` : `Today's word is ${w}, ${k.name()}. A splendid one to drop into conversation.`);
    },
  },
  {
    id: 'lg_etymology', name: 'Word origin', desc: 'Where a word comes from, from Wiktionary.',
    re: /^(?:(?:what(?:'s| is) the )?etymology of (?:the word )?(.+)|(?:what(?:'s| is) the )?origins? of the word (.+)|where does the word (.+?) come from|word origin (?:of|for) (.+))$/,
    examples: ['etymology of serendipity', 'where does the word quarantine come from', 'origin of the word robot'],
    async run(m, k) {
      const w = clean(m[1] || m[2] || m[3] || m[4]); k.status('TRACING ORIGINS');
      let ety = '';
      try {
        const html = await k.text('https://en.wiktionary.org/api/rest_v1/page/mobile-html/' + encodeURIComponent(w.replace(/ /g, '_')), { ttl: 86400 });
        const sec = html.match(/id="Etymology[^"]*"[^>]*>Etymology[\s\S]*?(?=<section|<\/section>)/);
        if (sec) ety = [...sec[0].matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map(x => k.strip(x[1]).replace(/\s+/g, ' ').trim()).filter(Boolean).join(' ');
      } catch {}
      if (!ety) { const d = await dictEntry(k, w); ety = (d.find(e => e.origin) || {}).origin || '' }
      if (!ety) { k.panel('ETYMOLOGY · ' + w, k.ui.h(cap1(w)) + k.ui.p('No etymology on record.') + k.ui.links([['Wiktionary', 'https://en.wiktionary.org/wiki/' + encodeURIComponent(w)]])); return k.say(`I can't trace the origin of ${w}, ${k.name()}. The record is silent.`) }
      ety = ety.replace(/\[\d+\]/g, '');
      k.panel('ETYMOLOGY · ' + w, k.ui.h(cap1(w), 'Word origin') + k.ui.p(ety.slice(0, 1200)) + k.ui.links([['Wiktionary', 'https://en.wiktionary.org/wiki/' + encodeURIComponent(w)]]));
      const first = ety.split(/(?<=\.)\s/)[0].slice(0, 220);
      return k.say(`${cap1(w)}: ${first.replace(/\.$/, '')}.`);
    },
  },
  {
    id: 'lg_pronounce', name: 'Pronunciation', desc: 'How to pronounce a word, with a recording when one exists.',
    re: /^(?:how (?:do (?:you|i)|to|should i|would you) pronounce|pronounce (?:the word )?|pronunciation (?:of|for)|how is (.+?) pronounced$)\s*(.*)$/,
    examples: ['how do you pronounce quinoa', 'pronunciation of epitome', 'how is worcestershire pronounced'],
    async run(m, k) {
      const w = clean(m[1] || m[2]); if (!w) return k.say(`Which word, ${k.name()}?`);
      k.status('FINDING PRONUNCIATION');
      const d = await dictEntry(k, w), ph = d.flatMap(e => e.phonetics || []);
      const ipa = (ph.find(p => p.text) || {}).text || (d[0] || {}).phonetic || '';
      const rec = ph.find(p => p.audio && /-uk\./.test(p.audio)) || ph.find(p => p.audio);
      const wb = k.panel('PRONOUNCE · ' + w, k.ui.big(w, ipa) + (rec ? `<audio controls src="${k.esc(rec.audio)}" style="width:100%;margin:8px 0"></audio>` : '') + playBtn('▶ Say it') +
        (ph.filter(p => p.text).length > 1 ? k.ui.table(['Variant', 'Recording'], ph.filter(p => p.text).map(p => [p.text, p.audio ? (/-uk\./.test(p.audio) ? 'British' : /-us\./.test(p.audio) ? 'American' : 'Yes') : '—'])) : '') +
        (rec ? '' : k.ui.note('No recording on file; the play button uses a synthetic voice.')));
      wire(wb, '.lg-play', () => speakIn(w, 'en-GB', 0.8));
      const play = () => { try { if (rec && typeof Audio !== 'undefined') new Audio(rec.audio).play().catch(() => speakIn(w, 'en-GB', 0.8)); else speakIn(w, 'en-GB', 0.8) } catch {} };
      return k.say(ipa ? `It's pronounced like this, ${k.name()}.` : `I have no phonetic spelling for ${w}, but here is my best attempt.`).then(play);
    },
  },
  {
    id: 'lg_slang', name: 'Slang meaning', desc: 'What a slang term means, from Urban Dictionary, with crude entries filtered out.',
    re: /^(?:urban dictionary|(?:what(?:'s| is) the )?slang (?:meaning|definition) (?:of|for)|what does (.+?) mean in slang|what does the slang (?:word |term )?(.+?) mean|is (.+?) slang for something)\s*(.*)$/,
    examples: ['urban dictionary rizz', 'what does no cap mean in slang', 'slang meaning of yeet'],
    async run(m, k) {
      const w = clean(m[1] || m[2] || m[3] || m[4]); if (!w) return k.say(`Which slang term, ${k.name()}?`);
      k.status('CONSULTING THE STREETS');
      if (BAD.test(w)) return k.say(`I'd rather not look that one up, ${k.name()}.`);
      const d = await k.get('https://api.urbandictionary.com/v0/define?term=' + encodeURIComponent(w), { ttl: 86400 });
      const tidy = s => String(s || '').replace(/[[\]]/g, '').replace(/\r/g, '').trim();
      const list = (d.list || []).filter(x => !BAD.test(x.definition + ' ' + x.example + ' ' + x.word) && x.definition.length < 600).sort((a, b) => (b.thumbs_up - b.thumbs_down) - (a.thumbs_up - a.thumbs_down)).slice(0, 3);
      if (!list.length) { k.panel('SLANG · ' + w, k.ui.h(w) + k.ui.p('Nothing suitable for polite company.')); return k.say(`I couldn't find a polite definition of ${w}, ${k.name()}.`) }
      k.panel('SLANG · ' + w, k.ui.h(list[0].word, 'Urban Dictionary · filtered') + list.map(x => k.ui.quote(tidy(x.definition), tidy(x.example).split('\n')[0].slice(0, 160))).join('') + k.ui.note('Community definitions; crude entries are filtered out.'));
      const first = tidy(list[0].definition).split(/\n|(?<=\.)\s/)[0].slice(0, 200);
      return k.say(`According to the youth, ${k.name()}, ${w} means: ${first.replace(/\.$/, '')}.`);
    },
  },

  // ---------------- word games ----------------
  {
    id: 'lg_anagram', name: 'Anagrams and unscramble', desc: 'Finds real words made from exactly the same letters.',
    re: /^(?:(?:find )?anagrams? (?:of|for)|unscramble|unjumble|descramble|what words can (?:you|i) make (?:from|with)|rearrange (?:the letters )?) (?:the letters )?(.+)$/,
    examples: ['anagrams of listen', 'unscramble tesla', 'what words can i make from heart'],
    async run(m, k) {
      const raw = clean(m[1]), letters = raw.replace(/[^a-z]/g, '');
      if (letters.length < 2 || letters.length > 12) return k.say(`Give me between two and twelve letters, ${k.name()}.`);
      k.status('UNSCRAMBLING');
      const key = s => s.split('').sort().join(''), K = key(letters), n = letters.length;
      const starts = [...new Set(letters.split(''))];
      const res = await Promise.all(starts.map(c => dm(k, 'sp=' + c + '%3F'.repeat(n - 1) + '&md=f', 1000).catch(() => [])));
      const hits = [...new Map(res.flat().filter(x => x.word && x.word.length === n && /^[a-z]+$/.test(x.word) && key(x.word) === K && x.word !== letters).map(x => [x.word, x])).values()].sort((a, b) => freq(b) - freq(a)).map(x => x.word);
      if (!hits.length) { k.panel('ANAGRAMS · ' + letters, k.ui.big(letters.toUpperCase()) + k.ui.p('No real words use exactly these letters.')); return k.say(`No word uses exactly those letters, ${k.name()}.`) }
      k.panel('ANAGRAMS · ' + letters, k.ui.big(letters.toUpperCase(), hits.length + ' found') + k.ui.list(hits.slice(0, 20).map(w => ({ title: w, meta: scrabble(w) + ' pts' }))));
      return k.say(hits.length === 1 ? `${cap1(letters)} unscrambles to ${hits[0]}, ${k.name()}.` : `From ${letters} you can make ${joinAnd(hits.slice(0, 5))}.`);
    },
  },
  {
    id: 'lg_scrabble', name: 'Scrabble score', desc: 'The Scrabble points for a word, letter by letter.',
    re: /^(?:(?:what(?:'s| is) the )?scrabble (?:score|points?|value) (?:of|for)|how many points is) (.+?)(?: worth)?(?: in scrabble)?$/,
    examples: ['scrabble score for quizzical', 'how many points is jazz worth in scrabble', "what's the scrabble value of oxygen"],
    async run(m, k) {
      const w = clean(m[1]).replace(/[^a-z]/g, ''); if (!w) return k.say(`Which word, ${k.name()}?`);
      const total = scrabble(w);
      k.panel('SCRABBLE · ' + w, k.ui.big(total, 'points') + k.ui.bars(w.split('').map(c => ({ label: c.toUpperCase(), value: SCRABBLE[c], show: SCRABBLE[c] + ' pt' }))) +
        k.ui.kv([['Double word', total * 2], ['Triple word', total * 3], ['Letters', w.length]]) + (w.length >= 7 ? k.ui.note('Seven tiles in one go earns a 50-point bingo bonus.') : ''));
      return k.say(`${cap1(w)} is worth ${total} points in Scrabble, ${k.name()}, before any bonus squares.`);
    },
  },
  {
    id: 'lg_count', name: 'Count letters and words', desc: 'Counts letters, words, vowels and characters in a phrase.',
    re: /^(?:count (?:the )?(letters|characters|words|vowels|consonants) in|how many (letters|characters|words|vowels|consonants) (?:are )?(?:there )?in|(?:letter|word|character) count (?:of|for)) (.+)$/,
    examples: ['how many letters in mississippi', 'count the words in the quick brown fox jumps over the lazy dog', 'how many vowels are in onomatopoeia'],
    async run(m, k) {
      const t = clean(m[3]), what = m[1] || m[2] || 'letters';
      const letters = (t.match(/\p{L}/gu) || []).length, vowels = (t.match(/[aeiou]/g) || []).length;
      const st = { letters, characters: t.length, words: t.split(/\s+/).filter(Boolean).length, vowels, consonants: (t.match(/[b-df-hj-np-tv-z]/g) || []).length };
      const top = Object.entries([...t.replace(/[^\p{L}]/gu, '')].reduce((o, c) => (o[c] = (o[c] || 0) + 1, o), {})).sort((a, b) => b[1] - a[1]).slice(0, 10);
      k.panel('COUNT', k.ui.big(st[what], what) + k.ui.p('“' + t + '”') + k.ui.kv([['Letters', st.letters], ['Words', st.words], ['Vowels', st.vowels], ['Consonants', st.consonants], ['Characters', st.characters]]) + (top.length ? k.ui.bars(top.map(([c, n]) => ({ label: c, value: n }))) : ''));
      return k.say(`There ${st[what] === 1 ? 'is' : 'are'} ${st[what]} ${st[what] === 1 ? what.replace(/s$/, '') : what} in that, ${k.name()}.`);
    },
  },
  {
    id: 'lg_palindrome', name: 'Palindrome check', desc: 'Checks whether a word or phrase reads the same backwards.',
    re: /^(?:is (.+?) a palindrome|(?:check if|check whether) (.+?) is a palindrome|palindrome check (.+))$/,
    examples: ['is racecar a palindrome', 'is a man a plan a canal panama a palindrome', 'palindrome check hello'],
    async run(m, k) {
      const t = clean(m[1] || m[2] || m[3]), s = t.replace(/[^\p{L}\p{N}]/gu, ''), r = [...s].reverse().join(''), yes = s.length > 1 && s === r;
      k.panel('PALINDROME', k.ui.big(yes ? 'YES' : 'NO', '', yes ? 'up' : 'down') + k.ui.kv([['Forwards', t], ['Backwards', [...t].reverse().join('')]]) + (yes ? '' : k.ui.chips(['is racecar a palindrome', 'is was it a car or a cat i saw a palindrome'])));
      return k.say(yes ? `Indeed it is, ${k.name()}. It reads the same both ways.` : `No, ${k.name()}. Backwards it reads ${[...t].reverse().join('')}.`);
    },
  },
  {
    id: 'lg_reverse', name: 'Spell backwards', desc: 'Reverses a word or phrase.',
    re: /^(?:spell|say|write) (.+?) backwards?$|^reverse (?:the )?(?:word|text|phrase|letters (?:of|in)) (.+)$/,
    examples: ['spell hello backwards', 'reverse the word stressed', 'say jarvis backwards'],
    async run(m, k) {
      const t = clean(m[1] || m[2]), r = [...t].reverse().join('');
      k.panel('BACKWARDS', k.ui.big(r) + k.ui.kv([['Original', t]]) + k.ui.p(r.toUpperCase().split('').join(' ')));
      return k.say(`${cap1(t)} backwards is ${r.length <= 14 ? r.toUpperCase().split('').filter(c => c !== ' ').join(', ') : r}.`);
    },
  },

  // ---------------- codes and alphabets ----------------
  {
    id: 'lg_nato', name: 'NATO phonetic alphabet', desc: 'Spells anything out Alfa, Bravo, Charlie style.',
    re: /^(?:spell (.+?) (?:phonetically|in (?:the )?(?:nato|phonetic|military|police|radio)(?: phonetic)?(?: alphabet)?)|(?:nato|phonetic) (?:spelling|alphabet) (?:for|of) (.+)|phonetic(?:ally)? spell(?:ing)? (?:of |for )?(.+)|(?:show |the )?(?:nato|phonetic|military) alphabet)$/,
    examples: ['spell smith phonetically', 'nato spelling for bk24', 'spell jarvis in the nato alphabet', 'nato alphabet'],
    async run(m, k) {
      const t = clean(m[1] || m[2] || m[3] || '');
      if (!t) {
        k.panel('NATO ALPHABET', k.ui.table(['Letter', 'Code word', 'Letter', 'Code word'], Array.from({ length: 13 }, (_, i) => { const a = String.fromCharCode(97 + i), b = String.fromCharCode(110 + i); return [a.toUpperCase(), NATO[a], b.toUpperCase(), NATO[b]] })));
        return k.say(`The NATO alphabet is on the display, ${k.name()}. Alfa, Bravo, Charlie, and so on to Zulu.`);
      }
      const seq = [...t].map(c => NATO[c] || (c === ' ' ? '·' : c)).filter(Boolean);
      k.panel('NATO · ' + t.toUpperCase(), k.ui.big(t.toUpperCase()) + k.ui.list([...t].filter(c => c !== ' ').map(c => ({ title: NATO[c] || c, meta: c.toUpperCase() }))));
      return k.say(`${seq.filter(x => x !== '·').join(', ')}.`);
    },
  },
  {
    id: 'lg_morse', name: 'Morse code', desc: 'Converts text to Morse code and beeps it out.',
    re: /^(?:(?:translate|convert|say|write|spell|encode) )?(.+?) (?:in|into|to|as) morse(?: code)?$|^morse(?: code)? (?:for|of) (.+)$/,
    examples: ['sos in morse code', 'translate hello world into morse', 'morse code for jarvis'],
    async run(m, k) {
      const t = clean(m[1] || m[2]), code = [...t].map(c => c === ' ' ? '/' : MORSE[c] || '').filter(Boolean).join(' ');
      if (!code) return k.say(`There's nothing there I can put into Morse, ${k.name()}.`);
      const wb = k.panel('MORSE · ' + t.toUpperCase(), k.ui.h(t.toUpperCase()) + `<div class="big" style="font-size:clamp(22px,6cqw,44px);letter-spacing:.15em;word-break:break-word">${k.esc(code.replace(/\./g, '•').replace(/-/g, '−'))}</div>` + playBtn('▶ Beep it'));
      const beep = () => { try {
        const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext); if (!AC) return;
        const ac = new AC(), u = 0.08; let tm = ac.currentTime + 0.1;
        for (const ch of code) { if (ch === '.' || ch === '-') { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 650; g.gain.value = 0.15; o.connect(g).connect(ac.destination); o.start(tm); o.stop(tm + (ch === '.' ? u : 3 * u)); tm += (ch === '.' ? u : 3 * u) + u } else tm += ch === '/' ? 4 * u : 2 * u }
      } catch {} };
      wire(wb, '.lg-play', beep);
      return k.say(`${t.length <= 4 ? t.toUpperCase() : cap1(t)} in Morse, ${k.name()}. Listen.`).then(beep);
    },
  },
  {
    id: 'lg_unmorse', name: 'Decode Morse', desc: 'Decodes Morse code typed as dots and dashes, or said as dot and dash.',
    re: /^(?:decode|translate|read|what does) (?:this |the )?morse(?: code)?:? ([.\-·•−_/| ]+|(?:(?:dot|dit|dash|dah|space|stop|slash)\s*)+?)(?: mean)?$/,
    examples: ['decode morse .... . .-.. .-.. ---', 'decode morse dot dot dot space dash dash dash space dot dot dot', 'translate morse code -- --- .-. ... . / -.-. --- -.. . -.--'],
    async run(m, k) {
      let s = m[1].trim();
      if (/[a-z]/.test(s)) s = s.split(/\s+/).map(x => x === 'dot' || x === 'dit' ? '.' : x === 'dash' || x === 'dah' ? '-' : x === 'slash' ? ' / ' : ' ').join('');
      s = s.replace(/[·•]/g, '.').replace(/[−_]/g, '-').replace(/\|/g, '/');
      const out = s.split(/\s*\/\s*/).map(w => w.trim().split(/\s+/).map(c => DEMORSE[c] || (c ? '?' : '')).join('')).join(' ').trim();
      if (!out || /^\?+$/.test(out)) return k.say(`I can't make sense of that Morse, ${k.name()}.`);
      k.panel('MORSE DECODED', k.ui.big(out.toUpperCase()) + k.ui.kv([['Signal', s]]));
      return k.say(`That reads: ${out.toUpperCase().replace(/\?/g, '')}.`);
    },
  },
  {
    id: 'lg_piglatin', name: 'Pig Latin', desc: 'Translates into Pig Latin.',
    re: /^(?:(?:translate|convert|say|put) )?(.+?) (?:in|into|to) pig latin$|^pig latin (?:for )?(.+)$/,
    examples: ['translate hello world into pig latin', 'say good morning in pig latin', 'pig latin for jarvis'],
    async run(m, k) {
      const t = clean(m[1] || m[2]);
      const pl = t.split(/\s+/).map(w => { const mm = w.match(/^([^a-z]*)([a-z']+)([^a-z]*)$/); if (!mm) return w; const [, a, x, z] = mm;
        if (/^[aeiou]/.test(x)) return a + x + 'way' + z; const c = x.match(/^(qu|[^aeiou]*qu|[^aeiouy]+|y[^aeiou]*)/); const h = c ? c[0] : x[0]; return a + x.slice(h.length) + h + 'ay' + z }).join(' ');
      k.panel('PIG LATIN', k.ui.big(pl) + k.ui.kv([['Original', t]]) + k.ui.note('Consonants hop to the end and add “ay”; vowel words take “way”.'));
      return k.say(`${cap1(pl)}.`);
    },
  },
  {
    id: 'lg_emoji', name: 'Emoji finder', desc: 'Finds the right emoji for a word or mood.',
    re: /^(?:(?:find|get|give|show|send) (?:me )?(?:an? |the |some )?(.+?) emojis?|emojis? (?:for|of|meaning) (.+)|what(?:'s| is) the emoji for (.+)|is there an emoji for (.+))$/,
    examples: ['emoji for celebrate', 'find me a pizza emoji', "what's the emoji for thank you", 'is there an emoji for robot'],
    async run(m, k) {
      const q = clean(m[1] || m[2] || m[3] || m[4]).replace(/^(?:a|an|the) /, '');
      const terms = q.split(/\s+/).filter(x => x.length > 1);
      const scored = EMOJI.map(e => { let s = 0; if (e.name === q) s += 10; if (new RegExp('\\b' + q.replace(/[^a-z0-9 ]/g, '') + '\\b').test(e.kw)) s += 5; for (const t of terms) if (new RegExp('\\b' + t.replace(/[^a-z0-9]/g, '')).test(e.kw)) s += 1; return [s, e] }).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]).map(x => x[1]).slice(0, 12);
      if (!scored.length) { k.panel('EMOJI · ' + q, k.ui.h('No emoji for “' + q + '”') + k.ui.p(EMOJI.slice(0, 40).map(e => e.c).join(' '))); return k.say(`I can't find an emoji for ${q}, ${k.name()}.`) }
      k.panel('EMOJI · ' + q, `<div class="big">${scored.slice(0, 5).map(e => k.esc(e.c)).join(' ')}</div>` + k.ui.list(scored.map(e => ({ title: e.c + '  ' + cap1(e.name), sub: e.kw.replace(e.name, '').trim() }))) + k.ui.note('Copy the emoji from the list.'));
      return k.say(`The best match for ${q} is ${scored[0].name}, ${k.name()}.`);
    },
  },

  // ---------------- catch-all translation (after Morse and Pig Latin) ----------------
  {
    id: 'lg_translate_en', name: 'Translate to English', desc: 'Detects the language of a phrase and translates it into English.',
    re: new RegExp(`^(?:can you |please )?translate (?!.* (?:morse|pig latin)(?: code)?$)(.+?)(?: from (${LANG_RE}))?(?: (?:in|into|to) english)?$`),
    examples: ['translate je ne sais quoi', 'translate dziękuję bardzo', 'translate arigato from japanese'],
    async run(m, k) {
      const q = clean(m[1]), from = m[2] || '';
      k.status('TRANSLATING');
      const r = await translate(k, q, from, 'english');
      const src = langName(r.src || from);
      k.panel('TRANSLATE · ENGLISH', k.ui.h(r.text, 'from ' + src) + k.ui.kv([['Original', q], ['Language', src]]) + k.ui.chips([`how do you say ${r.text} in french`]) + k.ui.note('Translation by ' + r.via));
      if (r.text.toLowerCase() === q.toLowerCase()) return k.say(`That seems to be English already, ${k.name()}. Tell me which language you want, for example: translate ${q} to French.`);
      return k.say(`From ${src}, ${k.name()}, that means: ${r.text}.`);
    },
  },
];

function scrabble(w) { return [...w].reduce((s, c) => s + (SCRABBLE[c] || 0), 0) }
export default skills;
