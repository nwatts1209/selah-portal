/**
 * Select many, act once (DESIGN rule 20). Pure helpers shared by the browser and the bulk server actions:
 * range selection, the typed-confirmation check, plain-language error messages, and which fields each table
 * lets you change in bulk.
 */
import { FORMS, WRITABLE, VISIBILITY, type FieldDef } from "./forms";
import { term, withArticle, type TermKey } from "./terms";
import { INQUIRY_STATUSES } from "./website";
import { VENDOR_CATEGORIES } from "./savings";
import { TEMPLATE_CATEGORIES } from "./docs/types";

/** The word you type to confirm a bulk delete. */
export const CONFIRM_WORD = "DELETE";
/** True only when the text is exactly the confirm word (capitals, nothing extra). */
export const isConfirmText = (s: string | null | undefined) => s === CONFIRM_WORD;

/**
 * Shift-click range selection. Selects (or clears, matching the clicked box) everything between the last box
 * clicked (anchor) and this one, in the order the rows are shown. Without an anchor it toggles just the one row.
 */
export function selectRange(order: string[], selected: ReadonlySet<string>, anchor: string | null, target: string, on: boolean): Set<string> {
  const next = new Set(selected);
  const a = anchor ? order.indexOf(anchor) : -1, b = order.indexOf(target);
  if (a < 0 || b < 0) { if (on) next.add(target); else next.delete(target); return next; }
  const [lo, hi] = a < b ? [a, b] : [b, a];
  for (let i = lo; i <= hi; i++) { if (on) next.add(order[i]); else next.delete(order[i]); }
  return next;
}

/** Header checkbox state for the rows currently shown. */
export function headerState(shown: string[], selected: ReadonlySet<string>): "none" | "some" | "all" {
  const n = shown.filter((id) => selected.has(id)).length;
  return n === 0 ? "none" : n === shown.length ? "all" : "some";
}

/** First few names plus how many more ("and 12 more"). */
export function previewNames(names: string[], max = 8): { shown: string[]; more: number } {
  return { shown: names.slice(0, max), more: Math.max(0, names.length - max) };
}

/** "1 Company" / "3 Companies" using the user's terms. */
export type Noun = TermKey | { singular: string; plural: string };
export function nounOf(n: Noun) { return typeof n === "string" ? term(n) : n; }
export const countOf = (count: number, n: Noun) => `${count} ${count === 1 ? nounOf(n).singular : nounOf(n).plural}`;

/** Child tables a foreign key error can name, mapped to the words people use for them. */
const TABLE_WORD: Record<string, TermKey | string> = {
  documents: "document", engagements: "engagement", contacts: "contact", companies: "company", files: "file", folders: "folder",
  findings: "finding", engagement_tasks: "task", engagement_meetings: "meeting", services: "catalogService", company_services: "service",
  document_lines: "document", savings_invoices: "invoice", signature_requests: "signature request", website_inquiries: "website request",
  logged_communications: "communication", profiles: "portal login", discovery_questions: "question", discovery_answers: "discovery answer",
  engagement_questions: "question", service_questions: "question", file_requests: "file request", portal_messages: "message",
};
function wordFor(table: string): string {
  const w = TABLE_WORD[table];
  if (!w) return table.replace(/_/g, " ").replace(/s$/, "");
  try { return term(w as TermKey).inSentence; } catch { return w; }
}

export type BulkFailure = { id: string; reason: string };

/** Turns a database error into a short reason a non-developer understands. Never returns raw SQL text for known cases. */
export function friendlyBulkError(msg: string): string {
  const m = msg || "";
  const fk = m.match(/foreign key constraint "[^"]*" on table "([^"]+)"/);
  if (fk || m.includes("violates foreign key")) {
    const child = fk?.[1];
    return child ? `It's used by other records (e.g. ${withArticle(wordFor(child))}).` : "It's used by other records.";
  }
  if (m.includes("row-level security") || m.includes("permission denied")) return "Your account doesn't have permission to change it.";
  if (m.includes("duplicate key")) return "That would make a duplicate of another record.";
  if (m.includes("violates check constraint")) return "That value isn't allowed here.";
  if (m.includes("violates not-null")) return "That field can't be left empty.";
  if (m.includes("invalid input syntax")) return "That value isn't the right kind (for example, text where a number goes).";
  return m;
}

/** Groups failures by reason: "Deleted 5. 2 couldn't be deleted because they're used by other records (e.g. an engagement)." */
export function summarize(verb: "Deleted" | "Updated", done: number, failures: BulkFailure[]): string {
  const head = `${verb} ${done}.`;
  if (!failures.length) return head;
  const groups = new Map<string, number>();
  for (const f of failures) groups.set(f.reason, (groups.get(f.reason) ?? 0) + 1);
  const parts = [...groups].map(([reason, n]) => {
    const r = reason.replace(/^It's /, n === 1 ? "it's " : "they're ").replace(/^It /, n === 1 ? "it " : "they ").replace(/\.$/, "");
    const lower = r.charAt(0).toLowerCase() + r.slice(1);
    return `${n} couldn't be ${verb === "Deleted" ? "deleted" : "updated"} because ${lower}.`;
  });
  return `${head} ${parts.join(" ")}`;
}

/** CSV text from column labels and plain-text cells (quotes doubled, formulas neutralised). */
export function toCsv(headers: string[], rows: string[][]): string {
  const cell = (v: string) => {
    let s = v ?? "";
    if (/^[=+\-@]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
}

// ---------------------------------------------------------------------------------------------------------------
// Which fields can be set on many records at once, per table. Field definitions (labels, choices) come from
// lib/forms.ts where the table has a form; the few tables without one are described here.
// ---------------------------------------------------------------------------------------------------------------

/** Tables that are not in WRITABLE but have their own list with bulk actions. */
const EXTRA_FIELDS: Record<string, () => FieldDef[]> = {
  files: () => [
    { name: "folder_id", label: term("folder").singular, type: "select" },
    { name: "tags", label: "Tags", type: "tags" },
    { name: "visibility", label: "Visibility", type: "select", options: [...VISIBILITY] },
  ],
  savings_vendors: () => [
    { name: "status", label: "Status", type: "select", options: ["Estimated", "Verified"] },
    { name: "category", label: "Category", type: "select", options: VENDOR_CATEGORIES },
  ],
  website_inquiries: () => [{ name: "status", label: "Status", type: "select", options: [...INQUIRY_STATUSES] }],
  blog_posts: () => [{ name: "category", label: "Category", type: "text" }],
  document_templates: () => [
    { name: "category", label: "Category", type: "select", options: TEMPLATE_CATEGORIES },
    { name: "active", label: "Active", type: "check" },
  ],
  documents: () => [],
  file_requests: () => [],
  engagement_questions: () => [
    { name: "section", label: "Topic", type: "select" },
    { name: "audience", label: "Who Answers", type: "select" },
  ],
};

/** Field names allowed in bulk edit, per table. Picked to be safe to set on many records at once. */
export const BULK_EDIT: Record<string, string[]> = {
  companies: ["status", "lead_source", "industry", "payment_terms", "customer_since", "tags"],
  contacts: ["company_id", "status", "department", "preferred_contact_method"],
  engagements: ["stage", "status", "engagement_type_id", "fee_type", "start_date", "target_end_date"],
  services: ["kind", "engagement_type_id", "pricing_model", "unit", "client_visible", "active"],
  company_locations: ["location_type", "state"],
  company_domains: ["used_for", "registrar", "dns_host", "email_provider", "renewal_date", "auto_renew"],
  company_services: ["kind", "category", "vendor", "billing_frequency", "contract_end", "auto_renew"],
  research_notes: ["category", "source", "noted_on"],
  findings: ["status", "priority", "effort", "category", "client_visible"],
  engagement_tasks: ["status", "due_date", "assigned_to", "client_action"],
  contact_roles: ["is_key", "is_internal"],
  engagement_types: ["default_fee_type", "active"],
  discovery_questions: ["section", "audience", "saves_to", "required"],
  engagement_questions: ["section", "audience"],
  file_requests: [],
  files: ["folder_id", "tags", "visibility"],
  savings_vendors: ["status", "category"],
  website_inquiries: ["status"],
  blog_posts: ["category"],
  document_templates: ["category", "active"],
  documents: [],
  calculations: [],
};

/** Every table a bulk action may touch. */
export const BULK_TABLES = Object.keys(BULK_EDIT);

/** Field definitions for the bulk edit drawer (labels follow the user's terms). */
export function bulkFields(table: string): FieldDef[] {
  const names = BULK_EDIT[table] ?? [];
  const defs = EXTRA_FIELDS[table]?.() ?? FORMS[table] ?? [];
  return names.map((n) => defs.find((f) => f.name === n)).filter((f): f is FieldDef => !!f)
    .map((f) => (f.required ? { ...f, required: false } : f));
}

/** Columns a bulk update may write: in the bulk allow-list AND (when the table has one) in WRITABLE. */
export function bulkWritable(table: string): string[] {
  const allowed = BULK_EDIT[table] ?? [];
  const writable = WRITABLE[table];
  return writable ? allowed.filter((k) => writable.includes(k)) : allowed;
}

/** Required fields (can be set, but never cleared to empty). */
export function requiredFields(table: string): string[] {
  return (FORMS[table] ?? []).filter((f) => f.required).map((f) => f.name);
}

/** What else goes (or stays) when records are deleted, shown in the confirmation dialog. `one` = a single record. */
export function cascadeNote(table: string, one = false): string | null {
  const t = (k: TermKey) => term(k).plural;
  const tl = (k: TermKey) => term(k).inSentencePlural;
  switch (table) {
    case "companies": return `${one ? "Its" : "Their"} ${tl("engagement")}, ${tl("contact")}, ${tl("location")}, ${tl("note")} and ${tl("file")} stay and will show ${one ? "this" : "the"} ${term("company").inSentence} as Deleted. You can restore ${one ? "it" : "them"} any time.`;
    case "engagements": return `This also deletes their ${[t("finding"), t("task"), t("meeting")].join(", ")}, discovery answers and savings tracking. ${t("document")} and ${t("file").toLowerCase()} are kept but unlinked.`;
    case "engagement_types": return `This also deletes the discovery questions for these types (and any answers to them).`;
    case "discovery_questions": return "Questions already used on an engagement are archived instead, so those clients keep their copies and answers.";
    case "engagement_questions": return `Removes them from this ${term("engagement").inSentence} only. Any answers given are removed too. The Question Library is not changed.`;
    case "contact_roles": return `${t("contact")} keep their other ${t("role").toLowerCase()}.`;
    case "files": return one ? `The ${term("file").inSentence} is removed from storage for good.` : `The ${term("file").inSentencePlural} are removed from storage for good.`;
    case "documents": return one ? null : `Sent, signed or paid ${term("document").inSentencePlural} are protected and won't be deleted here (delete each on its own).`;
    case "contacts": return `Anyone who reports to them, and any ${term("engagement").inSentence} they're the main ${term("contact").inSentence} on, is kept but unlinked.`;
    default: return null;
  }
}
