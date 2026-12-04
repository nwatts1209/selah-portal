"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/ui/Modal";
import { Drawer } from "@/components/ui/Drawer";
import { Help } from "@/components/ui/Help";
import { useToast } from "@/components/ui/Toast";
import { term } from "@/lib/terms";
import { fmtDate } from "@/lib/types";
import { STATUS_INFO, type EngagementQuestion, type LibraryQuestion } from "@/lib/questions";
import { addFromLibrary, addOneOff, answerForClient, updateEngagementQuestion } from "@/lib/questionActions";
import { AnswerInput, ClientPreview, TypePill } from "./QuestionBits";
import { QuestionFields, blankQuestion, type EditorValue } from "./QuestionEditor";
import "./portal-admin.css";

/**
 * The dialogs a client's questions share (Discovery tab and the older questions table):
 * + Add Question (from the library or a one-off) and Edit For This Client (answer for them, change the wording).
 */

/** + Add Question: from the library, or a one-off just for this client. `preset` fills the one-off (e.g. the topic being viewed). */
export function AddQuestionModal({ engagementId, clientName, library, have, topics, saves, audiences, preset, onClose }: {
  engagementId: string; clientName: string; library: LibraryQuestion[]; have: Set<string>; topics: string[]; saves: string[]; audiences: string[];
  preset?: Partial<EditorValue>; onClose: () => void;
}) {
  const router = useRouter(); const toast = useToast(); const Q = term("question");
  const [mode, setMode] = useState<"lib" | "one">("lib");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [v, setV] = useState<EditorValue>({ ...blankQuestion(), field_type: "yes_no", ...preset });
  const [alsoLib, setAlsoLib] = useState(false);
  const [busy, setBusy] = useState(false);
  const rest = library.filter((x) => !x.archived && !have.has(x.id) && (!q || `${x.prompt} ${x.section} ${x.audience ?? ""}`.toLowerCase().includes(q.toLowerCase())));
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
        <div className="field-row"><label className="fl" htmlFor="aq-search">Search {Q.plural}</label><input id="aq-search" className="inp" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Wording, topic or who answers" /></div>
        <div className="ql-pick">
          {rest.length === 0 && <p className="note">Nothing left to add{q ? " for that search" : ""}.</p>}
          {rest.map((x) => <label key={x.id}><input type="checkbox" className="selbox" checked={picked.includes(x.id)} onChange={(e) => setPicked((p) => e.target.checked ? [...p, x.id] : p.filter((y) => y !== x.id))} /><span title={x.prompt}>{x.prompt}</span><TypePill type={x.field_type} /></label>)}
        </div>
      </> : <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <QuestionFields v={v} set={(p) => setV((c) => ({ ...c, ...p }))} idBase="aq" topics={topics} saves={saves} audiences={audiences} compact={!alsoLib} />
        <label className="check"><input type="checkbox" className="selbox" checked={alsoLib} onChange={(e) => setAlsoLib(e.target.checked)} />Also Save It To The {Q.singular} Library</label>
        <ClientPreview q={v} />
      </div>}
    </Modal>
  );
}

/** Edit For This Client / Answer For Client: type an answer for them, and change the wording for this client only. */
export function EditForClient({ engagementId, q, topics, saves, audiences, focusAnswer, onClose }: {
  engagementId: string; q: EngagementQuestion; topics: string[]; saves: string[]; audiences: string[];
  /** Opened from Answer For Client: put the cursor in the answer. */
  focusAnswer?: boolean; onClose: () => void;
}) {
  const router = useRouter(); const toast = useToast(); const Q = term("question");
  const [v, setV] = useState<EditorValue>({ prompt: q.prompt, help: q.help ?? "", section: q.section ?? "", field_type: q.field_type, options: q.options, unit: q.unit ?? "", min_value: q.min_value ?? "", saves_to: q.saves_to ?? "", required: false, audience: q.audience ?? "" });
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (focusAnswer) requestAnimationFrame(() => document.querySelector<HTMLElement>(".eq-answer input, .eq-answer textarea, .eq-answer button")?.focus()); }, [focusAnswer]);
  const wordingChanged = v.prompt !== q.prompt || (v.help ?? "") !== (q.help ?? "") || v.field_type !== q.field_type || v.options.join("|") !== q.options.join("|") || String(v.unit ?? "") !== String(q.unit ?? "")
    || String(v.min_value ?? "") !== String(q.min_value ?? "") || (v.saves_to ?? "") !== (q.saves_to ?? "") || (v.section ?? "") !== (q.section ?? "") || (v.audience ?? "") !== (q.audience ?? "");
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
    <Drawer title={focusAnswer ? "Answer For Client" : "Edit For This Client"} onClose={onClose} footer={<>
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
        <QuestionFields v={v} set={(p) => setV((c) => ({ ...c, ...p }))} idBase="efc" topics={topics} saves={saves} audiences={audiences} />
        <ClientPreview q={v} />
      </div>
    </Drawer>
  );
}
