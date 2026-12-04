"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { TypePill } from "./QuestionBits";
import { addQuestionsToService, removeFromService, reorderService } from "@/lib/questionActions";
import type { LibraryQuestion, ServiceQuestion } from "@/lib/questions";
import { term } from "@/lib/terms";
import "./portal-admin.css";

/** Pick library questions in a modal (searchable checkbox list). Used by Question Sets and the engagement tab. */
export function LibraryPicker({ title, questions, exclude, onClose, onAdd, okLabel = "Add Selected" }: {
  title: string; questions: LibraryQuestion[]; exclude: Set<string>; onClose: () => void; onAdd: (ids: string[]) => Promise<void>; okLabel?: string;
}) {
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const rest = questions.filter((x) => !x.archived && !exclude.has(x.id) && (!q || `${x.prompt} ${x.section} ${x.saves_to ?? ""}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <Modal title={title} onClose={onClose} footer={<>
      <button type="button" className="btn" onClick={onClose}>Cancel</button>
      <button type="button" className="btn primary" disabled={!picked.length || busy} onClick={async () => { setBusy(true); await onAdd(picked); setBusy(false); }}>{busy ? "Adding…" : picked.length ? `${okLabel} (${picked.length})` : okLabel}</button>
    </>}>
      <div className="field-row"><label className="fl" htmlFor="lp-search">Search {term("question").plural}</label>
        <input id="lp-search" className="inp" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Wording, topic or where it saves" /></div>
      <div className="ql-pick">
        {rest.length === 0 && <p className="note">Nothing left to add{q ? " for that search" : ""}.</p>}
        {rest.map((x) => (
          <label key={x.id}><input type="checkbox" className="selbox" checked={picked.includes(x.id)} onChange={(e) => setPicked((p) => e.target.checked ? [...p, x.id] : p.filter((y) => y !== x.id))} />
            <span title={x.prompt}>{x.prompt}</span><TypePill type={x.field_type} /></label>
        ))}
      </div>
    </Modal>
  );
}

/** One service's starting questions: ordered list, + Add From Library, remove, reorder (drag or ↑ ↓). */
export function ServiceQuestionSet({ service, questions, links, bare }: {
  service: { id: string; name: string }; questions: LibraryQuestion[]; links: ServiceQuestion[];
  /** Inside a tile on the service page: no card or header of its own. */
  bare?: boolean;
}) {
  const router = useRouter(); const toast = useToast();
  const byId = useMemo(() => new Map(questions.map((q) => [q.id, q])), [questions]);
  const start = useMemo(() => links.filter((l) => l.service_id === service.id && byId.get(l.question_id) && !byId.get(l.question_id)!.archived)
    .sort((a, b) => a.sort - b.sort).map((l) => l.question_id), [links, service.id, byId]);
  const [order, setOrder] = useState(start);
  useEffect(() => setOrder(start), [start]);
  const [adding, setAdding] = useState(false);
  const [drag, setDrag] = useState<string | null>(null), [over, setOver] = useState<string | null>(null);
  const Q = term("question");

  async function saveOrder(next: string[]) {
    const prev = order; setOrder(next);
    const r = await reorderService(service.id, next);
    if (!r.ok) { setOrder(prev); toast(r.error, true); return; }
    router.refresh();
  }
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= order.length) return; const n = [...order]; [n[i], n[j]] = [n[j], n[i]]; saveOrder(n); };
  async function remove(id: string) {
    const prev = order; setOrder(order.filter((x) => x !== id));
    const r = await removeFromService(service.id, id);
    if (!r.ok) { setOrder(prev); toast(r.error, true); return; }
    toast("Removed From This Set"); router.refresh();
  }
  function drop(target: string) {
    if (!drag || drag === target) return;
    const n = order.filter((x) => x !== drag); n.splice(n.indexOf(target), 0, drag);
    setDrag(null); setOver(null); saveOrder(n);
  }
  const mins = Math.max(1, Math.round(order.length * 0.8));

  return (
    <section className={`${bare ? "" : "card "}ql-set`} aria-label={`${service.name} ${Q.plural}`}>
      {!bare && <header><Link href={`/services/${service.id}`} title={service.name}>{service.name}</Link><span className="pill p-gold">{order.length} {order.length === 1 ? Q.singular : Q.plural}</span></header>}
      {order.length === 0 && <div className="empty note">No {Q.inSentencePlural} yet.</div>}
      {order.map((id, i) => { const q = byId.get(id)!; return (
        <div key={id} className={`ql-sq ${drag === id ? "drag" : ""} ${over === id && drag !== id ? "over" : ""}`} draggable
          onDragStart={(e) => { setDrag(id); e.dataTransfer.effectAllowed = "move"; }} onDragEnd={() => { setDrag(null); setOver(null); }}
          onDragOver={(e) => { e.preventDefault(); setOver(id); }} onDrop={(e) => { e.preventDefault(); drop(id); }}>
          <span className="grip" title="Drag To Reorder" aria-hidden="true"><Icon name="grip" size={16} /></span>
          <span className="n">{i + 1}</span>
          <span className="q"><span title={q.prompt}>{q.prompt}</span>{q.audience && <small title={`Who Answers: ${q.audience}`}>{q.audience}</small>}</span>
          <TypePill type={q.field_type} />
          <span className="mv">
            <button type="button" className="btn ghost" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move "${q.prompt}" Up`} title="Move Up"><Icon name="chevUp" size={16} /></button>
            <button type="button" className="btn ghost" onClick={() => move(i, 1)} disabled={i === order.length - 1} aria-label={`Move "${q.prompt}" Down`} title="Move Down"><Icon name="chevDown" size={16} /></button>
            <button type="button" className="btn ghost" onClick={() => remove(id)} aria-label={`Remove "${q.prompt}" From This Set`} title="Remove From This Set"><Icon name="close" size={16} /></button>
          </span>
        </div>
      ); })}
      <footer><span className="note">About {mins} Min For The Client</span><button type="button" className="btn sm" onClick={() => setAdding(true)}><Icon name="plus" />Add From Library</button></footer>
      {adding && <LibraryPicker title={`Add To ${service.name}`} questions={questions} exclude={new Set(order)} onClose={() => setAdding(false)}
        onAdd={async (ids) => { const r = await addQuestionsToService(service.id, ids); if (!r.ok) { toast(r.error, true); return; } toast(`Added ${r.count ?? ids.length}`); setAdding(false); router.refresh(); }} />}
    </section>
  );
}

/** Question Sets By Service: one card per service. */
export function ServiceQuestionSets({ services, questions, links }: { services: { id: string; name: string }[]; questions: LibraryQuestion[]; links: ServiceQuestion[] }) {
  if (!services.length) return <div className="empty-state">No active {term("catalogService").inSentencePlural} yet.</div>;
  return <div className="ql-sets">{services.map((s) => <ServiceQuestionSet key={s.id} service={s} questions={questions} links={links} />)}</div>;
}
