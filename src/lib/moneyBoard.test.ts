import { describe, expect, it } from "vitest";
import { cashWeeks, moneyKpis, moneyRows, type MbDoc } from "./moneyBoard";

const doc = (x: Partial<MbDoc>): MbDoc => ({ id: "d1", number: "INV-1", doc_type: "invoice", status: "Sent", title: null, company_id: "c1", engagement_id: "e1",
  issue_date: "2026-11-01", due_date: "2026-12-20", total: 1000, amount_paid: 0, balance_due: 1000, payments: [], ...x });
const today = "2026-12-11";

describe("moneyRows", () => {
  it("shows a payment plan with what each payment opens", () => {
    const d = doc({ amount_paid: 500, balance_due: 500, payments: [{ paid_on: "2026-11-20", amount: 500 }] });
    const [r] = moneyRows([d], [{ id: "e1", name: "Audit", release_rule: "plan", release_payments: 2 }],
      [{ engagement_id: "e1", client_visible: true, release_step: 1 }, { engagement_id: "e1", client_visible: true, release_step: 2 }, { engagement_id: "e1", client_visible: false, release_step: 2 }], today);
    expect(r.gate).toBe(true);
    expect(r.state).toBe("partial");
    expect(r.steps.map((s) => [s.paid, s.opens, s.when])).toEqual([[true, 1, "2026-11-20"], [false, 1, "2026-12-20"]]);
    expect(r.locked).toBe(1);
  });
  it("plain invoices list payments then the balance, and late ones sort first", () => {
    const rows = moneyRows([doc({ id: "a", engagement_id: null }), doc({ id: "b", engagement_id: null, due_date: "2026-12-01" }), doc({ id: "v", status: "Void" })], [], [], today);
    expect(rows.map((r) => r.doc.id)).toEqual(["b", "a"]);
    expect(rows[0]).toMatchObject({ state: "late", daysLate: 10, gate: false });
    expect(rows[1].steps).toEqual([{ n: 1, label: "Amount Due", amount: 1000, paid: false, when: "2026-12-20", opens: null }]);
  });
  it("only the gate invoice carries the plan; Right Away engagements have none", () => {
    const rows = moneyRows([doc({ id: "a" }), doc({ id: "b", issue_date: "2026-12-01" })], [{ id: "e1", name: "x", release_rule: "paid" }], [], today);
    expect(rows.find((r) => r.doc.id === "b")!.gate).toBe(true);
    expect(rows.find((r) => r.doc.id === "a")!.gate).toBe(false);
    expect(moneyRows([doc({})], [{ id: "e1", name: "x", release_rule: "now" }], [], today)[0].gate).toBe(false);
  });
});

describe("moneyKpis and cashWeeks", () => {
  it("adds up the year, owed, overdue and the weeks ahead", () => {
    const rows = moneyRows([
      doc({ id: "a", engagement_id: null, total: 1000, amount_paid: 1000, balance_due: 0, payments: [{ paid_on: "2026-03-01", amount: 1000 }] }),
      doc({ id: "b", engagement_id: null, due_date: "2026-12-01", balance_due: 400, amount_paid: 600, payments: [{ paid_on: "2025-12-30", amount: 600 }] }),
      doc({ id: "c", engagement_id: null, due_date: "2026-12-26", issue_date: "2025-12-01" }),
    ], [], [], today);
    expect(moneyKpis(rows, today)).toEqual({ billedYear: 2000, collectedYear: 1000, owed: 1400, overdue: 1, overdueAmt: 400, waiting: 0 });
    expect(cashWeeks(rows, today).map((w) => w.amount)).toEqual([400, 0, 1000, 0]);
  });
});
