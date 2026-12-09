/** Bill audit Savings Tracker: terms, vendor savings and the billing schedule. Pure functions shared by server and client. */

export type SavingsPlan = "monthly" | "periodic" | "upfront" | "as_you_save";
/**
 * One client's negotiated terms (saved on the engagement). Documents and invoices read these, never the Settings defaults,
 * so a custom deal (different fee, share, period or payments) carries through everywhere.
 */
export type SavingsTerms = {
  engagement_id: string;
  bills_reviewed: number; fee_per_bill: number; review_fee: number;   // review_fee = bills_reviewed × fee_per_bill
  share_pct: number; share_months: number; start_month: string | null;
  plan: SavingsPlan; cadence_months: number; payments: number | null;  // payments: null = one per period (the full count)
  upfront_discount_pct: number; share_on_credits: boolean; credit_review_fee: boolean;
  /** As You Save: one payment a month for this many months (can be shorter or longer than the share period). */
  save_months?: number;
  /** Monthly savings locked at the first lower bill; when set, the share uses this instead of the vendor total. */
  locked_monthly_savings?: number | null;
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
export type Billed = { months: number; count: number; creditBilled: boolean; feeCredited: number };
export const NOTHING_BILLED: Billed = { months: 0, count: 0, creditBilled: false, feeCredited: 0 };
export function billedSoFar(invoices: SavingsInvoice[]): Billed {
  const live = invoices.filter((i) => i.document_id);
  return { months: live.reduce((a, i) => a + (Number(i.months_covered) || 0), 0), count: live.filter((i) => Number(i.months_covered) > 0).length,
    creditBilled: live.some((i) => Number(i.credit_share) > 0), feeCredited: live.reduce((a, i) => a + (Number(i.fee_credit) || 0), 0) };
}
export type ScheduleRow = {
  index: number; label: string; month: string; months: number;
  shareAmount: number; creditShare: number; discount: number; feeCredit: number; amount: number;
};

export const PLANS: { key: SavingsPlan; label: string }[] = [
  { key: "monthly", label: "Monthly" }, { key: "periodic", label: "Every Few Months" }, { key: "upfront", label: "All Up Front" },
  { key: "as_you_save", label: "As You Save" },
];
const PLAN_KEYS: SavingsPlan[] = ["monthly", "periodic", "upfront", "as_you_save"];
export const VENDOR_CATEGORIES = ["Merchant Processing", "Telecom", "Software", "Waste", "Utilities", "Insurance", "Equipment Lease", "Shipping", "Other"];

const r2 = (n: number) => Math.round(n * 100) / 100;
const num = (v: unknown, fb = 0) => { const n = Number(v); return Number.isFinite(n) ? n : fb; };
export const pctText = (n: number) => `${+num(n).toFixed(3)}%`;
export const monthsText = (n: number) => `${+n.toFixed(2)} ${n === 1 ? "month" : "months"}`;

/** First day of next month, as YYYY-MM-01. */
export function nextMonthStart(today = new Date()) {
  const d = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

type OrgDefaults = { default_savings_share?: number | null; default_share_months?: number | null; default_upfront_discount?: number | null; default_review_fee?: number | null };
/** New terms for an engagement, from the company defaults in Settings ($500 per bill, 30%, 36 months, 10% off unless changed). */
export function defaultTerms(engagementId: string, org: OrgDefaults): SavingsTerms {
  const fee = num(org.default_review_fee, 500);
  return {
    engagement_id: engagementId, bills_reviewed: 1, fee_per_bill: fee, review_fee: fee, share_pct: num(org.default_savings_share, 30), share_months: Math.max(1, Math.round(num(org.default_share_months, 36))),
    start_month: nextMonthStart(), plan: "monthly", cadence_months: 6, payments: null, upfront_discount_pct: num(org.default_upfront_discount, 10), share_on_credits: true, credit_review_fee: true,
    save_months: Math.max(1, Math.round(num(org.default_share_months, 36))), locked_monthly_savings: null,
  };
}

/** Normalizes a terms row from the database (numerics arrive as strings). */
export function cleanTerms(t: Record<string, unknown>): SavingsTerms {
  const bills = Math.max(0, Math.round(num(t.bills_reviewed, 1))), per = num(t.fee_per_bill, num(t.review_fee));
  const out: SavingsTerms = {
    engagement_id: String(t.engagement_id), bills_reviewed: bills, fee_per_bill: per, review_fee: r2(bills * per),
    share_pct: num(t.share_pct, 30), share_months: Math.max(1, Math.round(num(t.share_months, 36))),
    start_month: (t.start_month as string | null) ?? null, plan: (PLAN_KEYS.includes(t.plan as SavingsPlan) ? t.plan : "monthly") as SavingsPlan,
    cadence_months: Math.max(1, Math.round(num(t.cadence_months, 6))), payments: t.payments == null ? null : Math.max(1, Math.round(num(t.payments, 1))),
    upfront_discount_pct: num(t.upfront_discount_pct, 10), share_on_credits: t.share_on_credits !== false, credit_review_fee: t.credit_review_fee !== false,
    save_months: Math.min(120, Math.max(1, Math.round(num(t.save_months, num(t.share_months, 36))))),
    locked_monthly_savings: t.locked_monthly_savings == null || t.locked_monthly_savings === "" ? null : Math.max(0, num(t.locked_monthly_savings)),
  };
  out.payments = out.payments == null ? null : Math.min(maxPayments(out), out.payments);
  return out;
}
/** As You Save length in months (defaults to the share period). */
export const saveMonthsOf = (t: Pick<SavingsTerms, "share_months" | "save_months">) => Math.max(1, Math.round(t.save_months ?? t.share_months));
/** Most payments the plan allows: monthly → one per month; every N months → one per N months; up front → 1; as you save → its months. */
export const maxPayments = (t: Pick<SavingsTerms, "plan" | "share_months" | "cadence_months" | "save_months">) =>
  t.plan === "upfront" ? 1 : t.plan === "as_you_save" ? saveMonthsOf(t) : t.plan === "periodic" ? Math.ceil(t.share_months / Math.max(1, t.cadence_months)) : t.share_months;
export const paymentsOf = (t: SavingsTerms) => (t.plan === "upfront" ? 1 : t.plan === "as_you_save" ? saveMonthsOf(t) : Math.min(maxPayments(t), Math.max(1, t.payments ?? maxPayments(t))));
export function cleanVendor(v: Record<string, unknown>): SavingsVendor {
  return { ...(v as SavingsVendor), was_monthly: num(v.was_monthly), now_monthly: num(v.now_monthly), one_time_credit: num(v.one_time_credit) };
}

export const monthlySaved = (v: SavingsVendor) => r2(v.was_monthly - v.now_monthly);

/** Totals across vendors. Only Verified rows are billable. */
export function savingsTotals(vendors: SavingsVendor[], t: SavingsTerms) {
  const ver = vendors.filter((v) => v.status === "Verified"), est = vendors.filter((v) => v.status !== "Verified");
  const monthly = t.locked_monthly_savings != null ? r2(t.locked_monthly_savings) : r2(ver.reduce((a, v) => a + monthlySaved(v), 0));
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
 * The invoices still to come. The share period is split evenly across the number of payments (fewer payments = bigger
 * payments, paid off sooner; each covers share_months ÷ payments months). Starts after what earlier invoices covered,
 * so changing the plan midway never bills a month twice. One-time credits apply once.
 * The review fee credit comes off the balance and is spread evenly over every remaining payment (never used up by the
 * first invoices), so each payment is just lower. Paying up front: (share − credit) × (1 − discount).
 * Amounts use today's verified (or locked) savings.
 */
export function buildSchedule(t: SavingsTerms, vendors: SavingsVendor[], prior: Billed = NOTHING_BILLED): ScheduleRow[] {
  const { monthly, credits } = savingsTotals(vendors, t);
  const shareMo = monthly * t.share_pct / 100;
  const creditShare = t.share_on_credits && !prior.creditBilled ? r2(credits * t.share_pct / 100) : 0;
  const remaining = Math.max(0, r2(t.share_months - prior.months));
  const rows: ScheduleRow[] = [];
  if (remaining > 0.001) {
    const n = paymentsOf(t), per = t.share_months / n;
    const left = t.plan === "upfront" ? 1 : Math.max(1, Math.round(remaining / per));
    const cover = remaining / left, step = t.plan === "periodic" ? t.cadence_months : 1;
    const total = prior.count + left, fullMonthly = (t.plan === "monthly" && n === t.share_months) || t.plan === "as_you_save";
    for (let i = 0; i < left; i++) {
      const k = prior.count + i + 1;
      const label = t.plan === "upfront" ? (prior.months === 0 ? `All ${monthsText(t.share_months)} (Up Front)` : `Remaining ${monthsText(r2(remaining))} (Up Front)`)
        : fullMonthly ? `Month ${k} of ${total}` : `Payment ${k} of ${total}`;
      const soFar = rows.reduce((a, r) => a + r.shareAmount, 0);
      const base = i === left - 1 ? r2(shareMo * remaining - soFar) : r2(shareMo * cover), cr = i === 0 ? creditShare : 0; // last payment absorbs rounding
      rows.push({ index: i, label, month: monthIso(t.start_month, (prior.count + i) * step), months: r2(cover),
        shareAmount: base, creditShare: cr, discount: 0, feeCredit: 0, amount: r2(base + cr) });
    }
  } else if (creditShare > 0) rows.push({ index: 0, label: "One-Time Credits Recovered", month: monthIso(t.start_month, t.share_months - 1), months: 0, shareAmount: 0, creditShare, discount: 0, feeCredit: 0, amount: creditShare });
  if (!rows.length) return rows;
  // Review fee credit: what's left of it, capped at what's still owed, spread evenly; the last row absorbs rounding.
  const gross = r2(rows.reduce((a, r) => a + r.amount, 0));
  const credit = t.credit_review_fee ? Math.max(0, Math.min(gross, r2(t.review_fee - prior.feeCredited))) : 0;
  const each = r2(credit / rows.length);
  rows.forEach((r, i) => { r.feeCredit = i === rows.length - 1 ? r2(credit - each * (rows.length - 1)) : each; });
  for (const r of rows) {
    const after = r2(r.shareAmount + r.creditShare - r.feeCredit);
    r.discount = t.plan === "upfront" ? r2(after * t.upfront_discount_pct / 100) : 0;
    r.amount = r2(after - r.discount);
  }
  return rows;
}

export const money = (n: number) => `$${num(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const moneyWhole = (n: number) => `$${Math.round(num(n)).toLocaleString("en-US")}`;

/** How the plan reads in a sentence: "monthly as the savings show up". */
export function planSentence(t: SavingsTerms) {
  const n = paymentsOf(t), max = maxPayments(t);
  if (t.plan === "upfront") return `in one payment up front, with a ${pctText(t.upfront_discount_pct)} discount for paying up front`;
  if (t.plan === "as_you_save") return `monthly as the savings show up, over ${monthsText(saveMonthsOf(t))}`;
  if (t.plan === "periodic") return n < max ? `in ${n} equal payments, one every ${monthsText(t.cadence_months)}` : `every ${monthsText(t.cadence_months)}`;
  return n < max ? `in ${n} equal monthly payments` : "monthly as the savings show up";
}

/** Fill-in field values for documents ({{savings_share}} etc.). Empty strings for the optional phrases. */
export function savingsFieldValues(t: SavingsTerms | null | undefined): Record<string, string> {
  if (!t) return { review_fee: "", review_fee_per_bill: "", bills_reviewed: "", savings_share: "", share_months: "", billing_plan: "", number_of_payments: "", upfront_discount: "", review_fee_credit: "", credits_clause: "" };
  const bills = `${t.bills_reviewed} ${t.bills_reviewed === 1 ? "bill or service" : "bills or services"}`;
  return {
    review_fee: money(t.review_fee), review_fee_per_bill: money(t.fee_per_bill), bills_reviewed: bills,
    savings_share: pctText(t.share_pct), share_months: monthsText(t.share_months), billing_plan: planSentence(t), number_of_payments: String(paymentsOf(t)),
    upfront_discount: pctText(t.upfront_discount_pct),
    review_fee_credit: t.credit_review_fee ? ", which will be credited off the savings share balance below and spread evenly across its payments" : "",
    credits_clause: t.share_on_credits ? `, plus ${pctText(t.share_pct)} of any one-time refunds or credits Selah recovers` : "",
  };
}
/** Fields that may legitimately be empty (they're optional phrases, not blanks to fill in). */
export const OPTIONAL_FIELDS = new Set(["review_fee_credit", "credits_clause"]);
