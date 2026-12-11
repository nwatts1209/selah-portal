"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { IdCard } from "@/components/ui/RecordLayout";
import { PageBoard, listTile, usePageBoard } from "@/components/ui/PageBoard";
import { SplitList, useWide } from "@/components/ui/SplitList";
import { KpiTile } from "@/components/ui/KpiTile";
import type { TileDef } from "@/components/ui/Tiles";
import { RoleChip } from "@/components/crm/ContactForm";
import { contactRow } from "@/lib/details";
import Link from "next/link";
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
import { fmtDate, fullName, initials } from "@/lib/types";
import { contactTouches, relationshipStrength, type Strength, type TouchSources } from "@/lib/relationship";
import { DetailsButton } from "@/components/ui/DetailsPanel";
import { StrengthCard } from "@/components/crm/CrmBlocks";
import { useStudio } from "@/lib/useStudio";
import { Ring } from "@/components/studio/Studio";
import { StudioRows } from "@/components/studio/StudioList";

const byName = (a: Contact, b: Contact) => fullName(a).toLowerCase().localeCompare(fullName(b).toLowerCase());

export function ContactsView({ contacts, roles, pickLists, companies, openNew = false, sources, today = new Date().toISOString().slice(0, 10) }: { contacts: Contact[]; roles: Role[]; pickLists: PickLists; companies: CompanyLite[]; openNew?: boolean;
  /** Emails, meetings, messages, notes and uploads from the last 180 days (relationship strength). */
  sources?: TouchSources; today?: string }) {
  const [q, setQ] = useState(""); const [role, setRole] = useState(""); const [co, setCo] = useState("");
  const [open, setOpen] = useState<string | null>(openNew ? "new" : null);
  const [deleting, setDeleting] = useState<Contact | null>(null);
  const [prefs, setPrefs] = useCardView("contacts");
  const router = useRouter();
  const board = usePageBoard();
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

  // List + preview (Forge CRM mockup): on wide screens a row shows in the preview pane; elsewhere it opens the page.
  const wide = useWide();
  const studioOn = useStudio();
  const [sel, setSel] = useState<string | null>(null);
  const picked = rows.find((c) => c.id === sel) ?? (wide ? [...rows].sort(byName)[0] : undefined);
  const pick = (id: string) => (id !== "new" && wide ? setSel(id) : openContact(id));
  const keyRoles = new Set(roles.filter((r) => r.is_key).map((r) => r.id));
  const live = contacts.filter((c) => c.status !== "Former");
  const coCount = new Set(live.map((c) => c.company_id).filter(Boolean)).size;
  const strength = useMemo(() => sources ? Object.fromEntries(contacts.map((c) => [c.id, relationshipStrength(contactTouches(c, sources), today)])) as Record<string, Strength> : undefined, [contacts, sources, today]);
  const cold = strength ? live.filter((c) => c.role_ids.some((r) => keyRoles.has(r)) && strength[c.id] && (strength[c.id].lastDays == null || strength[c.id].lastDays! >= 30)) : [];
  const coldRows = () => ({ rows: cold.map((c) => ({ ...contactRow(c, coOf(c.company_id)?.name), value: strength![c.id].lastDays == null ? "Never" : `${strength![c.id].lastDays}d`, href: c.email ? `mailto:${c.email}?subject=${encodeURIComponent("Checking In")}` : `/contacts/${c.id}` })),
    description: "Key people with no email, meeting, message or note in 30+ days. Tap one to draft a check-in email.", empty: "Nobody is going cold." });
  const keyTiles: TileDef[] = [
    { id: "people", title: `All ${ct.plural}`, bare: true, w: 6, body: <KpiTile title={`All ${ct.plural}`} value={live.length} sub={`${coCount} ${coCount === 1 ? cw.singular : cw.plural}`} back={`Everyone in the CRM except former staff.`}
      details={() => ({ rows: [...live].sort(byName).map((c) => contactRow(c, coOf(c.company_id)?.name)), empty: `No ${ct.inSentencePlural} yet.` })} /> },
    { id: "key", title: `Key ${ct.plural}`, bare: true, w: 6, body: <KpiTile title={`Key ${ct.plural}`} value={live.filter((c) => c.role_ids.some((r) => keyRoles.has(r))).length} color="var(--sl-blue-soft)" back={`People with a key ${term("role").inSentence} (decision maker, POC…).`}
      details={() => ({ rows: live.filter((c) => c.role_ids.some((r) => keyRoles.has(r))).sort(byName).map((c) => contactRow(c, coOf(c.company_id)?.name)), empty: "No one yet." })} /> },
    { id: "portal", title: "Portal Access", bare: true, w: 6, body: <KpiTile title="Portal Access" value={live.filter((c) => c.portal_access).length} color="var(--sl-lime)" back="People who can sign in to the Client Portal."
      details={() => ({ rows: live.filter((c) => c.portal_access).sort(byName).map((c) => contactRow(c, coOf(c.company_id)?.name)), empty: "No one has portal access yet." })} /> },
    { id: "noemail", title: "Missing Email", bare: true, w: 6, body: <KpiTile title="Missing Email" value={live.filter((c) => !c.email).length} color="var(--sl-amber)" back="People with no email on file."
      details={() => ({ rows: live.filter((c) => !c.email).sort(byName).map((c) => contactRow(c, coOf(c.company_id)?.name)), empty: "Everyone has an email." })} /> },
    ...(strength ? [{ id: "cold", title: "Going Cold", bare: true, w: 6, startHidden: true, body: <KpiTile title="Going Cold" value={cold.length} color="var(--sl-red)" back="Key people with no touch in 30+ days." details={coldRows} /> }] : []),
    { id: "noco", title: `No ${cw.singular}`, bare: true, w: 6, startHidden: true, body: <KpiTile title={`No ${cw.singular}`} value={live.filter((c) => !c.company_id).length} color="var(--sl-faint)" back={`People not linked to a ${cw.inSentence}.`}
      details={() => ({ rows: live.filter((c) => !c.company_id).sort(byName).map((c) => contactRow(c)), empty: "None." })} /> },
  ];
  const emptyText = contacts.length ? `No ${ct.inSentencePlural} match these filters.` : `No ${ct.inSentencePlural} yet. Use New ${ct.singular} to add your first one.`;

  // Supporting tiles: recently changed people and the companies with the most people.
  const recentlyUpdated = live.filter((c) => c.updated_at).sort((a, b) => (b.updated_at ?? "").localeCompare(a.updated_at ?? ""))
    .map((c) => ({ ...contactRow(c, coOf(c.company_id)?.name), value: fmtDate(c.updated_at ?? null), pill: undefined, href: `/contacts/${c.id}` }));
  const perCo = Object.entries(live.reduce<Record<string, number>>((m, c) => { if (c.company_id) m[c.company_id] = (m[c.company_id] ?? 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]);
  const maxPer = Math.max(1, ...perCo.map(([, n]) => n));
  const byCompany = perCo.map(([id, n]) => ({ id, title: coOf(id)?.name ?? cw.singular, value: String(n), progress: (n / maxPer) * 100, href: `/companies/${id}` }));
  const listBody = <>
      {cold.length > 0 && <div className="crm-cold" role="status"><Icon name="clock" /><span><b>{cold.length} Key {cold.length === 1 ? "Person" : "People"} Going Cold</b> · {cold.slice(0, 3).map((c) => c.first_name).join(", ")}{cold.length > 3 ? "…" : ""} · No touch in 30+ days</span><DetailsButton title="Going Cold" label="Draft Check-Ins" color="var(--sl-red)" details={coldRows} /></div>}
      <div className="toolbar">
        <div className="grow field-row"><label className="fl" htmlFor="cq">Search {ct.plural}</label><input id="cq" className="inp" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Name, title, ${cw.inSentence} or email`} /></div>
        <div className="field-row"><label className="fl" htmlFor="cr">{term("role").short}</label><select id="cr" className="sel" value={role} onChange={(e) => setRole(e.target.value)}><option value="">All {pluralOf(term("role").short)}</option>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></div>
        <div className="field-row"><label className="fl" htmlFor="cc">{cw.singular}</label><select id="cc" className="sel" value={co} onChange={(e) => setCo(e.target.value)}><option value="">All {cw.plural}</option>{companies.filter((c) => !c.deleted_at || c.id === co).map((c) => <option key={c.id} value={c.id}>{c.deleted_at ? `${c.name} (Deleted)` : c.name}</option>)}<option value="none">No {cw.singular}</option></select></div>
        <CardViewControls id="contacts" prefs={prefs} set={setPrefs} groupLabel={cw.singular} />
      </div>
      {!cards && <SplitList id="contacts" list={studioOn
          // iPad Studio: a card per person with a warmth ring (relationship strength) around their initials.
          ? <StudioRows label={term("contact").plural} rows={[...rows].sort(byName)} picked={wide ? picked?.id : undefined} empty={emptyText} onPick={(c) => pick(c.id)}
              row={(c) => { const st = strength?.[c.id]; return {
                lead: <Ring value={st?.score ?? 0} size={46} stroke={4} color={st?.color ?? "var(--sl-muted)"} label={initials(c)} title={st ? `${st.tier}, ${st.score} of 100` : "No touches yet"} />,
                title: fullName(c), sub: [c.job_title, coOf(c.company_id)?.name].filter(Boolean).join(" · ") || c.status,
                pill: st ? <span className="st-pill" style={{ "--c": st.color } as React.CSSProperties}>{st.tier}</span> : undefined,
                num: st?.lastDays == null ? "—" : st.lastDays <= 0 ? "Today" : `${st.lastDays}d`, numSub: "Last Touch" }; }} />
          : <ContactsTable tableKey="contacts-list" compact strength={strength} contacts={rows} allContacts={contacts} roles={roles} companies={companies} onOpen={pick} hrefOf={(id) => (wide ? null : `/contacts/${id}`)} empty={emptyText}
          rowClass={(c) => (wide && picked?.id === c.id ? "pv-cur" : "")} />}
        preview={wide && picked ? <ContactPreview c={picked} company={coOf(picked.company_id)} roles={rolesOfContact(picked, roles)} boss={picked.reports_to_id ? contacts.find((x) => x.id === picked.reports_to_id) : undefined} onEdit={() => setOpen(picked.id)} strength={strength?.[picked.id]} sources={sources} /> : null} />}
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
  </>;
  const tiles: TileDef[] = [
    ...keyTiles,
    { id: "list", title: `All ${ct.plural}`, meta: `${rows.length} Shown`, w: 24, body: listBody },
    listTile({ id: "recent", title: "Recently Updated", w: 12, color: "var(--sl-blue-soft)", empty: `No ${ct.inSentencePlural} yet.`, rows: recentlyUpdated }),
    listTile({ id: "bycompany", title: `Most ${ct.plural}`, meta: `By ${cw.singular}`, w: 12, empty: "None yet.", rows: byCompany }),
  ];

  return (
    <>
      <PageHeader eyebrow={`${live.length} ${live.length === 1 ? ct.singular : ct.plural} · ${coCount} ${coCount === 1 ? cw.singular : cw.plural}`} title={ct.plural}
        actions={<><button className="btn primary shimmer" onClick={() => setOpen("new")}><Icon name="plus" />New {ct.singular}</button>{board.button}</>} />
      <PageBoard pageKey="contacts" board={board} tiles={tiles} />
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

/** The preview pane beside the Contacts list (wide screens). */
function ContactPreview({ c, company, roles, boss, onEdit, strength, sources }: { c: Contact; company?: CompanyLite; roles: Role[]; boss?: Contact; onEdit: () => void; strength?: Strength; sources?: TouchSources }) {
  const ct = term("contact");
  const phone = c.phone_mobile || c.phone_office;
  return (
    <IdCard preview avatar={<span className="rec-ini round">{initials(c)}</span>} name={fullName(c)}
      sub={<>{c.job_title && <span>{c.job_title}</span>}{c.job_title && company && <span>·</span>}{company && <Link href={`/companies/${company.id}`}>{company.name}</Link>}</>}
      pills={roles.length || c.status === "Former" ? <>{c.status === "Former" && <span className="pill p-mute">Former</span>}{roles.map((r) => <RoleChip key={r.id} role={r} />)}</> : undefined}
      actions={[
        { icon: "phone", label: "Call", href: phone ? `tel:${phone}` : undefined },
        { icon: "mail", label: "Email", href: c.email ? `mailto:${c.email}` : undefined },
        { icon: "clock", label: "Recent", href: `/contacts/${c.id}?tab=communications` },
        { icon: "edit", label: "Edit", onClick: onEdit },
      ]}
      facts={[
        { icon: "mail", label: "Email", value: c.email, href: c.email ? `mailto:${c.email}` : undefined },
        { icon: "phone", label: "Mobile", value: c.phone_mobile, mono: true, href: c.phone_mobile ? `tel:${c.phone_mobile}` : undefined },
        { icon: "phone", label: "Office", value: c.phone_office, mono: true, href: c.phone_office ? `tel:${c.phone_office}` : undefined },
        { icon: "user", label: "Reports To", value: boss ? fullName(boss) : null, href: boss ? `/contacts/${boss.id}` : undefined },
        { icon: "clock", label: "Best Way", value: c.preferred_contact_method },
      ]}
      foot={<Link className="btn primary" href={`/contacts/${c.id}`}>Open {ct.singular}</Link>}>
      {strength && sources && <StrengthCard name={fullName(c)} s={strength} touches={contactTouches(c, sources)} />}
    </IdCard>
  );
}
