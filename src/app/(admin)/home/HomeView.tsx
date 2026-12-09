"use client";
import { useMemo, useState } from "react";
import { RearrangeButton } from "@/components/ui/Tiles";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { KpiTile } from "@/components/ui/KpiTile";
import { DetailsButton, KpiGroup } from "@/components/ui/DetailsPanel";
import { companyRow, docRow, engagementRow, taskRow } from "@/lib/details";
import { Pipeline } from "@/components/ui/Pipeline";
import { Tiles, type TileDef } from "@/components/ui/Tiles";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { saveRecord } from "@/lib/actions";
import { expectedValue } from "../engagements/EngagementsView";
import { intakePct } from "../companies/CompaniesView";
import type { Company, Contact, Engagement, EngagementType, Meeting, Task } from "@/lib/types";
import { STAGES, fmtDate, fmtTime, fullName, money } from "@/lib/types";
import { term } from "@/lib/terms";

type Doc = { id: string; number: string | null; title: string | null; doc_type: string; status: string; total: number | null; balance_due: number | null; amount_paid: number | null; issue_date: string | null; due_date: string | null; company_id: string | null };
type Hit = { href: string; label: string; sub: string; icon: string };

export function HomeView({ userName, engagements, types, companies, contacts, docs, tasks, meetings, findings }: {
  userName: string; engagements: Engagement[]; types: EngagementType[]; companies: Company[]; contacts: Contact[]; docs: Doc[];
  tasks: Task[]; meetings: Meeting[]; findings: { engagement_id: string; annual_impact: number | null; status: string }[];
}) {
  const [q, setQ] = useState(""); const [hi, setHi] = useState(0);
  const [editing, setEditing] = useState(false);
  const [editingKpis, setEditingKpis] = useState(false);
  const [doneIds, setDoneIds] = useState<string[]>([]);
  const router = useRouter(); const toast = useToast();
  const co = term("company"), ct = term("contact"), eng = term("engagement"), inv = term("invoice");
  const coById = Object.fromEntries(companies.map((c) => [c.id, c]));
  const engById = Object.fromEntries(engagements.map((e) => [e.id, e]));
  const today = new Date().toISOString().slice(0, 10);
  const hour = new Date().getHours();
  const first = userName.split(/[\s@]/)[0];
  const greet = `${hour < 12 ? "Good Morning" : hour < 17 ? "Good Afternoon" : "Good Evening"}${first ? `, ${first.charAt(0).toUpperCase()}${first.slice(1)}` : ""}`;

  // Command bar search
  const hits = useMemo<Hit[]>(() => {
    const s = q.trim().toLowerCase(); if (s.length < 2) return [];
    const out: Hit[] = [];
    companies.filter((c) => !c.deleted_at && [c.name, c.dba, c.website, ...c.aliases].join(" ").toLowerCase().includes(s)).slice(0, 5).forEach((c) => out.push({ href: `/companies/${c.id}`, label: c.name, sub: `${co.singular} · ${c.status}`, icon: "building" }));
    contacts.filter((c) => [fullName(c), c.email, c.job_title].join(" ").toLowerCase().includes(s)).slice(0, 5).forEach((c) => out.push({ href: `/contacts/${c.id}`, label: fullName(c), sub: `${ct.singular} · ${[c.job_title, coById[c.company_id ?? ""]?.name].filter(Boolean).join(" · ")}`, icon: "users" }));
    engagements.filter((e) => e.name.toLowerCase().includes(s)).slice(0, 5).forEach((e) => out.push({ href: `/engagements/${e.id}`, label: e.name, sub: `${eng.singular} · ${e.stage}`, icon: "list" }));
    return out;
  }, [q, companies, contacts, engagements, coById, co, ct, eng]);

  // KPIs
  const active = engagements.filter((e) => e.status === "Active");
  const pipelineValue = active.filter((e) => ["Lead", "Proposal"].includes(e.stage)).reduce((a, e) => a + expectedValue(e), 0);
  const month = today.slice(0, 7);
  const invoices = docs.filter((d) => d.doc_type === "invoice" && d.status !== "Void" && d.status !== "Draft");
  const invoicedMonth = invoices.filter((d) => (d.issue_date ?? "").startsWith(month)).reduce((a, d) => a + Number(d.total ?? 0), 0);
  const overdue = invoices.filter((d) => Number(d.balance_due ?? 0) > 0 && d.due_date && d.due_date < today);
  const overdueAmt = overdue.reduce((a, d) => a + Number(d.balance_due ?? 0), 0);
  const counts = Object.fromEntries(STAGES.map((s) => [s, active.filter((e) => e.stage === s).length]));
  const values = Object.fromEntries(STAGES.map((s) => [s, active.filter((e) => e.stage === s).reduce((a, e) => a + expectedValue(e), 0)]));

  // Schedule
  const todays = meetings.filter((m) => m.scheduled_at && new Date(m.scheduled_at).toDateString() === new Date().toDateString());
  const upcoming = meetings.filter((m) => !todays.includes(m)).slice(0, 4);

  // Needs You
  const myTasks = tasks.filter((t) => !t.client_action && !doneIds.includes(t.id));
  const waiting = tasks.filter((t) => t.client_action && t.status === "Waiting On Client");
  const intakeGaps = companies.filter((c) => !c.deleted_at && c.status === "Client" && intakePct(c) < 100);
  const noContact = active.filter((e) => !e.primary_contact_id);
  async function complete(t: Task) {
    setDoneIds((d) => [...d, t.id]);
    const r = await saveRecord("engagement_tasks", t.id, { status: "Done" });
    if (!r.ok) { setDoneIds((d) => d.filter((x) => x !== t.id)); return toast(r.error, true); }
    toast(`${term("task").singular} Done`); router.refresh();
  }
  const meetingRow = (m: Meeting) => {
    const e = m.engagement_id ? engById[m.engagement_id] : null; const d = new Date(m.scheduled_at!);
    return (
      <Link key={m.id} href={e ? `/engagements/${e.id}?tab=meetings` : "#"} className="li" style={{ textDecoration: "none" }}>
        <div className="when" style={{ width: 52, minWidth: 52, height: 52 }}><span>{d.toLocaleDateString("en-US", { month: "short" })}</span><b style={{ fontSize: 18 }}>{d.getDate()}</b></div>
        <div className="grow"><div className="t ell">{m.title}</div><div className="s ell">{fmtTime(m.scheduled_at)}{m.duration_minutes ? ` · ${m.duration_minutes} Min` : ""} · {coById[m.company_id ?? ""]?.name ?? ""}</div></div>
        {m.meeting_type && <span className="tag">{m.meeting_type}</span>}
      </Link>
    );
  };

  const savingsRows = active.map((e) => { const fs = findings.filter((f) => f.engagement_id === e.id && f.status !== "Declined"); return { e, n: fs.length, v: fs.reduce((a, f) => a + Number(f.annual_impact ?? 0), 0) }; }).filter((r) => r.v > 0).sort((a, b) => b.v - a.v);

  const tiles = [
    { id: "schedule", title: "Today's Schedule", meta: new Date().toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }), w: 12, color: "var(--sl-blue-soft)",
      body: <div className="list">
        {todays.length ? todays.map(meetingRow) : <p className="note" style={{ margin: 0 }}>Nothing on the calendar today.</p>}
        {upcoming.length > 0 && <><div className="fl" style={{ marginTop: 6 }}>Coming Up</div>{upcoming.map(meetingRow)}</>}
      </div> },
    { id: "needs", title: "Needs You", meta: `${myTasks.length + intakeGaps.length + noContact.length + overdue.length} Items`, w: 12,
      body: <div>
        {overdue.map((d, i) => <div key={`o${i}`} className="need"><Icon name="money" /><div style={{ minWidth: 0 }}><div className="t" style={{ color: "var(--sl-red)" }}>Overdue {inv.singular} · {money(d.balance_due)}</div><div className="s">{coById[d.company_id ?? ""]?.name} · Due {fmtDate(d.due_date)}</div></div></div>)}
        {myTasks.slice(0, 8).map((t) => (
          <div key={t.id} className="need"><input type="checkbox" onChange={() => complete(t)} aria-label={`Mark ${t.title} done`} />
            <Link href={`/engagements/${t.engagement_id}?tab=tasks`} style={{ minWidth: 0, flex: 1 }}><div className="t ell">{t.title}</div>
              <div className="s ell" style={{ color: t.due_date && t.due_date < today ? "var(--sl-red)" : undefined }}>{t.due_date ? `${t.due_date < today ? "Overdue · " : ""}Due ${fmtDate(t.due_date)}` : "No due date"} · {engById[t.engagement_id]?.name ?? ""}</div></Link></div>
        ))}
        {intakeGaps.map((c) => <div key={c.id} className="need"><Icon name="building" /><Link href={`/companies/${c.id}`} style={{ minWidth: 0 }}><div className="t">Finish Intake For {c.name}</div><div className="s">{intakePct(c)}% of standard {co.inSentence} info collected</div></Link></div>)}
        {noContact.map((e) => <div key={e.id} className="need"><Icon name="users" /><Link href={`/engagements/${e.id}`} style={{ minWidth: 0 }}><div className="t">Pick A Primary {ct.singular}</div><div className="s ell">{e.name}</div></Link></div>)}
        {!myTasks.length && !intakeGaps.length && !noContact.length && !overdue.length && <p className="note" style={{ margin: 0 }}>You&apos;re all caught up.</p>}
      </div> },
    { id: "waiting", title: "Waiting On Clients", w: 12, color: "var(--sl-yellow)",
      action: waiting.length ? <DetailsButton title="Waiting On Clients" color="var(--sl-yellow)" details={() => ({ number: waiting.length, sub: `${waiting.filter((t) => t.due_date && t.due_date < today).length} Running Late`, description: `Things you've asked clients for and are still waiting on.`, rows: waiting.map((t) => { const e = engById[t.engagement_id]; return taskRow(t, e?.name, coById[e?.company_id ?? ""]?.name, today); }), groups: ["Late", "Waiting On Client"] })} /> : undefined,
      body: waiting.length ? <div>{waiting.map((t) => <div key={t.id} className="need"><Icon name="clock" /><Link href={`/engagements/${t.engagement_id}?tab=tasks`} style={{ minWidth: 0 }}><div className="t ell">{t.title}</div><div className="s ell">{coById[engById[t.engagement_id]?.company_id ?? ""]?.name}{t.due_date ? ` · Asked for ${fmtDate(t.due_date)}` : ""}</div></Link></div>)}</div> : <p className="note">Nothing waiting on clients.</p> },
    { id: "savings", title: "Savings Found For Clients", w: 12, color: "var(--sl-lime)",
      action: savingsRows.length ? <DetailsButton title="Savings Found For Clients" color="var(--sl-lime)" details={() => { const max = Math.max(1, ...savingsRows.map((r) => r.v));
        return { number: `${money(savingsRows.reduce((a, r) => a + r.v, 0))}/Yr`, sub: `${savingsRows.reduce((a, r) => a + r.n, 0)} ${term("finding").plural} · ${savingsRows.length} ${savingsRows.length === 1 ? eng.singular : eng.plural}`, description: `Yearly savings from ${term("finding").inSentencePlural} that weren't declined, on active ${eng.inSentencePlural}.`,
          rows: savingsRows.map(({ e, v, n }) => ({ id: e.id, title: coById[e.company_id]?.name ?? e.name, sub: `${e.name} · ${n} ${n === 1 ? term("finding").singular : term("finding").plural}`, value: `${money(v)}/Yr`, valueColor: "var(--sl-lime)", progress: (v / max) * 100, href: `/engagements/${e.id}?tab=findings` })) }; }} /> : undefined,
      body: (() => {
        const rows = active.map((e) => ({ e, v: findings.filter((f) => f.engagement_id === e.id && f.status !== "Declined").reduce((a, f) => a + Number(f.annual_impact ?? 0), 0) })).filter((r) => r.v > 0).sort((a, b) => b.v - a.v).slice(0, 5);
        const max = Math.max(1, ...rows.map((r) => r.v));
        return rows.length ? <div className="list">{rows.map(({ e, v }) => (
          <Link key={e.id} href={`/engagements/${e.id}?tab=findings`} style={{ textDecoration: "none", color: "inherit", display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: 6 }}>
            <span className="ell" style={{ fontWeight: 600 }}>{coById[e.company_id]?.name}</span><b className="mono" style={{ color: "var(--sl-lime)" }}>{money(v)}/Yr</b>
            <span className="progress" style={{ gridColumn: "1/-1", "--c": "var(--sl-lime)" } as React.CSSProperties}><i style={{ width: `${(v / max) * 100}%` }} /></span>
          </Link>))}</div> : <p className="note">No {term("finding").inSentencePlural} with $ impact yet.</p>;
      })() },
  ];

  // Metric tiles: the first four show by default; the rest can be added from Rearrange Metrics.
  const open = invoices.filter((d) => Number(d.balance_due ?? 0) > 0);
  const openBal = open.reduce((a, d) => a + Number(d.balance_due ?? 0), 0);
  const savingsTotal = savingsRows.reduce((a, r) => a + r.v, 0);
  const lateTasks = myTasks.filter((t) => t.due_date && t.due_date < today).length;
  const clients = companies.filter((c) => !c.deleted_at && c.status === "Client");
  const stageList = (st: string) => active.filter((e) => e.stage === st);
  const kpis: TileDef[] = [
    { id: "active", title: `Active ${eng.plural}`, bare: true, w: 6, body: <KpiTile title={`Active ${eng.plural}`} value={active.length} back={`Across ${new Set(active.map((e) => e.company_id)).size} ${co.inSentencePlural} and ${types.filter((t) => active.some((e) => e.engagement_type_id === t.id)).length} ${term("catalogService").inSentence} types.`}
          details={() => ({ rows: active.map((e) => engagementRow(e, coById[e.company_id]?.name)), groups: [...STAGES], fullHref: "/engagements", fullLabel: `Open ${eng.plural}` })} /> },
    { id: "pipeline", title: "Pipeline Value", bare: true, w: 6, body: <KpiTile title="Pipeline Value" value={money(pipelineValue)} color="var(--sl-blue-soft)" back="Expected fees from active Leads and Proposals."
          details={() => { const p = active.filter((e) => ["Lead", "Proposal"].includes(e.stage)).map((e) => ({ e, v: expectedValue(e) })).sort((a, b) => b.v - a.v); const max = Math.max(1, ...p.map((x) => x.v));
            return { sub: `${p.length} Open`, rows: p.map(({ e, v }) => engagementRow(e, coById[e.company_id]?.name, { value: v, max })), empty: "No open Leads or Proposals.", fullHref: "/engagements", fullLabel: `Open ${eng.plural}` }; }} /> },
    { id: "invoiced", title: "Invoiced This Month", bare: true, w: 6, body: <KpiTile title="Invoiced This Month" value={money(invoicedMonth)} color="var(--sl-lime)" back={`${inv.plural} issued this month (not drafts or voided).`}
          details={() => { const m = invoices.filter((d) => (d.issue_date ?? "").startsWith(month)).sort((a, b) => (b.issue_date ?? "").localeCompare(a.issue_date ?? ""));
            return { sub: `${m.length} ${m.length === 1 ? inv.singular : inv.plural}`, rows: m.map((d) => docRow(d, coById[d.company_id ?? ""]?.name, "total", today)), empty: `No ${inv.inSentencePlural} issued yet this month.`, fullHref: "/documents", fullLabel: `Open ${term("document").plural}` }; }} /> },
    { id: "overdue", title: "Overdue", bare: true, w: 6, body: <KpiTile title="Overdue" value={money(overdueAmt)} color={overdueAmt ? "var(--sl-red)" : "var(--sl-yellow-ink)"} back={`${overdue.length} ${overdue.length === 1 ? inv.inSentence : inv.inSentencePlural} past due with a balance.`}
          details={() => ({ sub: `${overdue.length} ${overdue.length === 1 ? inv.singular : inv.plural}`, rows: [...overdue].sort((a, b) => (a.due_date ?? "").localeCompare(b.due_date ?? "")).map((d) => docRow(d, coById[d.company_id ?? ""]?.name, "balance", today)), empty: `Nothing overdue. Nice.`, fullHref: "/documents", fullLabel: `Open ${term("document").plural}` })} /> },
    { id: "outstanding", title: "Unpaid Balance", bare: true, w: 6, startHidden: true, body: <KpiTile title="Unpaid Balance" value={money(openBal)} color="var(--sl-amber, var(--sl-yellow-ink))" back={`Everything still owed on sent ${inv.inSentencePlural}, late or not.`}
      details={() => ({ sub: `${open.length} ${open.length === 1 ? inv.singular : inv.plural}`, rows: [...open].sort((a, b) => (a.due_date ?? "").localeCompare(b.due_date ?? "")).map((d) => docRow(d, coById[d.company_id ?? ""]?.name, "balance", today)), empty: "Nothing owed right now.", fullHref: "/documents", fullLabel: `Open ${term("document").plural}` })} /> },
    { id: "savings", title: "Savings Found", bare: true, w: 6, startHidden: true, body: <KpiTile title="Savings Found" value={`${money(savingsTotal)}/Yr`} color="var(--sl-lime)" back={`Yearly savings from ${term("finding").inSentencePlural} that weren't declined, on active ${eng.inSentencePlural}.`}
      details={() => { const max = Math.max(1, ...savingsRows.map((r) => r.v)); return { sub: `${savingsRows.length} ${savingsRows.length === 1 ? eng.singular : eng.plural}`, rows: savingsRows.map(({ e, v }) => engagementRow(e, coById[e.company_id]?.name, { value: v, max })), empty: `No ${term("finding").inSentencePlural} with $ impact yet.` }; }} /> },
    { id: "waiting", title: "Waiting On Clients", bare: true, w: 6, startHidden: true, body: <KpiTile title="Waiting On Clients" value={waiting.length} color="var(--sl-yellow-ink)" back="Things you've asked clients for and are still waiting on."
      details={() => ({ sub: `${waiting.filter((t) => t.due_date && t.due_date < today).length} Running Late`, rows: waiting.map((t) => { const e = engById[t.engagement_id]; return taskRow(t, e?.name, coById[e?.company_id ?? ""]?.name, today); }), groups: ["Late", "Waiting On Client"], empty: "Nothing waiting on clients." })} /> },
    { id: "tasks", title: `My Open ${term("task").plural}`, bare: true, w: 6, startHidden: true, body: <KpiTile title={`My Open ${term("task").plural}`} value={myTasks.length} color={lateTasks ? "var(--sl-red)" : "var(--sl-blue-soft)"} sub={lateTasks ? `${lateTasks} Overdue` : undefined} back={`${term("task").plural} on your plate (not ones waiting on clients).`}
      details={() => ({ rows: myTasks.map((t) => { const e = engById[t.engagement_id]; return taskRow(t, e?.name, coById[e?.company_id ?? ""]?.name, today); }), empty: "You're all caught up." })} /> },
    { id: "meetings", title: "Meetings Next 14 Days", bare: true, w: 6, startHidden: true, body: <KpiTile title="Meetings Next 14 Days" value={meetings.length} color="var(--sl-blue-soft)" sub={todays.length ? `${todays.length} Today` : undefined} back="Meetings on the calendar from today through the next two weeks." /> },
    { id: "clients", title: "Active Clients", bare: true, w: 6, startHidden: true, body: <KpiTile title="Active Clients" value={clients.length} color="var(--sl-lime)" back={`${co.plural} whose status is Client.`}
      details={() => ({ rows: clients.map((c) => companyRow(c)), fullHref: "/companies", fullLabel: `Open ${co.plural}` })} /> },
    { id: "leads", title: "Open Leads", bare: true, w: 6, startHidden: true, body: <KpiTile title="Open Leads" value={stageList("Lead").length} color="var(--sl-blue-soft)" back={`Active ${eng.inSentencePlural} still at the Lead stage.`}
      details={() => ({ rows: stageList("Lead").map((e) => engagementRow(e, coById[e.company_id]?.name, { value: expectedValue(e) })), empty: "No open Leads.", fullHref: "/engagements", fullLabel: `Open ${eng.plural}` })} /> },
    { id: "proposals", title: "Proposals Out", bare: true, w: 6, startHidden: true, body: <KpiTile title="Proposals Out" value={stageList("Proposal").length} color="var(--sl-yellow-ink)" back={`Active ${eng.inSentencePlural} at the Proposal stage, waiting on a yes.`}
      details={() => ({ rows: stageList("Proposal").map((e) => engagementRow(e, coById[e.company_id]?.name, { value: expectedValue(e) })), empty: "No Proposals out.", fullHref: "/engagements", fullLabel: `Open ${eng.plural}` })} /> },
    { id: "intake", title: "Intake To Finish", bare: true, w: 6, startHidden: true, body: <KpiTile title="Intake To Finish" value={intakeGaps.length} color="var(--sl-yellow-ink)" back={`Clients whose standard ${co.inSentence} info isn't complete yet.`}
      details={() => ({ rows: intakeGaps.map((c) => companyRow(c, `${intakePct(c)}% collected`)), empty: "Every client's intake is complete." })} /> },
  ];

  return (
    <>
      <PageHeader eyebrow="Home" title={greet} sub="Here's where everything stands today." />
      <div className="cmd">
        <label htmlFor="cmdq"><h2>What Do You Need?</h2></label>
        <input id="cmdq" className="inp" value={q} onChange={(e) => { setQ(e.target.value); setHi(0); }} placeholder={`Search ${co.inSentencePlural}, ${ct.inSentencePlural} and ${eng.inSentencePlural}…`} autoComplete="off"
          onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(h + 1, hits.length - 1)); } if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); } if (e.key === "Enter" && hits[hi]) router.push(hits[hi].href); if (e.key === "Escape") setQ(""); }} />
        {hits.length > 0 && <div className="cmd-res" role="listbox">{hits.map((h, i) => <Link key={h.href} href={h.href} className={i === hi ? "hi" : ""} role="option" aria-selected={i === hi}><Icon name={h.icon} /><span style={{ minWidth: 0 }}><span className="ell" style={{ display: "block", fontWeight: 600 }}>{h.label}</span><span className="note ell" style={{ display: "block" }}>{h.sub}</span></span></Link>)}</div>}
        {q.trim().length >= 2 && !hits.length && <div className="cmd-res"><p className="note" style={{ padding: 8, margin: 0 }}>No matches for &quot;{q}&quot;.</p></div>}
        <div className="chips">
          <Link className="chipbtn" href="/companies?new=1"><Icon name="building" />New {co.singular}</Link>
          <Link className="chipbtn" href="/engagements?new=1"><Icon name="list" />New {eng.singular}</Link>
          <Link className="chipbtn" href="/documents?new=proposal"><Icon name="doc" />New {term("proposal").singular}</Link>
          <Link className="chipbtn" href="/documents?new=invoice"><Icon name="money" />New {inv.singular}</Link>
          <Link className="chipbtn" href="/contacts?new=1"><Icon name="users" />Add {ct.singular}</Link>
          <Link className="chipbtn" href="/files"><Icon name="upload" />Upload {term("file").plural}</Link>
        </div>
      </div>
      <section className="card" style={{ marginBottom: "var(--sl-gap)" }}>
        <div className="c-h"><span className="dot" /><h3>Where Every {eng.singular} Stands</h3><span className="meta">{active.length} Active</span></div>
        <Pipeline stages={STAGES} counts={counts} values={values} onPick={(s) => router.push(s ? `/engagements?stage=${encodeURIComponent(s)}` : "/engagements")} title={`Where Every ${eng.singular} Stands`} />
      </section>
      <KpiGroup className="kpi-wrap">
        <div className="kpi-tools">{!editingKpis && <RearrangeButton onClick={() => setEditingKpis(true)} label="Rearrange Metrics" />}</div>
        <Tiles pageKey="home-kpis" tiles={kpis} editing={editingKpis} setEditing={setEditingKpis} className="kpiboard" hiddenLabel="Add A Metric:"
          hint={<>Drag a metric by its <b>✥</b> to move it. Drag an edge to resize. Hide one (eye icon) to swap in another.</>} />
      </KpiGroup>
      <div className="toolbar" style={{ justifyContent: "flex-end", marginBottom: 10 }}>{!editing && <RearrangeButton onClick={() => setEditing(true)} />}</div>
      <Tiles pageKey="home" tiles={tiles} editing={editing} setEditing={setEditing} />
    </>
  );
}
