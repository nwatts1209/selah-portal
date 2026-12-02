"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Help } from "@/components/ui/Help";
import { Icon } from "@/components/ui/Icon";
import { term } from "@/lib/terms";
import { isAnswered } from "@/lib/portal/derive";
import { answerQuestion } from "@/lib/portal/actions";
import type { PortalQuestion } from "@/lib/portal/types";
import { usePortal } from "./PortalContext";
import { SaveState } from "./parts";
import { useClientUpload } from "./FilesView";

type SaveInfo = { s: "saving" | "saved" | "error"; msg?: string };

/** Quick Questions: one card per question, big tap targets, saves as you go. */
export function QuestionsView() {
  const p = usePortal();
  const router = useRouter();
  const [vals, setVals] = useState<Record<string, unknown>>(() => Object.fromEntries(p.questions.map((q) => [q.id, q.value])));
  const [save, setSave] = useState<Record<string, SaveInfo>>({});
  const seq = useRef<Record<string, number>>({});
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), []);

  const qs = p.questions;
  const done = qs.filter((q) => isAnswered(vals[q.id])).length;

  async function commit(q: PortalQuestion, v: unknown) {
    const n = (seq.current[q.id] = (seq.current[q.id] ?? 0) + 1);
    setSave((s) => ({ ...s, [q.id]: { s: "saving" } }));
    const r = await answerQuestion(q.id, v === "" ? null : v);
    if (seq.current[q.id] !== n) return; // a newer save is on its way
    setSave((s) => ({ ...s, [q.id]: r.ok ? { s: "saved" } : { s: "error", msg: r.error } }));
  }
  /** Updates the screen now; saves right away (taps) or shortly after typing stops. */
  function set(q: PortalQuestion, v: unknown, delay = 0) {
    setVals((x) => ({ ...x, [q.id]: v }));
    clearTimeout(timers.current[q.id]);
    if (delay) timers.current[q.id] = setTimeout(() => commit(q, v), delay);
    else void commit(q, v);
  }
  function flush(q: PortalQuestion) {
    if (!timers.current[q.id]) return;
    clearTimeout(timers.current[q.id]); delete timers.current[q.id];
    void commit(q, vals[q.id]);
  }

  // Group by section, keeping the order Selah set.
  const sections: [string, PortalQuestion[]][] = [];
  for (const q of qs) {
    const key = q.section?.trim() || "";
    const last = sections[sections.length - 1];
    if (last && last[0] === key) last[1].push(q); else sections.push([key, [q]]);
  }
  const showSections = sections.filter(([k]) => k).length > 1;
  let num = 0;

  return (
    <>
      <div><h1>Quick Questions</h1><p className="cp-sub">Answers save as you go. Skip anything you&apos;re not sure about.</p></div>
      <section className="cp-card">
        <div className="cp-prog" role="progressbar" aria-valuemin={0} aria-valuemax={qs.length} aria-valuenow={done} aria-label="Questions Answered">
          <i style={{ width: `${qs.length ? Math.round((done / qs.length) * 100) : 0}%` }} />
        </div>
        <p className="cp-sub" style={{ fontSize: 13, marginTop: 6 }}>{done} of {qs.length} answered</p>
      </section>
      {!qs.length && <section className="cp-card"><p className="cp-empty">No questions right now. Thank you!</p></section>}
      {sections.map(([sec, list]) => (
        <div key={sec + list[0].id} style={{ display: "contents" }}>
          {showSections && sec && <div className="cp-section">{sec}</div>}
          {list.map((q) => {
            num += 1;
            return <QuestionCard key={q.id} n={num} q={q} v={vals[q.id]} state={save[q.id]} set={set} flush={flush} onFiles={() => router.refresh()} />;
          })}
        </div>
      ))}
      {qs.length > 0 && <Link className="btn primary" href="/portal" style={{ alignSelf: "flex-start" }}>Done For Now</Link>}
    </>
  );
}

function QuestionCard({ n, q, v, state, set, flush, onFiles }: {
  n: number; q: PortalQuestion; v: unknown; state?: SaveInfo;
  set: (q: PortalQuestion, v: unknown, delay?: number) => void; flush: (q: PortalQuestion) => void; onFiles: () => void;
}) {
  const id = `q-${q.id}`;
  const opts = q.options ?? [];
  const label = (
    <span className="qlabel">
      <label htmlFor={id}>{n}. {q.prompt}</label>
      {q.help && <Help label="Why We Ask">{q.help}</Help>}
    </span>
  );
  let input: React.ReactNode;
  switch (q.field_type) {
    case "number": case "money": case "percent":
      input = <NumberBox id={id} q={q} v={v} set={set} flush={flush} />; break;
    case "select": case "yes_no": {
      const choices = q.field_type === "yes_no" ? ["Yes", "No", "Not Sure"] : opts;
      input = (
        <div className="cp-choices" id={id} role="group" aria-label={q.prompt}>
          {choices.map((o) => <button key={o} type="button" className={v === o ? "on" : ""} aria-pressed={v === o} onClick={() => set(q, v === o ? null : o)}>{o}</button>)}
        </div>
      ); break;
    }
    case "multiselect": {
      const arr = Array.isArray(v) ? (v as string[]) : [];
      input = (
        <div className="cp-choices" id={id} role="group" aria-label={q.prompt}>
          {opts.map((o) => { const on = arr.includes(o); return <button key={o} type="button" className={on ? "on" : ""} aria-pressed={on} onClick={() => set(q, on ? arr.filter((x) => x !== o) : [...arr, o])}>{on ? "✓ " : ""}{o}</button>; })}
        </div>
      ); break;
    }
    case "date":
      input = <input id={id} className="cp-date" type="date" value={typeof v === "string" ? v : ""} onChange={(e) => set(q, e.target.value || null)} />; break;
    case "textarea":
      input = <textarea id={id} placeholder="Type your answer…" value={typeof v === "string" ? v : ""} maxLength={5000} onChange={(e) => set(q, e.target.value, 900)} onBlur={() => flush(q)} />; break;
    case "file":
      input = <FileAnswer id={id} q={q} v={v} set={set} onFiles={onFiles} />; break;
    default:
      input = <input id={id} className="cp-text" type="text" placeholder="Type your answer…" value={typeof v === "string" ? v : v == null ? "" : String(v)} maxLength={5000} onChange={(e) => set(q, e.target.value, 900)} onBlur={() => flush(q)} />;
  }
  return <section className="cp-card cp-q">{label}{input}<SaveState state={state ?? (isAnswered(v) ? { s: "saved" } : undefined)} /></section>;
}

function NumberBox({ id, q, v, set, flush }: { id: string; q: PortalQuestion; v: unknown; set: (q: PortalQuestion, v: unknown, delay?: number) => void; flush: (q: PortalQuestion) => void }) {
  const whole = q.field_type === "number";
  const min = Number(q.min_value ?? 0);
  const unit = q.unit || (q.field_type === "percent" ? "%" : "");
  const cur = v == null || v === "" ? null : Number(v);
  const clean = (x: number) => Math.max(min, whole ? Math.round(x) : Math.round(x * 100) / 100);
  const step = (d: number) => set(q, clean((cur ?? min - (d > 0 ? 1 : 0)) + d), 600);
  return (
    <div className="cp-num">
      <button type="button" onClick={() => step(-1)} aria-label="One Less" disabled={cur != null && cur <= min}>−</button>
      {q.field_type === "money" && <span aria-hidden="true">$</span>}
      <input id={id} type="number" inputMode={whole ? "numeric" : "decimal"} min={min} step={whole ? 1 : "any"} placeholder={String(min)}
        value={cur == null || Number.isNaN(cur) ? "" : String(cur)}
        onChange={(e) => { const t = e.target.value; set(q, t === "" ? null : whole ? Math.round(Number(t)) : Number(t), 1200); }}
        onBlur={() => (cur != null && cur < min ? set(q, clean(cur)) : flush(q))} />
      <button type="button" onClick={() => step(1)} aria-label="One More">+</button>
      {unit && <span>{unit}</span>}
    </div>
  );
}

function FileAnswer({ id, q, v, set, onFiles }: { id: string; q: PortalQuestion; v: unknown; set: (q: PortalQuestion, v: unknown) => void; onFiles: () => void }) {
  const p = usePortal();
  const pick = useRef<HTMLInputElement>(null);
  const { upload, busy } = useClientUpload();
  const ids = ((v as { file_ids?: string[] } | null)?.file_ids ?? []).filter(Boolean);
  const names = ids.map((fid) => p.files.find((f) => f.id === fid)?.name ?? `${term("file").singular} Uploaded`);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-start" }}>
      {names.length > 0 && <div className="cp-att">{names.map((nm, i) => <span key={ids[i]} className="cp-chip"><Icon name="check" size={16} /><span>{nm}</span></span>)}</div>}
      <input ref={pick} id={id} type="file" hidden multiple onChange={async (e) => {
        const got = await upload(e.target.files, q.id, { engagementId: q.engagement_id }, true);
        e.target.value = "";
        if (got.length) { set(q, { file_ids: [...ids, ...got.map((g) => g.id)] }); onFiles(); }
      }} />
      <button type="button" className="btn sm" disabled={!!busy} onClick={() => pick.current?.click()}>
        <Icon name="upload" />{busy ? "Uploading…" : `Upload ${term("file").singular}`}
      </button>
    </div>
  );
}
