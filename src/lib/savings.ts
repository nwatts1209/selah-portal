/** Bill audit Savings Tracker: terms, vendor savings and the billing schedule. Pure functions shared by server and client. */

export type SavingsPlan = "monthly" | "periodic" | "upfront";
export type SavingsTerms = {
  engagement_id: string; review_fee: number; share_pct: number; share_months: number; start_month: string | null;
  plan: SavingsPlan; cadence_months: number; upfront_discount_pct: number; share_on_credits: boolean; credit_review_fee: boolean;
};
export type SavingsVendor = {
  id: string; engagement_id: string; vendor: string; category: string | null; was_monthly: number; now_monthly: number;
  one_time_credit: number; status: "Estimated" | "Verified"; verified_on: string | null; notes: string | null; sort: number;
};
export type SavingsInvoice = {
  id: string; period_index: number; document_id: string | null; amount: number; label: string | null; start_month: string | null;
  months_covered: number; credit_share: number; fee_credit: number; number?: string | null; status?: string | null;
};
/** What earlier invoices already covered. */
export type Billed = { months: number; creditBilled: boolean; feeCredited: number };
export const NOTHING_BILLED: Billed = { months: 0, creditBilled: false, feeCredited: 0 };
export function billedSoFar(invoices: SavingsInvoice[]): Billed {
  const live = invoices.filter((i) => i.document_id);
  return { months: live.reduce((a, i) => a + (Number(i.months_covered) || 0), 0), creditBilled: live.some((i) => Number(i.credit_share) > 0), feeCredited: live.reduce((a, i) => a + (Number(i.fee_credit) || 0), 0) };
}
export type ScheduleRow = {
  index: number; label: string; month: string; months: number;
  shareAmount: number; creditShare: number; discount: number; feeCredit: number; amount: number;
};

export const PLANS: { key: SavingsPlan; label: string }[] = [
  { key: "monthly", label: "Monthly" }, { key: "periodic", label: "Every Few Months" }, { key: "upfront", label: "All Up Front" },
];
export const VENDOR_CATEGORIES = ["Merchant Processing", "Telecom", "Software", "Waste", "Utilities", "Insurance", "Equipment Lease", "Shipping", "Other"];

const r2 = (n: number) => Math.round(n * 100) / 100;
const num = (v: unknown, fb = 0) => { const n = Number(v); return Number.isFinite(n) ? n : fb; };
export const pctText = (n: number) => `${+num(n).toFixed(3)}%`;
export const monthsText = (n: number) => `${n} ${n === 1 ? "month" : "months"}`;

/** First day of next month, as YYYY-MM-01. */
export function nextMonthStart(today = new Date()) {
  const d = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

/** New terms for an engagement, from the company defaults in Settings. */
export function defaultTerms(engagementId: string, org: { default_savings_share?: number | null; default_share_months?: number | null; default_upfront_discount?: number | null; default_review_fee?: number | null }): SavingsTerms {
  return {
    engagement_id: engagementId, review_fee: num(org.default_review_fee), share_pct: num(org.default_savings_share, 25), share_months: num(org.default_share_months, 12) || 12,
    start_month: nextMonthStart(), plan: "monthly", cadence_months: 6, upfront_discount_pct: num(org.default_upfront_discount, 5), share_on_credits: true, credit_review_fee: false,
  };
}

/** Normalizes a terms row from the database (numerics arrive as strings). */
export function cleanTerms(t: Record<string, unknown>): SavingsTerms {
  return {
    engagement_id: String(t.engagement_id), review_fee: num(t.review_fee), share_pct: num(t.share_pct, 25), share_months: Math.max(1, Math.round(num(t.share_months, 12))),
    start_month: (t.start_month as string | null) ?? null, plan: (["monthly", "periodic", "upfront"].includes(t.plan as string) ? t.plan : "monthly") as SavingsPlan,
    cadence_months: Math.max(1, Math.round(num(t.cadence_months, 6))), upfront_discount_pct: num(t.upfront_discount_pct, 5),
    share_on_credits: t.share_on_credits !== false, credit_review_fee: t.credit_review_fee === true,
  };
}
export function cleanVendor(v: Record<string, unknown>): SavingsVendor {
  return { ...(v as SavingsVendor), was_monthly: num(v.was_monthly), now_monthly: num(v.now_monthly), one_time_credit: num(v.one_time_credit) };
}

export const monthlySaved = (v: SavingsVendor) => r2(v.was_monthly - v.now_monthly);

/** Totals across vendors. Only Verified rows are billable. */
export function savingsTotals(vendors: SavingsVendor[], t: SavingsTerms) {
  const ver = vendors.filter((v) => v.status === "Verified"), est = vendors.filter((v) => v.status !== "Verified");
  const monthly = r2(ver.reduce((a, v) => a + monthlySaved(v), 0));
  const projected = r2(est.reduce((a, v) => a + monthlySaved(v), 0));
  const credits = r2(ver.reduce((a, v) => a + v.one_time_credit, 0));
  const clientPeriod = r2(monthly * t.share_months + credits);
  return { monthly, projected, credits, clientPeriod, wasTotal: r2(ver.reduce((a, v) => a + v.was_monthly, 0)), nowTotal: r2(ver.reduce((a, v) => a + v.now_monthly, 0)) };
}

/** Month label for schedule row i ("Dec 2026"). */
export function monthLabel(start: string | null, plus: number) {
  const base = start ? new Date(`${start.slice(0, 7)}-01T12:00:00`) : new Date();
  const d = new Date(base.getFullYear(), base.getMonth() + plus, 1, 12);
  return d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}
export function monthIso(start: string | null, plus: number) {
  const base = start ? new Date(`${start.slice(0, 7)}-01T12:00:00`) : new Date();
  const d = new Date(base.getFullYear(), base.getMonth() + plus, 1, 12);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

/**
 * The invoices still to come. Starts after the months earlier invoices covered, so changing the plan midway
 * never bills a month twice. One-time credits and the review fee credit apply once. Amounts use today's verified savings.
 */
export function buildSchedule(t: SavingsTerms, vendors: SavingsVendor[], prior: Billed = NOTHING_BILLED): ScheduleRow[] {
  const { monthly, credits } = savingsTotals(vendors, t);
  const shareMo = r2(monthly * t.share_pct / 100);
  const creditShare = t.share_on_credits && !prior.creditBilled ? r2(credits * t.share_pct / 100) : 0;
  const offset = Math.min(prior.months, t.share_months), remaining = t.share_months - offset;
  const rows: ScheduleRow[] = [];
  const span = (from: number, n: number) => (n === 1 ? `Month ${from + 1} of ${t.share_months}` : `Months ${from + 1}–${from + n} of ${t.share_months}`);
  const push = (label: string, from: number, months: number, discountPct = 0) => {
    const base = r2(shareMo * months);
    const cr = rows.length === 0 ? creditShare : 0;
    const discount = r2(base * discountPct / 100);
    rows.push({ index: rows.length, label, month: monthIso(t.start_month, from), months, shareAmount: base, creditShare: cr, discount, feeCredit: 0, amount: r2(base + cr - discount) });
  };
  if (remaining > 0) {
    if (t.plan === "upfront") push(offset === 0 ? `All ${monthsText(t.share_months)}` : `${span(offset, remaining)} (Up Front)`, offset, remaining, t.upfront_discount_pct);
    else if (t.plan === "periodic") for (let i = offset; i < t.share_months; i += t.cadence_months) { const n = Math.min(t.cadence_months, t.share_months - i); push(span(i, n), i, n); }
    else for (let i = offset; i < t.share_months; i++) push(span(i, 1), i, 1);
  } else if (creditShare > 0) rows.push({ index: 0, label: "One-Time Credits Recovered", month: monthIso(t.start_month, t.share_months - 1), months: 0, shareAmount: 0, creditShare, discount: 0, feeCredit: 0, amount: creditShare });
  let left = t.credit_review_fee ? r2(t.review_fee - prior.feeCredited) : 0;
  for (const r of rows) { if (left <= 0) break; const c = r2(Math.min(left, r.amount)); if (c <= 0) continue; r.feeCredit = c; r.amount = r2(r.amount - c); left = r2(left - c); }
  return rows;
}

export const money = (n: number) => `$${num(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const moneyWhole = (n: number) => `$${Math.round(num(n)).toLocaleString("en-US")}`;

/** How the plan reads in a sentence: "monthly as the savings show up". */
export function planSentence(t: SavingsTerms) {
  if (t.plan === "upfront") return `all ${monthsText(t.share_months)} up front, with a ${pctText(t.upfront_discount_pct)} discount for paying up front`;
  if (t.plan === "periodic") return `every ${monthsText(t.cadence_months)}`;
  return "monthly as the savings show up";
}

/** Fill-in field values for documents ({{savings_share}} etc.). Empty strings for the optional phrases. */
export function savingsFieldValues(t: SavingsTerms | null | undefined): Record<string, string> {
  if (!t) return { review_fee: "", savings_share: "", share_months: "", billing_plan: "", upfront_discount: "", review_fee_credit: "", credits_clause: "" };
  return {
    review_fee: money(t.review_fee), savings_share: pctText(t.share_pct), share_months: monthsText(t.share_months), billing_plan: planSentence(t),
    upfront_discount: pctText(t.upfront_discount_pct),
    review_fee_credit: t.credit_review_fee ? ", which will be credited toward the savings share below" : "",
    credits_clause: t.share_on_credits ? `, plus ${pctText(t.share_pct)} of any one-time refunds or credits Selah recovers` : "",
  };
}
/** Fields that may legitimately be empty (they're optional phrases, not blanks to fill in). */
export const OPTIONAL_FIELDS = new Set(["review_fee_credit", "credits_clause"]);
