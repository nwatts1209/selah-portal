import { describe, expect, it } from "vitest";
import { cleanRecipe, defaultRecipe, payOptionRows, quoteRecipe, recipeText } from "./recipe";
import { buildSchedule, cleanTerms, defaultTerms, type SavingsTerms, type SavingsVendor } from "./savings";
import { expandPackage, priceText, toService, withPackageItems } from "./services";
import { linesFromService, shareQuote } from "./docs/convert";

const R = defaultRecipe();

describe("pricing recipe: bill audit example", () => {
  // 6 bills at $500, $1,000/mo saved, 30% × 36 months, credited, in full 10% off, 12 payments, as you save 36.
  const q = quoteRecipe(R, 6, 1000);
  it("review fees, share, balance", () => {
    expect(q.review).toBe(3000);
    expect(q.share).toBe(10800);
    expect(q.credit).toBe(3000);
    expect(q.after).toBe(7800);
  });
  it("payment options", () => {
    expect(q.full).toBe(7020);
    expect(q.perPayment).toBe(650);
    expect(q.perSaveMonth).toBe(216.67);
  });
  it("no credit when turned off", () => {
    const off = quoteRecipe({ ...R, credit_fee: false }, 6, 1000);
    expect(off.after).toBe(10800);
    expect(off.perPayment).toBe(900);
  });
  it("credit never exceeds the share", () => {
    const small = quoteRecipe(R, 6, 100); // share $1,080 < fees $3,000
    expect(small.credit).toBe(1080);
    expect(small.after).toBe(0);
  });
  it("as you save length can differ from the share term", () => {
    expect(quoteRecipe({ ...R, options: { ...R.options, as_you_save: { on: true, months: 24 } } }, 6, 1000).perSaveMonth).toBe(325);
  });
  it("text and numbered options", () => {
    expect(recipeText(R)).toBe("$500/Bill + 30% × 36 Mo");
    expect(payOptionRows(R, q).map((o) => o.title)).toEqual(["Pay In Full", "Monthly", "As You Save"]);
    expect(payOptionRows({ ...R, options: { ...R.options, monthly: { on: false, payments: 12 } } }).map((o) => o.key)).toEqual(["full", "as_you_save"]);
  });
  it("cleans stored recipes", () => {
    expect(cleanRecipe(null)).toBeNull();
    const c = cleanRecipe({ fee_per_bill: "450", share_pct: 25, share_months: 24, options: { monthly: { payments: 6 } } })!;
    expect(c.fee_per_bill).toBe(450);
    expect(c.options.monthly.payments).toBe(6);
    expect(c.options.as_you_save.months).toBe(24);
    expect(c.credit_fee).toBe(true);
  });
});

describe("savings schedule: review fee credit spread evenly", () => {
  const vendor: SavingsVendor = { id: "v", engagement_id: "e", vendor: "Phone Co", category: null, was_monthly: 3000, now_monthly: 2000, one_time_credit: 0, status: "Verified", verified_on: null, notes: null, sort: 0 };
  const base: SavingsTerms = { ...defaultTerms("e", {}), bills_reviewed: 6, fee_per_bill: 500, review_fee: 3000, start_month: "2027-01-01" };
  const sum = (rows: { amount: number }[]) => Math.round(rows.reduce((a, r) => a + r.amount, 0) * 100) / 100;

  it("defaults are 30% · 36 months · 10% off, credit on", () => {
    expect([base.share_pct, base.share_months, base.upfront_discount_pct, base.credit_review_fee]).toEqual([30, 36, 10, true]);
  });
  it("in full: (share − credit) × (1 − discount)", () => {
    const rows = buildSchedule({ ...base, plan: "upfront" }, [vendor]);
    expect(rows).toHaveLength(1);
    expect(rows[0].feeCredit).toBe(3000);
    expect(rows[0].discount).toBe(780);
    expect(rows[0].amount).toBe(7020);
  });
  it("12 payments of $650, every payment gets the same credit", () => {
    const rows = buildSchedule({ ...base, plan: "monthly", payments: 12 }, [vendor]);
    expect(rows).toHaveLength(12);
    expect(new Set(rows.map((r) => r.amount))).toEqual(new Set([650]));
    expect(rows.every((r) => r.feeCredit === 250)).toBe(true);
  });
  it("as you save: 36 payments of $216.67, last absorbs rounding", () => {
    const rows = buildSchedule({ ...base, plan: "as_you_save", save_months: 36 }, [vendor]);
    expect(rows).toHaveLength(36);
    expect(rows[0].amount).toBe(216.67);
    expect(rows[0].label).toBe("Month 1 of 36");
    expect(sum(rows)).toBe(7800);
  });
  it("as you save can be longer than the share term", () => {
    const rows = buildSchedule({ ...base, plan: "as_you_save", save_months: 48 }, [vendor]);
    expect(rows).toHaveLength(48);
    expect(rows[0].amount).toBe(162.5);
    expect(sum(rows)).toBe(7800);
  });
  it("credit already used on earlier invoices is not applied twice", () => {
    const rows = buildSchedule({ ...base, plan: "monthly", payments: 12 }, [vendor], { months: 18, count: 6, creditBilled: false, feeCredited: 1500 });
    expect(rows).toHaveLength(6);
    expect(rows.every((r) => r.feeCredit === 250 && r.amount === 650)).toBe(true);
  });
  it("locked savings override the vendor total", () => {
    const rows = buildSchedule({ ...base, plan: "upfront", locked_monthly_savings: 1000 }, [{ ...vendor, now_monthly: 2500 }]);
    expect(rows[0].amount).toBe(7020);
  });
  it("cleanTerms keeps the as you save plan and its months", () => {
    const t = cleanTerms({ engagement_id: "e", plan: "as_you_save", save_months: "30", share_months: 36 });
    expect(t.plan).toBe("as_you_save");
    expect(t.save_months).toBe(30);
    expect(t.credit_review_fee).toBe(true);
  });
});

describe("packages", () => {
  const svc = (id: string, code: string, extra: Record<string, unknown>) => toService({ id, code, name: code, active: true, sort_order: 0, phases: [], ...extra });
  const ea = svc("ea", "EA-100", { kind: "Core Service", pricing_model: "Fixed Fee", price_min: 3500 });
  const br = svc("br", "BR-100", { kind: "Core Service", pricing_model: "Contingency", price_min: 500, pricing_recipe: R });
  const pk = svc("pk", "PK-100", { kind: "Package", pricing_model: "Fixed Fee", package_price: 5500 });
  const all = withPackageItems([ea, br, pk], [
    { package_id: "pk", item_id: "br", qty: 6, sort: 1 }, { package_id: "pk", item_id: "ea", qty: 1, sort: 0 },
  ]);
  const pkg = all.find((s) => s.id === "pk")!;

  it("expands into its items, priced separately, with the bundle discount", () => {
    const x = expandPackage(pkg, all);
    expect(x.parts.map((p) => [p.item.code, p.qty, p.rate, p.amount])).toEqual([["EA-100", 1, 3500, 3500], ["BR-100", 6, 500, 3000]]);
    expect(x.separate).toBe(6500);
    expect(x.price).toBe(5500);
    expect(x.discount).toBe(1000);
    expect(x.recipe?.share_pct).toBe(30);
  });
  it("price text", () => {
    expect(priceText(pkg)).toBe("$5,500");
    expect(priceText(br)).toBe("$500/Bill + 30% × 36 Mo");
  });
  it("no negative discount when the bundle costs more", () => {
    expect(expandPackage({ ...pkg, package_price: 9000 }, all).discount).toBe(0);
  });
});

describe("document builder", () => {
  const svc = (id: string, code: string, extra: Record<string, unknown>) => toService({ id, code, name: code, active: true, sort_order: 0, phases: [], ...extra });
  const ea = svc("ea", "EA-100", { kind: "Core Service", pricing_model: "Fixed Fee", price_min: 3500 });
  const br = svc("br", "BR-100", { kind: "Core Service", pricing_model: "Contingency", price_min: 500, pricing_recipe: R });
  const all = withPackageItems([ea, br, svc("pk", "PK-100", { kind: "Package", package_price: 5500 })],
    [{ package_id: "pk", item_id: "ea", qty: 1, sort: 0 }, { package_id: "pk", item_id: "br", qty: 6, sort: 1 }]);

  it("a recipe item adds the review fee line, the $0 share line and Payment Options", () => {
    const x = linesFromService("s", 0, br, all, 6);
    expect(x.lines.map((l) => [l.qty, l.rate])).toEqual([[6, 500], [1, 0]]);
    expect(x.share?.review_line_id).toBe(x.lines[0].id);
    const q = shareQuote({ lines: x.lines, extras: { savings_share: { ...x.share!, est_monthly: 1000 } } })!;
    expect([q.bills, q.quote.full, q.quote.perPayment, q.quote.perSaveMonth]).toEqual([6, 7020, 650, 216.67]);
  });
  it("a package adds its items plus the bundle discount and the share", () => {
    const x = linesFromService("s", 0, all.find((s) => s.id === "pk")!, all);
    expect(x.lines.map((l) => l.qty * l.rate)).toEqual([3500, 3000, -1000, 0]);
    expect(x.share?.review_line_id).toBe(x.lines[1].id);
  });
  it("anything else adds one line", () => {
    expect(linesFromService("s", 0, ea, all).lines).toHaveLength(1);
  });
});
