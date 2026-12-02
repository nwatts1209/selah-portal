"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { Icon } from "@/components/ui/Icon";
import { CardGrid, CardViewControls, useCardView } from "@/components/ui/CardGrid";
import { DeleteConfirm } from "@/components/ui/DeleteConfirm";
import { useToast } from "@/components/ui/Toast";
import { ContactsTable, contactBulk, contactColumns, rolesOfContact } from "@/components/crm/ContactsTable";
import { ContactCardBody } from "@/components/crm/CrmCards";
import { ContactForm } from "@/components/crm/ContactForm";
import { companyText } from "@/components/crm/CompanyName";
import { cascadeNote } from "@/lib/bulk";
import { term, pluralOf } from "@/lib/terms";
import type { CompanyLite, Contact, PickLists, Role } from "@/lib/types";
import { fullName } from "@/lib/types";

const byName = (a: Contact, b: Contact) => fullName(a).toLowerCase().localeCompare(fullName(b).toLowerCase());

export function ContactsView({ contacts, roles, pickLists, companies, openNew = false }: { contacts: Contact[]; roles: Role[]; pickLists: PickLists; companies: CompanyLite[]; openNew?: boolean }) {
  const [q, setQ] = useState(""); const [role, setRole] = useState(""); const [co, setCo] = useState("");
  const [open, setOpen] = useState<string | null>(openNew ? "new" : null);
  const [deleting, setDeleting] = useState<Contact | null>(null);
  const [prefs, setPrefs] = useCardView("contacts");
  const router = useRouter();
  const toast = useToast();
  /** Existing contacts open their full details page; "new" opens the quick form. */
  const openContact = (id: string) => (id === "new" ? setOpen("new") : router.push(`/contacts/${id}`));
  const ct = term("contact"), cw = term("company");
  const coOf = (id: string | null) => companies.find((x) => x.id === id);
  const rows = contacts.filter((c) =>
    (!role || c.role_ids.includes(role)) && (!co || (co === "none" ? !c.company_id : c.company_id === co)) &&
    (!q || [fullName(c), c.job_title, c.email, companies.find((x) => x.id === c.company_id)?.name].join(" ").toLowerCase().includes(q.toLowerCase())));

  // Cards: sorted by first name like the list; grouped by company (A–Z, "No Company" last) when Group By is on.
  const cards = prefs.mode === "cards";
  const noCo = `No ${cw.singular}`;
  const groupOf = (c: Contact) => companyText(coOf(c.company_id)) || noCo;
  const cardRows = useMemo(() => {
    const s = [...rows].sort(byName);
    if (!prefs.group) return s;
    const key = (c: Contact) => (c.company_id && coOf(c.company_id) ? `0${groupOf(c).toLowerCase()}` : "1");
    return s.sort((a, b) => key(a).localeCompare(key(b)) || byName(a, b));
  }, [rows, prefs.group]); // eslint-disable-line react-hooks/exhaustive-deps
  const exportCols = contactColumns({ allContacts: contacts, roles, companies }).map((c) => ({ label: c.label, text: c.text ?? (() => "") }));

  return (
    <>
      <PageHeader eyebrow="CRM" title={ct.plural} sub={`People at your client ${cw.inSentencePlural}, referral partners and anyone else you work with.`}
        actions={<button className="btn primary shimmer" onClick={() => setOpen("new")}><Icon name="plus" />New {ct.singular}</button>} />
      <div className="toolbar">
        <div className="grow field-row"><label className="fl" htmlFor="cq">Search {ct.plural}</label><input id="cq" className="inp" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Name, title, ${cw.inSentence} or email`} /></div>
        <div className="field-row"><label className="fl" htmlFor="cr">{term("role").short}</label><select id="cr" className="sel" value={role} onChange={(e) => setRole(e.target.value)}><option value="">All {pluralOf(term("role").short)}</option>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></div>
        <div className="field-row"><label className="fl" htmlFor="cc">{cw.singular}</label><select id="cc" className="sel" value={co} onChange={(e) => setCo(e.target.value)}><option value="">All {cw.plural}</option>{companies.filter((c) => !c.deleted_at || c.id === co).map((c) => <option key={c.id} value={c.id}>{c.deleted_at ? `${c.name} (Deleted)` : c.name}</option>)}<option value="none">No {cw.singular}</option></select></div>
        <CardViewControls id="contacts" prefs={prefs} set={setPrefs} groupLabel={cw.singular} />
      </div>
      {!cards && <ContactsTable tableKey="contacts" contacts={rows} allContacts={contacts} roles={roles} companies={companies} onOpen={openContact} />}
      {cards && (
        <CardGrid viewKey="contacts" rows={cardRows} size={prefs.size} groupOf={prefs.group ? groupOf : undefined}
          onOpen={(c) => openContact(c.id)} nameOf={fullName} bulk={contactBulk(companies)} exportCols={exportCols}
          empty={contacts.length ? `No ${ct.inSentencePlural} match these filters.` : `No ${ct.inSentencePlural} yet. Use New ${ct.singular} to add your first one.`}
          card={(c, size) => <ContactCardBody c={c} size={size} company={coOf(c.company_id)} roles={rolesOfContact(c, roles)} />}
          menu={(c) => [
            { label: `Edit ${ct.singular}`, icon: <Icon name="edit" />, onSelect: () => setOpen(c.id) },
            ...(c.email ? [{ label: "Send Email", icon: <Icon name="mail" />, onSelect: () => { window.location.href = `mailto:${c.email}`; } }] : []),
            { label: `Recent ${term("communication").plural}`, icon: <Icon name="clock" />, onSelect: () => router.push(`/contacts/${c.id}?tab=communications`) },
            { label: `Delete ${ct.singular}`, icon: <Icon name="trash" />, danger: true, onSelect: () => setDeleting(c) },
          ]} />
      )}
      {open && (
        <ContactForm key={open} contact={open === "new" ? null : contacts.find((c) => c.id === open) ?? null} defaults={{ status: "Active" }}
          roles={roles} ctx={{ pickLists, companies, contacts }} allContacts={contacts} onClose={() => setOpen(null)} onOpen={openContact} />
      )}
      {deleting && (
        <DeleteConfirm table="contacts" id={deleting.id} name={fullName(deleting)} note={cascadeNote("contacts", true) ?? undefined} onClose={() => setDeleting(null)}
          onDeleted={() => { setDeleting(null); toast(`${ct.singular} Deleted`); router.refresh(); }} />
      )}
    </>
  );
}
