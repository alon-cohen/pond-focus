import React, { useEffect, useState, useCallback, useRef, useMemo } from "react";
import { createRoot } from "react-dom/client";
import { findDate, stripDate, dueLabel, ignoreKey, shiftIgnored, type DateHit } from "./dateNL";

type Task = {
  id: string; title: string; area: string; rock?: string; status: "open" | "done" | "dropped";
  due?: string; waiting?: { who: string; by?: string }; created?: string; done?: string; source?: string; order?: number;
  pin?: string; band?: "soon" | "undated" | "later";
  stands: string; prep: string; notes: string; log: string[];
};
type Area = { id: string; name: string; emoji: string; colour: string; status: string };

// ---------- helpers ----------
async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const r = await fetch(path, init?.body !== undefined
    ? { method: init.method ?? "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(init.body) }
    : { method: init?.method ?? "GET" });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? `Request failed (${r.status})`);
  return j as T;
}
const fmtDay = (s?: string) => s ? new Date(s + "T12:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) : "";
const areaOf = (areas: Area[], id: string) => areas.find(a => a.id === id) ?? { id, name: id || "No area", emoji: "•", colour: "#8A9C96", status: "active" };
let dataDir = "data";
const claudePrompt = (t: Task) =>
  `Pond task ${t.id}: "${t.title}". Read ${dataDir}/tasks/${t.id}.md, use its Prep, and do it with me. Draft only, I send.`;

/** Text with clickable links: bare URLs, www. addresses and markdown [label](url).
 *  Clicks don't reach the row or card underneath. The Mac app opens them in the browser. */
const LINK_RE = /\[([^\]\n]+)\]\(((?:https?|file):\/\/[^\s)]+)\)|\b((?:https?:\/\/|file:\/\/|www\.)[^\s<>"'`]+)/gi;
/** Local files: the browser won't follow file:// from a web page, so ask the Pond server to open it on the Mac. */
async function openFile(href: string) {
  try { await api("/api/open", { body: { path: decodeURIComponent(new URL(href).pathname) } }); toast("Opening on the Mac."); }
  catch (e) { toast((e as Error).message, true); }
}
function Linkify({ text }: { text?: string }) {
  if (!text) return null;
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(LINK_RE)) {
    let label = m[1], url = m[2] ?? m[3], end = m.index! + m[0].length;
    if (!m[2]) { // bare URL: leave trailing punctuation and an unmatched ")" outside the link
      const trim = (n: number) => { url = url.slice(0, -n); end -= n; };
      for (;;) {
        const p = url.match(/[.,;:!?'"”’]+$/)?.[0];
        if (p) { trim(p.length); continue; }
        if (url.endsWith(")") && (url.match(/\)/g)!.length > (url.match(/\(/g)?.length ?? 0))) { trim(1); continue; }
        break;
      }
      label = url.startsWith("file:") ? decodeURIComponent(url.split("/").pop() || url) : url;
    }
    if (m.index! > last) out.push(text.slice(last, m.index));
    const href = /^www\./i.test(url) ? `https://${url}` : url;
    out.push(<a key={m.index} href={href} target="_blank" rel="noopener noreferrer" className="lnk" dir="auto"
      onClick={e => { e.stopPropagation(); if (href.startsWith("file:")) { e.preventDefault(); openFile(href); } }} onMouseDown={e => e.stopPropagation()} draggable={false}>{label}</a>);
    last = end;
  }
  if (last < text.length) out.push(text.slice(last));
  return <>{out}</>;
}

let toastSet:(t: { msg: string; err?: boolean } | null) => void = () => {};
function toast(msg: string, err = false) { toastSet({ msg, err }); setTimeout(() => toastSet(null), 2600); }
async function copy(text: string, what: string) {
  try { await navigator.clipboard.writeText(text); toast(`${what} copied.`); return; } catch {}
  const ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select();
  const ok = document.execCommand("copy"); ta.remove();
  ok ? toast(`${what} copied.`) : toast("Could not copy. Select the text instead.", true);
}

/** Re-fetch when the files change (Claude writes, or another tab). */
function useLive<T>(path: string): [T | null, () => void, string | null] {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(() => { api<T>(path).then(d => { setData(d); setErr(null); }).catch(e => setErr(e.message)); }, [path]);
  useEffect(() => {
    load();
    const es = new EventSource("/api/events");
    es.onmessage = () => load();
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => { es.close(); window.removeEventListener("focus", onFocus); };
  }, [load]);
  return [data, load, err];
}

// ---------- shapes ----------
const PAD = "M50 50Q64 33.2 69.71 12.91A42 42 0 1 1 52.93 8.1Q50 31.8 50 50Z";
const Defs = () => (
  <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
    <defs>
      <filter id="wob"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="4" /><feDisplacementMap in="SourceGraphic" scale="2.2" /></filter>
      <g id="flower">
        <g fill="var(--bloom)" stroke="var(--pad-2)" strokeWidth="1.2">
          {[0, 60, 120, 180, 240, 300].map(r => <path key={r} d="M50 22c7 10 7 20 0 28-7-8-7-18 0-28z" transform={`rotate(${r} 50 50)`} />)}
        </g>
        <g fill="var(--bloom-2)" opacity=".9">
          {[30, 150, 270].map(r => <path key={r} d="M50 30c5 7 5 13 0 20-5-7-5-13 0-20z" transform={`rotate(${r} 50 50)`} />)}
        </g>
        <circle cx="50" cy="50" r="5" fill="var(--bloom-core)" />
      </g>
    </defs>
  </svg>
);
const Lily = () => (
  <div className="lily">
    <svg viewBox="0 0 100 100"><path className="padp" filter="url(#wob)" d={PAD} strokeLinejoin="round" /><g className="flower"><use href="#flower" /></g></svg>
  </div>
);
const Check = ({ on }: { on: boolean }) => (
  <span className="check" style={on ? { background: "var(--olive)", borderColor: "var(--olive)" } : undefined}>
    {on && <svg viewBox="0 0 24 24"><path d="M6.5 12.5l3.6 3.6 7.4-8" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>}
  </span>
);
/** Click once to arm, again to confirm. No pop-up dialogs (they don't show in the Mac app). */
function ConfirmBtn({ onConfirm, label, sure = "Sure? Click again", className = "btn ghost" }: { onConfirm: () => void; label: string; sure?: string; className?: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 3000); return () => clearTimeout(t); }, [armed]);
  return <button className={`${className}${armed ? " armed" : ""}`} onClick={e => { e.stopPropagation(); armed ? (setArmed(false), onConfirm()) : setArmed(true); }}>{armed ? sure : label}</button>;
}
const Tag = ({ a }: { a: Area }) => <span className="tag"><i style={{ background: a.colour }} />{a.emoji} {a.name}</span>;

// ---------- title with typed dates ----------
/** A title box that spots dates as you type ("tom", "next week", "in 3 days"), Todoist style.
 *  The date is highlighted and shown as a chip. Click the highlighted words, or the chip's ✕, to keep them as plain text. */
function TitleInput({ value, onChange, onCommit, onCancel, placeholder, className = "", autoFocus, blurCommits, keepExisting, id, submitLabel }: {
  value: string; onChange: (v: string) => void; onCommit: (title: string, due?: string) => void; onCancel?: () => void;
  placeholder?: string; className?: string; autoFocus?: boolean; blurCommits?: boolean; keepExisting?: boolean; id?: string; submitLabel?: string;
}) {
  // keepExisting: words already in a saved title are not re-read as dates; only newly typed ones are.
  const existing = () => { const s = new Set<string>(); if (keepExisting) for (let h = findDate(value, s); h; h = findDate(value, s)) s.add(ignoreKey(h)); return s; };
  const [ignored, setIgnored] = useState<Set<string>>(existing);
  const [picked, setPicked] = useState<string | undefined>();   // a date chosen in the picker beats a typed one
  const ref = React.useRef<HTMLTextAreaElement>(null);
  const pick = React.useRef<HTMLInputElement>(null);
  const hit: DateHit | null = findDate(value, ignored);
  const due = picked ?? hit?.due;
  useEffect(() => { const el = ref.current; if (el) { el.style.height = "auto"; el.style.height = `${el.scrollHeight}px`; } }, [value]);
  const dismiss = (h: DateHit) => setIgnored(s => new Set(s).add(ignoreKey(h)));
  const clear = () => { setPicked(undefined); if (hit) dismiss(hit); ref.current?.focus(); };
  const openPicker = () => { const el = pick.current; if (!el) return; try { el.showPicker(); } catch { el.focus(); el.click(); } };
  const commit = () => { onCommit(hit ? stripDate(value, hit) : value.trim(), due); setIgnored(keepExisting ? existing() : new Set()); setPicked(undefined); };
  const Cal = () => <svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="3" width="12" height="11" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M2.5 6.5h11M5.5 1.8v2.6M10.5 1.8v2.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>;
  return (
    <div className={`nl ${className}`}>
      <div className="nl-box">
        <div className="nl-hl" aria-hidden="true" dir="auto">{hit ? <>{value.slice(0, hit.index)}<mark>{hit.text}</mark>{value.slice(hit.index + hit.length)}</> : value}{"\u200b"}</div>
        <textarea id={id} ref={ref} rows={1} value={value} autoComplete="off" placeholder={placeholder} autoFocus={autoFocus} dir="auto" aria-label="Title"
          onChange={e => { const v = e.target.value.replace(/\n/g, ""); setIgnored(s => s.size ? shiftIgnored(s, value, v) : s); onChange(v); }}
          onClick={e => { const p = (e.target as HTMLTextAreaElement).selectionStart; if (hit && p > hit.index && p < hit.index + hit.length) dismiss(hit); }}
          onKeyDown={e => {
            if (e.key === "Enter") { e.preventDefault(); blurCommits ? (e.target as HTMLTextAreaElement).blur() : commit(); }
            if (e.key === "Escape") onCancel?.();
          }}
          onBlur={() => blurCommits && commit()} />
      </div>
      {(due || !keepExisting) && <div className="nl-chips">
        <span className={`nl-chip${due ? " set" : ""}`}>
          <button type="button" className="nl-date" onMouseDown={e => e.preventDefault()} onClick={openPicker} title={due ? `Due ${due}. Click to change.` : "Pick a due date"}>
            <Cal /><span>{due ? dueLabel(due) : "Date"}</span></button>
          {due && <button type="button" className="nl-x" onMouseDown={e => e.preventDefault()} onClick={clear} aria-label="Remove the date">
            <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg></button>}
          <input ref={pick} type="date" className="nl-pick" tabIndex={-1} aria-hidden="true" value={due ?? ""}
            onChange={e => { setPicked(e.target.value || undefined); ref.current?.focus(); }} />
        </span>
      </div>}
      {submitLabel && <button type="button" className="btn do nl-submit" disabled={!value.trim()} onClick={commit}>{submitLabel}</button>}
    </div>);
}

// ---------- details drawer ----------
type Rock = { id: string; area: string; title: string; done?: boolean };
function Drawer({ id, areas, rocks, onClose, onChange, isFrog, onFrog }: { id: string; areas: Area[]; rocks: Rock[]; onClose: () => void; onChange: () => void; isFrog?: boolean; onFrog?: (on: boolean) => void }) {
  const [t, setT] = useState<Task | null>(null);
  const [note, setNote] = useState("");
  const [title, setTitle] = useState("");
  const [who, setWho] = useState("");
  useEffect(() => { api<Task>(`/api/task/${id}`).then(x => { setT(x); setTitle(x.title); setWho(x.waiting?.who ?? ""); }).catch(e => toast(e.message, true)); }, [id]);
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [onClose]);
  if (!t) return <aside className="drawer" />;
  const patch = async (e: Record<string, string>) => {
    try { const x = await api<Task>(`/api/task/${id}`, { method: "PATCH", body: e }); setT(x); setTitle(x.title); setWho(x.waiting?.who ?? ""); toast("Saved."); onChange(); }
    catch (err) { toast((err as Error).message, true); }
  };
  const save = async () => {
    try { setT(await api<Task>(`/api/task/${id}/note`, { body: { text: note } })); setNote(""); toast("Note saved."); onChange(); }
    catch (e) { toast((e as Error).message, true); }
  };
  const toggle = async () => {
    try { setT(await api<Task>(`/api/task/${id}/done`, { body: { done: t.status !== "done" } })); onChange(); }
    catch (e) { toast((e as Error).message, true); }
  };
  const active = areas.filter(a => a.status === "active" || a.id === t.area);
  return (
    <aside className="drawer" aria-label="Task details">
      <div className="dr-top"><Tag a={areaOf(areas, t.area)} /><button onClick={onClose} aria-label="Close details">✕</button></div>
      <TitleInput key={t.title} className="dr-title" value={title} onChange={setTitle} blurCommits keepExisting onCancel={onClose}
        onCommit={(clean, due) => {
          const e: Record<string, string> = {};
          if (clean && clean !== t.title) e.title = clean;
          if (due && due !== t.due) e.due = due;
          if (Object.keys(e).length) patch(e); else setTitle(t.title);
        }} />
      <div className="fields">
        <label>Area<select value={t.area} onChange={e => patch({ area: e.target.value })}>
          {active.map(a => <option key={a.id} value={a.id}>{a.emoji} {a.name}</option>)}</select></label>
        <label>Rock<select value={t.rock ?? ""} onChange={e => patch({ rock: e.target.value })}>
          <option value="">None</option>
          {rocks.map(r => <option key={r.id} value={r.id}>{r.id} · {r.title}</option>)}
          {t.rock && !rocks.some(r => r.id === t.rock) && <option value={t.rock}>{t.rock} (last week)</option>}</select></label>
        <label>Due<input type="date" value={t.due ?? ""} onChange={e => patch({ due: e.target.value })} /></label>
        <label>Waiting<input value={who} placeholder="Who is waiting?" dir="auto"
          onChange={e => setWho(e.target.value)}
          onKeyDown={e => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          onBlur={() => who.trim() !== (t.waiting?.who ?? "") && patch({ waitingWho: who, waitingBy: t.waiting?.by ?? "" })} /></label>
        {t.waiting && <label>By<input type="date" value={t.waiting.by ?? ""} onChange={e => patch({ waitingWho: t.waiting!.who, waitingBy: e.target.value })} /></label>}
      </div>
      <div className="acts" style={{ display: "flex", marginTop: 12 }}>
        <button className={`btn ${t.status === "done" ? "ghost" : "do"}`} onClick={toggle}>{t.status === "done" ? "Reopen" : "Mark done"}</button>
        {onFrog && t.status === "open" && <button className={`btn ghost${isFrog ? " on" : ""}`} onClick={() => onFrog(!isFrog)}>{isFrog ? "🐸 Frog today ✓" : "🐸 Make it a frog"}</button>}
        <button className="btn ghost" onClick={() => copy(claudePrompt(t), "Prompt for Claude")}>Do it with Claude</button>
      </div>
      {t.stands && <><h4>Where it stands</h4><p className="prep"><Linkify text={t.stands} /></p></>}
      {t.prep && <><h4>Prep</h4><p className="prep"><Linkify text={t.prep} /></p></>}
      <h4>Notes</h4>
      {t.notes && <p className="prep"><Linkify text={t.notes} /></p>}
      <textarea value={note} onChange={e => setNote(e.target.value)} placeholder="Context, what happened, what's next" dir="auto" />
      <div className="acts" style={{ display: "flex" }}><button className="btn ghost" onClick={save} disabled={!note.trim()}>Save note</button></div>
      {t.log.length > 0 && <><h4>History</h4><ul className="hist">{t.log.slice(-6).reverse().map((l, i) => {
        const [d, ...rest] = l.split(": "); return <li key={i}><time>{d.slice(5)}</time><span><Linkify text={rest.join(": ")} /></span></li>;
      })}</ul></>}
      <p className="where" style={{ fontSize: 12, marginTop: 14 }}>{t.status}{t.done ? ` ${fmtDay(t.done)}` : ""} · created {fmtDay(t.created)} · {t.id}</p>
    </aside>
  );
}

// ---------- Today ----------
type TodayData = {
  dataDir?: string; today: string; nowTime: string; weekday: string; areas: Area[]; hasDay: boolean;
  rocks: { id: string; area: string; title: string; done: boolean; state: "done" | "today" | "week" | "idle"; frogsToday: number }[];
  frogs: Task[]; calendar: { start: string; end: string; type: "meeting" | "task" | "focus"; title: string }[];
  waiting: { id: string; who: string; by?: string; title: string }[];
  frogWeek: { date: string; label: string; won: boolean; today: boolean; weekend: boolean; future: boolean }[];
  openCount: number; inboxCount: number; streak: number;
};

// ---------- celebration ----------
type Cheer = { kind: "frog" | "day" | "all" | "rock"; left: number; streak: number; x: number; y: number; key: number; total?: number };
const inARow = (n: number) => n > 1 ? `${n} frog days in a row.` : "The day counts.";
const CHEER_TEXT = {
  frog: (c: Cheer) => ["Frog down.", `${c.left} to go.`],
  day: (c: Cheer) => ["Frog day won.", inARow(c.streak)],
  rock: (c: Cheer) => [c.left === 0 ? "Every Rock done." : "Rock done.", c.left === 0 ? "What a week." : `${(c.total ?? 0) - c.left} of ${c.total} this week.`],
  all: (c: Cheer) => ["All frogs done.", `${c.streak > 1 ? `${c.streak} frog days in a row. ` : ""}The rest of the day is yours.`],
};
const PETALS = ["var(--bloom-core)", "var(--pad)", "var(--pad-2)", "#F4A7B9", "#FFFFFF", "var(--olive)"];
/** Petals burst from the lily pad; a frog day adds more, all frogs done rains them over the screen. Click to dismiss. */
function Celebrate({ c, onDone }: { c: Cheer; onDone: () => void }) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const petals = useMemo(() => {
    if (calm) return [];
    const r = (a: number, b: number) => a + Math.random() * (b - a);
    const burst = Array.from({ length: c.kind === "frog" ? 18 : c.kind === "rock" ? 40 : 34 }, (_, i) => {
      const ang = r(0, Math.PI * 2), dist = r(60, c.kind === "frog" ? 150 : 230);
      return { i, x: c.x, y: c.y, ux: Math.cos(ang) * dist, uy: Math.sin(ang) * dist - 60, dx: Math.cos(ang) * dist * 1.25, dy: r(120, 320), t: r(1.1, 1.8), d: 0, rot: r(-540, 540), col: PETALS[i % PETALS.length], s: r(.7, 1.3) };
    });
    const rain = c.kind !== "all" && !(c.kind === "rock" && c.left === 0) ? [] : Array.from({ length: 70 }, (_, i) => ({
      i: 100 + i, x: r(0, innerWidth), y: -24, ux: r(-40, 40), uy: r(innerHeight * .3, innerHeight * .5), dx: r(-120, 120), dy: innerHeight + 40,
      t: r(2.2, 3.6), d: r(0, 1.2), rot: r(-720, 720), col: PETALS[i % PETALS.length], s: r(.8, 1.5) }));
    return [...burst, ...rain];
  }, [c.key]);
  useEffect(() => { const t = setTimeout(onDone, c.kind === "all" ? 5200 : c.kind === "day" || c.kind === "rock" ? 3800 : 2400); return () => clearTimeout(t); }, [c.key]);
  const [title, sub] = CHEER_TEXT[c.kind](c);
  return (
    <div className="cheer-layer" onClick={onDone} aria-live="polite">
      {petals.map(p => <i key={p.i} className="petal" style={{ left: p.x, top: p.y, background: p.col, animationDuration: `${p.t}s`, animationDelay: `${p.d}s`,
        ["--ux" as any]: `${p.ux}px`, ["--uy" as any]: `${p.uy}px`, ["--dx" as any]: `${p.dx}px`, ["--dy" as any]: `${p.dy}px`, ["--rot" as any]: `${p.rot}deg`, ["--s" as any]: p.s }} />)}
      <div className={`cheer ${c.kind}`} role="status">
        {c.kind !== "frog" && <svg viewBox="0 0 100 100" aria-hidden="true"><use href="#flower" /></svg>}
        <div><b>{title}</b><span>{sub}</span></div>
      </div>
    </div>);
}

function Today({ d, reload, open, setOpen }: { d: TodayData; reload: () => void; open: string | null; setOpen: (id: string | null) => void }) {
  const firstOpen = d.frogs.find(f => f.status !== "done")?.id ?? null;
  const [active, setActive] = useState<string | null>(firstOpen);
  useEffect(() => { if (!d.frogs.some(f => f.id === active && f.status !== "done")) setActive(firstOpen); }, [d]);
  const toggle = async (t: Task) => {
    try { await api(`/api/task/${t.id}/done`, { body: { done: t.status !== "done" } }); reload(); }
    catch (e) { toast((e as Error).message, true); }
  };
  const doneCount = d.frogs.filter(f => f.status === "done").length;
  // Celebrate any frog that turns done while Pond is open: a click here, the drawer, or /pond done from Claude.
  const prev = useRef<{ day: string; done: Set<string> } | null>(null);
  const [cheer, setCheer] = useState<Cheer | null>(null);
  useEffect(() => {
    const done = new Set(d.frogs.filter(f => f.status === "done").map(f => f.id));
    const p = prev.current; prev.current = { day: d.today, done };
    if (!p || p.day !== d.today) return;
    const fresh = [...done].find(id => !p.done.has(id));
    if (!fresh) return;
    const kind = done.size === d.frogs.length ? "all" : p.done.size === 0 ? "day" : "frog";
    const at = document.querySelector(`[data-frog="${fresh}"] .lilybtn`)?.getBoundingClientRect();
    setCheer({ kind, left: d.frogs.length - done.size, streak: d.streak, key: Date.now(),
      x: at ? at.left + at.width / 2 : innerWidth / 2, y: at ? at.top + at.height / 2 : 180 });
  }, [d]);
  // A Rock turning done (the check here or /pond done from Claude) gets its own burst from the card.
  const prevRocks = useRef<{ week: string; done: Set<string> } | null>(null);
  const [popRock, setPopRock] = useState<string | null>(null);
  useEffect(() => {
    const done = new Set(d.rocks.filter(r => r.done).map(r => r.id)), week = d.rocks.map(r => r.id + r.title).join();
    const p = prevRocks.current; prevRocks.current = { week, done };
    if (!p || p.week !== week) return;
    const fresh = [...done].find(id => !p.done.has(id));
    if (!fresh) return;
    const at = document.querySelector(`[data-rock="${fresh}"] .rk`)?.getBoundingClientRect();
    setPopRock(fresh); setTimeout(() => setPopRock(null), 900);
    setCheer({ kind: "rock", left: d.rocks.length - done.size, total: d.rocks.length, streak: d.streak, key: Date.now(),
      x: at ? at.left + at.width / 2 : innerWidth / 2, y: at ? at.top + at.height / 2 : 180 });
  }, [d]);
  const label = { done: "Moved today", today: "Frog today", week: "Moved this week", idle: "No frog yet this week" };
  const rockDone = async (id: string, done: boolean) => {
    try { await api(`/api/rock/${id}/done`, { body: { done } }); if (!done) toast(`${id} open again.`); reload(); }
    catch (e) { toast((e as Error).message, true); }
  };
  return (
    <>
      <div className="top">
        <div><h1>{d.weekday}</h1>
          <p className="where">{d.frogs.length ? `${doneCount} of ${d.frogs.length} frogs done.` : "No frogs set yet."} {d.openCount} open tasks.</p></div>
        <div className="weekbox">
          <div className="week" aria-label="Frog days this week">
            {d.frogWeek.map(x => (
              <div key={x.date} className={`day${x.today ? " is-today" : ""}`}>
                <span className={`dot${x.won ? " won" : ""}${x.today ? " today" : ""}${x.weekend && !x.won ? " off" : ""}${x.future ? " fut" : ""}${x.today && x.won && cheer && cheer.kind !== "frog" ? " pop" : ""}`} title={x.won ? "Frog day" : ""}>
                  <svg viewBox="0 0 100 100"><use href="#flower" /></svg></span>{x.label}
              </div>))}
          </div>
          {d.streak > 0 && <p className="streak"><b>{d.streak}</b> frog day{d.streak > 1 ? "s" : ""} in a row</p>}
        </div>
      </div>

      {d.rocks.length > 0 ? <>
        <div className="rocks-h"><h2>This week's Rocks</h2><span>{d.rocks.filter(r => r.done).length} of {d.rocks.length} done</span></div>
        <div className="rocks">{d.rocks.map(r => {
          const a = areaOf(d.areas, r.area);
          return <div key={r.id} data-rock={r.id} className={`rock${r.done ? " won" : r.state === "idle" ? " idle" : ""}${popRock === r.id ? " pop" : ""}`} style={{ ["--c" as any]: a.colour }} title={r.title}>
            <button className="rk" onClick={() => rockDone(r.id, !r.done)} aria-label={r.done ? `Reopen ${r.id}` : `Mark ${r.id} done`}>{r.done ? "✓" : ""}</button>
            <div className="a">{a.emoji} {a.name}</div><div className="t"><Linkify text={r.title} /></div>
            <div className="f">{r.done ? "Done" : label[r.state]}</div></div>;
        })}</div></>
        : <div className="rocks-h"><h2>No Rocks this week</h2><span>Run /pond weekly in Claude to pick 3 to 5.</span></div>}

      <div className={`grid${open ? " open" : ""}`}>
        <section>
          {d.waiting.map(w => (
            <div className="waiting" key={w.id}><p><strong>{w.who} is waiting</strong> on “<Linkify text={w.title} />”{w.by ? `, by ${fmtDay(w.by)}` : ""}.</p>
              <button onClick={() => setOpen(open === w.id ? null : w.id)}>{open === w.id ? "Close" : "Open"}</button></div>))}
          <div className="frogs-h"><h2>Today's frogs</h2></div>
          {!d.hasDay && <div className="empty"><b>No plan for today yet.</b><br />Run <code>/pond start</code> in Claude. Pond updates by itself.</div>}
          {d.frogs.map(t => {
            const isActive = t.id === active && t.status !== "done";
            const a = areaOf(d.areas, t.area);
            return (
              <article key={t.id} data-frog={t.id} className={`frog${isActive ? " active" : ""}${t.status === "done" ? " done" : ""}${open === t.id ? " opened" : ""}`}
                onClick={() => {
                  if (window.getSelection()?.toString()) return; // selecting text, not clicking
                  if (!isActive && t.status !== "done") { setActive(t.id); if (open) setOpen(t.id); return; }
                  setOpen(open === t.id ? null : t.id);
                }}>
                <button className="lilybtn" title={t.status === "done" ? "Undo" : "Mark done"} aria-label={t.status === "done" ? "Mark not done" : "Mark done"}
                  onClick={e => { e.stopPropagation(); toggle(t); }}><Lily /></button>
                <div>
                  <Tag a={a} />
                  <h3><Linkify text={t.title} /></h3>
                  <div className="why">
                    {t.rock && <span>Moves <b>{t.rock}</b></span>}
                    {t.due && <span>Due <b>{fmtDay(t.due)}</b></span>}
                    {t.waiting && <span><b>{t.waiting.who}</b> is waiting</span>}
                  </div>
                  {t.prep && <div className="pack"><div className="pack-h"><span>Ready for you</span></div><p><Linkify text={t.prep} /></p></div>}
                  <div className="acts" onClick={e => e.stopPropagation()}>
                    <button className="btn do" onClick={() => copy(claudePrompt(t), "Prompt for Claude")}>Do it with Claude</button>
                    {t.prep && <button className="btn ghost" onClick={() => copy(t.prep.replace(/^.*draft.*:\s*\n/i, ""), "Prep")}>Copy prep</button>}
                    <button className="btn ghost" onClick={() => setOpen(open === t.id ? null : t.id)}>{open === t.id ? "Hide details" : "Details"}</button>
                    <button className="btn bloom" onClick={() => toggle(t)}>Done</button>
                  </div>
                  {t.status === "done" && <div className="acts" style={{ display: "flex" }} onClick={e => e.stopPropagation()}>
                    <button className="btn ghost" onClick={() => toggle(t)}>Undo</button>
                    <button className="btn ghost" onClick={() => setOpen(open === t.id ? null : t.id)}>{open === t.id ? "Hide details" : "Details"}</button></div>}
                </div>
              </article>);
          })}
          {d.frogs.length > 0 && doneCount === d.frogs.length && <p className="where" style={{ marginTop: 14 }}>All frogs done. The rest of the day is yours.</p>}
        </section>
        {open ? <Drawer key={open} id={open} areas={d.areas} rocks={d.rocks} onClose={() => setOpen(null)} onChange={reload}
          isFrog={d.frogs.some(f => f.id === open)} onFrog={async on => {
            try { await api(`/api/task/${open}/frog`, { body: { on } }); if (!on) setOpen(null); toast(on ? "Frog for today." : "Not a frog today."); reload(); }
            catch (e) { toast((e as Error).message, true); } }} /> : <Calendar d={d} />}
      </div>
      {cheer && <Celebrate key={cheer.key} c={cheer} onDone={() => setCheer(null)} />}
    </>
  );
}

function Calendar({ d }: { d: TodayData }) {
  const icon = { meeting: "👥", task: "✅", focus: "🎧" };
  const cls = { meeting: "meet", task: "task", focus: "focus" };
  const now = d.nowTime;
  // An event that ends after midnight (22:00-00:30) ends "24:xx" for comparing.
  const endOf = (e: { start: string; end: string }) => e.end < e.start ? `${24 + Number(e.end.slice(0, 2))}${e.end.slice(2)}` : e.end;
  const idx = d.calendar.findIndex(e => endOf(e) > now);
  const nowAt = idx < 0 ? d.calendar.length : idx;
  return (
    <aside className="cal">
      <h2>Calendar</h2>
      <div className="legend"><span>👥 meeting</span><span>✅ task</span><span>🎧 focus</span></div>
      {d.calendar.length === 0 ? <p className="where">Nothing on the calendar snapshot.</p> :
        <div className="tl">{d.calendar.map((e, i) => (
          <React.Fragment key={i}>
            {i === nowAt && e.start > now && <div className="nowline"><i />{now}</div>}
            <div className={`ev${endOf(e) <= now ? " past" : ""}${e.start <= now && endOf(e) > now ? " cur" : ""}`}>
              <time>{e.start}</time><div className={cls[e.type]}>{icon[e.type]} <Linkify text={e.title} /><small>{e.start}–{e.end}</small></div></div>
          </React.Fragment>))}
          {nowAt === d.calendar.length && <div className="nowline"><i />{now}</div>}
        </div>}
    </aside>
  );
}

// ---------- All ----------
type AllData = { areas: Area[]; groups: { area: Area; open: Task[]; done: Task[] }[]; orphans: Task[]; rocks: Rock[]; frogs: string[]; maxFrogs: number };
type Drop = { area: string; before: string | null } | null;
const BAND_NAME = { soon: "Soon", undated: "Undated · your order", later: "Later" };
const loadSet = (k: string) => { try { return new Set<string>(JSON.parse(localStorage.getItem(k) ?? "[]")); } catch { return new Set<string>(); } };
function All({ reload: reloadToday, focus }: { reload: () => void; focus?: { id: string; key: number } | null }) {
  const [d, reload] = useLive<AllData>("/api/all");
  const [g] = useLive<{ cells: { date: string; done: number; weekend: boolean; future: boolean }[]; frogDaysThisMonth: number }>("/api/grid");
  const [open, setOpen] = useState<string | null>(null);
  const [closed, setClosed] = useState<Set<string>>(() => loadSet("pond.closed"));
  const [doneOpen, setDoneOpen] = useState<Set<string>>(() => loadSet("pond.doneOpen"));
  const foldDone = (id: string) => setDoneOpen(c => { const n = new Set(c); n.has(id) ? n.delete(id) : n.add(id); localStorage.setItem("pond.doneOpen", JSON.stringify([...n])); return n; });
  const [adding, setAdding] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [drag, setDrag] = useState<string | null>(null);
  const [drop, setDrop] = useState<Drop>(null);
  const fold = (id: string) => setClosed(c => { const n = new Set(c); n.has(id) ? n.delete(id) : n.add(id); localStorage.setItem("pond.closed", JSON.stringify([...n])); return n; });
  // A task picked in search: open it, unfold its area, scroll to its row.
  useEffect(() => {
    if (!focus || !d) return;
    setOpen(focus.id);
    const area = d.groups.find(g => [...g.open, ...g.done].some(t => t.id === focus.id))?.area.id;
    if (area && closed.has(area)) fold(area);
    if (area && d.groups.find(g => g.area.id === area)!.done.some(t => t.id === focus.id) && !doneOpen.has(area)) foldDone(area);
    setTimeout(() => document.querySelector(`[data-row="${focus.id}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" }), 60);
  }, [focus?.key, !!d]);
  if (!d) return null;
  const refresh = () => { reload(); reloadToday(); };
  const toggle = async (t: Task) => {
    try { await api(`/api/task/${t.id}/done`, { body: { done: t.status !== "done" } }); refresh(); }
    catch (e) { toast((e as Error).message, true); }
  };
  const frog = async (id: string, on: boolean) => {
    try { await api(`/api/task/${id}/frog`, { body: { on } }); toast(on ? "Frog for today." : "Not a frog today."); refresh(); }
    catch (e) { toast((e as Error).message, true); }
  };
  const add = async (area: string, title: string, due?: string) => {
    if (!title.trim()) { setAdding(null); return; }
    try { const t = await api<Task>("/api/task", { body: { title, area, due } }); setDraft(""); toast(due ? `Task added, due ${dueLabel(due)}.` : "Task added."); refresh(); setOpen(t.id); }
    catch (e) { toast((e as Error).message, true); }
  };
  const over = (e: React.DragEvent, target: Drop) => {
    if (!drag) return;
    e.preventDefault(); e.stopPropagation();
    if (drop?.area !== target?.area || drop?.before !== target?.before) setDrop(target);
  };
  const doDrop = async (e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation();
    const id = drag, to = drop; setDrag(null); setDrop(null);
    if (!id || !to || to.before === id) return;
    try {
      await api(`/api/task/${id}/move`, { body: to });
      const from = [...d.groups.map(x => x.open), d.orphans].flat().find(t => t.id === id)?.area;
      if (from !== to.area) toast(`Moved to ${areaOf(d.areas, to.area).name}.`);
      refresh();
    } catch (err) { toast((err as Error).message, true); }
  };
  const isFrog = (id: string) => d.frogs.includes(id);
  const row = (t: Task, i: number, list: Task[]) => {
    const live = t.status === "open";
    const next = list[i + 1]?.id ?? null;
    return (
    <div key={t.id} data-row={t.id} draggable={live}
      className={`row${t.status === "done" ? " done" : ""}${open === t.id ? " sel" : ""}${drag === t.id ? " dragging" : ""}${drop?.before === t.id ? " drop-before" : ""}`}
      onClick={() => setOpen(open === t.id ? null : t.id)}
      onDragStart={e => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", t.id); setDrag(t.id); }}
      onDragEnd={() => { setDrag(null); setDrop(null); }}
      onDragOver={live ? e => {
        const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
        over(e, { area: t.area, before: e.clientY < r.top + r.height / 2 ? t.id : next });
      } : undefined}
      onDrop={live ? doDrop : undefined}>
      <button onClick={e => { e.stopPropagation(); toggle(t); }} aria-label={t.status === "done" ? "Mark open" : "Mark done"}><Check on={t.status === "done"} /></button>
      <div className="t" dir="auto">{live && t.order === undefined && <i className="fresh" title="New, not placed yet" />}<Linkify text={t.title} />
        {t.pin && live && <span className="pinned" title="Placed by you. A new due date puts it back in its automatic spot.">📌</span>}{t.rock && <small>{t.rock}</small>}</div>
      <span>{t.waiting ? <span className="chip w">{t.waiting.who} waiting</span> : t.due ? <span className="chip">{dueLabel(t.due)}</span> : null}</span>
      {live ? <button className={`frogbtn${isFrog(t.id) ? " on" : ""}`} title={isFrog(t.id) ? "A frog today. Click to take it off." : "Make it a frog for today"}
        aria-label={isFrog(t.id) ? "Not a frog today" : "Make it a frog today"} aria-pressed={isFrog(t.id)}
        onClick={e => { e.stopPropagation(); frog(t.id, !isFrog(t.id)); }}>🐸</button> : <span />}
    </div>);
  };
  const allClosed = d.groups.every(x => closed.has(x.area.id));
  return (
    <div className="split">
      <section className="list" onDragOver={e => drag && e.preventDefault()} onDrop={doDrop}>
        <div className="list-top">
          <span className="where" style={{ margin: 0 }}>🐸 {d.frogs.length} of {d.maxFrogs} frogs today. Drag to reorder or move.</span>
          <button className="x" onClick={() => {
          const n = allClosed ? new Set<string>() : new Set(d.groups.map(x => x.area.id));
          localStorage.setItem("pond.closed", JSON.stringify([...n])); setClosed(n);
        }}>{allClosed ? "Expand all" : "Collapse all"}</button></div>
        {d.groups.map(({ area, open: o, done }) => {
          const shut = closed.has(area.id);
          const end = (e: React.DragEvent) => over(e, { area: area.id, before: null });
          return (
          <div key={area.id} className={drop?.area === area.id && drop.before === null ? "drop-end" : ""} onDragOver={end} onDrop={doDrop}>
            <h2 className="fold" onClick={() => fold(area.id)} aria-expanded={!shut}>
              <span className={`chev${shut ? "" : " down"}`}>›</span><span style={{ color: area.colour }}>●</span>{area.emoji} {area.name}<small>{o.length} open</small></h2>
            {!shut && <>
              {o.length === 0 && <p className="where">Nothing open.</p>}
              {o.map((t, i) => {
                const label = new Set(o.map(x => x.band)).size > 1 && t.band && t.band !== o[i - 1]?.band;
                return <React.Fragment key={t.id}>{label && <div className={`band ${t.band}`}>{BAND_NAME[t.band!]}</div>}{row(t, i, o)}</React.Fragment>;
              })}
              {adding === area.id ?
                <form className="addrow" onSubmit={e => e.preventDefault()}>
                  <TitleInput autoFocus value={draft} onChange={setDraft} placeholder="New task. Try “call Dana tom”"
                    onCommit={(title, due) => add(area.id, title, due)} onCancel={() => { setAdding(null); setDraft(""); }} />
                </form> :
                <button className="addbtn" onClick={() => { setAdding(area.id); setDraft(""); }}>+ Add task</button>}
              {done.length > 0 && <button className="donebar" onClick={() => foldDone(area.id)} aria-expanded={doneOpen.has(area.id)}>
                ✓ {done.length} done <span className={`chev${doneOpen.has(area.id) ? " down" : ""}`}>›</span></button>}
              {doneOpen.has(area.id) && done.map((t, i) => row(t, i, done))}
            </>}
          </div>); })}
        {d.orphans.length > 0 && <div><h2>No known area<small>fix the area in the file</small></h2>{d.orphans.map((t, i) => row(t, i, d.orphans))}</div>}
      </section>
      {open ? <Drawer key={open} id={open} areas={d.areas} rocks={d.rocks} onClose={() => setOpen(null)} onChange={refresh}
          isFrog={isFrog(open)} onFrog={on => frog(open, on)} /> :
        <aside style={{ display: "grid", gap: 18, alignSelf: "start" }}>
          {g && <div className="side"><h2>Frog days</h2>
            <p className="where" style={{ marginTop: 0 }}>{g.frogDaysThisMonth} this month. One frog makes a day count; more frogs, deeper green.</p>
            <div className="fgrid">{g.cells.map(c => <i key={c.date} title={`${c.date}${c.done ? `: ${c.done} frog${c.done > 1 ? "s" : ""}` : ""}`}
              className={c.future ? "fut" : c.done ? `w${Math.min(c.done, 3)}` : c.weekend ? "off" : ""} />)}</div>
            <div className="fkey"><span>Less</span><i /><i className="w1" /><i className="w2" /><i className="w3" /><span>3+ frogs</span></div></div>}
          <AreasEditor areas={d.areas} onSaved={refresh} />
        </aside>}
    </div>);
}

function AreasEditor({ areas, onSaved }: { areas: Area[]; onSaved: () => void }) {
  const [rows, setRows] = useState<Area[]>(areas);
  const [editing, setEditing] = useState(false);
  useEffect(() => { if (!editing) setRows(areas); }, [areas, editing]);
  const set = (i: number, k: keyof Area, v: string) => setRows(rs => rs.map((r, j) => j === i ? { ...r, [k]: v } : r));
  const save = async () => {
    const clean = rows.map(r => ({ ...r, id: r.id || r.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") }));
    try { await api("/api/areas", { method: "PUT", body: { areas: clean } }); setEditing(false); toast("Areas saved."); onSaved(); }
    catch (e) { toast((e as Error).message, true); }
  };
  return (
    <div className="side"><h2>Areas</h2>
      {!editing ? <>
        {areas.map(a => <div key={a.id} style={{ opacity: a.status === "active" ? 1 : .45, padding: "3px 0" }}><Tag a={a} /></div>)}
        <div className="acts" style={{ display: "flex" }}><button className="btn ghost" onClick={() => setEditing(true)}>Edit areas</button></div></> :
        <div className="areas-ed">
          {rows.map((a, i) => <div className="ar" key={i}>
            <input value={a.emoji} onChange={e => set(i, "emoji", e.target.value)} aria-label="Emoji" />
            <input value={a.name} onChange={e => set(i, "name", e.target.value)} aria-label="Name" />
            <input type="color" value={a.colour} onChange={e => set(i, "colour", e.target.value)} aria-label="Colour" />
            <select value={a.status} onChange={e => set(i, "status", e.target.value)} aria-label="Status"><option>active</option><option>archived</option></select>
            <span className="mv"><button className="x" disabled={i === 0} onClick={() => setRows(rs => { const n = [...rs]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; return n; })} aria-label="Move up">↑</button>
              <button className="x" disabled={i === rows.length - 1} onClick={() => setRows(rs => { const n = [...rs]; [n[i + 1], n[i]] = [n[i], n[i + 1]]; return n; })} aria-label="Move down">↓</button></span>
            <ConfirmBtn className="x" label="✕" sure="✕?" onConfirm={() => setRows(rs => rs.filter((_, j) => j !== i))} />
          </div>)}
          <div className="acts" style={{ display: "flex" }}>
            <button className="btn ghost" onClick={() => setRows(r => [...r, { id: "", name: "", emoji: "•", colour: "#5FAE7E", status: "active" }])}>Add area</button>
            <button className="btn do" onClick={save}>Save</button>
            <button className="btn ghost" onClick={() => setEditing(false)}>Cancel</button>
          </div>
          <p className="where" style={{ fontSize: 12 }}>↑↓ sets the order on the All page. ✕ removes an area that has no tasks. An area with tasks can only be archived. Removing happens on Save.</p>
        </div>}
    </div>);
}

// ---------- Inbox ----------
function Inbox({ reload: reloadToday }: { reload: () => void }) {
  const [items, reload] = useLive<{ file: string; what: string; captured?: string; suggested?: string; due?: string }[]>("/api/inbox");
  const [text, setText] = useState("");
  const remove = async (file: string) => {
    try { await api(`/api/inbox/${encodeURIComponent(file)}`, { method: "DELETE", body: {} }); toast("Moved to the Trash."); reload(); reloadToday(); }
    catch (e) { toast((e as Error).message, true); }
  };
  const add = async (clean: string, due?: string) => {
    if (!clean) return;
    try { await api("/api/inbox", { body: { text: clean, due } }); setText(""); toast(due ? `In the inbox, due ${dueLabel(due)}.` : "In the inbox. /pond dump sorts it with your brain dump."); reload(); reloadToday(); }
    catch (e) { toast((e as Error).message, true); }
  };
  useEffect(() => { document.getElementById("cap")?.focus(); }, []);
  return (
    <section className="list" style={{ maxWidth: 760 }}>
      <form className="capture" onSubmit={e => e.preventDefault()}>
        <TitleInput id="cap" value={text} onChange={setText} onCommit={add} submitLabel="Add" placeholder="Anything on your mind. Try “call Dana tom”" />
      </form>
      <h2>Waiting to be sorted<small>{items?.length ?? 0} items · /pond dump sorts them</small></h2>
      {items?.length === 0 && <div className="empty">Inbox is empty.</div>}
      {items?.map(i => (
        <div className="row" key={i.file} style={{ gridTemplateColumns: "1fr auto auto" }}>
          <div className="t" dir="auto"><Linkify text={i.what} /><small>{i.file}</small></div>
          <span>{i.due && <span className="chip">{dueLabel(i.due)}</span>} {i.suggested && i.suggested !== "?" ? <span className="chip">{i.suggested}</span> : null}</span>
          <ConfirmBtn className="x" label="Delete" sure="Delete?" onConfirm={() => remove(i.file)} />
        </div>))}
    </section>);
}

// ---------- quick capture (⌃⌥P panel in the Mac app, ⌘K inside Pond) ----------
function Capture({ onClose, onAdded }: { onClose?: () => void; onAdded?: () => void } = {}) {
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "saving" | "done" | "err">("idle");
  const close = onClose ?? (() => { const w = (window as any).webkit?.messageHandlers?.pond; w ? w.postMessage("close") : window.close(); });
  useEffect(() => {
    if (!onClose) document.documentElement.classList.add("capture-mode");
    const f = () => document.getElementById("qc")?.focus(); f(); addEventListener("focus", f);
    const k = (e: KeyboardEvent) => e.key === "Escape" && close(); addEventListener("keydown", k);
    return () => { removeEventListener("focus", f); removeEventListener("keydown", k); };
  }, []);
  const [saved, setSaved] = useState<string | undefined>();
  const add = async (clean: string, due?: string) => {
    if (!clean || state === "saving") return;
    setState("saving");
    try { await api("/api/inbox", { body: { text: clean, due } }); setSaved(due); setState("done"); setText(""); onAdded?.(); setTimeout(() => { setState("idle"); close(); }, 900); }
    catch { setState("err"); }
  };
  return (
    <div className="qc">
      <div className="qc-h"><img src="/logo.svg" alt="" /><span>Pond inbox</span><small>Enter to add · Esc to close</small></div>
      <form onSubmit={e => e.preventDefault()}>
        <TitleInput id="qc" value={text} onChange={v => { setText(v); if (state === "err") setState("idle"); }} onCommit={add} onCancel={close} placeholder="Anything on your mind. Try “call Dana tom”" />
      </form>
      <p className={`qc-s ${state}`}>{state === "done" ? `Added${saved ? `, due ${dueLabel(saved)}` : ""}. /pond dump sorts it.` : state === "err" ? "Couldn't save. Is Pond running?" : " "}</p>
    </div>);
}

// ---------- search (⌘F) ----------
type Hit = { id: string; title: string; area: string; status: Task["status"]; due?: string; done?: string; snippet: string };
function Search({ areas, onPick, onClose }: { areas: Area[]; onPick: (id: string) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [sel, setSel] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!q.trim()) { setHits(null); return; }
    const t = setTimeout(() => api<Hit[]>(`/api/search?q=${encodeURIComponent(q)}`).then(h => { setHits(h); setSel(0); }).catch(e => toast(e.message, true)), 120);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => { list.current?.querySelector(".sel")?.scrollIntoView({ block: "nearest" }); }, [sel]);
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") onClose();
    if (!hits?.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setSel(i => Math.min(i + 1, hits.length - 1)); }
    if (e.key === "ArrowUp") { e.preventDefault(); setSel(i => Math.max(i - 1, 0)); }
    if (e.key === "Enter") { e.preventDefault(); onPick(hits[sel].id); }
  };
  return (
    <div className="qc-modal" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="qc-card search">
        <div className="sr-box">
          <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M10.5 10.5l3.3 3.3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
          <input autoFocus value={q} onChange={e => setQ(e.target.value)} onKeyDown={key} placeholder="Search all tasks" dir="auto" aria-label="Search all tasks" />
          <small>↑↓ · Enter opens · Esc</small>
        </div>
        {hits && <div className="sr-list" ref={list} role="listbox">
          {hits.length === 0 && <p className="sr-none">No task matches “{q}”.</p>}
          {hits.map((h, i) => { const a = areaOf(areas, h.area); return (
            <button key={h.id} role="option" aria-selected={i === sel} className={`sr-row${i === sel ? " sel" : ""}${h.status !== "open" ? " closed" : ""}`}
              onMouseMove={() => setSel(i)} onClick={() => onPick(h.id)}>
              <i style={{ background: a.colour }} />
              <span className="sr-t" dir="auto">{h.title}{h.snippet && <small dir="auto">{h.snippet}</small>}</span>
              <span className="sr-m">{h.status === "open" ? (h.due ? dueLabel(h.due) : a.name) : `${h.status}${h.done ? ` ${fmtDay(h.done)}` : ""}`}</span>
            </button>); })}
        </div>}
      </div>
    </div>);
}

// ---------- shell ----------
const SCREENS = { "/": "today", "/all": "all", "/inbox": "inbox" } as const;
function App() {
  if (location.pathname === "/capture") return <><Defs /><Capture /></>;
  return <Main />;
}
const systemTheme = () => (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
function Main() {
  const [path, setPath] = useState<string>(location.pathname in SCREENS ? location.pathname : "/");
  const [d, reload, err] = useLive<TodayData>("/api/today");
  const [open, setOpen] = useState<string | null>(null);
  const [t, setToast] = useState<{ msg: string; err?: boolean } | null>(null);
  // Follows the system. The toggle overrides it until the system switches again; nothing is saved.
  const [theme, setTheme] = useState(systemTheme());
  toastSet = setToast;
  if (d?.dataDir) dataDir = d.dataDir;
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  useEffect(() => { const m = matchMedia("(prefers-color-scheme: dark)"); const f = () => setTheme(systemTheme()); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, []);
  useEffect(() => { api("/api/usage", { body: { screen: SCREENS[path as keyof typeof SCREENS] } }).catch(() => {}); }, [path]);
  useEffect(() => { const p = () => setPath(location.pathname in SCREENS ? location.pathname : "/"); addEventListener("popstate", p); return () => removeEventListener("popstate", p); }, []);
  const go = (p: string) => { history.pushState(null, "", p); setPath(p); setOpen(null); };
  const [cap, setCap] = useState(false);
  const [find, setFind] = useState(false);
  const [focus, setFocus] = useState<{ id: string; key: number } | null>(null);
  const pick = (id: string) => { setFind(false); if (path !== "/all") { history.pushState(null, "", "/all"); setPath("/all"); } setOpen(null); setFocus({ id, key: Date.now() }); };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      if (e.key.toLowerCase() === "k") { e.preventDefault(); setFind(false); setCap(true); }
      if (e.key.toLowerCase() === "f") { e.preventDefault(); setCap(false); setFind(true); }
    };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, []);
  return (
    <>
      <Defs />
      <header><div className="bar">
        <button className="brand" onClick={() => go("/")} aria-label="Pond, go to Today" title="Today"><img src="/logo.svg" alt="" /><span>Pond</span></button>
        <nav>
          <button aria-current={path === "/" ? "page" : undefined} onClick={() => go("/")}>Today</button>
          <button aria-current={path === "/all" ? "page" : undefined} onClick={() => go("/all")}>All</button>
          <button aria-current={path === "/inbox" ? "page" : undefined} onClick={() => go("/inbox")}>Inbox{d && d.inboxCount > 0 && <span className="count">{d.inboxCount}</span>}</button>
        </nav>
        <button className="theme" onClick={() => setFind(true)} aria-label="Search all tasks" title="Search (⌘F)">
          <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M10.5 10.5l3.3 3.3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg></button>
        <button className="theme" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label="Switch light or dark">{theme === "dark" ? "☀" : "☾"}</button>
      </div></header>
      <main>
        {err && <div className="stale">Pond can't read its files right now: {err}</div>}
        {path === "/" && d && <Today d={d} reload={reload} open={open} setOpen={setOpen} />}
        {path === "/all" && <All reload={reload} focus={focus} />}
        {path === "/inbox" && <Inbox reload={reload} />}
      </main>
      {cap && <div className="qc-modal" onMouseDown={e => e.target === e.currentTarget && setCap(false)}><div className="qc-card"><Capture onClose={() => setCap(false)} onAdded={reload} /></div></div>}
      {find && <Search areas={d?.areas ?? []} onPick={pick} onClose={() => setFind(false)} />}
      {t && <div className={`toast${t.err ? " err" : ""}`} role="status">{t.msg}</div>}
    </>
  );
}
try { localStorage.removeItem("theme"); } catch {} // old saved choice used to pin the theme
document.documentElement.dataset.theme = systemTheme();
createRoot(document.getElementById("root")!).render(<App />);
