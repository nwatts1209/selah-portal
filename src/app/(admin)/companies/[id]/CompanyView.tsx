"use client";
import { useMemo, useRef, useState } from "react";
import { RearrangeButton } from "@/components/ui/Tiles";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { RecommendedSolutions } from "@/components/tools/RecommendedSolutions";
import type { SavedCalc } from "@/lib/tools/data";
import { Tiles } from "@/components/ui/Tiles";
import { DataTable } from "@/components/ui/DataTable";
import { RecordForm } from "@/components/ui/RecordForm";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { DeleteConfirm } from "@/components/ui/DeleteConfirm";
import { DeletedPill } from "@/components/crm/CompanyName";
import { isDeleted } from "@/lib/companies";
import { restoreCompanies } from "@/lib/deleteActions";
import { cascadeNote } from "@/lib/bulk";
import { CompanyLogo } from "@/components/crm/CompanyLogo";
import { ContactForm, RoleChip } from "@/components/crm/ContactForm";
import { ContactsTable } from "@/components/crm/ContactsTable";
import { OrgChart } from "@/components/crm/OrgChart";
import { ProfileCard } from "@/components/crm/ProfileCard";
import { FileBrowser } from "@/components/crm/FileBrowser";
import { CommunicationsPanel } from "@/components/crm/CommunicationsPanel";
import { PortalMessages, type PortalMessage } from "@/components/portal-admin/PortalPanels";
import { CreatedBar, StartEngagement } from "@/components/engagement-flow/StartEngagement";
import type { Created } from "@/lib/engagementFlowActions";
import { intakePct } from "../CompaniesView";
import { FORMS, STATUS_PILL } from "@/lib/forms";
import { term } from "@/lib/terms";
import { saveRecord } from "@/lib/actions";
import { companyDomains, splitName, toDirectory } from "@/lib/commsMatch";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Engagement, EngagementType, Company, Contact, Domain, FileRow, Folder, Location, Note, PickLists, Role, Service, CompanyLite } from "@/lib/types";
import { fullName, initials, money, fmtDate } from "@/lib/types";

type Props = {
  company: Company; logoUrl?: string; tab: string; contacts: Contact[]; allContacts: Contact[]; roles: Role[];
  pickLists: PickLists; companies: CompanyLite[]; folders: Folder[]; files: FileRow[]; userName: string;
  locations: Location[]; domains: Domain[]; services: Service[]; notes: Note[];
  engagements: Engagement[]; engTypes: EngagementType[]; docsRollup?: React.ReactNode;
  /** Calculator results saved to this company (Recommended Solutions = leads). */
  calcs: SavedCalc[];
  /** Client Portal messages with this company. */
  messages: PortalMessage[];
};
type FormState = { table: string; title: string; initial?: Record<string, unknown> & { id?: string } } | null;

export function CompanyView(p: Props) {
  const { company: c, contacts, roles, locations, domains, services, notes } = p;
  const [editing, setEditing] = useState(false);
  const [profileCust, setProfileCust] = useState(false);
  const [form, setForm] = useState<FormState>(null);
  const [contactOpen, setContactOpenRaw] = useState<string | "new" | null>(null);
  const [addFrom, setAddFrom] = useState<{ name: string; email: string } | null>(null);
  const [noteCat, setNoteCat] = useState("");
  const [starting, setStarting] = useState(false);
  const [created, setCreated] = useState<Created[]>([]);
  const logoInput = useRef<HTMLInputElement>(null);
  const router = useRouter(); const toast = useToast();
  const co = term("company"), ct = term("contact"), loc = term("location"), dom = term("domain"), svc = term("service"), note = term("note"), eng = term("engagement"), ven = term("vendor");
  const ctx = { pickLists: p.pickLists, companies: p.companies, contacts: p.allContacts };
  const roleById = Object.fromEntries(roles.map((r) => [r.id, r]));
  const companyFiles = p.files.filter((f) => f.company_id === c.id);
  const software = services.filter((s) => s.kind === "Software"), vendors = services.filter((s) => s.kind !== "Software");
  const monthly = services.reduce((a, s) => a + Number(s.monthly_cost ?? 0), 0);
  const pct = intakePct(c);
  const hq = locations.find((l) => l.is_primary) ?? locations[0];

  const TABS: [string, string, number | "soon" | undefined][] = [
    ["overview", "Overview", undefined], ["contacts", ct.plural, contacts.length], ["org", "Org Chart", undefined],
    ["locations", `${loc.plural} & ${dom.plural}`, locations.length + domains.length],
    ["services", svc.plural, services.length], ["engagements", eng.plural, p.engagements.length],
    ["billing", `${term("document").plural} & Billing`, undefined], ["research", note.plural, notes.length], ["files", term("file").plural, companyFiles.length],
    ["communications", `Recent ${term("communication").plural}`, undefined],
    ["messages", term("message").plural, undefined],
  ];
  const unreadMsgs = p.messages.filter((m) => m.sender !== "selah" && !m.admin_read_at).length;
  const tab = TABS.some((t) => t[0] === p.tab) ? p.tab : "overview";
  const commEmails = useMemo(() => Array.from(new Set([...contacts].sort((a, b) => Number(a.status === "Former") - Number(b.status === "Former")).map((x) => x.email?.trim().toLowerCase()).filter(Boolean) as string[])), [contacts]);
  const commDomains = useMemo(() => companyDomains(domains.map((d) => d.domain), c.website), [domains, c.website]);
  const directory = useMemo(() => toDirectory(p.allContacts), [p.allContacts]);

  async function uploadLogo(file: File | undefined) {
    if (!file) return;
    const path = `${c.id}/logo-${Date.now()}-${file.name.replace(/[^\w.\-]+/g, "_")}`;
    const { error } = await supabaseBrowser().storage.from("company-files").upload(path, file, { contentType: file.type });
    if (error) return toast(`Logo upload failed: ${error.message}`, true);
    const r = await saveRecord("companies", c.id, { logo_path: path });
    if (!r.ok) return toast(r.error, true);
    toast("Logo Updated"); router.refresh();
  }

  // A deleted company opens read-only: restore it first to change anything.
  const gone = isDeleted(c);
  const [delOpen, setDelOpen] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const readOnly = () => { toast(`Restore this ${co.inSentence} first to make changes.`, true); };
  const add = (table: string, title: string, initial?: Record<string, unknown>) => (gone ? readOnly() : setForm({ table, title, initial }));
  // Existing contacts open their full details page; "new" opens the quick form.
  const setContactOpen = (id: string | "new" | null) => (id === null ? setContactOpenRaw(null) : id === "new" ? (gone ? readOnly() : setContactOpenRaw(id)) : router.push(`/contacts/${id}`));
  async function restore() {
    setRestoring(true);
    const r = await restoreCompanies([c.id]);
    setRestoring(false);
    if (!r.ok) return toast(r.error, true);
    toast(`${co.singular} Restored`); router.refresh();
  }
  const editCompany = () => add("companies", `Edit ${co.singular}`, c as unknown as Record<string, unknown>);

  const tiles = [
    { id: "profile", title: `${co.singular} Profile`, meta: `Intake ${pct}%`, w: 24,
      action: profileCust ? undefined : <span style={{ display: "inline-flex", gap: 6 }}>
        <button className="btn sm" onClick={() => setProfileCust(true)} title="Choose and arrange what this card shows"><Icon name="sliders" />Customize</button>
        <button className="kebab" onClick={editCompany} title={`Edit ${co.singular}`} aria-label={`Edit ${co.singular}`}><Icon name="edit" /></button></span>,
      body: <ProfileCard company={c} locations={locations} customizing={profileCust} setCustomizing={setProfileCust} onEdit={editCompany} /> },
    { id: "keyc", title: `Key ${ct.plural}`, w: 8, color: "var(--sl-blue-soft)", action: <button className="kebab" onClick={() => setContactOpen("new")} title={`Add ${ct.singular}`} aria-label={`Add ${ct.singular}`}><Icon name="plus" /></button>,
      body: !contacts.some((x) => x.role_ids.some((r) => roleById[r]?.is_key)) ? <p className="note">No key {ct.inSentencePlural} yet.</p> : <div className="list">
        {contacts.filter((x) => x.role_ids.some((r) => roleById[r]?.is_key)).map((x) => (
          <button key={x.id} className="li" onClick={() => setContactOpen(x.id)}><span className="avatar">{initials(x)}</span>
            <div className="grow"><div className="t wrap">{fullName(x)} <span className="s">· {x.job_title}</span></div>
              <div className="chips" style={{ marginTop: 4 }}>{x.role_ids.map((r) => roleById[r]).filter((r) => r?.is_key).map((r) => <RoleChip key={r.id} role={r} />)}</div></div></button>
        ))}
      </div> },
    { id: "collect", title: "Data Collection", w: 8, color: "var(--sl-lime)",
      body: <div className="list" style={{ gap: 14 }}>
        <div><div className="krow"><span><span className="phase">Intake</span> Standard {co.singular} Info</span><b className="mono">{pct}%</b></div>
          <div className="progress" style={{ marginTop: 6, "--c": pct === 100 ? "var(--sl-lime)" : "var(--sl-yellow)" } as React.CSSProperties}><i style={{ width: `${pct}%` }} /></div></div>
        <div><div className="krow"><span><span className="phase disc">Discovery</span> {svc.plural}</span><b className="mono">{services.length} Items</b></div>
          <div className="progress" style={{ marginTop: 6, "--c": "var(--sl-blue-soft)" } as React.CSSProperties}><i style={{ width: `${Math.min(100, services.length * 9)}%` }} /></div></div>
        <p className="note" style={{ margin: 0 }}>Intake is gathered at onboarding. {svc.plural} are gathered during the {eng.inSentence}.</p>
      </div> },
    { id: "locs", title: loc.plural, meta: "Intake", w: 12, color: "var(--sl-blue-soft)", action: <button className="kebab" onClick={() => add("company_locations", `Add ${loc.singular}`, { is_primary: locations.length === 0 })} title={`Add ${loc.singular}`} aria-label={`Add ${loc.singular}`}><Icon name="plus" /></button>,
      body: locations.length ? <div className="list">{locations.map((l) => (
        <button key={l.id} className="li" onClick={() => add("company_locations", `Edit ${loc.singular}`, l as unknown as Record<string, unknown>)}><div className="grow"><div className="t ell">{l.name} {l.is_primary && <span className="pill p-att" style={{ marginLeft: 4 }}>Primary</span>}</div><div className="s ell">{[l.address1, l.city, l.state].filter(Boolean).join(", ")}</div></div>{l.employee_count != null && <span className="mono note">{l.employee_count} Staff</span>}</button>
      ))}</div> : <p className="note">No {loc.inSentencePlural} yet.</p> },
    { id: "doms", title: dom.plural, meta: "Intake", w: 12, color: "var(--sl-blue-soft)", action: <button className="kebab" onClick={() => add("company_domains", `Add ${dom.singular}`)} title={`Add ${dom.singular}`} aria-label={`Add ${dom.singular}`}><Icon name="plus" /></button>,
      body: domains.length ? <div className="list">{domains.map((d) => (
        <button key={d.id} className="li" onClick={() => add("company_domains", `Edit ${dom.singular}`, d as unknown as Record<string, unknown>)}><div className="grow"><div className="t ell mono">{d.domain}</div><div className="s ell">{[d.used_for, d.registrar].filter(Boolean).join(" · ")}</div></div><span className="mono note">Renews {fmtDate(d.renewal_date)}</span></button>
      ))}</div> : <p className="note">No {dom.inSentencePlural} yet.</p> },
    { id: "recent", title: `Latest ${note.plural}`, w: 12, action: <button className="kebab" onClick={() => add("research_notes", `Add ${note.singular}`, { noted_on: new Date().toISOString().slice(0, 10) })} title={`Add ${note.singular}`} aria-label={`Add ${note.singular}`}><Icon name="plus" /></button>,
      body: notes.length ? <div className="list">{notes.slice(0, 4).map((n) => (
        <div key={n.id} className="li"><div className="grow"><div className="t ell">{n.label}: {n.value}</div><div className="s ell">{n.category} · {n.source}</div></div><span className="mono note">{fmtDate(n.noted_on)}</span></div>
      ))}</div> : <p className="note">No {note.inSentencePlural} yet.</p> },
    { id: "recs", title: "Recommended Solutions", w: 12, color: "var(--sl-yellow)",
      meta: (() => { const open = p.calcs.filter((x) => x.status === "Recommended"); const v = open.reduce((a, x) => a + (x.annual_value ?? 0), 0); return open.length ? `${open.length} Open${v ? ` · ${money(v)}/Yr` : ""}` : undefined; })(),
      action: <Link className="kebab" href={`/tools?company=${c.id}`} title="Open Tools" aria-label="Open Tools"><Icon name="calc" /></Link>,
      body: <RecommendedSolutions calcs={p.calcs} companyId={c.id} types={p.engTypes} /> },
    { id: "spend", title: `${svc.plural} Snapshot`, meta: "Discovery", w: 12, color: "var(--sl-blue-soft)", action: <button className="kebab" onClick={() => add("company_services", `Add ${svc.short} Or Service`, { kind: "Vendor / Service" })} title={`Add ${svc.short} Or Service`} aria-label={`Add ${svc.short} Or Service`}><Icon name="plus" /></button>,
      body: services.length ? <div className="statrow">
        <div className="stat"><div className="k">Monthly Spend Found</div><div className="v">{money(monthly)}</div></div>
        <div className="stat"><div className="k">Software Tools</div><div className="v">{software.length}</div></div>
        <div className="stat"><div className="k">{ven.plural} &amp; Services</div><div className="v">{vendors.length}</div></div>
        <div className="stat"><div className="k">Auto-Renewing</div><div className="v">{services.filter((s) => s.auto_renew).length}</div></div>
      </div> : <p className="note">Nothing collected yet. {svc.plural} are gathered during the {eng.inSentence}.</p> },
  ];

  const openContact = contactOpen && contactOpen !== "new" ? p.allContacts.find((x) => x.id === contactOpen) ?? null : null;

  return (
    <>
      <PageHeader crumb={<div className="crumb"><Link href="/companies">{co.plural}</Link><span>/</span><span className="ell" title={c.name}>{c.name}</span></div>} />
      {gone && <div className="co-gone" role="status">
        <span className="grow">This {co.inSentence} was deleted on {fmtDate(c.deleted_at!)}. Everything linked to it is kept.</span>
        <button className="btn primary" onClick={restore} disabled={restoring}><Icon name="refresh" />{restoring ? "Restoring…" : `Restore ${co.singular}`}</button>
      </div>}
      <div className="chead">
        <button className="btn ghost" style={{ padding: 0, border: 0, minHeight: 0 }} onClick={() => logoInput.current?.click()} title="Click To Upload A Logo" aria-label="Upload Logo">
          <CompanyLogo company={c} url={p.logoUrl} big />
        </button>
        <input ref={logoInput} type="file" accept="image/*" hidden onChange={(e) => uploadLogo(e.target.files?.[0])} />
        <div className="info">
          <h1>{c.name}{gone && <> <DeletedPill /></>}</h1>
          <div className="line2">
            <span className={`pill ${STATUS_PILL[c.status]}`}>{c.status}</span>
            {c.dba && <><span>DBA {c.dba}</span><span>·</span></>}
            {c.industry && <><span>{c.industry}</span><span>·</span></>}
            {c.website && <><span className="mono">{c.website}</span><span>·</span></>}
            {hq && <span>{[hq.city, hq.state].filter(Boolean).join(", ")}</span>}
            {c.is_example && <span className="pill p-mute">Example Data</span>}
          </div>
        </div>
        {!gone && <div className="acts">
          {tab === "overview" && !editing && <RearrangeButton onClick={() => setEditing(true)} />}
          <button className="btn" onClick={() => setContactOpen("new")}><Icon name="plus" />Add {ct.singular}</button>
          <button className="btn primary shimmer" onClick={() => setStarting(true)}><Icon name="plus" />New {eng.singular}</button>
          <ActionMenu label={`More ${co.singular} Actions`} items={[
            { label: `New ${eng.singular}`, icon: <Icon name="handshake" />, onSelect: () => setStarting(true) },
            { label: `New ${term("document").singular}`, icon: <Icon name="doc" />, onSelect: () => router.push(`/documents?new=invoice&company=${c.id}`) },
            { label: `Edit ${co.singular} Details`, icon: <Icon name="edit" />, onSelect: editCompany },
            { label: `Delete ${co.singular}`, icon: <Icon name="trash" />, danger: true, onSelect: () => setDelOpen(true) }]} />
        </div>}
      </div>
      <div className="tabs" role="tablist">
        {TABS.map(([k, l, n]) => (
          <Link key={k} href={`/companies/${c.id}?tab=${k}`} scroll={false} role="tab" aria-selected={tab === k} className={`tab ${tab === k ? "on" : ""}`}>
            {l}{n === "soon" ? <span className="soon-t">Soon</span> : k === "messages" ? (unreadMsgs > 0 && <span className="pill p-gold" aria-label={`${unreadMsgs} Unread`}>{unreadMsgs} New</span>) : n !== undefined ? <span className="cnt">{n}</span> : null}
          </Link>
        ))}
      </div>

      <CreatedBar created={created} onDismiss={() => setCreated([])} />
      {tab === "overview" && <Tiles pageKey="company-overview" tiles={tiles} editing={editing} setEditing={setEditing} />}

      {tab === "contacts" && <ContactsTable tableKey="company-contacts" contacts={contacts} allContacts={p.allContacts} roles={roles} pickCompanies={p.companies} onOpen={setContactOpen} />}

      {tab === "org" && <section className="card"><div className="c-h"><span className="dot" /><h3>Org Chart</h3><span className="meta">Built From &quot;Reports To&quot;</span></div>
        <OrgChart contacts={contacts.filter((x) => x.status !== "Former")} roles={roles} onOpen={setContactOpen} /></section>}

      {tab === "locations" && <div className="grid">
        <section className="card size-xl"><div className="c-h"><span className="dot" /><h3>{loc.plural}</h3><span className="meta">Intake</span><button className="btn sm" onClick={() => add("company_locations", `Add ${loc.singular}`, { is_primary: locations.length === 0 })}><Icon name="plus" />Add {loc.singular}</button></div>
          <DataTable tableKey="locations" rows={locations} bulk={{ table: "company_locations", noun: "location", nameOf: (l) => l.name, ctx }} onRowClick={(l) => add("company_locations", `Edit ${loc.singular}`, l as unknown as Record<string, unknown>)} empty={`No ${loc.inSentencePlural} yet.`} columns={[
            { key: "name", label: "Name", width: 2, text: (l) => l.name, render: (l) => <>{l.name} {l.is_primary && <span className="pill p-att">Primary</span>}</> },
            { key: "location_type", label: "Type", width: 1.2, text: (l) => l.location_type ?? "" },
            { key: "address", label: "Address", width: 3.4, text: (l) => [l.address1, l.address2, l.city, l.state, l.postal_code].filter(Boolean).join(", ") },
            { key: "phone", label: "Phone", width: 1.6, text: (l) => l.phone ?? "", render: (l) => <span className="mono">{l.phone}</span> },
            { key: "employee_count", label: "Staff", width: 0.9, numeric: true, text: (l) => l.employee_count?.toString() ?? "—", sortValue: (l) => l.employee_count ?? 0 },
          ]} /></section>
        <section className="card size-xl" style={{ "--c": "var(--sl-blue-soft)" } as React.CSSProperties}><div className="c-h"><span className="dot" /><h3>{dom.plural}</h3><span className="meta">Intake</span><button className="btn sm" onClick={() => add("company_domains", `Add ${dom.singular}`)}><Icon name="plus" />Add {dom.singular}</button></div>
          <DataTable tableKey="domains" rows={domains} bulk={{ table: "company_domains", noun: "domain", nameOf: (d) => d.domain, ctx }} onRowClick={(d) => add("company_domains", `Edit ${dom.singular}`, d as unknown as Record<string, unknown>)} empty={`No ${dom.inSentencePlural} yet.`} columns={[
            { key: "domain", label: dom.singular, width: 2.2, render: (d) => <span className="mono">{d.domain}</span>, text: (d) => d.domain },
            { key: "used_for", label: "Used For", width: 1.6, text: (d) => d.used_for ?? "" },
            { key: "registrar", label: "Registrar", width: 1.5, text: (d) => d.registrar ?? "" },
            { key: "dns_host", label: "DNS Host", width: 1.4, text: (d) => d.dns_host ?? "" },
            { key: "email_provider", label: "Email Provider", width: 1.7, text: (d) => d.email_provider ?? "" },
            { key: "renewal_date", label: "Renews", width: 1.4, text: (d) => fmtDate(d.renewal_date), sortValue: (d) => d.renewal_date ?? "", render: (d) => <span className="mono">{fmtDate(d.renewal_date)}</span> },
          ]} /></section>
      </div>}

      {tab === "services" && <>
        <p className="note" style={{ margin: "0 0 12px" }}>This is where the {co.inSentence}&apos;s bills, services, software and other recurring costs live. Most of it is collected during an {eng.inSentence}, and every item can be compared, totaled and flagged for savings.</p>
        <div className="grid">
          {([["Software", software, "Software Used", "Add Software"], ["Vendor / Service", vendors, `${ven.plural}, ${svc.plural}`, `Add ${ven.singular} Or Service`]] as const).map(([kind, rows, title, btn]) => (
            <section key={kind} className="card size-xl" style={{ "--c": "var(--sl-blue-soft)" } as React.CSSProperties}>
              <div className="c-h"><span className="dot" /><h3>{title}</h3><span className="meta">{money(rows.reduce((a, s) => a + Number(s.monthly_cost ?? 0), 0))}/Mo</span><button className="btn sm" onClick={() => add("company_services", btn, { kind })}><Icon name="plus" />{btn}</button></div>
              <DataTable tableKey={`services-${kind}`} rows={rows as Service[]} bulk={{ table: "company_services", noun: "service", nameOf: (s) => [s.name, s.vendor].filter(Boolean).join(" · "), ctx }} onRowClick={(s) => add("company_services", "Edit Item", s as unknown as Record<string, unknown>)} empty="Nothing collected yet." columns={[
                { key: "category", label: "Category", width: 1.7, text: (s) => s.category ?? "" },
                { key: "name", label: kind === "Software" ? "Product" : "Service", width: 2.2, text: (s) => s.name, render: (s) => <b>{s.name}</b> },
                { key: "vendor", label: ven.singular, width: 1.7, text: (s) => s.vendor ?? "" },
                ...(kind === "Software" ? [{ key: "users_count", label: "Users", width: 0.8, numeric: true, text: (s: Service) => s.users_count?.toString() ?? "—", sortValue: (s: Service) => s.users_count ?? 0 }] : [{ key: "account_ref", label: "Account", width: 1.2, text: (s: Service) => s.account_ref ?? "", render: (s: Service) => <span className="mono">{s.account_ref}</span> }]),
                { key: "monthly_cost", label: "Cost / Mo", width: 1.1, numeric: true, text: (s) => money(s.monthly_cost), sortValue: (s) => Number(s.monthly_cost ?? 0) },
                { key: "contract_end", label: "Contract Ends", width: 1.4, text: (s) => s.contract_end ?? "—", render: (s) => <span className="mono">{s.contract_end ?? "—"}</span> },
                { key: "notes", label: "Notes", width: 1.8, text: (s) => s.notes ?? "" },
              ]} />
            </section>
          ))}
        </div>
      </>}

      {tab === "engagements" && <>
        <div className="toolbar" style={{ alignItems: "center" }}>
          <p className="note grow" style={{ margin: 0 }}>Every {term("catalogService").inSentence} this {co.inSentence} has bought or is considering.</p>
          <button className="btn primary shimmer" onClick={() => (gone ? readOnly() : setStarting(true))}><Icon name="plus" />New {eng.singular}</button>
        </div>
        <DataTable tableKey="company-engagements" rows={p.engagements} bulk={{ table: "engagements", noun: "engagement", nameOf: (x) => x.name, ctx: { ...ctx, options: { engagement_type_id: p.engTypes.map((t) => ({ value: t.id, label: t.name })) } } }} onRowClick={(x) => router.push(`/engagements/${x.id}`)} empty={`No ${eng.inSentencePlural} yet.`} columns={[
          { key: "name", label: eng.singular, width: 3, render: (x) => <b className="ell">{x.name}</b>, text: (x) => x.name },
          { key: "type", label: "Type", width: 1.6, text: (x) => p.engTypes.find((t) => t.id === x.engagement_type_id)?.short_name ?? "" },
          { key: "stage", label: "Stage", width: 1.4, render: (x) => <span className={`pill ${x.stage === "Closed" ? "p-done" : "p-att"}`}>{x.stage}</span> },
          { key: "status", label: "Status", width: 1.1, render: (x) => <span className={`pill ${x.status === "Active" ? "p-info" : x.status === "Complete" ? "p-done" : "p-mute"}`}>{x.status}</span> },
          { key: "start_date", label: "Start", width: 1.3, text: (x) => fmtDate(x.start_date), sortValue: (x) => x.start_date ?? "", render: (x) => <span className="mono">{fmtDate(x.start_date)}</span> },
          { key: "target_end_date", label: "Target End", width: 1.3, text: (x) => fmtDate(x.target_end_date), sortValue: (x) => x.target_end_date ?? "", render: (x) => <span className="mono">{fmtDate(x.target_end_date)}</span> },
        ]} />
      </>}

      {tab === "billing" && p.docsRollup}

      {tab === "research" && <>
        <p className="note" style={{ margin: "0 0 12px" }}>A flexible place for anything you learn: numbers, pain points, opportunities. Each {note.short.toLowerCase()} keeps where it came from and when.</p>
        <div className="toolbar">
          <div className="field-row"><label className="fl" htmlFor="ncat">Category</label><select id="ncat" className="sel" value={noteCat} onChange={(e) => setNoteCat(e.target.value)}><option value="">All Categories</option>{(p.pickLists.note_category ?? []).map((x) => <option key={x}>{x}</option>)}</select></div>
          <button className="btn primary shimmer" onClick={() => add("research_notes", `Add ${note.singular}`, { noted_on: new Date().toISOString().slice(0, 10) })}><Icon name="plus" />Add {note.singular}</button>
        </div>
        <DataTable tableKey="notes" rows={notes.filter((n) => !noteCat || n.category === noteCat)} bulk={{ table: "research_notes", noun: "note", nameOf: (n) => [n.label, n.value].filter(Boolean).join(": "), ctx }} onRowClick={(n) => add("research_notes", `Edit ${note.short}`, n as unknown as Record<string, unknown>)} empty="No research notes yet." columns={[
          { key: "category", label: "Category", width: 1.3, text: (n) => n.category ?? "", render: (n) => n.category ? <span className="tag">{n.category}</span> : null },
          { key: "label", label: "What", width: 2.4 },
          { key: "value", label: "Value / Finding", width: 2.4, text: (n) => n.value ?? "", render: (n) => <b>{n.value}</b> },
          { key: "source", label: "Source", width: 1.8, text: (n) => n.source ?? "" },
          { key: "noted_on", label: "Date", width: 1.3, text: (n) => fmtDate(n.noted_on), sortValue: (n) => n.noted_on ?? "", render: (n) => <span className="mono">{fmtDate(n.noted_on)}</span> },
        ]} />
      </>}

      {tab === "communications" && <CommunicationsPanel emails={commEmails} domains={commDomains} directory={directory} highlightCompany onAddContact={setAddFrom}
        companyId={c.id} engagements={p.engagements} folders={p.folders.filter((f) => f.company_id === c.id)} who={`anyone at this ${co.inSentence}`} />}

      {tab === "messages" && <PortalMessages companyId={c.id} messages={p.messages} clientName={c.name} engagements={p.engagements.map((x) => ({ id: x.id, name: x.name }))} />}

      {tab === "files" && <FileBrowser folders={p.folders} files={p.files} pickLists={p.pickLists} companies={p.companies} companyId={c.id} userName={p.userName} />}

      {form && (
        <RecordForm table={form.table} title={form.title} fields={FORMS[form.table]} initial={form.initial} ctx={ctx}
          fixed={form.table === "companies" ? undefined : { company_id: c.id }} deletable={form.table !== "companies"} googleLookup={form.table === "companies"} onClose={() => setForm(null)} />
      )}
      {addFrom && !gone && (
        <ContactForm key={`add-${addFrom.email}`} contact={null} defaults={{ ...splitName(addFrom.name, addFrom.email), email: addFrom.email, company_id: c.id, status: "Active" }} roles={roles} ctx={ctx}
          allContacts={p.allContacts} onClose={() => setAddFrom(null)} onOpen={(id) => { setAddFrom(null); setContactOpen(id); }} />
      )}
      {starting && !gone && <StartEngagement company={c} companies={p.companies} contacts={p.allContacts} roles={roles} pickLists={p.pickLists} onClose={() => setStarting(false)}
        onCreated={(list) => { setStarting(false); if (list.length === 1) router.push(`/engagements/${list[0].id}`); else { setCreated(list); router.refresh(); } }} />}
      {delOpen && <DeleteConfirm table="companies" id={c.id} name={c.name} note={cascadeNote("companies", true) ?? undefined} onClose={() => setDelOpen(false)}
        onDeleted={() => { setDelOpen(false); toast(`${co.singular} Deleted`); router.push("/companies"); router.refresh(); }} />}
      {contactOpen && !gone && (
        <ContactForm key={contactOpen} contact={openContact} defaults={{ company_id: c.id, status: "Active" }} roles={roles} ctx={ctx}
          allContacts={p.allContacts} onClose={() => setContactOpen(null)} onOpen={(id) => setContactOpen(id)} />
      )}
    </>
  );
}
