"use client";
import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { DataTable } from "@/components/ui/DataTable";
import { Modal } from "@/components/ui/Modal";
import { DeleteConfirm } from "@/components/ui/DeleteConfirm";
import { Help } from "@/components/ui/Help";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { useLayoutStore } from "@/lib/useLayout";
import { toCsv } from "@/lib/bulk";
import { term, withArticle } from "@/lib/terms";
import { TYPE_INFO, audienceOptions, typeLabel, yesNo, type LibraryQuestion, type ServiceQuestion } from "@/lib/questions";
import { addQuestionsToService, deleteQuestion, duplicateQuestion, restoreQuestion, saveQuestion } from "@/lib/questionActions";
import { QuestionEditor, blankQuestion, type EditorValue } from "./QuestionEditor";
import { ServiceQuestionSets } from "./ServiceQuestionSets";
import { TypePill } from "./QuestionBits";
import "./portal-admin.css";

type Svc = { id: string; name: string };

function download(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a"); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Question Library page: the library (table + editor beside it) and Question Sets By Service. */
export function QuestionLibraryView({ questions, services, links, view, audienceChoices = [] }: {
  questions: LibraryQuestion[]; services: Svc[]; links: ServiceQuestion[]; view: "library" | "sets";
  /** Saved Who Answers pick list (the defaults and values in use are added). */
  audienceChoices?: string[];
}) {
  const Q = term("question"), S = term("catalogService");
  const router = useRouter(); const toast = useToast();
  const [topic, setTopic] = useState("All");
  const [search, setSearch] = useState("");
  const [cur, setCur] = useState<string | "new" | null>(null);
  const [del, setDel] = useState<LibraryQuestion | null>(null);
  const [addTo, setAddTo] = useState<LibraryQuestion[] | null>(null);
  const [split, setSplit] = useLayoutStore<number>("qlib:split", 1.6);
  const [live, setLive] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null), pane = useRef<HTMLDivElement>(null), delMsg = useRef("");

  const svcName = useMemo(() => new Map(services.map((s) => [s.id, s.name])), [services]);
  const setsOf = useMemo(() => { const m = new Map<string, string[]>(); for (const l of links) if (svcName.has(l.service_id)) m.set(l.question_id, [...(m.get(l.question_id) ?? []), l.service_id]); return m; }, [links, svcName]);
  const archivedOn = topic === "Archived";
  const topics = useMemo(() => [...new Set(questions.filter((q) => !q.archived).map((q) => q.section || "General"))].sort(), [questions]);
  const saves = useMemo(() => [...new Set(questions.map((q) => q.saves_to ?? "").filter(Boolean))], [questions]);
  const audiences = useMemo(() => audienceOptions(audienceChoices, questions.map((q) => q.audience)), [audienceChoices, questions]);
  const rows = questions.filter((q) => (archivedOn ? q.archived : !q.archived) && (topic === "All" || archivedOn || (q.section || "General") === topic)
    && (!search || `${q.prompt} ${q.saves_to ?? ""} ${q.section} ${q.audience ?? ""}`.toLowerCase().includes(search.toLowerCase())));
  const current = cur && cur !== "new" ? questions.find((q) => q.id === cur) ?? null : null;
  const svcText = (q: LibraryQuestion) => (setsOf.get(q.id) ?? []).map((s) => svcName.get(s)).join(", ");

  function open(id: string | "new") {
    setCur(id);
    if (typeof window !== "undefined" && window.innerWidth < 1100) requestAnimationFrame(() => pane.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }
  async function onSave(v: EditorValue, svc: string[]) {
    const r = await saveQuestion(current?.id ?? null, v, svc);
    if (!r.ok) { toast(r.error, true); return false; }
    toast("Saved"); if (r.id) setCur(r.id); router.refresh(); return true;
  }
  async function dup() {
    if (!current) return;
    const r = await duplicateQuestion(current.id);
    if (!r.ok) return toast(r.error, true);
    toast("Duplicated"); if (r.id) setCur(r.id); router.refresh();
  }
  async function restore() {
    if (!current) return;
    const r = await restoreQuestion(current.id);
    if (!r.ok) return toast(r.error, true);
    toast("Restored To The Library"); router.refresh();
  }
  function exportRows(list: LibraryQuestion[]) {
    download("question-library.csv", toCsv(["Question", "Topic", "Who Answers", "Answer Type", "Unit", "Choices", "Help", "Saves To", S.plural, "Required"],
      list.map((q) => [q.prompt, q.section, q.audience ?? "", typeLabel(q.field_type), q.unit ?? "", q.options.join("; "), q.help ?? "", q.saves_to ?? "", svcText(q), yesNo(q.required)])));
  }
  function startDrag(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault(); const bar = e.currentTarget; bar.setPointerCapture(e.pointerId); bar.classList.add("on");
    const r = box.current!.getBoundingClientRect(); let f = split;
    const mv = (ev: PointerEvent) => { const x = Math.min(0.8, Math.max(0.35, (ev.clientX - r.left) / r.width)); f = x / (1 - x); setLive(f); };
    const up = () => { bar.classList.remove("on"); bar.removeEventListener("pointermove", mv); bar.removeEventListener("pointerup", up); setSplit(f); setLive(null); };
    bar.addEventListener("pointermove", mv); bar.addEventListener("pointerup", up);
  }

  const editing = cur === "new" || !!current;
  const initial: EditorValue = current ? { prompt: current.prompt, help: current.help ?? "", section: current.section, field_type: current.field_type, options: current.options ?? [], unit: current.unit ?? "", min_value: current.min_value ?? "", saves_to: current.saves_to ?? "", required: current.required, audience: current.audience ?? "" } : blankQuestion();

  return (
    <>
      <PageHeader crumb={<div className="crumb"><Link href="/services">{S.plural}</Link><span>/</span><span>{Q.singular} Library</span></div>}
        title={<>{Q.singular} Library <Help label="About The Library">Every {Q.inSentence} you can ask a client. Each {S.inSentence} has a starting set; starting an {term("engagement").inSentence} copies it in, and you can change it for that one client.</Help></>}
        actions={view === "library" ? <>
          <button className="btn" onClick={() => exportRows(rows)} title="Download The List Shown As A Spreadsheet"><Icon name="download" />Export</button>
          <button className="btn primary shimmer" onClick={() => open("new")}><Icon name="plus" />New {Q.singular}</button></> : undefined} />
      <div className="tabs" role="tablist">
        <Link href="/services/questions" scroll={false} role="tab" aria-selected={view === "library"} className={`tab ${view === "library" ? "on" : ""}`}>{Q.singular} Library<span className="cnt">{questions.filter((q) => !q.archived).length}</span></Link>
        <Link href="/services/questions?view=sets" scroll={false} role="tab" aria-selected={view === "sets"} className={`tab ${view === "sets" ? "on" : ""}`}>{Q.singular} Sets By {S.singular}<span className="cnt">{services.length}</span></Link>
      </div>

      {view === "sets" ? <ServiceQuestionSets services={services} questions={questions} links={links} /> : <>
        <div className="ql-bar">
          <div className="chips" role="group" aria-label="Filter By Topic">
            {["All", ...topics, "Archived"].map((t) => <button key={t} type="button" className={`chip ${topic === t ? "on" : ""}`} aria-pressed={topic === t} onClick={() => setTopic(t)}>{t}</button>)}
          </div>
          <label className="ql-search"><Icon name="search" /><span className="sr-only">Search {Q.plural}</span><input className="inp" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={`Search ${Q.plural}`} /></label>
        </div>
        <div className={`ql-split ${editing ? "" : "solo"}`} ref={box} style={{ "--l": editing ? `${live ?? split}fr` : "1fr" } as React.CSSProperties}>
          <div style={{ minWidth: 0 }}>
            <DataTable tableKey="question-library" rows={rows} onRowClick={(q) => open(q.id)} rowClass={(q) => (q.id === cur ? "ql-cur" : "")}
              empty={archivedOn ? `No archived ${Q.inSentencePlural}.` : questions.length ? `No ${Q.inSentencePlural} match.` : `No ${Q.inSentencePlural} yet. Use New ${Q.singular} to add one.`}
              bulk={{ table: "discovery_questions", noun: "question", nameOf: (q) => q.prompt, fields: ["section", "audience", "saves_to", "required"], ctx: { pickLists: {}, options: { audience: audiences.map((x) => ({ value: x, label: x })) } },
                actions: (h) => [{ label: `Add To ${withArticle(S.singular, true)}…`, icon: <Icon name="layers" />, onSelect: () => setAddTo(h.rows) }] }}
              columns={[
                { key: "prompt", label: Q.singular, width: 3, text: (q) => q.prompt, render: (q) => <span className="ql-q"><b>{q.prompt}</b><small>{q.section || "General"}</small></span> },
                { key: "audience", label: "Who Answers", width: 1.3, text: (q) => q.audience ?? "", render: (q) => q.audience ? <span className="pill p-mute" title={q.audience}>{q.audience}</span> : <span className="note">Anyone</span> },
                { key: "field_type", label: "Answer Type", width: 1.7, text: (q) => typeLabel(q.field_type), sortValue: (q) => TYPE_INFO[q.field_type]?.label ?? "", render: (q) => <TypePill type={q.field_type} /> },
                { key: "saves_to", label: "Saves To", width: 2, text: (q) => q.saves_to ?? "" },
                { key: "services", label: S.plural, width: 0.9, numeric: true, text: (q) => svcText(q) || "None", sortValue: (q) => setsOf.get(q.id)?.length ?? 0,
                  render: (q) => { const n = setsOf.get(q.id)?.length ?? 0; return n ? <span title={svcText(q)}>{n}</span> : <span className="note">None</span>; } },
              ]} />
          </div>
          {editing && <div className="dragbar" onPointerDown={startDrag} title="Drag To Resize" role="separator" aria-orientation="vertical" />}
          {editing && <div ref={pane} style={{ minWidth: 0 }}>
            <QuestionEditor key={cur ?? ""} title={current ? `Edit ${Q.singular}` : `New ${Q.singular}`} initial={initial} archived={current?.archived}
              services={services} chosen={current ? setsOf.get(current.id) ?? [] : []} topics={topics} saves={saves} audiences={audiences} onSave={onSave} onClose={() => setCur(null)}
              onDuplicate={current ? dup : undefined} onRestore={current?.archived ? restore : undefined} onDelete={current && !current.archived ? () => setDel(current) : undefined} />
          </div>}
        </div>
      </>}

      {del && <DeleteConfirm table="discovery_questions" id={del.id} name={`"${del.prompt}"`}
        note={`If any ${term("engagement").inSentence} already uses it, it is archived instead, so those clients keep their copy and answers.`}
        onConfirm={async () => { const r = await deleteQuestion(del.id); delMsg.current = r.ok ? r.message ?? "Deleted" : ""; return r.ok ? { ok: true } : { ok: false, error: r.error }; }}
        onClose={() => setDel(null)} onDeleted={() => { setDel(null); setCur(null); toast(delMsg.current || "Deleted"); router.refresh(); }} />}
      {addTo && <AddToServiceModal rows={addTo} services={services} onClose={() => setAddTo(null)} onDone={() => { setAddTo(null); router.refresh(); }} />}
    </>
  );
}

function AddToServiceModal({ rows, services, onClose, onDone }: { rows: LibraryQuestion[]; services: Svc[]; onClose: () => void; onDone: () => void }) {
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast(); const S = term("catalogService"), Q = term("question");
  async function go() {
    setBusy(true);
    const r = await addQuestionsToService(pick, rows.map((q) => q.id));
    setBusy(false);
    if (!r.ok) return toast(r.error, true);
    toast(`Added ${r.count ?? 0} To ${services.find((s) => s.id === pick)?.name ?? S.singular}`); onDone();
  }
  return (
    <Modal title={`Add ${rows.length} ${rows.length === 1 ? Q.singular : Q.plural} To ${withArticle(S.singular, true)}`} onClose={onClose} footer={<>
      <button type="button" className="btn" onClick={onClose}>Cancel</button>
      <button type="button" className="btn primary" disabled={!pick || busy} onClick={go}>{busy ? "Adding…" : "Add"}</button></>}>
      <div className="ql-pick" role="radiogroup" aria-label={S.singular}>
        {services.map((s) => <label key={s.id}><input type="radio" name="add-svc" className="selbox" checked={pick === s.id} onChange={() => setPick(s.id)} /><span title={s.name}>{s.name}</span><span /></label>)}
      </div>
    </Modal>
  );
}
