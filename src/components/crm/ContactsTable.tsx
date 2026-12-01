"use client";
import { WebsiteLeadPill } from "./WebsiteLeadPill";
import { isWebsiteLead } from "@/lib/types";
import { DataTable } from "@/components/ui/DataTable";
import { RoleChip } from "./ContactForm";
import type { CompanyLite, Contact, Role } from "@/lib/types";
import { fullName, initials } from "@/lib/types";
import { term, pluralOf } from "@/lib/terms";
import { CompanyName, companyText } from "./CompanyName";

export function ContactsTable({ tableKey, contacts, allContacts, roles, companies, pickCompanies, onOpen }: {
  tableKey: string; contacts: Contact[]; allContacts: Contact[]; roles: Role[]; companies?: CompanyLite[]; onOpen: (id: string) => void;
  /** Companies offered in Bulk Edit when the table has no company column (e.g. on a company page). */
  pickCompanies?: CompanyLite[];
}) {
  const ct = term("contact"), co = term("company");
  const roleById = Object.fromEntries(roles.map((r) => [r.id, r]));
  const byId = Object.fromEntries(allContacts.map((c) => [c.id, c]));
  const coOf = (id: string | null) => companies?.find((c) => c.id === id);
  const rolesOf = (c: Contact) => c.role_ids.map((r) => roleById[r]).filter(Boolean).sort((a, b) => a.sort_order - b.sort_order);
  return (
    <DataTable tableKey={tableKey} rows={contacts} onRowClick={(c) => onOpen(c.id)} empty={`No ${ct.inSentencePlural} yet.`}
      bulk={{ table: "contacts", noun: "contact", nameOf: fullName, ctx: { pickLists: {}, companies: companies ?? pickCompanies ?? [] } }}
      columns={[
        { key: "name", label: "Name", width: 2.2, text: fullName, sortValue: (c) => fullName(c).toLowerCase(),
          render: (c) => <div className="cellrow"><span className="avatar">{initials(c)}</span><span className="ell" style={{ fontWeight: 600 }}>{fullName(c)}</span>{c.status === "Former" && <span className="pill p-mute">Former</span>}{isWebsiteLead(c) && <WebsiteLeadPill />}</div> },
        { key: "job_title", label: "Title", width: 2, text: (c) => c.job_title ?? "" },
        ...(companies ? [{ key: "company", label: co.singular, width: 2.1, text: (c: Contact) => companyText(coOf(c.company_id)) || `No ${co.singular}`,
          render: (c: Contact) => <CompanyName company={coOf(c.company_id)} fallback={<span className="pill p-mute">No {co.singular}</span>} /> }] : []),
        { key: "roles", label: pluralOf(term("role").short), width: 3, text: (c) => rolesOf(c).map((r) => r.name).join(", "), render: (c) => <div className="chips">{rolesOf(c).map((r) => <RoleChip key={r.id} role={r} />)}</div> },
        { key: "reports", label: "Reports To", width: 1.7, text: (c) => c.reports_to_id && byId[c.reports_to_id] ? fullName(byId[c.reports_to_id]) : "—" },
        { key: "email", label: "Email", width: 2.2, text: (c) => c.email ?? "", render: (c) => c.email ? <span className="mono" style={{ fontSize: 12.5 }}>{c.email}</span> : <span className="note">Not Collected</span> },
      ]} />
  );
}
