"use client";
import { WebsiteLeadPill } from "./WebsiteLeadPill";
import { isWebsiteLead } from "@/lib/types";
import { DataTable, type Column } from "@/components/ui/DataTable";
import type { BulkOptions } from "@/components/ui/Bulk";
import { RoleChip } from "./ContactForm";
import type { CompanyLite, Contact, Role } from "@/lib/types";
import { fullName, initials } from "@/lib/types";
import { term, pluralOf } from "@/lib/terms";
import { CompanyName, companyText } from "./CompanyName";
import { StrengthBars } from "./CrmBlocks";
import type { Strength } from "@/lib/relationship";

/** A contact's roles in display order. */
export const rolesOfContact = (c: Contact, roles: Role[]) => {
  const byId = Object.fromEntries(roles.map((r) => [r.id, r]));
  return c.role_ids.map((r) => byId[r]).filter(Boolean).sort((a, b) => a.sort_order - b.sort_order);
};

/** Contact list columns (also used for Export Selected in the Cards view, so both export the same thing). */
export function contactColumns({ allContacts, roles, companies, compact = false, strength }: { allContacts: Contact[]; roles: Role[]; companies?: CompanyLite[];
  /** Relationship strength per contact id (list page): adds Relationship + Last Touch columns. */
  strength?: Record<string, Strength>;
  /** List page (Forge CRM mockup): Person (name + title) · Company · Roles · Email. */
  compact?: boolean }): Column<Contact>[] {
  const co = term("company");
  const byId = Object.fromEntries(allContacts.map((c) => [c.id, c]));
  const coOf = (id: string | null) => companies?.find((c) => c.id === id);
  const rolesOf = (c: Contact) => rolesOfContact(c, roles);
  if (compact) return [
    { key: "name", label: "Person", width: 2.6, text: (c) => [fullName(c), c.job_title].filter(Boolean).join(" · "), sortValue: (c) => fullName(c).toLowerCase(),
      render: (c) => <div className="pcell"><span className="avatar">{initials(c)}</span><div><span className="cellrow" style={{ gap: 6 }}><b className="ell">{fullName(c)}</b>{c.status === "Former" && <span className="pill p-mute">Former</span>}{isWebsiteLead(c) && <WebsiteLeadPill />}</span>{c.job_title && <small className="ell">{c.job_title}</small>}</div></div> },
    ...(strength ? [{ key: "strength", label: "Relationship", width: 1.7, text: (c: Contact) => strength[c.id] ? `${strength[c.id].tier} · ${strength[c.id].score}` : "", sortValue: (c: Contact) => strength[c.id]?.score ?? -1,
      render: (c: Contact) => strength[c.id] ? <StrengthBars s={strength[c.id]} /> : null }] : []),
    ...(companies ? [{ key: "company", label: co.singular, width: 2.1, text: (c: Contact) => companyText(coOf(c.company_id)) || `No ${co.singular}`,
      render: (c: Contact) => <CompanyName company={coOf(c.company_id)} fallback={<span className="pill p-mute">No {co.singular}</span>} /> }] : []),
    ...(strength ? [{ key: "touch", label: "Last Touch", width: 1.2, text: (c: Contact) => strength[c.id]?.lastDays == null ? "Never" : strength[c.id].lastDays === 0 ? "Today" : `${strength[c.id].lastDays}d Ago`, sortValue: (c: Contact) => strength[c.id]?.lastDays ?? 9999 }] : []),
    { key: "roles", label: pluralOf(term("role").short), width: 2.2, text: (c) => rolesOf(c).map((r) => r.name).join(", "), render: (c) => <div className="chips">{rolesOf(c).map((r) => <RoleChip key={r.id} role={r} />)}</div> },
    { key: "email", label: "Email", width: 2.2, text: (c) => c.email ?? "", render: (c) => c.email ? <span className="mono" style={{ fontSize: 12.5 }}>{c.email}</span> : <span className="note">Not Collected</span> },
  ];
  return [
    { key: "name", label: "Name", width: 2.2, text: fullName, sortValue: (c) => fullName(c).toLowerCase(),
      render: (c) => <div className="cellrow"><span className="avatar">{initials(c)}</span><span className="ell" style={{ fontWeight: 600 }}>{fullName(c)}</span>{c.status === "Former" && <span className="pill p-mute">Former</span>}{isWebsiteLead(c) && <WebsiteLeadPill />}</div> },
    { key: "job_title", label: "Title", width: 2, text: (c) => c.job_title ?? "" },
    ...(companies ? [{ key: "company", label: co.singular, width: 2.1, text: (c: Contact) => companyText(coOf(c.company_id)) || `No ${co.singular}`,
      render: (c: Contact) => <CompanyName company={coOf(c.company_id)} fallback={<span className="pill p-mute">No {co.singular}</span>} /> }] : []),
    { key: "roles", label: pluralOf(term("role").short), width: 3, text: (c) => rolesOf(c).map((r) => r.name).join(", "), render: (c) => <div className="chips">{rolesOf(c).map((r) => <RoleChip key={r.id} role={r} />)}</div> },
    { key: "reports", label: "Reports To", width: 1.7, text: (c) => c.reports_to_id && byId[c.reports_to_id] ? fullName(byId[c.reports_to_id]) : "—" },
    { key: "email", label: "Email", width: 2.2, text: (c) => c.email ?? "", render: (c) => c.email ? <span className="mono" style={{ fontSize: 12.5 }}>{c.email}</span> : <span className="note">Not Collected</span> },
  ];
}

/** Bulk Edit / Delete / Export options for contacts (same in List and Cards). */
export const contactBulk = (companies: CompanyLite[]): BulkOptions<Contact> =>
  ({ table: "contacts", noun: "contact", nameOf: fullName, ctx: { pickLists: {}, companies } });

export function ContactsTable({ tableKey, contacts, allContacts, roles, companies, pickCompanies, onOpen, compact, rowClass, empty, strength, hrefOf }: {
  strength?: Record<string, Strength>;
  tableKey: string; contacts: Contact[]; allContacts: Contact[]; roles: Role[]; companies?: CompanyLite[]; onOpen: (id: string) => void;
  /** The contact page a row opens, so it can start loading on first touch. */
  hrefOf?: (id: string) => string | null;
  /** Companies offered in Bulk Edit when the table has no company column (e.g. on a company page). */
  pickCompanies?: CompanyLite[];
  /** Fewer columns (the Contacts list page). */
  compact?: boolean;
  rowClass?: (c: Contact) => string;
  empty?: string;
}) {
  const ct = term("contact");
  return (
    <DataTable tableKey={tableKey} rows={contacts} onRowClick={(c) => onOpen(c.id)} rowHref={hrefOf ? (c) => hrefOf(c.id) : undefined} empty={empty ?? `No ${ct.inSentencePlural} yet.`} rowClass={rowClass}
      bulk={contactBulk(companies ?? pickCompanies ?? [])}
      columns={contactColumns({ allContacts, roles, companies, compact, strength })} />
  );
}
