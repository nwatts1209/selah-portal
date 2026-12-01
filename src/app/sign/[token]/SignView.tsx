"use client";
import "@/components/docs/docs.css";
import "@/components/esign/esign.css";
import "./sign.css";
import { useMemo, useState } from "react";
import { DocPreview } from "@/components/docs/DocPreview";
import { AdoptSignature } from "@/components/esign/AdoptSignature";
import { computeTotals } from "@/lib/docs/pricing";
import type { AdoptedSig, ESig, Snapshot } from "@/lib/esignTypes";

export type OpenResult = {
  error?: string; code?: string; status?: string; require_code?: boolean; expires_at?: string | null; completed_at?: string | null; snapshot?: Snapshot;
  me?: { id: string; party: "client" | "selah"; name: string; title: string | null; email: string; verified: boolean; signed: boolean; code_sent: boolean };
  signers?: (ESig & { id: string; status: string })[];
};
const ERR: Record<string, [string, string]> = {
  not_found: ["Link Not Valid", "This signing link isn't valid. It may have been replaced by a newer email. Check your inbox for the latest one, or reply to Selah Consulting."],
  cancelled: ["Request Cancelled", "Selah Consulting cancelled this signing request. Reply to their email if you have questions."],
  expired: ["Link Expired", "This signing link has expired. Reply to Selah Consulting's email and they'll send a new one."],
};

export function SignView({ token, data }: { token: string; data: OpenResult }) {
  const [verified, setVerified] = useState(!!data.me?.verified || !data.require_code);
  const [codeSent, setCodeSent] = useState(!!data.me?.code_sent);
  const [code, setCode] = useState("");
  const [consent, setConsent] = useState(false);
  const [mine, setMine] = useState<(AdoptedSig & { name: string }) | null>(null);
  const [adopting, setAdopting] = useState(false);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [done, setDone] = useState<null | { completed: boolean }>(data.me?.signed ? { completed: data.status === "Completed" } : null);

  const snap = data.snapshot;
  const totals = useMemo(() => (snap ? computeTotals(snap.doc) : null), [snap]);
  const esign: ESig[] = useMemo(() => (data.signers ?? []).map((s) => (s.id === data.me?.id && mine
    ? { ...s, signed_at: new Date().toISOString(), sig_type: mine.type, sig_font: mine.type === "typed" ? mine.font : null, sig_text: mine.name, sig_image: mine.type === "drawn" ? mine.image : null }
    : s)), [data.signers, data.me?.id, mine]);

  if (data.error || !snap || !data.me || !totals) {
    const [h, p] = ERR[data.error ?? "not_found"] ?? ERR.not_found;
    return <Shell><div className="sg-card sg-center"><h1>{h}</h1><p>{p}</p></div></Shell>;
  }
  const doc = snap.doc;
  const company = snap.lookups.companies[0];
  const label = [doc.number, doc.title].filter(Boolean).join(" · ");

  async function call(path: string, body: Record<string, unknown>) {
    const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, ...body }) });
    return (await r.json().catch(() => ({ ok: false, error: "Something went wrong. Please try again." }))) as { ok: boolean; error?: string; completed?: boolean };
  }
  async function sendCode() {
    setBusy("code"); setMsg(null);
    const r = await call("/api/sign/code", {});
    setBusy("");
    if (!r.ok) return setMsg({ text: r.error ?? "We couldn't send the code.", bad: true });
    setCodeSent(true); setMsg({ text: `Code sent to ${data.me!.email}. It expires in 10 minutes.` });
  }
  async function verify() {
    setBusy("verify"); setMsg(null);
    const r = await call("/api/sign/verify", { code });
    setBusy("");
    if (!r.ok) return setMsg({ text: r.error ?? "That code didn't work.", bad: true });
    setVerified(true); setMsg({ text: "Thanks. Your identity is confirmed." });
  }
  async function finish() {
    if (!mine) return;
    setBusy("sign"); setMsg(null);
    const r = await call("/api/sign/submit", { sig: { type: mine.type, font: mine.type === "typed" ? mine.font : undefined, text: mine.name, image: mine.type === "drawn" ? mine.image : undefined, consent } });
    setBusy("");
    if (!r.ok) return setMsg({ text: r.error ?? "Your signature didn't go through.", bad: true });
    setDone({ completed: !!r.completed }); window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const step = done ? 4 : !verified ? 2 : !mine ? 3 : 3;
  return (
    <Shell code={data.code} label={label} step={step}>
      {done ? (
        <div className="sg-done" role="status">
          <span className="sg-tick" aria-hidden="true">✓</span>
          <div><h1>{done.completed ? "Signed by everyone" : "Thank you, you've signed"}</h1>
            <p>{done.completed ? "We're emailing you the signed PDF with a Certificate of Completion. It can take a minute to arrive." : "We'll email you the fully signed copy as soon as everyone has signed."}</p></div>
        </div>
      ) : null}
      <div className="sg-grid">
        <div className="sg-paper"><DocPreview doc={{ ...doc, status: done?.completed ? "Signed" : doc.status }} totals={totals} org={snap.org} lookups={snap.lookups} status={done?.completed ? "Signed" : "Awaiting Signature"} sourceNumber={snap.sourceNumber} esign={esign} /></div>
        {!done && (
          <aside className="sg-side">
            <section className="sg-card">
              <h2>Hi {data.me.name.split(/\s+/)[0]},</h2>
              <p>{company?.name ? <><b>{company.name}</b> has been asked</> : "You've been asked"} to review and sign <b>{label}</b> from Selah Consulting.{data.expires_at ? ` This link works until ${new Date(data.expires_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}.` : ""}</p>
            </section>
            {data.require_code && (
              <section className={`sg-card ${verified ? "ok" : ""}`}>
                <h2><span className="sg-n">1</span>{verified ? "Identity Confirmed" : "Confirm It's You"}</h2>
                {verified ? <p>Confirmed for {data.me.email}.</p> : <>
                  <p>We&apos;ll email a 6-digit code to <b>{data.me.email}</b>.</p>
                  {!codeSent ? <button className="es-btn primary" onClick={sendCode} disabled={!!busy}>{busy === "code" ? "Sending…" : "Email Me A Code"}</button> : <>
                    <label className="sg-lbl" htmlFor="sg-code">Code From Your Email</label>
                    <input id="sg-code" className="es-inp sg-code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="123456" value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d]/g, "").slice(0, 6))} />
                    <div className="es-row"><button className="es-btn primary" onClick={verify} disabled={code.length !== 6 || !!busy}>{busy === "verify" ? "Checking…" : "Verify"}</button><button className="es-btn ghost" onClick={sendCode} disabled={!!busy}>Send A New Code</button></div>
                  </>}
                </>}
              </section>
            )}
            <section className={`sg-card ${!verified ? "dim" : ""}`}>
              <h2><span className="sg-n">{data.require_code ? 2 : 1}</span>Sign</h2>
              {mine
                ? <div className="sg-mine"><span>Your signature</span>{mine.type === "drawn" ? <img src={mine.image} alt="Your signature" /> : <b style={{ fontFamily: `'${mine.font}', cursive` }}>{mine.name}</b>}<button className="es-btn ghost" onClick={() => setAdopting(true)} disabled={!verified}>Change</button></div>
                : <button className="es-btn primary sg-wide" onClick={() => setAdopting(true)} disabled={!verified}>✎ Add My Signature</button>}
              <label className="sg-check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} disabled={!verified} /><span>I agree to use electronic records and signatures for this document, and that my electronic signature is the legal equivalent of my handwritten signature.</span></label>
              <button className="es-btn primary sg-wide" onClick={finish} disabled={!verified || !mine || !consent || !!busy}>{busy === "sign" ? "Signing…" : "Finish & Sign"}</button>
              <p className="es-note">You can ask Selah Consulting for a paper copy instead at any time.</p>
            </section>
            {msg && <p className={`sg-msg ${msg.bad ? "bad" : ""}`} role={msg.bad ? "alert" : "status"}>{msg.text}</p>}
          </aside>
        )}
      </div>
      {adopting && <AdoptSignature initialName={data.me.name} onCancel={() => setAdopting(false)} onAdopt={(s) => { setMine(s); setAdopting(false); }} />}
    </Shell>
  );
}

function Shell({ children, code, label, step }: { children: React.ReactNode; code?: string; label?: string; step?: number }) {
  return (
    <div className="sg">
      <header className="sg-top">
        <div className="sg-brand"><img src="/brand/lion-champagne.png" alt="" width={34} height={35} /><div><b>SELAH CONSULTING</b><small>{label ? `Secure signing · ${label}` : "Secure signing"}</small></div></div>
        {step && <ol className="sg-steps" aria-label="Progress">
          {["Review", "Verify", "Sign"].map((s, i) => <li key={s} className={step > i + 1 ? "done" : step === i + 1 ? "on" : ""}>{i + 1} {s}</li>)}
        </ol>}
      </header>
      <main className="sg-main">{children}</main>
      <footer className="sg-foot">{code ? <>Envelope {code} · </> : null}Electronic signatures by Selah Consulting · Chattanooga, TN · <a href="/verify">Verify a signed document</a></footer>
    </div>
  );
}
