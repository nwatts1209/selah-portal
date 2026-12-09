"use client";
import { displayUrl, formatPhone } from "@/lib/format";
import "./docs.css";
import { RichHtml } from "@/components/ui/RichText";
import { contractImpact, contractSummary, milestoneAmounts, NO_SECTION, lineAmount, type Totals } from "@/lib/docs/pricing";
import { CO_REASONS, DOC_TYPES } from "@/lib/docs/types";
import { isLetterhead, type DocFull, type DocLookups, type Letterhead, type OrgSettings } from "@/lib/docs/types";
import { d, m2, pctFmt, qtyFmt } from "./format";
import { term, pluralOf } from "@/lib/terms";
import { fontFamily, sealTime, signerCode, type ESig } from "@/lib/esignTypes";
import { OPTIONAL_FIELDS, savingsFieldValues } from "@/lib/savings";
import { PayOptionsSection } from "./PayOptions";

const PAPER_PILL: Record<string, string> = { Paid: "good", Accepted: "good", Signed: "good", Approved: "good", Completed: "good", Active: "good",
  Overdue: "bad", Declined: "bad", Expired: "bad", Void: "bad", "Partially Paid": "att", "Pending Approval": "att", Sent: "att" };

export type TemplateProps = {
  doc: DocFull; totals: Totals; org: OrgSettings; lookups: DocLookups; status: string;
  sourceNumber?: string | null; onToggleOption?: (id: string) => void;
  /** E-signatures to draw on the signature lines (signed copies and the signing page). */
  esign?: ESig[];
};

/** Fills {{client}} / {{selah}} in clause text. */
export const fillTokens = (html: string, client: string, selah: string) => fillFields(html, { client: client || "Client", selah: selah || "Selah Consulting" });

/** Fills every {{field}} in template text. Unknown or empty fields become a blank line to write on. */
export function fillFields(html: string | null | undefined, values: Record<string, string>) {
  const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return (html ?? "").replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (_, k: string) => {
    const key = k.toLowerCase(), v = values[key]?.trim();
    return v ? esc(v) : OPTIONAL_FIELDS.has(key) ? "" : "__________";
  });
}
const longDate = (iso: string | null | undefined) => (iso ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "");

/** Values for fill-in fields, from the document's company, contact, engagement and dates. */
export function fieldValues(doc: DocFull, org: OrgSettings, lookups: DocLookups): Record<string, string> {
  const co = lookups.companies.find((c) => c.id === doc.company_id);
  const ct = lookups.contacts.find((c) => c.id === doc.contact_id);
  const eng = lookups.engagements.find((e) => e.id === doc.engagement_id);
  const loc = lookups.locations.find((l) => l.company_id === doc.company_id && l.is_primary) ?? lookups.locations.find((l) => l.company_id === doc.company_id);
  const locText = loc ? [loc.address1, loc.address2, [loc.city, [loc.state, loc.postal_code].filter(Boolean).join(" ")].filter(Boolean).join(", ")].filter(Boolean).join(", ") : "";
  const sg = doc.extras?.signatures ?? {};
  const today = new Date(); const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  return {
    client: co?.legal_name || co?.name || "", client_address: (doc.bill_to_address || locText).replace(/\n/g, ", "),
    client_signer: sg.client_name || (ct ? [ct.first_name, ct.last_name].filter(Boolean).join(" ") : ""), client_signer_title: sg.client_title || ct?.job_title || "",
    effective_date: longDate(doc.issue_date), today: longDate(iso), engagement: eng?.name ?? "",
    selah: org.company_name || "Selah Consulting", selah_signer: sg.selah_name || org.signer_name || "", selah_signer_title: sg.selah_title || org.signer_title || "",
    ...savingsFieldValues(lookups.savings?.find((x) => x.engagement_id === doc.engagement_id)),
  };
}

export function DocTemplate({ doc, totals: t, org, lookups, status, sourceNumber, onToggleOption, esign }: TemplateProps) {
  const info = DOC_TYPES[doc.doc_type];
  const tCo = term("company"), tEng = term("engagement"), tInv = term("invoice"), tPro = term("proposal"), tCtr = term("contract");
  const co = lookups.companies.find((c) => c.id === doc.company_id);
  const eng = lookups.engagements.find((e) => e.id === doc.engagement_id);
  const ct = lookups.contacts.find((c) => c.id === doc.contact_id);
  const ctName = ct ? [ct.first_name, ct.last_name].filter(Boolean).join(" ") : "";
  const x = doc.extras ?? {};
  const s = doc.settings ?? {};
  const showQur = s.show_qur !== false;
  const clientName = co?.legal_name || co?.name || "";
  const orgAddr = orgAddressLine(org);

  const meta: [string, string, boolean?][] =
    doc.doc_type === "invoice" ? [[`${tInv.singular} Date`, d(doc.issue_date)], ["Due Date", d(doc.due_date)], ["Terms", doc.terms || "—"], ["Amount Due", m2(t.balanceDue), true]]
    : doc.doc_type === "proposal" ? [[`${tPro.singular} Date`, d(doc.issue_date)], ["Valid Until", d(doc.valid_until)], ["Estimated Duration", x.duration || "—"], [`${tPro.singular} Total`, m2(t.total), true]]
    : doc.doc_type === "contract" ? [["Effective Date", d(doc.issue_date)], ["Term", x.term || "—"], ["Fee Type", x.fee_type || "—"], [`${tCtr.singular} Value`, m2(t.total), true]]
    : [["Issued", d(doc.issue_date)], ["Respond By", d(x.respond_by)], ["Schedule Impact", scheduleText(x.schedule_days)], ["Net Change", (t.total > 0 ? "+" : "") + m2(t.total), true]];

  const billTo = (
    <p><b>{co?.name || `Choose A ${tCo.singular}`}</b>{ctName ? `\nAttn: ${ctName}` : ""}{doc.bill_to_address ? `\n${doc.bill_to_address}` : ""}{ct?.email || co?.billing_email ? `\n${co?.billing_email || ct?.email}` : ""}</p>
  );
  const engBlock = <p><b>{eng ? eng.name : `${tCo.singular} Account`}</b>{eng?.type_name ? `\n${eng.type_name}` : eng ? "" : `\nBilled to the ${tCo.inSentence} account`}</p>;
  const selahBlock = <p><b>{org.company_name}</b>{`\n${org.signer_name || ""}${org.signer_title ? `, ${org.signer_title}` : ""}\n${orgAddr}`}</p>;
  const parties: [string, React.ReactNode][] =
    doc.doc_type === "invoice" ? [["Bill To", billTo], [eng ? tEng.singular : "Account", engBlock],
      ["Reference", <p key="r">{doc.client_po ? <>Client PO: <b>{doc.client_po}</b></> : "No Client PO"}{x.billing_period ? `\nBilling Period: ${x.billing_period}` : ""}{sourceNumber ? `\nRef: ${sourceNumber}` : ""}</p>]]
    : doc.doc_type === "proposal" ? [["Prepared For", billTo], ["Prepared By", selahBlock], [tEng.singular, engBlock]]
    : doc.doc_type === "contract" ? [["Client", billTo], ["Consultant", selahBlock], [tEng.singular, engBlock]]
    : [["Client", billTo], [tEng.singular, engBlock], ["Original Agreement", <p key="o"><b>{sourceNumber || `${tEng.singular} Agreement`}</b>{doc.client_po ? `\nClient PO: ${doc.client_po}` : ""}</p>]];

  const lh = letterheadOf(doc, org);
  return (
    <div className={`dpaper lhs-${lh}`}>
      <LetterheadTop style={lh} org={org} typeLabel={doc.doc_type === "document" ? "" : info.label} number={doc.number ?? "Draft — Number On Save"} status={status} />
      <div className="dp-in">
        {lh === "band" && <LetterheadDocLine typeLabel={doc.doc_type === "document" ? "" : info.label} number={doc.number ?? "Draft — Number On Save"} status={status} />}
        {lh === "minimal" && <LetterheadMinimalHead org={org} typeLabel={info.label} number={doc.number ?? "Draft — Number On Save"} status={status} />}
        {doc.doc_type === "document" ? <GeneralBody doc={doc} org={org} lookups={lookups} clientName={co?.name ?? ""} esign={esign} /> : <>
        {doc.title && <h2 className="dp-title">{doc.title}</h2>}
        <div className="dp-meta">{meta.map(([k, v, key]) => <div key={k} className={key ? "key" : ""}><span>{k}</span><b title={v}>{v}</b></div>)}</div>
        <div className="dp-parties">{parties.map(([k, v]) => <div key={k}><h4>{k}</h4>{v}</div>)}</div>
        </>}

        {doc.doc_type === "invoice" && <>
          {doc.summary && <section className="dp-sec"><h3>Services Provided</h3><RichHtml className="dp-rich" html={doc.summary} /></section>}
          <LineTable doc={doc} t={t} showQur={showQur} />
          <div className="dp-bottom">
            <div>
              {s.show_pay_box !== false && <div className="dp-box pay"><div className="dp-h">Pay Online</div><b>{m2(t.balanceDue)} Due {d(doc.due_date)}</b><div>{org.pay_online_text}</div></div>}
              {org.remit_to && <div className="dp-box"><div className="dp-h">Remit To</div>{org.remit_to}</div>}
            </div>
            <div>
              <div className="dp-totals">
                <div className="r"><span>Subtotal</span><span>{m2(t.subtotal)}</span></div>
                {t.discountTotal > 0 && <div className="r good"><span>Discounts &amp; Credits</span><span>−{m2(t.discountTotal)}</span></div>}
                {doc.tax_rate > 0 && <div className="r"><span>Tax ({pctFmt(doc.tax_rate)})</span><span>{m2(t.taxAmount)}</span></div>}
                <div className="grand"><span>{tInv.singular} Total</span><b>{m2(t.total)}</b></div>
                {t.retainageAmount > 0 && <div className="r"><span>Less Retainage ({pctFmt(doc.retainage_pct)})</span><span>−{m2(t.retainageAmount)}</span></div>}
                {t.amountPaid > 0 && <div className="r good"><span>Payments Received</span><span>−{m2(t.amountPaid)}</span></div>}
                <div className="due"><span>Balance Due</span><span>{m2(t.balanceDue)}</span></div>
              </div>
              {t.savings > 0 && <div className="dp-saved">You Saved {m2(t.savings)}</div>}
            </div>
          </div>
          {s.show_contract_summary && <ContractSummary doc={doc} t={t} />}
        </>}

        {doc.doc_type === "proposal" && <>
          {doc.summary && <section className="dp-sec"><h3>Overview</h3><RichHtml className="dp-rich" html={doc.summary} /></section>}
          <section className="dp-sec"><h3>Scope &amp; Deliverables</h3></section>
          <LineTable doc={doc} t={t} showQur={showQur} />
          {doc.options.length > 0 && <section className="dp-sec"><h3>Optional Add-Ons</h3>
            <div className="dp-opts">{doc.options.map((o) => {
              const inner = <><span className="bx">{o.included ? "✓" : ""}</span><span className="g"><b>{o.description || "Add-On"}</b>{o.detail && <small>{o.detail}</small>}</span><span className="a">+{m2(o.amount)}</span></>;
              return onToggleOption
                ? <button type="button" key={o.id} className={`dp-opt ${o.included ? "on" : "off"}`} onClick={() => onToggleOption(o.id)} title="Click To Include Or Remove">{inner}</button>
                : <div key={o.id} className={`dp-opt ${o.included ? "on" : "off"}`}>{inner}</div>;
            })}</div></section>}
          {((x.inclusions?.length ?? 0) > 0 || (x.exclusions?.length ?? 0) > 0) && <div className="dp-two">
            <div><div className="dp-h">Included</div><ul className="dp-check">{(x.inclusions ?? []).filter(Boolean).map((v, i) => <li key={i}>{v}</li>)}</ul></div>
            <div><div className="dp-h">Not Included</div><ul className="dp-check no">{(x.exclusions ?? []).filter(Boolean).map((v, i) => <li key={i}>{v}</li>)}</ul></div>
          </div>}
          <div className="dp-bottom"><div>{doc.notes && <><div className="dp-h">Notes</div><RichHtml className="dp-rich" html={doc.notes} /></>}</div>
            <div><div className="dp-totals">
              <div className="r"><span>Base Fee</span><span>{m2(t.subtotal)}</span></div>
              {t.discountTotal > 0 && <div className="r good"><span>Discounts &amp; Credits</span><span>−{m2(t.discountTotal)}</span></div>}
              {t.optionsTotal > 0 && <div className="r"><span>Selected Add-Ons</span><span>{m2(t.optionsTotal)}</span></div>}
              {doc.tax_rate > 0 && <div className="r"><span>Tax ({pctFmt(doc.tax_rate)})</span><span>{m2(t.taxAmount)}</span></div>}
              <div className="grand"><span>{tPro.singular} Total</span><b>{m2(t.total)}</b></div>
            </div>{t.savings > 0 && <div className="dp-saved">You Saved {m2(t.savings)}</div>}</div>
          </div>
          <Schedule doc={doc} total={t.total} />
          <PayOptionsSection doc={doc} />
          {s.as_agreement && doc.clauses.some((c) => c.included) && <section className="dp-sec"><h3>Terms Of Agreement</h3>
            <div className="dp-clauses">{doc.clauses.filter((c) => c.included).map((c) => (
              <div key={c.id} className="dp-clause"><h4>{c.title}</h4><RichHtml className="dp-rich" html={fillFields(c.body, { ...fieldValues(doc, org, lookups), client: clientName || "Client" })} /></div>
            ))}</div></section>}
          <Signatures esign={esign} doc={doc} org={org} clientName={co?.name ?? ""} lead={s.as_agreement ? `By signing, the client accepts this ${tPro.inSentence} and its terms of agreement, including the add-ons checked above.` : `By signing, the client accepts this ${tPro.inSentence}, including the add-ons checked above.`} />
        </>}

        {doc.doc_type === "contract" && <>
          {doc.summary && <section className="dp-sec"><h3>Recitals</h3><RichHtml className="dp-rich" html={doc.summary} /></section>}
          {doc.clauses.some((c) => c.included) && <section className="dp-sec"><h3>Terms Of Agreement</h3>
            <div className="dp-clauses">{doc.clauses.filter((c) => c.included).map((c) => (
              <div key={c.id} className="dp-clause"><h4>{c.title}</h4><RichHtml className="dp-rich" html={fillFields(c.body, { ...fieldValues(doc, org, lookups), client: clientName || "Client" })} /></div>
            ))}</div></section>}
          <section className="dp-sec"><h3>Fee Schedule</h3></section>
          <LineTable doc={doc} t={t} showQur={showQur} />
          <div className="dp-bottom"><div>{doc.notes && <><div className="dp-h">Notes</div><RichHtml className="dp-rich" html={doc.notes} /></>}</div>
            <div className="dp-totals">
              <div className="r"><span>Fees</span><span>{m2(t.subtotal)}</span></div>
              {t.discountTotal > 0 && <div className="r good"><span>Discounts &amp; Credits</span><span>−{m2(t.discountTotal)}</span></div>}
              {doc.tax_rate > 0 && <div className="r"><span>Tax ({pctFmt(doc.tax_rate)})</span><span>{m2(t.taxAmount)}</span></div>}
              <div className="grand"><span>{tCtr.singular} Value</span><b>{m2(t.total)}</b></div>
            </div>
          </div>
          <Schedule doc={doc} total={t.total} />
          <PayOptionsSection doc={doc} />
          <Signatures esign={esign} doc={doc} org={org} clientName={co?.name ?? ""} lead="Agreed and accepted by the parties below as of the Effective Date." />
        </>}

        {doc.doc_type === "change_order" && <>
          <section className="dp-sec"><h3>Reason For Change</h3>
            <div className="dp-tags">{CO_REASONS.map((r) => <span key={r} className={`dp-tag ${(x.reasons ?? []).includes(r) ? "on" : ""}`}>{r}</span>)}</div>
            {x.reason_text && <p style={{ margin: 0, whiteSpace: "pre-line" }}>{x.reason_text}</p>}
          </section>
          {doc.summary && <section className="dp-sec"><h3>Description Of Change</h3><RichHtml className="dp-rich" html={doc.summary} /></section>}
          <LineTable doc={doc} t={t} showQur={showQur} />
          <div className="dp-bottom"><div>
            <div className="dp-h">{tCtr.singular} Impact</div>
            <ImpactFlow doc={doc} t={t} />
          </div>
            <div className="dp-totals">
              <div className="r"><span>Additions</span><span>{m2(t.additions)}</span></div>
              <div className="r good"><span>Credits</span><span>−{m2(t.credits)}</span></div>
              {doc.tax_rate > 0 && <div className="r"><span>Tax ({pctFmt(doc.tax_rate)})</span><span>{m2(t.taxAmount)}</span></div>}
              <div className="grand"><span>Net Change</span><b>{(t.total > 0 ? "+" : "") + m2(t.total)}</b></div>
            </div>
          </div>
          <div className="dp-two">
            <div className="dp-box"><div className="dp-h">Schedule Impact</div><b>{scheduleText(x.schedule_days)}</b>{x.schedule_text && <div>{x.schedule_text}</div>}</div>
            <div className="dp-box"><div className="dp-h">Billing Impact</div>{x.billing_impact || `The net change will be added to the next ${tInv.inSentence}.`}</div>
          </div>
          {doc.notes && <section className="dp-sec"><h3>Terms</h3><RichHtml className="dp-rich" html={doc.notes} /></section>}
          <Signatures esign={esign} doc={doc} org={org} clientName={co?.name ?? ""} lead="All other terms of the original agreement stay the same. Work on this change begins once both parties sign." />
        </>}

        {doc.doc_type === "invoice" && doc.notes && <section className="dp-sec"><h3>Notes</h3><RichHtml className="dp-rich" html={doc.notes} /></section>}
        <footer className="dp-foot">
          <span>{doc.doc_type === "invoice" && org.invoice_footer ? org.invoice_footer : `${org.company_name} · ${displayUrl(org.website) || ""}`}</span>
          <span className="pgno" style={{ whiteSpace: "nowrap" }}>{doc.number ?? "Draft"} · Page 1</span>
        </footer>
      </div>
      {lh === "minimal" && <ContactFooter org={org} />}
    </div>
  );
}

/** Which letterhead a document uses: its own choice, else the company default, else the navy band. */
export function letterheadOf(doc: { settings?: { letterhead?: Letterhead } | null }, org: OrgSettings): Letterhead {
  const own = doc.settings?.letterhead;
  if (isLetterhead(own)) return own;
  return isLetterhead(org.default_letterhead) ? org.default_letterhead : "band";
}
export const orgAddressLine = (org: OrgSettings) => [org.address1, [org.city, [org.state, org.postal_code].filter(Boolean).join(" ")].filter(Boolean).join(", ")].filter(Boolean).join(", ");
/** Contact pieces, in letterhead order. */
export const orgContact = (org: OrgSettings) => [displayUrl(org.website), org.email, org.phone ? formatPhone(org.phone) : null, orgAddressLine(org)].filter(Boolean) as string[];

type HeadProps = { org: OrgSettings; typeLabel: string; number: string; status: string };
/** Full-width piece above the page padding: the navy band, or the faint lion watermark for the minimal style. */
export function LetterheadTop({ style, org }: HeadProps & { style: Letterhead }) {
  if (style === "minimal") return <img className="lh-wm" src="/brand/lion-bronze.png" alt="" aria-hidden="true" />;
  const [web, email, phone, addr] = [displayUrl(org.website), org.email, org.phone ? formatPhone(org.phone) : "", orgAddressLine(org)];
  return (
    <header className="lh-band">
      <div className="lh-brand">
        <img className="lh-lion" src="/brand/lion-champagne.png" alt={org.company_name} />
        <div><b>{org.company_name}</b>{org.tagline && <i>{org.tagline}</i>}</div>
      </div>
      <div className="lh-ct">{web && <b>{web}</b>}{email && <span>{email}</span>}{phone && <span>{phone}</span>}{addr && <span>{addr}</span>}</div>
    </header>
  );
}
/** Navy band style: document type large on the left, number and status on the right. */
export function LetterheadDocLine({ typeLabel, number, status }: Omit<HeadProps, "org">) {
  return (
    <div className="lh-dm">
      <div className="ty">{typeLabel}</div>
      <div className="no">{number}<br /><span className={`dp-pill ${PAPER_PILL[status] ?? ""}`}>{status}</span></div>
    </div>
  );
}
/** Minimal style: lion, name and tagline; document type and number behind a gold bar. */
export function LetterheadMinimalHead({ org, typeLabel, number, status }: HeadProps) {
  return (
    <header className="lh-min">
      <img className="lh-lion" src="/brand/lion-bronze.png" alt={org.company_name} />
      <div className="lh-name"><b>{org.company_name}</b>{org.tagline && <i>{org.tagline}</i>}</div>
      <div className="lh-doc"><span className="ty">{typeLabel}</span><b className="no">{number}</b><span className={`dp-pill ${PAPER_PILL[status] ?? ""}`}>{status}</span></div>
    </header>
  );
}
/** Minimal style: contact details along the bottom (on every page when printed). */
export function ContactFooter({ org }: { org: OrgSettings }) {
  return <div className="lh-cfoot">{orgContact(org).map((c) => <span key={c}>{c}</span>)}</div>;
}

/** Letterhead body for general documents (letters, NDAs, memos): title, body, numbered sections, optional signatures. */
function GeneralBody({ doc, org, lookups, clientName, esign }: { doc: DocFull; org: OrgSettings; lookups: DocLookups; clientName: string; esign?: ESig[] }) {
  const v = fieldValues(doc, org, lookups);
  const shown = doc.clauses.filter((c) => c.included);
  return (
    <div className="dp-general">
      {doc.title && <h2 className="dp-gtitle">{doc.title}</h2>}
      {doc.summary && <RichHtml className="dp-rich dp-gbody" html={fillFields(doc.summary, v)} />}
      {shown.length > 0 && <div className="dp-clauses">{shown.map((c) => (
        <div key={c.id} className="dp-clause"><h4>{c.title}</h4><RichHtml className="dp-rich" html={fillFields(c.body, v)} /></div>
      ))}</div>}
      {doc.settings?.show_signatures && <Signatures esign={esign} doc={doc} org={org} clientName={clientName || v.client} lead="Agreed and accepted by the parties below." />}
    </div>
  );
}

const scheduleText = (days: number | undefined) => !days ? "No Change" : `${days > 0 ? "+" : "−"}${Math.abs(days)} ${Math.abs(days) === 1 ? "Day" : "Days"}`;

function LineTable({ doc, t, showQur }: { doc: DocFull; t: Totals; showQur: boolean }) {
  const cols = showQur ? 5 : 2;
  const sectionIds = new Set(doc.sections.map((s) => s.id));
  const groups = [...doc.sections.map((s) => ({ id: s.id, title: s.title })), ...(doc.lines.some((l) => !l.section_id || !sectionIds.has(l.section_id)) ? [{ id: NO_SECTION, title: "Other" }] : [])];
  const docDiscounts = t.discountLines.filter((x) => !sectionIds.has(x.scope));
  if (!doc.lines.length && !docDiscounts.length) return null;
  return (
    <table className="dp-tbl">
      <colgroup><col />{showQur && <><col style={{ width: 60 }} /><col style={{ width: 70 }} /><col style={{ width: 90 }} /></>}<col style={{ width: 100 }} /></colgroup>
      <thead><tr><th>Description</th>{showQur && <><th className="n">Qty</th><th>Unit</th><th className="n">Rate</th></>}<th className="n">Amount</th></tr></thead>
      <tbody>
        {groups.map((g) => {
          const lines = doc.lines.filter((l) => (g.id === NO_SECTION ? !l.section_id || !sectionIds.has(l.section_id) : l.section_id === g.id));
          const ds = t.discountLines.filter((x) => x.scope === g.id);
          if (!lines.length && !ds.length) return null;
          return [
            groups.length > 1 || g.title ? <tr key={g.id} className="sh"><td colSpan={cols - 1}>{g.title || "Services"}</td><td className="n">{m2(t.sectionTotals[g.id] ?? 0)}</td></tr> : null,
            ...lines.map((l) => {
              const a = lineAmount(l);
              return (
                <tr key={l.id} className={a < 0 ? "credit" : ""}>
                  <td><b>{l.description || "Item"}</b>{a < 0 && " (Credit)"}{l.is_reimbursable && " (Reimbursable)"}{l.code && <span className="code">{l.code}</span>}{l.detail && <small>{l.detail}</small>}</td>
                  {showQur && <><td className="n">{qtyFmt(l.qty)}</td><td>{l.unit}</td><td className="n">{m2(l.rate)}</td></>}
                  <td className="n">{m2(a)}</td>
                </tr>
              );
            }),
            ...ds.map((x) => <tr key={x.id} className="disc"><td colSpan={cols - 1}>{x.label}{x.kind === "percent" ? ` (${pctFmt(x.value)})` : ""}</td><td className="n">−{m2(x.amount)}</td></tr>),
          ];
        })}
        {docDiscounts.length > 0 && [
          <tr key="dh" className="sh"><td colSpan={cols - 1}>Discounts &amp; Credits</td><td className="n">−{m2(docDiscounts.reduce((a, b) => a + b.amount, 0))}</td></tr>,
          ...docDiscounts.map((x) => <tr key={x.id} className="disc"><td colSpan={cols - 1}>{x.label}{x.kind === "percent" ? ` (${pctFmt(x.value)})` : ""}</td><td className="n">−{m2(x.amount)}</td></tr>),
        ]}
      </tbody>
    </table>
  );
}

function ContractSummary({ doc, t }: { doc: DocFull; t: Totals }) {
  const c = contractSummary(doc.extras.contract, t.total);
  const ctr = term("contract").singular;
  return (
    <div className="dp-box">
      <div className="dp-h">{ctr} Summary</div>
      <div className="dp-cs">
        <div><span>Original {ctr}</span><b>{m2(c.original)}</b></div>
        <div><span>Approved {term("changeOrder").plural}</span><b>{m2(c.approvedCos)}</b></div>
        <div><span>Revised {ctr}</span><b>{m2(c.revised)}</b></div>
        <div><span>Remaining After This</span><b>{m2(c.remaining)}</b></div>
      </div>
      <div className="dp-prog" aria-label={`${c.pctBilled}% billed`}><i className="prev" style={{ width: `${c.prevPct}%` }} /><i className="this" style={{ width: `${c.thisPct}%` }} /></div>
      <div className="dp-legend">
        <span><i style={{ background: "var(--sl-doc-navy)" }} />Previously Billed {m2(c.previouslyBilled)}</span>
        <span><i style={{ background: "var(--sl-doc-yellow)" }} />This {term("invoice").singular} {m2(c.thisInvoice)}</span>
        <span><b>{pctFmt(c.pctBilled)} Billed</b></span>
      </div>
    </div>
  );
}

function ImpactFlow({ doc, t }: { doc: DocFull; t: Totals }) {
  const c = contractImpact(doc.extras.contract, t.total);
  return (
    <div className="dp-flow">
      <div><span>Original</span><b>{m2(c.original)}</b></div><em>+</em>
      <div><span>Prior {pluralOf(term("changeOrder").short)}</span><b>{m2(c.prior)}</b></div><em>+</em>
      <div><span>This {term("changeOrder").short}</span><b className={c.change < 0 ? "dp-good" : ""}>{m2(c.change)}</b></div><em>=</em>
      <div className="key"><span>New Total</span><b>{m2(c.newTotal)}</b></div>
    </div>
  );
}

function Schedule({ doc, total }: { doc: DocFull; total: number }) {
  const sch = doc.extras.schedule ?? [];
  if (!sch.length) return null;
  const m = milestoneAmounts(sch, total);
  return (
    <section className="dp-sec"><h3>Payment Schedule</h3>
      <div className="dp-miles">{m.rows.map((r) => <div key={r.id} className="dp-mile"><span>{r.label || "Milestone"} · {pctFmt(r.pct)}</span><b>{m2(r.amount)}</b>{r.due && <span>{r.due}</span>}</div>)}</div>
    </section>
  );
}

/** Selah's gold e-signature seal (lion logo), shown beside every electronic signature. */
export function SealMark({ size = 62 }: { size?: number }) {
  return (
    <span className="dp-seal" style={{ width: size, height: size }} role="img" aria-label="Electronically signed with Selah Consulting">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <defs><path id="sealTop" d="M 16 50 A 34 34 0 0 1 84 50" /></defs>
        <circle cx="50" cy="50" r="47" fill="#FFFDF7" stroke="#C5A059" strokeWidth="3" />
        <circle cx="50" cy="50" r="40" fill="none" stroke="#C5A059" strokeWidth="1" strokeDasharray="2 2.2" />
        <text fontSize="9" fontWeight="700" letterSpacing="2" fill="#8C6A2C" fontFamily="JetBrains Mono, monospace"><textPath href="#sealTop" startOffset="50%" textAnchor="middle">E-SIGNED</textPath></text>
        {/* Placed by where the lion artwork actually sits (it faces right), so it looks centered under the text. */}
        <image href="/brand/lion-email.png" x="25.9" y="30.1" width="44" height="45.8" preserveAspectRatio="xMidYMid meet" style={{ filter: "saturate(1.6) brightness(.82) contrast(1.25)" }} />
      </svg>
    </span>
  );
}

/** The signature drawn on a line: a typed name in a handwriting font, or the drawn image. */
function ESigMark({ s }: { s?: ESig }) {
  if (!s?.signed_at) return null;
  if (s.sig_type === "drawn" && s.sig_image) return <img className="dp-esig-img" src={s.sig_image} alt={`Signature of ${s.name}`} />;
  return <span className="dp-esig" style={{ fontFamily: fontFamily(s.sig_font) }}>{s.sig_text || s.name}</span>;
}

function Signatures({ doc, org, clientName, lead, esign }: { doc: DocFull; org: OrgSettings; clientName: string; lead: string; esign?: ESig[] }) {
  const sg = doc.extras.signatures ?? {};
  if (esign?.length) return (
    <section className="dp-sec">
      <h3>Signatures</h3>
      <p style={{ margin: "0 0 4px", color: "var(--sl-doc-muted)" }}>{lead}</p>
      <div className="dp-sigs">
        {esign.map((x, i) => (
          <div key={i} className="dp-sig"><div className="line esig"><span className="dp-esig-wrap"><ESigMark s={x} /></span>{x.signed_at && <SealMark />}</div>
            <b>{x.name}</b><small>{x.party === "selah" ? (x.title || org.signer_title || "Selah Consulting") : [x.title, clientName].filter(Boolean).join(", ")}</small>
            {x.signed_at ? <small className="dp-sealid">ID {signerCode(x.id)} · {sealTime(x.signed_at)}</small> : <small>Date: ________________</small>}</div>
        ))}
      </div>
    </section>
  );
  const signed = ["Signed", "Active", "Completed", "Accepted", "Approved"].includes(doc.status);
  return (
    <section className="dp-sec">
      <h3>Signatures</h3>
      <p style={{ margin: "0 0 4px", color: "var(--sl-doc-muted)" }}>{lead}</p>
      <div className="dp-sigs">
        <div className="dp-sig"><div className="line">{signed && sg.client_name ? sg.client_name : ""}</div>
          <b>{sg.client_name || "Client Signer"}</b><small>{[sg.client_title, clientName].filter(Boolean).join(", ")}</small><small>Date: {signed && sg.signed_on ? d(sg.signed_on) : "________________"}</small></div>
        <div className="dp-sig"><div className="line">{signed ? sg.selah_name || org.signer_name : ""}</div>
          <b>{sg.selah_name || org.signer_name || "Selah Consulting"}</b><small>{sg.selah_title || org.signer_title}</small><small>Date: {signed && sg.signed_on ? d(sg.signed_on) : "________________"}</small></div>
      </div>
    </section>
  );
}
