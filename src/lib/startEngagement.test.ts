import { describe, expect, it } from "vitest";
import { buildProposal, defaultName, depositAmount, depositInvoice, feeFields, groupServices, targetEnd } from "./startEngagement";
import { blankDoc } from "./docs/convert";
import { toService } from "./services";
import type { LibraryClause, OrgSettings } from "./docs/types";

const org = { company_name: "Selah", default_tax_rate: 0, default_valid_days: 30, signer_name: "N", signer_title: "Owner" } as OrgSettings;
const s = (id: string, name: string, model: string, min: number | null, weeks: number | null, extra: Record<string, unknown> = {}) =>
  toService({ id, name, pricing_model: model, price_min: min, duration_max_weeks: weeks, duration_label: weeks ? `${weeks} Weeks` : "As Needed", deliverables: [`${name} report`, "Shared"], not_included: [], phases: [], kind: "Core Service", ...extra });
const A = s("a", "Vendor Review", "Contingency", 1500, 6, { contingency_pct: 25 });
const B = s("b", "Ops Audit", "Fixed Fee", 4500, 8);
const H = s("h", "Consulting", "Hourly", 150, null);
const lib: LibraryClause[] = [{ id: "k1", title: "Payment", category: null, body: "<p>Pay</p>", default_included: true, sort: 1, active: true }, { id: "k2", title: "Other", category: null, body: "x", default_included: false, sort: 2, active: true }];

describe("start engagement builders", () => {
  it("groups into one engagement or one per service", () => {
    expect(groupServices(["a", "b"], true)).toEqual([["a", "b"]]);
    expect(groupServices(["a", "b"], false)).toEqual([["a"], ["b"]]);
    expect(groupServices([], false)).toEqual([[]]);
  });
  it("names and dates", () => {
    expect(defaultName({ name: "Ridgeline HVAC Services" }, [A])).toBe("Ridgeline — Vendor Review");
    expect(defaultName({ name: "Ridgeline HVAC", dba: "Ridge Air" }, [A, B, H])).toBe("Ridge — Vendor Review + 2 More");
    expect(targetEnd("2026-12-07", [A, B])).toBe("2027-02-01");
    expect(targetEnd(null, [A])).toBeNull();
  });
  it("fees for a bundle", () => {
    expect(feeFields([B])).toMatchObject({ fee_type: "Fixed Fee", fee_amount: 4500 });
    expect(feeFields([A, B])).toMatchObject({ fee_type: "Hybrid", fee_amount: 6000, contingency_pct: 25 });
  });
  it("bundled proposal: a section per service, agreement terms, deposit on fixed fees only", () => {
    const d = buildProposal(blankDoc("proposal", org, lib, "2026-12-02"), [A, B, H], { title: "Cost Review", agreement: true, deposit: true, library: lib });
    expect(d.sections.map((x) => x.title)).toEqual(["Vendor Review", "Ops Audit", "Consulting"]);
    expect(d.lines.map((l) => l.section_id)).toEqual(d.sections.map((x) => x.id));
    expect(d.clauses.map((c) => c.title)).toEqual(["Payment"]);
    expect(d.settings.as_agreement).toBe(true);
    expect(d.extras.inclusions).toEqual(["Vendor Review report", "Shared", "Ops Audit report", "Consulting report"]);
    expect(d.extras.deposit_on_sign).toEqual({ pct: 50, service_ids: ["a", "b"] });
    expect(depositAmount(d)).toBe(3000);
  });
  it("hourly-only proposal has no deposit", () => {
    const d = buildProposal(blankDoc("proposal", org, lib, "2026-12-02"), [H], { title: "X", agreement: false, deposit: true, library: lib });
    expect(d.extras.deposit_on_sign).toBeUndefined();
    expect(d.sections).toHaveLength(1);
    expect(d.clauses).toEqual([]);
  });
  it("deposit invoice from a signed proposal", () => {
    const d = buildProposal(blankDoc("proposal", org, lib, "2026-12-02"), [A, B], { title: "Cost Review", agreement: false, deposit: true, library: lib });
    const inv = depositInvoice({ ...d, id: "p1", number: "PRO-1012", company_id: "co" }, org, "2026-12-10")!;
    expect(inv.doc_type).toBe("invoice");
    expect(inv.source_doc_id).toBe("p1");
    expect(inv.extras.deposit).toBe(true);
    expect(inv.lines).toHaveLength(1);
    expect(inv.lines[0].rate).toBe(3000);
    expect(inv.due_date).toBe("2026-12-10");
    expect(depositInvoice({ ...d, id: null }, org, "2026-12-10")).toBeNull();
  });
});
