"use client";
import "./esign.css";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Drawer } from "@/components/ui/Drawer";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { AdoptSignature } from "./AdoptSignature";
import { fontFamily, type SavedSignature } from "@/lib/esignTypes";
import { DOC_TYPES, type DocFull, type DocLookups } from "@/lib/docs/types";
import { m2 } from "@/components/docs/format";
import type { Totals } from "@/lib/docs/pricing";

const longDate = (iso: string | null) => (iso ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "");
const splitEmails = (s: string) => s.split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean).map((email) => ({ email }));

/** Email a document from Microsoft 365, or send it for e-signature. */
export function SendDialog({ kind: initialKind, doc, totals, lookups, saved, canSign, onClose }: {
  kind: "sign" | "email"; doc: DocFull; totals: Totals; lookups: DocLookups; saved: SavedSignature | null; canSign: boolean; onClose: () => void;
}) {
  const router = useRouter(); const toast = useToast();
  const [kind, setKind] = useState<"sign" | "email">(canSign ? initialKind : "email");
  const contact = lookups.contacts.find((c) => c.id === doc.contact_id);
  const company = lookups.companies.find((c) => c.id === doc.company_id);
  const sg = doc.extras.signatures ?? {};
  const clientName = sg.client_name || (contact ? [contact.first_name, contact.last_name].filter(Boolean).join(" ") : "");
  const first = clientName.split(/\s+/)[0] || "there";
  const me = saved?.name?.split(/\s+/)[0] || "Nathan";
  const info = DOC_TYPES[doc.doc_type];
  const label = doc.title || `${info.label} ${doc.number ?? ""}`.trim();
  const defaults = (k: "sign" | "email") => k === "sign"
    ? { subject: `Please sign: ${label}`, message: `Hi ${first},\n\nPlease review and sign the attached ${label}. It only takes a couple of minutes.\n\nThank you,\n${me}` }
    : doc.doc_type === "invoice"
      ? { subject: `${info.label} ${doc.number} from Selah Consulting`, message: `Hi ${first},\n\nAttached is ${info.label.toLowerCase()} ${doc.number} for ${m2(totals.balanceDue)}${doc.due_date ? `, due ${longDate(doc.due_date)}` : ""}.\n\nThank you for your business,\n${me}` }
      : { subject: `${label} from Selah Consulting`, message: `Hi ${first},\n\nAttached is ${label}. Let me know if you have any questions.\n\nThank you,\n${me}` };
  const [subject, setSubject] = useState(defaults(kind).subject);
  const [message, setMessage] = useState(defaults(kind).message);
  type Rcpt = { name: string; email: string };
  const nameOf = (c: DocLookups["contacts"][number]) => [c.first_name, c.last_name].filter(Boolean).join(" ");
  const others = lookups.contacts.filter((c) => c.company_id === doc.company_id);
  const [to, setTo] = useState<Rcpt[]>(() => {
    const first: Rcpt[] = contact ? [{ name: nameOf(contact), email: contact.email ?? "" }] : [];
    if (company?.billing_email && !first.some((x) => x.email.toLowerCase() === company.billing_email!.toLowerCase())) first.push({ name: `${company.name} Billing`, email: company.billing_email });
    return first.length ? first : [{ name: "", email: "" }];
  });
  const setRow = (i: number, p: Partial<Rcpt>) => setTo((l) => l.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());
  const [cc, setCc] = useState("");
  type SignerIn = { name: string; title: string; email: string };
  const [signers, setSigners] = useState<SignerIn[]>([{ name: clientName, title: sg.client_title || contact?.job_title || "", email: contact?.email || "" }]);
  const [signOrder, setSignOrder] = useState<"sequential" | "parallel">("sequential");
  const setSignerAt = (i: number, p: Partial<SignerIn>) => setSigners((l) => l.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const moveSigner = (i: number, d: number) => setSigners((l) => { const j = i + d; if (j < 0 || j >= l.length) return l; const a = [...l]; [a[i], a[j]] = [a[j], a[i]]; return a; });
  const [order, setOrder] = useState<"first" | "after">("first");
  const [requireCode, setRequireCode] = useState(true);
  const [reminder, setReminder] = useState("3");
  const [expires, setExpires] = useState("14");
  const [mySig, setMySig] = useState<SavedSignature | null>(saved);
  const [adopting, setAdopting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ text: string; reconnect?: boolean } | null>(null);
  const switchKind = (k: "sign" | "email") => { setKind(k); const d = defaults(k); setSubject(d.subject); setMessage(d.message); };

  async function saveMySig(s: { name: string; type: "typed" | "drawn"; font?: string; image?: string }) {
    const r = await fetch("/api/me/signature", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: s.name, title: mySig?.title ?? "Founder", type: s.type, font: s.font, image: s.image }) }).then((x) => x.json()).catch(() => ({ ok: false, error: "Couldn't save." }));
    if (!r.ok) return toast(r.error, true);
    setMySig({ name: s.name, title: mySig?.title ?? "Founder", sig_type: s.type, sig_font: s.font ?? null, sig_image: s.image ?? null });
    setAdopting(false); toast("Signature Saved");
  }
  async function send() {
    setErr(null);
    if (kind === "sign" && order === "first" && !mySig) { setAdopting(true); return; }
    if (kind === "email") {
      const bad = to.filter((x) => x.email.trim() && !validEmail(x.email));
      if (bad.length) return setErr({ text: `Check this email address: ${bad[0].email}` });
      if (!to.some((x) => validEmail(x.email))) return setErr({ text: "Add at least one email address to send to." });
    } else {
      const bad = signers.find((x) => !x.name.trim() || !validEmail(x.email));
      if (bad) return setErr({ text: `Add a name and a valid email for every signer${bad.name ? ` (check ${bad.name})` : ""}.` });
      const emails = signers.map((x) => x.email.trim().toLowerCase());
      if (new Set(emails).size !== emails.length) return setErr({ text: "Each signer needs their own email address." });
    }
    setBusy(true);
    const body = kind === "sign"
      ? { docId: doc.id, kind, subject, message, signers, order: signOrder, selahMode: order, requireCode, reminderDays: reminder === "off" ? null : Number(reminder), expiresDays: Number(expires) }
      : { docId: doc.id, kind, subject, message, to: to.filter((x) => x.email.trim()).map((x) => ({ name: x.name.trim() || undefined, email: x.email.trim() })), cc: splitEmails(cc) };
    const r = await fetch("/api/docs/send", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((x) => x.json()).catch(() => ({ ok: false, error: "The portal didn't answer. Try again." }));
    setBusy(false);
    if (!r.ok) return setErr({ text: r.error, reconnect: r.needsReconnect });
    toast(kind === "sign" ? (signers.length === 1 ? `Sent To ${signers[0].name} For Signature` : `Sent To ${signers.length} Signers`) : "Email Sent");
    router.refresh(); onClose();
  }
  return (
    <Drawer title={kind === "sign" ? "Send For Signature" : `Email ${info.label}`} onClose={onClose} footer={<>
      <button className="btn ghost" onClick={onClose}>Cancel</button>
      <button className="btn primary" onClick={send} disabled={busy}><Icon name="mail" />{busy ? "Sending…" : kind === "sign" ? "Send For Signature" : "Send Email"}</button>
    </>}>
      <div className="form-grid" style={{ gridTemplateColumns: "1fr" }}>
        {canSign && <div className="yn" role="group" aria-label="What To Send">
          <button type="button" className={kind === "sign" ? "on" : ""} onClick={() => switchKind("sign")}>Ask For Signatures</button>
          <button type="button" className={kind === "email" ? "on" : ""} onClick={() => switchKind("email")}>Just Email It</button>
        </div>}
        {kind === "email" ? <>
          <fieldset className="sd-fs"><legend className="fl">Send To</legend>
            {to.map((r, i) => (
              <div key={i} className="sd-rcpt">
                <input className="inp" aria-label={`Recipient ${i + 1} Name`} placeholder="Name" value={r.name} onChange={(e) => setRow(i, { name: e.target.value })} />
                <input className={`inp ${r.email && !validEmail(r.email) ? "bad" : ""}`} type="email" aria-label={`Recipient ${i + 1} Email`} placeholder="name@company.com" value={r.email} onChange={(e) => setRow(i, { email: e.target.value })} />
                <button type="button" className="btn icon sm ghost" aria-label={`Remove Recipient ${i + 1}`} title="Remove" onClick={() => setTo((l) => (l.length > 1 ? l.filter((_, j) => j !== i) : [{ name: "", email: "" }]))}><Icon name="close" /></button>
              </div>
            ))}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="btn sm" onClick={() => setTo((l) => [...l, { name: "", email: "" }])}><Icon name="plus" />Add Recipient</button>
              {others.length > 0 && <select className="sel" style={{ width: "auto", maxWidth: "100%" }} aria-label="Add From Contacts" value="" onChange={(e) => { const c = others.find((x) => x.id === e.target.value); if (c) setTo((l) => [...l.filter((x) => x.name || x.email), { name: nameOf(c), email: c.email ?? "" }]); }}>
                <option value="">Add From Contacts…</option>
                {others.map((c) => <option key={c.id} value={c.id}>{nameOf(c)}{c.email ? ` · ${c.email}` : " · (no email on file)"}</option>)}
              </select>}
            </div>
          </fieldset>
          <div className="field-row"><label className="fl" htmlFor="sd-cc">Cc (Optional)</label><input id="sd-cc" className="inp" value={cc} onChange={(e) => setCc(e.target.value)} /></div>
        </> : <>
          <fieldset className="sd-fs"><legend className="fl">Client Signers</legend>
            {signers.map((x, i) => (
              <div key={i} className="sd-signer">
                <div className="sd-signer-h"><span className="sd-num">{signOrder === "sequential" && signers.length > 1 ? i + 1 : "•"}</span><b className="ell">{x.name || `Signer ${i + 1}`}</b>
                  {signers.length > 1 && signOrder === "sequential" && <>
                    <button type="button" className="btn icon sm ghost" aria-label="Move Signer Up" title="Move Up" disabled={i === 0} onClick={() => moveSigner(i, -1)}>↑</button>
                    <button type="button" className="btn icon sm ghost" aria-label="Move Signer Down" title="Move Down" disabled={i === signers.length - 1} onClick={() => moveSigner(i, 1)}>↓</button>
                  </>}
                  {signers.length > 1 && <button type="button" className="btn icon sm ghost" aria-label={`Remove ${x.name || `Signer ${i + 1}`}`} title="Remove" onClick={() => setSigners((l) => l.filter((_, j) => j !== i))}><Icon name="close" /></button>}
                </div>
                <div className="sd-signer-f">
                  <input className="inp" aria-label={`Signer ${i + 1} Name`} placeholder="Full name" value={x.name} onChange={(e) => setSignerAt(i, { name: e.target.value })} />
                  <input className="inp" aria-label={`Signer ${i + 1} Title`} placeholder="Title (e.g. Owner)" value={x.title} onChange={(e) => setSignerAt(i, { title: e.target.value })} />
                  <input className={`inp ${x.email && !validEmail(x.email) ? "bad" : ""}`} type="email" aria-label={`Signer ${i + 1} Email`} placeholder="name@company.com" value={x.email} onChange={(e) => setSignerAt(i, { email: e.target.value })} />
                </div>
              </div>
            ))}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="btn sm" disabled={signers.length >= 10} onClick={() => setSigners((l) => [...l, { name: "", title: "", email: "" }])}><Icon name="plus" />Add Signer</button>
              {others.length > 0 && <select className="sel" style={{ width: "auto", maxWidth: "100%" }} aria-label="Add Signer From Contacts" value="" onChange={(e) => { const c = others.find((y) => y.id === e.target.value); if (c) setSigners((l) => [...l.filter((y) => y.name || y.email), { name: nameOf(c), title: c.job_title ?? "", email: c.email ?? "" }]); }}>
                <option value="">Add From Contacts…</option>
                {others.map((c) => <option key={c.id} value={c.id}>{nameOf(c)}{c.email ? ` · ${c.email}` : " · (no email on file)"}</option>)}
              </select>}
            </div>
            {signers.length > 1 && <div className="yn" role="group" aria-label="Signing Order" style={{ alignSelf: "flex-start" }}>
              <button type="button" className={signOrder === "sequential" ? "on" : ""} onClick={() => setSignOrder("sequential")}>One After Another</button>
              <button type="button" className={signOrder === "parallel" ? "on" : ""} onClick={() => setSignOrder("parallel")}>All At Once</button>
            </div>}
            {signers.length > 1 && <p className="note" style={{ margin: 0 }}>{signOrder === "sequential" ? "Each person gets their email after the one above them signs." : "Everyone gets their email now and can sign in any order."}</p>}
          </fieldset>
          <fieldset className="sd-fs"><legend className="fl">Who Signs First</legend>
            <label className="check"><input type="radio" name="sd-order" checked={order === "first"} onChange={() => setOrder("first")} />I sign now, then the client{signers.length > 1 ? "s" : ""} (recommended: the document is complete the moment the last client signs)</label>
            <label className="check"><input type="radio" name="sd-order" checked={order === "after"} onChange={() => setOrder("after")} />The client{signers.length > 1 ? "s sign" : " signs"} first, then I get an email to sign</label>
          </fieldset>
          {order === "first" && <div className="sd-sig">
            <span className="fl" style={{ margin: 0 }}>My Signature</span>
            {mySig ? (mySig.sig_type === "drawn" && mySig.sig_image ? <img src={mySig.sig_image} alt="My signature" /> : <b style={{ fontFamily: fontFamily(mySig.sig_font) }}>{mySig.name}</b>) : <span className="note">Not set up yet</span>}
            <button type="button" className="btn sm" onClick={() => setAdopting(true)}>{mySig ? "Change" : "Set Up"}</button>
          </div>}
          <label className="check"><input type="checkbox" checked={requireCode} onChange={(e) => setRequireCode(e.target.checked)} /><span><b>Email each signer a 6-digit code</b> before they can sign (recommended)</span></label>
          <div className="form-grid">
            <div className="field-row"><label className="fl" htmlFor="sd-rem">Reminder</label><select id="sd-rem" className="sel" value={reminder} onChange={(e) => setReminder(e.target.value)}><option value="off">No Reminder</option><option value="2">After 2 Days</option><option value="3">After 3 Days</option><option value="5">After 5 Days</option><option value="7">After 7 Days</option></select></div>
            <div className="field-row"><label className="fl" htmlFor="sd-exp">Link Expires</label><select id="sd-exp" className="sel" value={expires} onChange={(e) => setExpires(e.target.value)}><option value="7">In 7 Days</option><option value="14">In 14 Days</option><option value="30">In 30 Days</option></select></div>
          </div>
        </>}
        <div className="field-row"><label className="fl" htmlFor="sd-sub">Subject</label><input id="sd-sub" className="inp" value={subject} onChange={(e) => setSubject(e.target.value)} /></div>
        <div className="field-row"><label className="fl" htmlFor="sd-msg">Message</label><textarea id="sd-msg" className="inp" rows={8} value={message} onChange={(e) => setMessage(e.target.value)} /></div>
        <div className="sd-summary"><span className="fl" style={{ margin: 0 }}>Sending To</span>
          <span>{kind === "sign" ? (signers.filter((x) => x.email).map((x, i) => `${signOrder === "sequential" && signers.length > 1 ? `${i + 1}. ` : ""}${x.name || "Signer"} <${x.email}>`).join(", ") || "No email yet") : (to.filter((x) => x.email).map((x) => (x.name ? `${x.name} <${x.email}>` : x.email)).join(", ") || "No email yet")}{kind === "email" && cc.trim() ? ` · Cc ${cc}` : ""}</span></div>
        <p className="note" style={{ margin: 0 }}><Icon name="doc" size={14} /> The PDF is attached automatically. Sends from your Microsoft 365 mailbox, so replies come to you.</p>
        {err && <div className="sd-err" role="alert">{err.text}{err.reconnect && <> <a href="/api/microsoft/connect">Reconnect Outlook</a></>}</div>}
      </div>
      {adopting && <AdoptSignature initialName={mySig?.name || "Nathan Watts"} title="Your Signature" action="Save Signature" legal={false} onCancel={() => setAdopting(false)}
        onAdopt={(s) => saveMySig(s.type === "typed" ? { name: s.name, type: "typed", font: s.font } : { name: s.name, type: "drawn", image: s.image })} />}
    </Drawer>
  );
}
