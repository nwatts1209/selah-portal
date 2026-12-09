/** Build new documents: blank drafts, conversions, duplicates, and company/engagement auto-fill. Pure functions. */
import { addDays, computeTotals, dueDateFromTerms } from "./pricing";
import { DOC_TYPES, newId } from "./types";
import type { DocFull, DocLine, DocLookups, DocTemplateRow, DocType, LibraryClause, OrgSettings, SavingsShareBlock } from "./types";
import { expandPackage, itemRate, scopeHtml } from "../services";
import { quoteRecipe, type PricingRecipe } from "../recipe";
import { term } from "../terms";

const FIRST_SECTION: Record<DocType, string> = { invoice: "Services Provided", proposal: "Scope & Fees", contract: "Fee Schedule", change_order: "Changes", document: "Items" };

export function blankLine(sectionId: string, sort = 0) {
  return { id: newId(), section_id: sectionId, item_no: null, service_id: null, code: null, description: "", detail: null, qty: 1, unit: "Each", rate: 0, is_reimbursable: false, sort };
}

export function defaultClauses(library: LibraryClause[]) {
  return library.filter((c) => c.active && c.default_included).sort((a, b) => a.sort - b.sort)
    .map((c, i) => ({ id: newId(), clause_id: c.id, title: c.title, body: c.body, included: true, sort: i }));
}

export function blankDoc(type: DocType, org: OrgSettings, library: LibraryClause[], today: string): DocFull {
  const sid = newId();
  const terms = type === "invoice" ? org.default_terms ?? "Net 15" : null;
  const sig = { client_name: "", client_title: "", selah_name: org.signer_name ?? "", selah_title: org.signer_title ?? "" };
  return {
    id: null, number: null, doc_type: type, status: "Draft", title: null,
    company_id: null, engagement_id: null, contact_id: null, bill_to_address: null,
    issue_date: today, due_date: type === "invoice" ? dueDateFromTerms(today, terms) : null,
    valid_until: type === "proposal" ? addDays(today, org.default_valid_days || 30) : null,
    terms, client_po: null, tax_rate: Number(org.default_tax_rate) || 0, retainage_pct: 0, summary: null, notes: null,
    settings: type === "document" ? { show_qur: false, show_pay_box: false, show_signatures: false } : { show_qur: true, show_pay_box: type === "invoice", show_contract_summary: false },
    extras: type === "proposal" ? { duration: "4–6 Weeks", inclusions: [], exclusions: [], signatures: sig,
        schedule: [{ id: newId(), label: "At Signing", pct: 50 }, { id: newId(), label: "At Final Report", pct: 50 }] }
      : type === "contract" ? { term: "Until The Services Are Complete", fee_type: "Fixed Fee", signatures: sig,
        schedule: [{ id: newId(), label: "At Signing", pct: 50 }, { id: newId(), label: "At Final Report", pct: 50 }] }
      : type === "change_order" ? { reasons: [], reason_text: "", respond_by: addDays(today, 7), schedule_days: 0, schedule_text: "", billing_impact: "", signatures: sig,
        contract: { original: 0, prior_cos: 0, previously_billed: 0 } }
      : type === "document" ? { signatures: sig }
      : { billing_period: "", contract: { original: 0, prior_cos: 0, previously_billed: 0 } },
    source_doc_id: null, sent_at: null,
    sections: type === "document" ? [] : [{ id: sid, title: FIRST_SECTION[type], sort: 0 }], lines: type === "document" ? [] : [blankLine(sid)],
    discounts: [], options: [], payments: [], clauses: type === "contract" ? defaultClauses(library) : [],
  };
}

/** A line item filled from a service: name, detail, unit and rate (the service's starting price; a recipe item's fee per bill). */
export function lineFromService(sectionId: string, sort: number, s: DocLookups["services"][number]) {
  return { ...blankLine(sectionId, sort), service_id: s.id, code: s.code, description: s.name, detail: s.description ?? s.summary ?? null,
    unit: s.unit ?? "Each", rate: itemRate(s), is_reimbursable: s.kind === "Expense" || (s.code ?? "").startsWith("EXP") };
}

type Svc = DocLookups["services"][number];
/** The savings share line: $0 now (it's billed later from verified savings), so totals stay what's due at signing. */
export function shareLine(sectionId: string, sort: number, s: Pick<Svc, "id" | "code">, r: PricingRecipe): DocLine {
  return { ...blankLine(sectionId, sort), service_id: s.id, code: s.code, description: `Savings Share · ${+r.share_pct.toFixed(2)}% × ${r.share_months} Mo`,
    detail: `Billed from verified savings${r.credit_fee ? "; review fees credited off the balance" : ""}. See Payment Options.`, qty: 1, unit: "Each", rate: 0 };
}

/**
 * Lines added when an item is picked in a document:
 * - a Pricing Recipe item → the review fee line (bills × fee per bill) and the savings share line, plus the Payment Options block;
 * - a package → each item inside at its own price, then a Bundle Discount line (and the share line if a recipe item is inside);
 * - anything else → one line.
 */
export function linesFromService(sectionId: string, sort: number, s: Svc, services: Svc[], bills = 1): { lines: DocLine[]; share: SavingsShareBlock | null } {
  if (s.pricing_recipe) {
    const r = s.pricing_recipe;
    const review: DocLine = { ...lineFromService(sectionId, sort, s), description: `${s.name}: Review Fee`, detail: `Per bill reviewed. Due at signing.`, qty: Math.max(1, bills), unit: "Bill", rate: r.fee_per_bill };
    return { lines: [review, shareLine(sectionId, sort + 1, s, r)], share: { service_id: s.id, review_line_id: review.id, recipe: r, est_monthly: 0, chosen: null } };
  }
  if (s.kind === "Package") {
    const x = expandPackage(s, services);
    if (x.parts.length) {
      const lines: DocLine[] = x.parts.map((p, i) => ({ ...lineFromService(sectionId, sort + i, p.item), qty: p.qty, rate: p.rate,
        ...(p.item.pricing_recipe ? { description: `${p.item.name}: Review Fee`, unit: "Bill" } : {}) }));
      if (x.discount > 0) lines.push({ ...blankLine(sectionId, sort + lines.length), service_id: s.id, code: s.code, description: `Bundle Discount · ${s.name}`, detail: null, qty: 1, unit: "Each", rate: -x.discount });
      let share: SavingsShareBlock | null = null;
      const rp = x.parts.find((p) => p.item.pricing_recipe);
      if (rp?.item.pricing_recipe) {
        const reviewLine = lines[x.parts.indexOf(rp)];
        lines.push(shareLine(sectionId, sort + lines.length, rp.item, rp.item.pricing_recipe));
        share = { service_id: rp.item.id, review_line_id: reviewLine.id, recipe: rp.item.pricing_recipe, est_monthly: 0, chosen: null };
      }
      return { lines, share };
    }
  }
  return { lines: [lineFromService(sectionId, sort, s)], share: null };
}

/** Bills on the review fee line, and the example amounts for each payment option. */
export function shareQuote(doc: Pick<DocFull, "lines" | "extras">) {
  const b = doc.extras.savings_share;
  if (!b) return null;
  const bills = Number(doc.lines.find((l) => l.id === b.review_line_id)?.qty ?? 0) || 0;
  return { block: b, bills, quote: quoteRecipe(b.recipe, bills, b.est_monthly) };
}

/** Drop a service's scope into a proposal: phases + timeline go into the Overview, deliverables / not included into the lists. Stays editable. */
export function withServiceScope(doc: DocFull, s: DocLookups["services"][number]): DocFull {
  const html = scopeHtml(s);
  const merge = (cur: string[] | undefined, add: string[]) => { const a = (cur ?? []).map((x) => x.trim()).filter(Boolean); return [...a, ...add.filter((x) => !a.includes(x))]; };
  return {
    ...doc,
    title: doc.title ?? s.name,
    summary: html ? (doc.summary ? `${doc.summary}${html}` : html) : doc.summary,
    extras: { ...doc.extras, duration: s.duration_label ?? doc.extras.duration, inclusions: merge(doc.extras.inclusions, s.deliverables), exclusions: merge(doc.extras.exclusions, s.not_included) },
  };
}

/** New document started from a service ("Use In Proposal"): the first empty line becomes the service, and proposals get its scope. */
export function applyService(doc: DocFull, serviceId: string, lk: DocLookups): DocFull {
  const s = lk.services.find((x) => x.id === serviceId);
  if (!s) return doc;
  const sid = doc.sections[0]?.id ?? null;
  const blank = doc.lines.findIndex((l) => !l.description && !l.rate);
  const add = linesFromService(blank >= 0 ? doc.lines[blank].section_id ?? "" : sid ?? "", blank >= 0 ? blank : doc.lines.length, s, lk.services);
  const lines = blank >= 0 ? [...doc.lines.slice(0, blank), ...add.lines, ...doc.lines.slice(blank + 1)] : [...doc.lines, ...add.lines];
  const next = { ...doc, lines: lines.map((l, i) => ({ ...l, sort: i })), extras: add.share ? { ...doc.extras, savings_share: add.share } : doc.extras };
  return doc.doc_type === "proposal" ? withServiceScope(next, s) : next;
}

const fmtAddress = (l?: DocLookups["locations"][number]) =>
  l ? [l.address1, l.address2, [l.city, [l.state, l.postal_code].filter(Boolean).join(" ")].filter(Boolean).join(", ")].filter(Boolean).join("\n") : null;

/** Picking a company fills in the bill-to contact, billing address and terms (invoice due date follows Net X). */
export function applyCompany(doc: DocFull, companyId: string | null, lk: DocLookups): DocFull {
  const next: DocFull = { ...doc, company_id: companyId };
  if (!companyId) return { ...next, contact_id: null, bill_to_address: null, engagement_id: null };
  if (doc.engagement_id && lk.engagements.find((e) => e.id === doc.engagement_id)?.company_id !== companyId) next.engagement_id = null;
  const co = lk.companies.find((c) => c.id === companyId);
  const people = lk.contacts.filter((c) => c.company_id === companyId);
  const pick = doc.doc_type === "contract" || doc.doc_type === "change_order"
    ? people.find((c) => c.is_signer) ?? people.find((c) => c.is_billing) ?? people[0]
    : people.find((c) => c.is_billing) ?? people[0];
  next.contact_id = pick?.id ?? null;
  const locs = lk.locations.filter((l) => l.company_id === companyId);
  next.bill_to_address = fmtAddress(locs.find((l) => l.is_primary) ?? locs[0]);
  if (doc.doc_type === "invoice" && co?.payment_terms) next.terms = co.payment_terms;
  if (doc.doc_type === "invoice") next.due_date = dueDateFromTerms(next.issue_date, next.terms) ?? next.due_date;
  const signer = people.find((c) => c.is_signer);
  if (next.extras.signatures && signer) next.extras = { ...next.extras, signatures: { ...next.extras.signatures, client_name: [signer.first_name, signer.last_name].filter(Boolean).join(" "), client_title: signer.job_title ?? "" } };
  return next;
}

/** Picking an engagement with no company fills in its company; contracts also take the fee type. */
/** Engagement types that use the savings share model (bill / vendor / cost reviews). */
export const isBillAudit = (typeName: string | null | undefined) => /bill|vendor|cost/i.test(typeName ?? "");

export function applyEngagement(doc: DocFull, engagementId: string | null, lk: DocLookups, library?: LibraryClause[]): DocFull {
  let next: DocFull = { ...doc, engagement_id: engagementId };
  const e = lk.engagements.find((x) => x.id === engagementId);
  if (!e) return next;
  if (!doc.company_id || doc.company_id !== e.company_id) next = { ...applyCompany(next, e.company_id, lk), engagement_id: engagementId };
  if (!next.title) next.title = e.name.split(" — ").pop() ?? e.name;
  if (next.doc_type === "contract" && e.fee_type) next.extras = { ...next.extras, fee_type: e.fee_type };
  // Bill audit contracts get the fee and savings-obligation clauses (they fill in from this engagement's savings terms).
  if (next.doc_type === "contract" && library && isBillAudit(e.type_name)) {
    const have = new Set(next.clauses.map((c) => c.clause_id));
    const add = library.filter((c) => c.active && c.category === "Bill Audit" && !have.has(c.id)).sort((a, b) => a.sort - b.sort);
    if (add.length) next = { ...next, clauses: [...next.clauses, ...add.map((c, i) => ({ id: newId(), clause_id: c.id, title: c.title, body: c.body, included: true, sort: next.clauses.length + i }))] };
  }
  return next;
}

/** After lines get fresh ids (same order), point the savings share at the copied review fee line. */
function remapShare(extras: DocFull["extras"], from: DocLine[], to: DocLine[]): DocFull["extras"] {
  const ss = extras.savings_share;
  if (!ss) return extras;
  const at = from.findIndex((l) => l.id === ss.review_line_id);
  return { ...extras, savings_share: { ...ss, review_line_id: at >= 0 ? to[at]?.id ?? null : null } };
}

/** Fresh ids for every child row, keeping line → section and discount → section links. */
function cloneChildren(src: DocFull) {
  const map = new Map<string, string>();
  const sections = src.sections.map((s) => { const id = newId(); map.set(s.id, id); return { ...s, id }; });
  const lines = src.lines.map((l) => ({ ...l, id: newId(), section_id: l.section_id ? map.get(l.section_id) ?? null : null }));
  const discounts = src.discounts.map((d) => ({ ...d, id: newId(), scope: d.scope === "document" ? "document" : map.get(d.scope) ?? "document" }));
  return { sections, lines, discounts };
}

export function duplicateDoc(src: DocFull, today: string): DocFull {
  const c = cloneChildren(src);
  return {
    ...src, ...c, id: null, number: null, status: "Draft", sent_at: null, source_doc_id: null, is_example: false, issue_date: today,
    due_date: src.doc_type === "invoice" ? dueDateFromTerms(today, src.terms) ?? src.due_date : src.due_date,
    options: src.options.map((o) => ({ ...o, id: newId() })), payments: [],
    clauses: src.clauses.map((x) => ({ ...x, id: newId() })),
    extras: remapShare(JSON.parse(JSON.stringify(src.extras ?? {})), src.lines, c.lines), settings: { ...src.settings },
  };
}

/** Proposal → Invoice or Contract. Opens as an unsaved draft linked to the proposal. */
export function convertProposal(src: DocFull, target: "invoice" | "contract", org: OrgSettings, library: LibraryClause[], today: string): DocFull {
  const base = blankDoc(target, org, library, today);
  const c = cloneChildren(src);
  const picked = src.options.filter((o) => o.included);
  if (picked.length) {
    const sid = newId();
    c.sections.push({ id: sid, title: "Selected Add-Ons", sort: c.sections.length });
    picked.forEach((o, i) => c.lines.push({ ...blankLine(sid, i), description: o.description, detail: o.detail, qty: 1, unit: "Each", rate: Number(o.amount) }));
  }
  const srcTotals = computeTotals(src);
  const proposalTotal = srcTotals.total;
  // Whole-document % discounts become their dollar amount, so the add-ons section doesn't change the total.
  c.discounts = c.discounts.map((x) => {
    if (x.scope !== "document" || x.kind !== "percent") return x;
    const orig = src.discounts.find((d) => d.label === x.label && d.scope === "document" && d.kind === "percent" && d.value === x.value);
    const amt = srcTotals.discountLines.find((l) => l.id === orig?.id)?.amount ?? 0;
    return { ...x, kind: "amount" as const, value: amt, label: `${x.label} (${x.value}%)` };
  });
  const doc: DocFull = {
    ...base, ...c, title: src.title, company_id: src.company_id, engagement_id: src.engagement_id, contact_id: src.contact_id,
    bill_to_address: src.bill_to_address, tax_rate: src.tax_rate, summary: src.summary, source_doc_id: src.id,
    options: [], payments: [],
  };
  if (target === "invoice") {
    doc.settings = { ...doc.settings, show_contract_summary: true };
    doc.extras = { ...doc.extras, contract: { original: proposalTotal, prior_cos: 0, previously_billed: 0 } };
  } else {
    doc.extras = { ...doc.extras, schedule: (src.extras.schedule ?? doc.extras.schedule ?? []).map((m) => ({ ...m, id: newId() })),
      signatures: { ...(doc.extras.signatures ?? {}), ...(src.extras.signatures ?? {}), signed_on: undefined } };
  }
  // The savings share and the payment option the client picked carry over (pointing at the copied review fee line).
  if (src.extras.savings_share) doc.extras = remapShare({ ...doc.extras, savings_share: src.extras.savings_share }, src.lines, c.lines);
  return doc;
}

/** The parts every document made from another one copies: the link, and the same company, engagement and contact. */
export const linkFields = (src: Pick<DocFull, "id" | "company_id" | "engagement_id" | "contact_id">) =>
  ({ source_doc_id: src.id, company_id: src.company_id, engagement_id: src.engagement_id, contact_id: src.contact_id });

/**
 * A new document of any type made from another one (New Change Order from a contract, an invoice or report from a
 * proposal…): blank, but on the same company, engagement and contact, and linked back to it.
 */
export function linkedDoc(type: DocType, src: DocFull, org: OrgSettings, library: LibraryClause[], lk: DocLookups, today: string): DocFull {
  let d = blankDoc(type, org, library, today);
  if (src.company_id) d = applyCompany(d, src.company_id, lk);
  if (src.engagement_id) d = applyEngagement(d, src.engagement_id, lk, library);
  d = { ...d, ...linkFields(src), contact_id: src.contact_id ?? d.contact_id, bill_to_address: src.bill_to_address ?? d.bill_to_address, title: d.title ?? src.title };
  if (type === "change_order" && src.doc_type === "contract") {
    d.extras = { ...d.extras, contract: { original: computeTotals(src).total, prior_cos: 0, previously_billed: 0 } };
  }
  return d;
}

/** "Invoice Remaining": one line for what's left to bill on a proposal, linked to it. */
export function remainingInvoice(src: DocFull, amount: number, org: OrgSettings, today: string, invoiced = 0): DocFull {
  const inv = blankDoc("invoice", org, [], today);
  const sid = inv.sections[0]?.id ?? newId();
  return {
    ...inv, ...linkFields(src), title: src.title, bill_to_address: src.bill_to_address, tax_rate: 0,
    settings: { ...inv.settings, show_contract_summary: true },
    extras: { ...inv.extras, contract: { original: computeTotals(src).total, prior_cos: 0, previously_billed: invoiced } },
    sections: [{ id: sid, title: inv.sections[0]?.title ?? "Services Provided", sort: 0 }],
    lines: [{ ...blankLine(sid, 0), description: `Remaining Balance${src.title ? ` — ${src.title}` : ""}`, detail: src.number ? `Per ${term("proposal").singular} ${src.number}` : null, rate: amount }],
  };
}

export const fileName = (companyName: string, doc: Pick<DocFull, "doc_type" | "number">) =>
  `${companyName || "Selah"}_${DOC_TYPES[doc.doc_type].fileTag} - ${doc.number ?? "Draft"}`;

/** A new general document from a template: its title, body, sections and signature setting. */
export function docFromTemplate(tpl: DocTemplateRow, org: OrgSettings, today: string): DocFull {
  const d = blankDoc("document", org, [], today);
  return {
    ...d,
    title: tpl.title,
    summary: tpl.body,
    clauses: tpl.sections.map((s, i) => ({ id: newId(), clause_id: null, title: s.title, body: s.body, included: s.included !== false, sort: i })),
    settings: { ...d.settings, show_signatures: tpl.show_signatures },
    extras: { ...d.extras, template_name: tpl.name },
  };
}
