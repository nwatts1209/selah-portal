/**
 * Question Library + a client's questions (Client Portal, admin side). Pure helpers shared by the browser and
 * the server actions: answer-type names, how an answer reads, and the simple "looks off" check.
 */

export type FieldType = "text" | "textarea" | "number" | "money" | "percent" | "date" | "select" | "multiselect" | "yes_no" | "file";
export const FIELD_TYPES: FieldType[] = ["number", "money", "percent", "select", "multiselect", "yes_no", "date", "text", "textarea", "file"];

/** What Nathan sees for each answer type: label, small icon and pill class. Both typed kinds read "Typed Answer". */
export const TYPE_INFO: Record<FieldType, { label: string; icon: string; pill: string }> = {
  number: { label: "Exact Number", icon: "#", pill: "p-gold" },
  money: { label: "Money", icon: "$", pill: "p-done" },
  percent: { label: "Percent", icon: "%", pill: "p-gold" },
  select: { label: "Pick One", icon: "◉", pill: "p-info" },
  multiselect: { label: "Pick Many", icon: "☑", pill: "p-info" },
  yes_no: { label: "Yes / No", icon: "✓", pill: "p-done" },
  date: { label: "Date", icon: "▦", pill: "p-vio" },
  text: { label: "Typed Answer", icon: "¶", pill: "p-mute" },
  textarea: { label: "Typed Answer", icon: "¶", pill: "p-mute" },
  file: { label: "File Upload", icon: "⇪", pill: "p-vio" },
};
/** The answer-type buttons in the editor (one "Typed Answer" button covers short and long). */
export const TYPE_BUTTONS: FieldType[] = ["number", "money", "percent", "select", "multiselect", "yes_no", "date", "textarea", "file"];
export const typeLabel = (t: string) => TYPE_INFO[t as FieldType]?.label ?? t;
export const isTyped = (t: string) => t === "text" || t === "textarea";
export const hasChoices = (t: string) => t === "select" || t === "multiselect";
export const isNumeric = (t: string) => t === "number" || t === "money" || t === "percent";

/** One question in the Question Library (discovery_questions). */
export type LibraryQuestion = {
  id: string; prompt: string; help: string | null; section: string; field_type: FieldType; options: string[];
  unit: string | null; saves_to: string | null; min_value: number | null; required: boolean; sort_order: number;
  archived: boolean; engagement_type_id: string | null; created_at?: string;
  /** Who usually answers it (Owner, Office Manager, IT…). The engagement copy can change it for one client. */
  audience: string | null;
};
export type ServiceQuestion = { service_id: string; question_id: string; sort: number };

export type QStatus = "draft" | "sent" | "answered" | "not_needed";
/** One client's copy of a question on one engagement (engagement_questions). */
export type EngagementQuestion = {
  id: string; engagement_id: string; question_id: string | null; prompt: string; help: string | null; section: string | null;
  field_type: FieldType; options: string[]; unit: string | null; min_value: number | null; saves_to: string | null; custom: boolean;
  /** Who answers it for this client (copied from the library, can be changed per client). */
  audience: string | null;
  status: QStatus; value: unknown; answered_at: string | null; answered_by_name: string | null; sent_at: string | null; reminded_at: string | null;
  sort: number; created_at: string;
};
export const STATUS_INFO: Record<QStatus, { label: string; pill: string }> = {
  draft: { label: "Not Sent", pill: "p-mute" },
  sent: { label: "Waiting", pill: "p-att" },
  answered: { label: "Answered", pill: "p-done" },
  not_needed: { label: "Not Needed", pill: "p-mute" },
};

/** "Who Answers" pick list (pick_list_items list key) and the choices it starts with. */
export const AUDIENCE_LIST = "question_audience";
export const DEFAULT_AUDIENCES = ["Owner", "Office Manager", "IT", "Accounting"];
/** Every Who Answers choice: the defaults, the saved pick list, then any value already in use. No blanks or repeats (case-insensitive). */
export function audienceOptions(...lists: (readonly (string | null | undefined)[] | undefined)[]): string[] {
  const out: string[] = [], seen = new Set<string>();
  for (const v of [DEFAULT_AUDIENCES, ...lists].flatMap((l) => l ?? [])) {
    const t = String(v ?? "").trim();
    if (t && !seen.has(t.toLowerCase())) { seen.add(t.toLowerCase()); out.push(t); }
  }
  return out;
}

/** Questions about lines, users, seats or licenses must always be Exact Number. */
const COUNT_WORDS = /\b(lines?|users?|seats?|licen[cs]es?)\b/i;
export function mustBeExactNumber(q: { prompt?: string | null; unit?: string | null }): boolean {
  const p = q.prompt ?? "";
  return COUNT_WORDS.test(q.unit ?? "") || (/\bhow many\b/i.test(p) && COUNT_WORDS.test(p));
}
export const EXACT_NUMBER_RULE = "Questions about lines, users, seats or licenses must be Exact Number.";

const isEmpty = (v: unknown) => v == null || v === "" || (Array.isArray(v) && v.length === 0);
export const hasAnswer = (v: unknown) => !isEmpty(v) && !(typeof v === "object" && !Array.isArray(v) && !((v as { file_ids?: unknown[] }).file_ids?.length));

/** An answer as plain text ("14 lines", "$1,240.00 / month", "Comcast, AT&T", "2 Files"). */
export function answerText(q: Pick<EngagementQuestion, "field_type" | "unit" | "value">): string {
  const v = q.value;
  if (!hasAnswer(v)) return "";
  if (Array.isArray(v)) return v.join(", ");
  if (typeof v === "object") { const n = (v as { file_ids?: string[] }).file_ids?.length ?? 0; return `${n} ${n === 1 ? "File" : "Files"}`; }
  const s = String(v);
  if (q.field_type === "money") { const n = Number(s); return Number.isFinite(n) ? `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${q.unit ? ` ${q.unit}` : ""}` : s; }
  if (q.field_type === "percent") return `${s}%`;
  if (q.field_type === "number") return `${Number(s).toLocaleString("en-US")}${q.unit ? ` ${q.unit}` : ""}`;
  if (q.field_type === "date" && /^\d{4}-\d{2}-\d{2}$/.test(s)) return new Date(`${s}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  return s;
}

/**
 * Checks a number answer for the Exact Number rule (whole number, at least the minimum).
 * Returns the cleaned number or an error message.
 */
export function cleanNumber(type: string, raw: unknown, min: number | null): { value: number | null } | { error: string } {
  if (raw === "" || raw == null) return { value: null };
  const n = Number(String(raw).replace(/[$,%\s]/g, ""));
  if (!Number.isFinite(n)) return { error: "Please enter a number." };
  if (type === "number" && !Number.isInteger(n)) return { error: "Please enter a whole number." };
  if (n < (min ?? 0)) return { error: `Please enter ${min ?? 0} or more.` };
  return { value: n };
}

/** Splits "Vendor › Verizon › Lines Billed" into ["Vendor", "Verizon", "Lines Billed"]. */
export const savesParts = (s: string | null | undefined) => (s ?? "").split(/\s*(?:›|>|\/)\s*/).map((x) => x.trim()).filter(Boolean);
const USED = /\b(in use|active|used|using)\b/i;
const BILLED = /\b(billed|paid|pay for|licen[cs]es?|purchased|on the bill)\b/i;

type CountQ = Pick<EngagementQuestion, "id" | "field_type" | "saves_to" | "value" | "unit" | "status">;
/**
 * Pairs of number answers that save to the same place (e.g. Vendor › Verizon): an "…In Use / Active" count and a
 * "…Billed / Paid / Licenses" count. Used by "Things To Look At" and the Discovery flags.
 */
export function usedVsBilled<T extends CountQ>(qs: T[]): { used: T; billed: T; key: string }[] {
  const groups = new Map<string, { used?: T; billed?: T }>();
  for (const q of qs) {
    if (q.field_type !== "number" || q.status === "not_needed" || !hasAnswer(q.value) || !Number.isFinite(Number(q.value))) continue;
    const parts = savesParts(q.saves_to);
    if (parts.length < 2) continue;
    const last = parts[parts.length - 1], key = parts.slice(0, -1).join(" › ").toLowerCase();
    const g = groups.get(key) ?? {};
    if (USED.test(last)) g.used ??= q; else if (BILLED.test(last)) g.billed ??= q; else continue;
    groups.set(key, g);
  }
  return [...groups.entries()].filter(([, g]) => g.used && g.billed).map(([key, g]) => ({ key, used: g.used!, billed: g.billed! }));
}

/**
 * "Things To Look At": a simple, generic check. When an in-use count and a billed count for the same place differ,
 * flag the in-use question with a short note. Returns a note per question id.
 */
export function lookOff(qs: CountQ[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const { used, billed } of usedVsBilled(qs)) {
    const u = Number(used.value), b = Number(billed.value);
    if (u === b) continue;
    const unit = used.unit || billed.unit || "";
    if (u < b) out[used.id] = `${b - u}${unit ? ` ${unit}` : ""} paid for but not in use`;
    else out[used.id] = `${u - b}${unit ? ` ${unit}` : ""} more in use than billed`;
  }
  return out;
}

/** CSV-friendly plain text for a library row. */
export const yesNo = (b: boolean) => (b ? "Yes" : "No");
