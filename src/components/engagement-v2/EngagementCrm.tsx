"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { RearrangeButton, Tiles, type TileDef } from "@/components/ui/Tiles";
import { ActivityFeed, Deliverables, KvList, NeedsOk, NextBestActions, TasksCard, TelemetryBlade, deliverablesOf, shortDay, type OkItem } from "@/components/crm/CrmBlocks";
import { journey, stagePlan } from "@/lib/journey";
import { useTaskAdder } from "@/components/crm/TaskAdd";
import { nextActions, type ActionState } from "@/lib/nextActions";
import type { ProcessState } from "@/lib/process";
import type { ActItem, MoneySummary, SavingsSummary } from "@/lib/engagementV2";
import type { DocRow } from "@/lib/docs/types";
import type { PortalMessage } from "@/components/portal-admin/PortalPanels";
import type { EngagementQuestion } from "@/lib/questions";
import type { Company, Contact, Engagement, FileRow, Task } from "@/lib/types";
import { money } from "@/lib/types";
import { term } from "@/lib/terms";

const dayDiff = (a: string, b: string) => Math.round((new Date(`${b.slice(0, 10)}T12:00:00`).getTime() - new Date(`${a.slice(0, 10)}T12:00:00`).getTime()) / 86_400_000);

/**
 * Engagement overview, mockup blocks (crm-blend-forge.html): Telemetry Blade, Next Best Actions, To Finish / Money / Deliverables,
 * Tasks + Activity with Quick Log, and Needs Your OK. All from existing data; one tile board so it can be rearranged.
 */
export function EngagementCrm({ e, c, primary, ps, money: m, savings: sv, docs, tasks, files, messages, questions, activity, history, deliverables, services, today, actionStates, editing, setEditing }: {
  e: Engagement; c: Company; primary: Contact | null; ps: ProcessState | null; money: MoneySummary; savings: SavingsSummary;
  docs: DocRow[]; tasks: Task[]; files: FileRow[]; messages: PortalMessage[]; questions: EngagementQuestion[]; activity: ActItem[];
  history: { stage: string; entered_at: string }[]; deliverables: string[]; services: string[]; today: string; actionStates: ActionState[];
  editing: boolean; setEditing: (v: boolean) => void;
}) {
  const [taskWho, setTaskWho] = useState<"us" | "them">("us");
  const taskEng = useMemo(() => [{ id: e.id, label: [e.number, e.name].filter(Boolean).join(" · "), start_date: e.start_date }], [e.id, e.number, e.name, e.start_date]);
  const adder = useTaskAdder({ engagements: taskEng, tasks, today });
  const eng = term("engagement");
  const j = useMemo(() => journey(e.stage, history, today, stagePlan(e.start_date, e.target_end_date)), [e.stage, e.start_date, e.target_end_date, history, today]);
  const cur = ps && ps.current < ps.steps.length ? ps.steps[ps.current] : null;
  const curStage = j.stages[j.current];
  const pct = cur && cur.items.length ? (cur.items.filter((x) => x.done).length / cur.items.length) * 100
    : curStage.planDays ? Math.min(100, ((j.daysInStage ?? 0) / curStage.planDays) * 100) : 0;
  const due = e.target_end_date ? `Due ${shortDay(e.target_end_date)}` : "No Target Date";
  const hud = { title: `${curStage.stage} · ${Math.round(pct)}%`, sub: [due, j.dayNumber != null ? `Day ${j.dayNumber}` : null].filter(Boolean).join(" · ") };

  const actions = useMemo(() => nextActions({
    today,
    docs: docs.map((d) => ({ ...d, engagement_id: e.id })),
    tasks: tasks.map((t) => ({ id: t.id, title: t.title, status: t.status, due_date: t.due_date, client_action: !!t.client_action, engagement_id: t.engagement_id })),
    engagements: e.status === "Active" ? [{ id: e.id, name: e.name, stage: e.stage, status: e.status, daysInStage: j.daysInStage, planDays: curStage.planDays }] : [],
    clientEmail: primary?.email ?? null, clientFirst: primary?.first_name ?? null,
    words: { invoice: term("invoice").singular, proposal: term("proposal").singular },
  }), [today, docs, tasks, e, j.daysInStage, curStage.planDays, primary]);

  const items = deliverablesOf(deliverables, files);
  const ok: OkItem[] = [
    ...messages.filter((x) => x.sender === "client" && !x.admin_read_at).slice(0, 3).map((x) => ({ id: `m-${x.id}`, who: x.author_name || "Client", what: "Sent A Message", href: `/engagements/${e.id}?tab=activity&f=message`, action: "Reply" })),
    ...questions.filter((q) => q.status === "answered").slice(0, 3).map((q) => ({ id: `q-${q.id}`, who: q.answered_by_name || "Client", what: `Answered: ${q.prompt}`, href: `/engagements/${e.id}?tab=discovery`, action: "Review" })),
    ...files.filter((f) => f.file_role === "Client Upload" && dayDiff(f.created_at, today) <= 14).slice(0, 3).map((f) => ({ id: `f-${f.id}`, who: f.uploaded_by_name || "Client", what: `Uploaded ${f.name}`, href: `/engagements/${e.id}?tab=files`, action: "Review" })),
  ];
  const openTasks = tasks.filter((t) => t.status !== "Done");

  const tiles: TileDef[] = [
    { id: "blade", title: [e.number, services[0]].filter(Boolean).join(" · ") || eng.singular, meta: e.status, w: 24, color: "var(--sl-yellow)",
      action: <Link className="btn sm ghost" href={`/companies/${c.id}`}>Open {term("company").singular} ›</Link>,
      body: <TelemetryBlade j={j} pct={pct} hud={hud} big /> },
    { id: "nba", title: "Next Best Actions", meta: "From Tasks, Billing & Timeline", w: 24, color: "var(--sl-yellow)",
      body: <NextBestActions actions={actions} saved={actionStates} today={today} /> },
    { id: "finish", title: cur ? `To Finish: ${cur.step.name}` : "To Finish", w: 8, color: "var(--sl-amber)",
      body: cur ? <div className="crm-list">{cur.items.map((x) => (
        <div key={x.key} className={`crm-li crm-chk ${x.done ? "done" : ""}`}><span className="crm-chkbox" aria-hidden>{x.done ? "✓" : ""}</span><span className="crm-li-t"><b>{x.label}</b></span></div>
      ))}</div> : <p className="crm-empty">Every step is done.</p> },
    { id: "money", title: "Money", w: 8, color: "var(--sl-lime)",
      body: <KvList rows={[
        { k: "Fee", v: m.fee != null ? money(m.fee) : "—" }, { k: "Paid", v: money(m.collected ?? 0) },
        { k: "Balance", v: money(m.outstanding ?? 0), color: m.overdueCount ? "var(--sl-red)" : undefined },
        { k: "Savings Found", v: sv.found != null ? `${money(sv.found)}/Yr` : "—", color: "var(--sl-lime)" },
      ]} /> },
    { id: "deliv", title: "Deliverables", w: 8, color: "var(--sl-blue-soft)", body: <Deliverables items={items} /> },
    { id: "tasks", title: "Tasks", meta: `${openTasks.length} Open`, w: 12, color: "var(--sl-amber)", action: adder.button,
      body: <><TasksCard tasks={tasks} today={today} who={taskWho} setWho={setTaskWho} fullHref={`/engagements/${e.id}?tab=activity&f=task`} />{adder.strip}{adder.panel}</> },
    { id: "activity", title: `${eng.singular} Activity`, meta: "Quick Log", w: 12, color: "var(--sl-lime)",
      body: <ActivityFeed items={activity.filter((a) => a.kind !== "task")} log={{ companyId: c.id, engagementId: e.id, who: primary ? `${primary.first_name}` : null, today }} limit={5} fullHref={`/engagements/${e.id}?tab=activity`} /> },
    { id: "ok", title: "Needs Your OK", meta: ok.length ? String(ok.length) : undefined, w: 24, color: "var(--sl-red)", startHidden: !ok.length,
      body: <NeedsOk items={ok} /> },
  ];
  return <>{!editing && <div className="crm-board-acts"><RearrangeButton onClick={() => setEditing(true)} /></div>}<Tiles pageKey="engagement-crm" tiles={tiles} editing={editing} setEditing={setEditing} /></>;
}
