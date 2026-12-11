/**
 * Client Portal rules: friendly stage names, the To-Do list, savings totals and small formatters.
 * Pure functions (no database, no React) so they are easy to test.
 */
import { STAGES } from "@/lib/types";
import { term } from "@/lib/terms";
import { choiceTopic, chosenName, openChoices } from "./choices";
import { planSteps, type PlanStep } from "@/lib/release";
import type { Portal, PortalDocument, PortalEngagement, PortalFinding, PortalLocked, PortalMeeting, PortalMessage, PortalQuestion } from "./types";

/* ---------- formatting ---------- */
/**
 * Times are shown in the visitor's own time zone. The browser saves it in the `tz` cookie and the layout passes it in,
 * so the server and the browser format every time the same way (no flicker, no mismatch). Until the cookie exists, UTC.
 */
let TZ = "UTC";
/** Cookie the browser uses to tell the server its time zone. */
export const TZ_COOKIE = "sl-tz";
export function setPortalTimeZone(tz: string | null | undefined) {
  try { if (tz) { new Intl.DateTimeFormat("en-US", { timeZone: tz }); TZ = tz; } } catch { /* unknown zone: keep the last good one */ }
}
export const portalTimeZone = () => TZ;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
/** Date-only values (due dates, start dates) are calendar days, so they are shown as-is in every time zone. */
const fmt = (d: string, o: Intl.DateTimeFormatOptions) =>
  DATE_ONLY.test(d) ? new Date(`${d}T12:00:00Z`).toLocaleString("en-US", { ...o, timeZone: "UTC" }) : new Date(d).toLocaleString("en-US", { ...o, timeZone: TZ });
export const money = (n: number | null | undefined, cents = false) =>
  `$${Number(n ?? 0).toLocaleString("en-US", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 })}`;
export const shortDate = (d: string | null | undefined) => (d ? fmt(d, { month: "short", day: "numeric" }) : "");
export const longDate = (d: string | null | undefined) => (d ? fmt(d, { month: "short", day: "numeric", year: "numeric" }) : "");
export const meetingWhen = (d: string | null | undefined) =>
  d ? fmt(d, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).replace(/, (\d)/, " · $1") : "";
export const msgTime = (d: string, now = new Date()) => {
  const time = fmt(d, { hour: "numeric", minute: "2-digit" });
  const day = (x: string) => fmt(x, { year: "numeric", month: "numeric", day: "numeric" });
  if (day(d) === day(now.toISOString())) return `Today ${time}`;
  const days = (now.getTime() - new Date(d).getTime()) / 86400000;
  if (days < 6) return `${fmt(d, { weekday: "short" })} ${time}`;
  return `${shortDate(d)} ${time}`;
};
export const initialsOf = (name: string | null | undefined) =>
  (name ?? "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
export const firstName = (name: string | null | undefined) => (name ?? "").trim().split(/\s+/)[0] || "";
export function greeting(now = new Date()) {
  const h = now.getHours();
  return h < 12 ? "Good Morning" : h < 17 ? "Good Afternoon" : "Good Evening";
}
export const isUrl = (s: string | null | undefined) => !!s && /^https?:\/\/\S+$/i.test(s.trim());

/* ---------- engagement tracker ---------- */
/** Stages a client sees (Lead is internal). Uses the same stage list as the admin side. */
export const CLIENT_STAGES = STAGES.filter((s) => s !== "Lead");
/** Friendly names for the tracker. */
export const STAGE_LABEL: Record<string, string> = {
  Proposal: "Proposal", Discovery: "Discovery", Audit: "Audit", Recommendations: "Findings", Implementation: "Changes", Closed: "Complete",
};
/** Default "Now" line when Selah hasn't written one. */
const NOW_TEXT: Record<string, string> = {
  Proposal: "Your proposal is ready for review",
  Discovery: "We're gathering your information",
  Audit: "We're reviewing everything you sent",
  Recommendations: "We're writing up what we found",
  Implementation: "We're putting the changes in place",
  Closed: "All done. Thank you!",
};
/** Longer note for the "Where Things Stand" sheet. */
export const STAGE_DETAIL: Record<string, string> = {
  Proposal: "Once the proposal is signed, we get started right away.",
  Discovery: "We collect your bills, contracts and a few quick answers so we see the full picture.",
  Audit: "We go line by line through what you pay for and look for savings and better ways of working.",
  Recommendations: "We walk you through each finding and what it saves. You decide what moves forward.",
  Implementation: "We handle the calls and paperwork for the changes you approved, then confirm the savings.",
  Closed: "Your savings and documents stay here for you any time.",
};

export const stageIndex = (e: Pick<PortalEngagement, "stage">) => Math.max(0, CLIENT_STAGES.indexOf(e.stage as (typeof CLIENT_STAGES)[number]));
export const isClosed = (e: Pick<PortalEngagement, "stage">) => e.stage === "Closed";

export type TrackerStep = { stage: string; label: string; state: "done" | "now" | "next"; sub: string };
export function trackerSteps(e: PortalEngagement): TrackerStep[] {
  const cur = stageIndex(e), closed = isClosed(e);
  const entered = (s: string) => [...e.history].reverse().find((h) => h.stage === s)?.entered_at ?? null;
  return CLIENT_STAGES.map((s, i) => {
    const state = closed || i < cur ? "done" : i === cur ? "now" : "next";
    let sub = "";
    if (state === "done") sub = shortDate(entered(s)) || "Done";
    else if (state === "now") sub = "Now";
    else if (s === "Closed" && e.target_end_date) sub = shortDate(e.target_end_date);
    return { stage: s, label: STAGE_LABEL[s] ?? s, state, sub };
  });
}

export function statusPill(e: PortalEngagement): { text: string; cls: string } {
  if (isClosed(e)) return { text: "Complete", cls: "p-done" };
  if (/hold|pause/i.test(e.status ?? "")) return { text: "On Hold", cls: "p-att" };
  return { text: "In Progress", cls: "p-gold" };
}

export function nextMeeting(p: Pick<Portal, "meetings">, now = new Date()): PortalMeeting | null {
  return p.meetings.find((m) => m.scheduled_at && new Date(m.scheduled_at).getTime() + (m.duration_minutes ?? 60) * 60000 >= now.getTime()) ?? null;
}

export function whereThingsStand(e: PortalEngagement, meeting: PortalMeeting | null) {
  const cur = stageIndex(e), nextStage = CLIENT_STAGES[cur + 1];
  const now = e.client_now?.trim() || NOW_TEXT[e.stage] || "We're working on it";
  const next = e.client_next?.trim()
    || (meeting ? `${meeting.title} · ${shortDate(meeting.scheduled_at)}` : nextStage ? STAGE_LABEL[nextStage] : "Nothing else needed");
  const finish = isClosed(e) ? longDate(e.closed_date) || "Done" : longDate(e.target_end_date) || "To Be Set";
  return {
    now, next, finish,
    nowLabel: STAGE_LABEL[e.stage] ?? e.stage, nextLabel: nextStage ? STAGE_LABEL[nextStage] : null,
    nowDetail: STAGE_DETAIL[e.stage] ?? "", nextDetail: nextStage ? STAGE_DETAIL[nextStage] ?? "" : "",
  };
}

/** Engagements shown on Home: every open one, or the latest closed one when nothing is open. */
export function homeEngagements(p: Pick<Portal, "engagements">): PortalEngagement[] {
  const open = p.engagements.filter((e) => !isClosed(e));
  return open.length ? open : p.engagements.slice(0, 1);
}

/* ---------- savings ---------- */
export const isWaiting = (f: PortalFinding) => (f.status === "Identified" || f.status === "Recommended") && f.client_decision !== "approved";
export function savingsSummary(findings: PortalFinding[]) {
  const amt = (list: PortalFinding[]) => list.reduce((s, f) => s + Number(f.annual_impact ?? 0), 0);
  const waiting = findings.filter(isWaiting);
  return {
    total: amt(findings), inPlace: amt(findings.filter((f) => f.status === "Implemented")),
    approved: amt(findings.filter((f) => f.status === "Approved")),
    waitingCount: waiting.length, waitingAmount: amt(waiting), count: findings.length,
  };
}
export function findingPill(f: PortalFinding): { text: string; cls: string } {
  if (f.status === "Implemented") return { text: "In Place", cls: "p-done" };
  if (f.status === "Approved") return { text: "Approved", cls: "p-info" };
  return { text: "Waiting On You", cls: "p-gold" };
}

/* ---------- questions ---------- */
export const isAnswered = (v: unknown) =>
  !(v == null || v === "" || (Array.isArray(v) && v.length === 0) || (typeof v === "object" && !Array.isArray(v) && !((v as { file_ids?: unknown[] }).file_ids?.length)));
export const openQuestions = (qs: PortalQuestion[]) => qs.filter((q) => q.status === "sent");

/* ---------- documents ---------- */
export const DOC_KIND: Record<string, () => string> = {
  invoice: () => term("invoice").singular, proposal: () => term("proposal").singular, contract: () => term("contract").singular,
  change_order: () => term("changeOrder").singular, document: () => term("document").singular,
};
export const docKind = (d: Pick<PortalDocument, "doc_type">) => (DOC_KIND[d.doc_type] ?? DOC_KIND.document)();
export const docName = (d: PortalDocument) => d.title?.trim() || docKind(d);
export const isInvoice = (d: PortalDocument) => d.doc_type === "invoice";
export const invoiceOpen = (d: PortalDocument) => isInvoice(d) && Number(d.balance_due ?? 0) > 0.004 && !/^(paid|void|cancel)/i.test(d.status);
export const isOverdue = (d: PortalDocument, now = new Date()) => invoiceOpen(d) && !!d.due_date && new Date(`${d.due_date.slice(0, 10)}T23:59:59Z`).getTime() < now.getTime() - 86400000;
export function docPill(d: PortalDocument): { text: string; cls: string } {
  if (d.needsMySignature) return { text: "Needs Your Signature", cls: "p-gold" };
  if (d.signed || /^(signed|accepted|approved|completed)$/i.test(d.status)) return { text: `Signed${d.completedAt ? ` ${shortDate(d.completedAt)}` : ""}`, cls: "p-done" };
  if (/declin|cancel|void/i.test(d.status)) return { text: d.status, cls: "p-mute" };
  return { text: `Shared${d.sent_at ? ` ${shortDate(d.sent_at)}` : ""}`, cls: "p-info" };
}
export function invoicePill(d: PortalDocument): { text: string; cls: string } {
  if (invoiceOpen(d)) return { text: `${money(d.balance_due)} Due`, cls: isOverdue(d) ? "p-bad" : "p-att" };
  if (/^paid/i.test(d.status) || Number(d.balance_due ?? 0) <= 0.004) return { text: "Paid", cls: "p-done" };
  return { text: d.status, cls: "p-mute" };
}

/* ---------- To-Do ---------- */
export type TodoKind = "sign" | "pay" | "questions" | "upload" | "savings" | "choice";
export type Todo = { id: string; kind: TodoKind; title: string; sub: string; action: string; href: string; external?: boolean };
export type DoneItem = { id: string; kind: TodoKind; title: string; sub: string };

export function todos(p: Portal): Todo[] {
  const out: Todo[] = [];
  for (const d of p.documents.filter((x) => x.needsMySignature)) {
    out.push({
      id: `sign-${d.id}`, kind: "sign", title: `Review & Sign Your ${docKind(d)}`, sub: [d.number, d.title].filter(Boolean).join(" · "),
      action: "Review & Sign", href: d.signUrl ?? "/portal/documents", external: !!d.signUrl,
    });
  }
  const qs = openQuestions(p.questions);
  if (qs.length) {
    const mins = Math.max(1, Math.round(qs.length * 0.75));
    out.push({ id: "questions", kind: "questions", title: `Answer ${qs.length} Quick ${qs.length === 1 ? "Question" : "Questions"}`, sub: `About ${mins} ${mins === 1 ? "minute" : "minutes"} · saves as you go`, action: "Start", href: "/portal/questions" });
  }
  for (const r of p.file_requests.filter((x) => x.status === "open")) {
    out.push({ id: `up-${r.id}`, kind: "upload", title: `Upload ${r.label}`, sub: "Photos or PDFs are fine", action: "Upload", href: `/portal/files#req-${r.id}` });
  }
  for (const c of openChoices(p.choices ?? [])) {
    const n = c.options?.length ?? 0;
    out.push({ id: `choice-${c.id}`, kind: "choice", title: `Pick Your ${choiceTopic(c)}`, sub: `${n} options side by side${c.title ? ` · ${c.title}` : ""}`, action: "Choose", href: `/portal/choices#c-${c.id}` });
  }
  const waiting = p.findings.filter(isWaiting);
  if (waiting.length) {
    const s = savingsSummary(p.findings);
    out.push({ id: "savings", kind: "savings", title: `Review ${waiting.length} ${waiting.length === 1 ? "Saving" : "Savings"}`, sub: `${money(s.waitingAmount)} a year waiting on your OK`, action: "Review", href: "/portal/savings" });
  }
  for (const d of p.documents.filter(invoiceOpen)) {
    const inv = term("invoice").singular;
    out.push({
      id: `pay-${d.id}`, kind: "pay", title: d.due_date ? `${inv} ${d.number ?? ""} Is Due ${shortDate(d.due_date)}`.replace(/\s+/g, " ") : `${inv} ${d.number ?? ""}`.trim(),
      sub: [money(d.balance_due, true), d.title].filter(Boolean).join(" · "), action: `View ${inv}`, href: "/portal/invoices",
    });
  }
  return out;
}

/** Recently finished items, shown under the open To-Do list. */
export function doneItems(p: Portal): DoneItem[] {
  const out: DoneItem[] = [];
  for (const d of p.documents.filter((x) => !isInvoice(x) && x.signed && x.completedAt)) out.push({ id: `signed-${d.id}`, kind: "sign", title: `Signed ${docName(d)}`, sub: shortDate(d.completedAt) });
  const answered = p.questions.filter((q) => q.status === "answered");
  if (answered.length && !openQuestions(p.questions).length) out.push({ id: "answered", kind: "questions", title: `Answered ${answered.length} Quick ${answered.length === 1 ? "Question" : "Questions"}`, sub: "Thank you" });
  for (const r of p.file_requests.filter((x) => x.status === "received")) out.push({ id: `got-${r.id}`, kind: "upload", title: `Uploaded ${r.label}`, sub: shortDate(r.received_at) });
  for (const c of (p.choices ?? []).filter((x) => x.chosen_id)) out.push({ id: `chose-${c.id}`, kind: "choice", title: `Picked ${chosenName(c) ?? `Your ${choiceTopic(c)}`}`, sub: shortDate(c.chosen_at) });
  for (const f of p.findings.filter((x) => x.client_decision === "approved")) out.push({ id: `ok-${f.id}`, kind: "savings", title: `Approved ${f.title}`, sub: shortDate(f.client_decided_at) });
  for (const d of p.documents.filter((x) => isInvoice(x) && !invoiceOpen(x) && /^paid/i.test(x.status))) out.push({ id: `paid-${d.id}`, kind: "pay", title: `Paid ${term("invoice").singular} ${d.number ?? ""}`.trim(), sub: money(d.total, true) });
  return out;
}

/* ---------- messages ---------- */
export const unreadCount = (msgs: PortalMessage[]) => msgs.filter((m) => m.sender !== "client" && !m.read).length;
/** System notes are stored as "<Name> approved: <title>". Show "You approved: …" to the person who did it. */
export function systemText(m: PortalMessage, myName: string | null | undefined) {
  const me = (myName ?? "").trim();
  if (me && m.body.startsWith(`${me} `)) return `You ${m.body.slice(me.length + 1)}`;
  return m.body;
}

/* ---------- Release Gate: locked findings and the payment plan that opens them ---------- */
export type ReleasePlan = { e: PortalEngagement; invoice: PortalDocument | null; steps: (PlanStep & { opens: number })[]; locked: (PortalLocked & { step: number })[] };
/** One plan per engagement that still has locked findings. A finding set to a later step than the plan has opens with the last payment. */
export function releasePlans(p: Pick<Portal, "engagements" | "locked" | "documents">): ReleasePlan[] {
  return p.engagements.filter((e) => p.locked.some((l) => l.engagement_id === e.id)).map((e) => {
    const r = e.release;
    const invoice = (r?.invoice_id && p.documents.find((d) => d.id === r.invoice_id)) || null;
    const steps = planSteps(r?.rule ?? "paid", r?.payments, invoice, r?.level ?? 0);
    const locked = p.locked.filter((l) => l.engagement_id === e.id).map((l) => ({ ...l, step: r?.rule === "plan" ? Math.min(Math.max(1, l.release_step), steps.length) : 1 }));
    return { e, invoice, locked, steps: steps.map((st) => ({ ...st, opens: locked.filter((l) => l.step === st.n).length })) };
  });
}
