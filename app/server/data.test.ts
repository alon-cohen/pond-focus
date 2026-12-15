import { test, expect, beforeEach } from "bun:test";
import { cpSync, mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import * as D from "./data";
import { buildToday, buildAll, buildGrid, searchTasks } from "./views";

let data = "", inbox = "";
const NOW = new Date(2026, 11, 9, 11, 40); // Wed 9 Dec 2026, 11:40
beforeEach(() => {
  const root = mkdtempSync(join(tmpdir(), "pond-"));
  cpSync(join(import.meta.dir, "../fixtures"), root, { recursive: true });
  data = join(root, "data"); inbox = join(root, "inbox");
});

test("areas parse", () => {
  expect(D.readAreas(data).map(a => a.id)).toEqual(["home", "finance", "work"]);
});

test("task parse: sections, waiting, prep", () => {
  const t = D.readTask(data, "T-2026-0001")!;
  expect(t.title).toContain("Noa");
  expect(t.rock).toBe("R1");
  expect(t.prep).toContain("Message draft");
  expect(t.stands).toContain("Offer sent");
  expect(D.readTask(data, "T-2026-0004")!.waiting).toEqual({ who: "Dana", by: "2026-12-10" });
});

test("iso week and week days", () => {
  expect(D.isoWeek(NOW)).toBe("2026-W50");
  expect(D.weekDays(NOW)[0]).toBe("2026-12-06");
  expect(D.weekDays(NOW)[6]).toBe("2026-12-12");
});

test("today view", () => {
  const v = buildToday(data, inbox, NOW);
  expect(v.frogs.map(f => f.id)).toEqual(["T-2026-0001", "T-2026-0002", "T-2026-0003"]);
  expect(v.calendar).toHaveLength(5);
  expect(v.calendar[3]).toEqual({ start: "16:00", end: "16:45", type: "meeting", title: "Dana, weekly" });
  expect(v.rocks.find(r => r.id === "R3")!.state).toBe("done");
  expect(v.rocks.find(r => r.id === "R1")!.state).toBe("today");
  expect(v.rocks.find(r => r.id === "R4")!.state).toBe("idle");
  expect(v.waiting.map(w => w.who)).toEqual(["Dana"]);
  const won = Object.fromEntries(v.frogWeek.map(d => [d.label, d.won]));
  expect(won).toMatchObject({ Sun: false, Mon: true, Tue: false, Wed: true, Thu: false });
  expect(v.inboxCount).toBe(2);
  expect(v.openCount).toBe(4);
});

test("set done and undo keeps the rest of the file", () => {
  const before = readFileSync(join(data, "tasks/T-2026-0002.md"), "utf8");
  D.setDone(data, "T-2026-0002", true, "2026-12-09");
  let t = D.readTask(data, "T-2026-0002")!;
  expect(t.status).toBe("done");
  expect(t.done).toBe("2026-12-09");
  expect(t.prep).toContain("Lantern");
  expect(t.log.at(-1)).toBe("2026-12-09: done in Pond");
  D.setDone(data, "T-2026-0002", false, "2026-12-09");
  t = D.readTask(data, "T-2026-0002")!;
  expect(t.status).toBe("open");
  expect(t.done).toBeUndefined();
  const after = readFileSync(join(data, "tasks/T-2026-0002.md"), "utf8");
  expect(after.split("## Prep")[1].split("## Log")[0]).toBe(before.split("## Prep")[1].split("## Log")[0]);
});

test("frog day appears when a frog is done that day", () => {
  D.setDone(data, "T-2026-0003", false, "2026-12-09");
  expect(buildToday(data, inbox, NOW).frogWeek.find(d => d.today)!.won).toBe(false);
  D.setDone(data, "T-2026-0001", true, "2026-12-09");
  expect(buildToday(data, inbox, NOW).frogWeek.find(d => d.today)!.won).toBe(true);
});

test("streak: frog days in a row, weekends skip", () => {
  expect(buildToday(data, inbox, NOW).streak).toBe(1);             // Wed won, Tue missed
  D.setDone(data, "T-2026-0003", false, "2026-12-09");
  expect(buildToday(data, inbox, NOW).streak).toBe(0);             // today not won yet, Tue missed
  const thu = new Date(2026, 11, 10, 9, 0);
  D.setDone(data, "T-2026-0003", true, "2026-12-09");
  expect(buildToday(data, inbox, thu).streak).toBe(1);             // Thu not won yet: runs to Wed
  const sun = new Date(2026, 11, 13, 9, 0);
  expect(buildToday(data, inbox, sun).streak).toBe(0);             // Thu missed, Fri and Sat skip
});

test("search: every word must match, title hits first, notes searched too", () => {
  expect(searchTasks(data, "noa")[0].id).toBe("T-2026-0001");
  expect(searchTasks(data, "NOA portal").map(h => h.id)).toContain("T-2026-0001");
  expect(searchTasks(data, "lantern")[0]).toMatchObject({ id: "T-2026-0002" });
  expect(searchTasks(data, "lantern")[0].snippet.toLowerCase()).toContain("lantern");
  expect(searchTasks(data, "noa zzzz")).toEqual([]);
  expect(searchTasks(data, "  ")).toEqual([]);
});

test("notes append under ## Notes", () => {
  D.addNote(data, "T-2026-0005", "Called the hotline,\n no answer", "2026-12-09");
  D.addNote(data, "T-2026-0005", "Try again Sunday", "2026-12-09");
  expect(D.readTask(data, "T-2026-0005")!.notes).toBe("- 2026-12-09: Called the hotline, no answer\n- 2026-12-09: Try again Sunday");
});

test("inbox: sidecars hidden, contract files hidden, add writes frontmatter", () => {
  expect(D.readInbox(inbox).map(i => i.file)).toEqual(["2026-12-08-receipt.pdf", "2026-12-09-call-the-plumber.md"]);
  expect(D.readInbox(inbox)[0].what).toBe("Receipt for the bike repair");
  const name = D.addInbox(inbox, "Call the plumber about the kitchen tap", NOW);
  expect(name).toBe("2026-12-09-call-the-plumber-about-the-kitchen-tap.md");
  expect(D.addInbox(inbox, "Call the plumber about the kitchen tap", NOW)).toBe("2026-12-09-call-the-plumber-about-the-kitchen-tap-2.md");
  const text = readFileSync(join(inbox, name), "utf8");
  expect(text).toContain("source: Pond");
  expect(D.readInbox(inbox).find(i => i.file === name)!.suggested).toBe("?");
  expect(() => D.addInbox(inbox, "   ", NOW)).toThrow();
});

test("areas write round-trips and keeps the intro", () => {
  const areas = D.readAreas(data);
  D.writeAreas(data, [...areas, { id: "client", name: "Client", emoji: "✈️", colour: "#C8414D", status: "active" }]);
  expect(D.readAreas(data).map(a => a.id)).toEqual(["home", "finance", "work", "client"]);
  expect(readFileSync(join(data, "areas.md"), "utf8")).toContain("A big project");
});

test("all view groups by area, dropped hidden", () => {
  const v = buildAll(data);
  const w = v.groups.find(g => g.area.id === "work")!;
  expect(w.open.map(t => t.id)).toEqual(["T-2026-0001", "T-2026-0002", "T-2026-0004"]);
  expect(v.groups.flatMap(g => g.open).some(t => t.status === "dropped")).toBe(false);
});

test("grid counts frog days this month", () => {
  const g = buildGrid(data, NOW, 4);
  expect(g.cells).toHaveLength(28);
  expect(g.frogDaysThisMonth).toBe(2);
  expect(g.cells.find(c => c.date === "2026-12-09")!.done).toBe(1);
});

test("task id guard", () => {
  expect(D.taskIdOk("T-2026-0001")).toBe(true);
  expect(D.taskIdOk("../etc/passwd")).toBe(false);
});

test("loose frontmatter from a phone capture still parses", () => {
  const { writeFileSync } = require("node:fs");
  writeFileSync(join(inbox, "2026-12-09-loose.md"), "---\ncaptured: 2026-12-09\nwhat: Sofa: arrived today\nsuggested_destination: ?\n---\nbody\n");
  const item = D.readInbox(inbox).find(i => i.file === "2026-12-09-loose.md")!;
  expect(item.suggested).toBe("?");
  expect(item.what).toBe("Sofa: arrived today");
});

test("trash inbox item moves it and its sidecar, logs it", () => {
  const trash = join(inbox, "..", "trash");
  D.trashInbox(inbox, "2026-12-08-receipt.pdf", NOW, trash);
  expect(readdirSync(trash).sort()).toEqual(["2026-12-08-receipt.pdf", "2026-12-08-receipt.pdf.md"]);
  expect(D.readInbox(inbox).map(i => i.file)).toEqual(["2026-12-09-call-the-plumber.md"]);
  expect(readFileSync(join(inbox, "LOG.md"), "utf8")).toContain("2026-12-08-receipt.pdf → Trash · removed in Pond");
  expect(() => D.trashInbox(inbox, "CLAUDE.md", NOW, trash)).toThrow();
});

test("areas in use block deletion", () => {
  expect(D.areasInUse(data, ["home", "work"])).toEqual([{ id: "finance", count: 1 }]);
  expect(D.areasInUse(data, ["home", "finance", "work"])).toEqual([]);
});

test("edit task fields keeps the body and logs it", () => {
  D.editTask(data, "T-2026-0002", { title: "Pick: 3 names #shortlist", due: "2026-12-11", waiting: "Dana, 2026-12-12", area: "home" }, "2026-12-09");
  const t = D.readTask(data, "T-2026-0002")!;
  expect(t.title).toBe("Pick: 3 names #shortlist");
  expect(t.due).toBe("2026-12-11");
  expect(t.waiting).toEqual({ who: "Dana", by: "2026-12-12" });
  expect(t.area).toBe("home");
  expect(t.prep).toContain("Lantern");
  expect(t.log.at(-1)).toContain("in Pond");
  D.editTask(data, "T-2026-0002", { due: "", waiting: "" }, "2026-12-09");
  const u = D.readTask(data, "T-2026-0002")!;
  expect(u.due).toBeUndefined();
  expect(u.waiting).toBeUndefined();
});

test("create task picks the next id", () => {
  const id = D.createTask(data, "Buy: new filter", "home", "2026-12-09");
  expect(id).toBe("T-2026-0008");
  const t = D.readTask(data, id)!;
  expect(t.title).toBe("Buy: new filter");
  expect(t.status).toBe("open");
});

test("frog toggle edits only today's frog list", () => {
  D.setFrog(data, "T-2026-0004", true, "2026-12-09");
  expect(D.readDay(data, "2026-12-09")!.frogs).toEqual(["T-2026-0001", "T-2026-0002", "T-2026-0003", "T-2026-0004"]);
  D.setFrog(data, "T-2026-0002", false, "2026-12-09");
  const day = D.readDay(data, "2026-12-09")!;
  expect(day.frogs).toEqual(["T-2026-0001", "T-2026-0003", "T-2026-0004"]);
  expect(day.calendar.length).toBe(5);
  expect(readFileSync(join(data, "days", "2026-12-09.md"), "utf8")).toContain("2. T-2026-0003\n3. T-2026-0004\n\n## Calendar");
  expect(D.readTask(data, "T-2026-0004")!.log.at(-1)).toContain("frog for today");
  D.setFrog(data, "T-2026-0006", true, "2026-12-09");
  D.setFrog(data, "T-2026-0002", true, "2026-12-09");
  expect(() => D.setFrog(data, "T-2026-0007", true, "2026-12-09")).toThrow("Already 5");
  D.setFrog(data, "T-2026-0006", true, "2026-12-20");
  expect(D.readDay(data, "2026-12-20")!.frogs).toEqual(["T-2026-0006"]);
});

test("move task: reorder and change area", () => {
  const ids = () => buildAll(data, NOW).groups.find(g => g.area.id === "work")!.open.map(t => t.id);
  expect(ids()).toEqual(["T-2026-0001", "T-2026-0002", "T-2026-0004"]);
  D.moveTask(data, "T-2026-0004", "work", "T-2026-0001", "2026-12-09");
  expect(ids()).toEqual(["T-2026-0004", "T-2026-0001", "T-2026-0002"]);
  D.moveTask(data, "T-2026-0005", "work", "T-2026-0002", "2026-12-09");
  expect(ids()).toEqual(["T-2026-0004", "T-2026-0001", "T-2026-0005", "T-2026-0002"]);
  expect(D.readTask(data, "T-2026-0005")!.log.at(-1)).toContain("area → work");
  D.moveTask(data, "T-2026-0004", "work", null, "2026-12-09");
  expect(ids().at(-1)).toBe("T-2026-0004");
});

test("create task with a due date", () => {
  const id = D.createTask(data, "Call: the vet", "home", "2026-12-09", "2026-12-13");
  expect(D.readTask(data, id)!.due).toBe("2026-12-13");
});

test("inbox item keeps a typed due date", () => {
  const f = D.addInbox(inbox, "Call the vet", NOW, "2026-12-13");
  expect(D.readInbox(inbox).find(i => i.file === f)!.due).toBe("2026-12-13");
});

test("All tab bands: soon by date, undated in the user's order with new ones on top, later by date; drags pin", () => {
  const today = "2026-12-15";
  const mk = (title: string, due?: string, created = "2026-12-10") => {
    const id = D.createTask(data, title, "bands", created, due); return id;
  };
  const later = mk("later", "2026-12-29"), soon2 = mk("soon2", "2026-12-19"), soon1 = mk("soon1", "2026-12-15");
  const u1 = mk("u1"), u2 = mk("u2");
  const ids = () => D.arrange(D.readTasks(data).filter(t => t.area === "bands" && t.status === "open"), today).map(t => t.id);
  const band = (id: string) => D.bandOf(D.readTask(data, id)!, today);
  // place the undated ones, then a new task lands on top of them
  D.moveTask(data, u2, "bands", u1, today);
  const fresh = mk("fresh", undefined, "2026-12-14");
  expect(ids()).toEqual([soon1, soon2, fresh, u2, u1, later]);
  expect(band(later)).toBe("later");
  // later moves up to Soon on its own as the date comes close
  expect(D.bandOf(D.readTask(data, later)!, "2026-12-22")).toBe("soon");
  // drag the later task to the top of Soon: pinned there, keeps its real due
  D.moveTask(data, later, "bands", soon1, today);
  expect(ids()).toEqual([later, soon1, soon2, fresh, u2, u1]);
  expect(D.readTask(data, later)!.pin).toBe("2026-12-15");
  expect(D.readTask(data, later)!.due).toBe("2026-12-29");
  // a new due date unpins it
  D.editTask(data, later, { due: "2027-01-10" }, today);
  expect(D.readTask(data, later)!.pin).toBeUndefined();
  expect(ids().at(-1)).toBe(later);
  // a dated task dropped among undated ones stays there
  D.moveTask(data, soon2, "bands", u1, today);
  expect(D.readTask(data, soon2)!.pin).toBe("undated");
  expect(ids()).toEqual([soon1, fresh, u2, soon2, u1, later]);
  // dropping an undated task into Soon pins it to its neighbour's date
  D.moveTask(data, u1, "bands", soon1, today);
  expect(band(u1)).toBe("soon");
  expect(ids()[0]).toBe(u1);
});

test("rock done marker", () => {
  expect(D.readRocks(data, "2026-W50").every(r => !r.done)).toBe(true);
  expect(D.setRockDone(data, "2026-W50", "R2", true)).toBe(true);
  expect(readFileSync(join(data, "weeks", "2026-W50.md"), "utf8")).toContain("- [x] R2 [work] Company name, picked with Dana");
  expect(buildToday(data, inbox, NOW).rocks.find(r => r.id === "R2")!.done).toBe(true);
  D.setRockDone(data, "2026-W50", "R2", false);
  expect(readFileSync(join(data, "weeks", "2026-W50.md"), "utf8")).toContain("- R2 [work] Company name");
  expect(D.setRockDone(data, "2026-W50", "R9", true)).toBe(false);
});
