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
