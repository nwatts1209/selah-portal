import { describe, expect, it } from "vitest";
import { nextActions, snoozeUntil, visibleActions } from "./nextActions";
import { blade, journey, stagePlan } from "./journey";

const T = "2026-12-09";

describe("nextActions", () => {
  it("builds each rule and sorts by urgency", () => {
    const list = nextActions({
      today: T,
      company: { id: "co", name: "Harbor", intakePct: 80, missing: ["Industry", "EIN"] },
      people: [{ id: "p1", name: "Maya Okafor", first: "Maya", email: "maya@x.example", lastDays: 41, key: true }, { id: "p2", name: "Luis", first: "Luis", email: null, lastDays: 3, key: true }],
      docs: [
        { id: "d1", number: "INV-1001", doc_type: "invoice", status: "Sent", issue_date: "2026-11-01", due_date: "2026-11-20", balance_due: 1700, total: 1700 },
        { id: "d2", number: "PRO-1002", doc_type: "proposal", status: "Sent", issue_date: "2026-11-25", due_date: null, balance_due: 0, total: 3900 },
        { id: "d3", number: "INV-1003", doc_type: "invoice", status: "Paid", issue_date: "2026-11-01", due_date: "2026-11-20", balance_due: 0, total: 100 },
      ],
      tasks: [{ id: "t1", title: "Send statements", status: "To Do", due_date: "2026-12-01", client_action: true, engagement_id: "e1" },
        { id: "t2", title: "Draft summary", status: "In Progress", due_date: "2026-12-05", client_action: false, engagement_id: "e1" },
        { id: "t3", title: "Later", status: "To Do", due_date: "2026-12-30", client_action: false, engagement_id: "e1" }],
      renewals: [{ id: "s1", name: "Cascade Waste", date: "2027-01-19", kind: "service", href: "/x" }, { id: "s2", name: "Far", date: "2027-06-01", kind: "service", href: "/x" }],
      engagements: [{ id: "e1", name: "Cost Audit", stage: "Audit", status: "Active", daysInStage: 30, planDays: 21 }],
      savings: [{ id: "v1", engagement_id: "e1", vendor: "Summit Telecom", status: "Estimated", stage: "Implementation", createdDays: 10 }],
      clientEmail: "luis@x.example", clientFirst: "Luis",
    });
    expect(list.map((a) => a.key.split(":")[0])).toEqual(["inv", "ctask", "task", "stall", "renew", "pro", "checkin", "verify", "intake"]);
    expect(list[0]).toMatchObject({ tone: "red", eyebrow: "Overdue 19 Days", text: "Follow Up On INV-1001 · $1,700", do: { kind: "href", href: "/documents?doc=d1" } });
    expect(list[1]).toMatchObject({ button: "Nudge Luis", do: { kind: "mail", to: "luis@x.example" } });
    expect(list[2].do).toEqual({ kind: "task-done", taskId: "t2" });
    expect(list.find((a) => a.key.startsWith("renew"))).toMatchObject({ eyebrow: "Renewal In 41 Days" });
    expect(list.find((a) => a.key.startsWith("checkin"))).toMatchObject({ text: "Check In With Maya Okafor", button: "Email Maya" });
    expect(list.find((a) => a.key.startsWith("intake"))?.text).toBe("Missing Industry, EIN");
  });
  it("nothing to suggest when all is well", () => {
    expect(nextActions({ today: T, company: { id: "c", name: "x", intakePct: 100, missing: [] } })).toEqual([]);
  });
  it("snooze and done hide actions", () => {
    const list = nextActions({ today: T, people: [{ id: "p", name: "A B", first: "A", email: null, lastDays: null, key: true }], company: { id: "c", name: "x", intakePct: 50, missing: [] } });
    expect(list).toHaveLength(2);
    const until = snoozeUntil(T);
    expect(until).toBe("2026-12-16");
    expect(visibleActions(list, [{ action_key: list[0].key, state: "snoozed", until }], T)).toHaveLength(1);
    expect(visibleActions(list, [{ action_key: list[0].key, state: "snoozed", until }], "2026-12-16")).toHaveLength(2);
    expect(visibleActions(list, [{ action_key: list[1].key, state: "done", until: null }], T)).toHaveLength(1);
  });
});

describe("journey + blade", () => {
  it("spreads the plan over start → target", () => {
    const p = stagePlan("2026-08-01", "2026-11-08"); // 99 days over 70 default work days
    expect(p.Lead).toBe(7);
    expect(p.Discovery + p.Audit + p.Recommendations + p.Implementation).toBeGreaterThanOrEqual(98);
  });
  it("marks done/current stages and late days", () => {
    const j = journey("Audit", [
      { stage: "Lead", entered_at: "2026-07-28" }, { stage: "Proposal", entered_at: "2026-08-04" },
      { stage: "Discovery", entered_at: "2026-08-14" }, { stage: "Audit", entered_at: "2026-09-01" },
    ], T);
    expect(j.current).toBe(3);
    expect(j.stages.map((s) => s.state)).toEqual(["done", "done", "done", "current", "todo", "todo", "todo"]);
    expect(j.stages[2]).toMatchObject({ actualDays: 18, lateDays: 4 });
    expect(j.stages[3].actualDays).toBe(99);
    expect(j.stages[3].lateDays).toBe(78);
    expect(j.stages[4].date).toBe("2026-09-22");
    const b = blade(j, 50);
    expect(b.segs).toHaveLength(6);
    expect(b.segs[2].late?.days).toBe(4);
    expect(b.tip).toBeGreaterThan(b.segs[3].left);
    expect(b.ticks).toHaveLength(6);
  });
});
