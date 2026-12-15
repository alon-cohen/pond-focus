// Pond data layer. Files are the truth: pond/data (tasks, weeks, days, areas) and the inbox.
// The app writes: task fields, done/undone, notes, order, new tasks, today's frog list, inbox items, area rows.
import { readdirSync, readFileSync, writeFileSync, existsSync, mkdirSync, appendFileSync, renameSync } from "node:fs";
import { homedir } from "node:os";
import { join, basename } from "node:path";
import YAML from "yaml";

export type Area = { id: string; name: string; emoji: string; colour: string; status: string };
export type Task = {
  id: string; title: string; area: string; rock?: string; status: "open" | "done" | "dropped";
  due?: string; waiting?: { who: string; by?: string }; created?: string; done?: string; source?: string; order?: number;
  /** Set when the user drags a task out of its automatic spot: a date it sorts as, or "undated". Cleared when the due changes. */
  pin?: string;
  stands: string; prep: string; notes: string; log: string[];
};
export type Rock = { id: string; area: string; title: string; done: boolean };
export type CalEvent = { start: string; end: string; type: "meeting" | "task" | "focus"; title: string };
export type Day = { date: string; frogs: string[]; calendar: CalEvent[]; brief: string };
export type InboxItem = { file: string; what: string; captured?: string; suggested?: string; due?: string };

export const paths = (dataDir: string, inboxDir: string) => ({ dataDir, inboxDir });

// ---------- dates (local time) ----------
export const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const parseIso = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
/** The week starts Sunday, so a Sunday counts as the ISO week that follows it. */
export function isoWeek(d: Date): string {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate() + (d.getDay() === 0 ? 1 : 0)));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const w = Math.ceil(((t.getTime() - y0.getTime()) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(w).padStart(2, "0")}`;
}
/** The week runs Sunday to Saturday on screen. */
export function weekDays(today: Date): string[] {
  const start = new Date(today); start.setDate(today.getDate() - today.getDay());
  return Array.from({ length: 7 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return iso(d); });
}

// ---------- markdown helpers ----------
function splitFrontmatter(text: string): { fm: Record<string, any>; body: string } {
  const m = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) return { fm: {}, body: text };
  try { return { fm: YAML.parse(m[1]) ?? {}, body: m[2] }; }
  catch {
    // Hand-written files are not always strict YAML (e.g. `key: ?`). Fall back to plain `key: value` lines.
    const fm: Record<string, string> = {};
    for (const l of m[1].split("\n")) { const kv = l.match(/^([A-Za-z_][\w-]*):\s*(.*?)\s*(#.*)?$/); if (kv) fm[kv[1]] = kv[2].replace(/^["']|["']$/g, ""); }
    return { fm, body: m[2] };
  }
}
/** Sections by `## Heading`; the text before the first heading is under "". */
export function sections(body: string): Record<string, string> {
  const out: Record<string, string> = { "": "" };
  let cur = "";
  for (const line of body.split("\n")) {
    const h = line.match(/^## (.+)$/);
    if (h) { cur = h[1].trim(); out[cur] = ""; continue; }
    out[cur] += line + "\n";
  }
  for (const k in out) out[k] = out[k].trim();
  return out;
}
const str = (v: any) => (v === null || v === undefined || v === "" ? undefined : String(v));

// ---------- areas ----------
export function readAreas(dataDir: string): Area[] {
  const f = join(dataDir, "areas.md");
  if (!existsSync(f)) return [];
  return readFileSync(f, "utf8").split("\n")
    .filter(l => /^\|/.test(l) && !/^\|\s*-/.test(l) && !/^\|\s*id\s*\|/.test(l))
    .map(l => l.split("|").slice(1, -1).map(c => c.trim()))
    .filter(c => c.length >= 5)
    .map(([id, name, emoji, colour, status]) => ({ id, name, emoji, colour, status }));
}
export function writeAreas(dataDir: string, areas: Area[]) {
  const f = join(dataDir, "areas.md");
  const text = existsSync(f) ? readFileSync(f, "utf8") : "# Areas\n\n";
  const head = text.split("\n| id |")[0].trimEnd();
  const rows = areas.map(a => `| ${a.id} | ${a.name} | ${a.emoji} | ${a.colour} | ${a.status} |`).join("\n");
  writeFileSync(f, `${head}\n\n| id | name | emoji | colour | status |\n|---|---|---|---|---|\n${rows}\n`);
}

// ---------- tasks ----------
function parseWaiting(v: any): Task["waiting"] {
  const s = str(v); if (!s) return undefined;
  const [who, by] = s.split(",").map(x => x.trim());
  return { who, by: by || undefined };
}
export function readTask(dataDir: string, id: string): Task | null {
  const f = join(dataDir, "tasks", `${id}.md`);
  if (!existsSync(f)) return null;
  const { fm, body } = splitFrontmatter(readFileSync(f, "utf8"));
  const s = sections(body);
  return {
    id, title: str(fm.title) ?? id, area: str(fm.area) ?? "", rock: str(fm.rock),
    status: (["open", "done", "dropped"].includes(fm.status) ? fm.status : "open"),
    due: str(fm.due), waiting: parseWaiting(fm.waiting), created: str(fm.created), done: str(fm.done), source: str(fm.source),
    order: Number.isFinite(Number(fm.order)) && fm.order !== undefined && fm.order !== "" ? Number(fm.order) : undefined,
    pin: str(fm.pin),
    stands: s[""] ?? "", prep: s["Prep"] ?? "", notes: s["Notes"] ?? "",
    log: (s["Log"] ?? "").split("\n").map(l => l.replace(/^- /, "").trim()).filter(Boolean),
  };
}
export function readTasks(dataDir: string): Task[] {
  const dir = join(dataDir, "tasks");
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter(f => /^T-\d{4}-\d{4}\.md$/.test(f)).sort()
    .map(f => readTask(dataDir, f.slice(0, -3))!).filter(Boolean);
}

/** Change frontmatter keys in place, keeping every other line as it is. */
/** Quote a value when plain YAML would misread it (colons, #, quotes, leading symbols). */
export function yamlValue(v: string): string {
  return /^[\s\-?:,\[\]{}#&*!|>'"%@`]|: | #|[\n"]|\s$/.test(v) ? JSON.stringify(v) : v;
}

/** Fields the Pond panel may change. Empty string clears a field. */
export type TaskEdit = { title?: string; area?: string; rock?: string; due?: string; waiting?: string };
export function editTask(dataDir: string, id: string, edit: TaskEdit, today: string) {
  const f = join(dataDir, "tasks", `${id}.md`);
  const before = readTask(dataDir, id)!;
  const changes: Record<string, string> = {};
  for (const [k, v] of Object.entries(edit)) if (v !== undefined) changes[k] = v.trim();
  if (!Object.keys(changes).length) return;
  // A new due date is new information: the task goes back to its automatic spot.
  if (changes.due !== undefined && changes.due !== (before.due ?? "") && before.pin) changes.pin = "";
  let text = setFrontmatter(readFileSync(f, "utf8"), changes);
  const said = Object.entries(changes).filter(([k, v]) => String((before as any)[k] ?? "") !== v || k === "waiting")
    .map(([k, v]) => v ? `${k} → ${v}` : `${k} cleared`).join(", ");
  if (said) text = appendToSection(text, "Log", `- ${today}: ${said} (in Pond)`);
  writeFileSync(f, text);
}

/** A new task straight from Pond. Returns its id. */
export function createTask(dataDir: string, title: string, area: string, today: string, due?: string): string {
  const dir = join(dataDir, "tasks");
  mkdirSync(dir, { recursive: true });
  const year = today.slice(0, 4);
  const nums = readdirSync(dir).map(f => f.match(new RegExp(`^T-${year}-(\\d{4})\\.md$`))?.[1]).filter(Boolean).map(Number);
  const id = `T-${year}-${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(4, "0")}`;
  writeFileSync(join(dir, `${id}.md`),
    `---\ntitle: ${yamlValue(title.trim())}\narea: ${area}\nstatus: open\n${due ? `due: ${due}\n` : ""}created: ${today}\nsource: Pond\n---\n\n## Log\n- ${today}: created in Pond\n`);
  return id;
}

function setFrontmatter(text: string, changes: Record<string, string>): string {
  const m = text.match(/^---\n([\s\S]*?)\n---/);
  if (!m) throw new Error("task file has no frontmatter");
  let lines = m[1].split("\n");
  for (const [k, v] of Object.entries(changes)) {
    const i = lines.findIndex(l => l.startsWith(`${k}:`));
    const line = `${k}: ${yamlValue(v)}`;
    if (i >= 0) {
      const comment = lines[i].match(/\s+#.*$/)?.[0] ?? "";
      lines[i] = v === "" ? `${k}:${comment}` : line + comment;
    } else lines.push(line);
  }
  return text.replace(m[0], `---\n${lines.join("\n")}\n---`);
}
export function appendToSection(text: string, heading: string, line: string): string {
  const lines = text.trimEnd().split("\n");
  const start = lines.findIndex(l => l.trim() === `## ${heading}`);
  if (start < 0) return `${lines.join("\n")}\n\n## ${heading}\n${line}\n`;
  let end = lines.findIndex((l, i) => i > start && /^## /.test(l));
  if (end < 0) end = lines.length;
  let last = end - 1;
  while (last > start && !lines[last].trim()) last--;
  lines.splice(last + 1, 0, line);
  return lines.join("\n") + "\n";
}
export function setDone(dataDir: string, id: string, done: boolean, today: string) {
  const f = join(dataDir, "tasks", `${id}.md`);
  let text = readFileSync(f, "utf8");
  text = setFrontmatter(text, done ? { status: "done", done: today } : { status: "open", done: "" });
  text = appendToSection(text, "Log", `- ${today}: ${done ? "done" : "reopened"} in Pond`);
  writeFileSync(f, text);
}
export function addNote(dataDir: string, id: string, note: string, today: string) {
  const f = join(dataDir, "tasks", `${id}.md`);
  const clean = note.replace(/\s+/g, " ").trim();
  if (!clean) return;
  writeFileSync(f, appendToSection(readFileSync(f, "utf8"), "Notes", `- ${today}: ${clean}`));
}

// ---------- order ----------
/** Open tasks of an area in the user's order: tasks with an order first, then the rest by id. */
export const byOrder = (a: Task, b: Task) =>
  (a.order ?? Infinity) - (b.order ?? Infinity) || a.id.localeCompare(b.id);

/** The All tab shows each area in three bands: Soon (due within SOON_DAYS or late, by date),
 *  Undated (the user's drag order, tasks never placed on top), Later (due after that, by date). */
export type Band = "soon" | "undated" | "later";
export const SOON_DAYS = 7;
const RANK: Record<Band, number> = { soon: 0, undated: 1, later: 2 };
const days = (from: string, to: string) => Math.round((parseIso(to).getTime() - parseIso(from).getTime()) / 864e5);
/** The date a task sorts by: where the user pinned it, else its due. A pin of "undated" keeps it in the manual band. */
const sortDate = (t: Task) => (t.pin === "undated" ? undefined : t.pin ?? t.due);
export const bandOf = (t: Task, today: string): Band => {
  const d = sortDate(t);
  return !d ? "undated" : days(today, d) <= SOON_DAYS ? "soon" : "later";
};
export function arrange<T extends Task>(list: T[], today: string): (T & { band: Band })[] {
  const placed = (t: Task) => (t.order === undefined ? 0 : 1);
  return list.map(t => ({ ...t, band: bandOf(t, today) })).sort((a, b) =>
    RANK[a.band] - RANK[b.band] ||
    (a.band === "undated"
      ? placed(a) - placed(b) || (placed(a) ? 0 : (b.created ?? "").localeCompare(a.created ?? "")) || byOrder(a, b)
      : sortDate(a)!.localeCompare(sortDate(b)!) || byOrder(a, b)));
}

/** Drop a task before another task (or at the end of an area), moving it there if the area differs.
 *  Undated tasks just take the new spot. A dated task, or a drop into a dated band, is pinned: it sorts as
 *  its neighbour's date, so it stays where the user put it. Renumbers the area 10, 20, 30... in shown order. */
export function moveTask(dataDir: string, id: string, area: string, before: string | null, today: string) {
  const t = readTask(dataDir, id);
  if (!t) throw new Error("No such task.");
  if (t.area !== area) editTask(dataDir, id, { area }, today);
  const list = arrange(readTasks(dataDir).filter(x => x.area === area && x.status === "open" && x.id !== id), today);
  let at = before ? list.findIndex(x => x.id === before) : -1;
  if (at < 0) at = list.length;
  const near = list[at] ?? list[at - 1];
  const band: Band = near?.band ?? "undated";
  // the neighbour in the same band whose date the task takes: the one it lands before, else the one above
  const twin = list[at]?.band === band ? list[at] : list[at - 1];
  const pin = band === "undated" ? (t.due ? "undated" : "") : (twin && sortDate(twin) !== t.due ? sortDate(twin)! : "");
  const order = [...list.slice(0, at), { ...t, area }, ...list.slice(at)];
  order.forEach((x, i) => {
    const n = (i + 1) * 10;
    const changes: Record<string, string> = {};
    if (x.order !== n) changes.order = String(n);
    if (x.id === id && (t.pin ?? "") !== pin) changes.pin = pin;
    if (!Object.keys(changes).length) return;
    const f = join(dataDir, "tasks", `${x.id}.md`);
    writeFileSync(f, setFrontmatter(readFileSync(f, "utf8"), changes));
  });
}

// ---------- weeks and days ----------
export const MAX_FROGS = 5;
/** Put a task on today's frog list, or take it off. Creates the day file if needed. */
export function setFrog(dataDir: string, id: string, on: boolean, today: string) {
  const dir = join(dataDir, "days"); mkdirSync(dir, { recursive: true });
  const f = join(dir, `${today}.md`);
  const text = existsSync(f) ? readFileSync(f, "utf8") : `# ${today}\n\n## Frogs\n`;
  const frogs = readDay(dataDir, today)?.frogs ?? [];
  if (on === frogs.includes(id)) return;
  if (on && frogs.length >= MAX_FROGS) throw new Error(`Already ${MAX_FROGS} frogs today. Take one off first.`);
  const next = on ? [...frogs, id] : frogs.filter(x => x !== id);
  const list = next.map((x, i) => `${i + 1}. ${x}`).join("\n");
  const lines = text.trimEnd().split("\n");
  const start = lines.findIndex(l => l.trim() === "## Frogs");
  let out: string;
  if (start < 0) out = `${lines.join("\n")}\n\n## Frogs\n${list}\n`;
  else {
    let end = lines.findIndex((l, i) => i > start && /^## /.test(l)); if (end < 0) end = lines.length;
    out = [...lines.slice(0, start + 1), ...(list ? [list] : []), ...(end < lines.length ? ["", ...lines.slice(end)] : [])].join("\n") + "\n";
  }
  writeFileSync(f, out);
  const tf = join(dataDir, "tasks", `${id}.md`);
  writeFileSync(tf, appendToSection(readFileSync(tf, "utf8"), "Log", `- ${today}: ${on ? "made a frog for today" : "no longer a frog today"} (in Pond)`));
}

export function readRocks(dataDir: string, week: string): Rock[] {
  const f = join(dataDir, "weeks", `${week}.md`);
  if (!existsSync(f)) return [];
  return (sections(readFileSync(f, "utf8"))["Rocks"] ?? "").split("\n")
    .map(l => l.match(ROCK_LINE)).filter(Boolean)
    .map(m => ({ id: m![2], area: m![3].trim(), title: m![4].trim(), done: !!m![1] }));
}
// "- R1 [area] outcome", done: "- [x] R1 [area] outcome".
const ROCK_LINE = /^- (\[x\]\s+)?(R\d+)\s+\[([^\]]+)\]\s+(.+)$/i;
/** Marks a Rock done or open in its week file. Only the "[x] " marker changes. */
export function setRockDone(dataDir: string, week: string, id: string, done: boolean): boolean {
  const f = join(dataDir, "weeks", `${week}.md`);
  if (!existsSync(f)) return false;
  let hit = false;
  const out = readFileSync(f, "utf8").split("\n").map(l => {
    const m = l.match(ROCK_LINE);
    if (!m || m[2] !== id) return l;
    hit = true;
    return `- ${done ? "[x] " : ""}${m[2]} [${m[3]}] ${m[4]}`;
  }).join("\n");
  if (hit) writeFileSync(f, out);
  return hit;
}
export function readDay(dataDir: string, date: string): Day | null {
  const f = join(dataDir, "days", `${date}.md`);
  if (!existsSync(f)) return null;
  const s = sections(splitFrontmatter(readFileSync(f, "utf8")).body);
  const frogs = (s["Frogs"] ?? "").split("\n").map(l => l.match(/(T-\d{4}-\d{4})/)?.[1]).filter(Boolean) as string[];
  const calendar = (s["Calendar"] ?? "").split("\n")
    .map(l => l.match(/^-?\s*(\d{2}:\d{2})-(\d{2}:\d{2})\s+(meeting|task|focus)\s+(.+)$/)).filter(Boolean)
    .map(m => ({ start: m![1], end: m![2], type: m![3] as CalEvent["type"], title: m![4].trim() }));
  return { date, frogs: frogs.slice(0, MAX_FROGS), calendar, brief: s["Brief"] ?? "" };
}
export function listDays(dataDir: string): string[] {
  const dir = join(dataDir, "days");
  return existsSync(dir) ? readdirSync(dir).filter(f => /^\d{4}-\d{2}-\d{2}\.md$/.test(f)).map(f => f.slice(0, 10)).sort() : [];
}
/** A frog day: at least one of that day's frogs was done on that day. */
export function frogDay(dataDir: string, date: string, tasks: Map<string, Task>): boolean {
  const day = readDay(dataDir, date);
  return !!day?.frogs.some(id => tasks.get(id)?.done === date);
}

// ---------- inbox ----------
export function readInbox(inboxDir: string): InboxItem[] {
  if (!existsSync(inboxDir)) return [];
  const names = readdirSync(inboxDir);
  return names.filter(n => {
    if (["CLAUDE.md", "LOG.md", "README.md"].includes(n) || n.startsWith(".") || n.startsWith("_") || n.startsWith("Icon")) return false;
    if (n.endsWith(".md") && names.includes(n.slice(0, -3)) && n.slice(0, -3).includes(".")) return false; // sidecar
    return true;
  }).sort().map(n => {
    const meta = n.endsWith(".md") ? join(inboxDir, n) : join(inboxDir, `${n}.md`);
    let fm: any = {}, body = "";
    if (existsSync(meta)) ({ fm, body } = splitFrontmatter(readFileSync(meta, "utf8")));
    const firstLine = body.split("\n").find(l => l.trim())?.trim();
    return { file: n, what: str(fm.what) ?? firstLine ?? n, captured: str(fm.captured), suggested: str(fm.suggested_destination), due: str(fm.due) };
  });
}
export function addInbox(inboxDir: string, text: string, now: Date, due?: string): string {
  const clean = text.trim();
  if (!clean) throw new Error("empty");
  mkdirSync(inboxDir, { recursive: true });
  const slug = clean.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "note";
  let name = `${iso(now)}-${slug}.md`, n = 2;
  while (existsSync(join(inboxDir, name))) name = `${iso(now)}-${slug}-${n++}.md`;
  const fm = YAML.stringify({ captured: iso(now), source: "Pond", what: clean.split("\n")[0].slice(0, 120), ...(due ? { due } : {}), suggested_destination: "?" }).trim();
  writeFileSync(join(inboxDir, name), `---\n${fm}\n---\n${clean}\n`);
  return name;
}

/** Remove an inbox item: it goes to the macOS Trash (with its sidecar), and LOG.md gets a line. */
export function trashInbox(inboxDir: string, file: string, now: Date, trashDir = join(homedir(), ".Trash")) {
  if (!readInbox(inboxDir).some(i => i.file === file)) throw new Error("No such inbox item.");
  mkdirSync(trashDir, { recursive: true });
  const stamp = `${now.getTime()}`;
  for (const f of [file, `${file}.md`]) {
    if (f !== file && file.endsWith(".md")) continue;
    const src = join(inboxDir, f);
    if (existsSync(src)) renameSync(src, join(trashDir, existsSync(join(trashDir, f)) ? `${stamp}-${f}` : f));
  }
  appendFileSync(join(inboxDir, "LOG.md"), `${iso(now)} · ${file} → Trash · removed in Pond\n`);
}

/** Areas that would be removed but still have tasks. */
export function areasInUse(dataDir: string, keep: string[]): { id: string; count: number }[] {
  const tasks = readTasks(dataDir);
  return readAreas(dataDir).filter(a => !keep.includes(a.id))
    .map(a => ({ id: a.id, count: tasks.filter(t => t.area === a.id).length })).filter(x => x.count > 0);
}

export function logUsage(dataDir: string, screen: string, now: Date) {
  if (!/^[a-z-]{1,20}$/.test(screen)) return;
  appendFileSync(join(dataDir, ".usage.log"), `${now.toISOString()} ${screen}\n`);
}
export const taskIdOk = (id: string) => /^T-\d{4}-\d{4}$/.test(id);
export { basename };
