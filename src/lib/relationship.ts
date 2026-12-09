/**
 * Relationship strength (0–100) for a contact or a company. One rule, used everywhere (Forge CRM mockup).
 *
 * Score = recency (up to 50) + frequency (up to 40) + open work (up to 10).
 *  - Recency: days since the last touch. ≤3 days 50 · ≤7 44 · ≤14 36 · ≤30 26 · ≤60 14 · ≤90 6 · older 0.
 *  - Frequency: touches in the last 90 days, weighted (meeting or call = 2, email, portal message, note or upload = 1),
 *    4 points each, capped at 40 (10 weighted touches fills it).
 *  - Open work: 2 points per open item (active engagement, open task, open document), capped at 10.
 * Tiers: 80+ Champion · 55+ Warm · 35+ Cooling · below Going Cold.
 */

export type TouchKind = "email" | "meeting" | "call" | "note" | "message" | "upload" | "doc";
export type Touch = { at: string; kind: TouchKind; title?: string };

export type Tier = "Champion" | "Warm" | "Cooling" | "Going Cold";
export type Strength = {
  score: number; tier: Tier;
  /** Token color for the tier. */
  color: string;
  /** 1–5 lit bars. */
  bars: number;
  lastDays: number | null; lastAt: string | null;
  touches90: number;
  /** Touches per week, oldest first (12 weeks). */
  weekly: number[];
  parts: { recency: number; frequency: number; open: number };
  /** "Last touch 12 days ago · 6 touches in 90 days" */
  summary: string;
};

const DAY = 86_400_000;
const ms = (d: string) => new Date(d.length === 10 ? `${d}T12:00:00` : d).getTime();
const WEIGHT: Record<TouchKind, number> = { meeting: 2, call: 2, email: 1, message: 1, note: 1, upload: 1, doc: 1 };

export function recencyPoints(days: number | null): number {
  if (days == null) return 0;
  if (days <= 3) return 50;
  if (days <= 7) return 44;
  if (days <= 14) return 36;
  if (days <= 30) return 26;
  if (days <= 60) return 14;
  if (days <= 90) return 6;
  return 0;
}

export function tierOf(score: number): { tier: Tier; color: string } {
  if (score >= 80) return { tier: "Champion", color: "var(--sl-lime)" };
  if (score >= 55) return { tier: "Warm", color: "var(--sl-yellow)" };
  if (score >= 35) return { tier: "Cooling", color: "var(--sl-amber)" };
  return { tier: "Going Cold", color: "var(--sl-red)" };
}

export const daysAgoText = (d: number | null) => (d == null ? "No touches yet" : d <= 0 ? "Last touch today" : `Last touch ${d} day${d === 1 ? "" : "s"} ago`);

/** Strength from touches (only ones on or before `today` count) and the number of open items. */
export function relationshipStrength(touches: Touch[], today: string, openItems = 0): Strength {
  const now = ms(today.slice(0, 10)) + DAY / 2; // end of today
  const past = touches.filter((t) => t.at && ms(t.at) <= now).sort((a, b) => ms(b.at) - ms(a.at));
  const last = past[0]?.at ?? null;
  const lastDays = last ? Math.max(0, Math.floor((now - ms(last)) / DAY)) : null;
  const recent = past.filter((t) => now - ms(t.at) <= 90 * DAY);
  const weighted = recent.reduce((a, t) => a + WEIGHT[t.kind], 0);
  const recency = recencyPoints(lastDays);
  const frequency = Math.min(40, weighted * 4);
  const open = Math.min(10, Math.max(0, openItems) * 2);
  const score = Math.max(0, Math.min(100, recency + frequency + open));
  const weekly = Array.from({ length: 12 }, (_, i) => {
    const end = now - (11 - i) * 7 * DAY, start = end - 7 * DAY;
    return past.filter((t) => ms(t.at) > start && ms(t.at) <= end).length;
  });
  const { tier, color } = tierOf(score);
  return {
    score, tier, color, bars: Math.max(1, Math.ceil(score / 20)), lastDays, lastAt: last, touches90: recent.length, weekly,
    parts: { recency, frequency, open },
    summary: `${daysAgoText(lastDays)} · ${recent.length} touch${recent.length === 1 ? "" : "es"} in 90 days`,
  };
}

/* ---------- Matching raw records to a person ---------- */

export type CommRow = { id: string; kind: string; contact_id?: string | null; company_id?: string | null; from_email: string | null; to_text: string | null; subject?: string | null; occurred_at: string | null; created_at?: string | null };
export type MeetingRow = { id: string; company_id: string | null; engagement_id: string | null; title: string; attendees: string | null; scheduled_at: string | null; status: string };
export type MessageRow = { id: string; company_id: string; sender: string; author_name: string | null; created_at: string };
export type NoteRow = { id: string; company_id: string; category: string | null; label: string; value: string | null; source: string | null; noted_on: string | null };
export type UploadRow = { id: string; company_id: string | null; uploaded_by_name: string | null; created_at: string; file_role?: string | null; name: string };
export type TouchSources = { comms: CommRow[]; meetings: MeetingRow[]; messages: MessageRow[]; notes: NoteRow[]; uploads: UploadRow[] };
export type Person = { id: string; first_name: string; last_name: string | null; email: string | null; company_id: string | null };

const lc = (s: string | null | undefined) => (s ?? "").toLowerCase();
const nameOf = (p: Person) => `${p.first_name} ${p.last_name ?? ""}`.trim();
/** Quick Log notes are filed with category Call / Email / Meeting / Note. */
const noteKind = (n: NoteRow): TouchKind => (/^call$/i.test(n.category ?? "") ? "call" : /^meeting$/i.test(n.category ?? "") ? "meeting" : /^email$/i.test(n.category ?? "") ? "email" : "note");
const engMeetingDone = (m: MeetingRow) => m.status !== "Cancelled";

/** Every touch with anyone at a company. Engagement meetings count when they belong to one of `engagementIds`. */
export function companyTouches(companyId: string, s: TouchSources, engagementIds: string[] = []): Touch[] {
  const eng = new Set(engagementIds);
  return [
    ...s.comms.filter((c) => c.company_id === companyId).map((c) => ({ at: c.occurred_at ?? c.created_at ?? "", kind: (c.kind === "meeting" ? "meeting" : "email") as TouchKind, title: c.subject ?? undefined })),
    ...s.meetings.filter((m) => m.scheduled_at && engMeetingDone(m) && (m.company_id === companyId || (m.engagement_id && eng.has(m.engagement_id)))).map((m) => ({ at: m.scheduled_at!, kind: "meeting" as TouchKind, title: m.title })),
    ...s.messages.filter((m) => m.company_id === companyId && m.sender !== "system").map((m) => ({ at: m.created_at, kind: "message" as TouchKind })),
    ...s.notes.filter((n) => n.company_id === companyId && n.noted_on).map((n) => ({ at: n.noted_on!, kind: noteKind(n), title: n.label })),
    ...s.uploads.filter((f) => f.company_id === companyId && f.file_role === "Client Upload").map((f) => ({ at: f.created_at, kind: "upload" as TouchKind, title: f.name })),
  ].filter((t) => t.at);
}

/** Touches with one person: logged emails to/from them, meetings naming them, their portal messages and uploads, notes naming them. */
export function contactTouches(p: Person, s: TouchSources): Touch[] {
  const email = lc(p.email), name = lc(nameOf(p));
  const named = (txt: string | null | undefined) => !!name && name.includes(" ") && lc(txt).includes(name);
  const sameCo = (cid: string | null | undefined) => !p.company_id || !cid || cid === p.company_id;
  return [
    ...s.comms.filter((c) => c.contact_id === p.id || (!!email && (lc(c.from_email) === email || lc(c.to_text).includes(email)))).map((c) => ({ at: c.occurred_at ?? c.created_at ?? "", kind: (c.kind === "meeting" ? "meeting" : "email") as TouchKind, title: c.subject ?? undefined })),
    ...s.meetings.filter((m) => m.scheduled_at && engMeetingDone(m) && sameCo(m.company_id) && (named(m.attendees) || (!!email && lc(m.attendees).includes(email)))).map((m) => ({ at: m.scheduled_at!, kind: "meeting" as TouchKind, title: m.title })),
    ...s.messages.filter((m) => m.sender === "client" && sameCo(m.company_id) && !!name && lc(m.author_name) === name).map((m) => ({ at: m.created_at, kind: "message" as TouchKind })),
    ...s.notes.filter((n) => n.noted_on && sameCo(n.company_id) && (named(n.label) || named(n.value))).map((n) => ({ at: n.noted_on!, kind: noteKind(n), title: n.label })),
    ...s.uploads.filter((f) => sameCo(f.company_id) && !!name && lc(f.uploaded_by_name) === name).map((f) => ({ at: f.created_at, kind: "upload" as TouchKind, title: f.name })),
  ].filter((t) => t.at);
}
