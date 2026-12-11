import { describe, expect, it } from "vitest";
import { buildSections, hiddenCounts, moveSection, readyChecks, sectionOpen, stepOf } from "./report";
import type { Finding } from "./types";

const F = (x: Partial<Finding>): Finding => ({ id: "f", engagement_id: "e", title: "T", category: "Vendor & Bill", description: null, recommendation: "Do it", annual_impact: 100, one_time_cost: null,
  priority: "High", effort: null, status: "Recommended", client_visible: true, sort_order: 0, release_step: 1, proof_file_ids: ["x"], ...x });
const fs = [
  F({ id: "a", annual_impact: 500 }), F({ id: "b", category: "Process", annual_impact: 900, release_step: 2 }),
  F({ id: "c", category: "Process", annual_impact: 50, client_visible: false, internal_note: "secret" }), F({ id: "d", category: null, annual_impact: 10, status: "Declined" }),
];

describe("buildSections", () => {
  it("builds Summary, Scorecard, a section per category (biggest first) and Next Steps", () => {
    const s = buildSections(fs, null, { asClient: false, rule: "plan", payments: 2 });
    expect(s.map((x) => x.key)).toEqual(["summary", "scorecard", "cat:Process", "cat:Vendor & Bill", "next"]);
    expect(s[1].total).toBe(1450);
    expect(s[2]).toMatchObject({ name: "Process Findings", step: 2, total: 950 });
  });
  it("as client: only shared findings, no hidden sections", () => {
    const s = buildSections(fs, { hidden: ["next"] }, { asClient: true, rule: "paid", payments: 2 });
    expect(s.map((x) => x.key)).toEqual(["summary", "scorecard", "cat:Process", "cat:Vendor & Bill"]);
    expect(s[1].total).toBe(1400);
    expect(s[2]).toMatchObject({ step: 1, total: 900 });
  });
  it("keeps the saved order and puts new sections after it", () => {
    const s = buildSections(fs, { order: ["next", "summary"] }, { asClient: false, rule: "now", payments: 2 });
    expect(s.map((x) => x.key)).toEqual(["next", "summary", "scorecard", "cat:Process", "cat:Vendor & Bill"]);
    expect(s.every((x) => sectionOpen(x, 0))).toBe(true);
  });
});

describe("helpers", () => {
  it("steps, moves, checks and hidden counts", () => {
    expect([stepOf({ release_step: 5 }, "plan", 2), stepOf({ release_step: 5 }, "paid", 2), stepOf({ release_step: 5 }, "now", 2)]).toEqual([2, 1, 0]);
    expect(moveSection(["a", "b", "c"], "b", -1)).toEqual(["b", "a", "c"]);
    expect(moveSection(["a", "b"], "a", -1)).toEqual(["a", "b"]);
    const c = readyChecks([...fs, F({ id: "e", proof_file_ids: [], recommendation: " " })], { summary: "Hi" });
    expect(Object.fromEntries(c.map((x) => [x.key, x.ok]))).toEqual({ shared: true, proof: false, amount: true, rec: false, summary: true, next: false });
    expect(c.find((x) => x.key === "proof")!.detail).toBe("1 Missing");
    expect(hiddenCounts(fs)).toEqual({ findings: 1, notes: 1 });
  });
});
