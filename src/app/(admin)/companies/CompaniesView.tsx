"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { IdCard } from "@/components/ui/RecordLayout";
import { SplitList, useWide } from "@/components/ui/SplitList";
import { PageBoard, listTile, usePageBoard } from "@/components/ui/PageBoard";
import type { TileDef } from "@/components/ui/Tiles";
import Link from "next/link";
import { KpiTile } from "@/components/ui/KpiTile";
import { companyRow } from "@/lib/details";
import { DataTable, type Column } from "@/components/ui/DataTable";
import type { BulkOptions } from "@/components/ui/Bulk";
import { CardGrid, CardViewControls, useCardView } from "@/components/ui/CardGrid";
import { DeleteConfirm } from "@/components/ui/DeleteConfirm";
import { CompanyCardBody } from "@/components/crm/CrmCards";
import { RecordForm } from "@/components/ui/RecordForm";
import { Icon } from "@/components/ui/Icon";
import { CompanyLogo } from "@/components/crm/CompanyLogo";
import { FORMS, STATUSES, STATUS_PILL, INTAKE_FIELDS } from "@/lib/forms";
import { isWebsiteLead } from "@/lib/types";
import { WebsiteLeadPill } from "@/components/crm/WebsiteLeadPill";
import { term } from "@/lib/terms";
import { useToast } from "@/components/ui/Toast";
import { DeletedPill } from "@/components/crm/CompanyName";
import { isDeleted, liveCompanies } from "@/lib/companies";
import { restoreCompanies } from "@/lib/deleteActions";
import { cascadeNote, countOf } from "@/lib/bulk";
import type { Company, Contact, Role, PickLists } from "@/lib/types";
import { useStudio } from "@/lib/useStudio";
import { Ring, StageBlade, StagePill } from "@/components/studio/Studio";
import { Connected, NextStep, StudioRows, Trio, companyStats, kMoney, type StudioData } from "@/components/studio/StudioList";
import { money } from "@/lib/types";
import { fullName, fmtDate } from "@/lib/types";

export const intakePct = (c: Company) => {
  const filled = INTAKE_FIELDS.filter((k) => { const v = (c as Record<string, unknown>)[k]; return Array.isArray(v) ? v.length > 0 : v != null && v !== ""; }).length;
  return Math.round((filled / INTAKE_FIELDS.length) * 100);
};

export function CompaniesView({ companies, contacts, roles, pickLists, logos, places = {}, openNew = false, initialView = "all", studio: sd }: { companies: Company[]; contacts: Contact[]; roles: Role[]; pickLists: PickLists; logos: Record<string, string>;
  /** "City, ST" per company (primary location), shown on cards. */
  places?: Record<string, string>; openNew?: boolean; initialView?: "all" | "clients" | "leads" | "web" | "deleted";
  /** Engagements, money and findings for the iPad Studio card list (DESIGN.md section 11). */
  studio?: StudioData }) {
  const [q, setQ] = useState(""); const [status, setStatus] = useState(""); const [industry, setIndustry] = useState("");
  const [view, setView] = useState<"all" | "clients" | "leads" | "web" | "deleted">(initialView);
  const [adding, setAdding] = useState(openNew);
  const [editing, setEditing] = useState<Company | null>(null);
  const [deleting, setDeleting] = useState<Company | null>(null);
  const [prefs, setPrefs] = useCardView("companies");
  const router = useRouter();
  const board = usePageBoard();
  const co = term("company");
  const poc = roles.find((r) => r.name === "Primary POC");
  const pocOf = (c: Company) => contacts.find((x) => x.company_id === c.id && poc && x.role_ids.includes(poc.id));
  const toast = useToast();
  // Deleted companies (soft delete) only show in the Deleted view; counts and KPIs skip them.
  const live = useMemo(() => liveCompanies(companies), [companies]);
  const VIEWS: { k: typeof view; label: string; test: (c: Company) => boolean }[] = [
    { k: "all", label: "All", test: (c) => !isDeleted(c) },
    { k: "clients", label: "Clients", test: (c) => !isDeleted(c) && c.status === "Client" },
    { k: "leads", label: "Leads", test: (c) => !isDeleted(c) && ["Lead", "Prospect"].includes(c.status) },
    { k: "web", label: "Website Leads", test: (c) => !isDeleted(c) && isWebsiteLead(c) },
    { k: "deleted", label: "Deleted", test: isDeleted },
  ];
  const deletedView = view === "deleted";
  async function restore(list: Company[], clear: () => void) {
    const r = await restoreCompanies(list.map((c) => c.id));
    if (!r.ok) return toast(r.error, true);
    toast(r.message); clear(); router.refresh();
  }
  const inView = VIEWS.find((x) => x.k === view)!.test;
  const rows = useMemo(() => companies.filter((c) => inView(c) &&
    (!status || c.status === status) && (!industry || c.industry === industry) &&
    (!q || [c.name, c.legal_name, c.dba, c.website, c.industry, ...c.aliases, ...c.tags].join(" ").toLowerCase().includes(q.toLowerCase())),
  ), [companies, q, status, industry, view]); // eslint-disable-line react-hooks/exhaustive-deps
  const contactCount = useMemo(() => {
    const m: Record<string, number> = {};
    contacts.forEach((x) => { if (x.company_id) m[x.company_id] = (m[x.company_id] ?? 0) + 1; });
    return m;
  }, [contacts]);
  const bulk: BulkOptions<Company> = deletedView
    ? { table: "companies", noun: "company", nameOf: (c) => c.name, noEdit: true, noDelete: true,
        actions: (h) => [{ label: `Restore ${countOf(h.rows.length, "company")}`, icon: <Icon name="refresh" />, onSelect: () => restore(h.rows, h.clear) }] }
    : { table: "companies", noun: "company", nameOf: (c) => c.name, ctx: { pickLists } };
  const empty = deletedView ? `No deleted ${co.inSentencePlural}.` : companies.length ? `No ${co.inSentencePlural} match these filters.` : `No ${co.inSentencePlural} yet. Use New ${co.singular} to add your first one.`;
  const columns: Column<Company>[] = [
    { key: "name", label: co.singular, width: 3, text: (c) => c.name, render: (c) => <div className="cellrow"><CompanyLogo company={c} url={logos[c.id]} /><div style={{ minWidth: 0 }}><div className="cellrow" style={{ gap: 6 }}><span className="ell" style={{ fontWeight: 600 }}>{c.name}</span>{isWebsiteLead(c) && <WebsiteLeadPill />}{isDeleted(c) && <DeletedPill />}</div>{c.dba && <div className="ell note">DBA {c.dba}</div>}</div></div> },
    { key: "status", label: "Status", width: 1.3, render: (c) => <span className={`pill ${STATUS_PILL[c.status]}`}>{c.status}</span> },
    { key: "industry", label: "Industry", width: 2, text: (c) => c.industry ?? "" },
    { key: "poc", label: "Primary POC", width: 1.7, text: (c) => { const p = pocOf(c); return p ? fullName(p) : "None"; }, render: (c) => { const p = pocOf(c); return p ? fullName(p) : <span className="pill p-att">Needs A POC</span>; } },
    { key: "intake", label: "Intake", width: 1.1, numeric: true, text: (c) => `${intakePct(c)}%`, sortValue: (c) => intakePct(c), render: (c) => <span className={`pill ${intakePct(c) === 100 ? "p-done" : "p-att"}`}>{intakePct(c)}%</span> },
  ];
  /** Cards view and Export keep every column, including the ones the list leaves to the preview pane. */
  const allColumns: Column<Company>[] = [...columns,
    { key: "employee_count", label: "Employees", width: 1.1, numeric: true, text: (c) => c.employee_count?.toString() ?? "—", sortValue: (c) => c.employee_count ?? -1 },
    { key: "updated_at", label: "Last Updated", width: 1.5, text: (c) => fmtDate(c.updated_at), sortValue: (c) => c.updated_at, render: (c) => <span className="mono">{fmtDate(c.updated_at)}</span> }];
  // Cards: A–Z by name; grouped by status (in the status order used everywhere) when Group By is on.
  const cards = prefs.mode === "cards";
  const cardRows = useMemo(() => {
    const s = [...rows].sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
    if (!prefs.group) return s;
    const rank = (c: Company) => { const i = (STATUSES as readonly string[]).indexOf(c.status); return i < 0 ? STATUSES.length : i; };
    return s.sort((a, b) => rank(a) - rank(b) || a.status.localeCompare(b.status));
  }, [rows, prefs.group]);
  const monthAgo = Date.now() - 30 * 864e5;
  const newThisMonth = live.filter((c) => new Date(c.created_at).getTime() > monthAgo).length;

  // List + preview (Forge CRM mockup): on wide screens a row shows in the preview pane; elsewhere it opens the page.
  const wide = useWide();
  const studioOn = useStudio() && !!sd;
  const [sel, setSel] = useState<string | null>(null);
  const picked = rows.find((c) => c.id === sel) ?? (wide ? [...rows].sort((a, b) => a.name.localeCompare(b.name))[0] : undefined);
  const keyTiles: TileDef[] = [
    { id: "total", title: `Total ${co.plural}`, bare: true, w: 6, body: <KpiTile title={`Total ${co.plural}`} value={live.length} delta={newThisMonth ? `▲ ${newThisMonth} This Month` : undefined} back={`Every ${co.inSentence} in the CRM, leads to former clients.`}
      details={() => ({ rows: [...live].sort((a, b) => a.name.localeCompare(b.name)).map((c) => ({ ...companyRow(c), pill: new Date(c.created_at).getTime() > monthAgo ? { text: "New", tone: "lime" as const } : companyRow(c).pill })), groups: [...STATUSES] })} /> },
    { id: "clients", title: "Active Clients", bare: true, w: 6, body: <KpiTile title="Active Clients" value={live.filter((c) => c.status === "Client").length} color="var(--sl-lime)" back={`${co.plural} with a signed ${term("engagement").inSentence} right now.`}
      details={() => ({ rows: [...live].sort((a, b) => a.name.localeCompare(b.name)).filter((c) => c.status === "Client").map((c) => companyRow(c)), empty: "No active clients yet." })} /> },
    { id: "prospects", title: "Open Prospects", bare: true, w: 6, body: <KpiTile title="Open Prospects" value={live.filter((c) => ["Lead", "Prospect"].includes(c.status)).length} color="var(--sl-blue-soft)" back="Leads and prospects not closed or ruled out."
      details={() => ({ rows: [...live].sort((a, b) => a.name.localeCompare(b.name)).filter((c) => ["Lead", "Prospect"].includes(c.status)).map((c) => companyRow(c)), groups: ["Lead", "Prospect"], empty: "No open prospects." })} /> },
    { id: "intake", title: "Intake Complete", bare: true, w: 6, body: <KpiTile title="Intake Complete" value={`${live.filter((c) => intakePct(c) === 100).length} Of ${live.length}`} back={`${co.plural} with every standard intake field filled in.`}
      details={() => ({ description: `Tap one to finish its intake.`, rows: [...live].sort((a, b) => intakePct(a) - intakePct(b) || a.name.localeCompare(b.name)).map((c) => { const p = intakePct(c); return { ...companyRow(c, `${p}% of intake filled in`), value: `${p}%`, valueColor: p === 100 ? "var(--sl-lime)" : undefined, pill: undefined, progress: p, group: p === 100 ? "Complete" : "Missing Info" }; }), groups: ["Missing Info", "Complete"] })} /> },
    { id: "web", title: "Website Leads", bare: true, w: 6, startHidden: true, body: <KpiTile title="Website Leads" value={live.filter(isWebsiteLead).length} color="var(--sl-yellow-ink)" back="Leads that came in from the website form."
      details={() => ({ rows: live.filter(isWebsiteLead).map((c) => companyRow(c)), empty: "None yet." })} /> },
  ];

  // Supporting tiles: newest records and the ones missing a main point of contact.
  const recentlyAdded = [...live].sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((c) => ({ ...companyRow(c), value: fmtDate(c.created_at), pill: undefined, href: `/companies/${c.id}` }));
  const needsPoc = live.filter((c) => ["Client", "Prospect", "Lead"].includes(c.status) && !pocOf(c)).sort((a, b) => a.name.localeCompare(b.name))
    .map((c) => ({ ...companyRow(c), href: `/companies/${c.id}` }));
  const listBody = <>
      <div className="tabs" role="tablist" aria-label={`${co.plural} View`}>
        {VIEWS.map((x) => <button key={x.k} role="tab" aria-selected={view === x.k} className={`tab ${view === x.k ? "on" : ""}`} onClick={() => setView(x.k)}>
          {x.k === "web" && <Icon name="star" />}{x.k === "deleted" && <Icon name="trash" />}{x.label} <span className="cnt">{companies.filter(x.test).length}</span></button>)}
      </div>
      <div className="toolbar">
        <div className="grow field-row"><label className="fl" htmlFor="coq">Search {co.plural}</label><input id="coq" className="inp" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, DBA, other names, domain, industry or tag" /></div>
        <div className="field-row"><label className="fl" htmlFor="cos">Status</label><select id="cos" className="sel" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All Statuses</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></div>
        <div className="field-row"><label className="fl" htmlFor="coi">Industry</label><select id="coi" className="sel" value={industry} onChange={(e) => setIndustry(e.target.value)}><option value="">All Industries</option>{[...new Set(companies.map((c) => c.industry).filter(Boolean))].map((s) => <option key={s!}>{s}</option>)}</select></div>
        <CardViewControls id="companies" prefs={prefs} set={setPrefs} groupLabel="Status" />
      </div>
      {!cards && studioOn && sd && <SplitList id="companies" list={<StudioRows label={co.plural} rows={[...rows].sort((a, b) => a.name.localeCompare(b.name))} picked={wide ? picked?.id : undefined} empty={empty}
          onPick={(c) => (wide ? setSel(c.id) : router.push(`/companies/${c.id}`))}
          row={(c) => { const st = companyStats(c.id, sd); return { lead: <CompanyLogo company={c} url={logos[c.id]} big />, title: c.name,
            sub: [c.industry, places[c.id]].filter(Boolean).join(" · ") || c.status, pill: st.main && st.main.status === "Active" ? <StagePill stage={st.main.stage} /> : <span className={`pill ${STATUS_PILL[c.status]}`}>{c.status}</span>,
            num: st.savings ? kMoney(st.savings) : "—", numSub: "Found / Yr" }; }} />}
        preview={wide && picked ? <StudioCompanyPreview c={picked} logo={logos[picked.id]} poc={pocOf(picked)} contacts={contactCount[picked.id] ?? 0} intake={intakePct(picked)} place={places[picked.id]} sd={sd}
          onEdit={() => setEditing(picked)} /> : null} />}
      {!cards && !studioOn && <SplitList id="companies" list={<DataTable tableKey="companies-list" rows={rows} onRowClick={(c) => (wide ? setSel(c.id) : router.push(`/companies/${c.id}`))} rowHref={(c) => (wide ? null : `/companies/${c.id}`)} bulk={bulk} empty={empty} columns={columns}
          rowClass={(c) => (wide && picked?.id === c.id ? "pv-cur" : "")} />}
        preview={wide && picked ? <CompanyPreview c={picked} logo={logos[picked.id]} poc={pocOf(picked)} contacts={contactCount[picked.id] ?? 0} intake={intakePct(picked)} place={places[picked.id]}
          onEdit={() => setEditing(picked)} onRestore={() => restore([picked], () => {})} /> : null} />}
      {cards && (
        <CardGrid viewKey="companies" rows={cardRows} size={prefs.size} groupOf={prefs.group ? (c) => c.status : undefined}
          onOpen={(c) => router.push(`/companies/${c.id}`)} nameOf={(c) => c.name} bulk={bulk} empty={empty}
          exportCols={allColumns.map((c) => ({ label: c.label, text: c.text ?? ((r: Company) => String((r as Record<string, unknown>)[c.key] ?? "")) }))}
          card={(c, size) => <CompanyCardBody c={c} size={size} logoUrl={logos[c.id]} poc={pocOf(c)} contactCount={contactCount[c.id] ?? 0} intake={intakePct(c)} place={places[c.id]} />}
          menu={(c) => isDeleted(c)
            ? [{ label: `Restore ${co.singular}`, icon: <Icon name="refresh" />, onSelect: () => restore([c], () => {}) }]
            : [
              { label: `Edit ${co.singular}`, icon: <Icon name="edit" />, onSelect: () => setEditing(c) },
              { label: `New ${term("engagement").singular}`, icon: <Icon name="plus" />, onSelect: () => router.push(`/engagements?new=1&company=${c.id}`) },
              { label: `Delete ${co.singular}`, icon: <Icon name="trash" />, danger: true, onSelect: () => setDeleting(c) },
            ]} />
      )}
  </>;
  const tiles: TileDef[] = [
    ...keyTiles,
    { id: "list", title: `All ${co.plural}`, meta: `${rows.length} Shown`, w: 24, body: listBody },
    listTile({ id: "recent", title: "Recently Added", w: 12, color: "var(--sl-blue-soft)", empty: `No ${co.inSentencePlural} yet.`, rows: recentlyAdded }),
    listTile({ id: "nopoc", title: "Needs A POC", w: 12, color: "var(--sl-amber)", empty: "Every one has a POC.", rows: needsPoc }),
  ];

  return (
    <>
      <PageHeader eyebrow={`${live.length} ${live.length === 1 ? co.singular : co.plural} · ${live.filter((c) => c.status === "Client").length} Clients`} title={co.plural}
        actions={<><button className="btn primary shimmer" onClick={() => setAdding(true)}><Icon name="plus" />New {co.singular}</button>{board.button}</>} />
      <PageBoard pageKey="companies" board={board} tiles={tiles} />
      {adding && (
        <RecordForm table="companies" title={`New ${co.singular}`} fields={FORMS.companies.filter((f) => ["name", "website", "status", "lead_source", "industry", "main_phone", "description"].includes(f.name))}
          initial={{ status: "Lead" }} ctx={{ pickLists }} onClose={() => setAdding(false)} googleLookup
          afterSave={(id) => router.push(`/companies/${id}`)} />
      )}
      {editing && (
        <RecordForm table="companies" title={`Edit ${co.singular}`} fields={FORMS.companies} initial={editing as unknown as Record<string, unknown> & { id: string }}
          ctx={{ pickLists }} googleLookup onClose={() => setEditing(null)} />
      )}
      {deleting && (
        <DeleteConfirm table="companies" id={deleting.id} name={deleting.name} note={cascadeNote("companies", true) ?? undefined} onClose={() => setDeleting(null)}
          onDeleted={() => { setDeleting(null); toast(`${co.singular} Deleted`); router.refresh(); }} />
      )}
    </>
  );
}

/** The preview pane beside the Companies list (wide screens). */
function CompanyPreview({ c, logo, poc, contacts, intake, place, onEdit, onRestore }: { c: Company; logo?: string; poc?: Contact; contacts: number; intake: number; place?: string; onEdit: () => void; onRestore: () => void }) {
  const co = term("company"), eng = term("engagement"), ct = term("contact");
  const gone = isDeleted(c);
  const site = c.website ? (/^https?:/i.test(c.website) ? c.website : `https://${c.website}`) : undefined;
  return (
    <IdCard preview avatar={<CompanyLogo company={c} url={logo} big />} name={<>{c.name}{gone && <> <DeletedPill /></>}</>}
      sub={[c.dba ? `DBA ${c.dba}` : null, c.industry].filter(Boolean).join(" · ") || undefined}
      pills={<><span className={`pill ${STATUS_PILL[c.status]}`}>{c.status}</span>{isWebsiteLead(c) && <WebsiteLeadPill />}{place && <span className="pill p-mute">{place}</span>}</>}
      actions={gone ? [{ icon: "refresh", label: "Restore", onClick: onRestore }] : [
        { icon: "phone", label: "Call", href: c.main_phone ? `tel:${c.main_phone}` : undefined },
        { icon: "globe", label: "Website", href: site },
        { icon: "plus", label: eng.short || eng.singular, href: `/engagements?new=1&company=${c.id}` },
        { icon: "edit", label: "Edit", onClick: onEdit },
      ]}
      score={{ value: intake, label: "Intake", sub: intake === 100 ? "Complete" : "Missing Info", color: intake === 100 ? "var(--sl-lime)" : "var(--sl-yellow)" }}
      facts={[
        { icon: "user", label: "Primary POC", value: poc ? fullName(poc) : "None", href: poc ? `/contacts/${poc.id}` : undefined },
        { icon: "phone", label: "Main Phone", value: c.main_phone, mono: true },
        { icon: "globe", label: "Website", value: c.website, href: site },
        { icon: "users", label: ct.plural, value: String(contacts) },
        { icon: "building", label: "Employees", value: c.employee_count != null ? String(c.employee_count) : null },
        { icon: "calendar", label: "Last Updated", value: fmtDate(c.updated_at) },
      ]}
      foot={<Link className="btn primary" href={`/companies/${c.id}`}>Open {co.singular}</Link>} />
  );
}

/** iPad Studio preview beside the card list (design/mockups/ipad/Companies.dc.html). */
function StudioCompanyPreview({ c, logo, poc, contacts, intake, place, sd, onEdit }: { c: Company; logo?: string; poc?: Contact; contacts: number; intake: number; place?: string; sd: StudioData; onEdit: () => void }) {
  const co = term("company"), eng = term("engagement"), ct = term("contact"), fnd = term("finding"), inv = term("invoice");
  const st = companyStats(c.id, sd), m = st.main;
  const live = m && m.status === "Active";
  const next = m?.client_next;
  return (
    <section className="card spv" aria-label={`${co.singular} Preview`}>
      <div className="top">
        <CompanyLogo company={c} url={logo} big />
        <div className="grow">
          <div className="st-eb">{[co.singular, c.industry, place].filter(Boolean).join(" · ")}</div>
          <div className="nm">{c.name}</div>
          <div className="pills"><span className={`pill ${STATUS_PILL[c.status]}`}>{c.status}</span>{live && m.stage !== c.status && <StagePill stage={m.stage} />}{isWebsiteLead(c) && <WebsiteLeadPill />}</div>
        </div>
        <Ring value={intake} size={64} color={intake === 100 ? "var(--sl-lime)" : "var(--sl-yellow)"} label={`${intake}%`} sub="Intake" title={`Intake ${intake}% collected`} />
      </div>
      {m && <div><div className="st-eb" style={{ marginBottom: 6 }}>{m.name}</div><StageBlade stage={m.stage} labels="current" /></div>}
      <Trio items={[{ label: "Found / Yr", value: st.savings ? kMoney(st.savings) : "—", color: "var(--sl-lime)" }, { label: "Billed", value: money(st.billed) }, { label: "Paid", value: money(st.paid), color: st.owed ? undefined : "var(--sl-lime)" }]} />
      <Connected links={[
        { icon: "users", label: ct.plural, n: contacts, href: `/companies/${c.id}?tab=contacts` },
        { icon: "list", label: eng.plural, n: st.engagements.length, href: `/companies/${c.id}?tab=engagements` },
        { icon: "star", label: fnd.plural, n: st.findings, href: m ? `/engagements/${m.id}?tab=findings` : `/companies/${c.id}?tab=engagements` },
        { icon: "money", label: inv.plural, n: st.invoices, href: `/companies/${c.id}?tab=billing` },
      ]} />
      {next ? <NextStep text={next} href={m ? `/engagements/${m.id}` : undefined} />
        : !poc ? <NextStep text={`Pick A Primary ${ct.singular}`} href={`/companies/${c.id}?tab=contacts`} />
        : intake < 100 ? <NextStep text="Finish Intake" when={`${intake}%`} href={`/companies/${c.id}?tab=profile`} /> : null}
      <div className="acts">
        <Link className="btn primary" href={`/companies/${c.id}`}>Open {co.singular}</Link>
        {c.main_phone && <a className="btn icon" href={`tel:${c.main_phone}`} aria-label="Call" title="Call"><Icon name="phone" /></a>}
        {poc?.email && <a className="btn icon" href={`mailto:${poc.email}`} aria-label={`Email ${fullName(poc)}`} title={`Email ${fullName(poc)}`}><Icon name="mail" /></a>}
        <button className="btn icon" onClick={onEdit} aria-label={`Edit ${co.singular}`} title={`Edit ${co.singular}`}><Icon name="edit" /></button>
      </div>
    </section>
  );
}
