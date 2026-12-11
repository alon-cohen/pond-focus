// Dates typed in a title, Todoist style: "call Dana tom", "pay rent next week", "in 3 days".
// Ported from the old PM Studio parser. Week starts Sunday. Last date in the text wins.

export type DateHit = { due: string; index: number; length: number; text: string };

const addDays = (d: Date, n: number) => { const r = new Date(d); r.setDate(r.getDate() + n); return r; };
const addMonths = (d: Date, n: number) => { const r = new Date(d); r.setMonth(r.getMonth() + n); return r; };
const endOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth() + 1, 0);
function nextWeekday(d: Date, target: number) {
  let n = (target - d.getDay() + 7) % 7; if (n === 0) n = 7; return addDays(d, n);
}
const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11,
  january: 0, february: 1, march: 2, april: 3, june: 5, july: 6, august: 7, september: 8, october: 9, november: 10, december: 11,
};
function monthDay(mon: string, day: string, now: Date) {
  const m = MONTHS[mon.toLowerCase()], n = parseInt(day);
  if (m === undefined || !(n >= 1 && n <= 31)) return null;
  const r = new Date(now.getFullYear(), m, n);
  if (r < now) r.setFullYear(r.getFullYear() + 1);
  return r;
}
/** "in january" means the 1st of the next January. "may" is left out: too common a word. */
function monthStart(mon: string, now: Date) {
  const m = MONTHS[mon.toLowerCase()];
  if (m === undefined) return null;
  const r = new Date(now.getFullYear(), m, 1);
  if (r <= now) r.setFullYear(r.getFullYear() + 1);
  return r;
}

const KEYWORDS: { re: RegExp; at: (now: Date, m: RegExpExecArray) => Date | null }[] = [
  { re: /\b(today|tod|tonight)\b/i, at: d => d },
  { re: /\b(tomorrow|tom|tmr)\b/i, at: d => addDays(d, 1) },
  { re: /\bsun(day)?\b/i, at: d => nextWeekday(d, 0) },
  { re: /\bmon(day)?\b/i, at: d => nextWeekday(d, 1) },
  { re: /\btue(s|sday)?\b/i, at: d => nextWeekday(d, 2) },
  { re: /\bwed(nesday)?\b/i, at: d => nextWeekday(d, 3) },
  { re: /\bthu(rs|rsday)?\b/i, at: d => nextWeekday(d, 4) },
  { re: /\bfri(day)?\b/i, at: d => nextWeekday(d, 5) },
  { re: /\bsat(urday)?\b/i, at: d => nextWeekday(d, 6) },
  { re: /\bnext\s+week\b/i, at: d => nextWeekday(d, 0) },
  { re: /\b(this\s+)?weekend\b/i, at: d => nextWeekday(d, 5) },
  { re: /\bend\s+of\s+(the\s+)?week\b/i, at: d => nextWeekday(d, 4) },
  { re: /\bend\s+of\s+(the\s+)?month\b/i, at: d => endOfMonth(d) },
  { re: /\bnext\s+month\b/i, at: d => addMonths(d, 1) },
  { re: /\bin\s+(\d+)\s+days?\b/i, at: (d, m) => addDays(d, parseInt(m[1])) },
  { re: /\bin\s+(\d+)\s+weeks?\b/i, at: (d, m) => addDays(d, parseInt(m[1]) * 7) },
  { re: /\bin\s+(a|one)\s+week\b/i, at: d => addDays(d, 7) },
  { re: /\b([a-z]{3,9})\s+(\d{1,2})\b/i, at: (d, m) => monthDay(m[1], m[2], d) },
  { re: /\b(\d{1,2})\s+([a-z]{3,9})\b/i, at: (d, m) => monthDay(m[2], m[1], d) },
  { re: /\b(january|february|march|april|june|july|august|september|october|november|december)\b/i, at: (d, m) => monthStart(m[1], d) },
  { re: /\b(\d{4}-\d{2}-\d{2})\b/, at: (_, m) => new Date(m[1] + "T00:00:00") },
];

export const toISO = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** A phrase the user dismissed, at its place in the text ("12:tod"). Typing the same word elsewhere still counts. */
export const ignoreKey = (h: { index: number; text: string }) => `${h.index}:${h.text.toLowerCase()}`;
/** After an edit, move dismissed phrases that sit after the change; drop ones the edit touched. */
export function shiftIgnored(ignored: Set<string>, before: string, after: string): Set<string> {
  let p = 0; while (p < before.length && p < after.length && before[p] === after[p]) p++;
  const delta = after.length - before.length;
  const out = new Set<string>();
  for (const k of ignored) {
    const i = k.indexOf(":"), index = Number(k.slice(0, i)), text = k.slice(i + 1);
    if (index + text.length <= p) out.add(k);
    else if (index >= p && after.slice(index + delta, index + delta + text.length).toLowerCase() === text) out.add(`${index + delta}:${text}`);
  }
  return out;
}
/** Find the date in a title. Phrases in `ignored` (see ignoreKey) were dismissed by the user and are skipped. */
export function findDate(text: string, ignored: Set<string> = new Set(), now = new Date()): DateHit | null {
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  const hits: DateHit[] = [];
  for (const kw of KEYWORDS) {
    const re = new RegExp(kw.re.source, "gi");
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      if (ignored.has(ignoreKey({ index: m.index, text: m[0] }))) continue;
      const d = kw.at(new Date(today), m);
      if (d && !isNaN(d.getTime())) hits.push({ due: toISO(d), index: m.index, length: m[0].length, text: m[0] });
    }
  }
  // Drop hits inside a longer hit ("25 december" beats "december"), then the last one wins.
  const outer = hits.filter(h => !hits.some(o => o !== h && o.index <= h.index && o.index + o.length >= h.index + h.length && o.length > h.length));
  return outer.sort((a, b) => b.index - a.index)[0] ?? null;
}

const CONNECTOR = /\s+(on|by|this|due:?|for|until|at|in)\s*$/i;
/** The title without the date phrase. */
export function stripDate(text: string, hit: DateHit | null): string {
  if (!hit) return text.trim();
  const before = text.slice(0, hit.index).replace(CONNECTOR, "");
  return (before + text.slice(hit.index + hit.length)).replace(/\s{2,}/g, " ").trim();
}

export function dueLabel(iso: string, now = new Date()): string {
  const d = new Date(iso + "T00:00:00");
  const t = new Date(now); t.setHours(0, 0, 0, 0);
  const diff = Math.round((d.getTime() - t.getTime()) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff > 1 && diff <= 6) return d.toLocaleDateString("en-GB", { weekday: "long" });
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(d.getFullYear() !== t.getFullYear() ? { year: "numeric" } : {}) });
}
