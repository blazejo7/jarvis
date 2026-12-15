// Unslop: strip AI-sounding filler from what Jarvis writes for you (emails, messages), so it reads like you.
// Idea from the MIT "unslop" / "unsloppify" projects; the rules here are our own, deliberately conservative:
// they only delete stock filler and swap stock words, never change facts, names, numbers or links.
// Applied automatically to email_send (so the approval read-back shows exactly what will be sent),
// and available to the brain as the polish_writing tool.

// Whole sentences that carry no information.
const DROP_SENTENCES = [
  /I hope (?:this|my) (?:e-?mail|message|note) finds you well[.!]?/gi,
  /I hope you(?:'re| are) (?:doing )?well(?: and (?:having|staying) [^.!?]*)?[.!]/gi,
  /I hope you(?:'re| are) having a (?:great|good|wonderful|lovely) (?:day|week)[.!]/gi,
  /Thank you for (?:your|the) (?:email|message)[.!]/gi,
  /(?:Please )?(?:do not|don't) hesitate to (?:reach out|contact (?:me|us)|get in touch)(?: (?:if|should) you have any (?:further |other |more )?(?:questions|concerns)(?: or concerns)?)?[.!]/gi,
  /(?:Please )?(?:feel free to )?(?:reach out|let me know) if you have any (?:further |other |more )?questions(?: or concerns)?[.!]/gi,
  /I look forward to hearing from you(?: soon)?[.!]/gi,
  /I trust this (?:helps|clarifies things)[.!]/gi,
];
// Phrases that can simply go (with the following word re-capitalised at a sentence start).
const DROP_PHRASES = [
  /\b(?:It(?:'s| is) (?:worth|important to) not(?:e|ing) that|It should be noted that|Needless to say,|At the end of the day,|In today's fast-paced (?:world|environment),)\s*/gi,
  /\bI (?:just )?wanted to (?:reach out|follow up|touch base) (?:to (?=\w)|and )/gi,
];
// Stock words -> plain words.
const SWAPS = [
  [/\bdelve (?:into|deeper into)\b/gi, 'look into'], [/\bdelving into\b/gi, 'looking into'],
  [/\butili[sz]e(s|d)?\b/gi, (m, e) => 'use' + (e || '')], [/\butili[sz]ing\b/gi, 'using'],
  [/\bleverag(e|es|ed|ing)\b(?= (?:our|the|your|this|these|their|a|an|my)\b)/gi, (m, e) => ({ e: 'use', es: 'uses', ed: 'used', ing: 'using' })[e.toLowerCase()]],
  [/\bin order to\b/gi, 'to'], [/\bseamless(ly)?\b/gi, (m, l) => 'smooth' + (l ? 'ly' : '')],
  [/\b(?:a )?plethora of\b/gi, 'plenty of'], [/\ba myriad of\b/gi, 'lots of'],
  [/\bAdditionally,/g, 'Also,'], [/\bFurthermore,/g, 'Also,'], [/\bMoreover,/g, 'Also,'],
  [/\bat this point in time\b/gi, 'now'], [/\bdue to the fact that\b/gi, 'because'], [/\bprior to\b/gi, 'before'],
  [/\bnavigat(?:e|ing) the complexities of\b/gi, 'handling'], [/\bcutting-edge\b/gi, 'latest'],
  [/\bplease find attached\b/gi, "I've attached"], [/\bkindly\b\s*/gi, 'please '],
];

const capFirst = s => s.replace(/(^|[.!?]\s+|\n\s*)([a-z])/g, (m, a, c) => a + c.toUpperCase());

export function unslop(text, { dashes = true } = {}) {
  if (!text || typeof text !== 'string') return text;
  // Keep URLs, emails and code untouched.
  const keep = [];
  let s = text.replace(/```[\s\S]*?```|`[^`]*`|https?:\/\/\S+|[\w.+-]+@[\w-]+\.[\w.]+/g, m => `\u0000${keep.push(m) - 1}\u0000`);
  for (const r of DROP_SENTENCES) s = s.replace(r, '');
  for (const r of DROP_PHRASES) s = s.replace(r, '');
  for (const [r, w] of SWAPS) s = s.replace(r, (...a) => { const out = typeof w === 'function' ? w(...a) : w; return /^[A-Z]/.test(a[0]) ? out[0].toUpperCase() + out.slice(1) : out });
  if (dashes) s = s.replace(/\s*[—–]\s*/g, (m, i, str) => (/\d$/.test(str.slice(0, i)) && /^\s*\d/.test(str.slice(i + m.length)) ? '–' : ', '));
  s = s.replace(/please please/gi, 'please').replace(/,\s*,/g, ',').replace(/ +([,.!?])/g, '$1').replace(/[ \t]{2,}/g, ' ')
    .replace(/^[ \t]+/gm, '').replace(/\n{3,}/g, '\n\n').trim();
  s = capFirst(s);
  return s.replace(/\u0000(\d+)\u0000/g, (m, i) => keep[+i]);
}

/** Make the existing writing tools unslop their text before approval and sending. */
export function wireUnslop({ getTool, registerTools }) {
  const email = getTool?.('email_send');
  if (email && !email._unslopped && process.env.UNSLOP !== '0') {
    const { preview, run } = email;
    const fix = i => ({ ...i, body: unslop(i.body) });
    email.preview = preview && (i => preview(fix(i)));
    email.run = (i, ctx) => run(fix(i), ctx);
    email._unslopped = true;
  }
  registerTools?.([{
    name: 'polish_writing',
    description: 'Clean a draft (email, message, post) of AI-sounding filler and stock phrases so it reads like the user wrote it. Emails sent with email_send are already cleaned automatically.',
    input_schema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'], additionalProperties: false },
    run: ({ text }) => ({ text: unslop(text) }),
  }]);
}
