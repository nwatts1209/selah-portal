import { describe, expect, it } from "vitest";
import { answerText, cleanNumber, lookOff, mustBeExactNumber, savesParts } from "./questions";

const q = (id: string, saves_to: string, value: unknown, unit = "lines") => ({ id, field_type: "number" as const, saves_to, value, unit, status: "answered" as const });

describe("questions", () => {
  it("lines, users, seats and licenses must be Exact Number", () => {
    expect(mustBeExactNumber({ prompt: "How many phone lines do you pay for?" })).toBe(true);
    expect(mustBeExactNumber({ prompt: "How many people log in?", unit: "users" })).toBe(true);
    expect(mustBeExactNumber({ prompt: "Which internet provider are you with?" })).toBe(false);
    expect(mustBeExactNumber({ prompt: "Anything about your bills that surprised you?" })).toBe(false);
  });

  it("number answers are whole and at least the minimum", () => {
    expect(cleanNumber("number", "14", 0)).toEqual({ value: 14 });
    expect(cleanNumber("number", "1.5", 0)).toEqual({ error: "Please enter a whole number." });
    expect(cleanNumber("number", "-1", null)).toEqual({ error: "Please enter 0 or more." });
    expect(cleanNumber("money", "$1,240.50", 0)).toEqual({ value: 1240.5 });
    expect(cleanNumber("number", "", 0)).toEqual({ value: null });
  });

  it("flags an in-use count that doesn't match the billed count for the same vendor", () => {
    const flags = lookOff([q("a", "Vendor › Verizon › Lines Billed", 14), q("b", "Vendor › Verizon › Lines In Use", 8), q("c", "Vendor › AT&T › Lines In Use", 3)]);
    expect(flags).toEqual({ b: "6 lines paid for but not in use" });
    expect(lookOff([q("a", "Software > M365 > Licenses", 10, "users"), q("b", "Software > M365 > Active Users", 12, "users")])).toEqual({ b: "2 users more in use than billed" });
    expect(lookOff([q("a", "Vendor › Verizon › Lines Billed", 8), q("b", "Vendor › Verizon › Lines In Use", 8)])).toEqual({});
  });

  it("reads answers as plain text", () => {
    expect(answerText({ field_type: "number", unit: "lines", value: 14 })).toBe("14 lines");
    expect(answerText({ field_type: "multiselect", unit: null, value: ["QuickBooks", "Jobber"] })).toBe("QuickBooks, Jobber");
    expect(answerText({ field_type: "text", unit: null, value: "" })).toBe("");
    expect(savesParts("Vendor › Verizon › Lines Billed")).toEqual(["Vendor", "Verizon", "Lines Billed"]);
  });
});
