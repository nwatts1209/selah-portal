"use client";
import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DataTable } from "@/components/ui/DataTable";
import { RecordForm } from "@/components/ui/RecordForm";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { EngagementForm } from "@/components/crm/EngagementForm";
import { FileRequests, SharedFiles, type FileRequest, type PortalMessage } from "@/components/portal-admin/PortalPanels";
import { AttachmentList } from "@/components/crm/AttachmentList";
import type { LoggedComm } from "@/components/crm/EngagementComms";
import type { NextStepCtx } from "@/components/engagement-flow/NextStep";
import { EngagementHeader, MessageClient, type TabDef } from "@/components/engagement-v2/EngagementHeader";
import { OverviewTab } from "@/components/engagement-v2/OverviewTab";
import { EngagementCrm } from "@/components/engagement-v2/EngagementCrm";
import type { ActionState } from "@/lib/nextActions";
import { DocumentsTab } from "@/components/engagement-v2/DocumentsTab";
import { ActivityTab } from "@/components/engagement-v2/ActivityTab";
import { processState, type CheckRow, type ProcessFacts, type ProcessStep } from "@/lib/process";
import { buildActivity, daysBetweenDates, engagementHealth, keyDates, moneySummary, savingsSummary, timelineSummary } from "@/lib/engagementV2";
import type { EngagementQuestion } from "@/lib/questions";
import type { DocRow } from "@/lib/docs/types";
import type { SavingsVendor } from "@/lib/savings";
import { FORMS } from "@/lib/forms";
import { feeText } from "../EngagementsView";
import { term } from "@/lib/terms";
import { saveRecord } from "@/lib/actions";
import { uploadFiles } from "@/lib/upload";
import type { Company, CompanyLite, Contact, Engagement, EngagementType, FileRow, Finding, Meeting, Note, PickLists, Task } from "@/lib/types";
import { fmtDate, money } from "@/lib/types";
import { useStudio } from "@/lib/useStudio";
import { StageBlade } from "@/components/studio/Studio";
import { ReleaseGate } from "@/components/engagement-v2/ReleaseGate";

export type DocEvent = { id: string; number: string | null; doc_type: string; title: string | null; total: number; sent_at: string | null };
export type SigRow = { document_id: string | null; kind: string; status: string; reminder_days: number | null; expires_at: string | null; created_at: string | null; completed_at: string | null };

type Props = {
  engagement: Engagement; company: Company; logoUrl?: string; types: EngagementType[]; companies: CompanyLite[]; contacts: Contact[]; pickLists: PickLists;
  questions: EngagementQuestion[]; fileRequests: FileRequest[];
  findings: Finding[]; tasks: Task[]; meetings: Meeting[]; files: FileRow[]; comms: LoggedComm[]; notes: Note[]; messages: PortalMessage[];
  docs: DocRow[]; docEvents: DocEvent[]; sigs: SigRow[]; savingsDocIds: string[]; vendors: SavingsVendor[]; services: string[];
  /** Stage history (Telemetry Blade), planned deliverables from the services, saved Not Now / Done states. */
  history?: { stage: string; entered_at: string }[]; deliverables?: string[]; actionStates?: ActionState[];
  tab: string; filter: string; userName: string; owner: string; today: string; now: string;
  /** Bill audit Savings tab (only for cost-review engagements or ones already tracking savings). */
  savings?: { node: React.ReactNode; count: number };
  /** Next Step card (Your Process). */
  process?: { steps: ProcessStep[]; facts: ProcessFacts; checks: CheckRow[]; ctx: NextStepCtx };
  /** Server-rendered tabs (each loads its own data). */
  dashboard?: React.ReactNode; discovery?: React.ReactNode; calculators?: React.ReactNode;
};
const PRI: Record<string, string> = { High: "p-bad", Medium: "p-att", Low: "p-info" };
const FST: Record<string, string> = { Identified: "p-info", Recommended: "p-att", Approved: "p-gold", Implemented: "p-done", Declined: "p-mute" };

const approvedText = (f: Finding) => f.client_decision === "approved" ? `Approved By Client${f.client_decided_by ? ` · ${f.client_decided_by}` : ""}${f.client_decided_at ? ` · ${fmtDate(f.client_decided_at)}` : ""}` : "";
/** "✓ Approved By Client · Marcus Reyes · Dec 02, 2026" (set when the client approves it in the portal). */
function ApprovedBadge({ f }: { f: Finding }) {
  return <span className="pill p-done ell" style={{ alignSelf: "flex-start", maxWidth: "100%" }} title={approvedText(f)}>✓ {approvedText(f)}</span>;
}

export function EngagementView(p: Props) {
  const { engagement: e, company: c, findings, tasks, meetings, files } = p;
  const [edit, setEdit] = useState(false);
  const [msg, setMsg] = useState(false);
  const [form, setForm] = useState<{ table: string; title: string; initial?: Record<string, unknown> & { id?: string } } | null>(null);
  const [busy, setBusy] = useState("");
  const [arrange, setArrange] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const router = useRouter(); const toast = useToast();
  const eng = term("engagement"), fnd = term("finding"), fl = term("file"), Q = term("question"), tk = term("task"), mt = term("meeting"), inv = term("invoice");
  const type = p.types.find((t) => t.id === e.engagement_type_id);
  const primary = p.contacts.find((x) => x.id === e.primary_contact_id) ?? null;
  const companyContacts = useMemo(() => p.contacts.filter((x) => x.company_id === c.id && x.status !== "Inactive"), [p.contacts, c.id]);

  // ---- Overview numbers (real data only; null shows as "—") ----
  const m = useMemo(() => moneySummary(p.docs, p.today, e.fee_amount), [p.docs, p.today, e.fee_amount]);
  const sv = useMemo(() => savingsSummary(findings, p.vendors), [findings, p.vendors]);
  const tl = useMemo(() => timelineSummary(e.start_date, e.target_end_date, p.today, e.stage === "Closed" ? e.closed_date : null), [e.start_date, e.target_end_date, e.stage, e.closed_date, p.today]);
  const ps = useMemo(() => p.process ? processState(p.process.steps, e.stage, p.process.facts, p.process.checks) : null, [p.process, e.stage]);
  const stepNames = ps ? ps.steps.map((s) => s.step.name) : [];
  const stepIdx = ps ? Math.min(ps.current, stepNames.length) : 0;
  const waitingSince = p.questions.filter((q) => q.status === "sent").map((q) => q.sent_at).filter((x): x is string => !!x).sort()[0];
  const health = engagementHealth({ stage: e.stage, status: e.status, target: e.target_end_date, today: p.today, overdueInvoices: m.overdueCount, stepIndex: stepIdx, stepCount: stepNames.length || 1,
    pctElapsed: tl.pct, oldestWaitingDays: waitingSince ? daysBetweenDates(waitingSince, p.today) : null });
  const dates = useMemo(() => keyDates({ today: p.today, meetings, docs: p.docs, sigs: p.sigs, questions: p.questions, tasks, target: e.target_end_date, stage: e.stage,
    labels: { meeting: mt.singular, invoice: inv.singular, question: Q.singular, questions: Q.plural, task: tk.singular } }), [p.today, meetings, p.docs, p.sigs, p.questions, tasks, e.target_end_date, e.stage, mt.singular, inv.singular, Q.singular, Q.plural, tk.singular]);
  const activity = useMemo(() => {
    const pays = new Map(p.docs.map((d) => [d.id, d.payments]));
    return buildActivity({
      now: p.now, comms: p.comms, meetings, notes: p.notes, messages: p.messages, questions: p.questions,
      uploads: files.filter((f) => f.file_role === "Client Upload"), docs: p.docEvents.map((d) => ({ ...d, payments: pays.get(d.id) ?? [] })), sigs: p.sigs, tasks,
      labels: { question: Q.singular, questions: Q.plural, file: fl.singular, files: fl.plural },
    });
  }, [p.now, p.comms, meetings, p.notes, p.messages, p.questions, files, p.docEvents, p.docs, p.sigs, tasks, Q.singular, Q.plural, fl.singular, fl.plural]);
  const recent = activity.filter((a) => !a.upcoming && a.kind !== "task").slice(0, 5);

  const tabs: TabDef[] = [
    { key: "overview", label: "Overview" }, { key: "dashboard", label: "Dashboard" },
    { key: "discovery", label: "Discovery", count: p.questions.length || undefined }, { key: "calculators", label: "Calculators" },
    { key: "findings", label: fnd.plural, count: findings.length },
    ...(p.savings ? [{ key: "savings", label: "Savings", count: p.savings.count }] : []),
    { key: "documents", label: term("document").plural, count: p.docs.length }, { key: "activity", label: "Activity" }, { key: "files", label: fl.plural, count: files.length },
  ];
  const tab = tabs.some((t) => t.key === p.tab) ? p.tab : "overview";
  const studioOn = useStudio();
  const add = (table: string, title: string, initial?: Record<string, unknown>) => setForm({ table, title, initial });
  const addFinding = () => add("findings", `Add ${fnd.singular}`, { status: "Identified", priority: "Medium" });
  async function toggleShow(f: Finding) {
    const r = await saveRecord("findings", f.id, { client_visible: !f.client_visible });
    if (!r.ok) return toast(r.error, true);
    toast(f.client_visible ? "Hidden From Client" : "Shown To Client"); router.refresh();
  }
  async function uploadGeneral(list: FileList | null) {
    if (!list?.length) return;
    const { errors } = await uploadFiles(list, { company_id: c.id, engagement_id: e.id, file_role: "Supporting Document", uploaded_by_name: p.userName }, setBusy);
    errors.forEach((x) => toast(x, true)); setBusy(""); toast("Uploaded"); router.refresh();
  }

  return (
    <div className="ev">
      <EngagementHeader e={e} c={c} logoUrl={p.logoUrl} type={type} services={p.services} primary={primary} owner={p.owner} health={health} tabs={tabs} tab={tab}
        steps={stepNames.length ? { current: stepIdx, count: stepNames.length, name: stepNames[Math.min(stepIdx, stepNames.length - 1)] } : undefined} fee={feeText(e)}
        onAddFinding={addFinding} onEdit={() => setEdit(true)} onMessage={() => setMsg(true)}>

      {/* iPad Studio progress band (design/mockups/ipad/Engagement.dc.html): how far along, the day count, the finish date and the stage bar. */}
      {studioOn && <section className="card eband" aria-label="Progress">
        <div className="row">
          <div><small>Overall</small><b>{stepNames.length ? `${Math.round((Math.min(stepIdx, stepNames.length) / stepNames.length) * 100)}%` : "—"}</b></div>
          <div><small>Day</small><b>{tl.daysUsed != null ? `${tl.daysUsed}${tl.daysTotal ? ` / ${tl.daysTotal}` : ""}` : "—"}</b></div>
          <div><small>Finish</small><b>{e.target_end_date ? fmtDate(e.target_end_date) : "Not Set"}</b></div>
          <span className={`pill ${health.pill}`}>{health.label}</span>
          <span className="sp" />
          {sv.found != null && <div><small>Found</small><b style={{ color: "var(--sl-lime)" }}>{money(sv.found)}/Yr</b></div>}
        </div>
        <StageBlade stage={e.stage} labels />
      </section>}

      {tab === "overview" && <EngagementCrm e={e} c={c} primary={primary} ps={ps} money={m} savings={sv} docs={p.docs} tasks={tasks} files={files} messages={p.messages} questions={p.questions}
        activity={activity} history={p.history ?? []} deliverables={p.deliverables ?? []} services={p.services} today={p.today} actionStates={p.actionStates ?? []} editing={arrange} setEditing={setArrange} />}
      {tab === "overview" && <OverviewTab e={e} userName={p.userName} primary={primary} contacts={companyContacts} money={m} savings={sv} timeline={tl}
        keyDates={dates} recent={recent} steps={{ names: stepNames, current: stepIdx }} process={p.process} pickLists={p.pickLists} docs={p.docs} findings={p.findings} today={p.today} />}

      {tab === "dashboard" && p.dashboard}
      {tab === "discovery" && p.discovery}
      {tab === "calculators" && p.calculators}

      {tab === "findings" && <div>
        <ReleaseGate e={e} findings={findings} docs={p.docs} />
        <div className="toolbar" style={{ alignItems: "center" }}>
          <span className="grow note">{findings.filter((f) => f.client_visible).length} Shown To Client · {findings.filter((f) => f.client_decision === "approved").length} Approved By Client</span>
          <Link className="btn" href={`/engagements/${e.id}/report`}><Icon name="doc" />Report Builder</Link>
          <Link className="btn" href={`/engagements/${e.id}/meeting`}><Icon name="users" />Meeting Mode</Link>
          <Link className="btn" href={`/research?engagement=${e.id}`}><Icon name="search" />Research Bench</Link>
          <button className="btn primary shimmer" onClick={addFinding}><Icon name="plus" />Add {fnd.singular}</button>
        </div>
        <DataTable tableKey="findings" rows={findings} bulk={{ table: "findings", noun: "finding", nameOf: (f) => f.title, ctx: { pickLists: p.pickLists } }} onRowClick={(f) => router.push(`/engagements/${e.id}/findings/${f.id}`)} rowHref={(f) => `/engagements/${e.id}/findings/${f.id}`} empty={`No ${fnd.inSentencePlural} yet.`} columns={[
          { key: "title", label: fnd.singular, width: 3, text: (f) => [f.title, approvedText(f)].filter(Boolean).join(" · "),
            render: (f) => <span className="ql-q"><b>{f.title}</b>{f.client_decision === "approved" && <ApprovedBadge f={f} />}</span> },
          { key: "category", label: "Category", width: 1.6, text: (f) => f.category ?? "" },
          { key: "priority", label: "Priority", width: 1, sortValue: (f) => ["High", "Medium", "Low"].indexOf(f.priority), render: (f) => <span className={`pill ${PRI[f.priority]}`} title={f.priority}>{f.priority}</span> },
          { key: "effort", label: "Effort", width: 1.3, text: (f) => f.effort ?? "" },
          { key: "status", label: "Status", width: 1.3, render: (f) => <span className={`pill ${FST[f.status] ?? "p-mute"}`} title={f.status}>{f.status}</span> },
          { key: "annual_impact", label: "Annual Impact", width: 1.3, numeric: true, text: (f) => money(f.annual_impact), sortValue: (f) => Number(f.annual_impact ?? 0) },
          { key: "one_time_cost", label: "One-Time Cost", width: 1.2, numeric: true, text: (f) => money(f.one_time_cost), sortValue: (f) => Number(f.one_time_cost ?? 0) },
          { key: "client_visible", label: "Show To Client", width: 1.1, text: (f) => (f.client_visible ? "Yes" : "No"), sortValue: (f) => (f.client_visible ? 1 : 0),
            render: (f) => <span onClick={(ev) => ev.stopPropagation()} onKeyDown={(ev) => ev.stopPropagation()}><button type="button" className={`switch ${f.client_visible ? "on" : ""}`} role="switch" aria-checked={f.client_visible} aria-label={`Show ${f.title} To Client`} onClick={() => toggleShow(f)} /></span> },
        ]} />
      </div>}

      {tab === "savings" && p.savings?.node}

      {tab === "documents" && <DocumentsTab rows={p.docs} savingsDocIds={p.savingsDocIds} companyId={c.id} engagementId={e.id} today={p.today}
        waitingToSign={[...new Set(p.sigs.filter((s) => s.kind === "sign" && s.status === "Sent" && s.document_id).map((s) => s.document_id!))]} />}

      {tab === "activity" && <ActivityTab engagementId={e.id} companyId={c.id} primaryContactId={primary?.id ?? null} items={activity} filter={p.filter}
        comms={p.comms} meetings={meetings} files={files} notes={p.notes} tasks={tasks} pickLists={p.pickLists} userName={p.userName} today={p.today} onMessage={() => setMsg(true)} />}

      {tab === "files" && <div>
        <div className="toolbar" style={{ alignItems: "center" }}>
          <p className="note grow" style={{ margin: 0 }}>Every {fl.inSentence} on this {eng.inSentence}, including {mt.inSentence} recordings and client uploads.</p>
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
      </div>}
      </EngagementHeader>

      {form && <RecordForm table={form.table} title={form.title} fields={FORMS[form.table]} initial={form.initial} ctx={{ pickLists: p.pickLists }}
        headerExtra={form.table === "findings" && form.initial?.client_decision === "approved" ? <ApprovedBadge f={form.initial as unknown as Finding} /> : undefined}
        fixed={{ engagement_id: e.id }} deletable={!!form.initial?.id} onClose={() => setForm(null)} />}
      {edit && <EngagementForm engagement={e} types={p.types} companies={p.companies} contacts={p.contacts} pickLists={p.pickLists} onClose={() => setEdit(false)} />}
      {msg && <MessageClient e={e} c={c} primary={primary} onClose={() => setMsg(false)} />}
    </div>
  );
}
