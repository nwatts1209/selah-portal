"use client";
import "@/components/esign/esign.css";
import "../sign/[token]/sign.css";
import { useState } from "react";
import { createClient } from "@supabase/supabase-js";

type Result = { found: boolean; matched?: "pdf" | "code"; code?: string; status?: string; completed_at?: string | null; number?: string; title?: string | null; signers?: { party: string; name: string; title: string | null; signed_at: string | null; verified_by: string | null }[] };
const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }) : "—");

/** Public: upload a signed PDF (or type its envelope code) to confirm it's genuine and unchanged. The file never leaves the browser; only its fingerprint is checked. */
export function VerifyView() {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const [fileName, setFileName] = useState("");
  async function look(args: { p_code?: string; p_pdf_sha256?: string }) {
    setBusy(true); setRes(null);
    const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
    const { data } = await sb.rpc("verify_lookup", args);
    setBusy(false); setRes((data as Result) ?? { found: false });
  }
  async function onFile(f: File | undefined) {
    if (!f) return;
    setFileName(f.name);
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", await f.arrayBuffer()))).map((b) => b.toString(16).padStart(2, "0")).join("");
    await look({ p_pdf_sha256: hash });
  }
  return (
    <div className="sg">
      <header className="sg-top"><div className="sg-brand"><img src="/brand/lion-champagne.png" alt="" width={34} height={35} /><div><b>SELAH CONSULTING</b><small>Verify a signed document</small></div></div></header>
      <main className="sg-main" style={{ maxWidth: 720 }}>
        <section className="sg-card">
          <h1>Verify A Signed Document</h1>
          <p>Upload a PDF signed through Selah Consulting to confirm it&apos;s genuine and hasn&apos;t been changed since it was signed. The file stays on your device; only its fingerprint is checked.</p>
          <label className="es-btn primary" style={{ alignSelf: "flex-start" }}>Choose Signed PDF<input type="file" accept="application/pdf" hidden onChange={(e) => onFile(e.target.files?.[0])} /></label>
          {fileName && <p className="es-note">Checking {fileName}…</p>}
          <form className="es-row" onSubmit={(e) => { e.preventDefault(); if (code.trim()) look({ p_code: code }); }}>
            <label htmlFor="vf-code" className="sg-lbl" style={{ width: "100%" }}>Or Enter The Envelope Code</label>
            <input id="vf-code" className="es-inp" style={{ maxWidth: 240 }} placeholder="SE-1A2B-3C4D" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
            <button className="es-btn" type="submit" disabled={busy || !code.trim()}>Look Up</button>
          </form>
        </section>
        {busy && <p className="es-note">Checking…</p>}
        {res && (res.found ? (
          <section className="sg-card ok" role="status">
            <h2>{res.matched === "pdf" ? "✓ Genuine and unchanged" : res.status === "Completed" ? "✓ Envelope found: fully signed" : `Envelope found: ${res.status}`}</h2>
            <p>{res.matched === "pdf" ? "This PDF exactly matches the signed copy on record." : "To confirm a specific PDF is unchanged, upload it above."}</p>
            <p><b>{[res.number, res.title].filter(Boolean).join(" · ")}</b> · Envelope {res.code}{res.completed_at ? ` · Completed ${when(res.completed_at)}` : ""}</p>
            <ul style={{ margin: 0, paddingLeft: 18, color: "var(--sl-muted)" }}>{(res.signers ?? []).map((s, i) => <li key={i}><b style={{ color: "var(--sl-text)" }}>{s.name}</b>{s.title ? `, ${s.title}` : ""}: {s.signed_at ? `signed ${when(s.signed_at)}` : "not signed"}{s.verified_by ? ` (${s.verified_by})` : ""}</li>)}</ul>
          </section>
        ) : (
          <section className="sg-card" role="alert" style={{ borderColor: "color-mix(in srgb,var(--sl-red) 45%,transparent)" }}>
            <h2>No match found</h2>
            <p>{fileName ? "This file doesn't match any signed document on record. It may have been changed after signing, or it's a different copy (for example, a printed and re-scanned one)." : "No signed envelope has that code. Check it on the Certificate of Completion (last page of the PDF)."}</p>
          </section>
        ))}
      </main>
      <footer className="sg-foot">Selah Consulting · Chattanooga, TN</footer>
    </div>
  );
}
