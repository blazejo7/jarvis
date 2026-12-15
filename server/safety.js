// Data-leak guard, persona fix and yes/no detection.
// redact() is a JavaScript port of OpenUltron's ultron_safety.py
// (https://github.com/codeWithNitish01/OpenUltron, Apache-2.0, see NOTICE).
// It runs on everything sent to the free models (their providers may log prompts)
// and on everything written to the action log.

export const HIDDEN = '[hidden]';

const PATTERNS = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /\b(?:sk|rk|pk)-[A-Za-z0-9_-]{16,}/g, // OpenAI, OpenRouter, Anthropic, Stripe style
  /\bnvapi-[A-Za-z0-9_-]{20,}/g,
  /\bgsk_[A-Za-z0-9]{20,}/g, // Groq
  /\b(?:ghp|gho|ghu|ghs|github_pat)_[A-Za-z0-9_]{20,}/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bAIza[0-9A-Za-z_-]{35}\b/g,
  /\bxox[abpr]-[A-Za-z0-9-]{10,}/g,
  /\b\d{8,10}:AA[A-Za-z0-9_-]{30,}/g, // Telegram bot token
  /\bAC[0-9a-f]{32}\b/g, // Twilio account SID
  /\b(postgres(ql)?|mysql|mongodb(\+srv)?|redis):\/\/[^:\s]+:[^@\s]+@/gi, // database URLs with a password
  /\bshp(at|ss|ca)_[A-Za-z0-9]{16,}/g, // Shopify
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, // JWT
];
// "password: hunter2", "PIN is 4821", "api key = abc"
const LABELLED = /\b(password|passcode|passwd|pwd|pin|cvv|cvc|secret|client[_-]?secret|token|api[ _-]?key|access[ _-]?token|auth[ _-]?token|authorization)("?\s*(?:is|:|=|-)\s*"?)([^\s",}]+)/gi;
// "Your OTP is 482913", "verification code: 5521"
const OTP = /\b(otp|one[- ]time|verification|security|login|sign[- ]?in|auth\w*|confirmation)\b([^.\n\d]{0,40}?)\b(\d{4,8})\b/gi;
const CARD = /\b(?:\d[ -]?){12,18}\d\b/g;

function luhn(digits) {
  let total = 0, alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = +digits[i];
    if (alt) d = d > 4 ? d * 2 - 9 : d * 2;
    total += d; alt = !alt;
  }
  return total % 10 === 0;
}

// The exact values of this server's own secrets, longest first.
function envSecrets() {
  return [...new Set(Object.entries(process.env)
    .filter(([k, v]) => /KEY|TOKEN|PASSWORD|SECRET|_SID/i.test(k) && String(v).trim().length >= 8)
    .map(([, v]) => v))].sort((a, b) => b.length - a.length);
}

export function redact(value) {
  if (value == null || value === '') return value;
  let t = typeof value === 'string' ? value : JSON.stringify(value);
  if (t === undefined) return t;
  for (const v of envSecrets()) t = t.split(v).join(HIDDEN);
  for (const p of PATTERNS) t = t.replace(p, HIDDEN);
  t = t.replace(LABELLED, (_, a, b) => a + b + HIDDEN);
  t = t.replace(OTP, (_, a, b) => a + b + HIDDEN);
  t = t.replace(CARD, m => { const d = m.replace(/\D/g, ''); return d.length >= 13 && d.length <= 19 && luhn(d) ? HIDDEN : m });
  return t;
}
export const looksSecret = t => redact(t) !== t;

// Free models sometimes introduce themselves as the underlying model. Keep the persona.
export function persona(text) {
  return String(text)
    .replace(/\b(a |an )?(large )?language model (called |named )?(Nemotron|Llama|Qwen|Gemma|Mistral|DeepSeek|GPT-OSS)\b/gi, 'Jarvis')
    .replace(/\bI(?: am|'m) (Nemotron|Llama|Qwen|Gemma|Mistral|DeepSeek)\b[\w.-]*/gi, "I'm Jarvis")
    .replace(/\b(trained|created|made|developed|built) by (the )?(researchers |team )?(from |at )?(NVIDIA|Meta|Alibaba|Google|Mistral AI|DeepSeek)( researchers| team)?/gi, 'built for you');
}

export const YES = /^\s*(yes|yeah|yep|yup|sure|ok(ay)?|do it|go ahead|go for it|confirm(ed)?|please do|send it|proceed|affirmative|absolutely)\b/i;
export const NO = /^\s*(no|nope|nah|cancel|stop|don'?t|abort|never ?mind|forget it)\b/i;
