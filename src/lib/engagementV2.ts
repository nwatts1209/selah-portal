/**
 * Engagement page (v2): the numbers and lists behind Overview, Documents and Activity.
 * Pure (no database, no React): shared by the page and its tests. A number with no source comes back as null,
 * and the screen shows "—" for it (never a made-up value).
 */
import { contractedValue, rollup } from "./docs/rollup";
import { invoicedAgainst } from "./docs/links";
import { effectiveStatus } from "./docs/pricing";
import type { DocRow } from "./docs/types";
import type { Finding, Meeting } from "./types";
import type { SavingsVendor } from "./savings";

const DAY = 86400000;
const r2 = (n: number) => Math.round(n * 100) / 100;
/** Noon on a YYYY-MM-DD date (keeps day math clear of time zones), or the instant for a full timestamp. */
const ms = (d: string) => new Date(d.length === 10 ? `${d}T12:00:00` : d).getTime();
const dayOf = (d: string) => (d.length === 10 ? d : new Date(d).toISOString().slice(0, 10));
export const daysBetweenDates = (a: string, b: string) => Math.round((ms(dayOf(b)) - ms(dayOf(a))) / DAY);

/* ---------------- Summary cards ---------------- */

export type MoneySummary = { fee: number | null; billed: number | null; collected: number | null; outstanding: number; overdue: number; overdueCount: number; feeFromDocs: boolean };

/**
 * Money card. Fee = contracted value from the documents (accepted proposals, signed contracts, approved change orders),
 * else the fee typed on the engagement. Billed and Collected come from invoices and their payments.
 */
export function moneySummary(docs: DocRow[], today: string, engagementFee: number | null | undefined): MoneySummary {
  const live = docs.filter((d) => d.status !== "Void");
  const contracted = contractedValue(live, today);
  const r = rollup(live, today);
  const hasInvoices = live.some((d) => d.doc_type === "invoice" && d.status !== "Draft");
  const typed = Number(engagementFee ?? 0);
  return {
    fee: contracted > 0 ? contracted : typed > 0 ? typed : null, feeFromDocs: contracted > 0,
    billed: hasInvoices ? r.invoiced : null, collected: hasInvoices ? r.collected : null,
    outstanding: r.outstanding, overdue: r.overdue, overdueCount: r.overdueCount,
  };
}

export type SavingsSummary = { found: number | null; approved: number | null; verified: number | null; foundCount: number; approvedCount: number; verifiedCount: number };
const APPROVED = ["Approved", "Implemented"];
export const isApproved = (f: Pick<Finding, "status" | "client_decision">) => f.status !== "Declined" && (APPROVED.includes(f.status) || f.client_decision === "approved");

/**
 * Savings card (per year). Found = every finding not declined. Approved = the client said yes (approved in the portal,
 * or marked Approved / Implemented). Verified = confirmed on a real bill in the Savings Tracker (vendors marked Verified).
 */
export function savingsSummary(findings: Pick<Finding, "status" | "client_decision" | "annual_impact">[], vendors: Pick<SavingsVendor, "status" | "was_monthly" | "now_monthly">[]): SavingsSummary {
  const live = findings.filter((f) => f.status !== "Declined");
  const appr = live.filter(isApproved);
  const ver = vendors.filter((v) => v.status === "Verified");
  const yr = (f: { annual_impact: number | null }) => Number(f.annual_impact ?? 0);
  return {
    found: live.length ? r2(live.reduce((a, f) => a + yr(f), 0)) : null, foundCount: live.length,
    approved: live.length ? r2(appr.reduce((a, f) => a + yr(f), 0)) : null, approvedCount: appr.length,
    verified: vendors.length ? r2(ver.reduce((a, v) => a + Math.max(0, (Number(v.was_monthly) - Number(v.now_monthly)) * 12), 0)) : null, verifiedCount: ver.length,
  };
}

export type Timeline = { start: string | null; target: string | null; daysTotal: number | null; daysUsed: number | null; daysLeft: number | null; pct: number | null };

/** Timeline card: start → target finish, % of the time used and days left (closed engagements stop at their closed date). */
export function timelineSummary(start: string | null | undefined, target: string | null | undefined, today: string, closed?: string | null): Timeline {
  const s = start ?? null, t = target ?? null;
  if (!s || !t) return { start: s, target: t, daysTotal: null, daysUsed: null, daysLeft: t ? daysBetweenDates(today, t) : null, pct: null };
  const total = Math.max(1, daysBetweenDates(s, t));
  const used = Math.max(0, daysBetweenDates(s, closed ?? today));
  return { start: s, target: t, daysTotal: total, daysUsed: used, daysLeft: daysBetweenDates(closed ?? today, t), pct: Math.min(100, Math.round((used / total) * 100)) };
}

export type Health = { label: string; pill: string; reasons: string[] };

/** Status pill in the header, with the reasons behind it (shown in its ⓘ). */
export function engagementHealth(x: {
  stage: string; status: string; target: string | null; today: string; overdueInvoices: number; stepIndex: number; stepCount: number;
  pctElapsed: number | null; oldestWaitingDays: number | null;
}): Health {
  if (x.stage === "Closed" || x.status === "Completed") return { label: "Closed", pill: "p-mute", reasons: ["This engagement is closed."] };
  if (/hold/i.test(x.status)) return { label: "On Hold", pill: "p-att", reasons: ["Status is set to On Hold."] };
  const bad: string[] = [], warn: string[] = [], good: string[] = [];
  if (x.overdueInvoices) bad.push(`${x.overdueInvoices} overdue ${x.overdueInvoices === 1 ? "invoice" : "invoices"}`);
  else good.push("no overdue invoices");
  if (x.target && x.target < x.today) bad.push("the target finish date has passed");
  const stepPct = x.stepCount ? Math.round((Math.min(x.stepIndex, x.stepCount) / x.stepCount) * 100) : 0;
  if (x.pctElapsed != null) {
    const reached = `${Math.min(x.stepIndex + 1, x.stepCount)} of ${x.stepCount} steps reached`;
    if (x.pctElapsed - stepPct > 25) warn.push(`${x.pctElapsed}% of the time is used with ${reached}`);
    else good.push(`${x.pctElapsed}% of the time is used with ${reached}`);
  }
  if (x.oldestWaitingDays != null && x.oldestWaitingDays > 7) warn.push(`questions have waited ${x.oldestWaitingDays} days for the client`);
  else if (x.oldestWaitingDays != null) good.push("the client is answering questions");
  if (bad.length) return { label: "Needs Attention", pill: "p-bad", reasons: [`Needs attention because ${list(bad)}.`] };
  if (warn.length) return { label: "Behind Pace", pill: "p-att", reasons: [`Behind pace because ${list(warn)}.`] };
  return { label: "On Track", pill: "p-done", reasons: [`On track: ${list(good)}.`] };
}
const list = (a: string[]) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`);

/* ---------------- Key dates ---------------- */

export type KeyDate = { key: string; date: string; title: string; sub: string; label: string; pill: string; href?: string };

type SigLite = { document_id: string | null; kind: string; status: string; expires_at?: string | null };
type QLite = { status: string; sent_at: string | null; reminded_at: string | null };
type TaskLite = { id: string; title: string; status: string; due_date: string | null; client_action?: boolean };

/** Next 60 days: meetings, invoice due dates (overdue ones too), signing links expiring, question follow-ups, task due dates, target finish. */
export function keyDates(x: {
  today: string; meetings: Meeting[]; docs: DocRow[]; sigs: SigLite[]; questions: QLite[]; tasks: TaskLite[]; target: string | null; stage: string;
  labels: { meeting: string; invoice: string; question: string; questions: string; task: string };
}, days = 60): KeyDate[] {
  const end = new Date(ms(x.today) + days * DAY).toISOString().slice(0, 10);
  const inWindow = (d: string) => dayOf(d) >= x.today && dayOf(d) <= end;
  const out: KeyDate[] = [];
  for (const m of x.meetings) if (m.status === "Scheduled" && m.scheduled_at && inWindow(m.scheduled_at))
    out.push({ key: `m-${m.id}`, date: m.scheduled_at, title: m.title, sub: [m.location, m.attendees].filter(Boolean).join(" · ") || m.meeting_type || "", label: x.labels.meeting, pill: "p-info" });
  for (const d of x.docs) {
    if (d.doc_type !== "invoice" || !d.due_date || d.balance_due <= 0.004) continue;
    const s = effectiveStatus(d, x.today);
    if (!["Sent", "Partially Paid", "Overdue"].includes(s)) continue;
    if (s !== "Overdue" && !inWindow(d.due_date)) continue;
    out.push({ key: `i-${d.id}`, date: d.due_date, title: `${d.number} ${s === "Overdue" ? "Overdue" : "Due"}`, sub: `$${d.balance_due.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} open${d.title ? ` · ${d.title}` : ""}`,
      label: s === "Overdue" ? "Overdue" : x.labels.invoice, pill: s === "Overdue" ? "p-bad" : "p-info", href: `/documents?doc=${d.id}` });
  }
  for (const s of x.sigs) {
    if (s.kind !== "sign" || s.status !== "Sent" || !s.expires_at || !inWindow(s.expires_at)) continue;
    const doc = x.docs.find((d) => d.id === s.document_id);
    out.push({ key: `s-${s.document_id}-${s.expires_at}`, date: s.expires_at, title: `Signing Link Expires${doc ? ` · ${doc.number}` : ""}`, sub: "Not signed yet", label: "Signature", pill: "p-att", href: doc ? `/documents?doc=${doc.id}` : undefined });
  }
  const waiting = x.questions.filter((q) => q.status === "sent");
  if (waiting.length) {
    const last = waiting.map((q) => q.reminded_at ?? q.sent_at).filter((v): v is string => !!v).sort().pop();
    if (last) {
      const follow = new Date(ms(dayOf(last)) + 7 * DAY).toISOString().slice(0, 10);
      const date = follow < x.today ? x.today : follow;
      out.push({ key: "q-follow", date, title: `Follow Up On ${waiting.length} ${waiting.length === 1 ? x.labels.question : x.labels.questions}`,
        sub: `Still waiting on the client · last asked ${short(last)}`, label: "Follow Up", pill: "p-att", href: "?tab=discovery" });
    }
  }
  for (const t of x.tasks) if (t.status !== "Done" && t.due_date && (inWindow(t.due_date) || t.due_date < x.today))
    out.push({ key: `t-${t.id}`, date: t.due_date, title: t.title, sub: t.client_action ? "Client To Do" : t.status, label: t.due_date < x.today ? "Overdue" : x.labels.task, pill: t.due_date < x.today ? "p-bad" : "p-mute" });
  if (x.target && x.stage !== "Closed" && x.target >= x.today) out.push({ key: "target", date: x.target, title: "Target Finish", sub: "", label: "Target", pill: "p-gold" });
  return out.sort((a, b) => dayOf(a.date).localeCompare(dayOf(b.date)) || a.date.localeCompare(b.date));
}
const short = (d: string) => new Date(d.length === 10 ? `${d}T12:00:00` : d).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/* ---------------- Activity ---------------- */

/** Where an item came from (what clicking it opens). */
export type ActSource = "comm" | "meeting" | "note" | "message" | "answers" | "uploads" | "doc" | "task";
/** Which filter chip it belongs to. */
export type ActKind = "email" | "meeting" | "note" | "portal" | "doc" | "task";
export type ActItem = { key: string; kind: ActKind; source: ActSource; refId: string; at: string; title: string; sub: string; upcoming: boolean; done?: boolean };

export type ActivityInput = {
  now: string; // ISO timestamp
  comms: { id: string; kind: string; subject: string | null; from_name: string | null; from_email: string | null; to_text: string | null; occurred_at: string | null; preview: string | null; meeting_id: string | null; created_at: string }[];
  meetings: Meeting[];
  notes: { id: string; label: string; value: string | null; source: string | null; noted_on: string | null; created_at?: string | null; category?: string | null }[];
  messages: { id: string; sender: string; author_name: string | null; body: string; created_at: string }[];
  questions: { id: string; prompt: string; status: string; answered_at: string | null; answered_by_name: string | null }[];
  uploads: { id: string; name: string; uploaded_by_name: string | null; created_at: string; file_role?: string | null }[];
  docs: { id: string; number: string | null; doc_type: string; title: string | null; total: number; sent_at: string | null; payments?: { paid_on: string; amount: number }[] }[];
  sigs: { document_id: string | null; kind: string; status: string; created_at?: string | null; completed_at?: string | null }[];
  tasks: { id: string; title: string; status: string; due_date: string | null; created_at?: string | null; client_action?: boolean; assigned_to?: string | null }[];
  labels: { question: string; questions: string; file: string; files: string };
};

const m2 = (n: number) => `$${Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const firstName = (s: string | null | undefined) => (s ?? "").trim().split(/\s+/)[0] || "";

/** One timeline from everything that happened (or is booked) on the engagement. Upcoming items first (soonest first), then newest first. */
export function buildActivity(x: ActivityInput): ActItem[] {
  const out: ActItem[] = [];
  const nowMs = new Date(x.now).getTime();
  const future = (at: string) => ms(at) > nowMs;
  const loggedMeetingIds = new Set(x.meetings.map((m) => m.id));
  for (const c of x.comms) {
    if (c.kind === "meeting" && c.meeting_id && loggedMeetingIds.has(c.meeting_id)) continue; // the meeting itself is listed
    const at = c.occurred_at ?? c.created_at;
    out.push({ key: `c-${c.id}`, kind: c.kind === "meeting" ? "meeting" : "email", source: "comm", refId: c.id, at, upcoming: c.kind === "meeting" && future(at),
      title: c.subject || "(No Subject)", sub: [c.from_name || c.from_email ? `From ${c.from_name || c.from_email}` : null, c.to_text ? `To ${c.to_text}` : null, c.preview].filter(Boolean).join(" · ") });
  }
  for (const m of x.meetings) {
    if (!m.scheduled_at) continue;
    const up = m.status === "Scheduled" && future(m.scheduled_at);
    out.push({ key: `m-${m.id}`, kind: "meeting", source: "meeting", refId: m.id, at: m.scheduled_at, upcoming: up,
      title: m.title, sub: m.summary?.trim() || [m.location, m.attendees, m.duration_minutes ? `${m.duration_minutes} min` : null].filter(Boolean).join(" · ") || m.meeting_type || "", done: m.status === "Completed" });
  }
  for (const n of x.notes) {
    const at = n.noted_on ?? n.created_at;
    if (!at) continue;
    out.push({ key: `n-${n.id}`, kind: "note", source: "note", refId: n.id, at, upcoming: false, title: n.label, sub: [n.value, n.source].filter(Boolean).join(" · ") });
  }
  for (const m of x.messages) {
    const who = m.sender === "client" ? `Message From ${m.author_name || "The Client"}` : m.sender === "selah" ? `Message To The Client${m.author_name ? ` · ${m.author_name}` : ""}` : m.body;
    out.push({ key: `p-${m.id}`, kind: "portal", source: "message", refId: m.id, at: m.created_at, upcoming: false, title: who, sub: m.sender === "system" ? "Client Portal" : m.body });
  }
  // Answers: one line per person per day ("Marcus Answered 3 Questions").
  const ans = new Map<string, typeof x.questions>();
  for (const q of x.questions) if (q.status === "answered" && q.answered_at) {
    const k = `${q.answered_by_name ?? ""}|${q.answered_at.slice(0, 10)}`;
    ans.set(k, [...(ans.get(k) ?? []), q]);
  }
  for (const [k, qs] of ans) {
    const who = firstName(qs[0].answered_by_name) || "The Client";
    const at = qs.map((q) => q.answered_at!).sort().pop()!;
    out.push({ key: `a-${k}`, kind: "portal", source: "answers", refId: qs[0].id, at, upcoming: false,
      title: `${who} Answered ${qs.length} ${qs.length === 1 ? x.labels.question : x.labels.questions}`, sub: qs.map((q) => q.prompt).join(" · ") });
  }
  // Client uploads: one line per person per day.
  const up = new Map<string, typeof x.uploads>();
  for (const f of x.uploads) { const k = `${f.uploaded_by_name ?? ""}|${f.created_at.slice(0, 10)}`; up.set(k, [...(up.get(k) ?? []), f]); }
  for (const [k, fs] of up) {
    const who = firstName(fs[0].uploaded_by_name) || "The Client";
    out.push({ key: `u-${k}`, kind: "portal", source: "uploads", refId: fs[0].id, at: fs.map((f) => f.created_at).sort().pop()!, upcoming: false,
      title: `${who} Uploaded ${fs.length} ${fs.length === 1 ? x.labels.file : x.labels.files}`, sub: fs.map((f) => f.name).join(" · ") });
  }
  for (const d of x.docs) {
    const num = d.number ?? "Draft";
    if (d.sent_at) out.push({ key: `d-${d.id}-sent`, kind: "doc", source: "doc", refId: d.id, at: d.sent_at, upcoming: false, title: `${num} Sent${d.doc_type === "document" || !d.total ? "" : ` · ${m2(d.total)}`}`, sub: d.title ?? "" });
    for (const [i, p] of (d.payments ?? []).entries())
      out.push({ key: `d-${d.id}-pay-${i}`, kind: "doc", source: "doc", refId: d.id, at: p.paid_on, upcoming: false, title: `Payment Received · ${m2(p.amount)}`, sub: `${num}${d.title ? ` · ${d.title}` : ""}` });
  }
  for (const [i, s] of x.sigs.entries()) {
    if (s.kind !== "sign") continue;
    const d = x.docs.find((y) => y.id === s.document_id);
    const num = d?.number ?? "A Document";
    if (s.created_at) out.push({ key: `s-${i}-sent`, kind: "doc", source: "doc", refId: s.document_id ?? "", at: s.created_at, upcoming: false, title: `Sent ${num} For Signature`, sub: d?.title ?? "" });
    if (s.completed_at && s.status === "Completed") out.push({ key: `s-${i}-done`, kind: "doc", source: "doc", refId: s.document_id ?? "", at: s.completed_at, upcoming: false, title: `${num} Signed`, sub: d?.title ?? "" });
  }
  for (const t of x.tasks) {
    const at = t.due_date ?? t.created_at;
    if (!at) continue;
    out.push({ key: `t-${t.id}`, kind: "task", source: "task", refId: t.id, at, upcoming: t.status !== "Done" && !!t.due_date && dayOf(t.due_date) >= x.now.slice(0, 10),
      title: t.title, sub: [t.due_date ? `Due ${short(t.due_date)}` : null, t.status, t.client_action ? "Client To Do" : null, t.assigned_to].filter(Boolean).join(" · "), done: t.status === "Done" });
  }
  const upcoming = out.filter((a) => a.upcoming).sort((a, b) => ms(a.at) - ms(b.at));
  const past = out.filter((a) => !a.upcoming).sort((a, b) => ms(b.at) - ms(a.at));
  return [...upcoming, ...past];
}

/** Activity filter chips. Portal Messages also holds answers and uploads from the portal. */
export const ACT_FILTERS = ["all", "email", "meeting", "note", "portal", "task"] as const;
export type ActFilter = (typeof ACT_FILTERS)[number];
export const matchesFilter = (a: ActItem, f: ActFilter) => f === "all" || a.kind === f;

/* ---------------- Document families ---------------- */

export type FamilyRow = DocRow & { family: string; level: number; last: boolean; invoiced?: { invoiced: number; total: number; full: boolean } };
export type FamilyLabels = { main: string; agreement: (r: DocRow) => string; changeOrders: string; savingsShare: string; other: string };

/**
 * Documents tab: one list grouped by family. Each agreement (proposal or contract with nothing above it) is followed by
 * everything made from it (contract → invoices), then Change Orders, Savings Share Invoices, and Other.
 * Proposals carry "Invoiced $X of $Y" (same math as the document page).
 */
export function docFamilies(rows: DocRow[], savingsDocIds: Set<string>, labels: FamilyLabels): { rows: FamilyRow[]; groups: Record<string, string> } {
  const ids = new Set(rows.map((r) => r.id));
  const kids = new Map<string, DocRow[]>();
  for (const r of rows) if (r.source_doc_id && ids.has(r.source_doc_id) && r.source_doc_id !== r.id) kids.set(r.source_doc_id, [...(kids.get(r.source_doc_id) ?? []), r]);
  const byDate = (a: DocRow, b: DocRow) => a.issue_date.localeCompare(b.issue_date) || a.number.localeCompare(b.number);
  const placed = new Set<string>();
  const out: FamilyRow[] = [];
  const groups: Record<string, string> = {};
  const isCo = (r: DocRow) => r.doc_type === "change_order";
  const isShare = (r: DocRow) => savingsDocIds.has(r.id);
  const add = (r: DocRow, family: string, level: number, last: boolean, skip: (r: DocRow) => boolean) => {
    if (placed.has(r.id)) return;
    placed.add(r.id);
    out.push({ ...r, family, level, last, ...(r.doc_type === "proposal" ? { invoiced: (({ invoiced, full }) => ({ invoiced, full, total: r.total }))(invoicedAgainst(rows, r.id, r.total)) } : {}) });
    const ch = (kids.get(r.id) ?? []).filter((k) => !placed.has(k.id) && !skip(k)).sort(byDate);
    ch.forEach((k, i) => add(k, family, Math.min(level + 1, 3), i === ch.length - 1, skip));
  };
  const parentIn = (r: DocRow, set: Set<string>) => !!r.source_doc_id && set.has(r.source_doc_id) && r.source_doc_id !== r.id;
  // Agreements
  const roots = rows.filter((r) => (r.doc_type === "proposal" || r.doc_type === "contract") && !isShare(r) && !parentIn(r, ids)).sort(byDate);
  roots.forEach((r) => { const k = `fam-${r.id}`; groups[k] = roots.length === 1 ? labels.main : labels.agreement(r); add(r, k, 0, false, (c) => isCo(c) || isShare(c)); });
  // Change orders, savings share invoices, then everything else (each with what was made from it).
  const rest = (key: string, label: string, pick: (r: DocRow) => boolean, skip: (r: DocRow) => boolean) => {
    const left = rows.filter((r) => !placed.has(r.id) && pick(r));
    if (!left.length) return;
    groups[key] = label;
    const set = new Set(left.map((r) => r.id));
    left.filter((r) => !parentIn(r, set)).sort(byDate).forEach((r) => add(r, key, 0, false, skip));
  };
  rest("fam-co", labels.changeOrders, isCo, isShare);
  rest("fam-share", labels.savingsShare, isShare, () => false);
  rest("fam-other", labels.other, () => true, () => false);
  return { rows: out, groups };
}
