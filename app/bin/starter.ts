// Writes a starter Pond (dated around today): 4 areas, a week of Rocks, sample and tutorial tasks, today's plan.
// The tutorial tasks teach Pond by doing. Drop the samples when your real tasks are in.
// Usage: bun bin/starter.ts [root] [--history]   root defaults to the repo, so data lands in <repo>/data.
// Refuses to overwrite an existing data/areas.md. --history adds 10 weeks of frog days (for the demo).
import { mkdirSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { iso, isoWeek } from "../server/data";

const args = process.argv.slice(2);
const history = args.includes("--history");
const root = resolve(args.find(a => !a.startsWith("--")) ?? join(import.meta.dir, "../.."));
const data = join(root, "data"), inbox = join(data, "inbox");
if (existsSync(join(data, "areas.md"))) {
  if (!history) { console.log(`Pond data already exists in ${data}. Nothing written.`); process.exit(0); }
  rmSync(data, { recursive: true, force: true }); // demo folders only
}
for (const d of ["tasks", "weeks", "days", "inbox"]) mkdirSync(join(data, d), { recursive: true });

const now = new Date();
const day = (offset: number) => { const d = new Date(now); d.setDate(now.getDate() + offset); return iso(d); };
const today = day(0), year = now.getFullYear();
const tid = (n: number) => `T-${year}-${String(n).padStart(4, "0")}`;

writeFileSync(join(data, "areas.md"), `# Areas

One row per area of your life. Claude and the Pond app both read this. Status: active or archived.
A big project can get its own row while it runs, and is archived when it ends.

| id | name | emoji | colour | status |
|---|---|---|---|---|
| work | Work | 💼 | #7A55C4 | active |
| life | Life | 🏡 | #D9932E | active |
| finance | Finance | 💰 | #2E6FA8 | active |
| health | Health | 🌿 | #5FAE7E | active |
`);

writeFileSync(join(data, "weeks", `${isoWeek(now)}.md`), `# Week ${isoWeek(now)}

## Rocks
- R1 [life] Pond feels like mine: tried every screen, real tasks in, samples gone
- R2 [work] The Q1 plan is agreed with Dana
- R3 [finance] This month's paperwork is with the accountant
`);

type T = { id: number; title: string; area: string; fresh?: boolean; rock?: string; status?: string; due?: string; waiting?: string; done?: string; stands?: string; prep?: string };
const tasks: T[] = [
  // Tutorial: today's frogs. Doing them teaches the app.
  { id: 1, title: "Tick this frog: click the empty pad on its left", area: "life", rock: "R1",
    stands: "Frogs are the 1 to 3 things that make today a win. Done fills the pad with a lily.",
    prep: "1. Click the dashed pad next to this frog.\n2. Watch it turn into a lily.\n3. Click it again to undo, if you like." },
  { id: 2, title: "Capture a thought with ⌘K", area: "life", rock: "R1",
    stands: "The inbox is for anything on your mind. Sort it later, with Claude.",
    prep: "1. Press ⌘K anywhere in Pond.\n2. Type: call mom tom\n3. Press Enter. \"tom\" became tomorrow, and it's in the Inbox tab." },
  { id: 3, title: "Empty your head with /pond dump", area: "life", rock: "R1",
    stands: "A brain dump: type everything on your mind, messy. Claude turns it into tasks, and sorts the inbox too.",
    prep: "1. In Claude Code, in this folder, type: /pond dump\n2. Dump 3 things on your mind, in one messy message.\n3. Look at the All tab. They are tasks now, and so is your ⌘K item." },
  // Tutorial: on the All page.
  { id: 4, title: "Drag this task into another area on the All page", area: "life", rock: "R1",
    stands: "Drag to reorder inside an area, or drop it on another area." },
  { id: 5, title: "Open Details on a task and add a note", area: "life", rock: "R1",
    stands: "Details shows the Rock, due date, who is waiting, the prepared action and notes." },
  { id: 6, title: "Pick your real Rocks with /pond weekly", area: "life", rock: "R1", due: day(3),
    stands: "Rocks are the 3 to 5 outcomes for this week. These ones are samples.",
    prep: "In Claude Code: /pond weekly. It asks which samples to keep, then helps you pick real Rocks." },
  // Samples: what real tasks look like.
  { id: 7, title: "Send the Q1 plan draft to Dana", area: "work", rock: "R2", due: day(2), waiting: `Dana, ${day(3)}`,
    stands: "Sample. Dana is waiting on it, so Pond shows it in the Waiting flag.",
    prep: "Message draft:\nHi Dana, here is the Q1 plan draft. The open question is the hiring order. 15 minutes on Thursday?" },
  { id: 8, title: "Book a 1:1 with the new team member", area: "work", fresh: true, stands: "Sample. The green dot means new: drag it where it belongs." },
  { id: 14, title: "Prepare the Q2 kickoff", area: "work", due: day(20), stands: "Sample. Due later, so it waits under Later and moves up to Soon by itself." },
  { id: 9, title: "Send this month's receipts to the accountant", area: "finance", rock: "R3", due: day(4), stands: "Sample." },
  { id: 10, title: "Cancel the gym subscription nobody uses", area: "finance", stands: "Sample." },
  { id: 11, title: "Book a dentist check-up", area: "health", stands: "Sample." },
  { id: 12, title: "Plan a weekend away", area: "life", stands: "Sample. A someday task: no date, no pressure." },
  { id: 13, title: "Install Pond", area: "life", status: "done", done: today, stands: "Done. Nice." },
];
for (const t of tasks) {
  const fm = [`title: ${t.title}`, `area: ${t.area}`, t.rock && `rock: ${t.rock}`, `status: ${t.status ?? "open"}`,
    t.due && `due: ${t.due}`, t.waiting && `waiting: ${t.waiting}`, !t.fresh && !t.status && `order: ${t.id * 10}`, `created: ${today}`, t.done && `done: ${t.done}`, "source: starter"].filter(Boolean).join("\n");
  writeFileSync(join(data, "tasks", `${tid(t.id)}.md`),
    `---\n${fm}\n---\n${t.stands ?? ""}\n${t.prep ? `\n## Prep\n${t.prep}\n` : ""}\n## Log\n- ${today}: created (starter)\n${t.done ? `- ${t.done}: done\n` : ""}`);
}

writeFileSync(join(data, "days", `${today}.md`), `# ${today}

## Frogs
1. ${tid(1)}
2. ${tid(2)}
3. ${tid(3)}

## Calendar
- 09:00-09:30 task Sample: school drop-off
- 10:00-10:30 meeting Sample: team stand-up
- 13:00-15:00 focus Sample: deep work on the Q1 plan
- 16:00-16:45 meeting Sample: 1:1 with Dana

## Brief
First up: tick your first frog. Go.

## Done
- ${tid(13)} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}
`);

const items: [string, string, string][] = [
  ["dentist", "Dentist said to come back in 6 months", "health"],
  ["idea", "Idea: a running club on Fridays?", "?"],
];
for (const [slug, what, dest] of items)
  writeFileSync(join(inbox, `${today}-${slug}.md`), `---\ncaptured: ${today}\nsource: starter\nwhat: ${what}\nsuggested_destination: "${dest}"\n---\n${what}\n`);
writeFileSync(join(inbox, "README.md"), `# Inbox

Anything captured and not sorted yet: one file per item (⌘K in Pond, the quick capture shortcut, or Claude).
/pond dump (the brain dump) turns each item into a task and moves the file to _filed/.
`);

if (history) {
  let n = 100;
  for (let i = 1; i <= 70; i++) {
    const d = new Date(now); d.setDate(now.getDate() - i);
    if (d.getDay() === 5 || d.getDay() === 6) continue;
    const date = iso(d), won = (i * 7) % 10 < 7, count = won ? 1 + ((i * 5) % 3) : 1, ids: string[] = [];
    for (let k = 0; k < count; k++) {
      const id = tid(n++); ids.push(id);
      writeFileSync(join(data, "tasks", `${id}.md`), `---\ntitle: Demo frog for ${date}\narea: life\nstatus: ${won ? "done" : "dropped"}\ncreated: ${date}\n${won ? `done: ${date}\n` : ""}---\n`);
    }
    writeFileSync(join(data, "days", `${date}.md`), `# ${date}\n\n## Frogs\n${ids.map((x, j) => `${j + 1}. ${x}`).join("\n")}\n`);
  }
}
console.log(`Starter Pond written to ${data}`);
