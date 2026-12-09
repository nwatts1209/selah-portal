/**
 * Next Best Actions: a small rules engine over data the portal already has (Forge CRM mockup).
 * Each rule looks at one kind of record and suggests one action with a primary button that does the real thing
 * (open an email, a document or a section, add a note, mark a task done) plus "Not Now" (snooze a week).
 *
 * Rules (in priority order):
 *  1. Invoice past its due date with a balance          → Follow Up On INV-…        (red)
 *  2. Task waiting on the client past its due date       → Nudge <first name>        (red)
 *  3. Our own task past its due date                     → Mark Done                 (red)
 *  4. Engagement stalled past its stage plan             → Open <engagement>         (red after 7 days over, else amber)
 *  5. Proposal sent and not signed after 7 days          → Follow Up On PRO-…        (amber)
 *  6. Contract or renewal date within 60 days            → Plan Renewal              (amber; red within 14)
 *  7. Key person with no touch in 30+ days               → Check In With <name>      (amber; red at 60+)
 *  8. Savings estimated but not verified on a real bill  → Verify Savings            (lime)
 *  9. Intake missing fields                              → Fill In Details           (blue)
 */

export type ActionTone = "red" | "amber" | "lime" | "gold" | "blue";
export type ActionDo =
  | { kind: "href"; href: string }
  | { kind: "mail"; to: string; subject?: string }
  | { kind: "note"; about?: string }
  | { kind: "task-done"; taskId: string }
  | { kind: "edit-company" };
export type NextAction = {
  /** Stable id for snooze / done (changes when the underlying fact changes, e.g. a new due date). */
  key: string;
  tone: ActionTone; eyebrow: string; text: string;
  button: string; do: ActionDo;
  /** Lower = more urgent. */
  rank: number;
  /** Optional link to the record behind it (Details panel). */
  href?: string;
};

export type NbaDoc = { id: string; number: string | null; doc_type: string; status: string; issue_date: string | null; due_date: string | null; sent_at?: string | null; balance_due: number; total: number; engagement_id?: string | null };
export type NbaTask = { id: string; title: string; status: string; due_date: string | null; client_action: boolean; engagement_id: string };
export type NbaPerson = { id: string; name: string; first: string; email: string | null; lastDays: number | null; key: boolean };
export type NbaRenewal = { id: string; name: string; date: string; kind: "service" | "domain"; href: string };
export type NbaEngagement = { id: string; name: string; stage: string; status: string; daysInStage: number | null; planDays: number };
export type NbaSavings = { id: string; engagement_id: string; vendor: string; status: string; stage: string; createdDays: number | null };
export type NbaInput = {
  today: string;
  company?: { id: string; name: string; intakePct: number; missing: string[] };
  people?: NbaPerson[]; docs?: NbaDoc[]; tasks?: NbaTask[]; renewals?: NbaRenewal[]; engagements?: NbaEngagement[]; savings?: NbaSavings[];
  /** Who to nudge for client tasks (first contact with an email). */
  clientEmail?: string | null; clientFirst?: string | null;
  /** Labels from terms.ts. */
  words?: { proposal?: string; invoice?: string };
};

const DAY = 86_400_000;
const ms = (d: string) => new Date(d.length === 10 ? `${d}T12:00:00` : d).getTime();
const days = (from: string, to: string) => Math.round((ms(to.slice(0, 10)) - ms(from.slice(0, 10))) / DAY);
const money = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const short = (d: string) => new Date(ms(d)).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const OPEN_DOC = new Set(["Sent", "Viewed", "Partially Paid", "Overdue"]);

export function nextActions(x: NbaInput): NextAction[] {
  const out: NextAction[] = [];
  const t = x.today.slice(0, 10);
  const inv = x.words?.invoice ?? "Invoice", pro = x.words?.proposal ?? "Proposal";

  for (const d of x.docs ?? []) {
    if (d.doc_type === "invoice" && d.due_date && d.balance_due > 0 && OPEN_DOC.has(d.status) && d.due_date < t) {
      const late = days(d.due_date, t);
      out.push({ key: `inv:${d.id}:${d.due_date}`, tone: "red", eyebrow: `Overdue ${late} Day${late === 1 ? "" : "s"}`, text: `Follow Up On ${d.number ?? inv} · ${money(d.balance_due)}`,
        button: `Open ${d.number ?? inv}`, do: { kind: "href", href: `/documents?doc=${d.id}` }, rank: 10 - Math.min(5, late / 30) });
    }
    if (d.doc_type === "proposal" && (d.status === "Sent" || d.status === "Viewed")) {
      const from = d.sent_at ?? d.issue_date;
      const waited = from ? days(from, t) : 0;
      if (waited >= 7) out.push({ key: `pro:${d.id}`, tone: "amber", eyebrow: `Waiting ${waited} Days`, text: `${d.number ?? pro} Not Signed Yet · ${money(d.total)}`,
        button: `Follow Up`, do: { kind: "href", href: `/documents?doc=${d.id}` }, rank: 50 - Math.min(9, waited / 7) });
    }
  }

  for (const k of x.tasks ?? []) {
    if (k.status === "Done" || !k.due_date || k.due_date >= t) continue;
    const late = days(k.due_date, t);
    const theirs = k.client_action || k.status === "Waiting On Client";
    if (theirs) out.push({ key: `ctask:${k.id}:${k.due_date}`, tone: "red", eyebrow: `Waiting ${late} Day${late === 1 ? "" : "s"}`, text: k.title,
      button: x.clientFirst ? `Nudge ${x.clientFirst}` : "Nudge Client", do: x.clientEmail ? { kind: "mail", to: x.clientEmail, subject: k.title } : { kind: "href", href: `/engagements/${k.engagement_id}?tab=activity&f=task` }, rank: 20 - Math.min(5, late / 7) });
    else out.push({ key: `task:${k.id}:${k.due_date}`, tone: "red", eyebrow: `Overdue ${late} Day${late === 1 ? "" : "s"}`, text: k.title,
      button: "Mark Done", do: { kind: "task-done", taskId: k.id }, rank: 25 - Math.min(5, late / 7), href: `/engagements/${k.engagement_id}?tab=activity&f=task` });
  }

  for (const e of x.engagements ?? []) {
    if (e.status !== "Active" || e.stage === "Closed" || e.daysInStage == null || e.planDays <= 0) continue;
    const over = e.daysInStage - e.planDays;
    if (over > 0) out.push({ key: `stall:${e.id}:${e.stage}`, tone: over > 7 ? "red" : "amber", eyebrow: `Stalled ${over} Day${over === 1 ? "" : "s"}`, text: `${e.name} · ${e.stage} Past Plan`,
      button: "Open", do: { kind: "href", href: `/engagements/${e.id}` }, rank: 30 - Math.min(5, over / 7) });
  }

  for (const r of x.renewals ?? []) {
    const left = days(t, r.date);
    if (left < 0 || left > 60) continue;
    out.push({ key: `renew:${r.kind}:${r.id}:${r.date}`, tone: left <= 14 ? "red" : "amber", eyebrow: `Renewal In ${left} Day${left === 1 ? "" : "s"}`, text: `${r.name} Renews ${short(r.date)}`,
      button: "Plan Renewal", do: { kind: "href", href: r.href }, rank: 40 + left / 10 });
  }

  for (const p of x.people ?? []) {
    if (!p.key) continue;
    if (p.lastDays != null && p.lastDays < 30) continue;
    const eyebrow = p.lastDays == null ? "No Touches Yet" : `No Touch In ${p.lastDays} Days`;
    out.push({ key: `checkin:${p.id}`, tone: p.lastDays == null || p.lastDays >= 60 ? "red" : "amber", eyebrow, text: `Check In With ${p.name}`,
      button: p.email ? `Email ${p.first}` : "Log A Note", do: p.email ? { kind: "mail", to: p.email } : { kind: "note", about: p.name }, rank: 60 - Math.min(9, (p.lastDays ?? 90) / 10), href: `/contacts/${p.id}` });
  }

  for (const s of x.savings ?? []) {
    if (s.status === "Verified") continue;
    if (!(s.stage === "Implementation" || s.stage === "Closed" || (s.createdDays ?? 0) >= 45)) continue;
    out.push({ key: `verify:${s.id}`, tone: "lime", eyebrow: "Verify Savings", text: `Confirm ${s.vendor} On A New Bill`,
      button: "Open Savings", do: { kind: "href", href: `/engagements/${s.engagement_id}?tab=savings` }, rank: 70 });
  }

  if (x.company && x.company.intakePct < 100) {
    const n = x.company.missing.length;
    out.push({ key: `intake:${x.company.id}:${x.company.intakePct}`, tone: "blue", eyebrow: `Intake ${x.company.intakePct}%`, text: n ? `Missing ${x.company.missing.slice(0, 3).join(", ")}${n > 3 ? ` +${n - 3}` : ""}` : "Fill In Missing Details",
      button: "Fill In Details", do: { kind: "edit-company" }, rank: 80 });
  }

  return out.sort((a, b) => a.rank - b.rank);
}

/* ---------- Snooze / Done ---------- */

export type ActionState = { action_key: string; state: "done" | "snoozed"; until: string | null };
/** A week from today (the "Not Now" snooze). */
export const snoozeUntil = (today: string, d = 7) => new Date(ms(today.slice(0, 10)) + d * DAY).toISOString().slice(0, 10);
/** Hides actions marked done, and snoozed ones until their date. */
export function visibleActions(list: NextAction[], states: ActionState[], today: string): NextAction[] {
  const by = new Map(states.map((s) => [s.action_key, s]));
  return list.filter((a) => {
    const s = by.get(a.key);
    if (!s) return true;
    if (s.state === "done") return false;
    return !!s.until && s.until <= today.slice(0, 10);
  });
}
