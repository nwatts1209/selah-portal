import { fontFamily, signerCode } from "@/lib/esignTypes";
import { verifyHost } from "@/lib/company";
import { SealMark } from "./DocTemplate";

export type CertSigner = {
  id?: string; party: "client" | "selah"; name: string; title: string | null; email: string | null; signed_at: string | null; viewed_at: string | null;
  verified_at: string | null; verified_by: string | null; consent_at: string | null; sig_type: string | null; sig_font: string | null;
  sig_text: string | null; sig_image: string | null; ip: string | null; user_agent: string | null; sent_at: string | null;
};
export type CertData = { code: string; number: string | null; title: string | null; company: string; snapshot_sha256: string; created_at: string; completed_at: string | null; signers: CertSigner[]; events: { at: string; action: string; detail: string | null }[] };

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit" }) + " ET" : "—");
/** Plain-language device: "Chrome on iPhone". */
export function deviceOf(ua: string | null) {
  if (!ua) return "—";
  const b = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "Unknown";
  return `${b} on ${os}`;
}

/** Last page of every signed PDF: who signed, how they were verified, when, from where, and the document fingerprint. */
export function Certificate({ c }: { c: CertData }) {
  return (
    <div className="dpaper cert-page">
      <div className="dp-band" />
      <div className="dp-in">
        <div className="cert-h">
          <div><div className="cert-eyebrow">Selah Consulting · Electronic Signature Record</div><h2>Certificate Of Completion</h2></div>
          <div className="cert-code">Envelope<b>{c.code}</b></div>
        </div>
        <table className="cert-tbl"><tbody>
          <tr><th>Document</th><td><b>{c.number}</b>{c.title ? ` · ${c.title}` : ""}{c.company ? ` · ${c.company}` : ""}</td></tr>
          <tr><th>Status</th><td>{c.completed_at ? <>Completed {when(c.completed_at)}</> : "In Progress"}</td></tr>
          <tr><th>Sent</th><td>{when(c.created_at)}</td></tr>
          <tr><th>Document Fingerprint (SHA-256)</th><td className="cert-hash">{c.snapshot_sha256}</td></tr>
        </tbody></table>
        <h3 className="cert-sub">Signers</h3>
        {c.signers.map((s, i) => (
          <div key={i} className="cert-signer">
            <div className="cert-mark">{s.signed_at && <SealMark size={40} />}{s.sig_type === "drawn" && s.sig_image ? <img src={s.sig_image} alt={`Signature of ${s.name}`} /> : s.signed_at ? <span style={{ fontFamily: fontFamily(s.sig_font) }}>{s.sig_text || s.name}</span> : <i>Not signed</i>}</div>
            <table className="cert-tbl"><tbody>
              <tr><th>Signer {i + 1}{s.id ? ` · ID ${signerCode(s.id)}` : ""}</th><td><b>{s.name}</b>{s.title ? `, ${s.title}` : ""} · {s.party === "selah" ? "Selah Consulting" : c.company || "Client"}</td></tr>
              <tr><th>Email</th><td>{s.email ?? "—"}</td></tr>
              <tr><th>Identity Check</th><td>{s.verified_by ? `${s.verified_by} · ${when(s.verified_at)}` : "—"}</td></tr>
              <tr><th>Agreed To Sign Electronically</th><td>{when(s.consent_at)}</td></tr>
              <tr><th>Signed</th><td>{when(s.signed_at)} · {s.sig_type === "drawn" ? "Drawn signature" : `Typed signature (${s.sig_font ?? "Allura"})`}</td></tr>
              <tr><th>IP Address · Device</th><td>{s.ip ?? "—"} · {deviceOf(s.user_agent)}</td></tr>
            </tbody></table>
          </div>
        ))}
        <h3 className="cert-sub">History</h3>
        <table className="cert-tbl cert-hist"><tbody>
          {c.events.map((e, i) => <tr key={i}><th>{when(e.at)}</th><td>{e.action}{e.detail ? ` · ${e.detail}` : ""}</td></tr>)}
        </tbody></table>
        <p className="cert-fine">Every signer agreed to use electronic records and signatures under the U.S. ESIGN Act and the Uniform Electronic Transactions Act. To confirm this PDF has not been changed since it was signed, upload it at <b>{verifyHost()}</b> or enter envelope <b>{c.code}</b>.</p>
      </div>
    </div>
  );
}
