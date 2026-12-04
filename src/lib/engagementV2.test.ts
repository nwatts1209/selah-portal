import { describe, expect, it } from "vitest";
import { buildActivity, docFamilies, engagementHealth, keyDates, moneySummary, savingsSummary, timelineSummary } from "./engagementV2";
import type { DocRow } from "./docs/types";
import type { Meeting } from "./types";

const doc = (o: Partial<DocRow> & Pick<DocRow, "id" | "number" | "doc_type">): DocRow => ({
  status: "Draft", title: null, company_id: "c", engagement_id: "e", issue_date: "2026-11-10", due_date: null, valid_until: null,
  total: 0, amount_paid: 0, balance_due: 0, retainage_amount: 0, source_doc_id: null, is_example: false, payments: [], ...o,
});
const today = "2026-12-04";

describe("moneySummary", () => {
  it("shows — when there is nothing to count", () => {
    expect(moneySummary([], today, null)).toMatchObject({ fee: null, billed: null, collected: null });
  });
  it("uses contracted value, invoices and payments", () => {
    const docs = [
      doc({ id: "p", number: "PRO-1", doc_type: "proposal", status: "Accepted", total: 1500 }),
      doc({ id: "i1", number: "INV-1", doc_type: "invoice", status: "Paid", total: 750, amount_paid: 750, source_doc_id: "p" }),
      doc({ id: "i2", number: "INV-2", doc_type: "invoice", status: "Draft", total: 750, balance_due: 750, source_doc_id: "p" }),
    ];
    expect(moneySummary(docs, today, 999)).toMatchObject({ fee: 1500, feeFromDocs: true, billed: 750, collected: 750 });
  });
  it("falls back to the fee typed on the engagement", () => {
    expect(moneySummary([], today, 1200)).toMatchObject({ fee: 1200, feeFromDocs: false });
  });
});

describe("savingsSummary", () => {
  it("splits found, approved and verified", () => {
    const s = savingsSummary([
      { status: "Identified", client_decision: null, annual_impact: 1000 },
      { status: "Approved", client_decision: null, annual_impact: 500 },
      { status: "Recommended", client_decision: "approved", annual_impact: 200 },
      { status: "Declined", client_decision: null, annual_impact: 9999 },
    ], [{ status: "Verified", was_monthly: 300, now_monthly: 200 }, { status: "Estimated", was_monthly: 50, now_monthly: 0 }]);
    expect(s).toMatchObject({ found: 1700, approved: 700, verified: 1200, approvedCount: 2, verifiedCount: 1 });
  });
  it("has no verified number without a savings tracker", () => {
    expect(savingsSummary([], []).verified).toBeNull();
    expect(savingsSummary([], []).found).toBeNull();
  });
});

describe("timelineSummary", () => {
  it("works out elapsed and days left", () => {
    const t = timelineSummary("2026-11-03", "2027-01-29", today);
    expect(t.daysTotal).toBe(87);
    expect(t.daysUsed).toBe(31);
    expect(t.daysLeft).toBe(56);
    expect(t.pct).toBe(36);
  });
  it("needs both dates for a percentage", () => {
    expect(timelineSummary(null, "2027-01-29", today).pct).toBeNull();
  });
});

describe("engagementHealth", () => {
  const base = { stage: "Audit", status: "Active", target: "2027-01-29", today, overdueInvoices: 0, stepIndex: 4, stepCount: 8, pctElapsed: 36, oldestWaitingDays: 2 };
  it("is on track by default", () => expect(engagementHealth(base).label).toBe("On Track"));
  it("flags overdue invoices", () => expect(engagementHealth({ ...base, overdueInvoices: 1 }).label).toBe("Needs Attention"));
  it("flags falling behind the clock", () => expect(engagementHealth({ ...base, pctElapsed: 90 }).label).toBe("Behind Pace"));
  it("respects closed and on hold", () => {
    expect(engagementHealth({ ...base, stage: "Closed" }).label).toBe("Closed");
    expect(engagementHealth({ ...base, status: "On Hold" }).label).toBe("On Hold");
  });
});

const labels = { meeting: "Meeting", invoice: "Invoice", question: "Question", questions: "Questions", task: "Task" };
const mtg = (o: Partial<Meeting>): Meeting => ({ id: "m", engagement_id: "e", company_id: "c", title: "Findings Meeting", meeting_type: null, scheduled_at: null, duration_minutes: null, location: null, attendees: null, summary: null, key_points: null, action_items: null, status: "Scheduled", ...o });

describe("keyDates", () => {
  it("lists the next 60 days in date order", () => {
    const k = keyDates({
      today, stage: "Audit", target: "2027-01-29", labels,
      meetings: [mtg({ scheduled_at: "2026-12-11T16:00:00Z" }), mtg({ id: "old", scheduled_at: "2026-11-05T16:00:00Z", status: "Completed" }), mtg({ id: "far", scheduled_at: "2027-06-01T16:00:00Z" })],
      docs: [doc({ id: "i", number: "INV-3", doc_type: "invoice", status: "Sent", total: 73.25, balance_due: 73.25, due_date: "2026-12-20" }),
        doc({ id: "late", number: "INV-2", doc_type: "invoice", status: "Sent", total: 10, balance_due: 10, due_date: "2026-11-20" })],
      sigs: [], questions: [{ status: "sent", sent_at: "2026-11-25T10:00:00Z", reminded_at: null }], tasks: [],
    });
    expect(k.map((x) => x.key)).toEqual(["i-late", "q-follow", "m-m", "i-i", "target"]);
    expect(k[0].label).toBe("Overdue");
  });
});

describe("buildActivity", () => {
  it("puts upcoming first, groups answers, skips meetings logged twice", () => {
    const a = buildActivity({
      now: "2026-12-04T12:00:00Z", labels: { question: "Question", questions: "Questions", file: "File", files: "Files" },
      comms: [{ id: "c1", kind: "email", subject: "Hi", from_name: "Marcus", from_email: null, to_text: null, occurred_at: "2026-12-02T10:00:00Z", preview: null, meeting_id: null, created_at: "2026-12-02T10:00:00Z" },
        { id: "c2", kind: "meeting", subject: "Kickoff", from_name: null, from_email: null, to_text: null, occurred_at: "2026-11-05T10:00:00Z", preview: null, meeting_id: "m0", created_at: "2026-11-05T10:00:00Z" }],
      meetings: [mtg({ id: "m0", title: "Kickoff", scheduled_at: "2026-11-05T10:00:00Z", status: "Completed" }), mtg({ id: "m1", scheduled_at: "2026-12-11T16:00:00Z" })],
      notes: [], messages: [{ id: "p", sender: "client", author_name: "Marcus Reyes", body: "Hello", created_at: "2026-12-03T09:00:00Z" }],
      questions: [{ id: "q1", prompt: "A?", status: "answered", answered_at: "2026-12-03T16:00:00Z", answered_by_name: "Marcus Reyes" }, { id: "q2", prompt: "B?", status: "answered", answered_at: "2026-12-03T16:05:00Z", answered_by_name: "Marcus Reyes" }],
      uploads: [], docs: [], sigs: [], tasks: [],
    });
    expect(a[0]).toMatchObject({ key: "m-m1", upcoming: true });
    expect(a.find((x) => x.source === "answers")?.title).toBe("Marcus Answered 2 Questions");
    expect(a.filter((x) => x.title === "Kickoff")).toHaveLength(1);
  });
});

describe("docFamilies", () => {
  it("groups proposal → contract → invoices, then change orders, savings share and other", () => {
    const rows = [
      doc({ id: "p", number: "PRO-1", doc_type: "proposal", status: "Accepted", total: 1500 }),
      doc({ id: "k", number: "CTR-1", doc_type: "contract", status: "Signed", source_doc_id: "p", issue_date: "2026-11-12" }),
      doc({ id: "i1", number: "INV-1", doc_type: "invoice", status: "Paid", total: 750, source_doc_id: "k", issue_date: "2026-11-12" }),
      doc({ id: "co", number: "CO-1", doc_type: "change_order", status: "Approved", source_doc_id: "k", issue_date: "2026-11-24" }),
      doc({ id: "s", number: "INV-9", doc_type: "invoice", status: "Sent", total: 73.25, issue_date: "2026-12-01" }),
      doc({ id: "o", number: "DOC-1", doc_type: "document", status: "Draft" }),
    ];
    const f = docFamilies(rows, new Set(["s"]), { main: "Main Agreement", agreement: (r) => r.number, changeOrders: "Change Orders", savingsShare: "Savings Share", other: "Other" });
    expect(f.rows.map((r) => [r.number, r.family, r.level])).toEqual([
      ["PRO-1", "fam-p", 0], ["CTR-1", "fam-p", 1], ["INV-1", "fam-p", 2], ["CO-1", "fam-co", 0], ["INV-9", "fam-share", 0], ["DOC-1", "fam-other", 0],
    ]);
    expect(f.rows[0].invoiced).toEqual({ invoiced: 750, total: 1500, full: false });
    expect(f.groups["fam-p"]).toBe("Main Agreement");
  });
});
