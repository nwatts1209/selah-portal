"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/ui/Modal";
import { Picker, type PickerOption } from "@/components/ui/Picker";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { monoOf } from "@/components/studio/Studio";
import { supabaseBrowser } from "@/lib/supabase/client";
import { suggestLinks, type CapCompany, type CapContact, type CapEngagement } from "@/lib/capture";
import { saveInkNote } from "@/lib/inkActions";
import type { InkStroke } from "@/lib/ink";
import { fmtDate, money } from "@/lib/types";
import { term } from "@/lib/terms";
import { InkPad } from "./InkPad";
import "./ink.css";

const EVENT = "selah:quick-capture";
export type CaptureStart = { companyId?: string | null; contactId?: string | null; engagementId?: string | null; kind?: "Note" | "Task" };
/** Opens Quick Capture from anywhere (Ink rail button, Home, a record page). */
export function openQuickCapture(start: CaptureStart = {}) { window.dispatchEvent(new CustomEvent(EVENT, { detail: start })); }

type Data = { contacts: CapContact[]; companies: CapCompany[]; engagements: CapEngagement[] };
type Key = "contactId" | "companyId" | "engagementId" | "due" | "amount";
/** undefined = use what the note says; null = turned off; a value = picked by hand. */
type Overrides = Partial<Record<Key, string | number | null>>;

/** Quick Capture (design/mockups/ipad/Capture.dc.html), mounted once in the admin frame. */
export function QuickCaptureHost() {
  const [start, setStart] = useState<CaptureStart | null>(null);
  useEffect(() => {
    const on = (e: Event) => setStart((e as CustomEvent<CaptureStart>).detail ?? {});
    window.addEventListener(EVENT, on); return () => window.removeEventListener(EVENT, on);
  }, []);
  return start ? <QuickCapture start={start} onClose={() => setStart(null)} /> : null;
}

function QuickCapture({ start, onClose }: { start: CaptureStart; onClose: () => void }) {
  const router = useRouter(); const toast = useToast();
  const co = term("company"), ct = term("contact"), eng = term("engagement");
  const [kind, setKind] = useState<"Note" | "Task">(start.kind ?? "Note");
  const [body, setBody] = useState("");
  const [strokes, setStrokes] = useState<InkStroke[]>([]);
  const [draw, setDraw] = useState(false);
  const [change, setChange] = useState(false);
  const [busy, setBusy] = useState(false);
  const [data, setData] = useState<Data>({ contacts: [], companies: [], engagements: [] });
  const [ov, setOv] = useState<Overrides>({
    ...(start.companyId ? { companyId: start.companyId } : {}), ...(start.contactId ? { contactId: start.contactId } : {}), ...(start.engagementId ? { engagementId: start.engagementId } : {}),
  });

  useEffect(() => {
    const sb = supabaseBrowser();
    Promise.all([
      sb.from("contacts").select("id, first_name, last_name, company_id"),
      sb.from("companies").select("id, name, dba, aliases, deleted_at"),
      sb.from("engagements").select("id, company_id, name, stage, updated_at, created_at"),
    ]).then(([a, b, c]) => setData({ contacts: (a.data ?? []) as CapContact[], companies: (b.data ?? []) as CapCompany[], engagements: (c.data ?? []) as CapEngagement[] }));
  }, []);

  const sug = useMemo(() => suggestLinks(body, data), [body, data]);
  const pick = <K extends Key>(k: K) => (ov[k] === undefined ? sug[k] : ov[k]) as K extends "amount" ? number | null : string | null;
  const companyId = pick("companyId"), contactId = pick("contactId"), engagementId = pick("engagementId"), due = pick("due"), amount = pick("amount");
  const coName = data.companies.find((c) => c.id === companyId)?.name;
  const engName = data.engagements.find((e) => e.id === engagementId)?.name;

  // Suggested links, tap to turn one off (or back on).
  const rows: { key: Key; name: string; kind: string; mono: string; c: string }[] = [];
  const found = (k: Key) => (ov[k] === null ? sug[k] : pick(k));
  const addRow = (key: Key, name: string | undefined, kindLabel: string, mono: string, c: string) => { if (name) rows.push({ key, name, kind: kindLabel, mono, c }); };
  const nameOf = { contactId: () => { const r = data.contacts.find((c) => c.id === found("contactId")); return r ? [r.first_name, r.last_name].filter(Boolean).join(" ") : undefined; },
    companyId: () => data.companies.find((c) => c.id === found("companyId"))?.name, engagementId: () => data.engagements.find((e) => e.id === found("engagementId"))?.name };
  const ctN = nameOf.contactId(), coN = nameOf.companyId(), enN = nameOf.engagementId();
  addRow("contactId", ctN, ct.singular, ctN ? monoOf(ctN) : "", "var(--sl-champagne)");
  addRow("companyId", coN, co.singular, coN ? monoOf(coN) : "", "var(--sl-lime)");
  addRow("engagementId", enN, eng.singular, enN ? monoOf(enN) : "", "var(--sl-yellow)");
  const dueV = found("due") as string | null, amtV = found("amount") as number | null;
  if (dueV) rows.push({ key: "due", name: new Date(dueV + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }), kind: "Due Date", mono: "D", c: "var(--sl-blue-soft)" });
  if (amtV) rows.push({ key: "amount", name: `${money(amtV)}${sug.per && ov.amount === undefined ? (sug.per === "mo" ? "/Mo" : "/Yr") : ""}`, kind: "Amount", mono: "$", c: "var(--sl-amber)" });
  const isOn = (k: Key) => ov[k] !== null;
  const toggle = (k: Key) => setOv((o) => ({ ...o, [k]: o[k] === null ? undefined : null }));
  const onCount = rows.filter((r) => isOn(r.key)).length;

  const coOpts: PickerOption[] = data.companies.filter((c) => !c.deleted_at).map((c) => ({ value: c.id, label: c.name, search: [c.dba, ...(c.aliases ?? [])].filter(Boolean).join(" ") }));
  const ctOpts: PickerOption[] = data.contacts.filter((c) => !companyId || c.company_id === companyId).map((c) => ({ value: c.id, label: [c.first_name, c.last_name].filter(Boolean).join(" "), sub: data.companies.find((x) => x.id === c.company_id)?.name }));
  const enOpts: PickerOption[] = data.engagements.filter((e) => (!companyId || e.company_id === companyId) && e.stage !== "Closed").map((e) => ({ value: e.id, label: e.name, sub: e.stage }));
  const taskNeedsEng = kind === "Task" && !engagementId;

  async function save() {
    setBusy(true);
    const r = await saveInkNote({ kind, body, strokes, companyId, contactId, engagementId, due, amount });
    setBusy(false);
    if (!r.ok) { toast(r.missing ? "Ink Notes need the database update first." : r.error); return; }
    toast(r.taskId ? `Saved · Added To ${engName ?? eng.singular} Tasks` : "Saved");
    onClose(); router.refresh();
  }

  return (
    <Modal title="Quick Capture" onClose={onClose} wide className="qc-modal" initialFocus=".qc-write" draftId="quick-capture"
      footer={<>
        <span className="spacer" />
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
        <button type="button" className="btn primary" disabled={busy || (!body.trim() && !strokes.length) || taskNeedsEng} title={taskNeedsEng ? `Pick ${eng.inSentence} to add the task to` : undefined} onClick={save}>
          <Icon name="check" />{busy ? "Saving…" : `Save${onCount ? ` · ${onCount} ${onCount === 1 ? "Link" : "Links"}` : ""}`}
        </button>
      </>}>
      <div className={`qc ${draw ? "drawing" : ""}`}>
        <div className="qc-kind">
          <div className="segbtns" role="group" aria-label="Capture As">
            {(["Note", "Task"] as const).map((k) => <button key={k} type="button" className={kind === k ? "on" : ""} aria-pressed={kind === k} onClick={() => setKind(k)}>{k}</button>)}
          </div>
          <span className="spacer" style={{ flex: 1 }} />
          <button type="button" className={`btn ${draw ? "primary" : ""}`} aria-pressed={draw} onClick={() => setDraw((d) => !d)}><Icon name="edit" />{draw ? "Hide Drawing" : "Add A Drawing"}</button>
        </div>
        <label className="sr-only" htmlFor="qc-write">Note</label>
        <textarea id="qc-write" className="qc-write" rows={5} value={body} onChange={(e) => setBody(e.target.value)}
          placeholder="Write with your Apple Pencil…" autoCapitalize="sentences" />
        {draw && <InkPad strokes={strokes} onChange={setStrokes} label="Note Drawing" height="clamp(240px, 40dvh, 640px)" />}

        <div className="qc-row"><span className="qc-h">Link To</span><span className="spacer" style={{ flex: 1 }} />
          <button type="button" className="btn ghost sm" aria-expanded={change} onClick={() => setChange((c) => !c)}>{change ? "Done" : "Change"}</button></div>
        {rows.length ? (
          <div className="qc-links">
            {rows.map((r) => (
              <button key={r.key} type="button" className={`qc-link ${isOn(r.key) ? "on" : ""}`} aria-pressed={isOn(r.key)} onClick={() => toggle(r.key)}
                title={isOn(r.key) ? "Tap To Turn Off" : "Tap To Turn On"}>
                <span className="mono" style={{ "--c": r.c } as React.CSSProperties}>{r.mono}</span>
                <span className="nm" title={r.name}>{r.name}</span><span className="kd">{r.kind}</span>
                <Icon name={isOn(r.key) ? "check" : "hide"} />
              </button>
            ))}
          </div>
        ) : <p className="note">Write a name, a {co.inSentence}, a day or a $ amount and it links itself.</p>}
        {change && (
          <div className="qc-pick">
            <label>{co.singular}<Picker id="qc-co" value={companyId} options={coOpts} onChange={(v) => setOv((o) => ({ ...o, companyId: v, engagementId: undefined, contactId: undefined }))} /></label>
            <label>{ct.singular}<Picker id="qc-ct" value={contactId} options={ctOpts} onChange={(v) => setOv((o) => ({ ...o, contactId: v }))} /></label>
            <label>{eng.singular}<Picker id="qc-en" value={engagementId} options={enOpts} onChange={(v) => setOv((o) => ({ ...o, engagementId: v }))} /></label>
            <label htmlFor="qc-due">Due Date<input id="qc-due" type="date" value={due ?? ""} onChange={(e) => setOv((o) => ({ ...o, due: e.target.value || null }))} /></label>
          </div>
        )}
        {taskNeedsEng && <p className="note">A task needs {eng.inSentence}. Tap Change to pick one{coName ? ` for ${coName}` : ""}.</p>}
        {due && kind === "Task" && engName && <p className="note">Adds a task to {engName}, due {fmtDate(due)}.</p>}
      </div>
    </Modal>
  );
}
