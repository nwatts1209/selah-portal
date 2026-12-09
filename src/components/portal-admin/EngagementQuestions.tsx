"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DataTable } from "@/components/ui/DataTable";
import { KpiTile } from "@/components/ui/KpiTile";
import { KpiGroup, type DetailRow } from "@/components/ui/DetailsPanel";
import { ActionMenu, type ActionItem } from "@/components/ui/ActionMenu";
import { DeleteConfirm } from "@/components/ui/DeleteConfirm";
import { Help } from "@/components/ui/Help";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { term } from "@/lib/terms";
import { fmtDate } from "@/lib/types";
import { STATUS_INFO, answerText, audienceOptions, hasAnswer, lookOff, typeLabel, type EngagementQuestion, type LibraryQuestion } from "@/lib/questions";
import { removeEngagementQuestion } from "@/lib/questionActions";
import { TypePill } from "./QuestionBits";
import { AddQuestionModal, EditForClient } from "./QuestionDialogs";
import { useQuestionActions } from "./useQuestionActions";
import "./portal-admin.css";

const lastDate = (list: (string | null)[]) => list.filter(Boolean).sort().pop() ?? null;

/** "A Client's Questions": the engagement's copy of its questions, what's been sent, answered or still waiting. */
export function EngagementQuestions({ engagementId, clientName, sourceName, questions, library }: {
  engagementId: string;
  /** Who answers (primary contact, else the company). */
  clientName: string;
  /** Where the starting questions come from (the service, else the engagement type). */
  sourceName: string | null;
  questions: EngagementQuestion[]; library: LibraryQuestion[];
}) {
  const router = useRouter(); const toast = useToast();
  const Q = term("question");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<EngagementQuestion | null>(null);
  const [removing, setRemoving] = useState<EngagementQuestion | null>(null);
  const { busy, load, send: sendSome, remind, status, toLibrary } = useQuestionActions(engagementId, clientName);
  const send = () => sendSome();
  const flags = useMemo(() => lookOff(questions), [questions]);
  const topics = useMemo(() => [...new Set([...library.map((q) => q.section), ...questions.map((q) => q.section ?? "")].filter(Boolean))], [library, questions]);
  const saves = useMemo(() => [...new Set([...library.map((q) => q.saves_to ?? ""), ...questions.map((q) => q.saves_to ?? "")].filter(Boolean))], [library, questions]);
  const audiences = useMemo(() => audienceOptions(library.map((q) => q.audience), questions.map((q) => q.audience)), [library, questions]);

  const ok = questions.filter((q) => q.status === "answered").length;
  const waiting = questions.filter((q) => q.status === "sent");
  const drafts = questions.filter((q) => q.status === "draft").length;
  const asked = questions.filter((q) => q.status === "sent" || q.status === "answered").length;
  const lastRemind = lastDate(waiting.map((q) => q.reminded_at));
  const lastAnswer = lastDate(questions.map((q) => q.answered_at));

  const qRow = (q: EngagementQuestion, extra: Partial<DetailRow> = {}): DetailRow => ({ id: q.id, title: q.prompt, sub: [q.section, answerText(q) ? `Answer: ${answerText(q)}` : q.sent_at ? `Sent ${fmtDate(q.sent_at)}` : null].filter(Boolean).join(" · "),
    initials: "?", group: q.section ?? undefined, onClick: () => setEditing(q), ...extra });
  const rowMenu = (q: EngagementQuestion): ActionItem[] => [
    { label: "Edit For This Client", icon: <Icon name="edit" />, onSelect: () => setEditing(q) },
    ...(q.status === "answered" || q.status === "not_needed" ? [{ label: "Ask Again", icon: <Icon name="refresh" />, onSelect: () => status([q.id], "sent", "Sent again. The client can update their answer.") }] : []),
    ...(q.status !== "not_needed" ? [{ label: "Mark Not Needed", icon: <Icon name="hide" />, onSelect: () => status([q.id], "not_needed", "Marked Not Needed") }] : []),
    ...(!q.question_id ? [{ label: `Save To ${Q.singular} Library`, icon: <Icon name="plus" />, onSelect: () => toLibrary(q.id) }] : []),
    { label: "Remove", icon: <Icon name="trash" />, danger: true, onSelect: () => setRemoving(q) },
  ];

  if (!questions.length) return (
    <>
      <div className="empty-state">
        <b>No {Q.inSentencePlural} For This Client Yet</b>
        <span>{sourceName ? <>Start with the {Q.inSentencePlural} set up for <b>{sourceName}</b>. Nothing goes to the client until you press Send.</> : <>Pick a {term("catalogService").inSentence} on this {term("engagement").inSentence} to get its starting {Q.inSentencePlural}, or add your own.</>}</span>
        <div className="eq-bar" style={{ margin: 0, justifyContent: "center" }}><div>
          {sourceName && <button className="btn primary shimmer" onClick={load} disabled={!!busy}><Icon name="download" />{busy === "load" ? "Loading…" : `Load Starting ${Q.plural}`}</button>}
          <button className="btn" onClick={() => setAdding(true)}><Icon name="plus" />Add {Q.singular}</button>
          <Link className="btn ghost" href="/services/questions">Open {Q.singular} Library</Link>
        </div></div>
      </div>
      {adding && <AddQuestionModal engagementId={engagementId} clientName={clientName} library={library} have={new Set()} topics={topics} saves={saves} audiences={audiences} onClose={() => setAdding(false)} />}
    </>
  );

  return (
    <>
      <KpiGroup>
        <KpiTile title="Answered" value={`${ok} of ${asked}`} color="var(--sl-lime)" back={lastAnswer ? `Last answer came in ${fmtDate(lastAnswer)}. Each answer saves to the client's record.` : `Answers show here as soon as ${clientName} replies in the portal.`}
          details={() => ({ rows: questions.filter((q) => q.status === "answered").sort((x, y) => (y.answered_at ?? "").localeCompare(x.answered_at ?? "")).map((q) => qRow(q, { sub: [answerText(q) || "Answered", q.answered_at ? fmtDate(q.answered_at) : null].filter(Boolean).join(" · "), pill: { text: "Answered", tone: "lime" } })), empty: "No answers yet." })} />
        <KpiTile title="Waiting On Client" value={waiting.length} color="var(--sl-amber)" back={lastRemind ? `Last reminder recorded ${fmtDate(lastRemind)}.` : `No reminder sent yet. ${Q.plural} show on ${clientName}'s To-Do in the portal.`}
          details={() => ({ rows: waiting.map((q) => qRow(q, { sub: [q.section, q.reminded_at ? `Reminded ${fmtDate(q.reminded_at)}` : q.sent_at ? `Sent ${fmtDate(q.sent_at)}` : null].filter(Boolean).join(" · "), pill: { text: "Waiting", tone: "amber" }, action: { label: "Remind", onClick: async () => { await remind([q.id]); } } })), empty: "Nothing is waiting on the client." })} />
        <KpiTile title="Not Sent Yet" value={drafts} color="var(--sl-muted)" back={`Added for this client only. They appear on the client's To-Do once you press Send.`}
          details={() => ({ rows: questions.filter((q) => q.status === "draft").map((q) => qRow(q, { pill: { text: "Not Sent", tone: "muted" } })), empty: "Everything has been sent." })} />
        <KpiTile title="Things To Look At" value={Object.keys(flags).length} back="Answers that don't add up, like more lines or licenses paid for than people using them."
          details={() => ({ rows: questions.filter((q) => flags[q.id]).map((q) => qRow(q, { sub: flags[q.id], pill: { text: "Look", tone: "red" } })), empty: "Nothing looks off." })} />
      </KpiGroup>
      <div className="eq-bar">
        <div>
          <button className="btn" onClick={() => setAdding(true)}><Icon name="plus" />Add {Q.singular}</button>
          <button className="btn" onClick={() => remind()} disabled={!waiting.length || !!busy} title={waiting.length ? `Record a reminder for ${waiting.length} waiting` : "Nothing is waiting on the client"}><Icon name="bell" />Send Reminder</button>
          <Help label="About Reminders">Records the reminder date on every waiting {Q.inSentence}. Waiting {Q.inSentencePlural} already show on the client&apos;s To-Do in the portal.</Help>
        </div>
        {drafts > 0 && <button className="btn primary shimmer" onClick={send} disabled={!!busy}><Icon name="mail" />{busy === "send" ? "Sending…" : `Send ${drafts} New ${drafts === 1 ? Q.singular : Q.plural} To Client`}</button>}
      </div>
      <DataTable tableKey="engagement-questions" rows={questions} onRowClick={setEditing} empty={`No ${Q.inSentencePlural} yet.`}
        bulk={{ table: "engagement_questions", noun: "question", nameOf: (q) => q.prompt, noEdit: true,
          buttons: (h) => [
            { label: "Remind", icon: <Icon name="bell" />, onSelect: async () => { if (await remind(h.rows.map((r) => r.id))) h.clear(); } },
            { label: "Not Needed", icon: <Icon name="hide" />, onSelect: async () => { if (await status(h.rows.map((r) => r.id), "not_needed", `Marked ${h.rows.length} Not Needed`)) h.clear(); } },
          ] }}
        columns={[
          { key: "prompt", label: Q.singular, width: 3.4, text: (q) => q.prompt,
            render: (q) => <span className="ql-q"><b>{q.prompt}</b><small>{q.question_id ? q.saves_to || q.section || "" : "Just For This Client"}</small></span> },
          { key: "field_type", label: "Type", width: 1.4, text: (q) => typeLabel(q.field_type), render: (q) => <TypePill type={q.field_type} /> },
          { key: "answer", label: "Answer", width: 2, text: (q) => [answerText(q), flags[q.id]].filter(Boolean).join(" · "), sortValue: (q) => (hasAnswer(q.value) ? answerText(q) : ""),
            render: (q) => hasAnswer(q.value) ? <span className="eq-ans"><b className="ell">{answerText(q)}</b>{flags[q.id] && <span className="ql-flag">⚠ {flags[q.id]}</span>}</span> : <span className="note">—</span> },
          { key: "status", label: "Status", width: 1.2, text: (q) => STATUS_INFO[q.status].label, sortValue: (q) => ["sent", "draft", "answered", "not_needed"].indexOf(q.status),
            render: (q) => <span className={`pill ${STATUS_INFO[q.status].pill}`} title={q.reminded_at && q.status === "sent" ? `Reminded ${fmtDate(q.reminded_at)}` : undefined}>{STATUS_INFO[q.status].label}</span> },
          { key: "acts", label: "More", width: 0.55, text: () => "",
            render: (q) => <span className="eq-acts" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}><ActionMenu items={rowMenu(q)} label={`More Actions For "${q.prompt}"`} /></span> },
        ]} />
      {adding && <AddQuestionModal engagementId={engagementId} clientName={clientName} library={library} have={new Set(questions.map((q) => q.question_id ?? ""))} topics={topics} saves={saves} audiences={audiences} onClose={() => setAdding(false)} />}
      {editing && <EditForClient key={editing.id} engagementId={engagementId} q={questions.find((x) => x.id === editing.id) ?? editing} topics={topics} saves={saves} audiences={audiences} onClose={() => setEditing(null)} />}
      {removing && <DeleteConfirm table="engagement_questions" id={removing.id} name={`"${removing.prompt}"`} verb="Remove"
        note={`Removes it from this ${term("engagement").inSentence} only. Any answer is removed too.`}
        onConfirm={() => removeEngagementQuestion(engagementId, removing.id)} onClose={() => setRemoving(null)}
        onDeleted={() => { setRemoving(null); toast("Removed"); router.refresh(); }} />}
    </>
  );
}
