// Pond digest: one short snapshot of Pond for /pond start. No AI. Claude reads this instead of every file.
import * as D from "./data";

const PER_AREA = 12, TITLE = 70, SOON_DAYS = 3;
const cut = (s: string) => (s.length > TITLE ? s.slice(0, TITLE - 1) + "…" : s);
const md = (d: string) => d.slice(5); // 2026-12-09 → 12-09

function line(t: D.Task): string {
  const bits = [`${t.id} ${cut(t.title)}`];
  if (t.due) bits.push(`due ${md(t.due)}`);
  if (t.waiting) bits.push(`waiting ${t.waiting.who}${t.waiting.by ? ` by ${md(t.waiting.by)}` : ""}`);
  if (t.rock) bits.push(t.rock);
  return bits.join(" · ");
}

export function buildDigest(dataDir: string, inboxDir: string, now: Date): string {
  const today = D.iso(now);
  const soonEnd = new Date(now); soonEnd.setDate(now.getDate() + SOON_DAYS);
  const soon = D.iso(soonEnd);
  const week = D.isoWeek(now);
  const tasks = D.readTasks(dataDir);
  const byId = new Map(tasks.map(t => [t.id, t]));
  const open = tasks.filter(t => t.status === "open");
  const out: string[] = [`Pond digest ${today} ${now.toLocaleDateString("en-US", { weekday: "short" })} · ${week} · ${open.length} open`];

  const rocks = D.readRocks(dataDir, week);
  if (!rocks.length) out.push("Rocks: none this week (suggest /pond weekly)");
  else {
    out.push("Rocks:");
    for (const r of rocks) {
      const mine = tasks.filter(t => t.rock === r.id);
      const o = mine.filter(t => t.status === "open").length, d = mine.filter(t => t.status === "done").length;
      out.push(`- ${r.id} [${r.area}] ${r.title} (${r.done ? "ROCK DONE, " : ""}${o} open, ${d} done)`);
    }
  }

  const frogLine = (ids: string[]) => ids.map(id => {
    const t = byId.get(id);
    return t ? `${id} ${cut(t.title)} (${t.status})` : `${id} (missing)`;
  }).join("; ") || "none";
  const todayDay = D.readDay(dataDir, today);
  out.push(`Frogs today: ${frogLine(todayDay?.frogs ?? [])}`);
  const last = D.listDays(dataDir).filter(d => d < today).at(-1);
  if (last) out.push(`Frogs ${last}: ${frogLine(D.readDay(dataDir, last)!.frogs)}`);

  const soonList = open.filter(t => (t.due && t.due <= soon) || (t.waiting?.by && t.waiting.by <= soon))
    .sort((a, b) => (a.due ?? a.waiting?.by ?? "").localeCompare(b.due ?? b.waiting?.by ?? ""));
  out.push(`Due or waited on by ${md(soon)}:${soonList.length ? "" : " none"}`);
  for (const t of soonList) out.push(`- ${line(t)}${(t.due ?? t.waiting?.by)! < today ? " · LATE" : ""}`);
  const waitingNoDate = open.filter(t => t.waiting && !t.waiting.by);
  for (const t of waitingNoDate) out.push(`- ${line(t)} · no date`);

  out.push(`Inbox: ${D.readInbox(inboxDir).length} items`);

  out.push("Open by area:");
  const areas = D.readAreas(dataDir);
  const known = new Set(areas.map(a => a.id));
  const groups = [...areas.map(a => a.id), ...new Set(open.map(t => t.area).filter(a => !known.has(a)))];
  for (const a of groups) {
    const list = open.filter(t => t.area === a).sort(D.byOrder);
    if (!list.length) continue;
    out.push(`## ${a} (${list.length})`);
    for (const t of list.slice(0, PER_AREA)) out.push(`- ${line(t)}`);
    if (list.length > PER_AREA) out.push(`- +${list.length - PER_AREA} more`);
  }
  return out.join("\n");
}
