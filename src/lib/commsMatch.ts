/* ------------------------------------------------------------------ *
 * Recent Communications: who an email is "with", company-domain matching,
 * and which attachments are worth listing. Pure helpers (unit-tested).
 * ------------------------------------------------------------------ */
import { lower, type CommItem, type Person } from "@/lib/comms";

/* ---------- domains ---------- */
const DOMAIN_RE = /^(?=.{3,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.[a-z]{2,63}$/;

/** "https://www.PaynePlumbingCo.net/about" / "@payneplumbingco.net" / "payneplumbingco.net." → "payneplumbingco.net" (null when it isn't a domain). */
export function normalizeDomain(s: string | null | undefined): string | null {
  let d = lower(s);
  if (!d) return null;
  if (d.includes("@")) d = d.slice(d.lastIndexOf("@") + 1);
  d = d.replace(/^[a-z][a-z0-9+.-]*:\/\//, "").split(/[/?#\s]/)[0].split(":")[0].replace(/\.+$/, "").replace(/^www\d?\./, "");
  return DOMAIN_RE.test(d) ? d : null;
}
/** The domain part of an email address (lower case), or "". */
export const emailDomain = (email: string | null | undefined) => { const e = lower(email); const i = e.lastIndexOf("@"); return i > 0 ? e.slice(i + 1) : ""; };

/** Company domains from the Domains list plus the website, cleaned and de-duplicated. */
export function companyDomains(domains: (string | null | undefined)[], website?: string | null): string[] {
  return Array.from(new Set([...domains, website].map(normalizeDomain).filter(Boolean) as string[]));
}

/** Free mailbox providers: never searched as a "company domain" and never treated as your own domain. */
export const PUBLIC_MAIL_DOMAINS = new Set([
  "gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "live.com", "msn.com", "yahoo.com", "ymail.com", "aol.com", "icloud.com", "me.com", "mac.com",
  "comcast.net", "att.net", "sbcglobal.net", "verizon.net", "bellsouth.net", "cox.net", "charter.net", "protonmail.com", "proton.me", "gmx.com", "mail.com", "zoho.com",
]);

/** Domains of your own connected mailboxes (free providers like gmail.com excluded: other people use them too). */
export function ownDomains(mailboxes: (string | null | undefined)[]): Set<string> {
  return new Set(mailboxes.map(emailDomain).filter((d) => d && !PUBLIC_MAIL_DOMAINS.has(d)));
}

export type SkippedDomain = { domain: string; reason: "own" | "public" };
/**
 * Which company domains to search by. A domain that's one of your own mailboxes' domains is skipped (every internal email would match),
 * and so is a free provider like gmail.com (every Gmail user would match).
 */
export function domainsToSearch(domains: (string | null | undefined)[], mailboxes: (string | null | undefined)[]): { search: string[]; skipped: SkippedDomain[] } {
  const own = new Set(mailboxes.map(emailDomain).filter(Boolean));
  const search: string[] = [], skipped: SkippedDomain[] = [];
  for (const d of companyDomains(domains)) {
    if (own.has(d)) skipped.push({ domain: d, reason: "own" });
    else if (PUBLIC_MAIL_DOMAINS.has(d)) skipped.push({ domain: d, reason: "public" });
    else search.push(d);
  }
  return { search, skipped };
}

/** True when the address is at one of these domains (or a sub-domain, e.g. mail.payneplumbingco.net). */
export function atDomain(email: string | null | undefined, domains: Iterable<string>): boolean {
  const d = emailDomain(email);
  if (!d) return false;
  for (const x of domains) if (d === x || d.endsWith(`.${x}`)) return true;
  return false;
}
/** Contact addresses a domain search already covers don't need their own search. */
export const notCoveredBy = (emails: string[], domains: string[]) => emails.filter((e) => !atDomain(e, domains));

/** KQL for one domain. Quoted so Graph treats the dots as part of the value. */
export const domainKql = (domain: string) => `"participants:${domain}"`;

/* ---------- people on an item ---------- */
/** Everyone on an email or meeting (from/organizer, to/attendees, cc), one entry per address. */
export function participantsOf(i: Pick<CommItem, "from" | "to" | "cc">): Person[] {
  const seen = new Set<string>(), out: Person[] = [];
  for (const p of [i.from, ...i.to, ...i.cc]) {
    if (!p) continue;
    const k = lower(p.email) || lower(p.name);
    if (!k || seen.has(k)) continue;
    seen.add(k); out.push(p);
  }
  return out;
}
/** You: any connected mailbox address, or anyone at your own (non-free) domain. */
export function isOwnAddress(email: string | null | undefined, mailboxes: (string | null | undefined)[]): boolean {
  const e = lower(email);
  if (!e) return false;
  if (mailboxes.some((m) => lower(m) === e)) return true;
  return ownDomains(mailboxes).has(emailDomain(e));
}
/** The other people on it: everyone except you. */
export function outsideParticipants(i: Pick<CommItem, "from" | "to" | "cc">, mailboxes: (string | null | undefined)[]): Person[] {
  return participantsOf(i).filter((p) => p.email && !isOwnAddress(p.email, mailboxes));
}

/** A portal contact, for name lookups and "is this person already a contact?". */
export type DirectoryEntry = { id: string; name: string; email: string; companyId: string | null };
export type WithPerson = { name: string; email: string; contactId: string | null; companyContact: boolean };
export type WithInfo = { people: WithPerson[]; accounts: string[]; text: string };

/**
 * The one-line "with" summary: "Marcus Reyes ↔ You (selahimpact.com)".
 * Names come from portal contacts when the address matches one, otherwise from the email. companyId marks that company's contacts
 * (highlighted on the company page). Company contacts are listed first.
 */
export function withInfo(i: Pick<CommItem, "from" | "to" | "cc">, opts: {
  mailboxes: (string | null | undefined)[]; directory?: DirectoryEntry[]; companyId?: string | null; accounts?: string[]; max?: number;
}): WithInfo {
  const byEmail = new Map((opts.directory ?? []).map((d) => [lower(d.email), d]));
  const people = outsideParticipants(i, opts.mailboxes).map((p): WithPerson => {
    const c = byEmail.get(lower(p.email));
    return { name: c?.name || (p.name && p.name !== p.email ? p.name : p.email), email: p.email, contactId: c?.id ?? null, companyContact: !!c && !!opts.companyId && c.companyId === opts.companyId };
  }).sort((a, b) => Number(b.companyContact) - Number(a.companyContact));
  const accounts = Array.from(new Set((opts.accounts ?? []).filter(Boolean)));
  return { people, accounts, text: withText(people.map((p) => p.name), accounts, opts.max) };
}
/** "Marcus Reyes, Dana Cole +2 ↔ You (selahimpact.com, gmail.com)". */
export function withText(names: string[], accounts: string[], max = 2): string {
  const shown = names.slice(0, max).join(", ");
  const more = names.length > max ? ` +${names.length - max}` : "";
  const you = accounts.length ? `You (${accounts.join(", ")})` : "You";
  return names.length ? `${shown}${more} ↔ ${you}` : `Only ${you}`;
}

/** People at the company's domains who aren't portal contacts yet (offered as "Add As Contact"). */
export function newPeopleAt(people: WithPerson[], domains: string[]): WithPerson[] {
  return people.filter((p) => !p.contactId && atDomain(p.email, domains));
}
/** "Marcus Reyes" → { first_name: "Marcus", last_name: "Reyes" }; "marcus@x.com" → first name from the address. */
export function splitName(name: string, email: string): { first_name: string; last_name: string | null } {
  const n = (name || "").replace(/["']/g, "").trim();
  if (n && !n.includes("@")) {
    const comma = n.match(/^([^,]+),\s*(.+)$/); // "Reyes, Marcus"
    const parts = (comma ? `${comma[2]} ${comma[1]}` : n).split(/\s+/);
    return { first_name: parts[0], last_name: parts.slice(1).join(" ") || null };
  }
  const local = lower(email).split("@")[0].split(/[._-]+/).filter(Boolean);
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  return { first_name: cap(local[0] ?? "New"), last_name: local.length > 1 ? local.slice(1).map(cap).join(" ") : null };
}

/* ---------- attachments ---------- */
export type GAttachmentMeta = { id: string; name?: string | null; contentType?: string | null; size?: number | null; isInline?: boolean | null; "@odata.type"?: string };
/** Small pictures with generic names are email signatures and logos, not real attachments. */
const SIGNATURE_NAME = /^(image|img|logo|outlook|~?wrd|signature|sig|banner|facebook|linkedin|twitter|instagram|youtube)[\w-]*\.(png|jpe?g|gif|bmp|webp)$/i;
export const SIGNATURE_MAX_BYTES = 20 * 1024;
export function isSignatureImage(a: Pick<GAttachmentMeta, "name" | "contentType" | "size">): boolean {
  const type = lower(a.contentType), name = (a.name ?? "").trim();
  const image = type.startsWith("image/") || /\.(png|jpe?g|gif|bmp|webp)$/i.test(name);
  return image && Number(a.size ?? 0) < SIGNATURE_MAX_BYTES && (SIGNATURE_NAME.test(name) || !name);
}
/** Real attachments only: not inline (pictures in the body) and not signature images. */
export const keepAttachment = (a: GAttachmentMeta) => !a.isInline && !isSignatureImage(a);

export type AttachmentKind = "file" | "item" | "reference";
export const attachmentKind = (t?: string): AttachmentKind => (t?.includes("itemAttachment") ? "item" : t?.includes("referenceAttachment") ? "reference" : "file");

/** One attachment row in the Attachments view. */
export type AttachmentRow = {
  /** account:message:attachment (unique across mailboxes). */
  id: string; attId: string; msgId: string; accountId: string; accountEmail: string | null;
  name: string; contentType: string | null; size: number; kind: AttachmentKind;
  subject: string; from: Person | null; at: string;
  /** The email's key in the Recent Communications list (accountId:messageId). */
  itemKey: string;
};
export type AttachmentsResponse = {
  connected: boolean; mailGranted: boolean; error?: string;
  accounts?: { id: string; email: string | null; ok: boolean; error?: string; needsReconnect?: boolean; paused?: boolean }[];
  attachments: AttachmentRow[]; truncated?: boolean; skippedDomains?: SkippedDomain[];
};
export const MAX_ATTACHMENTS = 200;
/** Newest first, capped. */
export function capAttachments(rows: AttachmentRow[], cap = MAX_ATTACHMENTS): { rows: AttachmentRow[]; truncated: boolean } {
  const sorted = [...rows].sort((a, b) => b.at.localeCompare(a.at) || a.name.localeCompare(b.name));
  return { rows: sorted.slice(0, cap), truncated: sorted.length > cap };
}
/** "PDF", "XLSX", "Picture"… from the name or type. */
export function typeLabel(name: string, contentType: string | null | undefined, kind: AttachmentKind = "file"): string {
  if (kind === "item") return "Email";
  if (kind === "reference") return "Cloud Link";
  const ext = (name.includes(".") ? name.split(".").pop() ?? "" : "").toLowerCase();
  if (ext && ext.length <= 5) return ext.toUpperCase();
  const t = lower(contentType);
  if (t.startsWith("image/")) return "Picture";
  if (t === "application/pdf") return "PDF";
  return "File";
}

/** Run tasks with at most `limit` running at once (keeps Outlook from throttling). Results keep their order. */
export async function mapLimit<T, R>(list: T[], limit: number, fn: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(list.length);
  let next = 0;
  const worker = async () => { while (next < list.length) { const i = next++; out[i] = await fn(list[i], i); } };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, list.length)) }, worker));
  return out;
}

/** Portal contacts with an email address, for name lookups. */
export function toDirectory(contacts: { id: string; first_name: string; last_name: string | null; email: string | null; company_id: string | null }[]): DirectoryEntry[] {
  return contacts.filter((c) => lower(c.email)).map((c) => ({ id: c.id, name: [c.first_name, c.last_name].filter(Boolean).join(" ").trim() || lower(c.email), email: lower(c.email), companyId: c.company_id }));
}
