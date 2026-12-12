import { describe, expect, it } from "vitest";
import { inside, lassoText, lastAmount, type Pt, type TextItem } from "./lasso";
import { guessBillType, nextCheck } from "./billChecks";

const square: Pt[] = [[0, 0], [100, 0], [100, 100], [0, 100]];
const it_ = (str: string, x: number, y: number): TextItem => ({ str, x, y, w: 30, h: 10 });

describe("lasso", () => {
  it("knows inside from outside", () => {
    expect(inside([50, 50], square)).toBe(true);
    expect(inside([150, 50], square)).toBe(false);
  });
  it("joins the circled words into lines", () => {
    const items = [it_("$412.60", 60, 20), it_("Fuel", 5, 20), it_("Total", 5, 60), it_("Outside", 200, 20)];
    expect(lassoText(square, items)).toBe("Fuel $412.60\nTotal");
  });
  it("finds the last amount", () => {
    expect(lastAmount("Fuel 18% $412.60")).toBe(412.6);
    expect(lastAmount("8 Yd $1,640.00 then $95")).toBe(95);
    expect(lastAmount("no money here")).toBeNull();
  });
  it("reads amounts printed without a dollar sign", () => {
    expect(lastAmount("Line Access Charge 35.00")).toBe(35);
    expect(lastAmount("Cloud Backup 2TB 9.99")).toBe(9.99);
    expect(lastAmount("Business Plan 4 x 35.00 1,140.00")).toBe(1140);
  });
  it("does not mistake percents, dates or phone numbers for money", () => {
    expect(lastAmount("Fuel 18.50% surcharge")).toBeNull();
    expect(lastAmount("Line (555) 201-4410 · Oct 12")).toBeNull();
    expect(lastAmount("Period 10.12.2026")).toBeNull();
  });
});

describe("bill checks", () => {
  it("guesses the bill type from the name", () => {
    expect(guessBillType("Tri-County Hauling Oct 2026.pdf")).toBe("waste");
    expect(guessBillType("Verizon Wireless.pdf")).toBe("telecom");
    expect(guessBillType("scan_0042.pdf")).toBe("general");
  });
  it("cycles a check", () => {
    expect(nextCheck(undefined)).toBe("ok");
    expect(nextCheck("ok")).toBe("problem");
    expect(nextCheck("problem")).toBeUndefined();
  });
});
