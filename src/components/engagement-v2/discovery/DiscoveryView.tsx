"use client";
import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ActionMenu, type ActionItem } from "@/components/ui/ActionMenu";
import { useBulkSelection } from "@/components/ui/Bulk";
import { DeleteConfirm } from "@/components/ui/DeleteConfirm";
import { Help } from "@/components/ui/Help";
import { Icon } from "@/components/ui/Icon";
import { RecordForm } from "@/components/ui/RecordForm";
import { useToast } from "@/components/ui/Toast";
import { AddQuestionModal, EditForClient } from "@/components/portal-admin/QuestionDialogs";
import { useQuestionActions } from "@/components/portal-admin/useQuestionActions";
import type { FileRequest } from "@/components/portal-admin/PortalPanels";
import { FORMS } from "@/lib/forms";
import { removeEngagementQuestion } from "@/lib/questionActions";
import { audienceOptions, type EngagementQuestion, type LibraryQuestion } from "@/lib/questions";
import { term } from "@/lib/terms";
import type { PickLists } from "@/lib/types";
import { useLayoutStore } from "@/lib/useLayout";
import {
  DISC_FILTERS, DISC_STATE, NO_AUDIENCE, answerLine, calcHref, cardDate, discCounts, discFlags, discState, groupQuestions, personFor, progressParts,
  type DiscState, type Flag, type GroupBy,
} from "@/lib/engagement-v2/discovery";
import { ProgressRing } from "./ProgressRing";
import { RequestedFiles } from "./RequestedFiles";
import "./discovery.css";

export type Person = { first_name: string; last_name: string | null; full_name?: string; job_title: string | null };
export type DiscoveryData = {
  engagementId: string; companyId: string; userName: string;
  /** Who the client is in messages (primary contact, else the company). */
  clientName: string;
  /** Where Load Starting Questions copies from (the services, else the engagement type). */
  sourceName: string | null;
  questions: EngagementQuestion[]; library: LibraryQuestion[]; audienceChoices: string[];
  fileRequests: FileRequest[]; files: { id: string; name: string }[];
  /** Who a file request can be for (this company's active contacts), and the primary contact (the default). */
  askable: { id: string; name: string; portal: boolean }[]; primaryId: string | null;
  people: Person[]; pickLists: PickLists;
};

const RAIL_MIN = 200, RAIL_MAX = 420;

/** Engagement page v2 → Discovery tab: progress, questions grouped By Topic / Who Answers, and Requested Files. */
export function DiscoveryView({ data }: { data: DiscoveryData }) {
  const { engagementId, companyId, clientName, sourceName, questions, library, people } = data;
  const Q = term("question"), F = term("finding");
  const router = useRouter(); const toast = useToast();
  const act = useQuestionActions(engagementId, clientName);
  const [by, setBy] = useLayoutStore<GroupBy>("discovery:by", "topic");
  const [rail, setRail] = useLayoutStore<number>("discovery:rail", 280);
  const [liveRail, setLiveRail] = useState<number | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [show, setShow] = useState<"all" | DiscState>("all");
  const [adding, setAdding] = useState(false);
  const [asking, setAsking] = useState(false);
  const [editing, setEditing] = useState<{ id: string; answer?: boolean } | null>(null);
  const [removing, setRemoving] = useState<EngagementQuestion | null>(null);
  const [finding, setFinding] = useState<Record<string, unknown> | null>(null);
  const split = useRef<HTMLDivElement>(null);

  const flags = useMemo(() => discFlags(questions), [questions]);
  const counts = useMemo(() => discCounts(questions, flags), [questions, flags]);
  const parts = progressParts(counts);
  const groups = useMemo(() => groupQuestions(questions, by, flags), [questions, by, flags]);
  const group = groups.find((g) => g.key === pick) ?? groups[0];
  const topics = useMemo(() => [...new Set([...library.map((q) => q.section), ...questions.map((q) => q.section ?? "")].filter(Boolean))].sort(), [library, questions]);
  const saves = useMemo(() => [...new Set([...library.map((q) => q.saves_to ?? ""), ...questions.map((q) => q.saves_to ?? "")].filter(Boolean))], [library, questions]);
  const audiences = useMemo(() => audienceOptions(data.audienceChoices, library.map((q) => q.audience), questions.map((q) => q.audience)), [data.audienceChoices, library, questions]);
  const who = (aud: string | null) => (aud ? personFor(aud, people) : null);
  const shown = useMemo(() => (group?.qs ?? []).filter((q) => show === "all" || discState(q, flags) === show), [group, show, flags]);
  const waitingIds = questions.filter((q) => q.status === "sent").map((q) => q.id);
  const waitingWho = [...new Set(questions.filter((q) => q.status === "sent").map((q) => who(q.audience) ?? q.audience).filter(Boolean))] as string[];

  const bs = useBulkSelection<EngagementQuestion>({
    rows: shown, ordered: shown, fileKey: "discovery-questions",
    exportCols: [
      { label: Q.singular, text: (q) => q.prompt }, { label: "Topic", text: (q) => q.section ?? "" }, { label: "Who Answers", text: (q) => q.audience ?? "" },
      { label: "Status", text: (q) => DISC_STATE[discState(q, flags)].label }, { label: "Answer", text: (q) => answerLine(q, null).empty ? "" : answerLine(q, null).text },
    ],
    bulk: {
      table: "engagement_questions", noun: "question", nameOf: (q) => q.prompt,
      ctx: { pickLists: data.pickLists, options: { section: topics.map((x) => ({ value: x, label: x })), audience: audiences.map((x) => ({ value: x, label: x })) } },
      buttons: (h) => [
        { label: "Send", icon: <Icon name="mail" />, onSelect: async () => { if (await act.send(h.rows.map((r) => r.id))) h.clear(); }, disabled: !h.rows.some((r) => r.status === "draft"), title: "Sends the selected ones that haven't been sent" },
        { label: "Remind", icon: <Icon name="bell" />, onSelect: async () => { if (await act.remind(h.rows.map((r) => r.id))) h.clear(); }, disabled: !h.rows.some((r) => r.status === "sent"), title: "Records a reminder on the selected ones still waiting" },
      ],
      actions: (h) => [
        { label: "Mark Not Needed", icon: <Icon name="hide" />, onSelect: async () => { if (await act.status(h.rows.map((r) => r.id), "not_needed", `Marked ${h.rows.length} Not Needed`)) h.clear(); } },
        { label: "Move To Topic", icon: <Icon name="layers" />, onSelect: () => h.edit("section") },
        { label: "Change Who Answers", icon: <Icon name="user" />, onSelect: () => h.edit("audience") },
      ],
    },
  });

  function startDrag(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault(); const bar = e.currentTarget; bar.setPointerCapture(e.pointerId); bar.classList.add("on");
    const left = split.current!.getBoundingClientRect().left; let w = rail;
    const mv = (ev: PointerEvent) => { w = Math.round(Math.min(RAIL_MAX, Math.max(RAIL_MIN, ev.clientX - left))); setLiveRail(w); };
    const up = () => { bar.classList.remove("on"); bar.removeEventListener("pointermove", mv); bar.removeEventListener("pointerup", up); setRail(w); setLiveRail(null); };
    bar.addEventListener("pointermove", mv); bar.addEventListener("pointerup", up);
  }
  function railKeys(e: React.KeyboardEvent<HTMLDivElement>) {
    const d = e.key === "ArrowLeft" ? -20 : e.key === "ArrowRight" ? 20 : 0;
    if (d) { e.preventDefault(); setRail(Math.min(RAIL_MAX, Math.max(RAIL_MIN, rail + d))); }
  }

  const cardMenu = (q: EngagementQuestion): ActionItem[] => [
    { label: "Edit For This Client", icon: <Icon name="edit" />, onSelect: () => setEditing({ id: q.id }) },
    { label: "Answer For Client", icon: <Icon name="check" />, onSelect: () => setEditing({ id: q.id, answer: true }), title: `Saved as answered by ${data.userName || "you"}` },
    ...(q.status === "answered" || q.status === "not_needed" ? [{ label: "Ask Again", icon: <Icon name="refresh" />, onSelect: () => act.status([q.id], "sent", "Sent again. The client can update their answer.") }] : []),
    ...(q.status !== "not_needed" ? [{ label: "Mark Not Needed", icon: <Icon name="hide" />, onSelect: () => act.status([q.id], "not_needed", "Marked Not Needed") }] : []),
    ...(!q.question_id ? [{ label: "Save To Library", icon: <Icon name="plus" />, onSelect: () => act.toLibrary(q.id) }] : []),
    { label: "Remove", icon: <Icon name="trash" />, danger: true, onSelect: () => setRemoving(q) },
  ];
  const makeFinding = (q: EngagementQuestion, f: Flag) => setFinding({
    title: `${q.section ? `${q.section}: ` : ""}${f.note}`.slice(0, 200), status: "Identified", priority: "Medium",
    description: `${q.prompt}\nAnswer: ${answerLine(q, null).text}`,
  });

  const editingQ = editing ? questions.find((q) => q.id === editing.id) : null;
  const dialogs = <>
    {adding && <AddQuestionModal engagementId={engagementId} clientName={clientName} library={library} have={new Set(questions.map((q) => q.question_id ?? ""))}
      topics={topics} saves={saves} audiences={audiences} onClose={() => setAdding(false)}
      preset={group && by === "topic" && group.key !== "General" ? { section: group.key } : group && by === "who" && group.key !== NO_AUDIENCE ? { audience: group.key } : undefined} />}
    {editingQ && <EditForClient key={`${editingQ.id}-${editing?.answer ? "a" : "e"}`} engagementId={engagementId} q={editingQ} topics={topics} saves={saves} audiences={audiences}
      focusAnswer={editing?.answer} onClose={() => setEditing(null)} />}
    {removing && <DeleteConfirm table="engagement_questions" id={removing.id} name={`"${removing.prompt}"`} verb="Remove"
      note={`Removes it from this ${term("engagement").inSentence} only. Any answer is removed too.`}
      onConfirm={() => removeEngagementQuestion(engagementId, removing.id)} onClose={() => setRemoving(null)}
      onDeleted={() => { setRemoving(null); toast("Removed"); router.refresh(); }} />}
    {finding && <RecordForm table="findings" title={`Make A ${F.singular}`} fields={FORMS.findings} initial={finding} ctx={{ pickLists: data.pickLists }}
      fixed={{ engagement_id: engagementId }} onClose={() => setFinding(null)} afterSave={() => { toast(`${F.singular} Saved`); router.refresh(); }} />}
  </>;
  const files = <RequestedFiles engagementId={engagementId} companyId={companyId} requests={data.fileRequests} files={data.files} askable={data.askable} primaryId={data.primaryId} asking={asking} setAsking={setAsking} />;

  if (!questions.length) return (
    <div className="dv">
      <section className="card dv-empty">
        <div className="empty-state">
          <b>No {Q.plural} For This Client Yet</b>
          {sourceName && <span className="dv-src" title={sourceName}>From {sourceName}</span>}
          <div className="dv-btns">
            {sourceName && <button type="button" className="btn primary shimmer" onClick={act.load} disabled={!!act.busy}><Icon name="download" />{act.busy === "load" ? "Loading…" : `Load Starting ${Q.plural}`}</button>}
            <button type="button" className="btn" onClick={() => setAdding(true)}><Icon name="plus" />Add {Q.singular}</button>
            <Link className="btn ghost" href="/services/questions">Open {Q.singular} Library</Link>
            <Help label="About Starting Questions">Loads the {Q.inSentencePlural} set up for this {term("engagement").inSentence}&apos;s {term("catalogService").inSentencePlural}. Nothing goes to the client until you press Send.</Help>
          </div>
        </div>
      </section>
      {files}
      {dialogs}
    </div>
  );

  const railW = liveRail ?? rail;
  return (
    <div className="dv">
      <section className="card dv-sum" aria-label="Discovery Progress">
        <div className="dv-sum-l">
          <div className="dv-sum-h">
            <div className="c-h"><span className="dot" /><h3>Discovery Progress</h3><Help label="About Discovery">Answers save to the client&apos;s record (Discovery data) and fill in the Calculators.</Help></div>
            <b className="dv-total">{counts.answered} of {counts.total} Answered</b>
          </div>
          <div className="dv-prog" role="img" aria-label={`${counts.answered} answered, ${counts.waiting} waiting, ${counts.notSent} not sent`}>
            <i className="a" style={{ width: `${parts.answered}%` }} /><i className="w" style={{ width: `${parts.waiting}%` }} /><i className="n" style={{ width: `${parts.notSent}%` }} />
          </div>
          <div className="dv-legend">
            <span><i className="a" />Answered {counts.answered}</span><span><i className="w" />Waiting {counts.waiting}</span><span><i className="n" />Not Sent {counts.notSent}</span>
            {counts.flagged > 0 && <span className="dv-flagc">⚠ {counts.flagged} Flagged</span>}
          </div>
        </div>
        <div className="dv-btns">
          {counts.notSent > 0 && <button type="button" className="btn primary shimmer" onClick={() => act.send()} disabled={!!act.busy}><Icon name="mail" />{act.busy === "send" ? "Sending…" : `Send ${counts.notSent} New ${counts.notSent === 1 ? Q.singular : Q.plural}`}</button>}
          <button type="button" className="btn" onClick={() => act.remind()} disabled={!waitingIds.length || !!act.busy}
            title={waitingIds.length ? `Records a reminder for ${waitingIds.length} waiting${waitingWho.length ? ` (${waitingWho.join(", ")})` : ""}` : "Nothing is waiting on the client"}><Icon name="bell" />Remind Client</button>
          <ActionMenu label="More Discovery Actions" items={[
            { label: `Add ${Q.singular}`, icon: <Icon name="plus" />, onSelect: () => setAdding(true) },
            { label: "Request A File", icon: <Icon name="upload" />, onSelect: () => setAsking(true) },
            { label: `Load Starting ${Q.plural}`, icon: <Icon name="download" />, onSelect: act.load, disabled: !sourceName, title: sourceName ? `Adds any missing ${Q.inSentencePlural} from ${sourceName}` : `Pick a ${term("catalogService").inSentence} first` },
            { label: `Open ${Q.singular} Library`, icon: <Icon name="list" />, onSelect: () => router.push("/services/questions") },
          ]} />
        </div>
      </section>

      <div className="dv-split" ref={split} style={{ "--l": `${railW}px` } as React.CSSProperties}>
        <section className="card dv-railcard" aria-label="Groups">
          <div className="segbtns dv-seg" role="group" aria-label="Group Questions By">
            {([["topic", "By Topic"], ["who", "Who Answers"]] as const).map(([k, l]) => <button key={k} type="button" className={by === k ? "on" : ""} aria-pressed={by === k} onClick={() => { setBy(k); setPick(null); }}>{l}</button>)}
          </div>
          <div className="dv-rail" role="tablist" aria-label={by === "topic" ? "Topics" : "Who Answers"}>
            {groups.map((g) => { const on = g.key === group?.key; const person = by === "who" ? who(g.key) : null; return (
              <button key={g.key} type="button" role="tab" aria-selected={on} className={`dv-rg ${on ? "on" : ""}`} onClick={() => { setPick(g.key); setShow("all"); }}>
                <ProgressRing done={g.counts.answered} total={g.counts.total} />
                <span className="dv-rg-t"><b title={g.name}>{g.name}</b><small title={`${person ? `${person} · ` : ""}${g.counts.answered} of ${g.counts.total}`}>{person ? `${person} · ` : ""}{g.counts.answered} of {g.counts.total}</small></span>
                {g.counts.flagged ? <span className="pill p-att dv-flg" title={`${g.counts.flagged} Flagged`}>⚠ {g.counts.flagged}</span> : <span />}
              </button>
            ); })}
          </div>
        </section>
        <div className="dragbar" onPointerDown={startDrag} onKeyDown={railKeys} onDoubleClick={() => setRail(280)} tabIndex={0} role="separator" aria-orientation="vertical" aria-label="Drag To Resize" title="Drag To Resize, Double-Click To Reset" />

        <div className="dv-main">
          {group && <div className="dv-mh">
            <div className="dv-mt">
              <input type="checkbox" className="selbox" checked={bs.hs === "all" && shown.length > 0} disabled={!shown.length} onChange={bs.toggleAll}
                ref={(el) => { if (el) el.indeterminate = bs.hs === "some"; }} aria-label={bs.hs === "all" ? "Clear Selection" : `Select All ${shown.length} Shown`} title="Select All Shown" />
              <h2 title={group.name}>{group.name}</h2>
              {by === "who" && who(group.key) && <span className="dv-sub" title={who(group.key)!}>{who(group.key)}</span>}
            </div>
            <div className="dv-chips" role="group" aria-label="Show">
              {DISC_FILTERS.filter((f) => f.key !== "notneeded" || counts.notNeeded > 0).map((f) => {
                const n = f.key === "all" ? group.qs.length : group.qs.filter((q) => discState(q, flags) === f.key).length;
                return <button key={f.key} type="button" className={`dv-chip ${show === f.key ? "on" : ""}`} aria-pressed={show === f.key} onClick={() => setShow(f.key)}>{f.label}<span className="n">{n}</span></button>;
              })}
            </div>
          </div>}
          {bs.ui}
          {shown.length ? shown.map((q) => {
            const st = discState(q, flags), f = flags[q.id], on = bs.isOn(q), person = who(q.audience);
            const ans = answerLine(q, person ?? q.audience);
            return (
              <article key={q.id} className={`dv-qc ${on ? "sel" : ""} ${st === "flagged" ? "flagged" : ""} ${st === "notneeded" ? "muted" : ""}`}>
                <input type="checkbox" className="selbox dv-cb" checked={on} aria-label={`Select "${q.prompt}"`}
                  onChange={(e) => bs.toggle(q.id, (e.nativeEvent as MouseEvent).shiftKey === true, e.target.checked)} />
                <div className="dv-qt"><b>{q.prompt}</b><span className={`pill ${DISC_STATE[st].pill}`}>{DISC_STATE[st].label}</span></div>
                <div className={`dv-ans ${ans.empty ? "none" : ""}`}>{ans.text}</div>
                {f && <div className="dv-flag"><span>⚠ {f.note}</span>
                  <Link className="btn sm" href={calcHref(engagementId, f.calc)}><Icon name="calc" />Open Calculator</Link>
                  <button type="button" className="btn sm ghost" onClick={() => makeFinding(q, f)}><Icon name="plus" />Make A {F.singular}</button></div>}
                <div className="dv-qm">
                  <span className="pill p-mute" title={person ? `${q.audience} · ${person}` : `Who Answers: ${q.audience || NO_AUDIENCE}`}>{q.audience || NO_AUDIENCE}</span>
                  {by === "who" && <span className="pill p-vio" title={`Topic: ${q.section || "General"}`}>{q.section || "General"}</span>}
                  {!q.question_id && <span className="pill p-gold" title="Written just for this client">Just This Client</span>}
                  <span className="mono dv-date">{cardDate(q)}</span>
                  <span className="dv-sp" />
                  {q.status === "draft" && <button type="button" className="btn sm primary" disabled={!!act.busy} onClick={() => act.send([q.id])}>Send</button>}
                  {q.status === "sent" && <button type="button" className="btn sm" disabled={!!act.busy} onClick={() => act.remind([q.id])} title={`Record a reminder${person ? ` to ${person}` : ""}`}>Remind</button>}
                  <ActionMenu items={cardMenu(q)} label={`${Q.singular} Actions`} />
                </div>
              </article>
            );
          }) : <div className="empty-state">No {Q.inSentencePlural} here with that status.</div>}
          <button type="button" className="btn dv-add" onClick={() => setAdding(true)}><Icon name="plus" />Add {Q.singular}</button>
        </div>
      </div>
      {files}
      {dialogs}
    </div>
  );
}
