"use client";
import "./crm.css";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { Drawer } from "@/components/ui/Drawer";
import { FilePreview } from "@/components/ui/FilePreview";
import { DetailsButton, useDetails, type Details, type DetailRow } from "@/components/ui/DetailsPanel";
import { quickLog, setActionState, setFilePinned, setTaskDone } from "@/lib/crmActions";
import { snoozeUntil, visibleActions, type ActionState, type NextAction } from "@/lib/nextActions";
import type { Strength, Touch } from "@/lib/relationship";
import type { BladeSeg, Journey } from "@/lib/journey";
import { blade } from "@/lib/journey";
import type { ActItem } from "@/lib/engagementV2";
import type { FileRow, Task } from "@/lib/types";
import { term } from "@/lib/terms";

/* Building blocks of the Forge CRM pages (design/mockups/crm-blend-forge.html). Tokens only; prefix crm-. */

const TONE: Record<string, string> = { red: "var(--sl-red)", amber: "var(--sl-amber)", lime: "var(--sl-lime)", gold: "var(--sl-yellow)", blue: "var(--sl-blue-soft)" };
const mon = (d: string) => new Date(d.length === 10 ? `${d}T12:00:00` : d);
export const shortDay = (d: string) => mon(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
export const avatarIni = (name: string) => name.replace(/^(Dr|Mr|Mrs|Ms)\.?\s+/i, "").split(/\s+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
/** One of five avatar tints, stable per id. */
export const avatarTint = (id: string) => `crm-t${[...id].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 5}`;

/* ---------- Relationship strength ---------- */

/** Five rising bars lit by the score (Champion / Warm / Cooling / Going Cold). */
export function StrengthBars({ s, label = true }: { s: Pick<Strength, "score" | "bars" | "color" | "tier">; label?: boolean }) {
  return (
    <span className="crm-rs" style={{ "--rc": s.color } as React.CSSProperties} title={`${s.tier} · ${s.score} / 100`}>
      <span className="crm-rs-b" aria-label={`Relationship ${s.score} of 100`}>{[1, 2, 3, 4, 5].map((k) => <i key={k} className={k <= s.bars ? "on" : ""} />)}</span>
      {label && <span className="crm-rs-l">{s.tier}</span>}
    </span>
  );
}

const KIND_LABEL: Record<Touch["kind"], string> = { email: "Email", meeting: "Meeting", call: "Call", note: "Note", message: "Portal Message", upload: "Upload", doc: "Document" };
/** The Details panel behind a strength score: the rule, the parts, and the recent touches. */
export function strengthDetails(name: string, s: Strength, touches: Touch[]): Details {
  const recent = [...touches].sort((a, b) => mon(b.at).getTime() - mon(a.at).getTime()).slice(0, 20);
  return {
    title: "Relationship Strength", number: `${s.score} / 100`, sub: s.summary, color: s.color,
    description: <span><b>{name}</b> · {s.tier}. Recency {s.parts.recency} / 50 + Touches {s.parts.frequency} / 40 + Open Work {s.parts.open} / 10.</span>,
    rows: recent.map((t, i) => ({ id: `${t.at}-${i}`, title: t.title || KIND_LABEL[t.kind], sub: KIND_LABEL[t.kind], value: shortDay(t.at), group: KIND_LABEL[t.kind] })),
    empty: "No emails, meetings, messages or notes in the last 180 days.",
  };
}

/** Big strength box (contact page): score, tier bars, last touch and a touches-per-week line. Tap for the details. */
export function StrengthCard({ name, s, touches }: { name: string; s: Strength; touches: Touch[] }) {
  const d = useDetails(() => strengthDetails(name, s, touches), { title: "Relationship Strength", color: s.color });
  const mx = Math.max(1, ...s.weekly);
  const pts = s.weekly.map((v, i) => `${((i / 11) * 100).toFixed(1)},${(44 - (v / mx) * 40).toFixed(1)}`).join(" ");
  return (
    <div className="crm-str" role="button" tabIndex={0} {...d.attrs} onClick={d.open} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); d.open(); } }}
      style={{ "--rc": s.color } as React.CSSProperties} aria-label={`Relationship Strength ${s.score}. Tap for details.`}>
      <div className="crm-str-h"><span className="crm-eb">Relationship Strength</span><StrengthBars s={s} /></div>
      <div className="crm-str-n"><b>{s.score}</b><span>/ 100 · {s.summary.split(" · ")[0].replace(/^Last touch /, "last touch ")}</span></div>
      <svg className="crm-spark" viewBox="0 0 100 46" preserveAspectRatio="none" aria-hidden><polyline points={pts} fill="none" stroke={s.color} strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg>
      <div className="crm-str-f">Touches Per Week · 12 Weeks{s.tier === "Going Cold" && <b> · Reach Out This Week</b>}<span className="crm-more">Details ›</span></div>
      {d.panel}
    </div>
  );
}

/* ---------- Next Best Actions ---------- */

const SESSION = "sl-nba-session";
function sessionStates(): ActionState[] { try { return JSON.parse(sessionStorage.getItem(SESSION) || "[]"); } catch { return []; } }
function saveSession(list: ActionState[]) { try { sessionStorage.setItem(SESSION, JSON.stringify(list)); } catch { /* private mode */ } }

export type NbaHandlers = { onNote?: (about?: string) => void; onEditCompany?: () => void };
/** Suggested next steps with a real primary button and Not Now (snooze a week). Shows 3; See All opens the rest. */
export function NextBestActions({ actions, saved, today, handlers = {}, max = 3 }: { actions: NextAction[]; saved: ActionState[]; today: string; handlers?: NbaHandlers; max?: number }) {
  const [local, setLocal] = useState<ActionState[]>([]);
  const [gone, setGone] = useState<string[]>([]);
  const router = useRouter(); const toast = useToast();
  useEffect(() => setLocal(sessionStates()), []);
  const shown = useMemo(() => visibleActions(actions, [...saved, ...local], today).filter((a) => !gone.includes(a.key)), [actions, saved, local, today, gone]);

  async function mark(a: NextAction, state: "done" | "snoozed") {
    setGone((g) => [...g, a.key]);
    const until = state === "snoozed" ? snoozeUntil(today) : null;
    const r = await setActionState(a.key, state, until);
    if (!r.ok) { // pending migration: keep it for this browser session
      const next = [...sessionStates().filter((s) => s.action_key !== a.key), { action_key: a.key, state, until }];
      saveSession(next); setLocal(next);
    }
    toast(state === "snoozed" ? "Snoozed For A Week" : "Marked Done");
  }
  async function run(a: NextAction) {
    const d = a.do;
    if (d.kind === "href") return router.push(d.href);
    if (d.kind === "mail") { window.location.href = `mailto:${d.to}${d.subject ? `?subject=${encodeURIComponent(d.subject)}` : ""}`; return; }
    if (d.kind === "note") return handlers.onNote?.(d.about);
    if (d.kind === "edit-company") return handlers.onEditCompany?.();
    if (d.kind === "task-done") {
      const r = await setTaskDone(d.taskId, true);
      if (!r.ok) return toast(r.error, true);
      setGone((g) => [...g, a.key]); toast("Marked Done"); router.refresh();
    }
  }
  const all = (): Details => ({ title: "Next Best Actions", number: shown.length, rows: shown.map((a) => ({ id: a.key, title: a.text, sub: a.eyebrow, initials: "!", pill: { text: a.eyebrow.split(" ")[0], tone: a.tone === "gold" ? "gold" : a.tone }, href: a.href ?? (a.do.kind === "href" ? a.do.href : undefined) } as DetailRow)), empty: "Nothing to do right now." });
  if (!shown.length) return <p className="crm-empty"><Icon name="check" size={15} /> All Caught Up</p>;
  return (
    <>
      <div className="crm-nba">
        {shown.slice(0, max).map((a) => (
          <div key={a.key} className="crm-na" style={{ "--c": TONE[a.tone] } as React.CSSProperties}>
            <span className="crm-eb">{a.eyebrow}</span>
            <p title={a.text}>{a.text}</p>
            <div className="crm-na-b">
              <button type="button" className="btn sm primary" onClick={() => run(a)}>{a.button}</button>
              <button type="button" className="btn sm" onClick={() => mark(a, "snoozed")}>Not Now</button>
            </div>
          </div>
        ))}
      </div>
      {shown.length > max && <div className="crm-see"><DetailsButton details={all} title="Next Best Actions" label={`See All ${shown.length}`} /></div>}
    </>
  );
}

/* ---------- Key People ---------- */

export type PersonCard = { id: string; name: string; title?: string | null; role?: string | null; s: Strength; href: string };
/** Overlapping avatars + the top people with their strength bars. */
export function KeyPeople({ people, show = 2, all }: { people: PersonCard[]; show?: number; all?: () => Details }) {
  const ct = term("contact");
  if (!people.length) return <p className="crm-empty">No {ct.inSentencePlural} yet.</p>;
  const stack = people.slice(0, 4);
  return (
    <div className="crm-kp">
      <div className="crm-stack">
        {stack.map((p) => <Link key={p.id} href={p.href} className={`crm-av ${avatarTint(p.id)}`} title={p.name}>{avatarIni(p.name)}</Link>)}
        {people.length > stack.length && (all ? <MoreAvatar n={people.length - stack.length} all={all} /> : <span className="crm-av crm-av-more">+{people.length - stack.length}</span>)}
      </div>
      <div className="crm-list">
        {people.slice(0, show).map((p) => (
          <Link key={p.id} href={p.href} className="crm-li">
            <span className="crm-li-t"><small>{p.role || p.title || ct.singular}</small><b className="ell" title={p.name}>{p.name}{p.title ? ` · ${p.title}` : ""}</b></span>
            <StrengthBars s={p.s} label={false} />
          </Link>
        ))}
      </div>
    </div>
  );
}
function MoreAvatar({ n, all }: { n: number; all: () => Details }) {
  const d = useDetails(all, { title: term("contact").plural });
  return <><button type="button" className="crm-av crm-av-more" onClick={d.open} aria-label={`${n} More`}>+{n}</button>{d.panel}</>;
}

/* ---------- Money / key-value list ---------- */
export function KvList({ rows }: { rows: { k: string; v: React.ReactNode; color?: string; title?: string }[] }) {
  return <dl className="crm-kv">{rows.map((r) => <div key={r.k}><dt>{r.k}</dt><dd style={r.color ? { color: r.color } : undefined} title={r.title}>{r.v}</dd></div>)}</dl>;
}

/* ---------- Engagement Journey ---------- */
export function JourneyList({ j, upTo = 6 }: { j: Journey; upTo?: number }) {
  return (
    <ol className="crm-jr">
      {j.stages.slice(0, upTo).map((s) => (
        <li key={s.stage} className={s.state === "done" ? "d" : s.state === "current" ? "c" : ""}>
          <i aria-hidden /><span className="ell">{s.stage}</span>
          <time>{s.state === "current" ? "Now" : s.state === "done" && s.date ? shortDay(s.date) : ""}</time>
        </li>
      ))}
    </ol>
  );
}

/* ---------- Tasks: Due From Us / Due From Client ---------- */
export const isClientTask = (t: Pick<Task, "client_action" | "status">) => t.client_action || t.status === "Waiting On Client";
export function TasksCard({ tasks, today, who, setWho, limit = 5, fullHref }: { tasks: Task[]; today: string; who: "us" | "them"; setWho: (w: "us" | "them") => void; limit?: number; fullHref?: string }) {
  const router = useRouter(); const toast = useToast();
  const [flip, setFlip] = useState<Record<string, boolean>>({});
  const doneOf = (t: Task) => flip[t.id] ?? t.status === "Done";
  const list = tasks.filter((t) => (who === "them") === isClientTask(t))
    .sort((a, b) => Number(doneOf(a)) - Number(doneOf(b)) || (a.due_date ?? "9").localeCompare(b.due_date ?? "9"));
  async function toggle(t: Task) {
    const v = !doneOf(t);
    setFlip((f) => ({ ...f, [t.id]: v }));
    const r = await setTaskDone(t.id, v);
    if (!r.ok) { setFlip((f) => ({ ...f, [t.id]: !v })); return toast(r.error, true); }
    router.refresh();
  }
  const when = (t: Task) => {
    if (doneOf(t)) return { text: "Done", cls: "" };
    if (!t.due_date) return { text: "No Date", cls: "" };
    if (t.due_date < today) {
      const n = Math.round((mon(today).getTime() - mon(t.due_date).getTime()) / 86_400_000);
      return { text: isClientTask(t) ? `Waiting ${n}d` : `${n}d Late`, cls: "bad" };
    }
    return { text: t.due_date === today ? "Today" : shortDay(t.due_date), cls: t.due_date === today ? "bad" : "" };
  };
  return (
    <>
      <div className="crm-seg" role="group" aria-label="Whose Tasks">
        <button type="button" aria-pressed={who === "us"} onClick={() => setWho("us")}>Due From Us {tasks.filter((t) => !isClientTask(t) && !doneOf(t)).length}</button>
        <button type="button" aria-pressed={who === "them"} onClick={() => setWho("them")}>Due From Client {tasks.filter((t) => isClientTask(t) && !doneOf(t)).length}</button>
      </div>
      {list.length ? <div className="crm-tasks">
        {list.slice(0, limit).map((t) => { const w = when(t); return (
          <button key={t.id} type="button" className={`crm-tk ${doneOf(t) ? "done" : ""}`} onClick={() => toggle(t)} aria-pressed={doneOf(t)}>
            <i className="crm-cb" aria-hidden>{doneOf(t) ? "✓" : ""}</i><span className="crm-tk-t">{t.title}</span><em className={`crm-chip ${w.cls}`}>{w.text}</em>
          </button>); })}
      </div> : <p className="crm-empty">Nothing {who === "us" ? "on our list" : "waiting on the client"}.</p>}
      {list.length > limit && fullHref && <div className="crm-see"><Link className="btn sm ghost" href={fullHref}>See All {list.length} ›</Link></div>}
    </>
  );
}

/* ---------- Files (Pinned Files, Deliverables) ---------- */

/** Pinned files: ones pinned (once the pending migration is applied), else the key files picked automatically. */
export function pinnedFiles(files: (FileRow & { pinned?: boolean })[]): { list: FileRow[]; auto: boolean } {
  const pinned = files.filter((f) => f.pinned);
  if (pinned.length) return { list: pinned, auto: false };
  const key = /proposal|agreement|contract|engagement letter|summary|inventory|report|findings/i;
  const pick = files.filter((f) => f.file_role === "Deliverable" || key.test(f.name)).slice(0, 4);
  return { list: pick.length ? pick : files.slice(0, 4), auto: true };
}
const FILE_C = (f: FileRow) => (f.file_role === "Deliverable" ? "var(--sl-lime)" : f.file_role === "Client Upload" ? "var(--sl-blue-soft)" : "var(--sl-yellow-ink)");
export function FileChips({ files, sub, pinnable = false, pins = {} }: { files: (FileRow & { pinned?: boolean })[]; sub?: (f: FileRow) => string; pinnable?: boolean; pins?: Record<string, boolean> }) {
  const [open, setOpen] = useState<FileRow | null>(null);
  const [local, setLocal] = useState<Record<string, boolean>>(pins);
  const toast = useToast(); const router = useRouter();
  const isPinned = (f: FileRow & { pinned?: boolean }) => local[f.id] ?? !!f.pinned;
  async function pin(f: FileRow & { pinned?: boolean }) {
    const v = !isPinned(f);
    setLocal((p) => ({ ...p, [f.id]: v }));
    const r = await setFilePinned(f.id, v);
    if (!r.ok) return toast(r.missing ? (v ? "Pinned For Now (Saving Pins Needs The Pending Update)" : "Unpinned For Now") : r.error, !r.missing);
    toast(v ? "Pinned" : "Unpinned"); router.refresh();
  }
  return (
    <>
      <div className="crm-files">
        {files.map((f) => (
          <button key={f.id} type="button" className="crm-fc" onClick={() => setOpen(f)} title={f.name}>
            <span className="crm-ib" style={{ color: FILE_C(f) }}><Icon name="doc" size={16} /></span>
            <span className="crm-fc-t"><b className="ell">{f.name.replace(/\.[a-z0-9]{2,4}$/i, "")}</b><small className="ell">{sub ? sub(f) : shortDay(f.created_at)}</small></span>
            {pinnable && isPinned(f) && <span className="crm-pin" aria-label="Pinned"><Icon name="pin" size={13} /></span>}
          </button>
        ))}
      </div>
      {open && <Drawer title={open.name} onClose={() => setOpen(null)} autoDraft={false}
        footer={pinnable ? <button type="button" className="btn" onClick={() => pin(open)}><Icon name="pin" />{isPinned(open) ? "Unpin" : "Pin"}</button> : undefined}>
        <KvList rows={[{ k: "Shared With Client", v: open.visibility === "Shared With Client" ? "Yes" : "No" }, { k: "Added", v: shortDay(open.created_at) }, ...(open.uploaded_by_name ? [{ k: "By", v: open.uploaded_by_name }] : [])]} />
        <div style={{ marginTop: 12 }}><FilePreview file={open} /></div>
      </Drawer>}
    </>
  );
}

export type Deliverable = { name: string; state: "Done" | "Draft" | "Not Started"; file?: FileRow };
/** Planned deliverables (from the engagement's services) matched to files marked Deliverable. */
export function deliverablesOf(planned: string[], files: FileRow[]): Deliverable[] {
  const dl = files.filter((f) => f.file_role === "Deliverable");
  const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3);
  const used = new Set<string>();
  const out: Deliverable[] = planned.map((name) => {
    const w = words(name);
    const f = dl.find((x) => !used.has(x.id) && w.some((k) => x.name.toLowerCase().includes(k)));
    if (f) used.add(f.id);
    return { name, file: f, state: f ? (f.visibility === "Shared With Client" ? "Done" : "Draft") : "Not Started" };
  });
  for (const f of dl) if (!used.has(f.id)) out.push({ name: f.name.replace(/\.[a-z0-9]{2,4}$/i, ""), file: f, state: f.visibility === "Shared With Client" ? "Done" : "Draft" });
  return out;
}
export function Deliverables({ items }: { items: Deliverable[] }) {
  const [open, setOpen] = useState<FileRow | null>(null);
  if (!items.length) return <p className="crm-empty">No deliverables planned.</p>;
  return (
    <>
      <div className="crm-files">
        {items.map((d) => (
          <button key={d.name} type="button" className="crm-fc" disabled={!d.file} onClick={() => d.file && setOpen(d.file)} title={d.name}>
            <span className="crm-ib" style={{ color: d.state === "Done" ? "var(--sl-lime)" : d.state === "Draft" ? "var(--sl-yellow-ink)" : "var(--sl-faint)" }}><Icon name="doc" size={16} /></span>
            <span className="crm-fc-t"><b className="ell">{d.name}</b><small>{d.state}</small></span>
          </button>
        ))}
      </div>
      {open && <Drawer title={open.name} onClose={() => setOpen(null)} autoDraft={false}><FilePreview file={open} /></Drawer>}
    </>
  );
}

/* ---------- Activity + Quick Log ---------- */

const ACT: Record<string, string> = { comm: "mail", meeting: "calendar", note: "note", message: "msg", answers: "check", uploads: "upload", doc: "doc", task: "list" };
const LOG_TYPES = ["Call", "Email", "Meeting", "Note"] as const;
export function ActivityFeed({ items, limit = 6, log, fullHref }: { items: ActItem[]; limit?: number; log?: { companyId: string; engagementId?: string | null; who?: string | null; today: string }; fullHref?: string }) {
  const [type, setType] = useState<(typeof LOG_TYPES)[number]>("Call");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter(); const toast = useToast();
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!log || !text.trim()) return;
    setBusy(true);
    const r = await quickLog({ ...log, type, text });
    setBusy(false);
    if (!r.ok) return toast(r.error, true);
    setText(""); toast(`${type} Logged`); router.refresh();
  }
  const list = items.filter((a) => !a.upcoming).slice(0, limit);
  return (
    <>
      {log && <form className="crm-qlog" onSubmit={submit} data-noautodraft>
        <div className="crm-qlog-ty" role="group" aria-label="Log Type">{LOG_TYPES.map((t) => <button key={t} type="button" aria-pressed={type === t} onClick={() => setType(t)}>{t}</button>)}</div>
        <div className="crm-qlog-in">
          <label className="sr-only" htmlFor={`ql-${log.companyId}`}>Quick Log</label>
          <input id={`ql-${log.companyId}`} className="inp" value={text} onChange={(e) => setText(e.target.value)} placeholder={log.who ? `e.g. Talked with ${log.who.split(" ")[0]}…` : "What happened?"} maxLength={2000} />
          <button className="btn sm primary" type="submit" disabled={busy || !text.trim()}>{busy ? "…" : "Log"}</button>
        </div>
      </form>}
      {list.length ? <div className="crm-feed">
        {list.map((a) => (
          <div key={a.key} className="crm-fi">
            <span className="crm-ib"><Icon name={ACT[a.source] ?? "note"} size={16} /></span>
            <span className="crm-fi-t"><b>{a.title}</b>{a.sub && <small>{a.sub}</small>}</span>
            <time>{shortDay(a.at)}</time>
          </div>
        ))}
      </div> : <p className="crm-empty">Nothing logged yet.</p>}
      {fullHref && items.length > limit && <div className="crm-see"><Link className="btn sm ghost" href={fullHref}>See All ›</Link></div>}
    </>
  );
}

/* ---------- Needs Your OK ---------- */
export type OkItem = { id: string; who: string; what: string; href: string; action: string };
export function NeedsOk({ items }: { items: OkItem[] }) {
  if (!items.length) return <p className="crm-empty"><Icon name="check" size={15} /> Nothing Waiting</p>;
  return (
    <div className="crm-list">
      {items.slice(0, 4).map((r) => (
        <div key={r.id} className="crm-li">
          <span className={`crm-av sm ${avatarTint(r.who)}`} aria-hidden>{avatarIni(r.who)}</span>
          <span className="crm-li-t"><b className="ell">{r.who}</b><small className="ell" title={r.what}>{r.what}</small></span>
          <Link className="btn sm primary" href={r.href}>{r.action}</Link>
        </div>
      ))}
    </div>
  );
}

/* ---------- Telemetry Blade ---------- */

/** The engagement progress blade: stages sized by plan, done = green, current = gold fill with a glowing tip, late = red hatch. */
export function TelemetryBlade({ j, pct, hud, big = false, onStage }: { j: Journey; pct: number; hud?: { title: string; sub?: string }; big?: boolean; onStage?: (i: number) => void }) {
  const b = blade(j, pct);
  const seg = (s: BladeSeg) => (
    <span key={s.stage} className={`crm-bl-s ${s.kind}`} style={{ left: `calc(${s.left}% + 1px)`, width: `calc(${s.width}% - 2px)` }}>
      {s.kind === "current" && <b style={{ width: `${s.fill ?? 0}%` }} />}
    </span>
  );
  return (
    <div className={`crm-bl ${big ? "big" : ""}`} style={{ "--x": `${b.tip}%` } as React.CSSProperties}>
      {big && hud && <div className="crm-bl-hud">{hud.title}{hud.sub && <small>{hud.sub}</small>}</div>}
      {big && <div className="crm-bl-hl" aria-hidden />}
      {big && <div className="crm-bl-plan" aria-hidden><em>Plan</em>{b.ticks.map((t, i) => <i key={i} style={{ left: `${t}%` }} className={Math.abs(b.slips[i].actual - t) > 0.5 ? "off" : ""} />)}</div>}
      <div className="crm-bl-track" role="img" aria-label={`${j.stages[j.current].stage} · ${Math.round(pct)}%`}>
        {b.segs.map(seg)}
        {b.segs.filter((s) => s.late).map((s) => <span key={`${s.stage}-late`} className="crm-bl-late" style={{ left: `${s.late!.left}%`, width: `calc(${s.late!.width}% - 1px)` }} />)}
        <span className="crm-bl-run" style={{ width: `${b.tip}%` }}><b /></span>
      </div>
      {big && b.segs.filter((s) => s.late).map((s) => <span key={`${s.stage}-lbl`} className="crm-bl-ovl" style={{ left: `${s.late!.left + s.late!.width}%` }}>+{s.late!.days}d</span>)}
      {big && <div className="crm-stg">
        {j.stages.map((s, i) => (
          <button key={s.stage} type="button" className={s.state === "done" ? "d" : s.state === "current" ? "c" : ""} onClick={() => onStage?.(i)}>
            <span className="ell">{s.stage}{s.state === "done" ? " ✓" : ""}</span>
            <small>{s.lateDays && s.state !== "todo" ? `+${s.lateDays}d · ` : ""}{s.date ? shortDay(s.date) : "—"}</small>
          </button>
        ))}
      </div>}
    </div>
  );
}

/** Mini tab strip used inside a card (Intelligence / Vendors / …). */
export function CardTabs<K extends string>({ tabs, on, set }: { tabs: { key: K; label: string; count?: number }[]; on: K; set: (k: K) => void }) {
  return (
    <div className="crm-tabs" role="tablist">
      {tabs.map((t) => <button key={t.key} type="button" role="tab" aria-selected={on === t.key} onClick={() => set(t.key)}>{t.label}{t.count != null && <span>{t.count}</span>}</button>)}
    </div>
  );
}
