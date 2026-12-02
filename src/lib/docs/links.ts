/**
 * How documents link to each other (documents.source_doc_id = the document it was made from).
 * Pure: shared by the document view (Related list, smart convert buttons), the Link To… picker and the server checks.
 */
import { effectiveStatus, round2 } from "./pricing";
import type { DocRow } from "./types";

type Link = Pick<DocRow, "id" | "source_doc_id">;

/** Documents made straight from this one. */
export const childrenOf = <T extends Link>(rows: T[], id: string | null | undefined): T[] => (id ? rows.filter((r) => r.source_doc_id === id && r.id !== id) : []);

/** Every document made from this one, its children's children, and so on (never loops, even on bad data). */
export function descendantIds(rows: Link[], id: string): Set<string> {
  const kids = new Map<string, string[]>();
  for (const r of rows) if (r.source_doc_id) kids.set(r.source_doc_id, [...(kids.get(r.source_doc_id) ?? []), r.id]);
  const out = new Set<string>();
  const todo = [...(kids.get(id) ?? [])];
  while (todo.length) {
    const k = todo.pop()!;
    if (k === id || out.has(k)) continue;
    out.add(k);
    todo.push(...(kids.get(k) ?? []));
  }
  return out;
}

/**
 * Can `childId` be linked to `parentId` (parent = the document it came from)?
 * Not to itself, and not to one of its own descendants (that would make a loop).
 */
export function linkProblem(rows: Link[], childId: string, parentId: string | null): string | null {
  if (!parentId) return null;
  if (parentId === childId) return "A document can't be linked to itself.";
  if (!rows.some((r) => r.id === parentId)) return "That document couldn't be found.";
  if (descendantIds(rows, childId).has(parentId)) return "That document was made from this one, so linking them would make a loop.";
  return null;
}

/** Documents this one could be linked to: everything except itself and its own descendants. */
export function linkCandidates<T extends Link>(rows: T[], childId: string): T[] {
  const bad = descendantIds(rows, childId);
  return rows.filter((r) => r.id !== childId && !bad.has(r.id));
}

/** A contract made from this proposal that isn't voided. */
export const liveContractFrom = (rows: DocRow[], id: string | null | undefined) =>
  childrenOf(rows, id).find((r) => r.doc_type === "contract" && r.status !== "Void") ?? null;

/** Invoiced so far against a proposal: non-void invoices made from it (directly, or through a contract made from it). */
export function invoicedAgainst(rows: DocRow[], id: string | null | undefined, total: number) {
  if (!id) return { invoiced: 0, remaining: round2(total), count: 0, full: false };
  const ids = descendantIds(rows, id);
  const invs = rows.filter((r) => ids.has(r.id) && r.doc_type === "invoice" && r.status !== "Void");
  const invoiced = round2(invs.reduce((a, r) => a + (Number(r.total) || 0), 0));
  const remaining = round2(Math.max(0, total - invoiced));
  return { invoiced, remaining, count: invs.length, full: invs.length > 0 && remaining <= 0.004 };
}

/** One line in the Related list. `href` is null for a document that has since been deleted. */
export type RelatedItem = { key: string; label: string; sub: string; status: string | null; pill: string; amount: number | null; href: string | null; title: string };

type Names = {
  typeLabel: (r: DocRow) => string;
  pillOf: (status: string) => string;
  engagement?: { id: string; name: string; stage?: string | null } | null;
  company?: { id: string; name: string; status?: string | null } | null;
  engagementLabel: string; companyLabel: string;
};

/** "Invoice · 50% Deposit" for deposit invoices, otherwise just the type. */
export const relatedSub = (r: DocRow, typeLabel: string) => [typeLabel, r.deposit ? "50% Deposit" : null].filter(Boolean).join(" · ");

/** What the Related card lists for a document: where it came from, what was made from it, its engagement and company. */
export function relatedItems(doc: { id: string | null; source_doc_id: string | null; extras?: { source_number?: string } | null }, rows: DocRow[], today: string, n: Names): RelatedItem[] {
  const out: RelatedItem[] = [];
  const docItem = (r: DocRow): RelatedItem => {
    const s = effectiveStatus(r, today);
    const sub = relatedSub(r, n.typeLabel(r));
    return { key: r.id, label: r.number, sub, status: s, pill: n.pillOf(s), amount: r.doc_type === "document" ? null : Number(r.total) || 0, href: `/documents?doc=${r.id}`, title: [r.number, sub, r.title].filter(Boolean).join(" · ") };
  };
  const parent = doc.source_doc_id ? rows.find((r) => r.id === doc.source_doc_id) : undefined;
  if (parent) out.push(docItem(parent));
  else if (!doc.source_doc_id && doc.extras?.source_number) {
    out.push({ key: "gone", label: doc.extras.source_number, sub: "Deleted", status: null, pill: "p-mute", amount: null, href: null, title: `Made from ${doc.extras.source_number}, which was deleted` });
  }
  childrenOf(rows, doc.id).sort((a, b) => a.issue_date.localeCompare(b.issue_date) || a.number.localeCompare(b.number)).forEach((r) => out.push(docItem(r)));
  if (n.engagement) out.push({ key: `e-${n.engagement.id}`, label: n.engagementLabel, sub: n.engagement.name, status: n.engagement.stage ?? null, pill: n.engagement.stage === "Closed" ? "p-mute" : "p-info", amount: null, href: `/engagements/${n.engagement.id}`, title: n.engagement.name });
  if (n.company) {
    const st = n.company.status ?? null;
    out.push({ key: `c-${n.company.id}`, label: n.companyLabel, sub: n.company.name, status: st, pill: /client|active/i.test(st ?? "") ? "p-done" : /lead|prospect/i.test(st ?? "") ? "p-info" : "p-mute", amount: null, href: `/companies/${n.company.id}`, title: n.company.name });
  }
  return out;
}

/** Numbers to name in a delete confirmation: documents made from this one (they keep a note of its number). */
export function deleteNote(rows: DocRow[], id: string | null, number: string | null): string | null {
  const kids = childrenOf(rows, id);
  if (!kids.length || !number) return null;
  const list = kids.map((k) => k.number);
  const names = list.length === 1 ? list[0] : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
  return `${names} ${list.length === 1 ? "was" : "were"} made from this; ${list.length === 1 ? "it" : "they"} will keep a note of ${number}.`;
}
