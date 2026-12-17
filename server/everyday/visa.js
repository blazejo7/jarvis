// Visa / stay tracker: "how many days have I got left on my visa", "I entered Thailand on 2 December on visa
// exempt", "when's my 90 day report". One stay is kept in kv ('visa'); everything else (days used, days left,
// leave-by, the Thai 90-day report window, extension options) is computed fresh against today where he is.
// Reminders go in as alarms at 09:00: 14 and 3 days before leave-by and before the 90-day report is due.
import { registerTools } from '../tools.js';
import { kv } from '../memory.js';
import { localTz } from '../here.js';

const DAY = 86400e3;
// Common Thai entry types (rules change: treat as a guide; the brain can pass days_allowed when known).
export const THAI_VISAS = {
  'visa exempt': { days: 60, ext: 30, where: 'any immigration office, about 1,900 baht', note: 'Visa exemption for UK passports (60 days since July 2024).' },
  'visa on arrival': { days: 15, ext: 0, where: '', note: 'Not normally needed for UK passports.' },
  'tourist visa': { days: 60, ext: 30, where: 'any immigration office, about 1,900 baht', note: 'TR visa: 60 days per entry.' },
  dtv: { days: 180, ext: 180, where: 'immigration, once per entry, about 1,900 baht', note: 'Destination Thailand Visa: 5 years multiple entry, 180 days per entry.' },
  'non-o': { days: 90, ext: 365, where: 'immigration, if you qualify (retirement, marriage)', note: 'Non-immigrant O: 90 days, extendable to a year.' },
  'non-b': { days: 90, ext: 365, where: 'immigration, with a work permit', note: 'Non-immigrant B (business/work).' },
  'non-ed': { days: 90, ext: 90, where: 'immigration, with a letter from the school', note: 'Education visa.' },
  ltr: { days: 3650, ext: 0, where: '', note: 'Long-Term Resident: 10 years, 90-day reports become yearly.' },
  elite: { days: 1825, ext: 0, where: '', note: 'Thailand Privilege (Elite): 5 years per stamp.' },
};
const ALIAS = [[/exempt|waiver|stamp|no visa/i, 'visa exempt'], [/arrival|voa/i, 'visa on arrival'], [/\bdtv\b|destination|nomad/i, 'dtv'], [/tourist|\btr\b|\bsetv\b|metv/i, 'tourist visa'], [/retire|marri|non.?o|\bo-?a\b/i, 'non-o'], [/business|work|non.?b/i, 'non-b'], [/educ|study|student|\bed\b/i, 'non-ed'], [/\bltr\b|long.?term/i, 'ltr'], [/elite|privilege/i, 'elite']];
export const visaKind = t => (ALIAS.find(([re]) => re.test(String(t || ''))) || [])[1] || '';

// Today in his time zone, as a UTC-midnight timestamp (days are whole calendar days).
const todayUTC = (tz = localTz()) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(Date.now()).map(x => [x.type, x.value])); return Date.UTC(+p.year, p.month - 1, +p.day) };
const iso = ms => new Date(ms).toISOString().slice(0, 10);
const nice = ms => new Date(ms).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'long' });
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** Parse "2026-12-02", "2 December", "Dec 2", "2/12/2026" into a UTC-midnight ms. No year: the latest one not in the future. */
export function parseDate(s, today = todayUTC()) {
  s = String(s || '').trim().toLowerCase(); if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return Date.UTC(+m[1], m[2] - 1, +m[3]);
  m = s.match(/^(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?$/); // UK order
  let y, mo, d;
  if (m) { d = +m[1]; mo = m[2] - 1; y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : null }
  else {
    const mi = MONTHS.findIndex(x => s.includes(x)); const dm = s.match(/\b(\d{1,2})(?:st|nd|rd|th)?\b/); const ym = s.match(/\b(\d{4})\b/);
    if (mi < 0 || !dm) return null; mo = mi; d = +dm[1]; y = ym ? +ym[1] : null;
  }
  if (y) return Date.UTC(y, mo, d);
  const ty = new Date(today).getUTCFullYear(); const t = Date.UTC(ty, mo, d);
  return t > today + DAY ? Date.UTC(ty - 1, mo, d) : t;
}

/** The whole picture for a stored stay, against today. Day of entry counts as day 1 (as Thai immigration counts). */
export function stayStatus(v, today = todayUTC()) {
  const entry = parseDate(v.entry_date, today); if (entry == null) return null;
  const kind = visaKind(v.visa_type), rule = THAI_VISAS[kind] || null;
  const thai = /thai/i.test(v.country || 'Thailand');
  const base = +v.days_allowed || rule?.days || 30;
  const extDays = v.extended ? (+v.extension_days || rule?.ext || 0) : 0;
  const allowed = base + extDays;
  const leave = entry + (allowed - 1) * DAY;
  const used = Math.max(0, Math.round((today - entry) / DAY) + 1);
  const left = Math.round((leave - today) / DAY);
  const out = {
    country: v.country || 'Thailand', visa_type: v.visa_type || kind || 'visa', kind, entry: iso(entry), entry_nice: nice(entry),
    days_allowed: allowed, days_used: Math.min(used, allowed), days_left: Math.max(0, left), overstay: left < 0 ? -left : 0,
    leave_by: iso(leave), leave_by_nice: nice(leave), extended: !!v.extended, notes: v.notes || '', today: iso(today),
  };
  // Extension: only offered when not used yet and the type allows one.
  if (thai && rule?.ext && !v.extended) {
    const ext = leave + rule.ext * DAY;
    out.extension = { days: rule.ext, new_leave_by: iso(ext), new_leave_by_nice: nice(ext), where: rule.where, apply_before: iso(leave) };
  }
  // 90-day report: due every 90 days of continuous stay from entry; window opens 15 days before, closes 7 after.
  const horizon = out.extension ? entry + (allowed + out.extension.days - 1) * DAY : leave;
  if (thai && kind !== 'ltr') {
    let k = Math.max(1, Math.ceil((used - 7) / 90)); let due = entry + 90 * k * DAY;
    if (due <= horizon) {
      out.report90 = { due: iso(due), due_nice: nice(due), opens: iso(due - 15 * DAY), closes: iso(due + 7 * DAY), days_until: Math.round((due - today) / DAY), only_if_extended: due > leave, number: k };
      out.report90.open_now = today >= due - 15 * DAY && today <= due + 7 * DAY;
    }
  }
  if (rule) out.rule_note = rule.note + ' Rules change: check with immigration before relying on this.';
  out.say = sayFor(out);
  return out;
}

const days = n => `${n} day${n === 1 ? '' : 's'}`;
function sayFor(s) {
  if (s.overstay) return `You're ${days(s.overstay)} over your stay in ${s.country}. Overstay is 500 baht a day in Thailand, so sort it out today.`;
  let t = `You've got ${days(s.days_left)} left in ${s.country}, leave by ${s.leave_by_nice}.`;
  if (s.report90 && !s.report90.only_if_extended) t += s.report90.open_now ? ` Your 90-day report window is open now, due ${s.report90.due_nice}.` : ` Your 90-day report is due ${s.report90.due_nice}.`;
  else if (s.extension && s.days_left <= 21) t += ` You can extend by ${s.extension.days} days at immigration.`;
  return t;
}

// Reminders: 14 and 3 days before leave-by and before the 90-day report, at 09:00. Replaces earlier visa alarms.
async function remind(s) {
  const { addAlarm, cancelAlarms } = await import('../initiative.js');
  cancelAlarms('visa:');
  const set = [];
  const add = (dateIso, before, what) => {
    const d = iso(Date.parse(dateIso) - before * DAY);
    const r = addAlarm({ time: '09:00', date: d, repeat: 'once', label: `Visa: ${what} in ${days(before)} (${nice(Date.parse(dateIso))})` });
    if (r.set) set.push(d + ' ' + what);
  };
  for (const n of [14, 3]) add(s.leave_by, n, `leave ${s.country}${s.extension ? ' or extend' : ''}`);
  if (s.report90 && !s.report90.only_if_extended) for (const n of [14, 3]) add(s.report90.due, n, '90-day report due');
  return set;
}

const panel = s => ({ type: 'visa', id: 'visa', title: `${s.country} stay`, ...s });

registerTools([
  {
    name: 'visa_set',
    description: 'Save his current stay in a country: "I entered Thailand on 2 December on visa exempt", "I got my extension". Sets reminders before leave-by and the 90-day report. entry_date YYYY-MM-DD.',
    input_schema: { type: 'object', properties: {
      country: { type: 'string' }, entry_date: { type: 'string', description: 'YYYY-MM-DD' },
      visa_type: { type: 'string', description: 'e.g. visa exempt, DTV, tourist visa, non-O' },
      days_allowed: { type: 'number', description: 'Only when known; else from the visa type' },
      extended: { type: 'boolean', description: 'True once he has had the extension' }, notes: { type: 'string' } } },
    async run(input) {
      const prev = kv.get('visa') || {};
      const v = { ...prev, ...Object.fromEntries(Object.entries(input || {}).filter(([, x]) => x !== '' && x != null)) };
      if (!v.entry_date) return { error: 'I need the date he entered.' };
      if (input.entry_date && input.entry_date !== prev.entry_date && input.extended == null) v.extended = false;
      const s = stayStatus(v); if (!s) return { error: `I couldn't read the date "${v.entry_date}".` };
      kv.set('visa', { country: v.country || 'Thailand', entry_date: s.entry, visa_type: v.visa_type || '', days_allowed: +v.days_allowed || null, extended: !!v.extended, notes: v.notes || '', saved: Date.now() });
      let reminders = []; try { reminders = await remind(s) } catch (e) { reminders = [] }
      return { saved: true, say: s.say + (reminders.length ? " I'll remind you two weeks and three days before." : ''), reminders, ...brief(s), show: { tool: 'show_panel', input: panel(s) } };
    },
  },
  {
    name: 'visa_status',
    description: 'His stay/visa: "how many days have I got left on my visa", "when do I have to leave", "when\'s my 90 day report", "can I extend".',
    input_schema: { type: 'object', properties: {} },
    async run() {
      const v = kv.get('visa'); if (!v) return { none: true, note: 'No stay saved yet. Ask when he entered and on what visa, then call visa_set.' };
      const s = stayStatus(v); if (!s) return { error: 'The saved entry date is unreadable; ask him again.' };
      return { say: s.say, ...brief(s), show: { tool: 'show_panel', input: panel(s) } };
    },
  },
]);
const brief = s => ({ country: s.country, visa_type: s.visa_type, entered: s.entry_nice, days_used: s.days_used, days_left: s.days_left, leave_by: s.leave_by_nice, overstay_days: s.overstay || undefined, report_90_day: s.report90 ? `${s.report90.due_nice} (window ${s.report90.opens} to ${s.report90.closes}${s.report90.only_if_extended ? ', only if he extends' : ''})` : 'not needed for this stay', extension: s.extension ? `+${s.extension.days} days to ${s.extension.new_leave_by_nice} at ${s.extension.where}` : 'none', rules: s.rule_note });
