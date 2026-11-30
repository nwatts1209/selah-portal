/** Pure pricing math for Document Studio. Everything here is unit-tested in pricing.test.ts. */
import type { ContractNumbers, DocDiscount, DocLine, DocOption, DocPayment, DocSection, DocType, Milestone } from "./types";

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

export const lineAmount = (l: Pick<DocLine, "qty" | "rate">) => round2(num(l.qty) * num(l.rate));

export type PricingInput = {
  doc_type: DocType;
  sections: Pick<DocSection, "id">[];
  lines: Pick<DocLine, "id" | "section_id" | "qty" | "rate">[];
  discounts: Pick<DocDiscount, "id" | "label" | "kind" | "value" | "scope" | "enabled">[];
  options?: Pick<DocOption, "amount" | "included">[];
  payments?: Pick<DocPayment, "amount">[];
  tax_rate?: number;
  retainage_pct?: number;
};
export type DiscountLine = { id: string; label: string; amount: number; scope: string; kind: "percent" | "amount"; value: number };
export type Totals = {
  sectionTotals: Record<string, number>;   // before discounts
  subtotal: number;
  discountLines: DiscountLine[];           // enabled discounts with a computed amount (positive number = money off)
  discountTotal: number;
  optionsTotal: number;                    // included optional add-ons
  taxable: number;
  taxAmount: number;
  total: number;
  retainageAmount: number;
  amountPaid: number;
  balanceDue: number;
  additions: number;                       // positive lines + included options
  credits: number;                         // negative lines (as positive) + discounts
  netChange: number;                       // additions - credits (change orders)
  savings: number;                         // "You Saved $X": discounts + credit lines
};

export const NO_SECTION = "__none__";

export function computeTotals(input: PricingInput): Totals {
  const sectionIds = new Set(input.sections.map((s) => s.id));
  const sectionTotals: Record<string, number> = {};
  input.sections.forEach((s) => { sectionTotals[s.id] = 0; });
  let positive = 0, negative = 0;
  for (const l of input.lines) {
    const key = l.section_id && sectionIds.has(l.section_id) ? l.section_id : NO_SECTION;
    const a = lineAmount(l);
    sectionTotals[key] = round2((sectionTotals[key] ?? 0) + a);
    if (a >= 0) positive += a; else negative += -a;
  }
  const subtotal = round2(Object.values(sectionTotals).reduce((a, b) => a + b, 0));

  // Section discounts first, then whole-document discounts on what is left.
  const enabled = input.discounts.filter((d) => d.enabled && num(d.value) > 0);
  const discountLines: DiscountLine[] = [];
  const takeFrom = (d: PricingInput["discounts"][number], base: number, remaining: number) => {
    const raw = d.kind === "percent" ? round2((Math.max(base, 0) * num(d.value)) / 100) : round2(num(d.value));
    const amount = round2(Math.min(raw, Math.max(remaining, 0)));
    discountLines.push({ id: d.id, label: d.label, amount, scope: d.scope, kind: d.kind, value: num(d.value) });
    return amount;
  };
  let sectionDiscounts = 0;
  for (const s of input.sections) {
    const base = sectionTotals[s.id] ?? 0; let remaining = base;
    for (const d of enabled.filter((x) => x.scope === s.id)) remaining = round2(remaining - takeFrom(d, base, remaining));
    sectionDiscounts = round2(sectionDiscounts + (base - remaining));
  }
  const docBase = round2(subtotal - sectionDiscounts); let docRemaining = docBase;
  for (const d of enabled.filter((x) => x.scope === "document" || !sectionIds.has(x.scope))) docRemaining = round2(docRemaining - takeFrom(d, docBase, docRemaining));
  const discountTotal = round2(sectionDiscounts + (docBase - docRemaining));

  const optionsTotal = round2((input.options ?? []).filter((o) => o.included).reduce((a, o) => a + num(o.amount), 0));
  const taxable = round2(subtotal - discountTotal + optionsTotal);
  const taxAmount = round2((taxable * num(input.tax_rate)) / 100);
  const total = round2(taxable + taxAmount);
  const isInvoice = input.doc_type === "invoice";
  const retainageAmount = isInvoice ? round2((total * num(input.retainage_pct)) / 100) : 0;
  const amountPaid = round2((input.payments ?? []).reduce((a, p) => a + num(p.amount), 0));
  const balanceDue = isInvoice ? round2(total - retainageAmount - amountPaid) : 0;
  const additions = round2(positive + optionsTotal);
  const credits = round2(negative + discountTotal);
  return {
    sectionTotals, subtotal, discountLines, discountTotal, optionsTotal, taxable, taxAmount, total,
    retainageAmount, amountPaid, balanceDue, additions, credits, netChange: round2(additions - credits), savings: credits,
  };
}

/** Invoice status after payments change. Leaves Draft/Void and non-invoices alone unless money was received. */
export function paymentStatus(docType: DocType, status: string, t: Pick<Totals, "total" | "amountPaid" | "balanceDue">): string {
  if (docType !== "invoice" || status === "Void") return status;
  if (t.amountPaid > 0 && t.balanceDue <= 0.004 && t.total > 0) return "Paid";
  if (t.amountPaid > 0) return "Partially Paid";
  if (status === "Paid" || status === "Partially Paid") return "Sent";
  return status;
}

/** Status shown to people: adds the automatic Overdue / Expired states. Dates are YYYY-MM-DD. */
export function effectiveStatus(d: { doc_type: DocType; status: string; due_date: string | null; valid_until: string | null; balance_due: number }, today: string): string {
  if (d.doc_type === "invoice" && ["Sent", "Partially Paid", "Overdue"].includes(d.status)) {
    if (d.due_date && d.due_date < today && num(d.balance_due) > 0.004) return "Overdue";
    return d.status === "Overdue" ? "Sent" : d.status;
  }
  if (d.doc_type === "proposal" && d.status === "Sent" && d.valid_until && d.valid_until < today) return "Expired";
  return d.status;
}

export function addDays(date: string, days: number): string {
  const d = new Date(date + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to + "T12:00:00Z") - Date.parse(from + "T12:00:00Z")) / 86400000);
}
/** "Net 30" → issue + 30 days; "Due On Receipt" → issue date; anything else → null (leave as is). */
export function dueDateFromTerms(issue: string, terms: string | null | undefined): string | null {
  if (!terms) return null;
  if (/receipt/i.test(terms)) return issue;
  const m = terms.match(/net\s*(\d+)/i);
  return m ? addDays(issue, Number(m[1])) : null;
}

export function milestoneAmounts(schedule: Milestone[], total: number) {
  const rows = schedule.map((m) => ({ ...m, amount: round2((total * num(m.pct)) / 100) }));
  const pct = round2(schedule.reduce((a, m) => a + num(m.pct), 0));
  return { rows, pct, complete: Math.abs(pct - 100) < 0.001 };
}

/** Invoice contract summary + progress billing. */
export function contractSummary(c: ContractNumbers | undefined, thisInvoice: number) {
  const original = num(c?.original), prior = num(c?.prior_cos), prev = num(c?.previously_billed);
  const revised = round2(original + prior);
  const billedToDate = round2(prev + thisInvoice);
  const remaining = round2(revised - billedToDate);
  const pct = (n: number) => (revised > 0 ? Math.min(100, Math.max(0, round2((n / revised) * 100))) : 0);
  return { original, approvedCos: prior, revised, previouslyBilled: prev, thisInvoice: round2(thisInvoice), billedToDate, remaining,
    prevPct: pct(prev), thisPct: round2(Math.min(pct(billedToDate), 100) - pct(prev)), pctBilled: pct(billedToDate) };
}

/** Change order contract impact: Original + Prior COs + This CO = New Contract Total. */
export function contractImpact(c: ContractNumbers | undefined, netChange: number) {
  const original = num(c?.original), prior = num(c?.prior_cos);
  return { original, prior, change: round2(netChange), newTotal: round2(original + prior + netChange) };
}
