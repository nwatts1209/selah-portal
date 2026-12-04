"use client";
import "./engagement-v2.css";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DataTable } from "@/components/ui/DataTable";
import { Drawer } from "@/components/ui/Drawer";
import { Icon } from "@/components/ui/Icon";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { RecordForm } from "@/components/ui/RecordForm";
import { useToast } from "@/components/ui/Toast";
import { MeetingCard } from "@/components/crm/MeetingsPanel";
import { CommDrawer, type LoggedComm } from "@/components/crm/EngagementComms";
import { FORMS } from "@/lib/forms";
import { saveRecord } from "@/lib/actions";
import { term } from "@/lib/terms";
import { fmtDate, type FileRow, type Meeting, type Note, type PickLists, type Task } from "@/lib/types";
import { ACT_FILTERS, matchesFilter, type ActFilter, type ActItem, type ActSource } from "@/lib/engagementV2";

/** Icon and color for each kind of activity (also used by Overview → Recent Activity). */
export const ACT_ICON: Record<ActSource, { icon: string; c: string; label: string }> = {
  comm: { icon: "mail", c: "var(--sl-blue-soft)", label: "Email" },
  meeting: { icon: "calendar", c: "var(--sl-yellow)", label: "Meeting" },
  note: { icon: "edit", c: "var(--sl-violet)", label: "Note" },
  message: { icon: "users", c: "var(--sl-lime)", label: "Portal Message" },
  answers: { icon: "check", c: "var(--sl-lime)", label: "Answers" },
  uploads: { icon: "upload", c: "var(--sl-amber)", label: "Upload" },
  doc: { icon: "doc", c: "var(--sl-yellow)", label: "Document" },
  task: { icon: "list", c: "var(--sl-amber)", label: "Task" },
};
const TST: Record<string, string> = { "To Do": "p-info", "In Progress": "p-att", "Waiting On Client": "p-att", Done: "p-done" };

type Props = {
  engagementId: string; companyId: string; primaryContactId: string | null; items: ActItem[]; filter: string;
  comms: LoggedComm[]; meetings: Meeting[]; files: FileRow[]; notes: Note[]; tasks: Task[]; pickLists: PickLists; userName: string; today: string;
  onMessage: () => void;
};
type Form = { table: string; title: string; initial?: Record<string, unknown> & { id?: string } };

/** Activity: one timeline of emails, meetings, notes, portal messages, document events and tasks, with filter chips. */
export function ActivityTab(p: Props) {
  const [f, setF] = useState<ActFilter>((ACT_FILTERS as readonly string[]).includes(p.filter) ? (p.filter as ActFilter) : "all");
  const [form, setForm] = useState<Form | null>(null);
  const [comm, setComm] = useState<LoggedComm | null>(null);
  const [mtg, setMtg] = useState<Meeting | null>(null);
  const router = useRouter(); const toast = useToast();
  const mt = term("meeting"), tk = term("task"), nt = term("note"), msg = term("message"), comms = term("communication");
  const labels: Record<ActFilter, string> = { all: "All", email: "Emails", meeting: mt.plural, note: "Notes", portal: `Portal ${msg.plural}`, task: tk.plural };
  const shown = useMemo(() => p.items.filter((a) => a.kind !== "task" || f === "task").filter((a) => matchesFilter(a, f)), [p.items, f]);
  const count = (k: ActFilter) => (k === "task" ? p.tasks.length : p.items.filter((a) => a.kind !== "task" && matchesFilter(a, k)).length);

  const pick = (k: ActFilter) => { setF(k); router.replace(`/engagements/${p.engagementId}?tab=activity${k === "all" ? "" : `&f=${k}`}`, { scroll: false }); };
  const addNote = () => setForm({ table: "research_notes", title: `Add ${nt.singular}`, initial: { noted_on: p.today } });
  const addMeeting = () => setForm({ table: "engagement_meetings", title: `Add ${mt.singular}`, initial: { status: "Scheduled", meeting_type: "Discovery Call" } });
  const addTask = () => setForm({ table: "engagement_tasks", title: `Add ${tk.singular}`, initial: { status: "To Do" } });

  async function toggleTask(t: Pick<Task, "id" | "status">) {
    const r = await saveRecord("engagement_tasks", t.id, { status: t.status === "Done" ? "To Do" : "Done" });
    if (!r.ok) return toast(r.error, true);
    router.refresh();
  }
  function open(a: ActItem) {
    switch (a.source) {
      case "comm": { const c = p.comms.find((x) => x.id === a.refId); if (c) setComm(c); return; }
      case "meeting": { const m = p.meetings.find((x) => x.id === a.refId); if (m) setMtg(m); return; }
      case "note": { const n = p.notes.find((x) => x.id === a.refId); if (n) setForm({ table: "research_notes", title: `Edit ${nt.short}`, initial: n as unknown as Record<string, unknown> }); return; }
      case "task": { const t = p.tasks.find((x) => x.id === a.refId); if (t) setForm({ table: "engagement_tasks", title: `Edit ${tk.singular}`, initial: t as unknown as Record<string, unknown> }); return; }
      case "message": router.push(`/companies/${p.companyId}?tab=messages`); return;
      case "answers": router.push(`/engagements/${p.engagementId}?tab=discovery`); return;
      case "uploads": router.push(`/engagements/${p.engagementId}?tab=files`); return;
      case "doc": if (a.refId) router.push(`/documents?doc=${a.refId}`); return;
    }
  }

  const dayLabel = (a: ActItem) => (a.upcoming ? "Upcoming · " : "") + new Date(a.at.length === 10 ? `${a.at}T12:00:00` : a.at).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
  const timeOf = (a: ActItem) => (a.at.length === 10 ? "" : ` · ${new Date(a.at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`);
  let lastDay = "";

  return (
    <div className="act">
      <div className="ev-bar">
        <div className="ev-chips" role="tablist" aria-label="Show">
          {ACT_FILTERS.map((k) => <button key={k} type="button" role="tab" aria-selected={f === k} className={`ev-chip ${f === k ? "on" : ""}`} onClick={() => pick(k)}>{labels[k]} <span className="n">{count(k)}</span></button>)}
        </div>
        <div className="ev-acts">
          {f === "task"
            ? <button type="button" className="btn primary shimmer" onClick={addTask}><Icon name="plus" />Add {tk.singular}</button>
            : <><button type="button" className="btn primary shimmer" onClick={addNote}><Icon name="plus" />Add {nt.short}</button>
              <button type="button" className="btn" onClick={addMeeting}><Icon name="calendar" />Schedule {mt.singular}</button></>}
          <ActionMenu label="More Activity Actions" items={[
            ...(f === "task" ? [{ label: `Schedule ${mt.singular}`, icon: <Icon name="calendar" />, onSelect: addMeeting }] : [{ label: `Add ${tk.singular}`, icon: <Icon name="list" />, onSelect: addTask }]),
            { label: `Message Client`, icon: <Icon name="mail" />, onSelect: p.onMessage },
            ...(p.primaryContactId ? [{ label: "Log An Email", icon: <Icon name="mail" />, title: `Opens Recent ${comms.plural} for the primary ${term("contact").inSentence}`, onSelect: () => router.push(`/contacts/${p.primaryContactId}?tab=communications`) }] : []),
          ]} />
        </div>
      </div>

      {f === "task" ? (
        <DataTable tableKey="tasks" rows={p.tasks} bulk={{ table: "engagement_tasks", noun: "task", nameOf: (t) => t.title, ctx: { pickLists: p.pickLists } }}
          onRowClick={(t) => setForm({ table: "engagement_tasks", title: `Edit ${tk.singular}`, initial: t as unknown as Record<string, unknown> })} empty={`No ${tk.inSentencePlural} yet.`} columns={[
            { key: "done", label: "Done", width: 0.7, sortValue: (t) => (t.status === "Done" ? 1 : 0), text: (t) => (t.status === "Done" ? "Yes" : "No"),
              render: (t) => <input type="checkbox" checked={t.status === "Done"} onClick={(ev) => ev.stopPropagation()} onChange={() => toggleTask(t)} aria-label={`Mark ${t.title} ${t.status === "Done" ? "Not Done" : "Done"}`} style={{ width: 18, height: 18, accentColor: "var(--sl-yellow)" }} /> },
            { key: "title", label: tk.singular, width: 3.2, text: (t) => t.title, render: (t) => <span className="ell" style={{ fontWeight: 600, textDecoration: t.status === "Done" ? "line-through" : undefined, opacity: t.status === "Done" ? 0.6 : 1 }}>{t.title}</span> },
            { key: "status", label: "Status", width: 1.5, render: (t) => <span className={`pill ${TST[t.status] ?? "p-mute"}`} title={t.status}>{t.status}</span> },
            { key: "due_date", label: "Due", width: 1.3, text: (t) => fmtDate(t.due_date), sortValue: (t) => t.due_date ?? "9", render: (t) => <span className="mono" style={{ color: t.status !== "Done" && t.due_date && t.due_date < p.today ? "var(--sl-red)" : undefined }}>{fmtDate(t.due_date)}</span> },
            { key: "assigned_to", label: "Assigned To", width: 1.3, text: (t) => t.assigned_to ?? "" },
            { key: "client_action", label: "Client To Do", width: 1.2, text: (t) => (t.client_action ? "Yes" : ""), render: (t) => (t.client_action ? <span className="pill p-att">Client</span> : <span className="note">—</span>) },
          ]} />
      ) : !shown.length ? <div className="empty-state">Nothing here yet.</div> : shown.map((a) => {
        const day = dayLabel(a);
        const head = day !== lastDay ? <div key={`d-${a.key}`} className="act-day">{day}</div> : null;
        lastDay = day;
        const ic = ACT_ICON[a.source];
        const task = a.source === "task" ? p.tasks.find((t) => t.id === a.refId) : null;
        return [head, (
          <article key={a.key} className={`act-ev click ${a.upcoming ? "up" : ""} ${a.done && a.source === "task" ? "done" : ""}`} role="button" tabIndex={0}
            onClick={() => open(a)} onKeyDown={(ev) => { if ((ev.key === "Enter" || ev.key === " ") && ev.target === ev.currentTarget) { ev.preventDefault(); open(a); } }}>
            <span className="ev-ico" style={{ "--c": ic.c } as React.CSSProperties}><Icon name={ic.icon} /></span>
            <div className="act-t"><b>{a.title}</b>{a.sub && <p title={a.sub}>{a.sub}</p>}<small>{ic.label}{timeOf(a)}</small></div>
            <div className="act-side">
              {task && <input type="checkbox" className="act-ck" checked={task.status === "Done"} onClick={(ev) => ev.stopPropagation()} onChange={() => toggleTask(task)} aria-label={`Mark ${task.title} ${task.status === "Done" ? "Not Done" : "Done"}`} />}
              {a.upcoming && a.source === "meeting" && <span className="pill p-gold">Upcoming</span>}
            </div>
          </article>
        )];
      })}

      {form && <RecordForm table={form.table} title={form.title} fields={FORMS[form.table]} initial={form.initial} ctx={{ pickLists: p.pickLists }}
        fixed={form.table === "research_notes" ? { company_id: p.companyId, ...(form.initial?.id ? {} : { engagement_id: p.engagementId }) } : form.table === "engagement_meetings" ? { engagement_id: p.engagementId, company_id: p.companyId } : { engagement_id: p.engagementId }}
        deletable={!!form.initial?.id} onClose={() => setForm(null)} />}
      {comm && <CommDrawer row={comm} engagementId={p.engagementId} onClose={() => setComm(null)} />}
      {mtg && <Drawer title={mtg.title} onClose={() => setMtg(null)} footer={<Link className="btn sm" href={`/engagements/${p.engagementId}?tab=files`}>All {term("file").plural}</Link>}>
        <MeetingCard m={mtg} files={p.files.filter((x) => x.meeting_id === mtg.id)} engagementId={p.engagementId} companyId={p.companyId} userName={p.userName}
          onEdit={() => { const m = mtg; setMtg(null); setForm({ table: "engagement_meetings", title: `Edit: ${m.title}`, initial: m as unknown as Record<string, unknown> }); }} />
      </Drawer>}
    </div>
  );
}
