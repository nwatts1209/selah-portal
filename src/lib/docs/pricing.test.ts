import { describe, expect, it } from "vitest";
import { computeTotals, contractImpact, contractSummary, dueDateFromTerms, effectiveStatus, milestoneAmounts, paymentStatus } from "./pricing";
import { byEngagement, rollup } from "./rollup";
import { sanitizeHtml } from "./sanitize";
import type { DocRow } from "./types";

const S1 = { id: "s1" }, S2 = { id: "s2" };
const line = (id: string, section_id: string, qty: number, rate: number) => ({ id, section_id, qty, rate });
const disc = (id: string, kind: "percent" | "amount", value: number, scope = "document", enabled = true) => ({ id, label: id, kind, value, scope, enabled });

describe("computeTotals", () => {
  it("sums sections and lines, allowing credit (negative) rows", () => {
    const t = computeTotals({ doc_type: "invoice", sections: [S1, S2], lines: [line("a", "s1", 2, 150), line("b", "s1", 1, 3500), line("c", "s2", 1, -200)], discounts: [] });
    expect(t.sectionTotals).toEqual({ s1: 3800, s2: -200 });
    expect(t.subtotal).toBe(3600);
    expect(t.total).toBe(3600);
    expect(t.savings).toBe(200);
  });
  it("rounds line amounts to cents", () => {
    const t = computeTotals({ doc_type: "invoice", sections: [S1], lines: [line("a", "s1", 123, 0.7), line("b", "s1", 1.5, 33.333)], discounts: [] });
    expect(t.subtotal).toBe(86.1 + 50);
  });
  it("applies section and document discounts, percent and flat, capped at scope", () => {
    const t = computeTotals({ doc_type: "proposal", sections: [S1, S2], lines: [line("a", "s1", 1, 1000), line("b", "s2", 1, 500)],
      discounts: [disc("sec10", "percent", 10, "s1"), disc("flatBig", "amount", 9999, "s2"), disc("doc5", "percent", 5), disc("off", "amount", 100, "document", false)] });
    // s1: 10% of 1000 = 100; s2: flat capped at 500; doc base = 1500 - 600 = 900 → 5% = 45
    expect(t.discountLines.map((d) => [d.id, d.amount])).toEqual([["sec10", 100], ["flatBig", 500], ["doc5", 45]]);
    expect(t.discountTotal).toBe(645);
    expect(t.total).toBe(855);
  });
  it("never discounts more than what is left", () => {
    const t = computeTotals({ doc_type: "invoice", sections: [S1], lines: [line("a", "s1", 1, 100)], discounts: [disc("x", "percent", 80), disc("y", "percent", 80)] });
    expect(t.discountTotal).toBe(100);
    expect(t.total).toBe(0);
  });
  it("taxes (subtotal - discounts + included options)", () => {
    const t = computeTotals({ doc_type: "proposal", sections: [S1], lines: [line("a", "s1", 1, 1000)], discounts: [disc("d", "amount", 100)],
      options: [{ amount: 250, included: true }, { amount: 999, included: false }], tax_rate: 9.25 });
    expect(t.optionsTotal).toBe(250);
    expect(t.taxable).toBe(1150);
    expect(t.taxAmount).toBe(106.38);
    expect(t.total).toBe(1256.38);
  });
  it("defaults to 0% tax", () => {
    const t = computeTotals({ doc_type: "invoice", sections: [S1], lines: [line("a", "s1", 1, 1000)], discounts: [] });
    expect(t.taxAmount).toBe(0);
  });
  it("invoice retainage and payments drive balance due", () => {
    const t = computeTotals({ doc_type: "invoice", sections: [S1], lines: [line("a", "s1", 1, 10000)], discounts: [], retainage_pct: 10, payments: [{ amount: 2500 }, { amount: 500 }] });
    expect(t.retainageAmount).toBe(1000);
    expect(t.amountPaid).toBe(3000);
    expect(t.balanceDue).toBe(6000);
  });
  it("ignores retainage on non-invoices", () => {
    const t = computeTotals({ doc_type: "contract", sections: [S1], lines: [line("a", "s1", 1, 10000)], discounts: [], retainage_pct: 10 });
    expect(t.retainageAmount).toBe(0);
    expect(t.balanceDue).toBe(0);
  });
  it("change order net change = additions - credits", () => {
    const t = computeTotals({ doc_type: "change_order", sections: [S1], lines: [line("a", "s1", 4, 150), line("b", "s1", 1, -1200)], discounts: [disc("d", "amount", 50)] });
    expect(t.additions).toBe(600);
    expect(t.credits).toBe(1200); // discount has nothing left to take from
    expect(t.netChange).toBe(-600);
    expect(t.total).toBe(-600);
  });
  it("puts lines with no known section into their own group", () => {
    const t = computeTotals({ doc_type: "invoice", sections: [S1], lines: [line("a", "zz", 1, 10)], discounts: [] });
    expect(t.subtotal).toBe(10);
  });
});

describe("statuses", () => {
  it("sets Partially Paid and Paid automatically", () => {
    expect(paymentStatus("invoice", "Sent", { total: 100, amountPaid: 40, balanceDue: 60 })).toBe("Partially Paid");
    expect(paymentStatus("invoice", "Partially Paid", { total: 100, amountPaid: 100, balanceDue: 0 })).toBe("Paid");
    expect(paymentStatus("invoice", "Paid", { total: 100, amountPaid: 0, balanceDue: 100 })).toBe("Sent");
    expect(paymentStatus("invoice", "Void", { total: 100, amountPaid: 100, balanceDue: 0 })).toBe("Void");
    expect(paymentStatus("proposal", "Sent", { total: 100, amountPaid: 100, balanceDue: 0 })).toBe("Sent");
  });
  it("marks invoices Overdue and proposals Expired by date", () => {
    expect(effectiveStatus({ doc_type: "invoice", status: "Sent", due_date: "2026-11-01", valid_until: null, balance_due: 10 }, "2026-11-30")).toBe("Overdue");
    expect(effectiveStatus({ doc_type: "invoice", status: "Sent", due_date: "2026-11-01", valid_until: null, balance_due: 0 }, "2026-11-30")).toBe("Sent");
    expect(effectiveStatus({ doc_type: "invoice", status: "Draft", due_date: "2026-11-01", valid_until: null, balance_due: 10 }, "2026-11-30")).toBe("Draft");
    expect(effectiveStatus({ doc_type: "proposal", status: "Sent", due_date: null, valid_until: "2026-11-29", balance_due: 0 }, "2026-11-30")).toBe("Expired");
    expect(effectiveStatus({ doc_type: "proposal", status: "Accepted", due_date: null, valid_until: "2026-11-29", balance_due: 0 }, "2026-11-30")).toBe("Accepted");
  });
  it("due date follows Net X terms", () => {
    expect(dueDateFromTerms("2026-11-30", "Net 30")).toBe("2026-12-30");
    expect(dueDateFromTerms("2026-11-30", "Due On Receipt")).toBe("2026-11-30");
    expect(dueDateFromTerms("2026-11-30", "Custom")).toBeNull();
  });
});

describe("schedules and contract math", () => {
  it("milestones turn % into $", () => {
    const m = milestoneAmounts([{ id: "1", label: "Signing", pct: 50 }, { id: "2", label: "Report", pct: 50 }], 4500);
    expect(m.rows.map((r) => r.amount)).toEqual([2250, 2250]);
    expect(m.complete).toBe(true);
    expect(milestoneAmounts([{ id: "1", label: "x", pct: 40 }], 100).complete).toBe(false);
  });
  it("contract summary and progress billing", () => {
    const c = contractSummary({ original: 4500, prior_cos: 500, previously_billed: 2000 }, 1500);
    expect(c.revised).toBe(5000);
    expect(c.billedToDate).toBe(3500);
    expect(c.remaining).toBe(1500);
    expect(c.prevPct).toBe(40);
    expect(c.pctBilled).toBe(70);
    expect(c.thisPct).toBe(30);
  });
  it("change order contract impact", () => {
    expect(contractImpact({ original: 4500, prior_cos: 600, previously_billed: 0 }, 900)).toEqual({ original: 4500, prior: 600, change: 900, newTotal: 6000 });
  });
});

const row = (o: Partial<DocRow>): DocRow => ({ id: Math.random().toString(), number: "X", doc_type: "invoice", status: "Sent", title: null, company_id: "c", engagement_id: null,
  issue_date: "2026-10-01", due_date: null, valid_until: null, total: 0, amount_paid: 0, balance_due: 0, retainage_amount: 0, source_doc_id: null, is_example: false, payments: [], ...o });

describe("rollup", () => {
  const today = "2026-11-30";
  const prop = row({ id: "p1", doc_type: "proposal", status: "Accepted", total: 4500, engagement_id: "e1" });
  const docs: DocRow[] = [
    prop,
    row({ doc_type: "contract", status: "Signed", total: 4500, engagement_id: "e1", source_doc_id: "p1" }),     // replaces the proposal
    row({ doc_type: "change_order", status: "Approved", total: 600, engagement_id: "e1" }),
    row({ doc_type: "change_order", status: "Pending Approval", total: 300, engagement_id: "e1" }),
    row({ doc_type: "proposal", status: "Accepted", total: 2500, engagement_id: "e2" }),
    row({ doc_type: "invoice", status: "Partially Paid", total: 2250, amount_paid: 1000, balance_due: 1250, due_date: "2026-12-10", engagement_id: "e1", payments: [{ paid_on: "2026-11-15", amount: 1000 }] }),
    row({ doc_type: "invoice", status: "Sent", total: 1000, balance_due: 900, retainage_amount: 100, due_date: "2026-10-20", engagement_id: "e2" }), // 41 days late
    row({ doc_type: "invoice", status: "Paid", total: 350, amount_paid: 350, balance_due: 0, due_date: "2026-11-01", payments: [{ paid_on: "2025-12-20", amount: 350 }] }), // company account
    row({ doc_type: "invoice", status: "Sent", total: 200, balance_due: 200, due_date: "2026-11-10" }), // company account, 20 days late
    row({ doc_type: "invoice", status: "Draft", total: 999, balance_due: 999 }),
    row({ doc_type: "invoice", status: "Void", total: 777, balance_due: 777 }),
  ];
  it("company totals", () => {
    const r = rollup(docs, today);
    expect(r.contracted).toBe(4500 + 600 + 2500);
    expect(r.invoiced).toBe(2250 + 1000 + 350 + 200);
    expect(r.collected).toBe(1350);
    expect(r.collectedThisYear).toBe(1000);
    expect(r.outstanding).toBe(1250 + 900 + 200);
    expect(r.overdue).toBe(1100);
    expect(r.overdueCount).toBe(2);
    expect(r.retainageHeld).toBe(100);
    expect(r.pendingValue).toBe(300);
    expect(r.aging).toEqual({ current: 1250, d1_30: 200, d31_60: 900, d60: 0 });
  });
  it("engagement lines include a Company Account row", () => {
    const lines = byEngagement(docs, today, ["e1", "e2", "e3"]);
    const e1 = lines.find((l) => l.engagementId === "e1")!;
    expect(e1.contractValue).toBe(5100);
    expect(e1.invoiced).toBe(2250);
    expect(e1.pctBilled).toBe(44.12);
    const acct = lines.find((l) => l.engagementId === null)!;
    expect(acct.invoiced).toBe(550);
    expect(acct.balance).toBe(200);
    expect(acct.overdue).toBe(true);
    expect(lines[lines.length - 1].engagementId).toBeNull();
    expect(lines.find((l) => l.engagementId === "e3")!.contractValue).toBe(0);
  });
  it("engagement scope only counts that engagement", () => {
    const r = rollup(docs.filter((d) => d.engagement_id === "e2"), today);
    expect(r.contracted).toBe(2500);
    expect(r.outstanding).toBe(900);
  });
});

describe("sanitizeHtml", () => {
  it("keeps allowed formatting", () => {
    expect(sanitizeHtml('<p>Hi <b>there</b> <em>you</em></p><ul><li>One</li></ul>')).toBe("<p>Hi <b>there</b> <em>you</em></p><ul><li>One</li></ul>");
  });
  it("strips scripts, handlers and bad links", () => {
    expect(sanitizeHtml('<p onclick="x()">A</p><script>alert(1)</script><img src=x onerror=alert(1)>')).toBe("<p>A</p>");
    expect(sanitizeHtml('<a href="javascript:alert(1)">x</a>')).toBe("<a>x</a>");
    expect(sanitizeHtml('<a href="jav&#x61;script:alert(1)">x</a>')).toBe("<a>x</a>");
    expect(sanitizeHtml('<a href="https://selahimpact.com">x</a>')).toBe('<a href="https://selahimpact.com" target="_blank" rel="noopener noreferrer">x</a>');
    expect(sanitizeHtml("<style>p{}</style>1 < 2")).toBe("1 &lt; 2");
  });
});

import { convertProposal, duplicateDoc } from "./convert";
import type { DocFull, OrgSettings } from "./types";
describe("convert + duplicate", () => {
  const org = { company_name: "Selah Consulting", default_terms: "Net 15", default_tax_rate: 0, default_valid_days: 30 } as OrgSettings;
  const prop: DocFull = {
    id: "p1", number: "PRO-1001", doc_type: "proposal", status: "Accepted", title: "T", company_id: "c", engagement_id: "e", contact_id: null, bill_to_address: null,
    issue_date: "2026-09-01", due_date: null, valid_until: null, terms: null, client_po: null, tax_rate: 0, retainage_pct: 0, summary: "<p>x</p>", notes: null,
    settings: {}, extras: {}, source_doc_id: null, sent_at: null,
    sections: [{ id: "s1", title: "Scope", sort: 0 }], lines: [{ id: "l1", section_id: "s1", item_no: null, service_id: null, code: null, description: "Audit", detail: null, qty: 1, rate: 4700, unit: "Each", is_reimbursable: false, sort: 0 }],
    discounts: [{ id: "d1", label: "Returning", kind: "percent", value: 5, scope: "document", enabled: true, sort: 0 }, { id: "d2", label: "Sec", kind: "amount", value: 100, scope: "s1", enabled: true, sort: 1 }],
    options: [{ id: "o1", description: "Workshop", detail: null, amount: 900, included: true, sort: 0 }, { id: "o2", description: "SOPs", detail: null, amount: 1350, included: false, sort: 1 }],
    payments: [{ id: "pay", paid_on: "2026-09-02", amount: 10, method: null, reference: null }], clauses: [],
  };
  it("proposal → invoice keeps the same total and links the source", () => {
    const pt = computeTotals(prop).total;
    const inv = convertProposal(prop, "invoice", org, [], "2026-11-30");
    expect(computeTotals(inv).total).toBe(pt);
    expect(inv.sections.map((s) => s.title)).toEqual(["Scope", "Selected Add-Ons"]);
    expect(inv.discounts.find((d) => d.label.startsWith("Sec"))!.scope).toBe(inv.sections[0].id);
    expect(inv.source_doc_id).toBe("p1");
    expect(inv.settings.show_contract_summary).toBe(true);
    expect(inv.extras.contract!.original).toBe(pt);
    expect(inv.payments).toEqual([]);
    expect(inv.id).toBeNull();
  });
  it("proposal → contract keeps the same total", () => {
    expect(computeTotals(convertProposal(prop, "contract", org, [], "2026-11-30")).total).toBe(computeTotals(prop).total);
  });
  it("duplicate clears number, status and payments", () => {
    const d = duplicateDoc(prop, "2026-11-30");
    expect([d.id, d.number, d.status, d.payments.length]).toEqual([null, null, "Draft", 0]);
    expect(d.lines[0].section_id).toBe(d.sections[0].id);
    expect(d.sections[0].id).not.toBe("s1");
    expect(computeTotals(d).total).toBe(computeTotals({ ...prop, payments: [] }).total);
  });
});
