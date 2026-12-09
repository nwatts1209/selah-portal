/** Totals across many documents (list page KPIs, company and engagement rollups). Pure + tested. */
import { daysBetween, effectiveStatus, round2 } from "./pricing";
import type { DocRow } from "./types";

const OPEN_INVOICE = ["Sent", "Partially Paid", "Overdue"];
const BILLED = ["Sent", "Partially Paid", "Paid", "Overdue"];

export const statusOf = (d: DocRow, today: string) => effectiveStatus(d, today);

/** Contract value a document adds: accepted proposals, signed/active/completed contracts, approved change orders.
 *  A proposal that was converted into a counted contract is skipped so it isn't counted twice. */
export function contractedValue(docs: DocRow[], today: string) {
  const counted = new Set(docs.filter((d) => d.doc_type === "contract" && ["Signed", "Active", "Completed"].includes(d.status) && d.source_doc_id).map((d) => d.source_doc_id!));
  let sum = 0;
  for (const d of docs) {
    const s = statusOf(d, today);
    if (d.doc_type === "proposal" && s === "Accepted" && !counted.has(d.id)) sum += d.total;
    else if (d.doc_type === "contract" && ["Signed", "Active", "Completed"].includes(s)) sum += d.total;
    else if (d.doc_type === "change_order" && s === "Approved") sum += d.total;
  }
  return round2(sum);
}

export type Aging = { current: number; d1_30: number; d31_60: number; d60: number };

export function rollup(docs: DocRow[], today: string) {
  const inv = docs.filter((d) => d.doc_type === "invoice");
  const billed = inv.filter((d) => BILLED.includes(d.status));
  const open = inv.filter((d) => OPEN_INVOICE.includes(d.status) && d.balance_due > 0.004);
  const overdue = open.filter((d) => statusOf(d, today) === "Overdue");
  const aging: Aging = { current: 0, d1_30: 0, d31_60: 0, d60: 0 };
  for (const d of open) {
    const late = d.due_date ? daysBetween(d.due_date, today) : 0;
    const k: keyof Aging = late <= 0 ? "current" : late <= 30 ? "d1_30" : late <= 60 ? "d31_60" : "d60";
    aging[k] = round2(aging[k] + d.balance_due);
  }
  const year = today.slice(0, 4);
  const pending = docs.filter((d) => {
    const s = statusOf(d, today);
    return (d.doc_type === "proposal" && s === "Sent") || (d.doc_type === "contract" && s === "Sent") || (d.doc_type === "change_order" && s === "Pending Approval");
  });
  return {
    contracted: contractedValue(docs, today),
    invoiced: round2(billed.reduce((a, d) => a + d.total, 0)),
    collected: round2(inv.filter((d) => d.status !== "Void").reduce((a, d) => a + d.amount_paid, 0)),
    collectedThisYear: round2(inv.filter((d) => d.status !== "Void").flatMap((d) => d.payments).filter((p) => p.paid_on.startsWith(year)).reduce((a, p) => a + Number(p.amount), 0)),
    outstanding: round2(open.reduce((a, d) => a + d.balance_due, 0)),
    openCount: open.length,
    overdue: round2(overdue.reduce((a, d) => a + d.balance_due, 0)),
    overdueCount: overdue.length,
    retainageHeld: round2(billed.reduce((a, d) => a + d.retainage_amount, 0)),
    pendingValue: round2(pending.reduce((a, d) => a + d.total, 0)),
    pendingCount: pending.length,
    aging,
  };
}

export type EngagementLine = { engagementId: string | null; contractValue: number; invoiced: number; balance: number; pctBilled: number; overdue: boolean };

/** One row per engagement, plus a "Company Account" row (engagementId null) when there are no-engagement documents. */
export function byEngagement(docs: DocRow[], today: string, engagementIds: string[] = []): EngagementLine[] {
  const keys = new Set<string | null>(engagementIds);
  docs.forEach((d) => keys.add(d.engagement_id));
  const out: EngagementLine[] = [];
  for (const k of keys) {
    const ds = docs.filter((d) => d.engagement_id === k);
    if (k === null && ds.length === 0) continue;
    const r = rollup(ds, today);
    const contractValue = contractedValue(ds, today);
    out.push({ engagementId: k, contractValue, invoiced: r.invoiced, balance: r.outstanding, overdue: r.overdueCount > 0,
      pctBilled: contractValue > 0 ? Math.min(100, round2((r.invoiced / contractValue) * 100)) : 0 });
  }
  return out.sort((a, b) => (a.engagementId === null ? 1 : b.engagementId === null ? -1 : 0));
}

/** The documents behind each rollup number, for the Details panel (DESIGN rule 9b). Same rules as rollup(). */
export function rollupLists(docs: DocRow[], today: string) {
  const inv = docs.filter((d) => d.doc_type === "invoice");
  const open = inv.filter((d) => OPEN_INVOICE.includes(d.status) && d.balance_due > 0.004);
  const counted = new Set(docs.filter((d) => d.doc_type === "contract" && ["Signed", "Active", "Completed"].includes(d.status) && d.source_doc_id).map((d) => d.source_doc_id!));
  const year = today.slice(0, 4);
  return {
    open,
    overdue: open.filter((d) => statusOf(d, today) === "Overdue"),
    billed: inv.filter((d) => BILLED.includes(d.status)),
    collected: inv.filter((d) => d.status !== "Void" && d.amount_paid > 0),
    collectedThisYear: inv.filter((d) => d.status !== "Void").map((d) => ({ d, amount: round2(d.payments.filter((p) => p.paid_on.startsWith(year)).reduce((a, p) => a + Number(p.amount), 0)) })).filter((x) => x.amount > 0),
    retainage: inv.filter((d) => BILLED.includes(d.status) && d.retainage_amount > 0),
    pending: docs.filter((d) => { const s = statusOf(d, today); return (d.doc_type === "proposal" && s === "Sent") || (d.doc_type === "contract" && s === "Sent") || (d.doc_type === "change_order" && s === "Pending Approval"); }),
    contracted: docs.filter((d) => { const s = statusOf(d, today);
      return (d.doc_type === "proposal" && s === "Accepted" && !counted.has(d.id)) || (d.doc_type === "contract" && ["Signed", "Active", "Completed"].includes(s)) || (d.doc_type === "change_order" && s === "Approved"); }),
  };
}
