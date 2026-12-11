/**
 * Release Gate rules (iPad Phase 3; database side: supabase/migrations/20261211_release_gate.sql).
 * When does a client get to open a finding's details?
 *  - "paid": when the release invoice is paid in full.
 *  - "plan": step by step. The invoice is split into `payments` equal parts; once part k is paid, findings set to
 *    step k (or lower) open.
 *  - "now": right away. "Release Now" (releasedAt) also opens everything.
 * Pure functions, mirrored by public.release_level() in the database. Keep the two in step.
 */
export type ReleaseRule = "paid" | "plan" | "now";
export const RELEASE_RULES: { key: ReleaseRule; label: string; help: string }[] = [
  { key: "paid", label: "When Paid", help: "Details open when the invoice is paid in full." },
  { key: "plan", label: "By Payment", help: "Each payment opens the findings set to that payment." },
  { key: "now", label: "Right Away", help: "Details open as soon as you share a finding." },
];
/** Level meaning "everything is open". */
export const ALL_OPEN = 1000;

export type ReleaseInvoice = { id: string; total: number | null; amount_paid: number | null; balance_due: number | null };

/** How many steps are open: 0 = nothing yet, ALL_OPEN = everything. */
export function releaseLevel(x: { rule: ReleaseRule | null | undefined; payments?: number | null; releasedAt?: string | null; invoice?: ReleaseInvoice | null }): number {
  const rule = x.rule ?? "now";
  if (x.releasedAt || rule === "now") return ALL_OPEN;
  const d = x.invoice;
  const total = Number(d?.total ?? 0);
  if (!d || total <= 0) return 0;
  if (Number(d.balance_due ?? 0) <= 0) return ALL_OPEN;
  if (rule === "plan") return Math.floor((Number(d.amount_paid ?? 0) / total) * clampPayments(x.payments) + 0.0001);
  return 0;
}
export const clampPayments = (n: number | null | undefined) => Math.min(12, Math.max(1, Math.round(Number(n ?? 2)) || 2));

export type PlanStep = { n: number; amount: number; paid: boolean; open: boolean };
/** The payment steps for an invoice: equal parts, each marked paid once the running total covers it. "paid" is one step. */
export function planSteps(rule: ReleaseRule, payments: number | null | undefined, invoice: ReleaseInvoice | null, level: number): PlanStep[] {
  const total = Number(invoice?.total ?? 0), paid = Number(invoice?.amount_paid ?? 0);
  const n = rule === "plan" ? clampPayments(payments) : 1;
  const part = total / n;
  return Array.from({ length: n }, (_, i) => ({
    n: i + 1, amount: Math.round(part * 100) / 100,
    paid: total > 0 && (paid + 0.005 >= part * (i + 1) || Number(invoice?.balance_due ?? 1) <= 0),
    open: level >= i + 1,
  }));
}
/** True when a finding at `step` is open at `level`. */
export const isOpen = (step: number | null | undefined, level: number) => Math.max(1, step ?? 1) <= level;
