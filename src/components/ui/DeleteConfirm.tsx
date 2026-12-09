"use client";
import { useEffect, useState } from "react";
import { Modal } from "./Modal";
import { Help } from "./Help";
import { Icon } from "./Icon";
import { deleteInfo, protectedDelete, requestDeleteCode } from "@/lib/deleteActions";
import { confirmMatches, confirmWordFor, isCode, isReason, readyToDelete, tierHelp, type Tier } from "@/lib/deletePolicy";

type Result = { ok: boolean; error?: string };

/**
 * The one delete confirmation for a single record (DESIGN rule 20). It adapts to the protection tier:
 *  Tier 1 type DELETE · Tier 2 type the document number · Tier 3 number + emailed code + reason.
 * By default it deletes through protectedDelete (which re-checks the tier on the server). Pages whose records have
 * their own delete action pass `onConfirm` instead (those are always Tier 1).
 */
export function DeleteConfirm({ table, id, name, note, verb = "Delete", onConfirm, onClose, onDeleted }: {
  table: string; id: string;
  /** What is being deleted, shown in the dialog ("P-1007 · Proposal", "Ridgeline HVAC"). */
  name: string;
  /** One short line about what else happens (kept, unlinked, removed from storage…). */
  note?: React.ReactNode;
  verb?: "Delete" | "Remove";
  onConfirm?: () => Promise<Result>;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [tier, setTier] = useState<Tier | null>(table === "documents" && !onConfirm ? null : 1);
  const [number, setNumber] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [typed, setTyped] = useState(""), [code, setCode] = useState(""), [reason, setReason] = useState("");
  const [busy, setBusy] = useState<"" | "code" | "del">("");
  const [err, setErr] = useState(""), [sent, setSent] = useState("");
  const base = `del-${table}-${id}`;

  useEffect(() => {
    if (tier !== null) return;
    let live = true;
    deleteInfo(table, id).then((r) => {
      if (!live) return;
      if (!r.ok) { setErr(r.error); setTier(1); return; }
      setTier(r.tier); setNumber(r.number); setEmail(r.email);
    });
    return () => { live = false; };
  }, [table, id, tier]);

  const t: Tier = tier ?? 1;
  const word = confirmWordFor(t, number);
  const ok = tier !== null && readyToDelete(t, { typed, code, reason }, number);

  async function sendCode() {
    setBusy("code"); setErr("");
    const r = await requestDeleteCode();
    setBusy("");
    if (!r.ok) { setErr(r.error); return; }
    setSent(r.message ?? "Code sent.");
  }

  async function go() {
    if (!ok || busy) return;
    setBusy("del"); setErr("");
    const r = onConfirm ? await onConfirm() : await protectedDelete({ table, id, typed, code, reason });
    setBusy("");
    if (!r.ok) { setErr(r.error ?? "Could not delete."); return; }
    onDeleted();
  }

  const tierPill = t === 3 ? <span className="pill p-bad">Fully Signed</span> : t === 2 ? <span className="pill p-att">Sent Or Paid</span> : null;

  return (
    <Modal title={`${verb} ${name || "This"}?`} tone="danger" autoDraft={false} onClose={onClose} initialFocus={`#${base}-typed`} footer={<>
      <button type="button" className="btn" onClick={onClose}>Cancel</button>
      <button type="button" className="btn danger solid" onClick={go} disabled={!ok || !!busy} aria-describedby={`${base}-hint`}>
        <Icon name="trash" />{busy === "del" ? `${verb === "Delete" ? "Deleting" : "Removing"}…` : verb}
      </button>
    </>}>
      {tier === null ? <p className="note" role="status">Checking…</p> : <>
        <div className="bulk-warn del-warn" role="note">
          <b>This Can&apos;t Be Undone.</b>{tierPill}<Help label="Why This Is Asked">{tierHelp(t)}</Help>
          {note && <div className="del-note">{note}</div>}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); go(); }} className="form-grid del-form">
          <div className="field-row full">
            <label className="fl" htmlFor={`${base}-typed`}>Type {word} To Confirm</label>
            <input id={`${base}-typed`} className="inp" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCorrect="off"
              autoCapitalize="characters" spellCheck={false} placeholder={word} aria-invalid={typed.length > 0 && !confirmMatches(t, typed, number)} />
          </div>
          {t === 3 && <>
            <div className="field-row full">
              <label className="fl" htmlFor={`${base}-code`}>Code From Your Email</label>
              <div className="del-code">
                <input id={`${base}-code`} className="inp" value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, "").slice(0, 7))} inputMode="numeric"
                  autoComplete="one-time-code" placeholder="6 digits" aria-invalid={code.length > 0 && !isCode(code)} />
                <button type="button" className="btn" onClick={sendCode} disabled={!!busy}><Icon name="mail" />{busy === "code" ? "Sending…" : sent ? "Send Again" : "Email Me A Code"}</button>
              </div>
              {sent && <span className="note" role="status" style={{ marginTop: 4 }}>{sent}</span>}
              {!sent && email && <span className="note" style={{ marginTop: 4 }}>Goes to {email}.</span>}
            </div>
            <div className="field-row full">
              <label className="fl" htmlFor={`${base}-reason`}>Reason</label>
              <input id={`${base}-reason`} className="inp" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="Why it's being deleted"
                aria-invalid={reason.length > 0 && !isReason(reason)} />
            </div>
          </>}
          <button type="submit" hidden />
        </form>
        <span id={`${base}-hint`} className="note">{ok ? "Ready." : t === 3 ? "Fill in all three to turn on the button." : `Type ${word} to turn on the button.`}</span>
      </>}
      {err && <p className="err">{err}</p>}
    </Modal>
  );
}
