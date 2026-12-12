import { describe, expect, it } from "vitest";
import { addFound, doubleCounted, EMPTY_REVIEW, readLines, totals, markerColor, type Found } from "./billReview";
import type { LassoLine } from "./lasso";

let n = 0; const id = () => String(++n);
const L = (text: string, y: number): LassoLine => ({ text, x: 50, y, w: 600, h: 12 });

describe("bill review", () => {
  it("reads several lines, prices without $, and a line heading", () => {
    const f = readLines([L("LINE (555) 201-4410 · DANA R.", 10), L("Line Access Charge  35.00", 30), L("International Calling Pass  10.00", 50)], 1, id);
    expect(f.map((x) => [x.name, x.amount, x.kind, x.line])).toEqual([
      ["Line Access Charge", 35, "line", "LINE (555) 201-4410 · DANA R."],
      ["International Calling Pass", 10, "feature", "LINE (555) 201-4410 · DANA R."],
    ]);
  });
  it("splits '4 × 35.00 … 140.00' into 4 units", () => {
    const [f] = readLines([L("Business Unlimited Plan · 4 lines  Line Access 4 × 35.00  140.00", 10)], 1, id);
    expect([f.qty, f.amount]).toEqual([4, 35]);
    const r = addFound(EMPTY_REVIEW, [f], id);
    expect(r.items[0].units).toHaveLength(4);
  });
  it("groups the same charge from two lines and keeps each line's decision", () => {
    const a = readLines([L("Line Access Charge  35.00", 30)], 1, id, "Dana")[0];
    const b = readLines([L("Line Access Charge  35.00", 90)], 1, id, "Sam")[0];
    let r = addFound(EMPTY_REVIEW, [{ ...a, decision: "keep" } as Found], id);
    r = addFound(r, [{ ...b, decision: "unused" } as Found], id);
    r = addFound(r, [{ ...b, decision: "unused" } as Found], id); // same line again: skipped
    expect(r.items).toHaveLength(1);
    expect(r.items[0].units.map((u) => u.decision)).toEqual(["keep", "unused"]);
    const t = totals(r);
    expect([t.lassoMo, t.removeMo, t.newMo]).toEqual([70, 35, 35]);
    expect(markerColor(r.items[0].units)).toContain("red");
  });
  it("uses a typed-over Today and checks the bill total", () => {
    const f = readLines([L("Line Access Charge  35.00", 30)], 1, id)[0];
    const r = { ...addFound(EMPTY_REVIEW, [f], id), today_override: 100, bill_total: 50 };
    const t = totals(r);
    expect([t.todayMo, t.newMo, t.gap]).toEqual([100, 100, 15]);
  });
  it("warns when a plan and per-line charges look like the same money", () => {
    const p = readLines([L("Business Unlimited Plan 4 × 35.00  140.00", 10)], 1, id)[0];
    const a = readLines([L("Line Access Charge  35.00", 30)], 1, id)[0];
    expect(doubleCounted(addFound(EMPTY_REVIEW, [p, a], id))).not.toBeNull();
  });
});
