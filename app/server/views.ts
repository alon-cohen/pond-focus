// Shapes the files into what each screen needs. Pure functions, easy to test.
import * as D from "./data";

export function buildToday(dataDir: string, inboxDir: string, now: Date) {
  const today = D.iso(now);
  const tasks = D.readTasks(dataDir);
  const byId = new Map(tasks.map(t => [t.id, t]));
  const areas = D.readAreas(dataDir);
  const rocks = D.readRocks(dataDir, D.isoWeek(now));
  const day = D.readDay(dataDir, today);
  const days = D.weekDays(now);

  // Frogs this week, from every day file in the week (for rock coverage).
  const weekFrogs = new Set<string>();
  for (const d of days) D.readDay(dataDir, d)?.frogs.forEach(id => weekFrogs.add(id));
  const todayFrogs = (day?.frogs ?? []).map(id => byId.get(id)).filter(Boolean) as D.Task[];

  const rockCards = rocks.map(r => {
    const frogsToday = todayFrogs.filter(t => t.rock === r.id);
    const anyThisWeek = [...weekFrogs].some(id => byId.get(id)?.rock === r.id);
    const doneToday = frogsToday.some(t => t.done === today);
    return {
      ...r,
      state: frogsToday.length ? (doneToday && frogsToday.every(t => t.status === "done") ? "done" : "today")
        : anyThisWeek ? "week" : "idle",
      frogsToday: frogsToday.length,
    };
  });

  const soon = new Date(now); soon.setDate(now.getDate() + 2);
  const waiting = tasks.filter(t => t.status === "open" && t.waiting && (!t.waiting.by || t.waiting.by <= D.iso(soon)))
    .map(t => ({ id: t.id, who: t.waiting!.who, by: t.waiting!.by, title: t.title }));

  const frogWeek = days.map(d => {
    const dow = D.parseIso(d).getDay();
    return {
      date: d,
      label: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][dow],
      won: d <= today && D.frogDay(dataDir, d, byId),
      today: d === today,
      weekend: dow === 5 || dow === 6,
      future: d > today,
    };
  });

  return {
    today,
    streak: frogStreak(dataDir, now, byId),
    nowTime: `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`,
    weekday: now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }),
    areas,
    rocks: rockCards,
    frogs: todayFrogs,
    hasDay: !!day,
    calendar: day?.calendar ?? [],
    waiting,
    frogWeek,
    openCount: tasks.filter(t => t.status === "open").length,
    inboxCount: D.readInbox(inboxDir).length,
  };
}

/** Frog days in a row, back from today. Today counts once it is won; until then the streak runs to yesterday.
 *  A weekend day (Fri, Sat) without a frog skips; a weekend frog day counts. */
export function frogStreak(dataDir: string, now: Date, byId: Map<string, D.Task>): number {
  const d = new Date(now);
  if (!D.frogDay(dataDir, D.iso(d), byId)) d.setDate(d.getDate() - 1);
  let n = 0;
  for (let i = 0; i < 400; i++, d.setDate(d.getDate() - 1)) {
    if (D.frogDay(dataDir, D.iso(d), byId)) n++;
    else if (d.getDay() !== 5 && d.getDay() !== 6) break;
  }
  return n;
}

export function buildAll(dataDir: string, now = new Date()) {
  const tasks = D.readTasks(dataDir);
  const areas = D.readAreas(dataDir);
  const groups = areas.filter(a => a.status === "active").map(a => ({
    area: a,
    open: D.arrange(tasks.filter(t => t.area === a.id && t.status === "open"), D.iso(now)),
    done: tasks.filter(t => t.area === a.id && t.status === "done").sort((x, y) => (y.done ?? "").localeCompare(x.done ?? "")).slice(0, 5),
  }));
  const known = new Set(areas.map(a => a.id));
  const orphans = tasks.filter(t => t.status === "open" && !known.has(t.area));
  const rocks = D.readRocks(dataDir, D.isoWeek(now));
  const frogs = D.readDay(dataDir, D.iso(now))?.frogs ?? [];
  return { areas, groups, orphans, rocks, frogs, maxFrogs: D.MAX_FROGS };
}

/** The frog grid: the last N weeks, one cell per day. */
export function buildGrid(dataDir: string, now: Date, weeks = 16) {
  const tasks = new Map(D.readTasks(dataDir).map(t => [t.id, t]));
  const today = D.iso(now);
  const start = new Date(now); start.setDate(now.getDate() - now.getDay() - 7 * (weeks - 1));
  const cells = [];
  for (let i = 0; i < weeks * 7; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i);
    const date = D.iso(d);
    const day = D.readDay(dataDir, date);
    const done = day ? day.frogs.filter(id => tasks.get(id)?.done === date).length : 0;
    cells.push({ date, done, hasDay: !!day, weekend: d.getDay() >= 5, future: date > today });
  }
  const month = today.slice(0, 7);
  const frogDaysThisMonth = cells.filter(c => c.date.startsWith(month) && c.done > 0).length;
  return { cells, frogDaysThisMonth };
}

/** Search every task. Each word must appear somewhere (title, id, waiting, prep, notes, where it stands).
 *  Title hits first, then open before done; done and dropped tasks still show. */
export function searchTasks(dataDir: string, q: string, limit = 30) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const rank = { open: 0, done: 1, dropped: 2 } as const;
  const hits = [];
  for (const t of D.readTasks(dataDir)) {
    const title = `${t.title} ${t.id} ${t.waiting?.who ?? ""}`.toLowerCase();
    const body = `${t.stands}\n${t.prep}\n${t.notes}`;
    const low = body.toLowerCase();
    if (!words.every(w => title.includes(w) || low.includes(w))) continue;
    const inTitle = words.filter(w => title.includes(w)).length;
    let snippet = "";
    const miss = words.find(w => !title.includes(w));
    if (miss) {
      const i = low.indexOf(miss);
      snippet = (i > 30 ? "…" : "") + body.slice(Math.max(0, i - 30), i + 60).replace(/\s+/g, " ").trim() + (i + 60 < body.length ? "…" : "");
    }
    hits.push({ id: t.id, title: t.title, area: t.area, status: t.status, due: t.due, done: t.done, snippet,
      score: (words.length - inTitle) * 10 + rank[t.status] * 3 });
  }
  return hits.sort((a, b) => a.score - b.score || (b.done ?? b.id).localeCompare(a.done ?? a.id)).slice(0, limit).map(({ score, ...h }) => h);
}
