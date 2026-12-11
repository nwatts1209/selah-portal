/**
 * Report Builder rules (iPad Phase 3, design/mockups/ipad/Report.dc.html). Pure, so they are tested (report.test.ts).
 * A report is built from the engagement's data, not typed twice:
 *  - Summary and Next Steps: text Nathan writes (engagements.report).
 *  - Savings Scorecard: every finding with its yearly amount.
 *  - One "… Findings" section per finding category.
 * "Show As Client" keeps only what the client can see: shared findings that aren't declined, and no hidden sections.
 * Each section opens with the payment that opens all of its findings (Release Gate, src/lib/release.ts).
 */
import { isOpen, type ReleaseRule } from "@/lib/release";
import type { EngagementReport, Finding } from "@/lib/types";

export type SectionKind = "summary" | "scorecard" | "findings" | "next";
export type ReportSection = {
  key: string; name: string; kind: SectionKind; findings: Finding[]; total: number;
  /** Payment that opens it: 0 = open as soon as the report is published. */
  step: number; hidden: boolean;
};

export const OTHER = "Other";
const catOf = (f: Pick<Finding, "category">) => (f.category?.trim() || OTHER);
export const sharedWithClient = (f: Pick<Finding, "client_visible" | "status">) => f.client_visible && f.status !== "Declined";
const amt = (f: Pick<Finding, "annual_impact">) => Number(f.annual_impact ?? 0) || 0;
const sum = (fs: Finding[]) => Math.round(fs.reduce((a, f) => a + amt(f), 0) * 100) / 100;
const byAmount = (a: Finding, b: Finding) => amt(b) - amt(a) || (a.sort_order ?? 0) - (b.sort_order ?? 0);

/** The step a finding opens at, as the client portal decides it. */
export function stepOf(f: Pick<Finding, "release_step">, rule: ReleaseRule, payments: number): number {
  if (rule === "now") return 0;
  if (rule === "paid") return 1;
  return Math.min(Math.max(1, f.release_step ?? 1), Math.max(1, payments));
}

export function buildSections(findings: Finding[], report: EngagementReport | null | undefined, o: { asClient: boolean; rule: ReleaseRule; payments: number }): ReportSection[] {
  const list = (o.asClient ? findings.filter(sharedWithClient) : findings.filter((f) => f.status !== "Declined")).slice().sort(byAmount);
  const hidden = new Set(report?.hidden ?? []);
  const cats = [...new Set(list.map(catOf))].sort((a, b) => (a === OTHER ? 1 : b === OTHER ? -1 : sum(list.filter((f) => catOf(f) === b)) - sum(list.filter((f) => catOf(f) === a)) || a.localeCompare(b)));
  const secs: ReportSection[] = ([
    { key: "summary", name: "Summary", kind: "summary", findings: [], total: 0, step: 0, hidden: false },
    { key: "scorecard", name: "Savings Scorecard", kind: "scorecard", findings: list, total: sum(list), step: 0, hidden: false },
    ...cats.map((c) => { const fs = list.filter((f) => catOf(f) === c);
      return { key: `cat:${c}`, name: `${c} Findings`, kind: "findings" as const, findings: fs, total: sum(fs), step: Math.max(0, ...fs.map((f) => stepOf(f, o.rule, o.payments))), hidden: false }; }),
    { key: "next", name: "Next Steps", kind: "next", findings: [], total: 0, step: 0, hidden: false },
  ] as ReportSection[]).map((s) => ({ ...s, hidden: hidden.has(s.key) }));
  const order = report?.order ?? [];
  const rank = (k: string) => { const i = order.indexOf(k); return i < 0 ? order.length + secs.findIndex((s) => s.key === k) : i; };
  const sorted = secs.sort((a, b) => rank(a.key) - rank(b.key));
  return o.asClient ? sorted.filter((s) => !s.hidden) : sorted;
}

/** Move a section up (-1) or down (+1); returns the new order of keys. */
export function moveSection(keys: string[], key: string, dir: -1 | 1): string[] {
  const i = keys.indexOf(key), j = i + dir;
  if (i < 0 || j < 0 || j >= keys.length) return keys;
  const out = keys.slice(); [out[i], out[j]] = [out[j], out[i]];
  return out;
}

export const sectionOpen = (s: Pick<ReportSection, "step">, level: number) => s.step === 0 || isOpen(s.step, level);

export type ReadyCheck = { key: string; label: string; ok: boolean; detail?: string };
/** What to fix before publishing. Proof and math only count findings the client will see. */
export function readyChecks(findings: Finding[], report: EngagementReport | null | undefined): ReadyCheck[] {
  const shared = findings.filter(sharedWithClient);
  const missing = (fs: Finding[]) => (fs.length ? `${fs.length} Missing` : undefined);
  const noProof = shared.filter((f) => !(f.proof_file_ids ?? []).length);
  const noAmt = shared.filter((f) => !(amt(f) > 0));
  const noRec = shared.filter((f) => !f.recommendation?.trim());
  return [
    { key: "shared", label: "Findings Shared With Client", ok: shared.length > 0, detail: shared.length ? undefined : "None Shared Yet" },
    { key: "proof", label: "Every Finding Has Proof", ok: shared.length > 0 && !noProof.length, detail: missing(noProof) },
    { key: "amount", label: "Every Finding Has A $ Amount", ok: shared.length > 0 && !noAmt.length, detail: missing(noAmt) },
    { key: "rec", label: "Every Finding Has A Recommendation", ok: shared.length > 0 && !noRec.length, detail: missing(noRec) },
    { key: "summary", label: "Summary Written", ok: !!report?.summary?.trim() },
    { key: "next", label: "Next Steps Written", ok: !!report?.next_steps?.trim() },
  ];
}

/** What the client copy leaves out. */
export function hiddenCounts(findings: Finding[]) {
  return { findings: findings.filter((f) => f.status !== "Declined" && !f.client_visible).length, notes: findings.filter((f) => !!f.internal_note?.trim()).length };
}
