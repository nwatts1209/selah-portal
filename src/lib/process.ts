/**
 * Your Process (the SOP): the steps an engagement goes through, their checklist items, and the rules that tick
 * items off by themselves when the data shows they happened. Pure: safe on server, client and in tests.
 *
 * Nathan can rename, add, remove and reorder steps and items (Settings → Your Process, saved in
 * org_settings.process_steps; null = defaultSteps()). Automatic rules and one-click actions belong to the
 * built-in item keys below, so a renamed built-in item keeps its rule. Items he adds are ticked by hand.
 */
import { STAGES } from "./types";
import { term } from "./terms";

export type Stage = (typeof STAGES)[number];
export type ProcessItem = { key: string; label: string };
export type ProcessStep = { key: string; name: string; stage: Stage; items: ProcessItem[] };

/** What the engagement's data says has happened (worked out once on page load). */
export type ProcessFacts = {
  hasContact: boolean;
  serviceCount: number;
  /** Intro / discovery call logged (meeting or logged call). */
  introLogged: boolean;
  proposals: { id: string; status: string; sent: boolean }[];
  /** A proposal or contract on this engagement is fully signed (or accepted). */
  signed: boolean;
  /** A signature request with automatic reminders is out. */
  reminderOn: boolean;
  invoices: { id: string; status: string; sent: boolean; deposit: boolean }[];
  portalInvited: boolean;
  questions: { draft: number; sent: number; answered: number };
  kickoffBooked: boolean;
  findings: { total: number; shown: number; implemented: number };
  clientStatusSet: boolean;
  findingsMeeting: boolean;
  finalReport: boolean;
  checkInSet: boolean;
};

/** One-click actions a built-in item can offer (the engagement page maps them to the right screen). */
export type ActionId =
  | "logCall" | "createProposal" | "openProposal" | "sendProposal" | "depositInvoice" | "invite" | "sendQuestions"
  | "kickoff" | "addFinding" | "clientStatus" | "findingsMeeting" | "shareFindings" | "phaseInvoice"
  | "openSavings" | "contingencyInvoice" | "finalReport" | "askReview" | "checkIn";

type Rule = { auto?: (f: ProcessFacts) => boolean; action?: ActionId };

const signedOrSent = (f: ProcessFacts) => f.signed || f.proposals.some((p) => p.sent);

/** Built-in item keys: their automatic rule and one-click action. */
export const BUILT_IN: Record<string, Rule> = {
  "intro.company": { auto: (f) => f.hasContact },
  "intro.call": { auto: (f) => f.introLogged, action: "logCall" },
  "intro.fit": { auto: (f) => f.serviceCount > 0 },
  "open.start": { auto: (f) => f.serviceCount > 0 && f.hasContact },
  "open.draft": { auto: (f) => f.proposals.length > 0, action: "createProposal" },
  "proposal.review": { auto: signedOrSent, action: "openProposal" },
  "proposal.send": { auto: signedOrSent, action: "sendProposal" },
  "proposal.followup": { auto: (f) => f.signed || f.reminderOn },
  "signed.deposit": { auto: (f) => f.invoices.some((i) => i.deposit && i.sent), action: "depositInvoice" },
  "signed.invite": { auto: (f) => f.portalInvited, action: "invite" },
  "signed.questions": { auto: (f) => f.questions.sent + f.questions.answered > 0 && f.questions.draft === 0, action: "sendQuestions" },
  "signed.kickoff": { auto: (f) => f.kickoffBooked, action: "kickoff" },
  "audit.review": {},
  "audit.findings": { auto: (f) => f.findings.total > 0, action: "addFinding" },
  "audit.client": { auto: (f) => f.clientStatusSet, action: "clientStatus" },
  "recs.meeting": { auto: (f) => f.findingsMeeting, action: "findingsMeeting" },
  "recs.share": { auto: (f) => f.findings.shown > 0, action: "shareFindings" },
  "recs.invoice": { auto: (f) => f.invoices.some((i) => !i.deposit), action: "phaseInvoice" },
  "impl.changes": { auto: (f) => f.findings.implemented > 0 },
  "impl.verify": { action: "openSavings" },
  "impl.contingency": { action: "contingencyInvoice" },
  "closed.report": { auto: (f) => f.finalReport, action: "finalReport" },
  "closed.review": { action: "askReview" },
  "closed.checkin": { auto: (f) => f.checkInSet, action: "checkIn" },
};

export const isAutoItem = (key: string) => !!BUILT_IN[key]?.auto;
export const actionOf = (key: string): ActionId | null => BUILT_IN[key]?.action ?? null;
/** True when the data shows this item happened. Custom items never tick themselves. */
export const autoDone = (key: string, f: ProcessFacts) => !!BUILT_IN[key]?.auto?.(f);

const it = (key: string, label: string): ProcessItem => ({ key, label });
/** The built-in process. Built on demand so renamed App Terms show up in the default wording. */
export function defaultSteps(): ProcessStep[] {
  const co = term("company").singular, ct = term("contact").singular, sv = term("catalogService").singular, en = term("engagement").singular;
  const pr = term("proposal").singular, inv = term("invoice").singular, fd = term("finding").plural, mt = term("meeting").singular;
  return [
    { key: "intro", name: "Intro Call", stage: "Lead", items: [it("intro.company", `Add The ${co} And ${ct}`), it("intro.call", "Log The Intro Call And Notes"), it("intro.fit", `Decide: Is It A Fit? Which ${sv}?`)] },
    { key: "open", name: `Open ${en}`, stage: "Lead", items: [it("open.start", `Start ${en}: Pick ${ct} And ${sv}`), it("open.draft", `Draft ${pr} Created From The ${sv}`)] },
    { key: "proposal", name: pr, stage: "Proposal", items: [it("proposal.review", "Review Scope, Timeline And Price"), it("proposal.send", `Send ${pr} + Agreement For E-Signature`), it("proposal.followup", "Follow Up In 3 Days If Not Opened (Automatic Reminder)")] },
    { key: "signed", name: "Signed", stage: "Discovery", items: [it("signed.deposit", `Send Deposit ${inv}`), it("signed.invite", "Invite Client To The Portal"), it("signed.questions", `Send Starting ${term("question").plural} And File Requests`), it("signed.kickoff", `Book Kickoff ${mt}`)] },
    { key: "audit", name: "Audit", stage: "Audit", items: [it("audit.review", "Review Bills And Processes"), it("audit.findings", `Log ${fd} And Savings As You Go`), it("audit.client", "Update \"What The Client Sees\"")] },
    { key: "recs", name: "Recommendations", stage: "Recommendations", items: [it("recs.meeting", `${term("finding").plural} ${mt}`), it("recs.share", `Show ${fd} To Client For Approval`), it("recs.invoice", "Invoice The Phase Fee")] },
    { key: "impl", name: "Implementation", stage: "Implementation", items: [it("impl.changes", "Make The Approved Changes"), it("impl.verify", "Verify Savings On The Next Bills"), it("impl.contingency", `Send Contingency ${term("invoice").plural} As Savings Are Verified`)] },
    { key: "closed", name: "Closed", stage: "Closed", items: [it("closed.report", "Deliver The Final Report"), it("closed.review", "Ask For A Review Or Referral"), it("closed.checkin", "Set A 6- Or 12-Month Check-In")] },
  ];
}

const isStage = (s: unknown): s is Stage => typeof s === "string" && (STAGES as readonly string[]).includes(s);
const str = (v: unknown, max = 160) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** Checks and tidies saved steps. Anything unusable falls back to the default. Keys stay unique. */
export function cleanSteps(raw: unknown): ProcessStep[] {
  if (!Array.isArray(raw) || !raw.length) return defaultSteps();
  const seenSteps = new Set<string>(), seenItems = new Set<string>();
  const out: ProcessStep[] = [];
  raw.forEach((s, i) => {
    const o = (s ?? {}) as Record<string, unknown>;
    const name = str(o.name, 80);
    if (!name) return;
    let key = str(o.key, 60) || `s${i}`;
    while (seenSteps.has(key)) key += "x";
    seenSteps.add(key);
    const items: ProcessItem[] = [];
    (Array.isArray(o.items) ? o.items : []).forEach((x, j) => {
      const xi = (x ?? {}) as Record<string, unknown>;
      const label = str(xi.label);
      if (!label) return;
      let k = str(xi.key, 60) || `${key}.c${j}`;
      while (seenItems.has(k)) k += "x";
      seenItems.add(k);
      items.push({ key: k, label });
    });
    out.push({ key, name, stage: isStage(o.stage) ? o.stage : "Lead", items });
  });
  return out.length ? out : defaultSteps();
}

/** True when saved steps are the same as the default (so Settings can store null). */
export const isDefault = (steps: ProcessStep[]) => JSON.stringify(steps) === JSON.stringify(defaultSteps());

/** A new key for an item Nathan adds (manual, never collides with built-in keys). */
export const customKey = (taken: Iterable<string>) => {
  const have = new Set(taken);
  let n = 1;
  while (have.has(`c${n}`)) n++;
  return `c${n}`;
};

export type CheckRow = { item_key: string; done_at: string | null; skipped: boolean };
export type ItemState = { key: string; label: string; done: boolean; auto: boolean; skipped: boolean; manual: boolean; action: ActionId | null };
export type StepState = { step: ProcessStep; index: number; items: ItemState[]; complete: boolean; passed: boolean };
export type ProcessState = {
  steps: StepState[];
  /** Index of the step to work on now; steps.length when everything is done. */
  current: number;
  /** The step after the current one (to "Move To"), or null at the end. */
  next: ProcessStep | null;
  /** When every item on the current step is done or skipped. */
  ready: boolean;
  /** The stage to set when moving on (null when moving on doesn't change the stage). */
  moveStage: Stage | null;
};

/**
 * Where an engagement is in the process.
 * Steps for earlier stages than the engagement's stage count as passed. The current step is the first one that
 * isn't passed and isn't finished, except that a finished step stays current while moving on needs a stage change
 * (so the card shows "Move To …" instead of jumping ahead without updating the stage).
 */
export function processState(steps: ProcessStep[], stage: string, facts: ProcessFacts, checks: CheckRow[]): ProcessState {
  const byKey = new Map(checks.map((c) => [c.item_key, c]));
  const at = Math.max(0, STAGES.indexOf(stage as Stage));
  const states: StepState[] = steps.map((step, index) => {
    const items = step.items.map((x) => {
      const row = byKey.get(x.key);
      const auto = autoDone(x.key, facts);
      const skipped = !!row?.skipped;
      const manual = !!row && !row.skipped && !!row.done_at;
      return { key: x.key, label: x.label, auto, skipped, manual, done: auto || skipped || manual, action: actionOf(x.key) };
    });
    return { step, index, items, complete: items.every((x) => x.done), passed: STAGES.indexOf(step.stage) < at };
  });
  let current = states.length;
  for (const s of states) {
    if (s.passed) continue;
    const nxt = states[s.index + 1];
    const needsStage = !!nxt && nxt.step.stage !== stage && STAGES.indexOf(nxt.step.stage) > at;
    if (!s.complete || needsStage) { current = s.index; break; }
  }
  const cur = states[current];
  const next = cur ? steps[current + 1] ?? null : null;
  const ready = !!cur && cur.complete;
  const moveStage = ready && next && next.stage !== stage ? next.stage : null;
  return { steps: states, current, next, ready, moveStage };
}

/** Half (or pct) of the fixed fees; hourly / per-unit work has no deposit. Contingency services count their up-front fee if they have one. */
export function fixedFee(s: { pricing_model: string | null; price_min: number | null; default_rate: number | null }): number {
  const m = s.pricing_model ?? "Fixed Fee";
  if (m === "Fixed Fee" || m === "Contingency") return Number(s.price_min ?? (m === "Fixed Fee" ? s.default_rate : 0) ?? 0) || 0;
  return 0;
}
export const depositOf = (fees: number[], pct = 50) => Math.round(fees.reduce((a, n) => a + n, 0) * pct) / 100;

/** Merge several services' starting sets: questions de-duplicated by question id, file requests by label (case-insensitive). */
export function mergeStarting<Q extends { id: string }>(sets: { questions: Q[]; files: string[] }[]) {
  const qs: Q[] = []; const seenQ = new Set<string>();
  const files: string[] = []; const seenF = new Set<string>();
  for (const s of sets) {
    for (const q of s.questions) if (!seenQ.has(q.id)) { seenQ.add(q.id); qs.push(q); }
    for (const f of s.files) { const t = f.trim(); const k = t.toLowerCase(); if (t && !seenF.has(k)) { seenF.add(k); files.push(t); } }
  }
  return { questions: qs, files };
}

/** Rows the engagement page loads, turned into facts for the automatic rules. */
export type FactRows = {
  primaryContactId: string | null; contacts: { id: string; portal_access: boolean }[]; serviceCount: number; commsCount: number;
  meetings: { title: string; meeting_type: string | null; status: string }[];
  docs: { id: string; doc_type: string; status: string; sent_at: string | null; title: string | null; extras?: { deposit?: boolean } | null }[];
  sigs: { document_id: string | null; kind: string; status: string; reminder_days: number | null }[];
  questions: { status: string }[]; findings: { status: string; client_visible: boolean }[];
  clientNow: string | null; files: { name: string; file_role?: string | null }[]; tasks: { title: string }[];
};
const SIGNED = ["Accepted", "Signed", "Active", "Completed"];
export function factsFrom(r: FactRows): ProcessFacts {
  const docs = r.docs.filter((d) => d.status !== "Void");
  const mt = (re: RegExp, type?: string) => r.meetings.some((m) => m.status !== "Canceled" && (re.test(m.title) || (!!type && m.meeting_type === type)));
  const q = (s: string) => r.questions.filter((x) => x.status === s).length;
  return {
    hasContact: !!r.primaryContactId,
    serviceCount: r.serviceCount,
    introLogged: mt(/intro/i, "Discovery Call") || r.commsCount > 0,
    proposals: docs.filter((d) => d.doc_type === "proposal").map((d) => ({ id: d.id, status: d.status, sent: !!d.sent_at || d.status !== "Draft" })),
    signed: docs.some((d) => (d.doc_type === "proposal" || d.doc_type === "contract") && SIGNED.includes(d.status))
      || r.sigs.some((s) => s.kind === "sign" && s.status === "Completed" && docs.some((d) => d.id === s.document_id && d.doc_type !== "invoice")),
    reminderOn: r.sigs.some((s) => s.kind === "sign" && s.status === "Sent" && (s.reminder_days ?? 0) > 0),
    invoices: docs.filter((d) => d.doc_type === "invoice").map((d) => ({ id: d.id, status: d.status, sent: !!d.sent_at || d.status !== "Draft", deposit: !!d.extras?.deposit })),
    portalInvited: !!r.contacts.find((c) => c.id === r.primaryContactId)?.portal_access,
    questions: { draft: q("draft"), sent: q("sent"), answered: q("answered") },
    kickoffBooked: mt(/kick ?-?off/i),
    findings: { total: r.findings.filter((f) => f.status !== "Declined").length, shown: r.findings.filter((f) => f.client_visible).length, implemented: r.findings.filter((f) => f.status === "Implemented").length },
    clientStatusSet: !!r.clientNow?.trim(),
    findingsMeeting: mt(/finding|presentation/i, "Presentation"),
    finalReport: r.files.some((f) => f.file_role === "Deliverable") || docs.some((d) => d.doc_type === "document" && /report/i.test(d.title ?? "")),
    checkInSet: r.tasks.some((t) => /check.?in/i.test(t.title)),
  };
}
