"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DataTable } from "@/components/ui/DataTable";
import { KpiTile } from "@/components/ui/KpiTile";
import { Modal } from "@/components/ui/Modal";
import { Drawer } from "@/components/ui/Drawer";
import { ActionMenu, type ActionItem } from "@/components/ui/ActionMenu";
import { DeleteConfirm } from "@/components/ui/DeleteConfirm";
import { Help } from "@/components/ui/Help";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { term } from "@/lib/terms";
import { fmtDate } from "@/lib/types";
import { STATUS_INFO, answerText, hasAnswer, lookOff, typeLabel, type EngagementQuestion, type LibraryQuestion } from "@/lib/questions";
import {
  addFromLibrary, addOneOff, answerForClient, loadStartingQuestions, remindQuestions, removeEngagementQuestion, saveToLibrary,
  sendDraftQuestions, setQuestionStatus, updateEngagementQuestion,
} from "@/lib/questionActions";
import { AnswerInput, ClientPreview, TypePill } from "./QuestionBits";
import { QuestionFields, blankQuestion, type EditorValue } from "./QuestionEditor";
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
  const [busy, setBusy] = useState("");
  const flags = useMemo(() => lookOff(questions), [questions]);
  const topics = useMemo(() => [...new Set([...library.map((q) => q.section), ...questions.map((q) => q.section ?? "")].filter(Boolean))], [library, questions]);
  const saves = useMemo(() => [...new Set([...library.map((q) => q.saves_to ?? ""), ...questions.map((q) => q.saves_to ?? "")].filter(Boolean))], [library, questions]);

  const ok = questions.filter((q) => q.status === "answered").length;
  const waiting = questions.filter((q) => q.status === "sent");
  const drafts = questions.filter((q) => q.status === "draft").length;
  const asked = questions.filter((q) => q.status === "sent" || q.status === "answered").length;
  const lastRemind = lastDate(waiting.map((q) => q.reminded_at));
  const lastAnswer = lastDate(questions.map((q) => q.answered_at));

  async function run(key: string, fn: () => Promise<{ ok: true; count?: number } | { ok: false; error: string }>, done: (count: number) => string) {
    setBusy(key);
    const r = await fn();
    setBusy("");
    if (!r.ok) { toast(r.error, true); return false; }
    toast(done(r.count ?? 0)); router.refresh(); return true;
  }
  const load = () => run("load", () => loadStartingQuestions(engagementId), (n) => `Loaded ${n} ${Q.plural}. Press Send when ready.`);
  const send = () => run("send", () => sendDraftQuestions(engagementId), (n) => `Sent ${n}. They show on ${clientName}'s To-Do.`);
  const remind = (only?: string[]) => run("remind", () => remindQuestions(engagementId, only), (n) => n ? `Reminder recorded for ${n} waiting ${n === 1 ? Q.inSentence : Q.inSentencePlural}.` : "Nothing is waiting on the client.");
  const status = (ids: string[], s: "sent" | "not_needed", msg: string) => run("status", () => setQuestionStatus(engagementId, ids, s), () => msg);

  const rowMenu = (q: EngagementQuestion): ActionItem[] => [
    { label: "Edit For This Client", icon: <Icon name="edit" />, onSelect: () => setEditing(q) },
    ...(q.status === "answered" || q.status === "not_needed" ? [{ label: "Ask Again", icon: <Icon name="refresh" />, onSelect: () => status([q.id], "sent", "Sent again. The client can update their answer.") }] : []),
    ...(q.status !== "not_needed" ? [{ label: "Mark Not Needed", icon: <Icon name="hide" />, onSelect: () => status([q.id], "not_needed", "Marked Not Needed") }] : []),
    ...(!q.question_id ? [{ label: `Save To ${Q.singular} Library`, icon: <Icon name="plus" />, onSelect: () => run("lib", () => saveToLibrary(engagementId, q.id), () => `Added To The ${Q.singular} Library`) }] : []),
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
      {adding && <AddQuestionModal engagementId={engagementId} clientName={clientName} library={library} have={new Set()} topics={topics} saves={saves} onClose={() => setAdding(false)} />}
    </>
  );

  return (
    <>
      <div className="kpis">
        <KpiTile title="Answered" value={`${ok} of ${asked}`} color="var(--sl-lime)" back={lastAnswer ? `Last answer came in ${fmtDate(lastAnswer)}. Each answer saves to the client's record.` : `Answers show here as soon as ${clientName} replies in the portal.`} />
        <KpiTile title="Waiting On Client" value={waiting.length} color="var(--sl-amber)" back={lastRemind ? `Last reminder recorded ${fmtDate(lastRemind)}.` : `No reminder sent yet. ${Q.plural} show on ${clientName}'s To-Do in the portal.`} />
        <KpiTile title="Not Sent Yet" value={drafts} color="var(--sl-muted)" back={`Added for this client only. They appear on the client's To-Do once you press Send.`} />
        <KpiTile title="Things To Look At" value={Object.keys(flags).length} back="Answers that don't add up, like more lines or licenses paid for than people using them." />
      </div>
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
      {adding && <AddQuestionModal engagementId={engagementId} clientName={clientName} library={library} have={new Set(questions.map((q) => q.question_id ?? ""))} topics={topics} saves={saves} onClose={() => setAdding(false)} />}
      {editing && <EditForClient key={editing.id} engagementId={engagementId} q={questions.find((x) => x.id === editing.id) ?? editing} topics={topics} saves={saves} onClose={() => setEditing(null)} />}
      {removing && <DeleteConfirm table="engagement_questions" id={removing.id} name={`"${removing.prompt}"`} verb="Remove"
        note={`Removes it from this ${term("engagement").inSentence} only. Any answer is removed too.`}
        onConfirm={() => removeEngagementQuestion(engagementId, removing.id)} onClose={() => setRemoving(null)}
        onDeleted={() => { setRemoving(null); toast("Removed"); router.refresh(); }} />}
    </>
  );
}

/** + Add Question: from the library, or a one-off just for this client. */
function AddQuestionModal({ engagementId, clientName, library, have, topics, saves, onClose }: {
  engagementId: string; clientName: string; library: LibraryQuestion[]; have: Set<string>; topics: string[]; saves: string[]; onClose: () => void;
}) {
  const router = useRouter(); const toast = useToast(); const Q = term("question");
  const [mode, setMode] = useState<"lib" | "one">("lib");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [v, setV] = useState<EditorValue>({ ...blankQuestion(), field_type: "yes_no" });
  const [alsoLib, setAlsoLib] = useState(false);
  const [busy, setBusy] = useState(false);
  const rest = library.filter((x) => !x.archived && !have.has(x.id) && (!q || `${x.prompt} ${x.section}`.toLowerCase().includes(q.toLowerCase())));
  async function go() {
    setBusy(true);
    const r = mode === "lib" ? await addFromLibrary(engagementId, picked) : await addOneOff(engagementId, v, alsoLib);
    setBusy(false);
    if (!r.ok) return toast(r.error, true);
    toast("Added. Press Send when ready."); router.refresh(); onClose();
  }
  const can = mode === "lib" ? picked.length > 0 : v.prompt.trim().length > 0;
  return (
    <Modal title={`Add ${Q.plural} For ${clientName}`} onClose={onClose} footer={<>
      <button type="button" className="btn" onClick={onClose}>Cancel</button>
      <button type="button" className="btn primary" onClick={go} disabled={!can || busy}>{busy ? "Adding…" : mode === "lib" && picked.length ? `Add ${picked.length}` : "Add"}</button></>}>
      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={mode === "lib"} className={`tab ${mode === "lib" ? "on" : ""}`} onClick={() => setMode("lib")}>From Library</button>
        <button type="button" role="tab" aria-selected={mode === "one"} className={`tab ${mode === "one" ? "on" : ""}`} onClick={() => setMode("one")}>Write A New One</button>
      </div>
      {mode === "lib" ? <>
        <div className="field-row"><label className="fl" htmlFor="aq-search">Search {Q.plural}</label><input id="aq-search" className="inp" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Wording or topic" /></div>
        <div className="ql-pick">
          {rest.length === 0 && <p className="note">Nothing left to add{q ? " for that search" : ""}.</p>}
          {rest.map((x) => <label key={x.id}><input type="checkbox" className="selbox" checked={picked.includes(x.id)} onChange={(e) => setPicked((p) => e.target.checked ? [...p, x.id] : p.filter((y) => y !== x.id))} /><span title={x.prompt}>{x.prompt}</span><TypePill type={x.field_type} /></label>)}
        </div>
      </> : <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <QuestionFields v={v} set={(p) => setV((c) => ({ ...c, ...p }))} idBase="aq" topics={topics} saves={saves} compact={!alsoLib} />
        <label className="check"><input type="checkbox" className="selbox" checked={alsoLib} onChange={(e) => setAlsoLib(e.target.checked)} />Also Save It To The {Q.singular} Library</label>
        <ClientPreview q={v} />
      </div>}
    </Modal>
  );
}

/** Row click / Edit For This Client: change the wording for this client only, and type an answer for them. */
function EditForClient({ engagementId, q, topics, saves, onClose }: { engagementId: string; q: EngagementQuestion; topics: string[]; saves: string[]; onClose: () => void }) {
  const router = useRouter(); const toast = useToast(); const Q = term("question");
  const [v, setV] = useState<EditorValue>({ prompt: q.prompt, help: q.help ?? "", section: q.section ?? "", field_type: q.field_type, options: q.options, unit: q.unit ?? "", min_value: q.min_value ?? "", saves_to: q.saves_to ?? "", required: false });
  const [busy, setBusy] = useState(false);
  const wordingChanged = v.prompt !== q.prompt || (v.help ?? "") !== (q.help ?? "") || v.field_type !== q.field_type || v.options.join("|") !== q.options.join("|") || String(v.unit ?? "") !== String(q.unit ?? "")
    || String(v.min_value ?? "") !== String(q.min_value ?? "") || (v.saves_to ?? "") !== (q.saves_to ?? "") || (v.section ?? "") !== (q.section ?? "");
  async function saveWording() {
    setBusy(true);
    const r = await updateEngagementQuestion(engagementId, q.id, v);
    setBusy(false);
    if (!r.ok) return toast(r.error, true);
    toast("Saved For This Client"); router.refresh(); onClose();
  }
  async function answer(val: unknown) {
    setBusy(true);
    const r = await answerForClient(engagementId, q.id, val);
    setBusy(false);
    if (!r.ok) return toast(r.error, true);
    toast("Answer Saved"); router.refresh();
  }
  return (
    <Drawer title={`Edit For This Client`} onClose={onClose} footer={<>
      <button type="button" className="btn" onClick={onClose}>Close</button>
      <button type="button" className="btn primary" onClick={saveWording} disabled={busy || !wordingChanged || !v.prompt.trim()}>{busy ? "Saving…" : "Save Wording"}</button></>}>
      <section className="card" style={{ "--c": "var(--sl-lime)" } as React.CSSProperties}>
        <div className="c-h"><span className="dot" /><h3 id="efc-ans">Answer</h3><span className={`pill ${STATUS_INFO[q.status].pill}`}>{STATUS_INFO[q.status].label}</span></div>
        <div className="eq-answer">
          <AnswerInput key={JSON.stringify(q.value)} id="efc-input" q={q} value={q.value} onCommit={answer} busy={busy} />
          <span className="note">{q.answered_at ? `Answered ${fmtDate(q.answered_at)}${q.answered_by_name ? ` by ${q.answered_by_name}` : ""}.` : "You can type the answer for the client, e.g. from a call."}</span>
        </div>
      </section>
      <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 14 }}>
        <div className="c-h" style={{ margin: 0 }}><h3>Wording For This Client</h3><Help label={`About Changing A ${Q.singular}`}>Changes here only affect this {term("engagement").inSentence}. The {Q.singular} Library stays the same.</Help></div>
        <QuestionFields v={v} set={(p) => setV((c) => ({ ...c, ...p }))} idBase="efc" topics={topics} saves={saves} />
        <ClientPreview q={v} />
      </div>
    </Drawer>
  );
}
