import { test, expect, beforeEach } from "bun:test";
import { cpSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { buildDigest } from "./digest";

let data = "", inbox = "";
const NOW = new Date(2026, 11, 9, 11, 40); // Wed 9 Dec 2026
beforeEach(() => {
  const root = mkdtempSync(join(tmpdir(), "pond-digest-"));
  cpSync(join(import.meta.dir, "../fixtures"), root, { recursive: true });
  data = join(root, "data"); inbox = join(root, "inbox");
});

test("digest: header, rocks, frogs, soon, inbox, areas in order", () => {
  const d = buildDigest(data, inbox, NOW);
  expect(d).toStartWith("Pond digest 2026-12-09 Wed · 2026-W50 · 4 open");
  expect(d).toContain("- R3 [finance] January setup with Ben is clear (0 open, 1 done)");
  expect(d).toContain("Frogs today: T-2026-0001");
  expect(d).toContain("Ask Ben how a late end date changes January invoicing (done)");
  expect(d).toContain("Frogs 2026-12-07: T-2026-0006 Book the car service (done)"); // last day file before today
  expect(d).toContain("- T-2026-0004 Review the new landing page · waiting Dana by 12-10");
  expect(d).toContain("Inbox: 2 items");
  expect(d).not.toContain("T-2026-0007"); // dropped
  expect(d.indexOf("## home")).toBeLessThan(d.indexOf("## work")); // areas.md order
});

test("digest: area order follows order:, late items flagged, far dues left out of soon", () => {
  const t = (id: string, fm: string) => writeFileSync(join(data, "tasks", `${id}.md`),
    `---\ntitle: Task ${id}\narea: home\nstatus: open\n${fm}created: 2026-12-01\n---\n`);
  t("T-2026-0010", "order: 20\n");
  t("T-2026-0011", "order: 10\ndue: 2026-12-07\n");
  t("T-2026-0012", "due: 2026-12-20\n");
  const d = buildDigest(data, inbox, NOW);
  const soon = d.slice(d.indexOf("Due or waited"), d.indexOf("Inbox:"));
  expect(soon).toContain("T-2026-0011 Task T-2026-0011 · due 12-07 · LATE");
  expect(soon).not.toContain("T-2026-0012");
  const home = d.slice(d.indexOf("## home"));
  expect(home.indexOf("T-2026-0011")).toBeLessThan(home.indexOf("T-2026-0010"));
});

test("digest: no week file, caps long areas, stays short", () => {
  for (let i = 20; i < 60; i++) writeFileSync(join(data, "tasks", `T-2026-00${i}.md`),
    `---\ntitle: ${"A long title that keeps going ".repeat(5)}\narea: home\nstatus: open\n---\n`);
  const d = buildDigest(data, inbox, new Date(2026, 11, 16));
  expect(d).toContain("Rocks: none this week (suggest /pond weekly)");
  expect(d).toContain("- +29 more");
  expect(d.length).toBeLessThan(6000); // about 1.5k tokens
});
