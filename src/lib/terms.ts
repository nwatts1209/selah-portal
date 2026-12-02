/**
 * Every app word lives here. Labels call term("company").plural, term("engagement").singular, etc.
 * The defaults below can be renamed in Settings → App Terms; overrides are stored in the `app_terms` table
 * and applied app-wide by <TermsProvider> (client) and setTermOverrides() (server). See DESIGN.md section 10.
 */
export type Term = {
  standard: string; singular: string; plural: string;
  possessive: string; pluralPossessive: string; inSentence: string; inSentencePlural: string;
  short: string; codeName: string; meaning: string;
};
export type TermOverride = Partial<Pick<Term, "standard" | "plural" | "possessive" | "pluralPossessive" | "inSentence" | "short">>;

/* ---------- auto-fill rules (also used by the Settings editor) ---------- */
const IRREGULAR: Record<string, string> = { person: "people", child: "children", man: "men", woman: "women", status: "statuses" };
export function pluralOf(word: string): string {
  const s = word.trim(); if (!s) return "";
  const parts = s.split(" "); const last = parts.pop()!; const lw = last.toLowerCase();
  let p: string;
  if (IRREGULAR[lw]) p = last[0] === last[0].toUpperCase() ? IRREGULAR[lw][0].toUpperCase() + IRREGULAR[lw].slice(1) : IRREGULAR[lw];
  else if (/[^aeiou]y$/i.test(last)) p = last.slice(0, -1) + "ies";
  else if (/(s|x|z|ch|sh)$/i.test(last)) p = last + "es";
  else p = last + "s";
  return [...parts, p].join(" ");
}
const possessiveOf = (w: string) => (w ? `${w}'s` : "");
const pluralPossessiveOf = (p: string) => (p ? (p.endsWith("s") ? `${p}'` : `${p}'s`) : "");
/** Everything that follows from the Standard name. */
export function deriveTerm(standard: string) {
  const plural = pluralOf(standard);
  return { plural, possessive: possessiveOf(standard), pluralPossessive: pluralPossessiveOf(plural), inSentence: standard.toLowerCase(), short: standard.split(" ")[0] };
}

const t = (singular: string, plural: string, codeName: string, meaning: string, short = singular): Term => ({
  standard: singular, singular, plural,
  possessive: `${singular}'s`, pluralPossessive: plural.endsWith("s") ? `${plural}'` : `${plural}'s`,
  inSentence: singular.toLowerCase(), inSentencePlural: plural.toLowerCase(), short, codeName, meaning,
});

export const DEFAULT_TERMS = {
  company: t("Company", "Companies", "companies", "A business you work with or are talking to."),
  contact: t("Contact", "Contacts", "contacts", "A person, usually at a company."),
  vendor: t("Vendor", "Vendors", "vendors", "A provider a company pays: phone, software, insurance and so on."),
  location: t("Location", "Locations", "company_locations", "A physical site a company operates from."),
  domain: t("Domain", "Domains", "company_domains", "A web domain a company owns."),
  service: t("Bill & Service", "Bills & Services", "company_services", "Software, vendors, utilities, insurance and other things a company pays for.", "Bill"),
  note: t("Research Note", "Research Notes", "research_notes", "Anything learned about a company, with its source and date.", "Note"),
  file: t("File", "Files", "files", "A document stored in Selah's file system."),
  folder: t("Folder", "Folders", "folders", "A container for files and other folders."),
  catalogService: t("Service", "Services", "services", "Something Selah sells: its scope, price and timeline. Used on proposals, invoices and engagements."),
  engagement: t("Engagement", "Engagements", "engagements", "One client project, from Lead to Closed."),
  finding: t("Finding", "Findings", "findings", "A savings or improvement discovered during an engagement."),
  task: t("Task", "Tasks", "engagement_tasks", "A to-do on an engagement."),
  meeting: t("Meeting", "Meetings", "engagement_meetings", "A call or visit, with notes and transcript."),
  communication: t("Communication", "Communications", "logged_communications", "An Outlook email or calendar meeting with a contact. Logging one to an engagement keeps a copy there."),
  invoice: t("Invoice", "Invoices", "documents.invoice", "A bill Selah sends a client."),
  document: t("Document", "Documents", "documents", "An invoice, proposal, contract, change order, letter or agreement made in Documents."),
  proposal: t("Proposal", "Proposals", "documents.proposal", "A quote for scope and price that a client accepts or declines."),
  contract: t("Contract", "Contracts", "documents.contract", "An engagement agreement or statement of work."),
  changeOrder: t("Change Order", "Change Orders", "documents.change_order", "A signed change to a contract's scope, fee or timeline.", "CO"),
  expense: t("Expense", "Expenses", "expenses", "A cost Selah incurs while working for a client."),
  question: t("Question", "Questions", "engagement_questions", "Something Selah asks a client to answer in the Client Portal. The Question Library holds the standard ones."),
  message: t("Message", "Messages", "portal_messages", "A note between Selah and a client in the Client Portal."),
  role: t("Contact Role", "Contact Roles", "contact_roles", "A label that says what a contact does in the relationship.", "Role"),
} as const;

export type TermKey = keyof typeof DEFAULT_TERMS;
export const TERM_KEYS = Object.keys(DEFAULT_TERMS) as TermKey[];

/* ---------- overrides (one shared store; single-company app) ---------- */
let overrides: Partial<Record<TermKey, TermOverride>> = {};
let cache: Partial<Record<TermKey, Term>> = {};
export function setTermOverrides(next: Partial<Record<string, TermOverride>> | null | undefined) {
  overrides = (next ?? {}) as Partial<Record<TermKey, TermOverride>>; cache = {};
}
export function getTermOverrides() { return overrides; }

/** A term with the user's renames applied. Forms not overridden are derived from the (possibly renamed) Standard. */
export function resolveTerm(k: TermKey, o: TermOverride | undefined = overrides[k]): Term {
  const base = DEFAULT_TERMS[k];
  if (!o || !Object.values(o).some(Boolean)) return base;
  const std = o.standard?.trim() || base.standard;
  const auto = std === base.standard
    ? { plural: base.plural, possessive: base.possessive, pluralPossessive: base.pluralPossessive, inSentence: base.inSentence, short: base.short }
    : deriveTerm(std);
  const plural = o.plural?.trim() || auto.plural;
  return {
    ...base, standard: std, singular: std, plural,
    possessive: o.possessive?.trim() || auto.possessive,
    pluralPossessive: o.pluralPossessive?.trim() || (o.plural ? pluralPossessiveOf(plural) : auto.pluralPossessive),
    inSentence: o.inSentence?.trim() || auto.inSentence,
    inSentencePlural: (o.plural?.trim() || auto.plural).toLowerCase(),
    short: o.short?.trim() || auto.short,
  };
}
export const term = (k: TermKey): Term => (cache[k] ??= resolveTerm(k));

/** Kept for older imports: the current terms (with renames). */
export const TERMS = new Proxy({} as Record<TermKey, Term>, { get: (_t, k: string) => term(k as TermKey) });

/** "a project" / "an engagement": picks the right article for a (possibly renamed) word. */
export function withArticle(word: string, capital = false): string {
  const w = word.trim();
  const an = /^(?:[aeio]|u(?!ni|se|sa|su|ro|ti|re)|hour|honest|heir)/i.test(w) && !/^one/i.test(w);
  return `${capital ? (an ? "An" : "A") : (an ? "an" : "a")} ${w}`;
}
