/**
 * Money page numbers (iPad Phase 3, design/mockups/ipad/Money.dc.html). Pure, so it is tested (moneyBoard.test.ts).
 * Each sent invoice becomes a row with payment dots; when the invoice is an engagement's Release Gate invoice, the dots are
 * its payment plan and each step says how many shared findings it opens.
 */
import { ALL_OPEN, planSteps, releaseLevel, type ReleaseRule } from "@/lib/release";

export type MbDoc = { id: string; number: string | null; doc_type: string; status: string; title: string | null; company_id: string | null; engagement_id: string | null;
  issue_date: string | null; due_date: string | null; total: number; amount_paid: number; balance_due: number; payments: { paid_on: string; amount: number }[] };
export type MbEng = { id: string; name: string; release_rule?: ReleaseRule | null; release_invoice_id?: string | null; release_payments?: number | null; released_at?: string | null };
export type MbFinding = { engagement_id: string; client_visible: boolean; release_step?: number | null };

export type MbStep = { n: number; label: string; amount: number; paid: boolean; when: string | null; opens: number | null };
export type MbState = "paid" | "late" | "partial" | "sent";
export type MbRow = { doc: MbDoc; state: MbState; daysLate: number; steps: MbStep[]; gate: boolean; released: boolean; locked: number };

const live = (d: MbDoc) => d.doc_type === "invoice" && d.status !== "Draft" && d.status !== "Void";
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

/** The invoice the Release Gate watches: the chosen one, else the newest sent invoice (same as public.release_invoice()). */
export function gateInvoice(e: MbEng, docs: MbDoc[]): MbDoc | null {
  const mine = docs.filter((d) => live(d) && d.engagement_id === e.id);
  return mine.find((d) => d.id === e.release_invoice_id) ?? [...mine].sort((a, b) => (b.issue_date ?? "").localeCompare(a.issue_date ?? ""))[0] ?? null;
}

export function moneyRows(docs: MbDoc[], engs: MbEng[], findings: MbFinding[], today: string): MbRow[] {
  const engById = new Map(engs.map((e) => [e.id, e]));
  return docs.filter(live).map((d) => {
    const e = d.engagement_id ? engById.get(d.engagement_id) : undefined;
    const rule = e?.release_rule ?? null;
    const gate = !!e && (rule === "paid" || rule === "plan") && gateInvoice(e, docs)?.id === d.id;
    const late = d.balance_due > 0 && !!d.due_date && d.due_date < today;
    const state: MbState = d.balance_due <= 0 ? "paid" : late ? "late" : d.amount_paid > 0 ? "partial" : "sent";
    const shared = e ? findings.filter((f) => f.engagement_id === e.id && f.client_visible) : [];
    let steps: MbStep[]; let locked = 0;
    if (gate && e) {
      const level = releaseLevel({ rule, payments: e.release_payments, releasedAt: e.released_at, invoice: d });
      const ps = planSteps(rule!, e.release_payments, d, level);
      const stepOf = (f: MbFinding) => (rule === "plan" ? Math.min(Math.max(1, f.release_step ?? 1), ps.length) : 1);
      locked = level >= ALL_OPEN ? 0 : shared.filter((f) => stepOf(f) > level).length;
      // When each step was paid: the date the running total first covered it.
      let run = 0;
      const cum = [...d.payments].sort((a, b) => a.paid_on.localeCompare(b.paid_on)).map((p) => ({ on: p.paid_on, total: (run += p.amount) }));
      steps = ps.map((s) => {
        const hit = cum.find((c) => c.total >= s.amount * s.n - 0.005);
        return { n: s.n, label: ps.length > 1 ? `Payment ${s.n}` : "Paid In Full", amount: s.amount, paid: s.paid, when: s.paid ? hit?.on ?? null : d.due_date, opens: shared.filter((f) => stepOf(f) === s.n).length };
      });
    } else {
      steps = [...d.payments].sort((a, b) => a.paid_on.localeCompare(b.paid_on)).map((p, i) => ({ n: i + 1, label: `Payment ${i + 1}`, amount: p.amount, paid: true, when: p.paid_on, opens: null }));
      if (d.balance_due > 0) steps.push({ n: steps.length + 1, label: steps.length ? "Balance" : "Amount Due", amount: d.balance_due, paid: false, when: d.due_date, opens: null });
    }
    return { doc: d, state, daysLate: late ? days(d.due_date!, today) : 0, steps, gate, released: !!e?.released_at, locked };
  }).sort((a, b) => order(a) - order(b) || (b.doc.issue_date ?? "").localeCompare(a.doc.issue_date ?? ""));
}
const order = (r: MbRow) => ({ late: 0, partial: 1, sent: 2, paid: 3 })[r.state];

export type MbKpis = { billedYear: number; collectedYear: number; owed: number; overdue: number; overdueAmt: number; waiting: number };
/** Billed and collected this calendar year, what is still owed, and how many Release Gate reports are waiting on a payment. */
export function moneyKpis(rows: MbRow[], today: string): MbKpis {
  const yr = today.slice(0, 4);
  const inYear = rows.filter((r) => (r.doc.issue_date ?? "").startsWith(yr));
  return {
    billedYear: sum(inYear.map((r) => r.doc.total)),
    collectedYear: sum(rows.flatMap((r) => r.doc.payments.filter((p) => p.paid_on.startsWith(yr)).map((p) => p.amount))),
    owed: sum(rows.map((r) => Math.max(0, r.doc.balance_due))),
    overdue: rows.filter((r) => r.state === "late").length, overdueAmt: sum(rows.filter((r) => r.state === "late").map((r) => r.doc.balance_due)),
    waiting: rows.filter((r) => r.gate && r.locked > 0).length,
  };
}
const sum = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) * 100) / 100;

/** Cash expected over the next `n` weeks, by due date. Anything already late counts in the first week. */
export function cashWeeks(rows: MbRow[], today: string, n = 4): { start: string; amount: number }[] {
  const t0 = Date.parse(today);
  const weeks = Array.from({ length: n }, (_, i) => ({ start: new Date(t0 + i * 7 * 864e5).toISOString().slice(0, 10), amount: 0 }));
  for (const r of rows) {
    if (r.doc.balance_due <= 0) continue;
    const due = r.doc.due_date ?? today;
    const i = due < today ? 0 : Math.floor(days(today, due) / 7);
    if (i < n) weeks[i].amount = Math.round((weeks[i].amount + r.doc.balance_due) * 100) / 100;
  }
  return weeks;
}
