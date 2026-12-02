/** The save_document payload for a whole document (totals recomputed so stored numbers always match the pricing rules). Pure. */
import { computeTotals, paymentStatus } from "./pricing";
import { sanitizeHtml } from "./sanitize";
import type { DocFull } from "./types";

const nul = (v: unknown) => (v === "" || v === undefined ? null : v);

export function docPayload(doc: DocFull) {
  const t = computeTotals(doc);
  const status = paymentStatus(doc.doc_type, doc.status, t);
  const sentAt = doc.sent_at ?? (["Sent", "Pending Approval", "Signed"].includes(status) ? new Date().toISOString() : null);
  const header = {
    id: doc.id, doc_type: doc.doc_type, status, title: nul(doc.title), company_id: doc.company_id, engagement_id: nul(doc.engagement_id),
    contact_id: nul(doc.contact_id), bill_to_address: nul(doc.bill_to_address), issue_date: nul(doc.issue_date), due_date: nul(doc.due_date),
    valid_until: nul(doc.valid_until), terms: nul(doc.terms), client_po: nul(doc.client_po),
    subtotal: t.subtotal, discount_total: t.discountTotal, tax_rate: Number(doc.tax_rate) || 0, tax_amount: t.taxAmount, total: t.total,
    retainage_pct: Number(doc.retainage_pct) || 0, retainage_amount: t.retainageAmount, amount_paid: t.amountPaid, balance_due: t.balanceDue,
    summary: nul(sanitizeHtml(doc.summary)), notes: nul(sanitizeHtml(doc.notes)), settings: doc.settings ?? {}, extras: doc.extras ?? {},
    source_doc_id: nul(doc.source_doc_id), sent_at: sentAt, is_example: doc.is_example ?? false,
  };
  return {
    doc: header,
    sections: doc.sections.map((s, i) => ({ ...s, sort: i })),
    lines: doc.lines.map((l, i) => ({ ...l, sort: i, qty: Number(l.qty) || 0, rate: Number(l.rate) || 0, service_id: nul(l.service_id), section_id: nul(l.section_id) })),
    discounts: doc.discounts.map((d, i) => ({ ...d, sort: i, value: Number(d.value) || 0 })),
    options: doc.options.map((o, i) => ({ ...o, sort: i, amount: Number(o.amount) || 0 })),
    payments: doc.payments.map((p) => ({ ...p, amount: Number(p.amount) || 0, paid_on: nul(p.paid_on) })),
    clauses: doc.clauses.map((c, i) => ({ ...c, sort: i, body: sanitizeHtml(c.body), clause_id: nul(c.clause_id) })),
  };
}
