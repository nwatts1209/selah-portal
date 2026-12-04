"use client";
import { useState } from "react";
import { Help } from "@/components/ui/Help";
import { Picker } from "@/components/ui/Picker";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { Icon } from "@/components/ui/Icon";
import { ClientPreview } from "./QuestionBits";
import { EXACT_NUMBER_RULE, TYPE_BUTTONS, TYPE_INFO, hasChoices, isNumeric, isTyped, mustBeExactNumber, type FieldType } from "@/lib/questions";
import { addAudienceChoice, type QuestionInput } from "@/lib/questionActions";
import { useToast } from "@/components/ui/Toast";
import { term } from "@/lib/terms";

export type EditorValue = QuestionInput & { field_type: FieldType; options: string[] };

/** Who Answers: pick list (Owner, Office Manager, IT…) with "Add New" (saved to the pick list for next time). */
export function AudiencePicker({ id, value, choices, onChange }: { id: string; value: string | null; choices: string[]; onChange: (v: string) => void }) {
  const toast = useToast();
  const [extra, setExtra] = useState<string[]>([]);
  const all = [...new Set([...choices, ...extra, value ?? ""].filter(Boolean))];
  return (
    <Picker id={id} value={value || null} options={all.map((x) => ({ value: x, label: x }))} onChange={(x) => onChange(x ?? "")}
      placeholder="Search or type a new one…" emptyLabel="— Anyone —" createHint="Adds it to the Who Answers list"
      onCreate={async (l) => { const r = await addAudienceChoice(l); if (!r.ok) { toast(r.error, true); return null; } const nv = r.message ?? l; setExtra((p) => [...p, nv]); return nv; }} />
  );
}

/** The question fields (wording, answer type, unit/minimum, choices, help, who answers, saves-to, topic). Shared by the library and one-off questions. */
export function QuestionFields({ v, set, idBase, topics, saves, audiences, compact }: {
  v: EditorValue; set: (patch: Partial<EditorValue>) => void; idBase: string; topics: string[]; saves: string[];
  /** Who Answers choices (see audienceOptions). */
  audiences: string[];
  /** Hide Saves To / Topic (e.g. a quick one-off question). */
  compact?: boolean;
}) {
  const [extraTopics, setExtraTopics] = useState<string[]>([]);
  const [extraSaves, setExtraSaves] = useState<string[]>([]);
  const [opt, setOpt] = useState("");
  const t = v.field_type;
  const warn = t !== "number" && mustBeExactNumber({ prompt: v.prompt, unit: v.unit });
  const addOpt = () => { const o = opt.trim(); if (o && !v.options.includes(o)) set({ options: [...v.options, o] }); setOpt(""); };
  const pickType = (k: FieldType) => {
    const next = k === "textarea" && isTyped(t) ? t : k;
    set({ field_type: next, ...(hasChoices(next) && v.options.length < 2 ? { options: v.options.length ? v.options : ["Option 1", "Option 2"] } : {}) });
  };
  const opts = (list: string[]) => [...new Set(list.filter(Boolean))].sort().map((x) => ({ value: x, label: x }));
  return (
    <>
      <div className="field-row">
        <label className="fl" htmlFor={`${idBase}-q`}>Question</label>
        <textarea id={`${idBase}-q`} className="inp" style={{ minHeight: 64 }} value={v.prompt} maxLength={500} onChange={(e) => set({ prompt: e.target.value })} placeholder="Ask it the way you'd say it to the client" />
      </div>
      <div className="field-row">
        <span className="fl" id={`${idBase}-tl`}>Answer Type <Help label="About Answer Types">Lines, users, seats and licenses should always be Exact Number. Typed Answer is for anything else in their own words.</Help></span>
        <div className="ql-types" role="group" aria-labelledby={`${idBase}-tl`}>
          {TYPE_BUTTONS.map((k) => { const on = k === "textarea" ? isTyped(t) : t === k;
            return <button key={k} type="button" className={on ? "on" : ""} aria-pressed={on} onClick={() => pickType(k)}><i aria-hidden="true">{TYPE_INFO[k].icon}</i>{TYPE_INFO[k].label}</button>; })}
        </div>
        {isTyped(t) && <label className="check" style={{ minHeight: 32, marginTop: 6 }}><input type="checkbox" className="selbox" checked={t === "textarea"} onChange={(e) => set({ field_type: e.target.checked ? "textarea" : "text" })} />Long Answer (Several Lines)</label>}
        {warn && <p className="ql-warn" role="alert"><Icon name="bolt" size={15} />{EXACT_NUMBER_RULE}</p>}
      </div>
      {isNumeric(t) && <div className="form-grid">
        {t !== "percent" && <div className="field-row"><label className="fl" htmlFor={`${idBase}-u`}>Unit</label>
          <input id={`${idBase}-u`} className="inp" value={v.unit ?? ""} onChange={(e) => set({ unit: e.target.value })} placeholder={t === "money" ? "/ month" : "lines, users, locations…"} /></div>}
        <div className="field-row"><label className="fl" htmlFor={`${idBase}-m`}>Must Be At Least</label>
          <input id={`${idBase}-m`} className="inp" inputMode="numeric" value={v.min_value ?? ""} onChange={(e) => set({ min_value: e.target.value.replace(/[^\d.-]/g, "") })} placeholder="0" /></div>
      </div>}
      {hasChoices(t) && <div className="field-row">
        <label className="fl" htmlFor={`${idBase}-o`}>Choices</label>
        <div className="ql-opts">
          {v.options.map((o, i) => <span key={`${o}-${i}`} className="ql-opt" title={o}><span>{o}</span><button type="button" aria-label={`Remove ${o}`} onClick={() => set({ options: v.options.filter((_, j) => j !== i) })}>×</button></span>)}
          <input id={`${idBase}-o`} className="inp" value={opt} placeholder="+ Add Choice" onChange={(e) => setOpt(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addOpt(); } }} onBlur={addOpt} />
        </div>
      </div>}
      <div className="field-row">
        <label className="fl" htmlFor={`${idBase}-h`}>Help Text (The ⓘ)</label>
        <input id={`${idBase}-h`} className="inp" value={v.help ?? ""} onChange={(e) => set({ help: e.target.value })} placeholder="Why you're asking, in one sentence" />
      </div>
      <div className="form-grid">
        <div className="field-row">
          <label className="fl" htmlFor={`${idBase}-a`}>Who Answers <Help label="About Who Answers">The person at the client who usually knows this (Owner, Office Manager, IT…). Discovery can group {term("question").inSentencePlural} by it.</Help></label>
          <AudiencePicker id={`${idBase}-a`} value={v.audience ?? null} choices={audiences} onChange={(x) => set({ audience: x })} />
        </div>
        {!compact && <div className="field-row">
          <label className="fl" htmlFor={`${idBase}-s`}>Answer Saves To <Help label="About Saves To">Where the answer lands on the client&apos;s record, so you never type it twice. Use › between levels, e.g. Vendor › Verizon › Lines Billed.</Help></label>
          <Picker id={`${idBase}-s`} value={v.saves_to || null} options={opts([...saves, ...extraSaves, v.saves_to ?? ""])} onChange={(x) => set({ saves_to: x ?? "" })}
            placeholder="Search or type a new place…" emptyLabel="— Nowhere Yet —" onCreate={(l) => { setExtraSaves((p) => [...p, l]); return l; }} createHint="A new place on the client's record" />
        </div>}
        {!compact && <div className="field-row">
          <label className="fl" htmlFor={`${idBase}-t`}>Topic</label>
          <Picker id={`${idBase}-t`} value={v.section || null} options={opts([...topics, ...extraTopics, v.section ?? ""])} onChange={(x) => set({ section: x ?? "" })}
            placeholder="Search or type a new topic…" emptyLabel="General" onCreate={(l) => { setExtraTopics((p) => [...p, l]); return l; }} />
        </div>}
      </div>
    </>
  );
}

export const blankQuestion = (): EditorValue => ({ prompt: "", help: "", section: "General", field_type: "number", options: [], unit: "", min_value: "", saves_to: "", required: false, audience: "" });

/** Editor pane beside the Question Library table. */
export function QuestionEditor({ title, initial, services, chosen, topics, saves, audiences, onSave, onDuplicate, onDelete, onRestore, onClose, archived }: {
  title: string; initial: EditorValue; services: { id: string; name: string }[]; chosen: string[]; topics: string[]; saves: string[]; audiences: string[];
  onSave: (v: EditorValue, serviceIds: string[]) => Promise<boolean>; onDuplicate?: () => void; onDelete?: () => void; onRestore?: () => void; onClose: () => void; archived?: boolean;
}) {
  const [v, setV] = useState<EditorValue>(initial);
  const [svc, setSvc] = useState<string[]>(chosen);
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<EditorValue>) => setV((cur) => ({ ...cur, ...p }));
  const svcWord = term("catalogService");
  const menu = [
    ...(onDuplicate ? [{ label: "Duplicate", icon: <Icon name="copy" />, onSelect: onDuplicate }] : []),
    ...(onRestore ? [{ label: "Restore To Library", icon: <Icon name="refresh" />, onSelect: onRestore }] : []),
    ...(onDelete ? [{ label: "Delete", icon: <Icon name="trash" />, danger: true, onSelect: onDelete }] : []),
  ];
  async function save() { setBusy(true); await onSave(v, svc); setBusy(false); }
  return (
    <section className="card ql-pane" aria-label={title}>
      <div className="c-h"><span className="dot" /><h3 title={title}>{title}</h3>{archived && <span className="pill p-mute">Archived</span>}
        {menu.length > 0 && <ActionMenu items={menu} label="More Question Actions" />}
        <button type="button" className="kebab" onClick={onClose} aria-label="Close Editor" title="Close Editor"><Icon name="close" /></button></div>
      <QuestionFields v={v} set={set} idBase="qe" topics={topics} saves={saves} audiences={audiences} />
      {v.saves_to && <div className="ql-saves"><span className="ql-phase">DISCOVERY</span>Answers save to <b>{v.saves_to}</b> on the client&apos;s record.</div>}
      <div className="field-row">
        <span className="fl">Included Automatically In <Help label="About Starting Sets">New {term("engagement").inSentencePlural} for these {svcWord.inSentencePlural} start with this question. You can still change it for one client.</Help></span>
        {services.length ? <div className="ql-checks">
          {services.map((s) => <label key={s.id} title={s.name}><input type="checkbox" className="selbox" checked={svc.includes(s.id)} onChange={(e) => setSvc((cur) => e.target.checked ? [...cur, s.id] : cur.filter((x) => x !== s.id))} /><span>{s.name}</span></label>)}
        </div> : <p className="note" style={{ margin: 0 }}>No {svcWord.inSentencePlural} yet.</p>}
      </div>
      <ClientPreview q={v} />
      <div className="ql-acts"><button type="button" className="btn primary" onClick={save} disabled={busy || !v.prompt.trim()}><Icon name="check" />{busy ? "Saving…" : "Save"}</button></div>
    </section>
  );
}
