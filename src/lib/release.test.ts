import { describe, expect, it } from "vitest";
import { ALL_OPEN, isOpen, planSteps, releaseLevel } from "./release";

const inv = (total: number, paid: number) => ({ id: "i", total, amount_paid: paid, balance_due: total - paid });

describe("releaseLevel", () => {
  it("opens everything for Right Away, for a missing rule (before the migration) and after Release Now", () => {
    expect(releaseLevel({ rule: "now" })).toBe(ALL_OPEN);
    expect(releaseLevel({ rule: undefined })).toBe(ALL_OPEN);
    expect(releaseLevel({ rule: "paid", releasedAt: "2026-12-11T10:00:00Z", invoice: inv(100, 0) })).toBe(ALL_OPEN);
  });
  it("keeps When Paid locked until the invoice is paid in full", () => {
    expect(releaseLevel({ rule: "paid", invoice: null })).toBe(0);
    expect(releaseLevel({ rule: "paid", invoice: inv(12400, 6200) })).toBe(0);
    expect(releaseLevel({ rule: "paid", invoice: inv(12400, 12400) })).toBe(ALL_OPEN);
  });
  it("opens By Payment one step per paid part", () => {
    expect(releaseLevel({ rule: "plan", payments: 2, invoice: inv(12400, 0) })).toBe(0);
    expect(releaseLevel({ rule: "plan", payments: 2, invoice: inv(12400, 6199) })).toBe(0);
    expect(releaseLevel({ rule: "plan", payments: 2, invoice: inv(12400, 6200) })).toBe(1);
    expect(releaseLevel({ rule: "plan", payments: 3, invoice: inv(9000, 6000) })).toBe(2);
    expect(releaseLevel({ rule: "plan", payments: 3, invoice: inv(9000, 9000) })).toBe(ALL_OPEN);
  });
});

describe("planSteps / isOpen", () => {
  it("splits the invoice into equal paid / unpaid parts", () => {
    const s = planSteps("plan", 2, inv(12400, 6200), 1);
    expect(s.map((x) => [x.n, x.amount, x.paid, x.open])).toEqual([[1, 6200, true, true], [2, 6200, false, false]]);
    expect(planSteps("paid", 4, inv(500, 0), 0)).toHaveLength(1);
  });
  it("opens a finding when its step is at or below the level", () => {
    expect(isOpen(1, 1)).toBe(true);
    expect(isOpen(2, 1)).toBe(false);
    expect(isOpen(null, 0)).toBe(false);
    expect(isOpen(5, ALL_OPEN)).toBe(true);
  });
});
