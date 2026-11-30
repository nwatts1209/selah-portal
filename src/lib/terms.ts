/** Every app word lives here. Labels call term('company').plural. See DESIGN.md section 10. */
export type Term = {
  standard: string; singular: string; plural: string;
  possessive: string; pluralPossessive: string; inSentence: string;
  short: string; codeName: string; meaning: string;
};

const t = (singular: string, plural: string, codeName: string, meaning: string, short = singular): Term => ({
  standard: singular, singular, plural,
  possessive: `${singular}'s`, pluralPossessive: plural.endsWith("s") ? `${plural}'` : `${plural}'s`,
  inSentence: singular.toLowerCase(), short, codeName, meaning,
});

export const TERMS = {
  company: t("Company", "Companies", "companies", "A business you work with or are talking to."),
  contact: t("Contact", "Contacts", "contacts", "A person, usually at a company."),
  location: t("Location", "Locations", "company_locations", "A physical site a company operates from."),
  domain: t("Domain", "Domains", "company_domains", "A web domain a company owns."),
  service: t("Bill & Service", "Bills & Services", "company_services", "Software, vendors, utilities, insurance and other things a company pays for."),
  note: t("Research Note", "Research Notes", "research_notes", "Anything learned about a company, with its source and date.", "Note"),
  file: t("File", "Files", "files", "A document stored in Selah's file system."),
  folder: t("Folder", "Folders", "folders", "A container for files and other folders."),
  catalogService: t("Service", "Services", "services", "Something Selah sells: its scope, price and timeline. Used on proposals, invoices and engagements."),
  engagement: t("Engagement", "Engagements", "engagements", "One client project, from Lead to Closed."),
  invoice: t("Invoice", "Invoices", "invoices", "A bill Selah sends a client."),
  document: t("Document", "Documents", "documents", "An invoice, proposal, contract or change order made in Document Studio."),
  proposal: t("Proposal", "Proposals", "documents.proposal", "A quote for scope and price that a client accepts or declines."),
  contract: t("Contract", "Contracts", "documents.contract", "An engagement agreement or statement of work."),
  changeOrder: t("Change Order", "Change Orders", "documents.change_order", "A signed change to a contract's scope, fee or timeline.", "CO"),
  expense: t("Expense", "Expenses", "expenses", "A cost Selah incurs while working for a client."),
  role: t("Contact Role", "Contact Roles", "contact_roles", "A label that says what a contact does in the relationship.", "Role"),
} as const;

export type TermKey = keyof typeof TERMS;
export const term = (k: TermKey) => TERMS[k];
