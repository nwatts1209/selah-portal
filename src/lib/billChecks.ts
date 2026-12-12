/**
 * Research Bench bill checklists: what to look for on each kind of bill.
 * Drawn from design/research/cost-audit-services.md (the common errors expense-audit firms find per category).
 */
export type BillType = { key: string; label: string; match: RegExp; checks: { key: string; label: string }[] };

const c = (key: string, label: string) => ({ key, label });

export const BILL_TYPES: BillType[] = [
  { key: "telecom", label: "Phone & Internet", match: /phone|telecom|internet|wireless|mobile|cell|verizon|at&t|att|t-mobile|comcast|spectrum|cox|lumen|fiber/i, checks: [
    c("lines", "Every Line Is Still In Use"), c("discount", "Promised Discounts Still Applied"), c("surcharge", "Surcharges & Fees Make Sense"),
    c("dupes", "No Duplicate Lines Or Services"), c("plan", "Plan Fits What They Use"), c("term", "Contract End Date Known"),
  ] },
  { key: "utilities", label: "Utilities", match: /electric|power|energy|gas|water|sewer|utility|utilities/i, checks: [
    c("rate", "Right Rate Class / Tariff"), c("estimated", "Readings Are Actual, Not Estimated"), c("meter", "Meter Numbers Match"),
    c("sewer", "Sewer Not Billed On All Water"), c("demand", "Demand Charge Makes Sense"), c("tax", "Sales Tax Exemptions Applied"),
  ] },
  { key: "waste", label: "Waste & Recycling", match: /waste|trash|hauling|recycl|disposal|dumpster|garbage|refuse/i, checks: [
    c("size", "Container Size Fits Need"), c("pickups", "Pickups Match Real Use"), c("fuel", "Fuel Surcharge Near Market"),
    c("maint", "No Fees On Hauler-Owned Bins"), c("extra", "Extra Pickups Were Real"), c("renew", "Auto-Renewal Date Known"),
  ] },
  { key: "merchant", label: "Card Processing", match: /merchant|processing|card|stripe|square|clover|payment|statement/i, checks: [
    c("pricing", "Pricing Type Known (Tiered Or Pass-Through)"), c("nonqual", "Few Non-Qualified Charges"), c("pci", "PCI / Batch / Statement Fees Fair"),
    c("rate", "Effective Rate Under Market"), c("code", "Right Business Code (MCC)"),
  ] },
  { key: "print", label: "Copiers & Printing", match: /copier|print|xerox|canon|ricoh|konica|sharp|lease/i, checks: [
    c("escalator", "No Hidden Price Escalator"), c("cpp", "Cost Per Page Fair"), c("size", "Machine Size Fits Volume"), c("meter", "Meter Reads Match"),
  ] },
  { key: "uniforms", label: "Uniforms & Linen", match: /uniform|linen|cintas|aramark|unifirst|mats|towel/i, checks: [
    c("increase", "No Automatic Price Increases"), c("fees", "Environmental / Lost Item Fees Fair"), c("creep", "No Items Added Without Asking"), c("renew", "Renewal Date Known"),
  ] },
  { key: "parcel", label: "Shipping", match: /ups|fedex|usps|dhl|shipping|parcel|freight/i, checks: [
    c("surcharge", "Surcharges Applied Correctly"), c("late", "Late-Delivery Credits Claimed"), c("dim", "Package Size / Zone Right"), c("discount", "Discounts Keep Up With Increases"),
  ] },
  { key: "maintenance", label: "Equipment Service", match: /maintenance|service agreement|hvac|elevator|repair|equipment/i, checks: [
    c("markup", "Parts / Labor / Travel Markups Fair"), c("sla", "Response Times Written Down"), c("cpi", "No Surprise Yearly Increase"), c("renew", "Auto-Renewal Date Known"),
  ] },
  { key: "insurance", label: "Insurance", match: /insurance|policy|premium|liability|workers comp|carrier/i, checks: [
    c("overlap", "No Overlapping Coverage"), c("class", "Right Job Class Codes"), c("payroll", "Payroll / Sales Numbers Current"), c("shopped", "Renewal Was Shopped"),
  ] },
  { key: "general", label: "Any Bill", match: /.^/, checks: [
    c("math", "Line Items Add Up"), c("rates", "Rates Match The Contract"), c("fees", "No Unexplained Fees"), c("dupes", "No Duplicate Charges"), c("term", "Contract End Date Known"),
  ] },
];

export const billType = (key: string | null | undefined) => BILL_TYPES.find((t) => t.key === key) ?? BILL_TYPES[BILL_TYPES.length - 1];

/** Best guess at the kind of bill from its file name (and the vendor / category if known). */
export function guessBillType(...hints: (string | null | undefined)[]): string {
  const text = hints.filter(Boolean).join(" ");
  return BILL_TYPES.find((t) => t.match.test(text))?.key ?? "general";
}

export type CheckState = "ok" | "problem";
/** Tap cycles Not Checked → OK → Problem → Not Checked. */
export const nextCheck = (s: CheckState | undefined): CheckState | undefined => (s === undefined ? "ok" : s === "ok" ? "problem" : undefined);
