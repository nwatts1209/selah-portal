import { describe, expect, it } from "vitest";
import { isAnswered, msgTime, releasePlans, savingsSummary, setPortalTimeZone, shortDate, systemText, todos, trackerSteps } from "./derive";
import type { Portal, PortalFinding } from "./types";

const f = (o: Partial<PortalFinding>): PortalFinding => ({ id: "f", engagement_id: "e", title: "T", category: null, recommendation: null, annual_impact: 100, one_time_cost: null, status: "Identified", client_decision: null, client_decided_at: null, ...o });
const base: Portal = {
  contact: { id: "c", first_name: "Marcus", full_name: "Marcus Reyes", email: "m@x.test" }, company: { id: "co", name: "Co" },
  engagements: [], documents: [], findings: [], locked: [], questions: [], file_requests: [], files: [], meetings: [], messages: [],
  org: { consultantName: "Pat Lee", consultantTitle: null, phone: null, email: null }, choices: [],
};

describe("client portal rules", () => {
  it("adds up savings: total, in place, waiting", () => {
    const s = savingsSummary([f({ annual_impact: 100 }), f({ status: "Recommended", annual_impact: 50 }), f({ status: "Approved", annual_impact: 25 }), f({ status: "Implemented", annual_impact: 10 })]);
    expect(s).toMatchObject({ total: 185, inPlace: 10, waitingCount: 2, waitingAmount: 150 });
  });

  it("builds the To-Do list from what the client owes", () => {
    const p: Portal = {
      ...base,
      documents: [
        { id: "d1", number: "P-1", title: "Plan", doc_type: "proposal", status: "Sent", issue_date: null, due_date: null, total: 0, amount_paid: 0, balance_due: 0, sent_at: null, engagement_id: null, signUrl: "https://x/sign/t", needsMySignature: true, viewUrl: null, signed: false, completedAt: null },
        { id: "d2", number: "INV-1", title: "Deposit", doc_type: "invoice", status: "Sent", issue_date: null, due_date: "2026-12-15", total: 10, amount_paid: 0, balance_due: 10, sent_at: null, engagement_id: null, signUrl: null, needsMySignature: false, viewUrl: null, signed: false, completedAt: null },
        { id: "d3", number: "INV-2", title: "Paid", doc_type: "invoice", status: "Paid", issue_date: null, due_date: null, total: 10, amount_paid: 10, balance_due: 0, sent_at: null, engagement_id: null, signUrl: null, needsMySignature: false, viewUrl: null, signed: false, completedAt: null },
      ],
      questions: [{ id: "q", engagement_id: "e", prompt: "?", help: null, section: null, field_type: "text", options: [], unit: null, min_value: null, status: "sent", value: null, answered_at: null }],
      file_requests: [{ id: "r", engagement_id: null, label: "Bills", status: "open", received_at: null }, { id: "r2", engagement_id: null, label: "Old", status: "received", received_at: null }],
      findings: [f({}), f({ id: "g", client_decision: "approved", status: "Approved" })],
    };
    const t = todos(p);
    expect(t.map((x) => x.kind)).toEqual(["sign", "questions", "upload", "savings", "pay"]);
    expect(t[0]).toMatchObject({ href: "https://x/sign/t", external: true });
    expect(t[1].title).toBe("Answer 1 Quick Question");
    expect(t[2].title).toBe("Upload Bills");
    expect(t[4].title).toBe("Invoice INV-1 Is Due Dec 15");
  });

  it("shows tracker stages without Lead, with the current one marked", () => {
    const steps = trackerSteps({ id: "e", name: "E", stage: "Audit", status: "Active", start_date: null, target_end_date: "2027-01-15", closed_date: null, client_now: null, client_next: null, service: null, type: null, history: [{ stage: "Proposal", entered_at: "2026-11-03T12:00:00Z" }] });
    expect(steps.map((s) => s.label)).toEqual(["Proposal", "Discovery", "Audit", "Findings", "Changes", "Complete"]);
    expect(steps.map((s) => s.state)).toEqual(["done", "done", "now", "next", "next", "next"]);
    expect(steps[5].sub).toBe("Jan 15");
  });

  it("keeps calendar dates the same in every time zone and shows times in the visitor's zone", () => {
    setPortalTimeZone("Pacific/Kiritimati");
    expect(shortDate("2026-12-15")).toBe("Dec 15");
    setPortalTimeZone("America/Chicago");
    expect(msgTime("2026-12-02T15:30:00Z", new Date("2026-12-02T18:00:00Z"))).toBe("Today 9:30 AM");
    setPortalTimeZone("Not/AZone");
    expect(msgTime("2026-12-02T15:30:00Z", new Date("2026-12-02T18:00:00Z"))).toBe("Today 9:30 AM");
    setPortalTimeZone("UTC");
  });

  it("reads answers and system notes the friendly way", () => {
    expect(isAnswered(null)).toBe(false);
    expect(isAnswered([])).toBe(false);
    expect(isAnswered({ file_ids: [] })).toBe(false);
    expect(isAnswered(0)).toBe(true);
    expect(isAnswered("No")).toBe(true);
    expect(systemText({ id: "m", sender: "system", author_name: null, body: "Marcus Reyes approved: Lines", file_ids: [], created_at: "", read: true }, "Marcus Reyes")).toBe("You approved: Lines");
  });
});

describe("release plans", () => {
  it("groups locked findings by the payment that opens them", () => {
    const inv = { id: "i", number: "INV-1", title: null, doc_type: "invoice" as const, status: "Sent", issue_date: null, due_date: "2026-12-20", total: 1000, amount_paid: 500, balance_due: 500, sent_at: null, engagement_id: "e",
      signUrl: null, needsMySignature: false, viewUrl: null, signed: false, completedAt: null };
    const e = { id: "e", name: "E", stage: "Audit", status: "Active", start_date: null, target_end_date: null, closed_date: null, client_now: null, client_next: null, service: null, type: null, history: [],
      release: { rule: "plan" as const, payments: 2, level: 1, invoice_id: "i" } };
    const plans = releasePlans({ engagements: [e], documents: [inv], locked: [{ id: "a", engagement_id: "e", category: "Process", locked: true, release_step: 2 }, { id: "b", engagement_id: "e", category: null, locked: true, release_step: 9 }] });
    expect(plans).toHaveLength(1);
    expect(plans[0].steps.map((s) => [s.paid, s.opens])).toEqual([[true, 0], [false, 2]]);
  });
});
