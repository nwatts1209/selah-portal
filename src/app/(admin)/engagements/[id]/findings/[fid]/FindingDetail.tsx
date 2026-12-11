"use client";
/**
 * Finding Detail (iPad Phase 3, design/mockups/ipad/Finding.dc.html). Every layout.
 * Tiles: the numbers, what we found, the math (from the saved calculation or comparison), proof files, who can see it
 * (and which payment opens it), priority, the client's decision, and private notes (never shown to clients).
 */
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Tiles, RearrangeButton, type TileDef } from "@/components/ui/Tiles";
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { RecordForm } from "@/components/ui/RecordForm";
import { useToast } from "@/components/ui/Toast";
import { AttachmentList } from "@/components/crm/AttachmentList";
import { Mono, monoOf } from "@/components/studio/Studio";
import { saveRecord } from "@/lib/actions";
import { FORMS } from "@/lib/forms";
import { ALL_OPEN, clampPayments, releaseLevel } from "@/lib/release";
import { stepOf } from "@/lib/report";
import type { MbDoc } from "@/lib/moneyBoard";
import { fmtDate, money, type Engagement, type FileRow, type Finding, type PickLists } from "@/lib/types";
import { term } from "@/lib/terms";
import "./finding.css";

export type FindingMath = null
  | { kind: "calc"; name: string; label: string | null; formula: string | null; summary: string; rows: { label: string; value: string; bold: boolean }[]; now: number | null; after: number | null; saved: string }
  | { kind: "compare"; title: string | null; options: { id: string; label: string; monthly: number | null; base: boolean; pick: boolean; chosen: boolean }[] };

type Decision = "waiting" | "approved" | "done" | "notnow";
const DECISIONS: { key: Decision; label: string; color: string }[] = [
  { key: "waiting", label: "Waiting On Client", color: "var(--sl-amber)" }, { key: "approved", label: "Approved · Do It", color: "var(--sl-lime)" },
  { key: "done", label: "Done · In Place", color: "var(--sl-blue-soft)" }, { key: "notnow", label: "Not Now", color: "var(--sl-muted)" },
];
const decisionOf = (f: Finding): Decision => f.status === "Implemented" ? "done" : f.status === "Declined" ? "notnow" : f.status === "Approved" || f.client_decision === "approved" ? "approved" : "waiting";
const PRIORITY: Finding["priority"][] = ["High", "Medium", "Low"];
const CONFIDENCE = ["High", "Medium", "Low"] as const;
const PRIO_COLOR: Record<string, string> = { High: "var(--sl-red)", Medium: "var(--sl-amber)", Low: "var(--sl-blue-soft)" };

export function FindingDetail({ finding: f, findings, engagement: e, companyName, files, invoice, math, pickLists, userName }: {
  finding: Finding; findings: Finding[]; engagement: Engagement; companyName: string; files: FileRow[]; invoice: MbDoc | null;
  math: FindingMath; pickLists: PickLists; userName: string;
}) {
  const router = useRouter(); const toast = useToast();
  const fnd = term("finding"), eng = term("engagement"), fl = term("file");
  const [editing, setEditing] = useState(false);
  const [edit, setEdit] = useState(false);
  const [pick, setPick] = useState(false);
  const [busy, setBusy] = useState(false);
  const live = f.confidence !== undefined; // the Finding Detail fields exist (migration applied)
  const idx = findings.findIndex((x) => x.id === f.id);
  const prev = findings[idx - 1], next = findings[idx + 1];
  const base = `/engagements/${e.id}`;
  const yearly = Number(f.annual_impact ?? 0), oneTime = Number(f.one_time_cost ?? 0);
  const payback = yearly > 0 && oneTime > 0 ? Math.ceil(oneTime / (yearly / 12)) : null;

  async function save(v: Record<string, unknown>, done?: string) {
    setBusy(true); const r = await saveRecord("findings", f.id, v); setBusy(false);
    if (!r.ok) { toast(r.error, true); return false; }
    if (done) toast(done); router.refresh(); return true;
  }
  function decide(d: Decision) {
    const now = new Date().toISOString();
    const v: Record<string, unknown> = d === "waiting" ? { status: "Recommended", client_decision: null, client_decided_at: null, client_decided_by: null }
      : d === "approved" ? { status: "Approved", client_decision: "approved", client_decided_at: f.client_decided_at ?? now, client_decided_by: f.client_decided_by ?? `Marked By ${userName}` }
      : d === "done" ? { status: "Implemented" } : { status: "Declined", client_decision: null };
    if (!live) { delete v.client_decision; delete v.client_decided_at; delete v.client_decided_by; }
    save(v, "Saved");
  }

  // ---- Who can see it
  const rule = e.release_rule ?? "now", payments = clampPayments(e.release_payments);
  const level = releaseLevel({ rule, payments, releasedAt: e.released_at, invoice });
  const step = stepOf(f, rule, payments);
  const open = level >= ALL_OPEN || step === 0 || step <= level;
  const unlock = rule === "now" ? "Right Away" : rule === "paid" ? `${term("invoice").singular} Paid In Full` : `Payment ${step}`;

  const numbers = (
    <div className="fd-nums">
      <div className="big"><small>Saves Them</small><b>{yearly ? money(yearly) : "—"}</b><span> / Year</span></div>
      <div><small>Monthly</small><b>{yearly ? money(yearly / 12) : "—"}</b></div>
      <div><small>Effort</small><b>{f.effort ?? "—"}</b></div>
      <div><small>One-Time Cost</small><b>{oneTime ? money(oneTime) : "None"}</b>{payback && <small>Pays Back In {payback} {payback === 1 ? "Month" : "Months"}</small>}</div>
      {live && <div className="conf"><small id="fd-conf">Confidence</small>
        <div className="segbtns" role="radiogroup" aria-labelledby="fd-conf">
          {CONFIDENCE.map((c) => <button key={c} type="button" role="radio" aria-checked={f.confidence === c} className={f.confidence === c ? "on" : ""} disabled={busy} onClick={() => save({ confidence: f.confidence === c ? null : c })}>{c}</button>)}
        </div></div>}
    </div>
  );

  const found = (
    <div className="fd-text">
      <div><small>What We Found</small><p>{f.description?.trim() || <span className="note">Not written yet.</span>}</p></div>
      <div><small>Recommendation</small><p>{f.recommendation?.trim() || <span className="note">Not written yet. The client sees this when it opens.</span>}</p></div>
    </div>
  );

  const mathBody = math?.kind === "calc" ? (
    <div className="fd-math">
      {math.now != null && math.after != null && <div className="vs">
        <div><small>They Pay Now</small><b>{money(math.now)}<span>/Mo</span></b></div>
        <span className="bar" aria-hidden><i style={{ width: "100%" }} /><i className="after" style={{ width: `${math.now > 0 ? Math.max(2, Math.round((math.after / math.now) * 100)) : 0}%` }} /></span>
        <div><small>After</small><b className="ok">{money(math.after)}<span>/Mo</span></b></div>
      </div>}
      <dl>{math.rows.slice(0, 8).map((r) => <div key={r.label} className={r.bold ? "b" : ""}><dt>{r.label}</dt><dd>{r.value}</dd></div>)}</dl>
      {math.formula && <p className="note">{math.formula}</p>}
      <Link className="btn" href={`${base}?tab=calculators`}><Icon name="calc" />Open {math.name}</Link>
    </div>
  ) : math?.kind === "compare" ? (
    <div className="fd-math">
      <dl>{math.options.map((o) => <div key={o.id} className={o.pick ? "b" : ""}><dt>{o.label}{o.base ? " · Current" : ""}{o.pick ? " · Recommended" : ""}{o.chosen ? " · Client Chose" : ""}</dt><dd>{o.monthly != null ? `${money(o.monthly)}/Mo` : "—"}</dd></div>)}</dl>
      <Link className="btn" href={`${base}?tab=calculators`}><Icon name="calc" />Open Comparison</Link>
    </div>
  ) : (
    <div className="fd-math">
      <p className="note">No calculation is linked to this {fnd.inSentence}. Figure it in Calculators and choose Save As {fnd.singular} to show the math here.</p>
      <Link className="btn" href={`${base}?tab=calculators`}><Icon name="calc" />Open Calculators</Link>
    </div>
  );

  const proofIds = f.proof_file_ids ?? [];
  const proofFiles = files.filter((x) => proofIds.includes(x.id));
  const proof = (
    <div className="fd-proof">
      <AttachmentList files={proofFiles} empty={`No proof yet. Attach the statements, contracts or screenshots behind this number.`} />
      <button type="button" className="btn" onClick={() => setPick(true)} disabled={!files.length}><Icon name="plus" />{files.length ? `Choose ${fl.plural}` : `Upload ${fl.plural} On The ${eng.singular} First`}</button>
    </div>
  );

  const who = (
    <div className="fd-who">
      <button type="button" className={`fd-vis ${f.client_visible ? "on" : ""}`} role="switch" aria-checked={f.client_visible} disabled={busy}
        onClick={() => save({ client_visible: !f.client_visible }, f.client_visible ? "Hidden From Client" : "Shown To Client")}>
        <Icon name={f.client_visible ? "eye" : "hide"} />
        <span className="t"><b>{f.client_visible ? "Client Sees This" : "Only You See This"}</b><small>{f.client_visible ? "Shows in their portal and report when it opens." : "Kept out of every client view."}</small></span>
        <span className={`switch ${f.client_visible ? "on" : ""}`} aria-hidden />
      </button>
      <div className="kv"><small>Report Section</small><span className="pill p-info">{f.category?.trim() || "Other"} {fnd.plural}</span></div>
      <div className="kv"><small>Opens With</small><span className={`pill ${open ? "p-done" : "p-att"}`}>{unlock}{rule !== "now" ? ` · ${open ? "Open" : "Locked"}` : ""}</span></div>
      {rule === "plan" && <div className="kv"><label htmlFor="fd-step">Payment That Opens It</label>
        <select id="fd-step" className="inp" value={Math.min(f.release_step ?? 1, payments)} disabled={busy} onChange={(ev) => save({ release_step: Number(ev.target.value) })}>
          {Array.from({ length: payments }, (_, i) => <option key={i} value={i + 1}>Payment {i + 1}</option>)}
        </select></div>}
      <Link className="note" href={`${base}?tab=findings`}>Change the Release Gate on the {eng.singular} ›</Link>
    </div>
  );

  const priority = (
    <div className="segbtns fd-prio" role="radiogroup" aria-label="Priority">
      {PRIORITY.map((p) => <button key={p} type="button" role="radio" aria-checked={f.priority === p} className={f.priority === p ? "on" : ""} style={{ "--c": PRIO_COLOR[p] } as React.CSSProperties} disabled={busy}
        onClick={() => f.priority !== p && save({ priority: p })}>{p}</button>)}
    </div>
  );

  const cur = decisionOf(f);
  const decision = (
    <div className="fd-dec" role="radiogroup" aria-label="Client Decision">
      {DECISIONS.map((d) => <button key={d.key} type="button" role="radio" aria-checked={cur === d.key} className={cur === d.key ? "on" : ""} style={{ "--c": d.color } as React.CSSProperties} disabled={busy}
        onClick={() => cur !== d.key && decide(d.key)}><i aria-hidden />{d.label}</button>)}
      {f.client_decided_at && <p className="note">{f.client_decision === "approved" ? "Approved" : "Decided"} {fmtDate(f.client_decided_at)}{f.client_decided_by ? ` · ${f.client_decided_by}` : ""}</p>}
      {cur === "notnow" && <p className="note">Not Now takes it out of the client&apos;s portal and report.</p>}
    </div>
  );

  const notes = live ? (
    <textarea className="inp fd-notes" aria-label="My Notes" rows={5} defaultValue={f.internal_note ?? ""} placeholder="Private notes: who to call, logins to ask for, what to double-check."
      onBlur={(ev) => { const v = ev.target.value.trim() || null; if (v !== (f.internal_note ?? null)) save({ internal_note: v }, "Notes Saved"); }} />
  ) : <p className="note">Available after the database update.</p>;

  const tiles: TileDef[] = [
    { id: "numbers", title: "The Numbers", w: 14, color: "var(--sl-lime)", body: numbers },
    { id: "who", title: "Who Can See It", w: 10, color: f.client_visible ? "var(--sl-lime)" : "var(--sl-amber)", body: who },
    { id: "found", title: "What We Found", w: 14, color: "var(--sl-champagne)", action: <button type="button" className="btn sm" onClick={() => setEdit(true)}><Icon name="edit" />Edit</button>, body: found },
    { id: "priority", title: "Priority", w: 10, color: PRIO_COLOR[f.priority] ?? "var(--sl-amber)", body: priority },
    { id: "math", title: "The Math", w: 14, color: "var(--sl-blue-soft)", meta: math?.kind === "calc" ? (math.label ?? math.name) : undefined, body: mathBody },
    { id: "decision", title: "Client Decision", w: 10, color: DECISIONS.find((d) => d.key === cur)?.color, body: decision },
    ...(live ? [{ id: "proof", title: "Proof", w: 14, color: "var(--sl-violet)", meta: `${proofFiles.length} ${proofFiles.length === 1 ? fl.singular : fl.plural}`, body: proof }] : []),
    { id: "notes", title: "My Notes", w: 10, color: "var(--sl-amber)", meta: "Internal", body: notes },
  ];

  return (
    <div className="fd">
      <header className="fd-top">
        <Link className="btn icon" href={`${base}?tab=findings`} aria-label={`Back To ${eng.singular}`}><span aria-hidden>‹</span></Link>
        <Mono text={monoOf(f.category?.trim() || f.title)} color={PRIO_COLOR[f.priority] ?? "var(--sl-yellow)"} size={46} />
        <div className="who"><div className="st-eb">{fnd.singular} {idx + 1} Of {findings.length} · {companyName} · {e.name}</div><h1>{f.title}</h1></div>
        <div className="acts">
          <span className="pager">
            {prev ? <Link className="btn icon" href={`${base}/findings/${prev.id}`} aria-label={`Previous ${fnd.singular}`} title={prev.title}><span aria-hidden>‹</span></Link> : <span className="btn icon" aria-hidden />}
            {next ? <Link className="btn icon" href={`${base}/findings/${next.id}`} aria-label={`Next ${fnd.singular}`} title={next.title}><span aria-hidden>›</span></Link> : <span className="btn icon" aria-hidden />}
          </span>
          <Link className="btn primary" href={`${base}/report?section=${encodeURIComponent(`cat:${f.category?.trim() || "Other"}`)}`}><Icon name="doc" />See In Report</Link>
        </div>
      </header>
      <div className="toolbar" style={{ justifyContent: "flex-end", marginBottom: 10 }}>{!editing && <RearrangeButton onClick={() => setEditing(true)} />}</div>
      <Tiles pageKey="finding-detail" tiles={tiles} editing={editing} setEditing={setEditing} className="mixboard" />

      {edit && <RecordForm table="findings" title={`Edit ${fnd.singular}`} fields={FORMS.findings} initial={f as unknown as Record<string, unknown>} ctx={{ pickLists }}
        fixed={{ engagement_id: e.id }} deletable afterSave={() => router.refresh()} onClose={() => setEdit(false)} />}
      {pick && <ProofPicker files={files} chosen={proofIds} onClose={() => setPick(false)} onSave={async (ids) => { if (await save({ proof_file_ids: ids }, "Proof Saved")) setPick(false); }} />}
    </div>
  );
}

function ProofPicker({ files, chosen, onClose, onSave }: { files: FileRow[]; chosen: string[]; onClose: () => void; onSave: (ids: string[]) => void }) {
  const [sel, setSel] = useState<string[]>(chosen);
  const fl = term("file");
  return (
    <Modal title={`Choose Proof ${fl.plural}`} onClose={onClose} autoDraft={false}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={() => onSave(sel)}>Save · {sel.length} Chosen</button></>}>
      <p className="note" style={{ marginTop: 0 }}>{fl.plural} on this {term("engagement").inSentence}. Choosing one doesn&apos;t share it with the client.</p>
      <div className="fd-pick" role="group" aria-label={`Proof ${fl.plural}`}>
        {files.map((x) => <label key={x.id} className="check"><input type="checkbox" className="selbox" checked={sel.includes(x.id)}
          onChange={(ev) => setSel(ev.target.checked ? [...sel, x.id] : sel.filter((s) => s !== x.id))} />
          <span className="ell" title={x.name}>{x.name}</span><small className="note">{x.file_role ?? fl.singular} · {fmtDate(x.created_at)}</small></label>)}
      </div>
    </Modal>
  );
}
