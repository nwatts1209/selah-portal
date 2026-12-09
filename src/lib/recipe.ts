/**
 * Pricing Recipe: how a catalog item like the Bill & Vendor Cost Audit is priced.
 * A review fee per bill (always charged, optionally credited), a share of verified savings for a number of months,
 * and the payment options the client chooses from. Pure functions shared by the catalog, documents and tests.
 */

export type PayOptionKey = "full" | "monthly" | "as_you_save";
export type PricingRecipe = {
  fee_per_bill: number;
  /** If savings are found, the review fees come off the share balance (spread evenly over the payments). */
  credit_fee: boolean;
  share_pct: number;
  share_months: number;
  options: {
    full: { on: boolean; discount_pct: number };
    monthly: { on: boolean; payments: number };
    as_you_save: { on: boolean; months: number };
  };
};

export const PAY_OPTIONS: { key: PayOptionKey; label: string }[] = [
  { key: "full", label: "Pay In Full" }, { key: "monthly", label: "Monthly" }, { key: "as_you_save", label: "As You Save" },
];

const r2 = (n: number) => Math.round(n * 100) / 100;
const num = (v: unknown, fb: number) => { const n = Number(v); return v == null || v === "" || !Number.isFinite(n) ? fb : n; };
const whole = (v: unknown, fb: number, max = 120) => Math.min(max, Math.max(1, Math.round(num(v, fb))));

/** Company defaults: $500 per bill, credited, 30% × 36 months, in full 10% off, 12 payments, as you save 36. */
export function defaultRecipe(org?: { default_review_fee?: number | null; default_savings_share?: number | null; default_share_months?: number | null; default_upfront_discount?: number | null }): PricingRecipe {
  const months = whole(org?.default_share_months, 36);
  return {
    fee_per_bill: num(org?.default_review_fee, 500), credit_fee: true, share_pct: num(org?.default_savings_share, 30), share_months: months,
    options: { full: { on: true, discount_pct: num(org?.default_upfront_discount, 10) }, monthly: { on: true, payments: 12 }, as_you_save: { on: true, months } },
  };
}

/** Normalizes a stored recipe (jsonb). Returns null when the item has none. */
export function cleanRecipe(v: unknown): PricingRecipe | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const opt = (o.options ?? {}) as Record<string, Record<string, unknown> | undefined>;
  const d = defaultRecipe();
  const months = whole(o.share_months, d.share_months);
  return {
    fee_per_bill: Math.max(0, num(o.fee_per_bill, d.fee_per_bill)), credit_fee: o.credit_fee !== false,
    share_pct: Math.min(100, Math.max(0, num(o.share_pct, d.share_pct))), share_months: months,
    options: {
      full: { on: opt.full?.on !== false, discount_pct: Math.min(100, Math.max(0, num(opt.full?.discount_pct, d.options.full.discount_pct))) },
      monthly: { on: opt.monthly?.on !== false, payments: whole(opt.monthly?.payments, d.options.monthly.payments) },
      as_you_save: { on: opt.as_you_save?.on !== false, months: whole(opt.as_you_save?.months, months) },
    },
  };
}

export type RecipeQuote = {
  review: number; share: number; credit: number; after: number;
  /** One payment, after the in-full discount. */
  full: number; fullDiscount: number;
  /** Each of the monthly payments. */
  perPayment: number;
  /** Each As You Save payment. */
  perSaveMonth: number;
};

/**
 * The math behind every option. Review fees come off the balance, so payments are just lower (no free months):
 * in full = (share − credit) × (1 − discount); monthly = (share − credit) ÷ payments; as you save = (share − credit) ÷ months.
 */
export function quoteRecipe(r: PricingRecipe, bills: number, monthlySavings: number): RecipeQuote {
  const review = r2(Math.max(0, bills) * r.fee_per_bill);
  const share = r2(Math.max(0, monthlySavings) * r.share_months * r.share_pct / 100);
  const credit = r.credit_fee ? Math.min(review, share) : 0;
  const after = r2(Math.max(0, share - credit));
  const fullDiscount = r2(after * r.options.full.discount_pct / 100);
  return {
    review, share, credit, after, full: r2(after - fullDiscount), fullDiscount,
    perPayment: r2(after / Math.max(1, r.options.monthly.payments)), perSaveMonth: r2(after / Math.max(1, r.options.as_you_save.months)),
  };
}

const money0 = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
/** Catalog price text: "$500/Bill + 30% × 36 Mo". */
export const recipeText = (r: PricingRecipe) => `${money0(r.fee_per_bill)}/Bill + ${+r.share_pct.toFixed(2)}% × ${r.share_months} Mo`;

/** The options the client can pick, numbered in order, with their headline numbers (Client Sees / Client Chooses). */
export function payOptionRows(r: PricingRecipe, q?: RecipeQuote): { key: PayOptionKey; title: string; terms: string; detail: string; amount?: number; monthly?: boolean }[] {
  const out: ReturnType<typeof payOptionRows> = [];
  if (r.options.full.on) out.push({ key: "full", title: "Pay In Full", terms: `${+r.options.full.discount_pct.toFixed(2)}% Off`, detail: "One Payment", amount: q?.full });
  if (r.options.monthly.on) out.push({ key: "monthly", title: "Monthly", terms: "No Discount", detail: `${r.options.monthly.payments} Payments`, amount: q?.perPayment, monthly: true });
  if (r.options.as_you_save.on) out.push({ key: "as_you_save", title: "As You Save", terms: "No Discount", detail: `${r.options.as_you_save.months} Payments`, amount: q?.perSaveMonth, monthly: true });
  return out;
}
