"use client";
import { NumberField } from "@/components/ui/NumberField";
import { formatAs, formatPhone, displayUrl, type FormatKind } from "@/lib/format";
import "@/components/docs/docs.css";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { RichText, RichHtml } from "@/components/ui/RichText";
import { Drawer } from "@/components/ui/Drawer";
import { useToast } from "@/components/ui/Toast";
import { saveClause, saveOrgSettings } from "@/lib/docs/actions";
import { DeleteConfirm } from "@/components/ui/DeleteConfirm";
import { term } from "@/lib/terms";
import { LETTERHEADS, type Letterhead, type LibraryClause, type OrgSettings } from "@/lib/docs/types";
import { ContactFooter, LetterheadDocLine, LetterheadMinimalHead, LetterheadTop, letterheadOf } from "@/components/docs/DocTemplate";

const FIELDS: { k: keyof OrgSettings; label: string; type?: "number" | "money" | "pct" | "area" | "check"; full?: boolean; fmt?: FormatKind; g?: string; hint?: string }[] = [
  { k: "company_name", label: "Company Name", g: "Business" }, { k: "tagline", label: "Tagline", g: "Business" },
  { k: "about_text", label: "About The Company", type: "area", full: true, g: "Business", hint: "One short line works best. It is saved on the contact card when someone taps Save Contact on the website, and longer text pushes the Create New Contact button further down." },
  { k: "email", label: "Email", fmt: "email", g: "Contact" }, { k: "phone", label: "Phone", fmt: "phone", g: "Contact" },
  { k: "website", label: "Website", fmt: "url", g: "Contact" }, { k: "portal_url", label: "Client Portal Login", fmt: "url", g: "Contact", hint: "Also saved on the contact card as a second web address." }, { k: "system_email", label: "Automatic Emails Come From", fmt: "email", g: "Contact" },
  { k: "address1", label: "Street Address", g: "Address" }, { k: "address2", label: "Suite / Unit", g: "Address" },
  { k: "city", label: "City", fmt: "tidy", g: "Address" }, { k: "state", label: "State", fmt: "state", g: "Address" }, { k: "postal_code", label: "ZIP", fmt: "zip", g: "Address" },
  { k: "show_address_on_website", label: "Show Street Address On The Website", type: "check", full: true, g: "Address", hint: "Off: the website and contact card only show your city and state. Documents always show the full address." },
  { k: "contact_name", label: "Your Name", g: "People", hint: "On the website's Save Contact card." }, { k: "contact_title", label: "Your Title", g: "People" },
  { k: "signer_name", label: "Signer Name", g: "People", hint: "Who signs proposals and contracts." }, { k: "signer_title", label: "Signer Title", g: "People" },
  { k: "linkedin_url", label: "LinkedIn Company Page", fmt: "url", full: true, g: "Online Profiles" }, { k: "google_business_url", label: "Google Business Profile", fmt: "url", full: true, g: "Online Profiles" },
  { k: "facebook_url", label: "Facebook Page", fmt: "url", full: true, g: "Online Profiles" }, { k: "instagram_url", label: "Instagram", fmt: "url", full: true, g: "Online Profiles" },
  { k: "default_tax_rate", label: "Default Tax Rate", type: "pct" }, { k: "default_valid_days", label: "Proposals Valid For (Days)", type: "number" },
  { k: "remit_to", label: "Remit-To Text", type: "area", full: true }, { k: "pay_online_text", label: "Pay Online Instructions", type: "area", full: true },
  { k: "default_review_fee", label: "Bill Audit Review Fee Per Bill", type: "money" }, { k: "default_savings_share", label: "Bill Audit Savings Share", type: "pct" },
  { k: "default_share_months", label: "Savings Share Period (Months)", type: "number" }, { k: "default_upfront_discount", label: "Up-Front Payment Discount", type: "pct" },
  { k: "default_card_rate", label: "National Average Card Rate", type: "pct" },
  { k: "invoice_footer", label: "Invoice Footer", type: "area", full: true },
];

type ClauseDraft = Partial<LibraryClause> & { title: string; body: string; default_included: boolean; sort: number };

const GROUPS: { g: string; sub: string }[] = [
  { g: "Business", sub: "Shown on documents, emails and the website." },
  { g: "Contact", sub: "How people reach you. The website, letterhead and contact card all use these." },
  { g: "Address", sub: "Your business address." },
  { g: "People", sub: "Names shown on the contact card and on signed documents." },
  { g: "Online Profiles", sub: "Linked from the website and given to Google so it connects them to your business." },
];

/** Settings sections built from the old Document Settings page: Company Profile, Document Defaults, Clause Library. */
export function DocSettingsView({ org, library, terms, part }: { org: OrgSettings; library: LibraryClause[]; terms: string[]; part: "company" | "docs" | "clauses" }) {
  const [v, setV] = useState<OrgSettings>(org);
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState<ClauseDraft | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const router = useRouter(); const toast = useToast();

  async function save() {
    setBusy(true); const r = await saveOrgSettings(v as unknown as Record<string, unknown>); setBusy(false);
    if (!r.ok) return toast(r.error ?? "Could not save.", true);
    toast("Saved"); router.refresh();
  }
  async function saveC() {
    if (!edit) return;
    const r = await saveClause({ ...edit, id: edit.id ?? null, category: edit.category ?? null });
    if (!r.ok) return toast(r.error ?? "Could not save.", true);
    toast("Clause Saved"); setEdit(null); router.refresh();
  }
  function deletedC() { toast("Clause Deleted"); setEdit(null); setConfirmDel(false); router.refresh(); }

  const fields = FIELDS.filter((f) => (part === "company") === !!f.g);
  const dirty = JSON.stringify(v) !== JSON.stringify(org);
  const saveBtns = <div className="set-acts">
    <button className="btn" disabled={!dirty || busy} onClick={() => setV(org)}>Cancel</button>
    <button className="btn primary" onClick={save} disabled={!dirty || busy}>{busy ? "Saving…" : "Save"}</button></div>;
  const lh = letterheadOf({ settings: {} }, v);
  const preview = (
    <section className="card" style={{ "--c": "var(--sl-blue-soft)", alignSelf: "start" } as React.CSSProperties}>
      <div className="c-h"><span className="dot" /><h3>How It Looks</h3><span className="meta">{LETTERHEADS.find((l) => l.key === lh)?.label}</span></div>
      <div className={`dpaper lhs-${lh} lh-preview`}>
        <LetterheadTop style={lh} org={v} typeLabel="Invoice" number="INV-1001" status="Sent" />
        <div className="dp-in">
          {lh === "band" ? <LetterheadDocLine typeLabel="Invoice" number="INV-1001" status="Sent" /> : <LetterheadMinimalHead org={v} typeLabel="Invoice" number="INV-1001" status="Sent" />}
          <div className="lh-lines" aria-hidden="true"><i /><i /><i /></div>
        </div>
        {lh === "minimal" && <ContactFooter org={v} />}
      </div>
    </section>
  );
  const gridOf = (list: typeof fields) => (
    <div className="form-grid">
      {list.map((f) => f.type === "check" ? (
        <div key={f.k} className="field-row full">
          <label className="check" htmlFor={`org-${f.k}`}><input id={`org-${f.k}`} type="checkbox" checked={v[f.k] === true} onChange={(e) => setV({ ...v, [f.k]: e.target.checked })} /> {f.label}</label>
          {f.hint && <p className="note" style={{ margin: "4px 0 0" }}>{f.hint}</p>}
        </div>
      ) : (
        <div key={f.k} className={`field-row ${f.full ? "full" : ""}`}>
          <label className="fl" htmlFor={`org-${f.k}`}>{f.label}</label>
          {f.type === "money" || f.type === "pct"
            ? <NumberField id={`org-${f.k}`} value={v[f.k] as string | number | null} onChange={(x) => setV({ ...v, [f.k]: x === "" ? null : Number(x) })}
                prefix={f.type === "money" ? "$" : undefined} suffix={f.type === "pct" ? "%" : undefined} size={f.type === "money" ? "money" : "pct"} />
            : f.type === "area"
            ? <textarea id={`org-${f.k}`} className="inp" value={String(v[f.k] ?? "")} onChange={(e) => setV({ ...v, [f.k]: e.target.value })} />
            : <input id={`org-${f.k}`} className="inp" type={f.type ?? "text"} step="any" value={String(v[f.k] ?? "")} onChange={(e) => setV({ ...v, [f.k]: f.type === "number" ? Number(e.target.value) : e.target.value })}
                onBlur={(e) => { if (f.fmt) { const nv = formatAs(f.fmt, e.target.value); if (nv !== e.target.value) setV({ ...v, [f.k]: nv }); } }} />}
          {f.hint && <p className="note" style={{ margin: "4px 0 0" }}>{f.hint}</p>}
        </div>
      ))}
      {part === "docs" && (
        <div className="field-row">
          <label className="fl" htmlFor="org-lh">Default Letterhead</label>
          <select id="org-lh" className="sel" value={lh} onChange={(e) => setV({ ...v, default_letterhead: e.target.value as Letterhead })}>{LETTERHEADS.map((l) => <option key={l.key} value={l.key}>{l.label}</option>)}</select>
        </div>
      )}
      {part === "docs" && (
        <div className="field-row">
          <label className="fl" htmlFor="org-terms">Default Invoice Terms</label>
          <select id="org-terms" className="sel" value={v.default_terms ?? ""} onChange={(e) => setV({ ...v, default_terms: e.target.value })}>{terms.map((t) => <option key={t}>{t}</option>)}</select>
        </div>
      )}
    </div>
  );
  const fieldGrid = gridOf(fields);

  return (
    <>
      {part === "company" && <>
        <div className="set-h"><div><h2>Company Profile</h2><p>Every company detail in one place. Used on the letterhead, documents, emails, the client portal and the website (it updates the website when you save).</p></div>{saveBtns}</div>
        <div className="set-two">
          <div className="set-stack">
            {GROUPS.map(({ g, sub }) => (
              <section key={g} className="card"><div className="c-h"><span className="dot" /><h3>{g}</h3></div>
                <p className="note" style={{ margin: "-4px 0 12px" }}>{sub}</p>{gridOf(fields.filter((f) => f.g === g))}</section>
            ))}
          </div>
          {preview}
        </div>
      </>}
      {part === "docs" && <>
        <div className="set-h"><div><h2>Document Defaults</h2><p>Defaults for invoices, proposals, contracts and change orders made in Documents. Terms, units and payment methods are in Pick Lists.</p></div>{saveBtns}</div>
        <div className="set-two">
          <section className="card"><div className="c-h"><span className="dot" /><h3>Defaults</h3></div>{fieldGrid}</section>
          {preview}
        </div>
      </>}
      {part === "clauses" && <>
        <div className="set-h"><div><h2>Clause Library</h2><p>Reusable contract sections. New contracts start with every clause marked &quot;On By Default&quot;. Use <span className="mono">{"{{client}}"}</span> and <span className="mono">{"{{selah}}"}</span> for names.</p></div>
          <div className="set-acts"><button className="btn primary" onClick={() => setEdit({ title: "", body: "", category: "Legal", default_included: true, sort: (library.at(-1)?.sort ?? 0) + 10 })}><Icon name="plus" />New Clause</button></div></div>
        <section className="card size-xl">
          <div className="c-h"><span className="dot" /><h3>Clauses</h3><span className="meta">{library.length} Clauses</span></div>
          <div className="list">
            {library.map((c) => (
              <button key={c.id} className="li" onClick={() => setEdit({ ...c })}>
                <span className="mono" style={{ color: "var(--sl-faint)", width: 34 }}>{c.sort}</span>
                <span className="grow"><span className="t ell" style={{ display: "block" }}>{c.title}</span><span className="s">{c.category ?? "General"}</span></span>
                {c.default_included ? <span className="pill p-done">On By Default</span> : <span className="pill p-mute">Optional</span>}
              </button>
            ))}
          </div>
        </section>
      </>}
      {edit && (
        <Drawer title={edit.id ? "Edit Clause" : "New Clause"} onClose={() => { setEdit(null); setConfirmDel(false); }}
          footer={<>
            {edit.id && <button className="btn danger" onClick={() => setConfirmDel(true)}><Icon name="trash" />Delete</button>}
            <button className="btn ghost" onClick={() => setEdit(null)}>Cancel</button>
            <button className="btn primary" onClick={saveC}>Save Clause</button></>}>
          <div className="form-grid">
            <div className="field-row full"><label className="fl" htmlFor="cl-title">Title</label><input id="cl-title" className="inp" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></div>
            <div className="field-row"><label className="fl" htmlFor="cl-cat">Category</label><select id="cl-cat" className="sel" value={edit.category ?? ""} onChange={(e) => setEdit({ ...edit, category: e.target.value })}>{["Scope", "Fees", "Bill Audit", "Legal", "General"].map((x) => <option key={x}>{x}</option>)}</select></div>
            <div className="field-row"><label className="fl" htmlFor="cl-sort">Order</label><input id="cl-sort" className="inp" type="number" value={edit.sort} onChange={(e) => setEdit({ ...edit, sort: Number(e.target.value) || 0 })} /></div>
            <label className="check full"><input type="checkbox" checked={edit.default_included} onChange={(e) => setEdit({ ...edit, default_included: e.target.checked })} />On By Default In New Contracts</label>
            <div className="field-row full"><label className="fl" id="cl-body-label" htmlFor="cl-body">Clause Text</label><RichText id="cl-body" value={edit.body} onChange={(b) => setEdit({ ...edit, body: b })} minHeight={160} /></div>
          </div>
          {edit.body && <div className="sect"><h4>Preview</h4><div className="paper" style={{ padding: 14 }}><RichHtml className="dp-rich" html={edit.body} /></div></div>}
          {confirmDel && edit.id && <DeleteConfirm table="contract_clauses" id={edit.id} name={edit.title || "Clause"} note={`${term("document").plural} that already use it keep their copy.`}
            onClose={() => setConfirmDel(false)} onDeleted={deletedC} />}
        </Drawer>
      )}
    </>
  );
}
