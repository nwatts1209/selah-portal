/** Sample rows for the Engagement Dashboard tests (mirrors design/mockups/engagement-v2.html). Never shown to users. */
import { cleanRaw, type DashRaw } from "./dashboardData";

const F = (id: string, title: string, category: string, status: string, annual: number, created: string, decision: string | null = null, decided: string | null = null) =>
  ({ id, title, category, status, annual_impact: annual, one_time_cost: 0, client_decision: decision, client_decided_at: decided, client_visible: true, created_at: `${created}T15:00:00Z` });

export function sampleRaw(today = "2026-12-04"): DashRaw {
  return cleanRaw({
    today,
    engagement: { id: "e1", name: "Vendor & Telecom Cost Review", fee_type: "Fixed + Contingency", fee_amount: "1500", contingency_pct: "25", start_date: "2026-11-03",
      target_end_date: "2027-01-29", estimated_savings: "24000", created_at: "2026-10-28T12:00:00Z" },
    terms: { share_pct: "25", share_months: "12" },
    findings: [
      F("f1", "Idle AT&T Lines", "Telecom", "Approved", 4752, "2026-11-12", "approved", "2026-11-26T18:00:00Z"),
      F("f2", "Merchant Rate Above Benchmark", "Merchant Processing", "Approved", 8268, "2026-11-20", "approved", "2026-12-01T16:00:00Z"),
      F("f3", "Unused Microsoft Seats", "Software", "Recommended", 3552, "2026-11-25"),
      F("f4", "Spectrum Promo Expired", "Internet", "Implemented", 2160, "2026-11-14"),
      F("f5", "Waste Pickup Overbilled", "Waste", "Identified", 1296, "2026-12-01"),
      F("f6", "Copier Lease Auto-Renew", "Equipment Lease", "Identified", 1860, "2026-12-02"),
      F("f7", "Duplicate Fax Line", "Telecom", "Declined", 480, "2026-11-18"),
    ],
    documents: [
      { id: "d1", number: "PRO-1009", doc_type: "proposal", status: "Accepted", title: "Proposal", total: "1500", amount_paid: 0, balance_due: 0, issue_date: "2026-10-30", due_date: null, valid_until: null, extras: {}, created_at: "2026-10-30T12:00:00Z" },
      { id: "d2", number: "CTR-1004", doc_type: "contract", status: "Signed", title: "Agreement", total: "1500", amount_paid: 0, balance_due: 0, issue_date: "2026-11-01", due_date: null, valid_until: null, extras: {}, created_at: "2026-11-01T12:00:00Z" },
      { id: "d3", number: "INV-1012", doc_type: "invoice", status: "Paid", title: "Deposit", total: "750", amount_paid: "750", balance_due: "0", issue_date: "2026-11-03", due_date: "2026-11-10", valid_until: null, extras: { deposit: true }, created_at: "2026-11-03T12:00:00Z" },
      { id: "d4", number: "INV-1017", doc_type: "invoice", status: "Sent", title: "Savings Share", total: "73.25", amount_paid: "0", balance_due: "73.25", issue_date: "2026-12-01", due_date: "2026-12-20", valid_until: null, extras: {}, created_at: "2026-12-01T12:00:00Z" },
      { id: "d5", number: "INV-1015", doc_type: "invoice", status: "Draft", title: "Remaining Fee", total: "750", amount_paid: "0", balance_due: "750", issue_date: "2026-12-11", due_date: "2026-12-25", valid_until: null, extras: {}, created_at: "2026-12-02T12:00:00Z" },
      { id: "d6", number: "CO-1001", doc_type: "change_order", status: "Sent", title: "Add Waste Review", total: "250", amount_paid: 0, balance_due: 0, issue_date: "2026-12-02", due_date: null, valid_until: null, extras: {}, created_at: "2026-12-02T12:00:00Z" },
    ],
    payments: [{ id: "p1", document_id: "d3", paid_on: "2026-11-06", amount: "750" }],
    vendors: [
      { id: "v1", vendor: "AT&T Business", category: "Telecom", was_monthly: "1290", now_monthly: "925", one_time_credit: 0, status: "Verified", verified_on: "2026-11-28", created_at: "2026-11-12T12:00:00Z" },
      { id: "v2", vendor: "Spectrum Business", category: "Internet", was_monthly: "540", now_monthly: "360", one_time_credit: 0, status: "Verified", verified_on: "2026-12-02", created_at: "2026-11-14T12:00:00Z" },
      { id: "v3", vendor: "Heartland", category: "Merchant Processing", was_monthly: "3810", now_monthly: "3121", one_time_credit: 0, status: "Estimated", verified_on: null, created_at: "2026-11-20T12:00:00Z" },
    ],
    questions: [
      ...["Telecom", "Telecom", "Merchant", "Software", "Software", "Waste"].map((s, i) => ({ id: `qa${i}`, status: "answered", section: s, audience: i % 2 ? "Office Manager" : "Owner",
        prompt: ["How many phone lines are in use?", "Who is the carrier contact?", "Monthly card volume?", "How many people sign in to Microsoft?", "Any Adobe licenses?", "Pickups per week?"][i],
        answered_at: `2026-11-${String(20 + i).padStart(2, "0")}T17:00:00Z`, answered_by_name: i % 2 ? "Dana Price" : "Marcus Reyes", sent_at: "2026-11-18T12:00:00Z", created_at: "2026-11-17T12:00:00Z" })),
      ...[0, 1, 2, 3].map((i) => ({ id: `qw${i}`, status: "sent", section: "Contracts", audience: "Owner", prompt: `Contract question ${i + 1}`, answered_at: null, answered_by_name: null, sent_at: "2026-12-01T12:00:00Z", created_at: "2026-11-30T12:00:00Z" })),
      ...[0, 1].map((i) => ({ id: `qd${i}`, status: "draft", section: "Insurance", audience: null, prompt: `Insurance question ${i + 1}`, answered_at: null, answered_by_name: null, sent_at: null, created_at: "2026-12-02T12:00:00Z" })),
    ],
    meetings: [
      { id: "m1", title: "Kickoff Call", meeting_type: "Kickoff", scheduled_at: "2026-11-04T15:00:00Z", duration_minutes: 45, status: "Done" },
      { id: "m2", title: "Bill Walkthrough", meeting_type: "Working Session", scheduled_at: "2026-11-19T16:00:00Z", duration_minutes: 60, status: "Done" },
      { id: "m3", title: "Findings Meeting", meeting_type: "Findings Review", scheduled_at: "2026-12-11T16:00:00Z", duration_minutes: 60, status: "Scheduled" },
    ],
    comms: [{ id: "c1", kind: "email", subject: "Re: AT&T bills for October", from_name: "Marcus Reyes", occurred_at: "2026-11-21T14:00:00Z" }],
    messages: [{ id: "pm1", sender: "client", author_name: "Marcus Reyes", body: "Uploaded the Heartland statements for Sep and Oct.", created_at: "2026-12-03T19:00:00Z" }],
    stages: [{ stage: "Discovery", entered_at: "2026-11-03T12:00:00Z" }, { stage: "Audit", entered_at: "2026-11-24T12:00:00Z" }],
  });
}

/** A brand-new engagement: nothing logged yet. Every tile must show an empty state, never made-up numbers. */
export function emptyRaw(today = "2026-12-04"): DashRaw {
  return cleanRaw({ today, engagement: { id: "e0", name: "New", fee_type: null, fee_amount: null, contingency_pct: null, start_date: null, target_end_date: null, estimated_savings: null, created_at: null } });
}
