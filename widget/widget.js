// Pond Now: what to do now (today's frogs from Pond) and what's next on the clock. Reads Google Drive, never writes.
const FULL = { maxWidth: "infinity", maxHeight: "infinity" }, LEFT = { maxWidth: "infinity", frameAlign: "leading" }, P = { privacy: true };
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const partsOf = day => { const d = new Date(day * DAY); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, n: d.getUTCDate(), weekday: d.getUTCDay() }; };
const two = n => String(n).padStart(2, "0");
const isoAt = day => { const p = partsOf(day); return p.year + "-" + two(p.month) + "-" + two(p.n); };
const isoOf = ctx => isoAt(dayOf(ctx.now, ctx.timeZone));
const minuteOf = ctx => { const p = {}; for (const { type, value } of formatOf("en-GB", { timeZone: ctx.timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ctx.now))) p[type] = +value; return (p.hour % 24) * 60 + p.minute; };
const hhmm = m => two(Math.floor(m / 60)) + ":" + two(m % 60);

// ── Setup. Claude fills these in when it installs the widget (docs/widget.md) ──
// The Drive folder IDs of Pond's data/days, data/weeks and data/tasks
const DAYS = "YOUR_DAYS_FOLDER_ID", WEEKS = "YOUR_WEEKS_FOLDER_ID", TASKS = "YOUR_TASKS_FOLDER_ID";
// First day of your 5-day work week: 0 = Sunday, 1 = Monday
const WEEK_START = 0;
// When your day's plan is usually ready (minutes after midnight): 9 * 60 = 09:00
const PLAN_AT = 9 * 60;
// What a tap on an event or the date opens: "google" (Google Calendar) or "none" (the Claude app)
const CALENDAR = "google";
// ── End of setup ──
const EVERY = 30, MAX_FROGS = 5, MAX_CALLS = 8;
const weekStartOf = day => day - ((partsOf(day).weekday - WEEK_START + 7) % 7);
const calLink = (url, node) => CALENDAR === "google" ? Link(url, node) : node;
// No links: a tap anywhere opens the widget in the Claude app. A link straight to a new chat with a prompt is not possible (the harness refuses claude.ai)
// Pond's own colors (app/ui/styles.css, design/pond-logo.svg, data/areas.md)
const GROUND = { light: "#EFF1E8", dark: "#18282A" }, INK = { light: "#17302A", dark: "#E6EFEB" }, SEC = { light: "#5C7068", dark: "#A3B7B0" };
const PADC = { light: "#2F7D57", dark: "#5BB886" }, SOFT = { light: "#DDEBDD", dark: "#24433A" }, NOTYET = { light: "#D7DDD2", dark: "#2C3E3A" };
const OLIVE = "#4C7A45", OLIVE_S = "#3D6638", PETAL_S = "#245F43", CORE = "#F2C14E";
const MEET = { light: "#2E6FA8", dark: "#5B9BD5" }, WARN = { light: "#B4532A", dark: "#E08A5F" }, WARN_BG = { light: "#F6E3D8", dark: "#3A2620" }, WARN_TX = { light: "#7A3A1E", dark: "#E08A5F" };
// Pond's shapes, from its 100x100 viewBox
const PAD = [["M", 0.5, 0.5], ["Q", 0.64, 0.332, 0.6971, 0.1291], ["A", 0.5, 0.5, 0.42, -62, 274], ["Q", 0.5, 0.318, 0.5, 0.5], ["Z"]];
const PETAL = [["M", 0.5, 0.24], ["C", 0.57, 0.34, 0.57, 0.43, 0.5, 0.5], ["C", 0.43, 0.43, 0.43, 0.34, 0.5, 0.24], ["Z"]];

const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: INK, lineLimit: 1, ...o });
const safe = u => (typeof u === "string" && /^https:\/\/drive\.google\.com\/[^\s\\]*$/.test(u) ? u : "");
const clean = s => String(s ?? "").replace(/\\(.)/g, "$1").replace(/[ \t]+$/gm, "");
// Drive leaves an empty list out: {} is "nothing there". Another shape throws.
const filesOf = r => { const d = r.data; if (!d || typeof d !== "object") throw new Error("search_files gave another shape");
  if (d.files === undefined) return []; if (!Array.isArray(d.files)) throw new Error("search_files gave another shape"); return d.files.filter(f => f && f.id && typeof f.title === "string"); };
const bodyOf = r => { const d = r.data; if (!d || typeof d.fileContent !== "string") throw new Error("read_file_content gave another shape"); return { text: clean(d.fileContent), url: safe(d.viewUrl) }; };
const section = (text, name) => text.split(/\n(?=#{1,3} )/).find(x => new RegExp("^#{1,3} " + name + "\\b", "i").test(x.trim())) || "";
const field = (text, key) => ((text.match(new RegExp("^" + key + ":[ \\t]*(.*)$", "m")) || [])[1] || "").trim();
const idsIn = text => [...new Set(text.match(/T-\d{4}-\d{3,5}/g) || [])];
const weekKey = title => { const m = title.match(/^(\d{4})-W(\d{1,2})\.md$/); return m ? +m[1] * 100 + +m[2] : 0; };
const stateOf = x => x.state || (x.done ? "done" : "open");
// "07:30-08:00 meeting 🎾 Tennis": strip a leading emoji (also as the connector's mangled bytes)
const eventsOf = text => { const out = [];
  for (const m of section(text, "Calendar").matchAll(/^\s*(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})\s+(meeting|task|focus)\s+(.+)$/gim)) {
    // An event's own Google Calendar link, if Pond writes one on the line (its htmlLink), opens that exact event
    const url = (m[6].match(/https:\/\/(?:www\.google\.com\/calendar|calendar\.google\.com\/calendar)\/[^\s)\]>]+/) || [""])[0];
    const title = m[6].replace(url, "").replace(/\[([^\]]*)\]\(\s*\)/g, "$1").replace(/[<(]\s*[>)]/g, "")
      .replace(/^(?:ð[\u0080-ÿ]{2,3}|[^\p{L}\p{N}(["'])+/u, "").trim().slice(0, 80);
    if (title) out.push({ s: +m[1] * 60 + +m[2], e: Math.max(+m[3] * 60 + +m[4], +m[1] * 60 + +m[2] + 1), k: m[5].toLowerCase(), t: title, u: url.slice(0, 400) }); }
  return out.sort((a, b) => a.s - b.s).slice(0, 16); };
// A promise that may slip today: only the day file's "## Waiting" section, lines "- who · what · today". No section, no line (the Brief is prose, never parsed)
const waitingOf = text => { const sec = section(text, "Waiting");
  for (const l of sec.split("\n").slice(1)) { const [who, what, when] = l.replace(/^\s*[-*]\s*/, "").split(/\s+·\s+/).map(x => x.trim());
    if (!who || !what) continue;
    let short = ""; for (const w of what.split(/\s+/)) { if ((short + " " + w).trim().length > 22) break; short = (short + " " + w).trim(); }
    return who.slice(0, 20) + " · " + (short || what.slice(0, 22)) + " · " + (when || "today").slice(0, 12); }
  return ""; };
const shortRock = text => text.split(/[:,(]/)[0].trim().split(/\s+/).slice(0, 3).join(" ");
const andList = a => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1];
const doLink = () => "";

widget = {
  layout: 2,
  initialState: { day: "", planned: false, frogs: [], rocks: [], week: 0, at: 0, files: {}, weekId: "", weekMod: "", missing: false, ids: [], dayMod: "", dayUrl: "", mods: {}, events: [], waiting: "", hist: {}, pick: "" },
  actions: {
    // Tapping the main frog shows the next frog in its place: the open ones, then the done ones. It changes only the widget's view, never Drive
    async next(ctx) { const s = ctx.state; if (s.day !== isoOf(ctx)) return;
      const live = (s.frogs || []).filter(x => stateOf(x) !== "dropped"), all = [...live.filter(x => stateOf(x) === "open"), ...live.filter(x => stateOf(x) === "done")]; if (all.length < 2) return;
      const i = all.findIndex(x => x.id === s.pick); s.pick = all[(Math.max(i, 0) + 1) % all.length].id; },
    // Tapping the Pond header loads again from Drive (only what changed is read)
    async refresh(ctx) { await widget.load(ctx); },
  },
  leftOut: { small: ["refresh", "next"] },
  refreshMinutes: EVERY,
  async load(ctx) {
    const s = ctx.state, iso = isoOf(ctx), today = dayOf(ctx.now, ctx.timeZone), sun = weekStartOf(today); let calls = 0;
    const call = (tool, input) => { calls++; return connector.call(tool, input); }, readFile = id => call("read_file_content", { fileId: id }).then(bodyOf);
    const week = [0, 1, 2, 3, 4].map(k => isoAt(sun + k)), titles = [...new Set([...week, iso])].map(d => "title = '" + d + ".md'").join(" or ");
    // 1: today's day file, this week's day files and the week files, with their modifiedTime
    const found = filesOf(await call("search_files", { query: "(parentId = '" + DAYS + "' and (" + titles + ")) or (parentId = '" + WEEKS + "' and title contains '-W')", excludeContentSnippets: true, orderBy: "modifiedTime desc", pageSize: 100 }));
    const weekFile = found.filter(f => weekKey(f.title)).sort((a, b) => weekKey(b.title) - weekKey(a.title))[0];
    // Pond always has a week file: none means the folders moved (a new clone has new folder ids)
    s.missing = !weekFile;
    if (s.missing) { s.day = iso; s.frogs = []; s.ids = []; s.events = []; s.waiting = ""; s.at = ctx.now; return; }
    if (s.day !== iso) { s.frogs = []; s.ids = []; s.events = []; s.waiting = ""; s.dayMod = ""; s.dayUrl = ""; s.doneList = []; }
    const dayFile = found.find(f => f.title === iso + ".md");
    // 2: the day file, only when it changed
    if (!dayFile) { s.ids = []; s.events = []; s.waiting = ""; s.dayMod = ""; s.dayUrl = ""; s.doneList = []; }
    else if (dayFile.modifiedTime !== s.dayMod || !s.dayMod) { const day = await readFile(dayFile.id);
      s.ids = idsIn(section(day.text, "Frogs")).slice(0, MAX_FROGS); s.doneList = idsIn(section(day.text, "Done"));
      s.events = eventsOf(day.text); s.waiting = waitingOf(day.text).slice(0, 80); s.dayMod = dayFile.modifiedTime || "x"; s.dayUrl = day.url; }
    const ids = s.ids || [], doneList = new Set(s.doneList || []), before = new Map((s.frogs || []).map(x => [x.id, x]));
    // 3: the frogs' task files with their modifiedTime; 4: read only those that changed
    const files = { ...(s.files || {}) }, mods = {};
    let tf = [];
    if (ids.length) tf = filesOf(await call("search_files", { query: "parentId = '" + TASKS + "' and (" + ids.map(id => "title = '" + id + ".md'").join(" or ") + ")", excludeContentSnippets: true, pageSize: 10 }));
    for (const f of tf) if (/^T-\d{4}-\d{3,5}\.md$/.test(f.title)) files[f.title.slice(0, -3)] = f.id;
    const modOf = id => (tf.find(f => f.id === files[id]) || {}).modifiedTime || "";
    const stale = ids.filter(id => files[id] && (!before.has(id) || (s.mods || {})[files[id]] !== modOf(id))), toRead = stale.slice(0, MAX_CALLS - calls);
    const reads = await Promise.all(toRead.map(id => readFile(files[id]).catch(e => { if (/shape/.test(e.message)) throw e; return null; })));
    s.frogs = ids.map(id => { const k = toRead.indexOf(id), b = k >= 0 ? reads[k] : null, old = before.get(id);
      if (!b) { if (old && files[id]) mods[files[id]] = (s.mods || {})[files[id]] || "";
        return old ? { ...old, state: old.status ? old.state : doneList.has(id) ? "done" : stateOf(old) } : { id, title: id, rock: "", area: "", open: "", state: doneList.has(id) ? "done" : "open" }; }
      mods[files[id]] = modOf(id);
      const txt = b.text, status = field(txt, "status").toLowerCase();
      // status decides; done: and the day's Done list count only when there is no status
      const state = /^drop/.test(status) ? "dropped" : /^(done|closed|complete)/.test(status) ? "done" : status ? "open" : doneList.has(id) || /\d/.test(field(txt, "done")) ? "done" : "open";
      return { id, title: (field(txt, "title") || id).slice(0, 160), rock: (field(txt, "rock").match(/R\d+/) || [""])[0], area: field(txt, "area").toLowerCase().slice(0, 20), open: b.url, state, status: !!status }; });
    s.mods = mods; s.files = Object.fromEntries(Object.keys(files).sort().slice(-40).map(k => [k, files[k]]));
    // 5: the week file, only when it changed and calls are left
    if ((weekFile.id !== s.weekId || weekFile.modifiedTime !== s.weekMod || !(s.rocks || []).length) && calls < MAX_CALLS) { const wk = await readFile(weekFile.id), rocks = [];
      for (const m of section(wk.text, "Rocks").matchAll(/^\s*[-*]\s*(\[[xX]\]\s*)?(R\d+)\s*(?:\[([^\]]*)\])?\s*(.+)$/gm)) rocks.push({ id: m[2], done: !!m[1], area: (m[3] || "").trim().toLowerCase().slice(0, 20), text: m[4].trim().slice(0, 160) });
      s.rocks = rocks.slice(0, 6); s.weekId = weekFile.id; s.weekMod = weekFile.modifiedTime || ""; s.week = weekKey(weekFile.title) % 100; }
    // Week row: today from its frogs; earlier days of this week from their day files, when calls are left
    const hist = {}; for (const [d, v] of Object.entries(s.hist || {})) if (d >= isoAt(sun - 7)) hist[d] = v;
    const live = s.frogs.filter(x => x.state !== "dropped");
    if (dayFile && live.length) hist[iso] = { d: live.some(x => x.state === "done") ? 1 : 0, r: live.filter(x => x.state === "done" && x.rock).map(x => x.rock), a: live.filter(x => x.rock).map(x => x.rock) };
    // A bloom stays. A grey day is checked again once a day: a frog can be marked done after the widget last looked
    for (const d of week) { const h = hist[d]; if (d >= iso || (h && (h.d || h.c === iso))) continue; const f = found.find(x => x.title === d + ".md");
      if (!f) { hist[d] = { d: 0, r: [], a: [], c: iso }; continue; }
      if (calls >= MAX_CALLS - 1) break;
      const b = await readFile(f.id), fr = idsIn(section(b.text, "Frogs")), dn = new Set(idsIn(section(b.text, "Done")));
      let had = fr.some(id => dn.has(id));
      // Pond often marks a frog done only in its task file ("done: <date>"), not in the day's Done list
      if (!had && fr.length) had = filesOf(await call("search_files", { query: "parentId = '" + TASKS + "' and fullText contains '\"done: " + d + "\"' and (" + fr.map(id => "title = '" + id + ".md'").join(" or ") + ")", excludeContentSnippets: true, pageSize: 10 })).length > 0;
      hist[d] = { d: had ? 1 : 0, r: (h && h.r) || [], a: (h && h.a) || [], c: iso }; }
    s.hist = hist; s.day = iso; s.planned = !!dayFile; s.at = ctx.now;
  },
  // A new day at midnight, the plan at 09:05, and the clock column moving on as each event ends
  timeline(ctx) { const now = minuteOf(ctx), base = Math.floor(ctx.now / 60000) * 60000, at = m => base + (m - now) * 60000 + 1000, out = new Set();
    for (const d of [0, 1, 2]) { if (d) out.add(at(d * 1440)); if (d * 1440 + PLAN_AT + 5 > now) out.add(at(d * 1440 + PLAN_AT + 5)); }
    if (ctx.state.day === isoOf(ctx)) for (const e of ctx.state.events || []) if (e.e > now) out.add(at(e.e));
    return [...out].sort((a, b) => a - b).slice(0, 20).map(a => ({ at: a, state: {} })); },
  render(ctx) {
    // Medium is the product. Large shows exactly Medium's content, bigger (K). Small pages through what Medium shows
    const f = ctx.family, s = ctx.state, small = f === "small", K = 1;   // Large keeps Medium's sizes: the width is the same, so larger type would cut the titles
    const T = (str, font, weight, o = {}) => t(str, Math.round(font * K), weight, o), Z = d => Math.round(d * K);
    const iso = isoOf(ctx), today = dayOf(ctx.now, ctx.timeZone), wd = partsOf(today).weekday, now = minuteOf(ctx), fresh = s.day === iso && !s.missing;
    const frogs = (fresh ? s.frogs || [] : []).map((x, i) => ({ ...x, n: i + 1, st: stateOf(x) })).filter(x => x.st !== "dropped");
    const open = frogs.filter(x => x.st === "open"), done = frogs.length - open.length, rocks = s.missing ? [] : s.rocks || [];
    const events = (fresh ? s.events || [] : []).filter(e => e.e > now), allEv = fresh ? s.events || [] : [];
    const sun = weekStartOf(today), weekDays = [0, 1, 2, 3, 4].map(k => isoAt(sun + k)), hist = s.hist || {};
    const dayDone = d => d === iso ? done > 0 : !!(hist[d] && hist[d].d);
    const movedWeek = new Set(weekDays.flatMap(d => d === iso ? frogs.filter(x => x.st === "done" && x.rock).map(x => x.rock) : (hist[d] || {}).r || []));
    const touched = new Set([...weekDays.flatMap(d => (hist[d] || {}).a || []), ...frogs.map(x => x.rock).filter(Boolean)]);
    // Pond's pads: open = soft pad with a dashed green rim and its number; done = green pad with a white bloom
    const bloom = d => ZStack({ width: d, height: d }, [0, 1, 2, 3, 4, 5].map(k => Path({ d: PETAL, fill: "#FFFFFF", width: d, height: d, rotation: k * 60 })),
      d >= 20 ? [0, 1, 2, 3, 4, 5].map(k => Path({ d: PETAL, stroke: PETAL_S, lineWidth: Math.max(0.6, d / 45), width: d, height: d, rotation: k * 60 })) : null,
      Circle({ fill: CORE, width: d * 0.14, height: d * 0.14 }));
    // The pad's notch runs to its center, so the frog's number stands beside the pad, not on it
    const pad = (x, d) => x.st === "done"
      ? ZStack({ width: d, height: d, label: "Done", id: "pad" + x.id + "done", transition: "scale", animation: { curve: "bouncy", duration: 0.6 } }, Path({ d: PAD, fill: PADC, width: d, height: d }), bloom(d))
      : ZStack({ width: d, height: d, label: "Open", id: "pad" + x.id + "open", transition: "scale" }, Path({ d: PAD, fill: SOFT, width: d, height: d }), Path({ d: PAD, stroke: PADC, lineWidth: d >= 20 ? 1.5 : 1, dash: d >= 20 ? [3, 2.5] : [2, 1.5], width: d, height: d }));
    const num = (x, font) => Text(String(x.n), { font: Math.round(font * K), weight: "bold", color: PADC, fixedSize: true });
    const greyPad = d => Path({ d: PAD, fill: NOTYET, width: d, height: d });
    const dayPad = (d, sz) => ZStack({ width: sz, height: sz, label: dayDone(d) ? "Had a frog" : "Not yet" }, dayDone(d) ? [Path({ d: PAD, fill: PADC, width: sz, height: sz }), bloom(sz)] : greyPad(sz));
    // Header: the Pond logo, a pad per frog in Pond's order, the tally. It opens today's day file
    const logo = () => Path({ d: PAD, fill: OLIVE, width: Z(13), height: Z(13) });
    // The Pond header is the refresh button: the whole row, 32 pt tall
    // The Pond logo pad, a pad per frog, the tally ("Pond · 1 of 3")
    const tally = sz => Button({ action: "refresh", style: "plain" }, HStack({ spacing: 4, height: 32, ...LEFT }, logo(),
      HStack({ spacing: 3 }, frogs.map(x => pad(x, Z(sz)))), Spacer({ minLength: 4 }), T("Pond · " + done + " of " + frogs.length, 11, "semibold", { color: SEC, fixedSize: true, contentTransition: "numericText" })));
    // The frog's number leads its meta line ("2 · R4 Q1 plan"), so the title keeps its width
    const metaOf = x => x.n + " · " + (x.st === "done" ? "Done" : x.rock ? x.rock + (rocks.find(r => r.id === x.rock) ? " " + shortRock(rocks.find(r => r.id === x.rock).text) : "") : x.area || "Frog");
    const tap = (x, node) => doLink(x) ? Link(doLink(x), node) : node;
    // The main frog is a button when more frogs are open: a tap brings up the next one. Fixed height, so nothing moves
    const hero = x => { const body = HStack({ align: "top", spacing: 8, height: Z(49), ...LEFT, frameAlign: "topLeading" }, pad(x, Z(26)),
      VStack({ align: "leading", spacing: 2, ...LEFT }, T(x.title, 14, "semibold", { ...P, lineLimit: 2, lineGap: 0, textAlign: "leading", color: x.st === "done" ? SEC : INK, ...LEFT }),
        T(metaOf(x), 11, "regular", { ...P, color: SEC, minScale: 0.7, ...LEFT })));
      return frogs.length > 1 ? Button({ action: "next", style: "plain" }, body) : body; };
    // 1-line frogs are too low for a tap target of their own; the hero row takes the tap
    const line = (x, extra) => HStack({ spacing: 6, ...LEFT }, pad(x, Z(16)), T(x.n + " " + x.title, 12, "regular", { ...P, color: x.st === "done" ? SEC : INK, ...LEFT }),
      extra ? T("+" + extra, 11, "semibold", { color: SEC, fixedSize: true }) : null);
    const waitLine = () => s.waiting && fresh ? T(s.waiting, 11, "semibold", { ...P, minScale: 0.75, color: WARN_TX, background: WARN_BG, cornerRadius: 4, padding: { horizontal: 6, vertical: 2 } }) : null;
    // The other open frogs: 1 line, with "+N" when more wait (the hero's tap brings each up)
    const others = (rest, slots) => !slots || !rest.length ? [] : [line(rest[0], rest.length - 1)];
    // Clock column: a bar by kind, bold start, title; a clash turns the bar warn
    const clashOf = ev => allEv.find(o => o !== ev && (o.k === "meeting" || o.k === "task") && o.s < ev.e && ev.s < o.e);
    // With CALENDAR "google", an event opens Google Calendar: the event itself when Pond gave its link, else today's day view
    const p = partsOf(today), dayView = "https://calendar.google.com/calendar/r/day/" + p.year + "/" + p.month + "/" + p.n;
    const evRow = ev => { const c = clashOf(ev), bar = c ? WARN : ev.k === "meeting" ? MEET : ev.k === "task" ? OLIVE : PADC;
      return calLink(ev.u || dayView, HStack({ spacing: 6, height: Z(32), ...LEFT }, RoundedRectangle({ fill: bar, width: 3, height: Z(32), cornerRadius: 1.5 }),
        VStack({ align: "leading", spacing: 0, ...LEFT }, T((ev.s <= now ? "Now" : hhmm(ev.s)) + (c ? " · clashes" : ""), 12, "bold", { monospacedDigit: true, color: c ? WARN_TX : INK, ...LEFT }),
          T(ev.t, 12, "regular", { ...P, ...LEFT })))); };
    const label = w => T(w, 11, "semibold", { color: SEC, ...LEFT });
    const weekRow = sz => HStack({ spacing: Z(6) }, weekDays.map((d, i) => VStack({ spacing: 2 }, dayPad(d, Z(sz)), Text("SMTWTFS"[(WEEK_START + i) % 7], { font: Math.round(11 * K), color: SEC }))));
    const daysHad = weekDays.filter(dayDone).length, rocksMoved = rocks.filter(r => r.done).length;
    const quiet = (a, b) => VStack({ align: "leading", spacing: 4, ...FULL, frameAlign: "leading" }, T(a, 14, "semibold", { lineLimit: 2, ...LEFT }), b ? T(b, 12, "regular", { color: SEC, lineLimit: 2, ...LEFT }) : null);
    const root = { containerBackground: { linear: [GROUND, GROUND] }, tint: PADC, color: INK, design: "rounded", lineGap: 3, padding: 4, ...FULL };
    const cols = (left, right) => HStack({ ...root, align: "top", spacing: 12 }, VStack({ align: "leading", spacing: Z(2), width: Math.round((ctx.width - 52) * 0.58), maxHeight: "infinity", frameAlign: "topLeading" }, left), right);
    // Which state, and exactly what Medium shows in it (Small pages through the same)
    const mode = s.missing ? "missing" : !s.at ? (ctx.loadError ? "failed" : "opening") : !frogs.length ? (today - sun >= 5 ? "week" : "morning") : !open.length ? "clear" : "frogs";
    const firstFree = rocks.find(r => !r.done && !touched.has(r.id)), served = [...new Set(frogs.map(x => x.rock).filter(Boolean))];
    const morningMsg = now < PLAN_AT ? "Morning. Pond plans at " + hhmm(PLAN_AT) + "." : "Pond hasn't planned today yet.";
    // With the amber waiting line there is room only for "+N more" under the hero
    // The hero is the picked frog (a tap goes through open ones, then done ones), else the first open one
    const lead = frogs.find(x => x.id === s.pick) || open[0], rest = open.filter(x => x !== lead), slots = mode === "frogs" && s.waiting && fresh ? 0 : 1, shownOthers = rest.slice(0, slots);
    const big = f === "large" || f === "extraLarge";
    const shownEvents = mode === "clear" ? events.slice(0, 1) : events.slice(0, 2);
    // Today's date leads the clock column in every state, and opens Google Calendar on today, also when the day is done or empty
    const dateOf = o => formatOf("en-GB", { timeZone: "UTC", ...o }).format(new Date(today * DAY));
    const dateLine = calLink(dayView, HStack({ spacing: 5, height: 32, ...LEFT }, Icon("calendar-blank", { font: 14, color: PADC, label: CALENDAR === "google" ? "Open Google Calendar" : "Today" }),
      T(dateOf({ weekday: "short", day: "numeric", month: "short" }), 14, "bold", { ...LEFT })));
    const clock = fallback => VStack({ align: "leading", spacing: Z(6), ...FULL, frameAlign: "topLeading" }, dateLine, shownEvents.length ? shownEvents.map(evRow) : fallback);
    const clearLine = done + " of " + frogs.length + " done" + (served.length ? " · " + andList(served) + " moved" : "");
    const freeRock = firstFree ? VStack({ align: "leading", spacing: 2, ...LEFT }, label("No frog this week yet"), T(firstFree.id + " " + shortRock(firstFree.text), 12, "regular", { ...P, lineLimit: 2, ...LEFT })) : null;
    const status = mode === "missing" ? "Pond folders not found" : mode === "failed" ? "Pond not loaded" : "Opening Pond";
    const statusNote = mode === "failed" ? "Try again soon" : mode === "missing" ? "Days and weeks folders moved?" : null;
    if (small) {
      if (mode === "missing" || mode === "opening" || mode === "failed") return VStack({ ...root, align: "leading" }, quiet(status, statusNote));
      // Small is the only size that pages: page 1, then each other frog and each event that Medium shows
      const h = ctx.height - 68;
      // Small's main frog: a tap brings up the next open frog, as in Medium. The meta is the rock id or area alone, to fit
      const frogPage = (x, top) => (VStack({ align: "leading", spacing: 4, height: h, ...LEFT, frameAlign: "topLeading" }, top,
        HStack({ spacing: 6, padding: { trailing: 4 } }, pad(x, 22), num(x, 11), T(x.rock || x.area || "Frog " + x.n, 11, "regular", { ...P, color: SEC, minScale: 0.7, ...LEFT })),
        T(x.title, 14, "semibold", { ...P, lineLimit: 3, lineGap: 0, textAlign: "leading", ...LEFT })));
      const evPage = ev => { const c = clashOf(ev), bar = c ? WARN : ev.k === "meeting" ? MEET : ev.k === "task" ? OLIVE : PADC;
        return HStack({ align: "top", spacing: 8, height: h, ...LEFT }, RoundedRectangle({ fill: bar, width: 3, height: h - 12, cornerRadius: 1.5 }),
          VStack({ align: "leading", spacing: 2, ...LEFT }, T((ev.s <= now ? "Now · " : "Next · ") + hhmm(ev.s), 14, "bold", { monospacedDigit: true }), T(ev.t, 12, "regular", { ...P, lineLimit: 2, ...LEFT }),
            c ? T("clashes", 11, "semibold", { color: WARN_TX, ...LEFT }) : null)); };
      const page = (...kids) => VStack({ align: "leading", spacing: 4, height: h, ...LEFT, frameAlign: "topLeading" }, kids);
      const first = mode === "frogs" ? frogPage(lead, HStack({ spacing: 3 }, frogs.map(x => pad(x, 10))))
        : mode === "clear" ? page(HStack({ spacing: 6 }, frogs.map(x => pad(x, frogs.length > 3 ? 20 : 28))), T("Pond is clear", 17, "semibold"), T(clearLine, 11, "regular", { color: SEC, lineLimit: 2, ...LEFT }))
        : mode === "week" ? page(weekRow(16), T(daysHad + " of 5 days had a frog", 12, "regular", { lineLimit: 2, ...LEFT }), T(rocksMoved + " of " + rocks.length + " Rocks done", 11, "regular", { color: SEC, ...LEFT }))
        : page(HStack({ spacing: 4 }, [0, 1, 2].map(() => greyPad(14))), T(morningMsg, 13, "semibold", { lineLimit: 2, ...LEFT }));
      // The other pages hold exactly what Medium shows, at Medium's 1 line a title
      // Small has no hero tap: one page holds every other frog of today, open then done
      const otherAll = mode === "frogs" ? [...rest, ...frogs.filter(x => x.st === "done")] : [];
      const rest2 = [...otherAll.map(x => page(HStack({ spacing: 6 }, pad(x, 16), label(x.n + " · " + (x.st === "done" ? "Done" : "Open"))),
        T(x.title, 13, "semibold", { ...P, lineLimit: 4, lineGap: 0, color: x.st === "done" ? SEC : INK, ...LEFT }))), mode === "morning" && freeRock ? page(freeRock) : null,
        ...shownEvents.map(ev => page(label("Next"), evRow(ev)))].filter(Boolean);
      // Small's header is today's date ("Sat 19"), and opens Google Calendar on today
      const head = dateOf({ weekday: "short", day: "numeric" });
      return VStack({ ...root, padding: 0 }, List({ id: "pond", spacing: 0, padding: { leading: 4 } },
        Header({ height: 32 }, calLink(dayView, Text(head, { font: 14, weight: "bold", color: INK, lineLimit: 1, minScale: 0.8, maxWidth: "infinity", height: 32, frameAlign: "leading" }))),
        [first, ...rest2]));
    }
    if (mode === "missing" || mode === "opening" || mode === "failed") return cols(quiet(status, statusNote), clock([]));
    let left, right;
    if (mode === "frogs") {
      const w = waitLine();
      left = [tally(12), hero(lead), others(rest, slots), w];
      right = clock([T("Nothing else today", 12, "regular", { color: SEC })]);
    } else if (mode === "clear") {
      const bsz = Math.min(Z(34), Math.floor((Math.round((ctx.width - 52) * 0.58) - (frogs.length - 1) * 6) / frogs.length));
      left = [HStack({ spacing: 6 }, frogs.map(x => pad(x, bsz))), T("Pond is clear", 17, "semibold"), T(clearLine, 11, "regular", { color: SEC, lineLimit: 2, ...LEFT })];
      right = VStack({ align: "leading", spacing: Z(6), ...FULL, frameAlign: "topLeading" }, dateLine, big ? null : weekRow(16), shownEvents.length ? shownEvents.map(evRow) : null);
    } else if (mode === "morning") {
      left = [HStack({ spacing: 4 }, [0, 1, 2].map(() => greyPad(Z(16)))), T(morningMsg, 14, "semibold", { lineLimit: 2, ...LEFT }), freeRock];
      right = clock(big ? [] : [label("This week"), weekRow(16), T(rocksMoved + " of " + rocks.length + " Rocks done", 11, "regular", { color: SEC, ...LEFT })]);
    } else {
      left = [label("Week " + (s.week || "")), weekRow(18), T(daysHad + " of 5 days had a frog", 12, "regular", { ...LEFT })];
      right = clock([label("Rocks"), T(rocksMoved + " of " + rocks.length + " Rocks done", 12, "regular", { ...LEFT })]);
    }
    if (!big || mode === "week") return cols(left, right);
    // Large adds the week under the columns: a pad per day (a bloom when it had a done frog) and how the Rocks moved
    const wsz = f === "extraLarge" ? 30 : Math.min(36, Math.floor((ctx.height - 230) / 3));
    // Extra large adds the week's Rocks, a pad each (full when done)
    const rockRows = false ? VStack({ align: "leading", spacing: 10, ...LEFT }, label("Rocks"), rocks.slice(0, 5).map(r => HStack({ spacing: 8, height: 28, ...LEFT },
      Path({ d: PAD, fill: r.done ? PADC : NOTYET, width: 18, height: 18 }), T(r.id + " " + shortRock(r.text), 13, "regular", { ...P, lineLimit: 1, ...LEFT })))) : null;
    return VStack({ ...root, align: "leading", spacing: 16 },
      HStack({ align: "top", spacing: 12, maxWidth: "infinity", height: 130 }, VStack({ align: "leading", spacing: Z(2), width: Math.round((ctx.width - 52) * 0.58), maxHeight: "infinity", frameAlign: "topLeading" }, left), right),
      VStack({ align: "leading", spacing: 8, ...FULL, frameAlign: "topLeading" }, label("This week"),
        weekRow(wsz), T(daysHad + " of 5 days had a frog · " + rocksMoved + " of " + rocks.length + " Rocks done", 13, "regular", { color: SEC, lineLimit: 2, ...LEFT }), rockRows,
        // Extra large also lists all of today's frogs, open then done
        f === "extraLarge" && frogs.length ? [label("Today's frogs"), [...open, ...frogs.filter(x => x.st === "done")].map(x => HStack({ spacing: 8, height: 34, ...LEFT }, pad(x, 18),
          T(x.n + " " + x.title, 13, "regular", { ...P, lineLimit: 2, lineGap: 0, color: x.st === "done" ? SEC : INK, ...LEFT })))] : null));
  },
  lockScreen: {
    circular: ctx => { const fr = ctx.state.day === isoOf(ctx) && !ctx.state.missing ? (ctx.state.frogs || []).filter(x => stateOf(x) !== "dropped") : [], left = fr.filter(x => stateOf(x) === "open").length;
      return fr.length ? Gauge({ value: fr.length - left, min: 0, max: fr.length, valueLabel: String(left), label: "Frogs", style: "circularCapacity" })
        : VStack({ spacing: 0 }, Text("Frogs", { font: 13 }), Text("0", { font: 17, weight: "semibold" })); },
    rectangular: ctx => { const fr = ctx.state.day === isoOf(ctx) && !ctx.state.missing ? (ctx.state.frogs || []).filter(x => stateOf(x) !== "dropped") : [], left = fr.filter(x => stateOf(x) === "open"), next = left[0];
      return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" },
        Text(ctx.state.missing ? "Pond not found" : !fr.length ? "No frogs yet" : left.length ? (left.length === 1 ? "1 frog left" : left.length + " frogs left") : "Pond is clear", { font: 15, weight: "semibold", lineLimit: 1 }),
        next ? Text(next.title, { font: 15, lineLimit: 2, privacy: true }) : Text(fr.length ? "All frogs done" : "Pond plans at " + hhmm(PLAN_AT), { font: 15, lineLimit: 1, color: "secondary" })); },
    inline: ctx => { const fr = ctx.state.day === isoOf(ctx) && !ctx.state.missing ? (ctx.state.frogs || []).filter(x => stateOf(x) !== "dropped") : [], left = fr.filter(x => stateOf(x) === "open").length;
      return Text(!fr.length ? "No frogs yet" : left ? (left === 1 ? "1 frog left today" : left + " frogs left today") : "Pond is clear"); },
  },
};
