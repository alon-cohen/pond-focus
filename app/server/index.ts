// Pond server: local only (127.0.0.1). Serves the UI and a small JSON API over the files.
import { watch, existsSync, realpathSync, statSync } from "node:fs";
import { resolve, join, extname } from "node:path";
import { homedir } from "node:os";
import * as D from "./data";
import { buildToday, buildAll, buildGrid, searchTasks } from "./views";

const APP = resolve(import.meta.dir, "..");
const DATA = resolve(process.env.POND_DATA ?? join(APP, "../data"));
const INBOX = resolve(process.env.POND_INBOX ?? join(DATA, "inbox"));
const HOME = realpathSync(homedir());
const OPENABLE = new Set("html htm pdf md txt csv json png jpg jpeg gif svg webp heic mp4 mov m4a mp3 xlsx xls docx doc pptx key numbers pages".split(" "));
const PORT = Number(process.env.POND_PORT ?? 4800);
// POND_NOW pins the clock (demo and tests), e.g. 2026-12-09T11:40
const now = () => (process.env.POND_NOW ? new Date(process.env.POND_NOW) : new Date());

for (const p of [DATA, INBOX]) if (!existsSync(p)) console.warn(`pond: missing ${p}`);

// Live reload: tell open pages when Claude (or anything) changes the files.
const clients = new Set<ReadableStreamDefaultController>();
let timer: ReturnType<typeof setTimeout> | undefined;
const ping = () => { clearTimeout(timer); timer = setTimeout(() => { for (const c of clients) { try { c.enqueue("data: changed\n\n"); } catch { clients.delete(c); } } }, 150); };
for (const p of [DATA, INBOX]) if (existsSync(p)) watch(p, { recursive: true }, (_e, f) => { if (!String(f).endsWith(".usage.log")) ping(); });

const json = (v: unknown, status = 200) => Response.json(v, { status });
const bad = (msg: string, status = 400) => json({ error: msg }, status);
async function body(req: Request): Promise<any> { try { return await req.json(); } catch { return {}; } }

const server = Bun.serve({
  hostname: "127.0.0.1",
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    const p = url.pathname;
    // Answer only to this Mac's own address. Stops DNS rebinding: a website that points its own name at 127.0.0.1.
    if (!new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]).has(req.headers.get("host") ?? "")) return bad("Refused.", 403);
    // Only this page may write: other websites can't post to it from the browser.
    if (req.method !== "GET") {
      const origin = req.headers.get("origin");
      if ((origin && origin !== url.origin) || !req.headers.get("content-type")?.startsWith("application/json")) return bad("Refused.", 403);
    }
    try {
      if (p === "/" || p === "/all" || p === "/inbox" || p === "/areas" || p === "/grid" || p === "/capture") return new Response(Bun.file(join(APP, "ui/index.html")), { headers: { "cache-control": "no-cache" } });
      if (p === "/main.js") return new Response(Bun.file(join(APP, "dist/main.js")), { headers: { "content-type": "text/javascript", "cache-control": "no-cache" } });
      if (p === "/styles.css" || p === "/logo.svg") return new Response(Bun.file(join(APP, "ui", p.slice(1))), { headers: { "cache-control": "no-cache" } });

      if (p === "/api/events") {
        let ctrl: ReadableStreamDefaultController;
        return new Response(new ReadableStream({
          start(c) { ctrl = c; clients.add(c); c.enqueue("retry: 2000\n\n"); },
          cancel() { clients.delete(ctrl); },
        }), { headers: { "content-type": "text/event-stream", "cache-control": "no-cache" } });
      }
      if (p === "/api/today" && req.method === "GET") return json({ ...buildToday(DATA, INBOX, now()), dataDir: DATA });
      if (p === "/api/all" && req.method === "GET") return json(buildAll(DATA, now()));
      if (p === "/api/search" && req.method === "GET") return json(searchTasks(DATA, (url.searchParams.get("q") ?? "").slice(0, 200)));
      if (p === "/api/grid" && req.method === "GET") return json(buildGrid(DATA, now()));
      if (p === "/api/inbox" && req.method === "GET") return json(D.readInbox(INBOX));
      if (p === "/api/inbox" && req.method === "POST") {
        const { text, due } = await body(req);
        if (typeof text !== "string" || !text.trim() || text.length > 4000) return bad("Write something to add.");
        if (due !== undefined && due !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(due)) return bad("Due looks like 2026-12-31.");
        return json({ file: D.addInbox(INBOX, text, now(), due || undefined) });
      }
      const del = p.match(/^\/api\/inbox\/(.+)$/);
      if (del && req.method === "DELETE") {
        const file = decodeURIComponent(del[1]);
        if (file.includes("/") || file.startsWith(".")) return bad("Bad name.");
        D.trashInbox(INBOX, file, now(), process.env.POND_TRASH);
        return json({ ok: true });
      }
      if (p === "/api/areas" && req.method === "GET") return json(D.readAreas(DATA));
      if (p === "/api/areas" && req.method === "PUT") {
        const { areas } = await body(req);
        const ok = Array.isArray(areas) && areas.every((a: any) =>
          /^[a-z][a-z0-9-]{0,20}$/.test(a.id) && typeof a.name === "string" && a.name.trim() && !/[|\n]/.test(a.name + a.emoji)
          && /^#[0-9a-fA-F]{6}$/.test(a.colour) && ["active", "archived"].includes(a.status));
        if (!ok || new Set(areas.map((a: any) => a.id)).size !== areas.length) return bad("Each area needs a unique id, a name and a colour like #2E6FA8.");
        const used = D.areasInUse(DATA, areas.map((a: any) => a.id));
        if (used.length) return bad(`${used.map(u => `${u.id} has ${u.count} task${u.count > 1 ? "s" : ""}`).join(", ")}. Archive it instead, so those tasks keep their home.`, 409);
        D.writeAreas(DATA, areas.map((a: any) => ({ id: a.id, name: a.name.trim(), emoji: (a.emoji || "•").trim(), colour: a.colour, status: a.status })));
        return json({ ok: true });
      }
      // A file:// link in a task. Browsers won't open those from a web page, so the Mac opens it.
      // Only documents and folders inside your home folder; never apps or scripts.
      if (p === "/api/open" && req.method === "POST") {
        const { path } = await body(req);
        if (typeof path !== "string" || !path.startsWith("/")) return bad("Not a file path.");
        let real: string;
        try { real = realpathSync(path); } catch { return bad("That file is not there.", 404); }
        if (!real.startsWith(HOME + "/")) return bad("Pond only opens files inside your home folder.", 403);
        const ext = extname(real).slice(1).toLowerCase();
        if (!statSync(real).isDirectory() && !OPENABLE.has(ext)) return bad(`Pond doesn't open .${ext || "?"} files. Open it from Finder.`, 403);
        Bun.spawn(["/usr/bin/open", real]);
        return json({ ok: true });
      }
      if (p === "/api/usage" && req.method === "POST") { const { screen } = await body(req); D.logUsage(DATA, String(screen), now()); return json({ ok: true }); }

      if (p === "/api/task" && req.method === "POST") {
        const { title, area, due } = await body(req);
        if (typeof title !== "string" || !title.trim() || title.length > 200 || /\n/.test(title)) return bad("Give the task a one-line title.");
        if (!D.readAreas(DATA).some(a => a.id === area)) return bad("Pick an area.");
        if (due !== undefined && due !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(due)) return bad("Due looks like 2026-12-31.");
        return json(D.readTask(DATA, D.createTask(DATA, title, area, D.iso(now()), due || undefined)));
      }
      const rk = p.match(/^\/api\/rock\/(R\d+)\/done$/);
      if (rk && req.method === "POST") {
        const { done } = await body(req);
        return D.setRockDone(DATA, D.isoWeek(now()), rk[1], !!done) ? json({ ok: true }) : bad("No such Rock this week.", 404);
      }
      const m = p.match(/^\/api\/task\/([^/]+)(\/done|\/note|\/frog|\/move)?$/);
      if (m) {
        const id = m[1];
        if (!D.taskIdOk(id) || !D.readTask(DATA, id)) return bad("No such task.", 404);
        if (!m[2] && req.method === "GET") return json(D.readTask(DATA, id));
        if (!m[2] && req.method === "PATCH") {
          const e = await body(req);
          const date = (v: any) => v === undefined || v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v);
          const line = (v: any, max: number) => v === undefined || (typeof v === "string" && v.length <= max && !/[\n]/.test(v));
          if (!line(e.title, 200) || e.title === "" || !date(e.due) || !line(e.rock, 10) || !line(e.waitingWho, 60) || !date(e.waitingBy))
            return bad("Check the fields: one-line title, dates like 2026-12-31.");
          if (e.area !== undefined && !D.readAreas(DATA).some(a => a.id === e.area)) return bad("Unknown area.");
          if (e.rock && !/^R\d+$/.test(e.rock)) return bad("Rock looks like R1.");
          const waiting = e.waitingWho === undefined ? undefined : e.waitingWho.trim() ? [e.waitingWho.trim(), e.waitingBy].filter(Boolean).join(", ") : "";
          D.editTask(DATA, id, { title: e.title, area: e.area, rock: e.rock, due: e.due, waiting }, D.iso(now()));
          return json(D.readTask(DATA, id));
        }
        if (m[2] === "/frog" && req.method === "POST") {
          const { on } = await body(req);
          try { D.setFrog(DATA, id, !!on, D.iso(now())); } catch (e) { return bad((e as Error).message, 409); }
          return json({ ok: true });
        }
        if (m[2] === "/move" && req.method === "POST") {
          const { area, before } = await body(req);
          if (!D.readAreas(DATA).some(a => a.id === area)) return bad("Unknown area.");
          if (before != null && (!D.taskIdOk(before) || !D.readTask(DATA, before))) return bad("No such task.");
          D.moveTask(DATA, id, area, before ?? null, D.iso(now())); return json({ ok: true });
        }
        if (m[2] === "/done" && req.method === "POST") { const { done } = await body(req); D.setDone(DATA, id, !!done, D.iso(now())); return json(D.readTask(DATA, id)); }
        if (m[2] === "/note" && req.method === "POST") {
          const { text } = await body(req);
          if (typeof text !== "string" || !text.trim() || text.length > 2000) return bad("Write a note first.");
          D.addNote(DATA, id, text, D.iso(now())); return json(D.readTask(DATA, id));
        }
      }
      return bad("Not found.", 404);
    } catch (e) {
      console.error(e);
      return bad(`Something went wrong reading or writing the files: ${(e as Error).message}`, 500);
    }
  },
});
console.log(`Pond on http://${server.hostname}:${server.port}  data=${DATA}  inbox=${INBOX}`);
