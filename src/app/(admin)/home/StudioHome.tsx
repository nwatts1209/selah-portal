"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Tiles, RearrangeButton, type TileDef } from "@/components/ui/Tiles";
import { KpiTile } from "@/components/ui/KpiTile";
import { DetailsButton, KpiGroup, type DetailRow } from "@/components/ui/DetailsPanel";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { Icon } from "@/components/ui/Icon";
import { openPalette } from "@/components/ui/CommandPalette";
import { useToast } from "@/components/ui/Toast";
import { Mono, Ring, Spark, StudioHead, monoOf, stageColor, stageShort } from "@/components/studio/Studio";
import { saveRecord } from "@/lib/actions";
import { docRow, engagementRow, taskRow } from "@/lib/details";
import { expectedValue } from "../engagements/EngagementsView";
import { intakePct } from "../companies/CompaniesView";
import type { Company, Contact, Engagement, Meeting, Task } from "@/lib/types";
import type { InkNote } from "@/lib/ink";
import { InkNotesCard } from "@/components/ink/InkNotesCard";
import { openQuickCapture } from "@/components/ink/QuickCapture";
import { STAGES, fmtDate, fmtTime, money } from "@/lib/types";
import { term } from "@/lib/terms";

type Doc = { id: string; number: string | null; title: string | null; doc_type: string; status: string; total: number | null; balance_due: number | null; amount_paid: number | null; issue_date: string | null; due_date: string | null; company_id: string | null };
export type HomeFinding = { engagement_id: string; annual_impact: number | null; status: string; created_at?: string | null };
type Need = { key: string; icon: string; color: string; title: string; sub: string; href: string; late?: boolean; task?: Task };

/** River hours: 8 AM to 6 PM. */
const H0 = 8, H1 = 18;
/** Where each stage sits on the constellation path (Main.dc.html). */
const SPOTS: [number, number][] = [[9, 66], [22, 44], [36, 76], [50, 54], [65, 32], [79, 42], [91, 66]];
const shortMoney = (n: number) => (n >= 1000 ? `$${(n / 1000).toFixed(n >= 100000 ? 0 : 1)}K` : money(n));

/**
 * iPad Studio Home (design/mockups/ipad/Main.dc.html): Today River, Money rings, Needs You, the stage constellation and
 * a flip Savings tile and Ink Notes (Apple Pencil, Phase 4). Every card is a tile (Rearrange Tiles, resize).
 */
export function StudioHome({ userName, engagements, companies, contacts, docs, tasks, meetings, findings, inkNotes }: {
  userName: string; engagements: Engagement[]; companies: Company[]; contacts: Contact[]; docs: Doc[]; tasks: Task[]; meetings: Meeting[]; findings: HomeFinding[];
  /** null until the Phase 4 migration (ink_notes) is applied: the tile stays hidden. */
  inkNotes: InkNote[] | null;
}) {
  const [editing, setEditing] = useState(false);
  const [day, setDay] = useState(0);
  const [doneIds, setDoneIds] = useState<string[]>([]);
  const router = useRouter(); const toast = useToast();
  const co = term("company"), ct = term("contact"), eng = term("engagement"), inv = term("invoice"), fnd = term("finding");
  const coById = useMemo(() => Object.fromEntries(companies.map((c) => [c.id, c])), [companies]);
  const engById = useMemo(() => Object.fromEntries(engagements.map((e) => [e.id, e])), [engagements]);
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const first = userName.split(/[\s@]/)[0];
  const hour = now.getHours();
  const greet = `${hour < 12 ? "Good Morning" : hour < 17 ? "Good Afternoon" : "Good Evening"}${first ? `, ${first.charAt(0).toUpperCase()}${first.slice(1)}` : ""}`;

  // ---- Today River
  const dayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + day);
  const dayLabel = day === 0 ? "Today" : day === 1 ? "Tomorrow" : dayDate.toLocaleDateString("en-US", { weekday: "long" });
  const dayMeetings = meetings.filter((m) => m.scheduled_at && new Date(m.scheduled_at).toDateString() === dayDate.toDateString());
  const nowPct = Math.max(0, Math.min(100, ((hour + now.getMinutes() / 60 - H0) / (H1 - H0)) * 100));
  const upNext = meetings.find((m) => m.scheduled_at && new Date(m.scheduled_at).getTime() + (m.duration_minutes ?? 30) * 6e4 > now.getTime());
  const meetHref = (m: Meeting) => (m.engagement_id ? `/engagements/${m.engagement_id}?tab=activity&f=meeting` : m.company_id ? `/companies/${m.company_id}` : "/home");
  const river = (
    <div className="sh-card">
      <StudioHead title={`${dayLabel} River`} color="var(--sl-yellow)">
        <span className="st-pill" style={{ "--c": "var(--sl-yellow)" } as React.CSSProperties}>{dayMeetings.length} {dayMeetings.length === 1 ? "Meeting" : "Meetings"}</span>
        <span className="dayflip">
          <button className="btn sm" onClick={() => setDay((d) => Math.max(0, d - 1))} disabled={day === 0} aria-label="Earlier Day">‹</button>
          <button className="btn sm" onClick={() => setDay((d) => Math.min(13, d + 1))} disabled={day === 13} aria-label="Next Day">›</button>
        </span>
      </StudioHead>
      <div className="river">
        <div className="hrs" aria-hidden>{["8A", "10A", "12P", "2P", "4P", "6P"].map((h) => <span key={h}>{h}</span>)}</div>
        <div className="track" />
        {day === 0 && <><div className="past" style={{ width: `${nowPct}%` }} /><div className="now" style={{ left: `${nowPct}%` }} />
          <div className="nowl" style={{ left: `calc(${Math.min(nowPct, 84)}% + 6px)` }}>Now {fmtTime(now.toISOString())}</div></>}
        {dayMeetings.map((m, i) => {
          const d = new Date(m.scheduled_at!), start = d.getHours() + d.getMinutes() / 60, mins = m.duration_minutes ?? 60;
          const width = Math.max(20, (mins / 60 / (H1 - H0)) * 100);
          const left = Math.max(0, Math.min(100 - width, ((start - H0) / (H1 - H0)) * 100));
          const done = d.getTime() + mins * 6e4 < now.getTime(), next = m.id === upNext?.id;
          const c = next ? "var(--sl-yellow)" : done ? "var(--sl-blue-soft)" : i % 2 ? "var(--sl-violet)" : "var(--sl-blue-soft)";
          return <Link key={m.id} href={meetHref(m)} className={`ev ${done ? "done" : ""} ${next ? "next" : ""}`} style={{ left: `${left}%`, width: `${width}%`, top: i % 2 ? 94 : 38, "--c": c } as React.CSSProperties}>
            <small>{fmtTime(m.scheduled_at)}{done ? " · Done" : next ? " · Up Next" : ""}</small><b>{m.title}{m.company_id && coById[m.company_id] ? ` · ${coById[m.company_id].name}` : ""}</b></Link>;
        })}
        {!dayMeetings.length && <div className="empty">Nothing on the calendar {dayLabel === "Today" || dayLabel === "Tomorrow" ? dayLabel.toLowerCase() : `on ${dayLabel}`}.</div>}
      </div>
      {upNext && (() => {
        const e = upNext.engagement_id ? engById[upNext.engagement_id] : undefined, c = coById[upNext.company_id ?? e?.company_id ?? ""];
        const fs = findings.filter((f) => f.engagement_id === e?.id && f.status !== "Declined"), save = fs.reduce((a, f) => a + Number(f.annual_impact ?? 0), 0);
        const mins = Math.round((new Date(upNext.scheduled_at!).getTime() - now.getTime()) / 6e4);
        const when = mins <= 0 ? "Happening Now" : mins < 60 ? `In ${mins}m` : mins < 1440 ? `In ${Math.floor(mins / 60)}h ${mins % 60}m` : `${fmtDate(upNext.scheduled_at)} · ${fmtTime(upNext.scheduled_at)}`;
        return <div className="upnext">
          <Mono text={monoOf(c?.name ?? upNext.title)} color="var(--sl-yellow)" />
          <div className="grow"><div className="t">{c ? `${c.name} · ` : ""}{upNext.title}</div>
            <div className="s">{when}{fs.length ? ` · ${fs.length} ${fs.length === 1 ? fnd.singular : fnd.plural}` : ""}{save ? ` · ${shortMoney(save)} A Year` : ""}</div></div>
          <Link href={meetHref(upNext)} className="btn">Open</Link>
        </div>;
      })()}
    </div>
  );

  // ---- Money (this month)
  const month = today.slice(0, 7);
  const invoices = docs.filter((d) => d.doc_type === "invoice" && d.status !== "Void" && d.status !== "Draft");
  const monthInv = invoices.filter((d) => (d.issue_date ?? "").startsWith(month));
  const billed = monthInv.reduce((a, d) => a + Number(d.total ?? 0), 0);
  const collected = monthInv.reduce((a, d) => a + Number(d.amount_paid ?? 0), 0);
  const open = invoices.filter((d) => Number(d.balance_due ?? 0) > 0);
  const overdue = open.filter((d) => d.due_date && d.due_date < today);
  const openAmt = open.reduce((a, d) => a + Number(d.balance_due ?? 0), 0), overAmt = overdue.reduce((a, d) => a + Number(d.balance_due ?? 0), 0);
  const paidPct = billed ? (collected / billed) * 100 : 0, onTimePct = openAmt ? ((openAmt - overAmt) / openAmt) * 100 : 100;
  const moneyCard = (
    <div className="sh-card">
      <StudioHead title="Money" color="var(--sl-champagne)"><span className="st-meta">{now.toLocaleDateString("en-US", { month: "long" })}</span></StudioHead>
      <div className="money">
        <div className="rings">
          <Ring value={paidPct} size={132} stroke={10} color="var(--sl-champagne)" title={`${Math.round(paidPct)}% of this month's billing collected`} />
          <span style={{ position: "absolute", inset: 14 }}><Ring value={onTimePct} size={104} stroke={10} color="var(--sl-lime)" title={`${Math.round(onTimePct)}% of what's owed is not late`} /></span>
          <div className="mid"><b>{billed ? `${Math.round(paidPct)}%` : "—"}</b><small>Collected</small></div>
        </div>
        <div className="leg">
          <div><span style={{ "--c": "var(--sl-champagne)" } as React.CSSProperties}><i />Billed This Month</span><b>{money(billed)}</b></div>
          <div><span style={{ "--c": "var(--sl-champagne)" } as React.CSSProperties}><i />Collected</span><b>{money(collected)}</b></div>
          <div><span style={{ "--c": "var(--sl-lime)" } as React.CSSProperties}><i />Owed, Not Late</span><b>{money(openAmt - overAmt)}</b></div>
        </div>
      </div>
      {overdue.length > 0
        ? <DetailsButton title={`Overdue ${inv.plural}`} color="var(--sl-red)" label={`${overdue.length} Overdue · ${money(overAmt)}`}
            details={() => ({ number: money(overAmt), rows: [...overdue].sort((a, b) => (a.due_date ?? "").localeCompare(b.due_date ?? "")).map((d) => docRow(d, coById[d.company_id ?? ""]?.name, "balance", today)), fullHref: "/documents", fullLabel: `Open ${term("document").plural}` })} />
        : <span className="note">Nothing overdue.</span>}
    </div>
  );

  // ---- Needs You
  const active = engagements.filter((e) => e.status === "Active");
  const myTasks = tasks.filter((t) => !t.client_action && !doneIds.includes(t.id));
  const needs: Need[] = [
    ...overdue.map((d) => ({ key: `o${d.id}`, icon: "money", color: "var(--sl-red)", title: `${inv.singular} Overdue · ${money(d.balance_due)}`, sub: `${coById[d.company_id ?? ""]?.name ?? ""} · Due ${fmtDate(d.due_date)}`, href: `/documents?doc=${d.id}`, late: true })),
    ...myTasks.map((t) => ({ key: t.id, icon: "check", color: t.due_date && t.due_date < today ? "var(--sl-red)" : "var(--sl-yellow)", title: t.title, task: t, late: !!t.due_date && t.due_date < today,
      sub: `${t.due_date ? `${t.due_date < today ? "Late · " : ""}Due ${fmtDate(t.due_date)}` : "No Due Date"} · ${engById[t.engagement_id]?.name ?? ""}`, href: `/engagements/${t.engagement_id}?tab=activity&f=task` })),
    ...companies.filter((c) => !c.deleted_at && c.status === "Client" && intakePct(c) < 100).map((c) => ({ key: `i${c.id}`, icon: "building", color: "var(--sl-amber)", title: `Finish Intake For ${c.name}`, sub: `${intakePct(c)}% Collected`, href: `/companies/${c.id}` })),
    ...active.filter((e) => !e.primary_contact_id).map((e) => ({ key: `c${e.id}`, icon: "users", color: "var(--sl-blue-soft)", title: `Pick A Primary ${ct.singular}`, sub: e.name, href: `/engagements/${e.id}` })),
  ];
  async function complete(t: Task) {
    setDoneIds((d) => [...d, t.id]);
    const r = await saveRecord("engagement_tasks", t.id, { status: "Done" });
    if (!r.ok) { setDoneIds((d) => d.filter((x) => x !== t.id)); return toast(r.error, true); }
    toast(`${term("task").singular} Done`); router.refresh();
  }
  const needRows = (): DetailRow[] => needs.map((n) => ({ id: n.key, title: n.title, sub: n.sub, href: n.href, pill: n.late ? { text: "Late", tone: "red" } : undefined, group: n.task ? term("task").plural : n.icon === "money" ? inv.plural : "Setup" }));
  const needsCard = (
    <div className="sh-card">
      <StudioHead title="Needs You" color="var(--sl-red)">
        <span className="st-pill" style={{ "--c": needs.length ? "var(--sl-red)" : "var(--sl-lime)" } as React.CSSProperties}>{needs.length}</span>
        {needs.length > 5 && <DetailsButton title="Needs You" color="var(--sl-red)" details={() => ({ number: needs.length, rows: needRows(), groups: [inv.plural, term("task").plural, "Setup"] })} />}
      </StudioHead>
      <div className="needs">
        {needs.slice(0, 5).map((n) => (
          <div key={n.key} className="need-r">
            {n.task ? <input type="checkbox" onChange={() => complete(n.task!)} aria-label={`Mark ${n.title} done`} />
              : <span className="ico" style={{ "--c": n.color } as React.CSSProperties}><Icon name={n.icon} size={18} /></span>}
            <Link href={n.href} className="tx" style={{ color: "inherit", textDecoration: "none" }}><b>{n.title}</b><small style={n.late ? { color: "var(--sl-red)" } : undefined}>{n.sub}</small></Link>
          </div>
        ))}
        {!needs.length && <p className="note" style={{ margin: 0 }}>You&apos;re all caught up.</p>}
      </div>
    </div>
  );

  // ---- Where every engagement stands
  const pipeOpen = active.filter((e) => ["Lead", "Proposal"].includes(e.stage)).reduce((a, e) => a + expectedValue(e), 0);
  const constel = (
    <div className="sh-card">
      <StudioHead title={`Where Every ${eng.singular} Stands`} color="var(--sl-blue-soft)"><span className="st-meta">Open {shortMoney(pipeOpen)}</span></StudioHead>
      <div className="constel">
        <svg className="path" viewBox="0 0 420 178" preserveAspectRatio="none" width="100%" height="180" aria-hidden><path d="M14 120 C 80 70, 140 150, 210 110 S 340 60, 406 104" fill="none" stroke="var(--sl-champagne)" strokeOpacity=".4" strokeWidth="2" strokeDasharray="2 6" strokeLinecap="round" /></svg>
        {STAGES.map((s, i) => {
          const list = active.filter((e) => e.stage === s), v = list.reduce((a, e) => a + expectedValue(e), 0);
          return <Link key={s} href={`/engagements?stage=${encodeURIComponent(s)}`} className={list.length ? "" : "zero"} style={{ left: `${SPOTS[i][0]}%`, top: `${SPOTS[i][1]}%`, "--c": stageColor(s) } as React.CSSProperties}
            aria-label={`${s}: ${list.length} ${list.length === 1 ? eng.singular : eng.plural}`}>
            <Mono text={String(list.length)} color={stageColor(s)} size={38} round />
            <span className="l">{stageShort(s)}</span>{v > 0 && <small>{shortMoney(v)}</small>}
          </Link>;
        })}
      </div>
    </div>
  );

  // ---- Savings found (flip tile with the list behind it)
  const live = findings.filter((f) => f.status !== "Declined" && Number(f.annual_impact ?? 0) > 0 && engById[f.engagement_id]);
  const saveTotal = live.reduce((a, f) => a + Number(f.annual_impact ?? 0), 0);
  const saveCos = new Set(live.map((f) => engById[f.engagement_id].company_id)).size;
  const weekMs = 7 * 864e5, start = now.getTime() - 11 * weekMs;
  const spark = Array.from({ length: 12 }, (_, w) => live.filter((f) => !f.created_at || new Date(f.created_at).getTime() <= start + w * weekMs).reduce((a, f) => a + Number(f.annual_impact ?? 0), 0));
  const thisWeek = live.filter((f) => f.created_at && new Date(f.created_at).getTime() > now.getTime() - weekMs).reduce((a, f) => a + Number(f.annual_impact ?? 0), 0);
  const savingsTile = <KpiTile title="Savings Found" value={`${shortMoney(saveTotal)}/Yr`} color="var(--sl-lime)"
    sub={thisWeek ? `+${shortMoney(thisWeek)} This Week` : `For ${saveCos} ${saveCos === 1 ? co.singular : co.plural}`} spark={<span style={{ width: 90, flex: "none" }}><Spark points={spark} height={30} /></span>}
    back={`Yearly savings in every ${fnd.inSentence} you have written that wasn't declined, released to the client or not. The line shows the total growing over 12 weeks.`}
    details={() => { const by = active.map((e) => ({ e, v: live.filter((f) => f.engagement_id === e.id).reduce((a, f) => a + Number(f.annual_impact ?? 0), 0) })).filter((r) => r.v > 0).sort((a, b) => b.v - a.v); const max = Math.max(1, ...by.map((r) => r.v));
      return { sub: `${live.length} ${fnd.plural} · ${saveCos} ${saveCos === 1 ? co.singular : co.plural}`, rows: by.map(({ e, v }) => engagementRow(e, coById[e.company_id]?.name, { value: v, max })), empty: `No ${fnd.inSentencePlural} with $ impact yet.` }; }} />;

  const inkNames = {
    companies: Object.fromEntries(companies.map((c) => [c.id, c.name])),
    contacts: Object.fromEntries(contacts.map((c) => [c.id, [c.first_name, c.last_name].filter(Boolean).join(" ")])),
    engagements: Object.fromEntries(engagements.map((e) => [e.id, e.name])),
  };
  const waiting = tasks.filter((t) => t.client_action && t.status === "Waiting On Client");
  const tiles: TileDef[] = [
    { id: "river", title: "Today River", w: 16, bare: true, body: <section className="card">{river}</section> },
    { id: "money", title: "Money", w: 8, bare: true, body: <section className="card">{moneyCard}</section> },
    { id: "needs", title: "Needs You", w: 8, bare: true, body: <section className="card">{needsCard}</section> },
    { id: "stages", title: `Where Every ${eng.singular} Stands`, w: 10, bare: true, body: <section className="card">{constel}</section> },
    { id: "savings", title: "Savings Found", w: 6, bare: true, body: savingsTile },
    ...(inkNotes ? [{ id: "ink", title: "Ink Notes", w: 16, bare: true, body: <section className="card"><InkNotesCard notes={inkNotes} names={inkNames} /></section> }] : []),
    { id: "waiting", title: "Waiting On Clients", w: 6, bare: true, startHidden: true, body: <KpiTile title="Waiting On Clients" value={waiting.length} color="var(--sl-yellow-ink)" back="Things you've asked clients for and are still waiting on."
      details={() => ({ rows: waiting.map((t) => { const e = engById[t.engagement_id]; return taskRow(t, e?.name, coById[e?.company_id ?? ""]?.name, today); }), groups: ["Late", "Waiting On Client"], empty: "Nothing waiting on clients." })} /> },
  ];

  return (
    <>
      <header className="sh-top">
        <div className="who"><div className="st-eb">{now.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}</div><h1>{greet}</h1></div>
        <button type="button" className="sh-srch" onClick={openPalette} aria-haspopup="dialog"><Icon name="search" /><span>Find Anything…</span></button>
        <ActionMenu label="Add New" triggerClass="btn primary" trigger={<><Icon name="plus" />New</>} items={[
          { label: `New ${co.singular}`, icon: <Icon name="building" />, onSelect: () => router.push("/companies?new=1") },
          { label: `New ${eng.singular}`, icon: <Icon name="list" />, onSelect: () => router.push("/engagements?new=1") },
          { label: `Add ${ct.singular}`, icon: <Icon name="users" />, onSelect: () => router.push("/contacts?new=1") },
          { label: `New ${term("proposal").singular}`, icon: <Icon name="doc" />, onSelect: () => router.push("/documents?new=proposal") },
          { label: `New ${inv.singular}`, icon: <Icon name="money" />, onSelect: () => router.push("/documents?new=invoice") },
          { label: `Upload ${term("file").plural}`, icon: <Icon name="upload" />, onSelect: () => router.push("/files") },
          { label: "Quick Capture", icon: <Icon name="edit" />, onSelect: () => openQuickCapture() },
        ]} />
      </header>
      <KpiGroup className="studio-home">
        <div className="toolbar" style={{ justifyContent: "flex-end", marginBottom: 10 }}>{!editing && <RearrangeButton onClick={() => setEditing(true)} />}</div>
        <Tiles pageKey="home-studio" tiles={tiles} editing={editing} setEditing={setEditing} />
      </KpiGroup>
    </>
  );
}
