/**
 * Shared row builders for the Details panel (DESIGN rule 9b), so the same thing looks the same everywhere:
 * an engagement row on Home matches one on Engagements; an invoice row matches on Home and Documents.
 */
import type { DetailRow, DetailTone } from "@/components/ui/DetailsPanel";
import type { Company, Engagement, Task } from "@/lib/types";
import { fmtDate, money } from "@/lib/types";
import { TERM_KEYS, term, type TermKey } from "@/lib/terms";

const daysBetween = (a: string, b: string) => Math.round((new Date(b + "T12:00:00").getTime() - new Date(a + "T12:00:00").getTime()) / 864e5);
const ini = (s?: string) => (s ? s.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() : undefined);
export const todayISO = () => new Date().toISOString().slice(0, 10);

export function engagementRow(e: Engagement, coName: string | undefined, opts: { value?: number; max?: number; groupBy?: "stage" | "status" } = {}): DetailRow {
  return {
    id: e.id, title: e.name, sub: [coName, e.number].filter(Boolean).join(" · "), initials: ini(coName),
    pill: { text: e.stage, tone: e.stage === "Lead" ? "muted" : e.stage === "Proposal" ? "blue" : "gold" },
    value: opts.value != null ? money(opts.value) : undefined,
    progress: opts.value != null && opts.max ? (opts.value / opts.max) * 100 : undefined,
    href: `/engagements/${e.id}`, group: opts.groupBy === "status" ? e.status : e.stage,
  };
}

export type DocLite = { id: string; number?: string | null; title?: string | null; doc_type: string; status: string; total: number | null; balance_due: number | null; amount_paid?: number | null; issue_date: string | null; due_date: string | null; company_id: string | null };

/** One invoice/proposal/contract. `show` picks the amount on the right. */
export function docRow(d: DocLite, coName: string | undefined, show: "total" | "balance" | "paid" = "total", today = todayISO()): DetailRow {
  const late = d.due_date && d.due_date < today && Number(d.balance_due ?? 0) > 0 ? daysBetween(d.due_date, today) : 0;
  const amt = show === "balance" ? d.balance_due : show === "paid" ? d.amount_paid : d.total;
  const key = d.doc_type === "change_order" ? "changeOrder" : d.doc_type;
  const typeWord = (TERM_KEYS as string[]).includes(key) ? term(key as TermKey).singular : term("document").singular;
  const when = late ? `Due ${fmtDate(d.due_date)}` : d.issue_date ? `Issued ${fmtDate(d.issue_date)}` : "";
  const tone: DetailTone = late ? "red" : d.status === "Paid" || d.status === "Accepted" || d.status === "Signed" ? "lime" : d.status === "Draft" ? "muted" : "blue";
  return {
    id: d.id, title: coName ?? d.title ?? typeWord, sub: [d.number ?? typeWord, when].filter(Boolean).join(" · "), initials: ini(coName) ?? "#",
    value: money(Number(amt ?? 0)), pill: { text: late ? `${late} ${late === 1 ? "Day" : "Days"} Late` : d.status, tone },
    href: `/documents?doc=${d.id}`, group: late ? "Overdue" : d.status,
  };
}

export function companyRow(c: Company, sub?: string): DetailRow {
  return {
    id: c.id, title: c.name, sub: sub ?? [c.industry, c.status].filter(Boolean).join(" · "),
    pill: { text: c.status, tone: c.status === "Client" ? "lime" : c.status === "Prospect" ? "blue" : "muted" },
    href: `/companies/${c.id}`, group: c.status,
  };
}

/** One person. `sub` defaults to their title and company. */
export function contactRow(c: { id: string; first_name: string; last_name: string | null; job_title: string | null; status?: string }, coName?: string, sub?: string): DetailRow {
  const name = [c.first_name, c.last_name].filter(Boolean).join(" ");
  return {
    id: c.id, title: name, sub: sub ?? [c.job_title, coName].filter(Boolean).join(" · "), initials: ini(name),
    pill: c.status === "Former" ? { text: "Former", tone: "muted" } : undefined, href: `/contacts/${c.id}`, group: c.status,
  };
}

export function taskRow(t: Task, engName: string | undefined, coName: string | undefined, today = todayISO()): DetailRow {
  const late = !!t.due_date && t.due_date < today;
  return {
    id: t.id, title: t.title, sub: [coName ?? engName, t.due_date ? `Due ${fmtDate(t.due_date)}` : "No Due Date"].filter(Boolean).join(" · "), initials: ini(coName),
    pill: late ? { text: "Late", tone: "red" } : { text: t.status, tone: t.status === "Waiting On Client" ? "gold" : "muted" },
    href: `/engagements/${t.engagement_id}?tab=tasks`, group: late ? "Late" : t.status,
  };
}
