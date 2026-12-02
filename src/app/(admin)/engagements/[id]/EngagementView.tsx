"use client";
import { DeletedPill } from "@/components/crm/CompanyName";
import { RearrangeButton } from "@/components/ui/Tiles";
import { isDeleted } from "@/lib/companies";
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { KpiTile } from "@/components/ui/KpiTile";
import { StageFlow } from "@/components/ui/StageFlow";
import { Tiles } from "@/components/ui/Tiles";
import { DataTable } from "@/components/ui/DataTable";
import { RecordForm } from "@/components/ui/RecordForm";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { EngagementForm } from "@/components/crm/EngagementForm";
import { EngagementQuestions } from "@/components/portal-admin/EngagementQuestions";
import { ClientStatusBox, FileRequests, SharedFiles, type FileRequest } from "@/components/portal-admin/PortalPanels";
import type { EngagementQuestion, LibraryQuestion } from "@/lib/questions";
import { MeetingsPanel } from "@/components/crm/MeetingsPanel";
import { AttachmentList } from "@/components/crm/AttachmentList";
import { EngagementComms, type LoggedComm } from "@/components/crm/EngagementComms";
import { RecommendedSolutions } from "@/components/tools/RecommendedSolutions";
import { NextStep, type NextStepCtx } from "@/components/engagement-flow/NextStep";
import type { CheckRow, ProcessFacts, ProcessStep } from "@/lib/process";
import type { SavedCalc } from "@/lib/tools/data";
import { feeText, STATUS_PILL_E } from "../EngagementsView";
import { FORMS } from "@/lib/forms";
import { term } from "@/lib/terms";
import { saveRecord } from "@/lib/actions";
import { uploadFiles } from "@/lib/upload";
import type { Company, CompanyLite, Contact, Engagement, EngagementType, FileRow, Finding, Meeting, PickLists, Task } from "@/lib/types";
import { STAGES, fmtDate, fmtDateTime, fullName, initials, money } from "@/lib/types";

type Props = {
  engagement: Engagement; company: Company; types: EngagementType[]; companies: CompanyLite[]; contacts: Contact[]; pickLists: PickLists;
  /** This client's questions (Client Portal) and the Question Library for + Add Question. */
  questions: EngagementQuestion[]; library: LibraryQuestion[];
  /** Files asked of the client, and the engagement's service name (where starting questions come from). */
  fileRequests: FileRequest[]; serviceName: string | null;
  findings: Finding[]; tasks: Task[]; meetings: Meeting[]; files: FileRow[]; tab: string; userName: string; docsRollup?: React.ReactNode;
  stageHistory: { stage: string; entered_at: string }[]; comms: LoggedComm[];
  /** Bill audit Savings tab (only for cost-review engagements or ones already tracking savings). */
  savings?: { node: React.ReactNode; count: number };
  /** Tools calculations attached to this engagement. */
  calcs?: SavedCalc[];
  /** Next Step card (Your Process). */
  process?: { steps: ProcessStep[]; facts: ProcessFacts; checks: CheckRow[]; ctx: NextStepCtx };
};
const PRI: Record<string, string> = { High: "p-bad", Medium: "p-att", Low: "p-info" };
const FST: Record<string, string> = { Identified: "p-info", Recommended: "p-att", Approved: "p-att", Implemented: "p-done", Declined: "p-mute" };
const TST: Record<string, string> = { "To Do": "p-info", "In Progress": "p-att", "Waiting On Client": "p-att", Done: "p-done" };

const approvedText = (f: Finding) => f.client_decision === "approved" ? `Approved By Client${f.client_decided_by ? ` · ${f.client_decided_by}` : ""}${f.client_decided_at ? ` · ${fmtDate(f.client_decided_at)}` : ""}` : "";
/** "✓ Approved By Client · Marcus Reyes · Dec 02, 2026" (set when the client approves it in the portal). */
function ApprovedBadge({ f }: { f: Finding }) {
  return <span className="pill p-done ell" style={{ alignSelf: "flex-start", maxWidth: "100%" }} title={approvedText(f)}>✓ {approvedText(f)}</span>;
}

export function EngagementView(p: Props) {
  const { engagement: e, company: c, findings, tasks, meetings, files } = p;
  const [editing, setEditing] = useState(false);
  const [edit, setEdit] = useState(false);
  const [form, setForm] = useState<{ table: string; title: string; initial?: Record<string, unknown> & { id?: string } } | null>(null);
  const [busy, setBusy] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const router = useRouter(); const toast = useToast();
  const eng = term("engagement"), fnd = term("finding"), tk = term("task"), mt = term("meeting"), fl = term("file"), ct = term("contact");
  const type = p.types.find((t) => t.id === e.engagement_type_id);
  const poc = p.contacts.find((x) => x.id === e.primary_contact_id);
  const live = findings.filter((f) => f.status !== "Declined");
  const identified = live.reduce((a, f) => a + Number(f.annual_impact ?? 0), 0);
  const implemented = findings.filter((f) => f.status === "Implemented").reduce((a, f) => a + Number(f.annual_impact ?? 0), 0);
  const done = tasks.filter((t) => t.status === "Done").length;
  const now = new Date().toISOString();
  const next = [...meetings].filter((m) => m.status === "Scheduled" && m.scheduled_at && m.scheduled_at >= now).sort((a, b) => a.scheduled_at!.localeCompare(b.scheduled_at!))[0];
  const lastSummary = meetings.find((m) => m.summary);
  const asked = p.questions.filter((q) => q.status === "sent" || q.status === "answered").length;
  const answered = p.questions.filter((q) => q.status === "answered").length;
  const waitingQs = p.questions.filter((q) => q.status === "sent").length;
  const Qw = term("question");
  const stageIdx = STAGES.indexOf(e.stage as typeof STAGES[number]);
  // Tracker: when each stage was entered (latest entry), estimates for future stages spread to the target end date.
  const entered: Record<string, string> = {};
  for (const h of p.stageHistory) entered[h.stage] = h.entered_at;
  const enteredCur = entered[e.stage];
  const dayInStage = enteredCur ? Math.max(1, Math.floor((Date.now() - new Date(enteredCur).getTime()) / 86400000) + 1) : 0;
  const shortDate = (d: string) => new Date(d.length === 10 ? d + "T12:00:00" : d).toLocaleDateString("en-US", { month: "short", day: "2-digit" });
  const targetMs = e.target_end_date ? new Date(e.target_end_date + "T12:00:00").getTime() : null;
  const stageSub = (s: string, i: number): string | null => {
    if (i < stageIdx) { const nextIn = entered[STAGES[i + 1]]; const d = nextIn ?? entered[s]; return d ? `Done ${shortDate(d)}` : "Done"; }
    if (i === stageIdx) return enteredCur ? `Since ${shortDate(enteredCur)}` : "Current";
    if (s === "Closed" && e.target_end_date) return `Est. ${shortDate(e.target_end_date)}`;
    if (targetMs && targetMs > Date.now()) { const left = STAGES.length - 1 - stageIdx; const t = Date.now() + ((targetMs - Date.now()) * (i - stageIdx)) / left; return `Est. ${shortDate(new Date(t).toISOString())}`; }
    return null;
  };
  const progress = Math.round((Math.max(0, stageIdx) / (STAGES.length - 1)) * 100);
  const openTaskList = tasks.filter((t) => t.status !== "Done");
  const openTasks = openTaskList.length;
  const waiting = openTaskList.filter((t) => t.client_action || t.status === "Waiting On Client").length;
  const nextTask = [...openTaskList].filter((t) => t.due_date).sort((a, b) => a.due_date!.localeCompare(b.due_date!))[0];
  const nextUp = next ? `${next.title} · ${shortDate(next.scheduled_at!)}` : nextTask ? `${nextTask.title} · Due ${shortDate(nextTask.due_date!)}` : stageIdx < STAGES.length - 1 ? `Move To ${STAGES[stageIdx + 1]}` : "All Done";
  const overdue = !!targetMs && targetMs < Date.now() && e.stage !== "Closed";
  const finishText = e.stage === "Closed" ? (e.closed_date ? `Closed ${fmtDate(e.closed_date)}` : "Closed") : e.target_end_date ? `${fmtDate(e.target_end_date)} · ${overdue ? "Past Due" : "On Track"}` : "No Target Date Set";
  const finishCls = e.stage === "Closed" ? "ok" : overdue ? "bad" : "";

  const TABS: [string, string, number | undefined][] = [
    ["overview", "Overview", undefined], ["discovery", Qw.plural, p.questions.length ? (waitingQs || p.questions.length) : undefined], ["meetings", `${mt.plural} & Transcripts`, meetings.length], ["communications", term("communication").plural, p.comms.length],
    ["findings", fnd.plural, findings.length], ...(p.savings ? [["savings", "Savings", p.savings.count] as [string, string, number]] : []),
    ["tasks", tk.plural, tasks.length], ["documents", term("document").plural, undefined], ["files", fl.plural, files.length],
  ];
  const tab = TABS.some((t) => t[0] === p.tab) ? p.tab : "overview";
  const add = (table: string, title: string, initial?: Record<string, unknown>) => setForm({ table, title, initial });
  async function setStage(s: string) {
    const r = await saveRecord("engagements", e.id, { stage: s, ...(s === "Closed" && !e.closed_date ? { closed_date: new Date().toISOString().slice(0, 10) } : {}) } as Record<string, unknown>);
    if (!r.ok) return toast(r.error, true);
    toast(`Moved To ${s}`); router.refresh();
  }
  async function toggleShow(f: Finding) {
    const r = await saveRecord("findings", f.id, { client_visible: !f.client_visible });
    if (!r.ok) return toast(r.error, true);
    toast(f.client_visible ? "Hidden From Client" : "Shown To Client"); router.refresh();
  }
  async function toggleTask(t: Task) {
    const r = await saveRecord("engagement_tasks", t.id, { status: t.status === "Done" ? "To Do" : "Done" });
    if (!r.ok) return toast(r.error, true); router.refresh();
  }
  async function uploadGeneral(list: FileList | null) {
    if (!list?.length) return;
    const { errors } = await uploadFiles(list, { company_id: c.id, engagement_id: e.id, file_role: "Supporting Document", uploaded_by_name: p.userName }, setBusy);
    errors.forEach((x) => toast(x, true)); setBusy(""); toast("Uploaded"); router.refresh();
  }
  const plus = (onClick: () => void, label: string) => <button className="kebab" onClick={onClick} title={label} aria-label={label}><Icon name="plus" /></button>;

  const tiles = [
    { id: "scope", title: "Scope & Goals", w: 12, action: <button className="kebab" onClick={() => setEdit(true)} title="Edit" aria-label="Edit Scope"><Icon name="edit" /></button>,
      body: <div className="list" style={{ gap: 12 }}>
        <div><div className="fl">Scope</div><p style={{ margin: 0, lineHeight: 1.55, whiteSpace: "pre-wrap" }}>{e.scope_summary || <span className="note">No scope written yet.</span>}</p></div>
        <div><div className="fl">Client Goals</div><p style={{ margin: 0, lineHeight: 1.55, whiteSpace: "pre-wrap" }}>{e.goals || <span className="note">No goals captured yet.</span>}</p></div>
      </div> },
    { id: "terms", title: "Fee & Timeline", w: 12, color: "var(--sl-blue-soft)",
      body: <div className="fields">
        {([["Fee Type", e.fee_type], ["Fee", e.fee_type || e.fee_amount || e.hourly_rate || e.contingency_pct ? feeText(e) : null], ["Est. Annual Savings", e.estimated_savings ? money(e.estimated_savings) : null],
          ["Est. Hours", e.estimated_hours?.toString()], ["Start", e.start_date ? fmtDate(e.start_date) : null], ["Target End", e.target_end_date ? fmtDate(e.target_end_date) : null]] as [string, string | null | undefined][])
          .filter(([, v]) => v).map(([k, v]) => <div key={k} className="field"><div className="k">{k}</div><div className="v">{v}</div></div>)}
      </div> },
    { id: "next", title: `Next ${mt.singular}`, w: 8, color: "var(--sl-lime)", action: plus(() => router.push(`?tab=meetings`), `Add ${mt.singular}`),
      body: next ? <div className="list"><Link href="?tab=meetings" className="li" style={{ textDecoration: "none" }}><div className="when" style={{ width: 48, minWidth: 48, height: 48 }}><span>{new Date(next.scheduled_at!).toLocaleDateString("en-US", { month: "short" })}</span><b style={{ fontSize: 17 }}>{new Date(next.scheduled_at!).getDate()}</b></div>
        <div className="grow"><div className="t ell">{next.title}</div><div className="s ell">{fmtDateTime(next.scheduled_at)} · {next.location ?? "No location"}</div></div></Link></div> : <p className="note">Nothing scheduled.</p> },
    { id: "contact", title: `Primary ${ct.singular}`, w: 8, color: "var(--sl-blue-soft)",
      body: poc ? <Link href={`/contacts/${poc.id}`} className="li" style={{ textDecoration: "none" }}><span className="avatar">{initials(poc)}</span><div className="grow"><div className="t wrap">{fullName(poc)}</div><div className="s wrap">{[poc.job_title, poc.email].filter(Boolean).join(" · ")}</div></div></Link>
        : <p className="note">No primary {ct.inSentence}. <button className="linkbtn" onClick={() => setEdit(true)}>Choose One</button></p> },
    { id: "progress", title: "Progress", w: 8,
      body: <div className="list" style={{ gap: 12 }}>
        <div><div className="krow"><span>{Qw.plural} Answered</span><b className="mono">{answered}/{asked}</b></div><div className="progress" style={{ marginTop: 6 }}><i style={{ width: `${asked ? (answered / asked) * 100 : 0}%` }} /></div></div>
        <div><div className="krow"><span>{tk.plural} Done</span><b className="mono">{done}/{tasks.length}</b></div><div className="progress" style={{ marginTop: 6, "--c": "var(--sl-lime)" } as React.CSSProperties}><i style={{ width: `${tasks.length ? (done / tasks.length) * 100 : 0}%` }} /></div></div>
      </div> },
    { id: "client-sees", title: "What The Client Sees", w: 8, color: "var(--sl-yellow)", meta: "Client Portal",
      body: <ClientStatusBox engagementId={e.id} now={e.client_now ?? null} next={e.client_next ?? null} /> },
    { id: "tasks", title: `Open ${tk.plural}`, w: 12, action: plus(() => add("engagement_tasks", `Add ${tk.singular}`, { status: "To Do" }), `Add ${tk.singular}`),
      body: tasks.filter((t) => t.status !== "Done").length ? <div>{tasks.filter((t) => t.status !== "Done").slice(0, 6).map((t) => (
        <div key={t.id} className="need"><input type="checkbox" checked={false} onChange={() => toggleTask(t)} aria-label={`Mark ${t.title} done`} />
          <div style={{ minWidth: 0, flex: 1 }}><div className="t ell">{t.title}</div><div className="s">{[t.due_date && `Due ${fmtDate(t.due_date)}`, t.client_action && "Client To Do"].filter(Boolean).join(" · ") || t.status}</div></div>
          <span className={`pill ${TST[t.status]}`}>{t.status}</span></div>))}</div> : <p className="note">No open {tk.inSentencePlural}.</p> },
    { id: "findings", title: `Top ${fnd.plural}`, w: 12, color: "var(--sl-lime)", action: plus(() => add("findings", `Add ${fnd.singular}`, { status: "Identified", priority: "Medium" }), `Add ${fnd.singular}`),
      body: live.length ? <div className="list">{[...live].sort((a, b) => Number(b.annual_impact ?? 0) - Number(a.annual_impact ?? 0)).slice(0, 4).map((f) => (
        <button key={f.id} className="li" onClick={() => add("findings", `Edit ${fnd.singular}`, f as unknown as Record<string, unknown>)}><div className="grow"><div className="t ell">{f.title}</div><div className="s ell">{f.category} · {f.status}</div></div><b className="mono" style={{ color: "var(--sl-lime)" }}>{money(f.annual_impact)}/Yr</b></button>))}</div> : <p className="note">No {fnd.inSentencePlural} yet.</p> },
    { id: "summary", title: `Latest ${mt.singular} Summary`, w: 24, color: "var(--sl-blue-soft)",
      body: lastSummary ? <div><div className="note" style={{ marginBottom: 6 }}>{lastSummary.title} · {fmtDate(lastSummary.scheduled_at)}</div><p style={{ margin: 0, whiteSpace: "pre-wrap", lineHeight: 1.55 }}>{lastSummary.summary}</p></div> : <p className="note">No {mt.inSentence} summaries yet. Upload transcripts under {mt.plural} &amp; Transcripts.</p> },
    ...((p.calcs?.length ?? 0) > 0 ? [{ id: "calcs", title: "Calculations", w: 12, color: "var(--sl-violet)", meta: `${p.calcs!.length} Saved`,
      action: <Link className="kebab" href={`/tools?company=${c.id}`} title="Open Tools" aria-label="Open Tools"><Icon name="calc" /></Link>,
      body: <RecommendedSolutions calcs={p.calcs!} companyId={c.id} types={p.types} mode="engagement" /> }] : []),
  ];

  return (
    <>
      <PageHeader crumb={<div className="crumb"><Link href="/engagements">{eng.plural}</Link><span>/</span><Link href={`/companies/${c.id}?tab=engagements`} className="ell" title={c.name}>{c.name}</Link></div>} />
      <div className="chead">
        <div className="info">
          <h1>{e.name}</h1>
          <div className="line2">
            <Link href={`/companies/${c.id}`} style={{ color: "var(--sl-yellow-ink)", fontWeight: 600, textDecoration: "none" }}>{c.name}</Link>{isDeleted(c) && <DeletedPill />}
            {type && <span className="pill" style={{ color: type.color ?? undefined, background: `color-mix(in srgb, ${type.color ?? "var(--sl-blue)"} 15%, transparent)` }}>{type.name}</span>}
            <span className={`pill ${STATUS_PILL_E[e.status]}`}>{e.status}</span>
            {e.is_example && <span className="pill p-mute">Example Data</span>}
          </div>
        </div>
        <div className="acts">
          {tab === "overview" && !editing && <RearrangeButton onClick={() => setEditing(true)} />}
          <button className="btn" onClick={() => setEdit(true)}><Icon name="edit" />Edit</button>
          <Link className="btn primary shimmer" href={`/documents?new=invoice&company=${c.id}&engagement=${e.id}`}><Icon name="plus" />New {term("document").singular}</Link>
        </div>
      </div>
      <section className="trk" aria-label={`${eng.singular} Stage`}>
        <StageFlow mode="track" stages={STAGES} current={stageIdx} label={`${eng.singular} Stage`} sub={stageSub}
          onPick={(s) => { if (s !== e.stage) setStage(s); }} />
        <div className="trk-cards">
          <div className="trk-card"><span>Current Stage</span><b>{e.stage}{enteredCur ? ` · Day ${dayInStage}` : ""}</b>
            <div className="trk-prog" title={`${progress}% Of The Way Through`}><i style={{ width: `${progress}%` }} /></div></div>
          <div className="trk-card"><span>Next Up</span><b title={nextUp}>{nextUp}</b></div>
          <div className="trk-card"><span>Target Finish</span><b className={finishCls}>{finishText}</b></div>
          <div className="trk-card"><span>Open {tk.plural}</span><b className={waiting ? "warn" : ""}>{openTasks} Open{waiting ? ` · ${waiting} Waiting On Client` : ""}</b></div>
        </div>
      </section>
      <div className="kpis">
        <KpiTile title="Fee" value={feeText(e)} back={`How Selah is paid for this ${eng.inSentence}.`} />
        <KpiTile title="Savings Identified" value={money(identified)} color="var(--sl-lime)" back={`Yearly $ impact of all ${fnd.inSentencePlural} that aren't declined.`} />
        <KpiTile title="Savings Implemented" value={money(implemented)} color="var(--sl-blue-soft)" back={`Yearly $ impact of ${fnd.inSentencePlural} the client has put in place.`} />
        <KpiTile title={`${tk.plural} Done`} value={`${done}/${tasks.length}`} back={`Completed ${tk.inSentencePlural} out of all ${tk.inSentencePlural} on this ${eng.inSentence}.`} />
      </div>
      <div className="tabs" role="tablist">
        {TABS.map(([k, l, n]) => <Link key={k} href={`/engagements/${e.id}?tab=${k}`} scroll={false} role="tab" aria-selected={tab === k} className={`tab ${tab === k ? "on" : ""}`}>{l}{n !== undefined && <span className="cnt">{n}</span>}</Link>)}
      </div>

      {tab === "overview" && p.process && <NextStep steps={p.process.steps} facts={p.process.facts} checks={p.process.checks} ctx={p.process.ctx} pickLists={p.pickLists} />}
      {tab === "overview" && <Tiles pageKey="engagement-overview" tiles={tiles} editing={editing} setEditing={setEditing} />}

      {tab === "discovery" && <EngagementQuestions engagementId={e.id} clientName={poc ? fullName(poc) : c.name} sourceName={p.serviceName ?? type?.name ?? null}
        questions={p.questions} library={p.library} />}

      {tab === "meetings" && <MeetingsPanel meetings={meetings} files={files} engagementId={e.id} companyId={c.id} pickLists={p.pickLists} userName={p.userName} />}

      {tab === "communications" && <EngagementComms rows={p.comms} engagementId={e.id} />}

      {tab === "findings" && <>
        <div className="toolbar" style={{ alignItems: "center" }}>
          <span className="grow note">{findings.filter((f) => f.client_visible).length} Shown To Client · {findings.filter((f) => f.client_decision === "approved").length} Approved By Client</span>
          <button className="btn primary shimmer" onClick={() => add("findings", `Add ${fnd.singular}`, { status: "Identified", priority: "Medium" })}><Icon name="plus" />Add {fnd.singular}</button>
        </div>
        <DataTable tableKey="findings" rows={findings} bulk={{ table: "findings", noun: "finding", nameOf: (f) => f.title, ctx: { pickLists: p.pickLists } }} onRowClick={(f) => add("findings", `Edit ${fnd.singular}`, f as unknown as Record<string, unknown>)} empty={`No ${fnd.inSentencePlural} yet.`} columns={[
          { key: "title", label: fnd.singular, width: 3, text: (f) => [f.title, approvedText(f)].filter(Boolean).join(" · "),
            render: (f) => <span className="ql-q"><b>{f.title}</b>{f.client_decision === "approved" && <ApprovedBadge f={f} />}</span> },
          { key: "category", label: "Category", width: 1.6, text: (f) => f.category ?? "" },
          { key: "priority", label: "Priority", width: 1, sortValue: (f) => ["High", "Medium", "Low"].indexOf(f.priority), render: (f) => <span className={`pill ${PRI[f.priority]}`}>{f.priority}</span> },
          { key: "effort", label: "Effort", width: 1.3, text: (f) => f.effort ?? "" },
          { key: "status", label: "Status", width: 1.3, render: (f) => <span className={`pill ${FST[f.status]}`}>{f.status}</span> },
          { key: "annual_impact", label: "Annual Impact", width: 1.3, numeric: true, text: (f) => money(f.annual_impact), sortValue: (f) => Number(f.annual_impact ?? 0) },
          { key: "one_time_cost", label: "One-Time Cost", width: 1.2, numeric: true, text: (f) => money(f.one_time_cost), sortValue: (f) => Number(f.one_time_cost ?? 0) },
          { key: "client_visible", label: "Show To Client", width: 1.1, text: (f) => (f.client_visible ? "Yes" : "No"), sortValue: (f) => (f.client_visible ? 1 : 0),
            render: (f) => <span onClick={(ev) => ev.stopPropagation()} onKeyDown={(ev) => ev.stopPropagation()}><button type="button" className={`switch ${f.client_visible ? "on" : ""}`} role="switch" aria-checked={f.client_visible} aria-label={`Show ${f.title} To Client`} onClick={() => toggleShow(f)} /></span> },
        ]} />
      </>}

      {tab === "tasks" && <>
        <div className="toolbar" style={{ alignItems: "center" }}><span className="grow note">{done} of {tasks.length} done</span><button className="btn primary shimmer" onClick={() => add("engagement_tasks", `Add ${tk.singular}`, { status: "To Do" })}><Icon name="plus" />Add {tk.singular}</button></div>
        <DataTable tableKey="tasks" rows={tasks} bulk={{ table: "engagement_tasks", noun: "task", nameOf: (t) => t.title, ctx: { pickLists: p.pickLists } }} onRowClick={(t) => add("engagement_tasks", `Edit ${tk.singular}`, t as unknown as Record<string, unknown>)} empty={`No ${tk.inSentencePlural} yet.`} columns={[
          { key: "done", label: "Done", width: 0.7, sortValue: (t) => (t.status === "Done" ? 1 : 0), text: (t) => (t.status === "Done" ? "Yes" : "No"),
            render: (t) => <input type="checkbox" checked={t.status === "Done"} onClick={(ev) => ev.stopPropagation()} onChange={() => toggleTask(t)} aria-label={`Mark ${t.title} ${t.status === "Done" ? "not done" : "done"}`} style={{ width: 18, height: 18, accentColor: "var(--sl-yellow)" }} /> },
          { key: "title", label: tk.singular, width: 3.2, render: (t) => <span className="ell" style={{ fontWeight: 600, textDecoration: t.status === "Done" ? "line-through" : undefined, opacity: t.status === "Done" ? 0.6 : 1 }}>{t.title}</span>, text: (t) => t.title },
          { key: "status", label: "Status", width: 1.5, render: (t) => <span className={`pill ${TST[t.status]}`}>{t.status}</span> },
          { key: "due_date", label: "Due", width: 1.3, text: (t) => fmtDate(t.due_date), sortValue: (t) => t.due_date ?? "9", render: (t) => <span className="mono" style={{ color: t.status !== "Done" && t.due_date && t.due_date < now.slice(0, 10) ? "var(--sl-red)" : undefined }}>{fmtDate(t.due_date)}</span> },
          { key: "assigned_to", label: "Assigned To", width: 1.3, text: (t) => t.assigned_to ?? "" },
          { key: "client_action", label: "Client To Do", width: 1.2, text: (t) => (t.client_action ? "Yes" : ""), render: (t) => t.client_action ? <span className="pill p-att">Client</span> : <span className="note">—</span> },
        ]} />
      </>}

      {tab === "savings" && p.savings?.node}
      {tab === "documents" && p.docsRollup}

      {tab === "files" && <>
        <div className="toolbar" style={{ alignItems: "center" }}>
          <p className="note grow" style={{ margin: 0 }}>Every {fl.inSentence} attached to this {eng.inSentence}, including {mt.inSentence} recordings, transcripts and discovery uploads. Click to preview.</p>
          <input ref={fileInput} type="file" multiple hidden onChange={(ev) => { uploadGeneral(ev.target.files); ev.target.value = ""; }} />
          <button className="btn primary shimmer" onClick={() => fileInput.current?.click()} disabled={!!busy}><Icon name="upload" />{busy || `Upload ${fl.plural}`}</button>
        </div>
        <div className="grid" style={{ marginBottom: 14 }}>
          <section className="card size-l" style={{ "--c": "var(--sl-amber)" } as React.CSSProperties}><div className="c-h"><span className="dot" /><h3>Request {fl.plural} From Client</h3>
            <span className="meta">{p.fileRequests.filter((r) => r.status === "open").length} Waiting</span></div>
            <FileRequests companyId={c.id} engagementId={e.id} requests={p.fileRequests} files={files} /></section>
          <section className="card size-l" style={{ "--c": "var(--sl-blue-soft)" } as React.CSSProperties}><div className="c-h"><span className="dot" /><h3>Shared With Client</h3>
            <span className="meta">{files.filter((f) => f.visibility === "Shared With Client").length} Of {files.length}</span></div>
            <SharedFiles files={files} /></section>
        </div>
        <AttachmentList files={files} empty={`No ${fl.inSentencePlural} yet.`} />
      </>}

      {form && <RecordForm table={form.table} title={form.title} fields={FORMS[form.table]} initial={form.initial} ctx={{ pickLists: p.pickLists }}
        headerExtra={form.table === "findings" && form.initial?.client_decision === "approved" ? <ApprovedBadge f={form.initial as unknown as Finding} /> : undefined}
        fixed={{ engagement_id: e.id }} deletable={!!form.initial?.id} onClose={() => setForm(null)} />}
      {edit && <EngagementForm engagement={e} types={p.types} companies={p.companies} contacts={p.contacts} pickLists={p.pickLists} onClose={() => setEdit(false)} />}
    </>
  );
}
