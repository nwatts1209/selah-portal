/**
 * Engagement page v2, Discovery tab: pure helpers (no React, no database). How a client's question reads on its card,
 * the progress counts, grouping By Topic / Who Answers, the "doesn't add up" flags and which calculator a flag opens.
 */
import { answerText, hasAnswer, usedVsBilled, type EngagementQuestion } from "@/lib/questions";

/** What a question card shows. "flagged" = answered, but the answer doesn't add up (e.g. lines in use vs paid for). */
export type DiscState = "answered" | "flagged" | "waiting" | "notsent" | "notneeded";
export const DISC_STATE: Record<DiscState, { label: string; pill: string }> = {
  answered: { label: "Answered", pill: "p-done" },
  flagged: { label: "Flagged ⚠", pill: "p-att" },
  waiting: { label: "Waiting", pill: "p-att" },
  notsent: { label: "Not Sent", pill: "p-mute" },
  notneeded: { label: "Not Needed", pill: "p-mute" },
};
/** Filter chips, in order. Not Needed only shows when something is marked that way. */
export const DISC_FILTERS: { key: "all" | DiscState; label: string }[] = [
  { key: "all", label: "All" }, { key: "answered", label: "Answered" }, { key: "waiting", label: "Waiting" },
  { key: "notsent", label: "Not Sent" }, { key: "flagged", label: "Flagged" }, { key: "notneeded", label: "Not Needed" },
];

type Q = Pick<EngagementQuestion, "id" | "status" | "field_type" | "saves_to" | "value" | "unit">;

export function discState(q: Pick<Q, "id" | "status">, flags: Record<string, Flag>): DiscState {
  if (q.status === "not_needed") return "notneeded";
  if (q.status === "draft") return "notsent";
  if (q.status === "sent") return "waiting";
  return flags[q.id] ? "flagged" : "answered";
}

/** A flagged answer: the short note shown on the card, and the calculator that checks it. */
export type Flag = { note: string; calc: CalcKey };

const plural = (n: number, unit: string) => (!unit ? "" : n === 1 ? ` ${unit.replace(/s$/i, "")}` : ` ${unit}`);
/**
 * Answers that don't add up. Today: an in-use count and a billed count for the same place
 * (e.g. Vendor › AT&T › Lines In Use vs … › Lines Billed) that differ. The in-use question gets the flag:
 * "8 lines in use vs 14 paid for".
 */
export function discFlags(qs: (Q & Pick<EngagementQuestion, "prompt" | "section">)[]): Record<string, Flag> {
  const out: Record<string, Flag> = {};
  for (const { used, billed } of usedVsBilled(qs)) {
    const u = Number(used.value), b = Number(billed.value);
    if (u === b) continue;
    const unit = used.unit || billed.unit || "";
    out[used.id] = { note: `${u.toLocaleString("en-US")}${plural(u, unit)} in use vs ${b.toLocaleString("en-US")} paid for`, calc: calcKeyFor(used) };
  }
  return out;
}

/** Calculator keys on the Calculators tab (`?tab=calculators&calc=<key>`). */
export type CalcKey = "telecom" | "seats" | "merchant" | "renewal" | "labor";
const CALC_WORDS: [CalcKey, RegExp][] = [
  ["seats", /\b(seats?|licen[cs]es?|users?|software|microsoft|m365|office 365|google workspace|subscriptions?)\b/i],
  ["telecom", /\b(lines?|phones?|telecom|carrier|fax|voip|cell|mobile|wireless|internet)\b/i],
  ["merchant", /\b(cards?|merchant|processing|processor|pci|payments?|statement)\b/i],
  ["renewal", /\b(contracts?|lease|renew(al|s)?|term)\b/i],
  ["labor", /\b(hours?|technicians?|staff|dispatch|invoice|process)\b/i],
];
/** Which calculator checks this question (from where the answer saves, its wording, then its topic). */
export function calcKeyFor(q: Partial<Pick<EngagementQuestion, "saves_to" | "prompt" | "section">>): CalcKey {
  for (const text of [q.saves_to, q.prompt, q.section]) {
    if (!text) continue;
    const hit = CALC_WORDS.find(([, re]) => re.test(text));
    if (hit) return hit[0];
  }
  return "telecom";
}
/** Link to a calculator on this engagement's Calculators tab. */
export const calcHref = (engagementId: string, key: CalcKey) => `/engagements/${engagementId}?tab=calculators&calc=${key}`;

/** Progress for the summary bar and each group's ring. Not Needed questions don't count toward the total. */
export type DiscCounts = { total: number; answered: number; flagged: number; waiting: number; notSent: number; notNeeded: number };
export function discCounts(qs: Pick<Q, "id" | "status">[], flags: Record<string, Flag>): DiscCounts {
  const c: DiscCounts = { total: 0, answered: 0, flagged: 0, waiting: 0, notSent: 0, notNeeded: 0 };
  for (const q of qs) {
    const s = discState(q, flags);
    if (s === "notneeded") { c.notNeeded++; continue; }
    c.total++;
    if (s === "answered" || s === "flagged") c.answered++;
    if (s === "flagged") c.flagged++;
    if (s === "waiting") c.waiting++;
    if (s === "notsent") c.notSent++;
  }
  return c;
}
/** Widths (0–100) of the three bar parts: answered, waiting, not sent. */
export function progressParts(c: DiscCounts): { answered: number; waiting: number; notSent: number } {
  if (!c.total) return { answered: 0, waiting: 0, notSent: 0 };
  const p = (n: number) => Math.round((n / c.total) * 1000) / 10;
  return { answered: p(c.answered), waiting: p(c.waiting), notSent: p(c.notSent) };
}

export type GroupBy = "topic" | "who";
export const NO_TOPIC = "General";
export const NO_AUDIENCE = "Anyone";
export type DiscGroup<T> = { key: string; name: string; qs: T[]; counts: DiscCounts };
const keyOf = (q: Pick<EngagementQuestion, "section" | "audience">, by: GroupBy) =>
  (by === "topic" ? q.section?.trim() || NO_TOPIC : q.audience?.trim() || NO_AUDIENCE);
/**
 * Groups for the left rail: By Topic (the library Topic) or Who Answers. Groups keep the order their first question
 * appears in; the catch-all group ("General" / "Anyone") goes last.
 */
export function groupQuestions<T extends Q & Pick<EngagementQuestion, "section" | "audience">>(qs: T[], by: GroupBy, flags: Record<string, Flag>): DiscGroup<T>[] {
  const m = new Map<string, T[]>();
  for (const q of qs) { const k = keyOf(q, by); m.set(k, [...(m.get(k) ?? []), q]); }
  const last = by === "topic" ? NO_TOPIC : NO_AUDIENCE;
  return [...m.entries()].sort(([a], [b]) => Number(a === last) - Number(b === last))
    .map(([k, list]) => ({ key: k, name: k, qs: list, counts: discCounts(list, flags) }));
}

/** The person at the client who matches a Who Answers role (by job title), if exactly one does. */
export function personFor<C extends { job_title: string | null; full_name?: string; first_name: string; last_name: string | null }>(audience: string, contacts: C[]): string | null {
  const a = audience.trim().toLowerCase();
  if (!a || a === NO_AUDIENCE.toLowerCase()) return null;
  const hits = contacts.filter((c) => { const t = (c.job_title ?? "").trim().toLowerCase(); return !!t && (t === a || t.includes(a) || (a.length > 3 && a.includes(t))); });
  if (hits.length !== 1) return null;
  const c = hits[0];
  return c.full_name || [c.first_name, c.last_name].filter(Boolean).join(" ");
}

const md = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "2-digit" });
/** The short date line on a card: "Dec 03" (answered), "Sent Nov 25 · Reminded Dec 01" (waiting), "" otherwise. */
export function cardDate(q: Pick<EngagementQuestion, "status" | "answered_at" | "sent_at" | "reminded_at">): string {
  if (q.status === "answered" && q.answered_at) return md(q.answered_at);
  if (q.status === "sent") return [q.sent_at && `Sent ${md(q.sent_at)}`, q.reminded_at && `Reminded ${md(q.reminded_at)}`].filter(Boolean).join(" · ");
  return "";
}

/** What the answer box on a card says. */
export function answerLine(q: Pick<EngagementQuestion, "status" | "value" | "field_type" | "unit">, waitingOn: string | null): { text: string; empty: boolean } {
  if (hasAnswer(q.value) && q.status !== "draft") return { text: answerText(q), empty: false };
  if (q.status === "sent") return { text: waitingOn ? `Waiting on ${waitingOn}` : "Waiting on the client", empty: true };
  if (q.status === "not_needed") return { text: "Not needed for this client", empty: true };
  return { text: "Not sent yet", empty: true };
}

/** A file request's state in the Requested Files table. */
export type FileReqState = "received" | "waiting" | "notSent" | "cancelled";
export const FILE_STATE: Record<FileReqState, { label: string; pill: string }> = {
  received: { label: "Received", pill: "p-done" }, waiting: { label: "Waiting", pill: "p-att" }, notSent: { label: "Not Sent", pill: "p-info" }, cancelled: { label: "Cancelled", pill: "p-mute" },
};
export const fileReqState = (r: { status: string }): FileReqState => (r.status === "received" ? "received" : r.status === "cancelled" ? "cancelled" : r.status === "not_sent" ? "notSent" : "waiting");
