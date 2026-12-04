"use client";
import "./flow.css";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Help } from "@/components/ui/Help";
import { Modal } from "@/components/ui/Modal";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { RecordForm } from "@/components/ui/RecordForm";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { ClientStatusBox } from "@/components/portal-admin/PortalPanels";
import { FORMS } from "@/lib/forms";
import { saveRecord } from "@/lib/actions";
import { inviteToPortal } from "@/lib/portalAdminActions";
import { sendStartingRequests, setChecklistItem, shareFindings, skipStep } from "@/lib/engagementFlowActions";
import { processState, type ActionId, type CheckRow, type ItemState, type ProcessFacts, type ProcessStep } from "@/lib/process";
import { term } from "@/lib/terms";
import { STAGES, money, type Contact, type PickLists } from "@/lib/types";

/** What the one-click buttons need to open the right screen, already filled in. */
export type NextStepCtx = {
  companyId: string; engagementId: string; stage: string; clientNow: string | null; clientNext: string | null;
  mainContact: Pick<Contact, "id" | "first_name" | "email" | "portal_access"> | null;
  /** Newest proposal on this engagement (not void). */
  proposal: { id: string; number: string | null; total: number } | null;
  /** Draft or sent deposit invoice, if one exists. */
  depositInvoice: { id: string; number: string | null } | null;
  /** 50% of the fixed fees (from the proposal or the services), for a deposit invoice made by hand. */
  depositAmount: number;
  serviceId: string | null; draftQuestions: number; fileRequests: number; findings: number; hasSavings: boolean;
};

type Form = { table: string; title: string; initial: Record<string, unknown> };
type Ask = { title: string; body: string; go: () => Promise<void>; label: string };
const months = (n: number) => { const d = new Date(); d.setMonth(d.getMonth() + n); return d.toISOString().slice(0, 10); };

/** Next Step card on the engagement Overview (above the tiles): where it is in Your Process and what to do now. */
export function NextStep({ steps, facts, checks: saved, ctx, pickLists, hideTrack }: {
  steps: ProcessStep[]; facts: ProcessFacts; checks: CheckRow[]; ctx: NextStepCtx; pickLists: PickLists;
  /** Leave out the small step bar (the page already shows the full step tracker above the card). */
  hideTrack?: boolean;
}) {
  const router = useRouter(); const toast = useToast();
  const [checks, setChecks] = useState<CheckRow[]>(saved);
  useEffect(() => setChecks(saved), [saved]);
  const [form, setForm] = useState<Form | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [clientBox, setClientBox] = useState(false);
  const [stagePick, setStagePick] = useState(false);
  const [busy, setBusy] = useState(false);
  const st = useMemo(() => processState(steps, ctx.stage, facts, checks), [steps, ctx.stage, facts, checks]);
  const E = term("engagement"), Q = term("question"), F = term("finding"), M = term("meeting"), I = term("invoice"), P = term("proposal");
  const cur = st.steps[st.current];
  const docs = (q: string) => `/documents?${q}&company=${ctx.companyId}&engagement=${ctx.engagementId}`;
  /** New invoices and reports from here are linked to the proposal (same company, engagement and contact). */
  const fromProposal = ctx.proposal ? `&link=${ctx.proposal.id}` : "";

  async function tick(x: ItemState) {
    if (x.auto) return;
    const done = !x.done;
    setChecks((c) => [...c.filter((r) => r.item_key !== x.key), ...(done ? [{ item_key: x.key, done_at: new Date().toISOString(), skipped: false }] : [])]);
    const r = await setChecklistItem(ctx.engagementId, x.key, done);
    if (!r.ok) { toast(r.error, true); setChecks(saved); return; }
    router.refresh();
  }
  async function setStage(s: string) {
    setBusy(true);
    // Same update as the stage tracker (a database trigger records the stage history).
    const r = await saveRecord("engagements", ctx.engagementId, { stage: s, ...(s === "Closed" ? { closed_date: new Date().toISOString().slice(0, 10) } : {}) });
    setBusy(false);
    if (!r.ok) return toast(r.error, true);
    toast(`Moved To ${s}`); setStagePick(false); router.refresh();
  }
  async function skip() {
    if (!cur) return;
    setBusy(true);
    const keys = cur.items.filter((x) => !x.done).map((x) => x.key);
    const nxt = steps[st.current + 1];
    const r = await skipStep(ctx.engagementId, keys, nxt && nxt.stage !== ctx.stage && STAGES.indexOf(nxt.stage) > STAGES.indexOf(ctx.stage as typeof STAGES[number]) ? nxt.stage : null);
    setBusy(false);
    if (!r.ok) return toast(r.error, true);
    setChecks((c) => [...c, ...keys.map((k) => ({ item_key: k, done_at: new Date().toISOString(), skipped: true }))]);
    toast(`Skipped ${cur.step.name}`); router.refresh();
  }

  /** The button (and sub-line) for an item's one-click action. */
  function action(a: ActionId | null): { label: string; sub?: string; href?: string; run?: () => void } | null {
    const meeting = (title: string, meeting_type: string, status = "Scheduled") => () => setForm({ table: "engagement_meetings", title: `Add ${M.singular}`, initial: { title, meeting_type, status } });
    const c = ctx.mainContact;
    switch (a) {
      case "logCall": return { label: "Log Call", run: meeting("Intro Call", "Discovery Call", "Completed") };
      case "createProposal": return { label: `Create ${P.singular}`, href: docs(`new=proposal${ctx.serviceId ? `&service=${ctx.serviceId}` : ""}`) };
      case "openProposal": return ctx.proposal ? { label: `Open ${P.singular}`, href: `/documents?doc=${ctx.proposal.id}` } : { label: `Create ${P.singular}`, href: docs("new=proposal") };
      case "sendProposal": return ctx.proposal ? { label: "Review & Send", sub: [ctx.proposal.number, money(ctx.proposal.total)].filter(Boolean).join(" · "), href: `/documents?doc=${ctx.proposal.id}` } : null;
      case "depositInvoice": return ctx.depositInvoice
        ? { label: "Review & Send", sub: `${ctx.depositInvoice.number ?? "Draft"} · Deposit ${I.singular} Ready`, href: `/documents?doc=${ctx.depositInvoice.id}` }
        : ctx.depositAmount > 0 ? { label: `Create ${I.singular}`, sub: `50% Deposit · ${money(ctx.depositAmount)}, Due On Receipt`, href: docs(`new=invoice&deposit=${ctx.depositAmount}${ctx.proposal ? `&from=${ctx.proposal.id}` : ""}`) }
        : { label: `Create ${I.singular}`, href: docs(`new=invoice${fromProposal}`) };
      case "invite":
        if (!c) return null;
        if (!c.email) return { label: `Add ${c.first_name}'s Email`, href: `/contacts/${c.id}` };
        return { label: `Invite ${c.first_name}`, sub: `Sends a sign-in link to ${c.email}`, run: () => setAsk({ title: "Invite To Portal", label: "Send Invite", body: `Send ${c.first_name} a sign-in link at ${c.email}? This turns on their portal access.`,
          go: async () => { const r = await inviteToPortal(c.id); if (!r.ok) return toast(r.error, true); toast(r.message ?? "Invite Sent"); router.refresh(); } }) };
      case "sendQuestions": {
        const n = ctx.draftQuestions;
        if (!n && !ctx.fileRequests) return { label: `Load ${Q.plural}`, href: `/engagements/${ctx.engagementId}?tab=discovery` };
        return { label: n ? `Send ${n} ${n === 1 ? Q.singular : Q.plural}` : "Send Requests", sub: ctx.fileRequests ? `Plus ${ctx.fileRequests} file ${ctx.fileRequests === 1 ? "request" : "requests"}` : undefined,
          run: () => setAsk({ title: `Send Starting ${Q.plural}`, label: "Send", body: `They show on the client's To-Do in the portal. ${c?.portal_access ? "" : "They see them once they're invited."}`.trim(),
            go: async () => { const r = await sendStartingRequests(ctx.engagementId); if (!r.ok) return toast(r.error, true); toast(`Sent ${r.questions} ${r.questions === 1 ? Q.singular : Q.plural}`); router.refresh(); } }) };
      }
      case "kickoff": return { label: "Schedule", sub: `Opens the ${M.inSentence} form`, run: meeting("Kickoff Meeting", "Check-In") };
      case "addFinding": return { label: `Add ${F.singular}`, run: () => setForm({ table: "findings", title: `Add ${F.singular}`, initial: { status: "Identified", priority: "Medium" } }) };
      case "clientStatus": return { label: "Edit", run: () => setClientBox(true) };
      case "findingsMeeting": return { label: "Schedule", run: meeting(`${F.plural} ${M.singular}`, "Presentation") };
      case "shareFindings": return ctx.findings ? { label: `Share ${F.plural}`, run: () => setAsk({ title: `Share ${F.plural}`, label: "Share", body: `Show all ${ctx.findings} ${ctx.findings === 1 ? F.inSentence : F.inSentencePlural} (except declined ones) to the client so they can approve them in the portal?`,
        go: async () => { const r = await shareFindings(ctx.engagementId); if (!r.ok) return toast(r.error, true); toast(`${r.count} Shown To Client`); router.refresh(); } }) } : null;
      case "phaseInvoice": case "contingencyInvoice": return { label: `Create ${I.singular}`, href: docs(`new=invoice${fromProposal}`) };
      case "openSavings": return ctx.hasSavings ? { label: "Open Savings", href: `/engagements/${ctx.engagementId}?tab=savings` } : null;
      case "finalReport": return { label: "Create Report", href: docs(`new=document${fromProposal}`) };
      case "askReview": return { label: "Send Request", sub: "Opens Messages", href: `/companies/${ctx.companyId}?tab=messages` };
      case "checkIn": return { label: "Set Reminder", run: () => setForm({ table: "engagement_tasks", title: `Add ${term("task").singular}`, initial: { title: "6-Month Check-In", status: "To Do", due_date: months(6) } }) };
      default: return null;
    }
  }

  const firstOpen = cur?.items.find((x) => !x.done && action(x.action))?.key;
  const n = steps.length;

  return (
    <section className="ns" aria-label="Next Step">
      <div className="ns-top">
        <div>
          <div className="ns-eye">{cur ? `Next Step · ${st.current + 1} Of ${n}` : "Your Process"}</div>
          <h2>{cur ? cur.step.name : "All Steps Done"}</h2>
        </div>
        <div className="ns-acts">
          <Help label="About Next Step">Follows Your Process (Settings › Your Process). Items tick themselves off when the portal sees them happen, like a signature coming back.</Help>
          <ActionMenu label="Next Step Options" items={[
            ...(cur ? [{ label: "Skip Next Step", icon: <Icon name="refresh" />, onSelect: skip, disabled: busy }] : []),
            { label: "Change Stage", icon: <Icon name="layers" />, onSelect: () => setStagePick(true) },
            { label: "Edit Your Process", icon: <Icon name="gear" />, onSelect: () => router.push("/settings?s=process") },
          ]} />
        </div>
      </div>
      {!hideTrack && <div className="ns-track" style={{ "--n": n } as React.CSSProperties} role="list" aria-label={`Where this ${E.inSentence} is in your process`}>
        {st.steps.map((s) => <div key={s.step.key} role="listitem" className={s.index < st.current ? "done" : s.index === st.current ? "now" : ""} title={s.step.name}
          aria-current={s.index === st.current ? "step" : undefined}><i /><span>{s.step.name}</span></div>)}
      </div>}
      {cur && <div className="ns-todo">
        {cur.items.map((x) => {
          const a = x.done ? null : action(x.action);
          const sub = x.auto ? "Done Automatically" : x.skipped ? "Skipped" : a?.sub;
          const btnCls = `btn sm ${x.key === firstOpen ? "primary" : ""}`;
          return (
            <div key={x.key} className={`ns-it ${x.done ? "done" : ""}`}>
              <button type="button" className="ns-ck" onClick={() => tick(x)} disabled={x.auto} aria-pressed={x.done}
                aria-label={x.auto ? `${x.label}: Ticked Automatically` : x.done ? `Mark ${x.label} Not Done` : `Mark ${x.label} Done`}
                title={x.auto ? "Ticked Automatically: The Portal Saw This Happen" : undefined}>{x.done ? "✓" : ""}</button>
              <span><b>{x.label}</b>{sub && <small className={x.auto ? "ns-auto" : undefined}>{sub}</small>}</span>
              {a && (a.href ? <Link className={btnCls} href={a.href}>{a.label}</Link> : <button type="button" className={btnCls} onClick={a.run}>{a.label}</button>)}
            </div>
          );
        })}
      </div>}
      {st.ready && st.next && st.moveStage && <div className="ns-all">
        <button type="button" className="btn primary shimmer" disabled={busy} onClick={() => setStage(st.moveStage!)}>Move To {st.next.name} →</button>
        <span className="note">Sets the stage to {st.moveStage}.</span>
      </div>}

      {form && <RecordForm table={form.table} title={form.title} fields={FORMS[form.table]} initial={form.initial} ctx={{ pickLists }}
        fixed={form.table === "engagement_meetings" ? { engagement_id: ctx.engagementId, company_id: ctx.companyId } : { engagement_id: ctx.engagementId }} onClose={() => setForm(null)} />}
      {ask && <Modal title={ask.title} onClose={() => setAsk(null)} footer={<>
        <button type="button" className="btn" onClick={() => setAsk(null)}>Cancel</button>
        <button type="button" className="btn primary" disabled={busy} onClick={async () => { setBusy(true); await ask.go(); setBusy(false); setAsk(null); }}>{busy ? "Working…" : ask.label}</button>
      </>}><p style={{ margin: 0 }}>{ask.body}</p></Modal>}
      {clientBox && <Modal title="What The Client Sees" onClose={() => setClientBox(false)}><ClientStatusBox engagementId={ctx.engagementId} now={ctx.clientNow} next={ctx.clientNext} /></Modal>}
      {stagePick && <Modal title="Change Stage" onClose={() => setStagePick(false)}>
        <div className="se-choice">{STAGES.map((s) => <button key={s} type="button" className={`se-opt ${s === ctx.stage ? "on" : ""}`} aria-pressed={s === ctx.stage} disabled={busy}
          onClick={() => (s === ctx.stage ? setStagePick(false) : setStage(s))}><b>{s}</b></button>)}</div>
      </Modal>}
    </section>
  );
}
