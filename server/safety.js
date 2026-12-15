// Redacts secrets from anything we log or show.
const PATTERNS = [
  /sk-[A-Za-z0-9_-]{16,}/g, /xox[abpr]-[A-Za-z0-9-]{10,}/g, /gh[pousr]_[A-Za-z0-9]{20,}/g, /AKIA[0-9A-Z]{16}/g,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  /\b(postgres(ql)?|mysql|mongodb(\+srv)?):\/\/[^:\s]+:[^@\s]+@/gi,
  /(password|passwd|pass|secret|token|api[_-]?key|authorization)("?\s*[:=]\s*"?)[^\s",}]+/gi,
];
export function redact(value) {
  let s = typeof value === 'string' ? value : JSON.stringify(value);
  if (s === undefined) return s;
  const [kv, ...rest] = [PATTERNS[PATTERNS.length - 1], ...PATTERNS.slice(0, -1)];
  for (const p of rest) s = s.replace(p, '[redacted]');
  return s.replace(kv, (m, k, sep) => k + sep + '[redacted]');
}
