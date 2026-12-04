/**
 * Engagement Dashboard data layer (pure, no React, no Supabase). Turns raw engagement rows into the datasets each tile
 * draws, and runs Custom Tile Builder configs. Shared by the server loader, the client board and the tests.
 * Nothing here invents numbers: when a tile has no data its dataset is empty and the tile shows a calm empty state.
 */

/* ---------------------------------------------------------------- raw rows */

export type RawFinding = { id: string; title: string; category: string | null; status: string; annual_impact: number | null; one_time_cost: number | null;
  client_decision: string | null; client_decided_at: string | null; client_visible: boolean; created_at: string | null };
export type RawDocument = { id: string; number: string | null; doc_type: string; status: string; title: string | null; total: number | null; amount_paid: number | null;
  balance_due: number | null; issue_date: string | null; due_date: string | null; valid_until: string | null; extras: Record<string, unknown> | null; created_at: string | null };
export type RawPayment = { id: string; document_id: string; paid_on: string | null; amount: number | null };
export type RawVendor = { id: string; vendor: string; category: string | null; was_monthly: number | null; now_monthly: number | null; one_time_credit: number | null;
  status: string; verified_on: string | null; created_at: string | null };
export type RawQuestion = { id: string; status: string; section: string | null; audience: string | null; prompt: string | null; answered_at: string | null;
  answered_by_name: string | null; sent_at: string | null; created_at: string | null };
export type RawMeeting = { id: string; title: string; meeting_type: string | null; scheduled_at: string | null; duration_minutes: number | null; status: string | null };
export type RawComm = { id: string; kind: string; subject: string | null; from_name: string | null; occurred_at: string | null };
export type RawMessage = { id: string; sender: string; author_name: string | null; body: string | null; created_at: string | null };
export type RawEngagement = { id: string; name: string; fee_type: string | null; fee_amount: number | null; contingency_pct: number | null; start_date: string | null;
  target_end_date: string | null; estimated_savings: number | null; created_at: string | null };

export type DashRaw = {
  /** YYYY-MM-DD, from the server so every date math matches between server and browser. */
  today: string;
  engagement: RawEngagement;
  /** Savings Tracker terms, when the engagement has them (share of savings and for how many months). */
  terms: { share_pct: number; share_months: number } | null;
  findings: RawFinding[]; documents: RawDocument[]; payments: RawPayment[]; vendors: RawVendor[]; questions: RawQuestion[];
  meetings: RawMeeting[]; comms: RawComm[]; messages: RawMessage[]; stages: { stage: string; entered_at: string }[];
};

const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const numOrNull = (v: unknown) => (v == null || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const str = (v: unknown) => (v == null ? null : String(v));
const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

/** Database rows → clean typed rows (Postgres numerics arrive as strings; missing tables arrive as null). */
export function cleanRaw(input: Partial<Record<keyof DashRaw, unknown>> & { today: string; engagement: Record<string, unknown> }): DashRaw {
  const e = input.engagement;
  const t = input.terms as Record<string, unknown> | null | undefined;
  return {
    today: input.today.slice(0, 10),
    engagement: { id: String(e.id), name: String(e.name ?? ""), fee_type: str(e.fee_type), fee_amount: numOrNull(e.fee_amount), contingency_pct: numOrNull(e.contingency_pct),
      start_date: str(e.start_date), target_end_date: str(e.target_end_date), estimated_savings: numOrNull(e.estimated_savings), created_at: str(e.created_at) },
    terms: t ? { share_pct: num(t.share_pct), share_months: Math.max(1, Math.round(num(t.share_months) || 12)) } : null,
    findings: arr<Record<string, unknown>>(input.findings).map((f) => ({ id: String(f.id), title: String(f.title ?? ""), category: str(f.category), status: String(f.status ?? "Identified"),
      annual_impact: numOrNull(f.annual_impact), one_time_cost: numOrNull(f.one_time_cost), client_decision: str(f.client_decision), client_decided_at: str(f.client_decided_at),
      client_visible: f.client_visible === true, created_at: str(f.created_at) })),
    documents: arr<Record<string, unknown>>(input.documents).map((d) => ({ id: String(d.id), number: str(d.number), doc_type: String(d.doc_type ?? ""), status: String(d.status ?? "Draft"),
      title: str(d.title), total: numOrNull(d.total), amount_paid: numOrNull(d.amount_paid), balance_due: numOrNull(d.balance_due), issue_date: str(d.issue_date),
      due_date: str(d.due_date), valid_until: str(d.valid_until), extras: (d.extras && typeof d.extras === "object" ? d.extras : null) as Record<string, unknown> | null, created_at: str(d.created_at) })),
    payments: arr<Record<string, unknown>>(input.payments).map((p) => ({ id: String(p.id), document_id: String(p.document_id), paid_on: str(p.paid_on), amount: numOrNull(p.amount) })),
    vendors: arr<Record<string, unknown>>(input.vendors).map((v) => ({ id: String(v.id), vendor: String(v.vendor ?? ""), category: str(v.category), was_monthly: numOrNull(v.was_monthly),
      now_monthly: numOrNull(v.now_monthly), one_time_credit: numOrNull(v.one_time_credit), status: String(v.status ?? "Estimated"), verified_on: str(v.verified_on), created_at: str(v.created_at) })),
    questions: arr<Record<string, unknown>>(input.questions).map((q) => ({ id: String(q.id), status: String(q.status ?? "draft"), section: str(q.section), audience: str(q.audience),
      prompt: str(q.prompt), answered_at: str(q.answered_at), answered_by_name: str(q.answered_by_name), sent_at: str(q.sent_at), created_at: str(q.created_at) })),
    meetings: arr<Record<string, unknown>>(input.meetings).map((m) => ({ id: String(m.id), title: String(m.title ?? ""), meeting_type: str(m.meeting_type), scheduled_at: str(m.scheduled_at),
      duration_minutes: numOrNull(m.duration_minutes), status: str(m.status) })),
    comms: arr<Record<string, unknown>>(input.comms).map((c) => ({ id: String(c.id), kind: String(c.kind ?? "email"), subject: str(c.subject), from_name: str(c.from_name), occurred_at: str(c.occurred_at) })),
    messages: arr<Record<string, unknown>>(input.messages).map((m) => ({ id: String(m.id), sender: String(m.sender ?? ""), author_name: str(m.author_name),
      body: m.body == null ? null : String(m.body).slice(0, 160), created_at: str(m.created_at) })),
    stages: arr<Record<string, unknown>>(input.stages).map((s) => ({ stage: String(s.stage), entered_at: String(s.entered_at) })),
  };
}

/* ---------------------------------------------------------------- formats + dates */

export type Fmt = "money" | "num" | "hours" | "pct" | "days";
export function fmtValue(n: number, f: Fmt = "num", compact = false): string {
  if (!Number.isFinite(n)) return "—";
  if (f === "pct") return `${Math.round(n)}%`;
  if (f === "hours") return `${+n.toFixed(1)} Hrs`;
  if (f === "days") return `${+n.toFixed(1)} Days`;
  const neg = n < 0, a = Math.abs(n);
  let s: string;
  if (compact && a >= 1e6) s = `${+(a / 1e6).toFixed(1)}M`;
  else if (compact && a >= 1e4) s = `${+(a / 1e3).toFixed(a >= 1e5 ? 0 : 1)}K`;
  else s = a.toLocaleString("en-US", { maximumFractionDigits: f === "money" ? (a < 100 && a % 1 ? 2 : 0) : 1 });
  return `${neg ? "-" : ""}${f === "money" ? "$" : ""}${s}`;
}

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-11" → "Nov 2026" (or "Nov" when short). Timezone-free so server and browser agree. */
export const monthLabel = (ym: string, short = false) => { const [y, m] = ym.split("-"); const n = MON[Number(m) - 1] ?? ym; return short ? n : `${n} ${y}`; };
export const monthOf = (d: string | null | undefined) => (d && /^\d{4}-\d{2}/.test(d) ? d.slice(0, 7) : null);
export const dayOf = (d: string | null | undefined) => (d && /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(0, 10) : null);
/** "2026-12-03" → "Dec 03". */
export const shortDay = (d: string | null | undefined) => { const x = dayOf(d); return x ? `${MON[Number(x.slice(5, 7)) - 1]} ${x.slice(8, 10)}` : "—"; };
const dayNum = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5;
export const daysBetween = (a: string, b: string) => Math.round(dayNum(b) - dayNum(a));
export function addMonths(ym: string, n: number) { const y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1 + n; const yy = y + Math.floor(m / 12), mm = ((m % 12) + 12) % 12; return `${yy}-${String(mm + 1).padStart(2, "0")}`; }
/** Every month from a to b inclusive ("YYYY-MM"), capped so bad data can't make thousands. */
export function monthsBetween(a: string, b: string, cap = 36): string[] { const out: string[] = []; let m = a; while (m <= b && out.length < cap) { out.push(m); m = addMonths(m, 1); } return out; }

/* ---------------------------------------------------------------- the built-in tiles' data */

export const FINDING_STATUSES = ["Identified", "Recommended", "Approved", "Implemented", "Declined"] as const;
const isDeclined = (f: RawFinding) => f.status === "Declined" || f.client_decision === "declined";
const isApproved = (f: RawFinding) => !isDeclined(f) && (f.status === "Approved" || f.status === "Implemented" || f.client_decision === "approved");
const vendorYearly = (v: RawVendor) => Math.max(0, (num(v.was_monthly) - num(v.now_monthly)) * 12);
const vendorMonthly = (v: RawVendor) => Math.max(0, num(v.was_monthly) - num(v.now_monthly));
const liveInvoice = (d: RawDocument) => d.doc_type === "invoice" && d.status !== "Void";
const sentInvoice = (d: RawDocument) => liveInvoice(d) && d.status !== "Draft";

/** Invoice status the client would see today (Sent + past due with a balance → Overdue). */
export function invoiceStatus(d: RawDocument, today: string): string {
  if (["Sent", "Partially Paid", "Overdue"].includes(d.status)) {
    if (d.due_date && d.due_date < today && num(d.balance_due) > 0.004) return "Overdue";
    return d.status === "Overdue" ? "Sent" : d.status;
  }
  return d.status;
}

export type Point = { label: string; value: number; key?: string; color?: string; title?: string };
export type OrbitPlanet = { id: string; title: string; sub: string; ring: 0 | 1 | 2; value: number; category: string };
export type ActivityItem = { id: string; when: string; title: string; sub: string; kind: "answer" | "message" | "decision" | "payment" | "email" | "meeting" };

export type DashData = {
  today: string;
  savings: { found: number; approved: number; verified: number; verifiedMonthly: number; goal: number | null; foundThisWeek: number; verifiedVendors: number };
  fee: { fixed: number; expected: number; billed: number; collected: number; sharePct: number; shareMonths: number };
  time: { start: string | null; target: string | null; daysLeft: number | null; daysTotal: number | null; pctUsed: number | null };
  sparks: { found: number[]; verified: number[]; collected: number[] };
  orbit: OrbitPlanet[];
  categories: Point[];
  billedByMonth: { label: string; billed: number; collected: number }[];
  invoiceStatus: Point[];
  questions: { answered: number; waiting: number; notSent: number; notNeeded: number; total: number };
  monthly: { points: Point[]; splitAt: number; goal: number | null };
  findingsByStatus: Point[];
  docsSigned: Point[];
  activity: ActivityItem[];
  meetings: { id: string; title: string; when: string; minutes: number | null; status: string; upcoming: boolean }[];
  cycle: { responseDays: number | null; responseCount: number; payDays: number | null; payCount: number; approvalDays: number | null; approvalCount: number };
};

const sum = <T,>(rows: T[], f: (r: T) => number) => rows.reduce((a, r) => a + f(r), 0);
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
/** Running total by month for the last `n` months (a sparkline); empty when there is nothing to draw. */
function cumulative(events: { month: string | null; value: number }[], today: string, n = 6): number[] {
  const ev = events.filter((e) => e.month && e.value);
  if (!ev.length) return [];
  const end = today.slice(0, 7); const months = monthsBetween(addMonths(end, -(n - 1)), end);
  return months.map((m) => sum(ev.filter((e) => e.month! <= m), (e) => e.value));
}

export const STATUS_COLOR: Record<string, string> = {
  Identified: "var(--sl-blue-soft)", Recommended: "var(--sl-amber)", Approved: "var(--sl-yellow)", Implemented: "var(--sl-violet)", Declined: "var(--sl-faint)",
  Paid: "var(--sl-lime)", "Partially Paid": "var(--sl-amber)", Sent: "var(--sl-blue-soft)", Overdue: "var(--sl-red)", Draft: "var(--sl-faint)",
  Signed: "var(--sl-lime)", Waiting: "var(--sl-amber)",
};
export const PALETTE = ["var(--sl-yellow)", "var(--sl-blue-soft)", "var(--sl-blue)", "var(--sl-lime)", "var(--sl-violet)", "var(--sl-amber)", "var(--sl-faint)"];

export function buildDashboard(raw: DashRaw): DashData {
  const { today, engagement: e } = raw;
  const live = raw.findings.filter((f) => !isDeclined(f));
  const approved = live.filter(isApproved);
  const verifiedV = raw.vendors.filter((v) => v.status === "Verified");
  const found = sum(live, (f) => num(f.annual_impact));
  const approvedAmt = sum(approved, (f) => num(f.annual_impact));
  const verified = sum(verifiedV, vendorYearly);
  const weekAgo = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10) - 7)).toISOString().slice(0, 10);

  // Money
  const invoices = raw.documents.filter(sentInvoice);
  const invIds = new Set(raw.documents.filter(liveInvoice).map((d) => d.id));
  const pays = raw.payments.filter((p) => invIds.has(p.document_id) && num(p.amount) > 0);
  const billed = sum(invoices, (d) => num(d.total));
  const collected = pays.length ? sum(pays, (p) => num(p.amount)) : sum(invoices, (d) => num(d.amount_paid));
  const fixed = num(e.fee_amount);
  const sharePct = raw.terms?.share_pct ?? num(e.contingency_pct);
  const shareMonths = raw.terms?.share_months ?? 12;
  const expected = fixed + (sharePct / 100) * approvedAmt * (shareMonths / 12);

  // Time
  const start = dayOf(e.start_date) ?? dayOf(e.created_at), target = dayOf(e.target_end_date);
  const daysLeft = target ? daysBetween(today, target) : null;
  const daysTotal = start && target ? Math.max(1, daysBetween(start, target)) : null;
  const pctUsed = start && daysTotal ? Math.max(0, Math.min(100, Math.round((daysBetween(start, today) / daysTotal) * 100))) : null;

  // Categories (found, per year)
  const catMap = new Map<string, number>();
  live.forEach((f) => { const k = f.category || "Other"; catMap.set(k, (catMap.get(k) ?? 0) + num(f.annual_impact)); });
  const categories = [...catMap].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([label, value], i) => ({ label, value, color: PALETTE[i % PALETTE.length] }));

  // Billed vs collected by month
  const bMonths = new Set<string>();
  invoices.forEach((d) => { const m = monthOf(d.issue_date ?? d.created_at); if (m) bMonths.add(m); });
  pays.forEach((p) => { const m = monthOf(p.paid_on); if (m) bMonths.add(m); });
  const bSorted = [...bMonths].sort();
  const billedByMonth = bSorted.length ? monthsBetween(bSorted[0], bSorted[bSorted.length - 1], 12).map((m) => ({
    label: monthLabel(m, true),
    billed: sum(invoices.filter((d) => monthOf(d.issue_date ?? d.created_at) === m), (d) => num(d.total)),
    collected: pays.length ? sum(pays.filter((p) => monthOf(p.paid_on) === m), (p) => num(p.amount)) : sum(invoices.filter((d) => monthOf(d.issue_date) === m), (d) => num(d.amount_paid)),
  })) : [];

  // Invoice $ by status
  const stMap = new Map<string, number>();
  raw.documents.filter(liveInvoice).forEach((d) => { const s = invoiceStatus(d, today); stMap.set(s, (stMap.get(s) ?? 0) + num(d.total)); });
  const invoiceStatusPts = [...stMap].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([label, value], i) => ({ label, value, color: STATUS_COLOR[label] ?? PALETTE[i % PALETTE.length] }));

  // Questions
  const q = raw.questions;
  const questions = { answered: q.filter((x) => x.status === "answered").length, waiting: q.filter((x) => x.status === "sent").length,
    notSent: q.filter((x) => x.status === "draft").length, notNeeded: q.filter((x) => x.status === "not_needed").length, total: q.filter((x) => x.status !== "not_needed").length };

  // Monthly savings verified (running monthly total), then projected from approved findings.
  const vMonths = verifiedV.map((v) => monthOf(v.verified_on ?? v.created_at)).filter(Boolean) as string[];
  const nowM = today.slice(0, 7);
  let monthly: DashData["monthly"] = { points: [], splitAt: -1, goal: e.estimated_savings ? num(e.estimated_savings) / 12 : null };
  const verifiedMonthly = sum(verifiedV, vendorMonthly);
  if (vMonths.length || approvedAmt > 0) {
    const first = vMonths.length ? [...vMonths].sort()[0] : nowM;
    const past = monthsBetween(first < addMonths(nowM, -11) ? addMonths(nowM, -11) : first, nowM);
    const pts: Point[] = past.map((m) => ({ key: m, label: monthLabel(m, true), value: sum(verifiedV.filter((v) => (monthOf(v.verified_on ?? v.created_at) ?? "9999") <= m), vendorMonthly) }));
    const projected = Math.max(verifiedMonthly, approvedAmt / 12);
    const splitAt = pts.length - 1;
    if (projected > verifiedMonthly + 0.5) for (let i = 1; i <= 3; i++) { const m = addMonths(nowM, i); pts.push({ key: m, label: monthLabel(m, true), value: projected, title: "Projected" }); }
    monthly = { points: pts, splitAt, goal: monthly.goal };
  }

  const findingsByStatus = FINDING_STATUSES.map((s) => ({ label: s, value: raw.findings.filter((f) => f.status === s).length, color: STATUS_COLOR[s] }));

  // Documents signed vs waiting (proposals, contracts, change orders)
  const sigDocs = raw.documents.filter((d) => ["proposal", "contract", "change_order"].includes(d.doc_type) && d.status !== "Draft" && d.status !== "Void");
  const signed = sigDocs.filter((d) => ["Accepted", "Signed", "Completed", "Approved", "Active"].includes(d.status)).length;
  const waitingSig = sigDocs.filter((d) => ["Sent", "Pending Approval", "Viewed"].includes(d.status)).length;
  const docsSigned = [{ label: "Signed", value: signed, color: STATUS_COLOR.Signed }, { label: "Waiting", value: waitingSig, color: STATUS_COLOR.Waiting }].filter((p) => p.value > 0);

  // What the client did lately (and emails / meetings logged), newest first.
  const act: ActivityItem[] = [];
  q.filter((x) => x.status === "answered" && x.answered_at).forEach((x) => act.push({ id: `q${x.id}`, when: x.answered_at!, kind: "answer", title: `Answered: ${x.prompt ?? "A Question"}`, sub: x.answered_by_name ?? "Client" }));
  raw.messages.filter((m) => m.sender === "client" && m.created_at).forEach((m) => act.push({ id: `m${m.id}`, when: m.created_at!, kind: "message", title: m.body ? `Message: ${m.body}` : "Sent A Message", sub: m.author_name ?? "Client" }));
  raw.findings.filter((f) => f.client_decision && f.client_decided_at).forEach((f) => act.push({ id: `d${f.id}`, when: f.client_decided_at!, kind: "decision", title: `${f.client_decision === "approved" ? "Approved" : "Decided On"}: ${f.title}`, sub: "Client Portal" }));
  pays.filter((p) => p.paid_on).forEach((p) => { const d = raw.documents.find((x) => x.id === p.document_id); act.push({ id: `p${p.id}`, when: p.paid_on!, kind: "payment", title: `Paid ${fmtValue(num(p.amount), "money")}`, sub: d?.number ?? "Invoice" }); });
  raw.comms.filter((c) => c.occurred_at).forEach((c) => act.push({ id: `c${c.id}`, when: c.occurred_at!, kind: c.kind === "meeting" ? "meeting" : "email", title: c.subject || (c.kind === "meeting" ? "Meeting" : "Email"), sub: c.from_name ?? "" }));
  act.sort((a, b) => (a.when < b.when ? 1 : a.when > b.when ? -1 : 0));

  const meetings = raw.meetings.filter((m) => !/cancel/i.test(m.status ?? "")).map((m) => ({ id: m.id, title: m.title, when: m.scheduled_at ?? "", minutes: m.duration_minutes,
    status: m.status ?? "Scheduled", upcoming: !!m.scheduled_at && m.scheduled_at.slice(0, 10) >= today }))
    .sort((a, b) => (a.upcoming !== b.upcoming ? (a.upcoming ? -1 : 1) : a.upcoming ? a.when.localeCompare(b.when) : b.when.localeCompare(a.when)));

  // Cycle times (research: response time, invoice-to-payment, approval cycle).
  const resp = q.filter((x) => x.sent_at && x.answered_at).map((x) => Math.max(0, daysBetween(dayOf(x.sent_at)!, dayOf(x.answered_at)!)));
  const payDays = raw.documents.filter((d) => liveInvoice(d) && d.issue_date).flatMap((d) => {
    const ps = pays.filter((p) => p.document_id === d.id && p.paid_on).map((p) => p.paid_on!).sort();
    return ps.length && num(d.balance_due) <= 0.004 ? [Math.max(0, daysBetween(d.issue_date!, ps[ps.length - 1]))] : [];
  });
  const appr = raw.findings.filter((f) => f.client_decision && f.client_decided_at && f.created_at).map((f) => Math.max(0, daysBetween(dayOf(f.created_at)!, dayOf(f.client_decided_at)!)));

  return {
    today,
    savings: { found, approved: approvedAmt, verified, verifiedMonthly, goal: e.estimated_savings ? num(e.estimated_savings) : null,
      foundThisWeek: live.filter((f) => (dayOf(f.created_at) ?? "") > weekAgo).length, verifiedVendors: verifiedV.length },
    fee: { fixed, expected, billed, collected, sharePct, shareMonths },
    time: { start, target, daysLeft, daysTotal, pctUsed },
    sparks: {
      found: cumulative(live.map((f) => ({ month: monthOf(f.created_at), value: num(f.annual_impact) })), today),
      verified: cumulative(verifiedV.map((v) => ({ month: monthOf(v.verified_on ?? v.created_at), value: vendorYearly(v) })), today),
      collected: cumulative(pays.map((p) => ({ month: monthOf(p.paid_on), value: num(p.amount) })), today),
    },
    orbit: [
      ...verifiedV.map((v) => ({ id: `v${v.id}`, title: v.vendor, sub: "Verified", ring: 0 as const, value: vendorYearly(v), category: v.category || "Other" })),
      ...approved.map((f) => ({ id: `f${f.id}`, title: f.title, sub: f.status, ring: 1 as const, value: num(f.annual_impact), category: f.category || "Other" })),
      ...live.filter((f) => !isApproved(f)).map((f) => ({ id: `f${f.id}`, title: f.title, sub: f.status, ring: 2 as const, value: num(f.annual_impact), category: f.category || "Other" })),
    ],
    categories, billedByMonth, invoiceStatus: invoiceStatusPts, questions, monthly, findingsByStatus, docsSigned,
    activity: act.slice(0, 12), meetings,
    cycle: { responseDays: avg(resp), responseCount: resp.length, payDays: avg(payDays), payCount: payDays.length, approvalDays: avg(appr), approvalCount: appr.length },
  };
}

/* ---------------------------------------------------------------- Custom Tile Builder */

export type SourceKey = "Findings" | "Invoices" | "Savings Vendors" | "Questions" | "Documents" | "Meetings" | "Time";
export const SOURCE_KEYS: SourceKey[] = ["Findings", "Invoices", "Savings Vendors", "Questions", "Documents", "Meetings", "Time"];
type Row = Record<string, string | number | null> & { __src: SourceKey; __date: string | null };
type SourceDef = { fields: Record<string, string>; measures: Record<string, [string, Fmt]>; help: string };

/** Every source shares the same field keys where they mean the same thing (Status, Month, Category…), so any can be combined. */
export const SOURCES: Record<SourceKey, SourceDef> = {
  Findings: { fields: { category: "Category", status: "Status", decision: "Client Decision", month: "Month" },
    measures: { amount: ["Annual Savings", "money"], one_time: ["One-Time Cost", "money"] }, help: "Every finding, with its yearly savings." },
  Invoices: { fields: { type: "Type", status: "Status", month: "Month" },
    measures: { amount: ["Amount", "money"], paid: ["Paid", "money"], balance: ["Balance Due", "money"] }, help: "Invoices on this engagement (not drafts or voided)." },
  "Savings Vendors": { fields: { vendor: "Vendor", category: "Category", status: "Status", month: "Month" },
    measures: { amount: ["Savings / Yr", "money"], before: ["Monthly Bill Before", "money"], after: ["Monthly Bill After", "money"] }, help: "Bills tracked in the Savings Tracker." },
  Questions: { fields: { topic: "Topic", who: "Who Answers", status: "Status", month: "Month" }, measures: {}, help: "Discovery questions for the client." },
  Documents: { fields: { type: "Type", status: "Status", month: "Month" }, measures: { amount: ["Amount", "money"] }, help: "Proposals, contracts, change orders and invoices." },
  Meetings: { fields: { type: "Type", status: "Status", month: "Month" }, measures: { hours: ["Hours", "hours"] }, help: "Meetings on this engagement." },
  Time: { fields: { activity: "Activity", month: "Month" }, measures: { hours: ["Hours", "hours"] }, help: "Time spent, from meeting lengths (until time tracking is added)." },
};
const MEASURE_SHARED_LABEL: Record<string, string> = { amount: "Amount", hours: "Hours" };
/** Any measure name from any source (or the shared name, e.g. "Amount") → its field key, so a formula works on combined sources. */
const MEASURE_BY_LABEL = new Map<string, string>([
  ...Object.entries(MEASURE_SHARED_LABEL).map(([k, l]) => [l.toLowerCase(), k] as [string, string]),
  ...Object.values(SOURCES).flatMap((d) => Object.entries(d.measures).map(([k, [l]]) => [l.toLowerCase(), k] as [string, string])),
]);
const QSTATUS: Record<string, string> = { draft: "Not Sent", sent: "Waiting", answered: "Answered", not_needed: "Not Needed" };
const DOC_TYPE: Record<string, string> = { invoice: "Invoice", proposal: "Proposal", contract: "Contract", change_order: "Change Order" };
const cap = (s: string) => s.replace(/(^|[\s_-])(\w)/g, (_m, a: string, b: string) => `${a === "_" ? " " : a}${b.toUpperCase()}`);

export function sourceRows(raw: DashRaw): Record<SourceKey, Row[]> {
  const t = raw.today;
  const r = (src: SourceKey, date: string | null, o: Record<string, string | number | null>): Row => ({ ...o, __src: src, __date: dayOf(date), month: monthOf(date) });
  return {
    Findings: raw.findings.map((f) => r("Findings", f.created_at, { category: f.category || "Other", status: f.status, decision: f.client_decision ? cap(f.client_decision) : "Not Decided",
      amount: num(f.annual_impact), one_time: num(f.one_time_cost), name: f.title })),
    Invoices: raw.documents.filter(sentInvoice).map((d) => r("Invoices", d.issue_date ?? d.created_at, { type: d.extras?.deposit ? "Deposit" : "Invoice", status: invoiceStatus(d, t),
      amount: num(d.total), paid: num(d.amount_paid), balance: num(d.balance_due), name: d.number })),
    "Savings Vendors": raw.vendors.map((v) => r("Savings Vendors", v.verified_on ?? v.created_at, { vendor: v.vendor, category: v.category || "Other", status: v.status,
      amount: vendorYearly(v), before: num(v.was_monthly), after: num(v.now_monthly), name: v.vendor })),
    Questions: raw.questions.map((q) => r("Questions", q.sent_at ?? q.created_at, { topic: q.section || "General", who: q.audience || "Anyone", status: QSTATUS[q.status] ?? cap(q.status), name: q.prompt })),
    Documents: raw.documents.filter((d) => d.status !== "Void").map((d) => r("Documents", d.issue_date ?? d.created_at, { type: DOC_TYPE[d.doc_type] ?? cap(d.doc_type),
      status: d.doc_type === "invoice" ? invoiceStatus(d, t) : d.status, amount: num(d.total), name: d.number ?? d.title })),
    Meetings: raw.meetings.map((m) => r("Meetings", m.scheduled_at, { type: m.meeting_type || "Meeting", status: m.status || "Scheduled", hours: num(m.duration_minutes) / 60, name: m.title })),
    Time: raw.meetings.filter((m) => num(m.duration_minutes) > 0 && !/cancel/i.test(m.status ?? "") && (m.scheduled_at ?? "9999").slice(0, 10) <= t)
      .map((m) => r("Time", m.scheduled_at, { activity: m.meeting_type || "Meeting", hours: num(m.duration_minutes) / 60, name: m.title })),
  };
}

export type Calc = "sum" | "avg" | "count" | "max" | "min" | "formula";
export const CALCS: [Calc, string][] = [["sum", "Total"], ["avg", "Average"], ["count", "Count"], ["max", "Highest"], ["min", "Lowest"], ["formula", "Custom Formula"]];
export type ChartKind = "number" | "bar" | "line" | "area" | "donut" | "ring" | "funnel" | "table" | "goal" | "ranked";
export const CHARTS: [ChartKind, string][] = [["number", "Number"], ["bar", "Bar"], ["line", "Line"], ["area", "Area"], ["donut", "Donut"], ["ring", "Ring"], ["funnel", "Funnel"],
  ["table", "Table"], ["goal", "Goal Tracker"], ["ranked", "Ranked List"]];
export type Combine = "add" | "stack" | "side";
export const COMBINES: [Combine, string][] = [["add", "Add Together"], ["stack", "Stack By Source"], ["side", "Side By Side"]];
export type ColorKey = "gold" | "blue" | "green" | "violet" | "amber";
export const COLORS: [ColorKey, string, string][] = [["gold", "Gold", "var(--sl-yellow)"], ["blue", "Blue", "var(--sl-blue-soft)"], ["green", "Green", "var(--sl-lime)"],
  ["violet", "Violet", "var(--sl-violet)"], ["amber", "Amber", "var(--sl-amber)"]];
export const colorVar = (k: ColorKey | undefined) => COLORS.find((c) => c[0] === k)?.[2] ?? COLORS[0][2];
export type RangeKey = "all" | "30" | "90" | "365" | "ytd";
export const RANGES: [RangeKey, string][] = [["all", "All Time"], ["30", "Last 30 Days"], ["90", "Last 90 Days"], ["365", "Last 12 Months"], ["ytd", "This Year"]];
export type SortKey = "value-desc" | "value-asc" | "label";
export const SORTS: [SortKey, string][] = [["value-desc", "Biggest First"], ["value-asc", "Smallest First"], ["label", "A To Z / By Date"]];
export type Filter = { field: string; op: "is" | "not" | "has"; value: string };
export type SizeKey = "S" | "M" | "L" | "W" | "XL";
export const SIZE_W: Record<SizeKey, number> = { S: 6, M: 8, L: 12, W: 16, XL: 24 };

export type TileConfig = {
  title: string; sources: SourceKey[]; measure: string; calc: Calc; formula: string; group: string; combine: Combine; show: ChartKind;
  sort: SortKey; top: number; goal: number | null; color: ColorKey; size: SizeKey; filters: Filter[]; range: RangeKey; showValues: boolean; description: string;
};
export const NEW_CONFIG: TileConfig = { title: "Savings By Vendor", sources: ["Savings Vendors"], measure: "amount", calc: "sum", formula: "[amount] * 0.25", group: "vendor",
  combine: "add", show: "ranked", sort: "value-desc", top: 6, goal: null, color: "gold", size: "M", filters: [], range: "all", showValues: true, description: "" };

/** Accepts anything (old saved configs, bad JSON) and returns a safe, complete config. */
export function cleanConfig(c: Partial<TileConfig> | null | undefined): TileConfig {
  const x = { ...NEW_CONFIG, ...(c ?? {}) };
  const sources = (Array.isArray(x.sources) ? x.sources : []).filter((s): s is SourceKey => SOURCE_KEYS.includes(s as SourceKey));
  const out: TileConfig = {
    title: String(x.title ?? "").slice(0, 80) || "Custom Tile", sources: sources.length ? [...new Set(sources)] : ["Findings"],
    measure: String(x.measure || "__count"), calc: CALCS.some((k) => k[0] === x.calc) ? x.calc : "sum", formula: String(x.formula ?? "").slice(0, 200),
    group: String(x.group || "__none"), combine: COMBINES.some((k) => k[0] === x.combine) ? x.combine : "add", show: CHARTS.some((k) => k[0] === x.show) ? x.show : "bar",
    sort: SORTS.some((k) => k[0] === x.sort) ? x.sort : "value-desc", top: Math.max(0, Math.min(50, Math.round(Number(x.top) || 0))),
    goal: x.goal == null || !Number.isFinite(Number(x.goal)) || Number(x.goal) <= 0 ? null : Number(x.goal), color: COLORS.some((k) => k[0] === x.color) ? x.color : "gold",
    size: (["S", "M", "L", "W", "XL"] as SizeKey[]).includes(x.size) ? x.size : "M",
    filters: (Array.isArray(x.filters) ? x.filters : []).slice(0, 12).map((f) => ({ field: String(f?.field ?? ""), op: (["is", "not", "has"] as const).includes(f?.op) ? f.op : "is", value: String(f?.value ?? "") })),
    range: RANGES.some((k) => k[0] === x.range) ? x.range : "all", showValues: x.showValues !== false, description: String(x.description ?? "").slice(0, 400),
  };
  // Keep the measure / grouping valid for the chosen sources.
  const o = builderOptions(out.sources);
  if (!o.measures.some((m) => m.key === out.measure)) out.measure = o.measures[0].key;
  if (out.group !== "__none" && !o.groups.some((g) => g.key === out.group)) out.group = o.groups[0]?.key ?? "__none";
  if (out.sources.length < 2) out.combine = "add";
  return out;
}

export type Opt = { key: string; label: string; fmt?: Fmt };
/**
 * Measures and groupings offered for the chosen sources (DESIGN §8): only the ones every selected source shares,
 * plus "Source" as a grouping when more than one source is picked. Count is always offered.
 */
export function builderOptions(sources: SourceKey[]): { measures: Opt[]; groups: Opt[]; filterFields: Opt[] } {
  const defs = sources.map((s) => SOURCES[s]).filter(Boolean);
  if (!defs.length) return { measures: [{ key: "__count", label: "Count", fmt: "num" }], groups: [], filterFields: [] };
  const shared = <K extends "fields" | "measures">(k: K) => Object.keys(defs[0][k]).filter((key) => defs.every((d) => key in d[k]));
  const multi = defs.length > 1;
  const measures: Opt[] = [{ key: "__count", label: "Count", fmt: "num" }, ...shared("measures").map((k) => ({ key: k, label: multi ? (MEASURE_SHARED_LABEL[k] ?? defs[0].measures[k][0]) : defs[0].measures[k][0], fmt: defs[0].measures[k][1] }))];
  const groups: Opt[] = [...(multi ? [{ key: "__src", label: "Source" }] : []), ...shared("fields").map((k) => ({ key: k, label: defs[0].fields[k] }))];
  const all = new Map<string, string>(); defs.forEach((d) => Object.entries(d.fields).forEach(([k, l]) => all.set(k, l)));
  return { measures, groups, filterFields: [...all].map(([key, label]) => ({ key, label })) };
}

/** Distinct values of a field across the chosen sources (filter pick lists). */
export function fieldValues(rows: Record<SourceKey, Row[]>, sources: SourceKey[], field: string): string[] {
  const s = new Set<string>();
  sources.forEach((src) => rows[src]?.forEach((r) => { const v = r[field]; if (v != null && v !== "") s.add(field === "month" ? monthLabel(String(v)) : String(v)); }));
  return [...s].sort();
}

/* ---- Custom formula: a tiny, safe calculator. Numbers, [field] names, + - * / and parentheses. No code is ever run. ---- */
type Tok = { t: "n"; v: number } | { t: "f"; v: string } | { t: "o"; v: string };
export function tokenize(src: string): Tok[] {
  const out: Tok[] = []; let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (/[\d.]/.test(ch)) { const m = /^\d*\.?\d+(?:e[+-]?\d+)?|^\d+\.?/i.exec(src.slice(i))!; out.push({ t: "n", v: Number(m[0]) }); i += m[0].length; continue; }
    if (ch === "[") { const end = src.indexOf("]", i); if (end < 0) throw new Error("Missing ]"); out.push({ t: "f", v: src.slice(i + 1, end).trim() }); i = end + 1; continue; }
    if ("+-*/()%".includes(ch)) { out.push({ t: "o", v: ch }); i++; continue; }
    throw new Error(`Can't read "${ch}"`);
  }
  return out;
}
/** Evaluates a formula for one row. `look` turns a [field] name into a number. Throws on bad formulas. */
export function evalFormula(src: string, look: (name: string) => number): number {
  const toks = tokenize(src); let p = 0;
  const peek = () => toks[p];
  const expr = (): number => { let v = term(); while (peek()?.t === "o" && (peek().v === "+" || peek().v === "-")) { const o = toks[p++].v; const r = term(); v = o === "+" ? v + r : v - r; } return v; };
  const term = (): number => { let v = unary(); while (peek()?.t === "o" && ["*", "/", "%"].includes(peek().v as string)) { const o = toks[p++].v; const r = unary(); v = o === "*" ? v * r : o === "/" ? (r === 0 ? 0 : v / r) : v * (r / 100); } return v; };
  const unary = (): number => { if (peek()?.t === "o" && peek().v === "-") { p++; return -unary(); } if (peek()?.t === "o" && peek().v === "+") { p++; return unary(); } return atom(); };
  const atom = (): number => {
    const k = toks[p++]; if (!k) throw new Error("Formula ends too soon");
    if (k.t === "n") return k.v;
    if (k.t === "f") return look(k.v);
    if (k.v === "(") { const v = expr(); if (toks[p++]?.v !== ")") throw new Error("Missing )"); return v; }
    throw new Error(`Unexpected "${k.v}"`);
  };
  const v = expr(); if (p < toks.length) throw new Error(`Unexpected "${String(toks[p].v)}"`);
  return Number.isFinite(v) ? v : 0;
}
/** Checks a formula against the chosen sources: "" when it's fine, otherwise a short plain-language problem. */
export function formulaProblem(src: string, sources: SourceKey[]): string {
  if (!src.trim()) return "Type a formula, e.g. [amount] * 0.25";
  const known = new Set<string>(Object.keys(MEASURE_SHARED_LABEL).flatMap((k) => (sources.every((s) => k in SOURCES[s].measures) ? [k, MEASURE_SHARED_LABEL[k].toLowerCase()] : []))); sources.forEach((s) => Object.entries(SOURCES[s].measures).forEach(([k, [l]]) => { known.add(k.toLowerCase()); known.add(l.toLowerCase()); }));
  try {
    const bad = tokenize(src).filter((t) => t.t === "f" && !known.has(String(t.v).toLowerCase())).map((t) => t.v);
    if (bad.length) return `Unknown field: [${bad[0]}]`;
    evalFormula(src, () => 1); return "";
  } catch (e) { return (e as Error).message; }
}

function inRange(date: string | null, range: RangeKey, today: string) {
  if (range === "all") return true; if (!date) return false;
  if (range === "ytd") return date.slice(0, 4) === today.slice(0, 4) && date <= today;
  const d = daysBetween(date, today); return d >= 0 && d <= Number(range);
}

export type TileResult = { points: (Point & { parts?: Record<string, number> })[]; series: string[]; fmt: Fmt; total: number; rows: number; error?: string };

/** Runs a Custom Tile config on the rows: filter → value per row → group (and split by source) → calculate → sort → top. */
export function runTile(cfgIn: TileConfig, rowsBySrc: Record<SourceKey, Row[]>, today: string): TileResult {
  const cfg = cleanConfig(cfgIn);
  const o = builderOptions(cfg.sources);
  const mOpt = o.measures.find((m) => m.key === cfg.measure) ?? o.measures[0];
  const fmt: Fmt = cfg.calc === "count" || mOpt.key === "__count" ? "num" : cfg.calc === "formula" ? (mOpt.fmt === "hours" ? "num" : mOpt.fmt ?? "num") : mOpt.fmt ?? "num";
  let rows = cfg.sources.flatMap((s) => rowsBySrc[s] ?? []).filter((r) => inRange(r.__date, cfg.range, today));
  for (const f of cfg.filters) {
    if (!f.field || !f.value) continue;
    const want = f.value.toLowerCase();
    rows = rows.filter((r) => { const raw = r[f.field]; const v = (f.field === "month" && raw ? monthLabel(String(raw)) : String(raw ?? "")).toLowerCase();
      const hit = f.op === "has" ? v.includes(want) : v === want; return f.op === "not" ? !hit : hit; });
  }
  let error: string | undefined;
  const valueOf = (r: Row): number => {
    if (cfg.calc === "count" || (mOpt.key === "__count" && cfg.calc !== "formula")) return 1;
    if (cfg.calc === "formula") {
      try {
        return evalFormula(cfg.formula, (name) => { const n = name.toLowerCase(); const def = SOURCES[r.__src].measures;
          const key = Object.keys(def).find((k) => k.toLowerCase() === n || def[k][0].toLowerCase() === n) ?? MEASURE_BY_LABEL.get(n); return key ? num(r[key]) : 0; });
      } catch (e) { error = (e as Error).message; return 0; }
    }
    return num(r[mOpt.key]);
  };
  const split = cfg.sources.length > 1 && cfg.combine !== "add" && cfg.group !== "__src";
  const groups = new Map<string, { label: string; all: number[]; by: Map<string, number[]> }>();
  for (const r of rows) {
    const raw = cfg.group === "__none" ? "All" : cfg.group === "__src" ? r.__src : (r[cfg.group] ?? "—");
    const key = String(raw); const label = cfg.group === "month" && raw !== "—" ? monthLabel(key) : key;
    const g = groups.get(key) ?? { label, all: [] as number[], by: new Map<string, number[]>() }; groups.set(key, g);
    const v = valueOf(r); g.all.push(v);
    if (split) { const b = g.by.get(r.__src) ?? []; b.push(v); g.by.set(r.__src, b); }
  }
  const agg = (vs: number[]) => {
    if (!vs.length) return 0;
    switch (cfg.calc) { case "avg": return vs.reduce((a, b) => a + b, 0) / vs.length; case "count": return vs.length;
      case "max": return Math.max(...vs); case "min": return Math.min(...vs); default: return vs.reduce((a, b) => a + b, 0); }
  };
  let points = [...groups].map(([key, g]) => ({ key, label: g.label, value: agg(g.all), parts: split ? Object.fromEntries(cfg.sources.map((s) => [s, agg(g.by.get(s) ?? [])])) : undefined }));
  const chrono = cfg.group === "month" || cfg.show === "line" || cfg.show === "area";
  if (cfg.group === "month" || (chrono && cfg.sort === "label")) points.sort((a, b) => a.key.localeCompare(b.key));
  else if (cfg.sort === "label") points.sort((a, b) => a.label.localeCompare(b.label));
  else if (cfg.sort === "value-asc") points.sort((a, b) => a.value - b.value);
  else points.sort((a, b) => b.value - a.value);
  if (cfg.show === "funnel") points.sort((a, b) => b.value - a.value);
  if (cfg.top > 0 && !(cfg.group === "month")) points = points.slice(0, cfg.top);
  else if (cfg.top > 0) points = points.slice(-cfg.top);
  const all = rows.map(valueOf);
  const total = cfg.calc === "avg" ? (all.length ? all.reduce((a, b) => a + b, 0) / all.length : 0) : cfg.calc === "max" ? (all.length ? Math.max(...all) : 0)
    : cfg.calc === "min" ? (all.length ? Math.min(...all) : 0) : cfg.calc === "count" || (mOpt.key === "__count" && cfg.calc !== "formula") ? rows.length : all.reduce((a, b) => a + b, 0);
  return { points, series: split ? cfg.sources : [], fmt, total, rows: rows.length, error };
}

/** Back-of-card description, written for you when left blank. */
export function autoDescription(cfgIn: TileConfig): string {
  const cfg = cleanConfig(cfgIn); const o = builderOptions(cfg.sources);
  const m = o.measures.find((x) => x.key === cfg.measure); const g = o.groups.find((x) => x.key === cfg.group);
  const what = cfg.calc === "formula" ? `Custom formula ${cfg.formula}` : cfg.calc === "count" || cfg.measure === "__count" ? "Count" : `${CALCS.find((c) => c[0] === cfg.calc)![1]} ${m?.label ?? ""}`.trim();
  const filters = cfg.filters.filter((f) => f.field && f.value).length;
  const range = cfg.range === "all" ? "" : `, ${RANGES.find((r) => r[0] === cfg.range)![1].toLowerCase()}`;
  return `${what} from ${cfg.sources.join(" + ")}${g ? ` by ${g.label}` : ""}${filters ? `, ${filters} filter${filters > 1 ? "s" : ""}` : ""}${range}${cfg.goal ? `. Goal ${fmtValue(cfg.goal, "num")}` : ""}.`;
}

/* ---------------------------------------------------------------- helpers for the UI */

/** CSV text (Excel-safe: quotes, commas, newlines, and a leading = + - @ can't start a formula). */
export function toCsv(head: string[], rows: (string | number | null | undefined)[][]): string {
  const cell = (v: string | number | null | undefined) => { let s = v == null ? "" : String(v); if (/^[=+\-@]/.test(s) && !/^-?\d/.test(s)) s = `'${s}`; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
}

/**
 * Font sizes for lines of text drawn inside a circle (ring centers, the orbit "sun"), so the whole block fits.
 * Lines are stacked and centered on the circle; each line's box is estimated from its length (Inter / mono widths).
 */
export function fitCircleText(lines: { text: string; size: number; mono?: boolean }[], r: number, gap = 0.18): { sizes: number[]; offsets: number[] } {
  const width = (t: string, s: number, mono?: boolean) => t.length * s * (mono ? 0.64 : 0.62);
  let k = 1;
  for (let i = 0; i < 60; i++) {
    const sizes = lines.map((l) => l.size * k);
    const heights = sizes.map((s) => s * 1.22); const total = heights.reduce((a, b) => a + b, 0) + gap * sizes[0] * (lines.length - 1);
    let y = -total / 2; let ok = true; const R = r * 0.92;
    for (let j = 0; j < lines.length; j++) {
      const w = width(lines[j].text, sizes[j], lines[j].mono) / 2; const top = y, bot = y + heights[j];
      const dy = Math.max(Math.abs(top), Math.abs(bot));
      if (w * w + dy * dy > R * R) ok = false;
      y = bot + gap * sizes[0];
    }
    if (ok || k < 0.2) break;
    k *= 0.94;
  }
  const sizes = lines.map((l) => +(l.size * k).toFixed(2));
  const heights = sizes.map((s) => s * 1.22); const total = heights.reduce((a, b) => a + b, 0) + gap * sizes[0] * (lines.length - 1);
  let y = -total / 2; const offsets: number[] = [];
  for (let j = 0; j < lines.length; j++) { offsets.push(+(y + heights[j] * 0.8).toFixed(2)); y += heights[j] + gap * sizes[0]; } // baseline ≈ 80% down the line box
  return { sizes, offsets };
}
