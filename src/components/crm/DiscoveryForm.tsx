"use client";
import { NumberField } from "@/components/ui/NumberField";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { AttachmentList } from "./AttachmentList";
import { saveAnswer } from "@/lib/actions";
import { uploadFiles } from "@/lib/upload";
import type { FileRow, Question } from "@/lib/types";
import { term } from "@/lib/terms";

type Ans = { question_id: string; value: unknown; updated_at: string };

/** Discovery questions for the engagement's type, grouped by section. Answers save as you go. */
export function DiscoveryForm({ engagementId, companyId, questions, answers, files, userName, typeName }: {
  engagementId: string; companyId: string; questions: Question[]; answers: Ans[]; files: FileRow[]; userName: string; typeName: string;
}) {
  const [vals, setVals] = useState<Record<string, unknown>>(() => Object.fromEntries(answers.map((a) => [a.question_id, a.value])));
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});
  const router = useRouter(); const toast = useToast();
  const sections = useMemo(() => { const m = new Map<string, Question[]>(); questions.forEach((q) => m.set(q.section, [...(m.get(q.section) ?? []), q])); return [...m]; }, [questions]);
  const answered = questions.filter((q) => { const v = vals[q.id]; return Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null && v !== ""; }).length;

  async function commit(q: Question, v: unknown) {
    setVals((p) => ({ ...p, [q.id]: v }));
    const r = await saveAnswer(engagementId, q.id, v);
    if (!r.ok) return toast(r.error, true);
    setSaved((p) => ({ ...p, [q.id]: true })); setTimeout(() => setSaved((p) => ({ ...p, [q.id]: false })), 1800);
  }
  async function upload(q: Question, list: FileList | null) {
    if (!list?.length) return;
    setBusy(q.id);
    const { ids, errors } = await uploadFiles(list, { company_id: companyId, engagement_id: engagementId, file_role: "Supporting Document", tags: ["Discovery"], uploaded_by_name: userName });
    errors.forEach((e) => toast(e, true));
    const prev = ((vals[q.id] as { file_ids?: string[] })?.file_ids) ?? [];
    await commit(q, { file_ids: [...prev, ...ids] });
    setBusy(null); router.refresh();
  }

  if (!questions.length) return <div className="empty-state">No discovery questions for this {term("engagement").inSentence} type yet. Add them in Settings → {term("engagement").singular} Types.</div>;

  return (
    <div>
      <div className="toolbar" style={{ alignItems: "center" }}>
        <div className="grow"><b>{typeName} Discovery</b> <span className="note">· {answered} of {questions.length} answered · saves automatically</span></div>
        <div className="progress" style={{ width: 180 }}><i style={{ width: `${Math.round((answered / questions.length) * 100)}%` }} /></div>
      </div>
      {sections.map(([sec, qs]) => (
        <section key={sec} className="card disc-sec">
          <div className="c-h"><span className="dot" /><h3>{sec}</h3><span className="meta">{qs.filter((q) => vals[q.id] != null && vals[q.id] !== "").length}/{qs.length}</span></div>
          {qs.map((q) => {
            const id = `dq-${q.id}`; const v = vals[q.id];
            const fileIds = (v as { file_ids?: string[] })?.file_ids ?? [];
            return (
              <div key={q.id} className="disc-q">
                <div className="qh"><label className="fl" htmlFor={id} style={{ margin: 0, color: "var(--sl-text)", fontSize: 14 }}><b>{q.prompt}</b>{q.required && " *"}</label>{saved[q.id] && <span className="saved">✓ Saved</span>}</div>
                {q.help && <span className="note">{q.help}</span>}
                {q.field_type === "textarea" ? <textarea id={id} className="inp" defaultValue={(v as string) ?? ""} onBlur={(e) => e.target.value !== (v ?? "") && commit(q, e.target.value)} />
                  : q.field_type === "select" ? (
                    <select id={id} className="sel" style={{ maxWidth: 420 }} value={(v as string) ?? ""} onChange={(e) => commit(q, e.target.value)}><option value="">— Choose —</option>{q.options.map((o) => <option key={o}>{o}</option>)}</select>
                  ) : q.field_type === "multiselect" ? (
                    <div className="chips" id={id}>{q.options.map((o) => { const arr = (v as string[]) ?? []; const on = arr.includes(o); return <button key={o} type="button" className={`chip ${on ? "on" : ""}`} aria-pressed={on} onClick={() => commit(q, on ? arr.filter((x) => x !== o) : [...arr, o])}>{o}</button>; })}</div>
                  ) : q.field_type === "yes_no" ? (
                    <div className="yn" id={id} role="group">{["Yes", "No", "Not Sure"].map((o) => <button key={o} type="button" className={v === o ? "on" : ""} aria-pressed={v === o} onClick={() => commit(q, v === o ? null : o)}>{o}</button>)}</div>
                  ) : q.field_type === "file" ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      <AttachmentList files={files.filter((f) => fileIds.includes(f.id))} empty="Nothing uploaded yet." />
                      <input ref={(el) => { inputs.current[q.id] = el; }} type="file" multiple hidden onChange={(e) => { upload(q, e.target.files); e.target.value = ""; }} />
                      <button type="button" className="btn sm" style={{ alignSelf: "flex-start" }} onClick={() => inputs.current[q.id]?.click()} disabled={busy === q.id}><Icon name="upload" />{busy === q.id ? "Uploading…" : `Upload ${term("file").singular}`}</button>
                    </div>
                  ) : q.field_type === "money" || q.field_type === "percent" ? (
                    <DiscNumber id={id} money={q.field_type === "money"} value={v} onCommit={(x) => x !== String(v ?? "") && commit(q, x)} />
                  ) : (
                    <input id={id} className="inp" style={{ maxWidth: q.field_type === "text" ? undefined : 260 }} defaultValue={(v as string) ?? ""}
                      type={q.field_type === "date" ? "date" : ["number", "money", "percent"].includes(q.field_type) ? "number" : "text"} step={q.field_type === "money" ? "0.01" : undefined}
                      placeholder={q.field_type === "money" ? "$" : q.field_type === "percent" ? "%" : undefined}
                      onBlur={(e) => e.target.value !== String(v ?? "") && commit(q, e.target.value)} />
                  )}
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}

/** Money / percent answer: "$1,240.00" or "12%" in the box; saves when you leave it. */
function DiscNumber({ id, money, value, onCommit }: { id: string; money: boolean; value: unknown; onCommit: (raw: string) => void }) {
  const [raw, setRaw] = useState(value == null ? "" : String(value));
  return <NumberField id={id} value={raw} onChange={setRaw} onBlur={() => onCommit(raw)} prefix={money ? "$" : undefined} suffix={money ? undefined : "%"} size={money ? "money" : "pct"} />;
}
