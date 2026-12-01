"use client";
import "./esign.css";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";

export type SigRequest = {
  id: string; code: string; kind: "sign" | "email"; status: string; subject: string; created_at: string; completed_at: string | null;
  signed_pdf_path: string | null; expires_at: string | null; to_emails: string[];
  signature_signers: { id: string; party: "client" | "selah"; name: string; email: string | null; status: string; signed_at: string | null; sort: number }[];
  signature_events: { at: string; action: string; detail: string | null }[];
};
const short = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const PILL: Record<string, string> = { Sent: "p-att", Completed: "p-done", Cancelled: "p-mute", Expired: "p-bad", Signed: "p-done", Verified: "p-info", Viewed: "p-vio", Waiting: "p-mute" };

/** Signing progress and email history for one document (read-only view). */
export function SigningPanel({ requests }: { requests: SigRequest[] }) {
  const router = useRouter(); const toast = useToast();
  const [busy, setBusy] = useState("");
  const [open, setOpen] = useState<string | null>(requests[0]?.id ?? null);
  if (!requests.length) return null;
  async function act(id: string, action: string) {
    setBusy(`${id}:${action}`);
    const r = await fetch("/api/docs/request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, action }) }).then((x) => x.json()).catch(() => ({ ok: false, error: "The portal didn't answer." }));
    setBusy("");
    if (!r.ok) return toast(r.error, true);
    if (action === "download") { window.open(r.url, "_blank", "noopener"); return; }
    toast(action === "remind" ? "Reminder Sent" : action === "cancel" ? "Request Cancelled" : "Signed PDF Made And Emailed");
    router.refresh();
  }
  return (
    <section className="card" style={{ "--c": "var(--sl-lime)" } as React.CSSProperties}>
      <div className="c-h"><span className="dot" /><h3>Sent &amp; Signatures</h3><span className="meta">{requests.length}</span></div>
      {requests.map((r) => {
        const signers = [...r.signature_signers].sort((a, b) => a.sort - b.sort);
        const status = r.kind === "email" ? "Emailed" : r.status === "Sent" ? `${signers.filter((s) => s.signed_at).length} Of ${signers.length} Signed` : r.status;
        return (
          <div key={r.id} className="sp-req">
            <div className="sp-head">
              <b className="ell" title={r.subject}>{r.kind === "sign" ? "Signature Request" : "Email"}</b>
              <span className={`pill ${r.kind === "email" ? "p-info" : PILL[r.status] ?? "p-mute"}`}>{status}</span>
              <button className="linkbtn" onClick={() => setOpen(open === r.id ? null : r.id)}>{open === r.id ? "Hide" : "Details"}</button>
            </div>
            <div className="note" style={{ margin: 0 }}>{short(r.created_at)}{r.kind === "sign" ? ` · ${r.code}` : ` · To ${r.to_emails.join(", ")}`}</div>
            {open === r.id && <>
              {r.kind === "sign" && signers.map((s) => (
                <div key={s.id} className="sp-signer"><span className="ell">{s.sort + 1}. {s.name}{s.party === "selah" ? " (You)" : ""}</span><span className={`pill ${PILL[s.status] ?? "p-mute"}`}>{s.signed_at ? `Signed ${short(s.signed_at)}` : s.status}</span></div>
              ))}
              <ol className="sp-tl">{r.signature_events.slice(-8).map((e, i) => <li key={i}><span className="ell"><b>{e.action}</b>{e.detail ? ` · ${e.detail}` : ""}</span><time>{short(e.at)}</time></li>)}</ol>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {r.kind === "sign" && r.status === "Sent" && <>
                  <button className="btn sm" disabled={!!busy} onClick={() => act(r.id, "remind")}><Icon name="mail" />Send Reminder</button>
                  <button className="btn sm ghost danger" disabled={!!busy} onClick={() => { if (window.confirm("Cancel this request? The signing link will stop working.")) act(r.id, "cancel"); }}>Cancel Request</button>
                </>}
                {r.signed_pdf_path && <button className="btn sm" disabled={!!busy} onClick={() => act(r.id, "download")}><Icon name="download" />Signed PDF</button>}
                {r.kind === "sign" && r.status === "Completed" && !r.signed_pdf_path && <button className="btn sm" disabled={!!busy} onClick={() => act(r.id, "finish")}>{busy === `${r.id}:finish` ? "Working…" : "Make Signed PDF"}</button>}
              </div>
            </>}
          </div>
        );
      })}
    </section>
  );
}
