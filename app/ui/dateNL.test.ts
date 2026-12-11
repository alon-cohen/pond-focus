import { test, expect } from "bun:test";
import { findDate, stripDate } from "./dateNL";
const NOW = new Date(2026, 11, 9, 21, 0); // Wed 9 Dec 2026
const due = (s: string, ign: string[] = []) => findDate(s, new Set(ign), NOW)?.due;

test("Todoist-style words", () => {
  expect(due("call Dana tod")).toBe("2026-12-09");
  expect(due("call Dana tom")).toBe("2026-12-10");
  expect(due("pay rent next week")).toBe("2026-12-13");
  expect(due("send it sun")).toBe("2026-12-13");
  expect(due("in 3 days")).toBe("2026-12-12");
  expect(due("renew 25 december")).toBe("2026-12-25");
  expect(due("renew dec 25")).toBe("2026-12-25");
  expect(due("Pick: 3 names #shortlist")).toBeUndefined();
  expect(due("I may call")).toBeUndefined();
});

test("last date wins, a dismissed phrase is skipped", () => {
  const s = "test task tom or next week but in january we should";
  expect(due(s)).toBe("2027-01-01");
  expect(due(s, [`${s.indexOf("january")}:january`])).toBe("2026-12-13");
});

test("strip the phrase and its connector", () => {
  const s = "Call the vet by tomorrow";
  expect(stripDate(s, findDate(s, new Set(), NOW))).toBe("Call the vet");
  const t = "pay rent next week please";
  expect(stripDate(t, findDate(t, new Set(), NOW))).toBe("pay rent please");
});

test("a dismissed word only stays dismissed at its place", () => {
  const { shiftIgnored, ignoreKey } = require("./dateNL");
  const a = "signed tod";
  let ign = new Set<string>([ignoreKey(findDate(a, new Set(), NOW)!)]);
  expect(findDate(a, ign, NOW)).toBeNull();
  const b = a + " or tod";
  ign = shiftIgnored(ign, a, b);
  expect(findDate(b, ign, NOW)?.index).toBe(14);           // the new "tod" counts
  const c = "Rental " + b;                                    // typing before it moves the dismissal along
  ign = shiftIgnored(ign, b, c);
  expect(findDate(c, ign, NOW)?.index).toBe(21);
  const d = "signed today";                                   // editing the dismissed word itself un-dismisses it
  expect(findDate(d, shiftIgnored(new Set(["7:tod"]), "signed tod", d), NOW)?.text).toBe("today");
});
