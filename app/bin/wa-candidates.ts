// Lines from the allowed WhatsApp chats that look like a task: a promise you made, an ask to you, or a date.
// No AI: plain patterns. Claude reads only this short list, never whole chats.
// Usage: bun bin/wa-candidates.ts [hours=24] [max=25]
import { Database } from "bun:sqlite";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const hours = Number(process.argv[2] ?? 24), max = Number(process.argv[3] ?? 25);
const dir = join(homedir(), "Library/Caches/wa-mirror");
const file = join(dir, "mirror.sqlite");
if (!existsSync(file)) { console.log("WhatsApp: no mirror yet."); process.exit(0); }
const status = readFileSync(join(dir, "status.txt"), "utf8").split("\n")[0];
const age = (Date.now() - new Date(status.slice(0, 19).replace(" ", "T")).getTime()) / 60000;
if (!status.includes(" ok") || age > 30) console.log(`WhatsApp mirror is stale or failing: ${status}`);

// Your promise ("I'll send", "אשלח"), an ask to you ("can you", "תוכל"), or a time word.
const MINE = /\b(i'?ll|i will|let me|i need to|remind me)\b|(^|\s)(אשלח|אבדוק|אטפל|אסדר|אחזור|אדבר|אתקשר|אזמין|אעביר|אשלם|אכין|אנסה|צריך ל|אני אד|אני א)/i;
const ASK = /\b(can you|could you|please|pls|don'?t forget|need you)\b|(^|\s)(תוכל|תוכלי|תשלח|תבדוק|תזמין|תתקשר|אפשר ש|בבקשה|אל תשכח|תזכיר|צריך ש|מתי אתה|תעדכן)/i;
const WHEN = /\b(tomorrow|tonight|by (sun|mon|tue|wed|thu|fri|sat|tomorrow|next)|next week|deadline|due)\b|(^|\s)(מחר|מחרתיים|עד יום|ביום [א-ו]|שבוע הבא|דדליין|לפני ה|בשעה \d)/;

const db = new Database(file, { readonly: true });
const since = new Date(Date.now() - hours * 3600_000);
const pad = (n: number) => String(n).padStart(2, "0");
const sinceTs = `${since.getFullYear()}-${pad(since.getMonth() + 1)}-${pad(since.getDate())}T${pad(since.getHours())}:${pad(since.getMinutes())}`;
const rows = db.query("SELECT chat, sender, from_me, ts, text FROM messages WHERE ts >= ? ORDER BY ts").all(sinceTs) as
  { chat: string; sender: string; from_me: number; ts: string; text: string }[];

const hits = rows.map(r => {
  const t = r.text.replace(/\s+/g, " ").trim();
  const kind = r.from_me && MINE.test(t) ? "promise" : !r.from_me && ASK.test(t) ? "ask" : WHEN.test(t) ? "date" : "";
  return { ...r, t, kind };
}).filter(r => r.kind && r.t.length >= 8);

const perChat = new Map<string, number>();
for (const r of rows) perChat.set(r.chat, (perChat.get(r.chat) ?? 0) + 1);
console.log(`WhatsApp, last ${hours}h: ${[...perChat].map(([c, n]) => `${c} ${n}`).join(" · ") || "nothing"}. ${hits.length} possible task lines${hits.length > max ? `, newest ${max} shown` : ""}.`);
for (const r of hits.slice(-max)) console.log(`- ${r.ts.slice(5).replace("T", " ")} ${r.chat} · ${r.from_me ? "me" : r.sender} · ${r.kind}: ${r.t.slice(0, 160)}`);
