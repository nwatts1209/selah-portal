import { describe, expect, it } from "vitest";
import { findAmount, findDue, suggestLinks } from "./capture";

const today = new Date(2026, 11, 10); // Thursday, Dec 10 2026
const data = {
  companies: [
    { id: "ra", name: "Ridgeway Auto Group", dba: null, aliases: ["Ridgeway Motors"] },
    { id: "cl", name: "Copperline Hauling", dba: null, aliases: [] },
    { id: "gone", name: "Ridgeway Old", deleted_at: "2026-01-01" },
  ],
  contacts: [
    { id: "tom", first_name: "Tom", last_name: "Reyes", company_id: "ra" },
    { id: "dana", first_name: "Dana", last_name: "Whitfield", company_id: "cl" },
    { id: "tom2", first_name: "Tom", last_name: "Baker", company_id: "cl" },
  ],
  engagements: [
    { id: "e1", company_id: "ra", name: "Implementation Phase 2", stage: "Implementation", updated_at: "2026-12-01" },
    { id: "e0", company_id: "ra", name: "Old Audit", stage: "Closed", updated_at: "2026-12-05" },
  ],
};

describe("suggestLinks", () => {
  it("reads the mockup note", () => {
    const r = suggestLinks("Call Tom @ Ridgeway Fri — Yard 2 phone lines look doubled. Ask for the carrier acct # → maybe $500/mo?", data, today);
    expect(r).toEqual({ contactId: "tom", companyId: "ra", engagementId: "e1", due: "2026-12-11", amount: 500, per: "mo" });
  });
  it("a full contact name brings their company", () => {
    const r = suggestLinks("ask dana whitfield about linen auto-renew 3/1", data, today);
    expect(r.contactId).toBe("dana"); expect(r.companyId).toBe("cl"); expect(r.due).toBe("2027-03-01"); expect(r.engagementId).toBeNull();
  });
  it("an ambiguous first name with no company links no one", () => {
    expect(suggestLinks("call Tom", data, today).contactId).toBeNull();
  });
  it("ignores deleted companies and finds nothing in plain notes", () => {
    expect(suggestLinks("random thought", data, today)).toEqual({ contactId: null, companyId: null, engagementId: null, due: null, amount: null, per: null });
  });
});

describe("findDue / findAmount", () => {
  it("dates", () => {
    expect(findDue("do it tomorrow", today)).toBe("2026-12-11");
    expect(findDue("thursday", today)).toBe("2026-12-17");
    expect(findDue("next week", today)).toBe("2026-12-14");
    expect(findDue("Jan 5", today)).toBe("2027-01-05");
  });
  it("amounts", () => {
    expect(findAmount("about $1.2k a year")).toEqual({ amount: 1200, per: "yr" });
    expect(findAmount("save 300/mo")).toEqual({ amount: 300, per: "mo" });
    expect(findAmount("$2,500")).toEqual({ amount: 2500, per: null });
  });
});
