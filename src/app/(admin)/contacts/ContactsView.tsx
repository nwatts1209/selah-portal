"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { Icon } from "@/components/ui/Icon";
import { ContactsTable } from "@/components/crm/ContactsTable";
import { ContactForm } from "@/components/crm/ContactForm";
import { term, pluralOf } from "@/lib/terms";
import type { CompanyLite, Contact, PickLists, Role } from "@/lib/types";
import { fullName } from "@/lib/types";

export function ContactsView({ contacts, roles, pickLists, companies, openNew = false }: { contacts: Contact[]; roles: Role[]; pickLists: PickLists; companies: CompanyLite[]; openNew?: boolean }) {
  const [q, setQ] = useState(""); const [role, setRole] = useState(""); const [co, setCo] = useState("");
  const [open, setOpen] = useState<string | null>(openNew ? "new" : null);
  const router = useRouter();
  /** Existing contacts open their full details page; "new" opens the quick form. */
  const openContact = (id: string) => (id === "new" ? setOpen("new") : router.push(`/contacts/${id}`));
  const ct = term("contact"), cw = term("company");
  const rows = contacts.filter((c) =>
    (!role || c.role_ids.includes(role)) && (!co || (co === "none" ? !c.company_id : c.company_id === co)) &&
    (!q || [fullName(c), c.job_title, c.email, companies.find((x) => x.id === c.company_id)?.name].join(" ").toLowerCase().includes(q.toLowerCase())));
  return (
    <>
      <PageHeader eyebrow="CRM" title={ct.plural} sub={`People at your client ${cw.inSentencePlural}, referral partners and anyone else you work with.`}
        actions={<button className="btn primary shimmer" onClick={() => setOpen("new")}><Icon name="plus" />New {ct.singular}</button>} />
      <div className="toolbar">
        <div className="grow field-row"><label className="fl" htmlFor="cq">Search {ct.plural}</label><input id="cq" className="inp" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Name, title, ${cw.inSentence} or email`} /></div>
        <div className="field-row"><label className="fl" htmlFor="cr">{term("role").short}</label><select id="cr" className="sel" value={role} onChange={(e) => setRole(e.target.value)}><option value="">All {pluralOf(term("role").short)}</option>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></div>
        <div className="field-row"><label className="fl" htmlFor="cc">{cw.singular}</label><select id="cc" className="sel" value={co} onChange={(e) => setCo(e.target.value)}><option value="">All {cw.plural}</option>{companies.filter((c) => !c.deleted_at || c.id === co).map((c) => <option key={c.id} value={c.id}>{c.deleted_at ? `${c.name} (Deleted)` : c.name}</option>)}<option value="none">No {cw.singular}</option></select></div>
      </div>
      <ContactsTable tableKey="contacts" contacts={rows} allContacts={contacts} roles={roles} companies={companies} onOpen={openContact} />
      {open && (
        <ContactForm key={open} contact={open === "new" ? null : contacts.find((c) => c.id === open) ?? null} defaults={{ status: "Active" }}
          roles={roles} ctx={{ pickLists, companies, contacts }} allContacts={contacts} onClose={() => setOpen(null)} onOpen={openContact} />
      )}
    </>
  );
}
