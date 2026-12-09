"use client";
import { NumberField } from "@/components/ui/NumberField";
import { useState } from "react";
import { Help } from "@/components/ui/Help";
import { TYPE_INFO, typeLabel, type FieldType } from "@/lib/questions";
import "./portal-admin.css";

/** Small pill showing an answer type ("# Exact Number"). */
export function TypePill({ type }: { type: string }) {
  const t = TYPE_INFO[type as FieldType];
  return <span className={`pill ql-type ${t?.pill ?? "p-mute"}`}><i aria-hidden="true">{t?.icon ?? "?"}</i>{typeLabel(type)}</span>;
}

type PreviewQ = { prompt: string; help?: string | null; field_type: string; options?: string[]; unit?: string | null };

/** "What The Client Sees": a picture of the question as it shows in the Client Portal. */
export function ClientPreview({ q }: { q: PreviewQ }) {
  const t = q.field_type;
  let body: React.ReactNode;
  if (t === "number") body = <div className="ql-num" aria-hidden="true"><span>−</span><span className="v">0</span><span>+</span>{q.unit && <em>{q.unit}</em>}</div>;
  else if (t === "money") body = <div className="ql-num" aria-hidden="true"><span className="v">$ 0.00</span>{q.unit && <em>{q.unit}</em>}</div>;
  else if (t === "percent") body = <div className="ql-num" aria-hidden="true"><span className="v">0 %</span></div>;
  else if (t === "select" || t === "multiselect") body = <div className="ql-pch">{(q.options ?? []).map((o, i) => <span key={i}>{t === "multiselect" ? "☐ " : ""}{o}</span>)}{!q.options?.length && <span className="note">Add choices</span>}</div>;
  else if (t === "yes_no") body = <div className="ql-pch"><span>Yes</span><span>No</span><span>Not Sure</span></div>;
  else if (t === "date") body = <div className="ql-pch"><span>▦ Pick A Date</span><span>Not Sure</span></div>;
  else if (t === "file") body = <div className="ql-pch"><span>⇪ Upload</span></div>;
  else body = <div className="ql-ta" />;
  return (
    <div className="ql-preview">
      <div className="lab">What The Client Sees</div>
      <div className="ql-pq">
        <b><span>{q.prompt || "Your question"}</span>{q.help && <Help label="Why We Ask">{q.help}</Help>}</b>
        {body}
      </div>
    </div>
  );
}

/**
 * Lets Nathan type or change an answer for the client. Same answer types the client gets.
 * Calls onCommit with the new value when a choice is made or a field loses focus.
 */
export function AnswerInput({ id, q, value, onCommit, busy }: {
  id: string; q: { field_type: string; options: string[]; unit: string | null; min_value: number | null }; value: unknown; onCommit: (v: unknown) => void; busy?: boolean;
}) {
  const t = q.field_type;
  const [text, setText] = useState(value == null || typeof value === "object" ? "" : String(value));
  if (t === "select") return (
    <div className="ql-pch" role="group" aria-labelledby={id}>
      {q.options.map((o) => <button key={o} type="button" className={`chip ${value === o ? "on" : ""}`} aria-pressed={value === o} disabled={busy} onClick={() => onCommit(value === o ? null : o)}>{o}</button>)}
    </div>
  );
  if (t === "multiselect") { const arr = Array.isArray(value) ? (value as string[]) : []; return (
    <div className="ql-pch" role="group" aria-labelledby={id}>
      {q.options.map((o) => { const on = arr.includes(o); return <button key={o} type="button" className={`chip ${on ? "on" : ""}`} aria-pressed={on} disabled={busy} onClick={() => onCommit(on ? arr.filter((x) => x !== o) : [...arr, o])}>{o}</button>; })}
    </div>
  ); }
  if (t === "yes_no") return (
    <div className="yn" role="group" aria-labelledby={id}>
      {["Yes", "No", "Not Sure"].map((o) => <button key={o} type="button" className={value === o ? "on" : ""} aria-pressed={value === o} disabled={busy} onClick={() => onCommit(value === o ? null : o)}>{o}</button>)}
    </div>
  );
  if (t === "file") return <p className="note" style={{ margin: 0 }}>Files are uploaded by the client in the portal, or on the Files tab.</p>;
  if (t === "number") {
    const n = Number(text) || 0, min = q.min_value ?? 0;
    const step = (d: number) => { const v = Math.max(min, Math.round(n) + d); setText(String(v)); onCommit(v); };
    return (
      <div className="eq-num">
        <button type="button" className="btn icon sm" onClick={() => step(-1)} disabled={busy || n <= min} aria-label="One Less">−</button>
        <input id={id} className="inp" inputMode="numeric" value={text} onChange={(e) => setText(e.target.value.replace(/[^\d]/g, ""))}
          onBlur={() => { if (text !== String(value ?? "")) onCommit(text === "" ? null : Number(text)); }} />
        <button type="button" className="btn icon sm" onClick={() => step(1)} disabled={busy} aria-label="One More">+</button>
        {q.unit && <em>{q.unit}</em>}
      </div>
    );
  }
  if (t === "textarea") return <textarea id={id} className="inp" value={text} onChange={(e) => setText(e.target.value)} onBlur={() => { if (text !== String(value ?? "")) onCommit(text); }} />;
  if (t === "money" || t === "percent") return (
    <div className="eq-num">
      <NumberField id={id} value={text} onChange={setText} prefix={t === "money" ? "$" : undefined} suffix={t === "percent" ? "%" : undefined} size={t === "money" ? "money" : "pct"}
        onBlur={() => { if (text !== String(value ?? "")) onCommit(text === "" ? null : Number(text)); }} />
      {q.unit && <em>{q.unit}</em>}
    </div>
  );
  return (
    <div className="eq-num">
      <input id={id} className="inp" value={text} style={t === "text" ? { maxWidth: "none" } : undefined}
        type={t === "date" ? "date" : "text"} inputMode={t === "money" || t === "percent" ? "decimal" : undefined}
        placeholder={t === "money" ? "$" : t === "percent" ? "%" : undefined}
        onChange={(e) => setText(e.target.value)} onBlur={() => { if (text !== String(value ?? "")) onCommit(text); }} />
      {(t === "money" || t === "percent") && q.unit && <em>{q.unit}</em>}
    </div>
  );
}
