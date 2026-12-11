"use client";
import { DeletedPill } from "@/components/crm/CompanyName";
import { RearrangeButton } from "@/components/ui/Tiles";
import { isDeleted } from "@/lib/companies";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { IdCard, KeyNumbers, RecordLayout } from "@/components/ui/RecordLayout";
import { KpiTile } from "@/components/ui/KpiTile";
import type { TileDef } from "@/components/ui/Tiles";
import { RailMap } from "@/components/crm/RailMap";
import { addressLine } from "@/lib/maps";
import { contactRow } from "@/lib/details";
import { Tiles } from "@/components/ui/Tiles";
import { Icon } from "@/components/ui/Icon";
import { ContactForm, RoleChip } from "@/components/crm/ContactForm";
import { CompanyLogo } from "@/components/crm/CompanyLogo";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { PortalAccessTile, usePortalAccess } from "@/components/portal-admin/PortalAccess";
import { CommunicationsPanel, type CommsEngagement } from "@/components/crm/CommunicationsPanel";
import { STATUS_PILL } from "@/lib/forms";
import { toDirectory } from "@/lib/commsMatch";
import { term, pluralOf } from "@/lib/terms";
import type { Company, CompanyLite, Contact, Folder, Location, PickLists, Role } from "@/lib/types";
import { fullName, initials, fmtDate } from "@/lib/types";
import type { CrmData } from "@/lib/crmData";
import { useStudio } from "@/lib/useStudio";
import { ConnectsHub, Ring, Story, type StoryItem } from "@/components/studio/Studio";
import type { ActItem, ActSource } from "@/lib/engagementV2";
import { contactTouches, relationshipStrength, type Touch } from "@/lib/relationship";
import { nextActions } from "@/lib/nextActions";
import { ActivityFeed, KvList, NextBestActions, StrengthCard, TasksCard, isClientTask, strengthDetails } from "@/components/crm/CrmBlocks";

const EMPTY_CRM: CrmData = { sources: { comms: [], meetings: [], messages: [], notes: [], uploads: [] }, tasks: [], docs: [], history: [], savings: [], findings: [], actionStates: [] };
const TOUCH_SRC: Record<Touch["kind"], ActSource> = { email: "comm", meeting: "meeting", call: "note", note: "note", message: "message", upload: "uploads", doc: "doc" };
const TOUCH_LABEL: Record<Touch["kind"], string> = { email: "Email", meeting: "Meeting", call: "Call", note: "Note", message: "Portal Message", upload: "Upload", doc: "Document" };

export function ContactView({ contact: c, allContacts, roles, pickLists, companies, company, logoUrl, tab: tabParam = "overview", engagements = [], folders = [], location = null, crm: crmIn = null, today = new Date().toISOString().slice(0, 10) }: {
  contact: Contact; allContacts: Contact[]; roles: Role[]; pickLists: PickLists; companies: CompanyLite[]; company: Company | null; logoUrl?: string;
  tab?: string; engagements?: CommsEngagement[]; folders?: Folder[];
  /** The company's primary location (map in the left rail). */
  location?: Location | null;
  /** Touches, tasks and saved Not Now states for the person's company (null when not linked). */
  crm?: CrmData | null; today?: string;
}) {
  const crm = crmIn ?? EMPTY_CRM;
  const [taskWho, setTaskWho] = useState<"us" | "them">("them");
  const [editing, setEditing] = useState(false);
  const [edit, setEdit] = useState(false);
  const [newFor, setNewFor] = useState<Partial<Contact> | null>(null);
  const router = useRouter();
  const ct = term("contact"), co = term("company"), roleWord = term("role").short;
  const TABS: [string, string][] = [["overview", "Overview"], ["details", "Details"], ["communications", `Recent ${term("communication").plural}`]];
  const tab = TABS.some((t) => t[0] === tabParam) ? tabParam : "overview";
  const byId = Object.fromEntries(allContacts.map((x) => [x.id, x]));
  const directory = useMemo(() => toDirectory(allContacts), [allContacts]);
  const myRoles = c.role_ids.map((r) => roles.find((x) => x.id === r)).filter(Boolean).sort((a, b) => a!.sort_order - b!.sort_order) as Role[];
  const boss = c.reports_to_id ? byId[c.reports_to_id] : undefined;
  const directs = allContacts.filter((x) => x.reports_to_id === c.id);
  const coworkers = c.company_id ? allContacts.filter((x) => x.company_id === c.company_id && x.id !== c.id && x.id !== boss?.id && !directs.includes(x)) : [];
  const chain: Contact[] = []; { let b = boss; const seen = new Set<string>(); while (b && !seen.has(b.id)) { chain.unshift(b); seen.add(b.id); b = b.reports_to_id ? byId[b.reports_to_id] : undefined; } }

  const person = (x: Contact, sub?: string) => (
    <Link key={x.id} href={`/contacts/${x.id}`} className="li" style={{ textDecoration: "none" }}>
      <span className="avatar">{initials(x)}</span>
      <div className="grow"><div className="t ell">{fullName(x)}</div><div className="s ell">{sub ?? x.job_title ?? "No Title Yet"}</div></div>
    </Link>
  );
  // Only fields with data are shown.
  const field = (k: string, v: React.ReactNode) => v ? (
    <div className="field" key={k}><div className="k">{k}</div><div className="v" title={typeof v === "string" ? v : undefined}>{v}</div></div>
  ) : null;
  const who = { id: c.id, name: fullName(c), email: c.email, company_id: c.company_id, portal_access: c.portal_access };
  const portal = usePortalAccess(who, !!company?.is_example);
  const anyInfo = [c.email, c.phone_mobile, c.phone_office, c.preferred_contact_method, c.department, c.linkedin_url].some(Boolean);

  const tiles = [
    { id: "info", title: "Contact Info", w: 12, action: <button className="kebab" onClick={() => setEdit(true)} title="Edit" aria-label={`Edit ${ct.singular}`}><Icon name="edit" /></button>,
      body: !anyInfo ? <p className="note">No contact info yet. Use Edit {ct.singular} to add it.</p> : <div className="fields">
        {field("Email", c.email ? <span className="mono" style={{ fontSize: 13 }}>{c.email}</span> : null)}
        {field("Mobile Phone", c.phone_mobile)}{field("Office Phone", c.phone_office)}
        {field("Preferred Contact Method", c.preferred_contact_method)}{field("Department", c.department)}
        {field("LinkedIn", c.linkedin_url ? <a href={c.linkedin_url} target="_blank" rel="noreferrer" style={{ color: "var(--sl-yellow-ink)" }}>View Profile</a> : null)}
      </div> },
    { id: "roles", title: pluralOf(roleWord), w: 12, color: "var(--sl-blue-soft)",
      body: myRoles.length ? <div className="list">{myRoles.map((r) => (
        <div key={r.id} className="li"><div className="grow"><RoleChip role={r} /><div className="s" style={{ marginTop: 4, whiteSpace: "normal" }}>{r.description}</div></div></div>
      ))}</div> : <p className="note">No {pluralOf(roleWord).toLowerCase()} yet. Use Edit {ct.singular} to add them.</p> },
    { id: "reporting", title: "Reporting", w: 12, color: "var(--sl-yellow)", action: <button className="kebab" onClick={() => setNewFor({ company_id: c.company_id, reports_to_id: c.id, status: "Active" })} title="Add A Direct Report" aria-label="Add A Direct Report"><Icon name="plus" /></button>,
      body: <div className="list" style={{ gap: 14 }}>
        <div><div className="fl">Reports To</div>{boss ? person(boss) : <p className="note" style={{ margin: 0 }}>Nobody. This person is at the top of the org chart.</p>}</div>
        <div><div className="fl">Direct Reports ({directs.length})</div>{directs.length ? <div className="list">{directs.map((d) => person(d))}</div> : <p className="note" style={{ margin: 0 }}>No direct reports yet.</p>}</div>
        {chain.length > 1 && <div><div className="fl">Chain Of Command</div><div className="chips">{chain.map((x, i) => <span key={x.id} className="chip">{i > 0 && "→ "}{fullName(x)}</span>)}<span className="chip r-key">→ {fullName(c)}</span></div></div>}
      </div> },
    { id: "company", title: co.singular, w: 12, color: "var(--sl-blue-soft)",
      body: company ? <div className="list">
        <Link href={`/companies/${company.id}`} className="li" style={{ textDecoration: "none" }}>
          <CompanyLogo company={company} url={logoUrl} /><div className="grow"><div className="t co-deleted"><span className="ell">{company.name}</span>{isDeleted(company) && <DeletedPill />}</div><div className="s ell">{[company.industry, company.website].filter(Boolean).join(" · ")}</div></div>
          <span className={`pill ${STATUS_PILL[company.status]}`}>{company.status}</span>
        </Link>
        <Link href={`/companies/${company.id}?tab=org`} className="btn sm" style={{ alignSelf: "flex-start" }}>View Org Chart</Link>
      </div> : <p className="note">Not linked to a {co.inSentence}. Use Edit {ct.singular} to link one.</p> },
    { id: "portal", title: "Client Portal", w: 8, color: "var(--sl-lime)",
      body: <><PortalAccessTile c={who} isExample={!!company?.is_example} />{c.portal_role && <div className="fields" style={{ marginTop: 10 }}>{field(`Portal ${roleWord}`, c.portal_role)}</div>}</> },
    { id: "coworkers", title: `Others At This ${co.singular}`, w: 8, color: "var(--sl-blue-soft)", action: c.company_id ? <button className="kebab" onClick={() => setNewFor({ company_id: c.company_id, status: "Active" })} title={`Add Someone At This ${co.singular}`} aria-label={`Add Someone At This ${co.singular}`}><Icon name="plus" /></button> : undefined,
      body: coworkers.length ? <div className="list">{coworkers.map((x) => person(x))}</div> : <p className="note">No one else yet.</p> },
    { id: "notes", title: "Notes", w: 8,
      body: c.notes ? <p style={{ margin: 0, whiteSpace: "pre-wrap", lineHeight: 1.5 }}>{c.notes}</p> : <p className="note">No notes yet. Call logs and {term("meeting").inSentence} history will also show here later.</p> },
  ];

  const eng = term("engagement");
  const phone = c.phone_mobile || c.phone_office;
  const address = location ? addressLine([location.address1, location.address2, location.city, location.state, location.postal_code]) : "";
  const keyTiles: TileDef[] = [
    { id: "engs", title: eng.plural, bare: true, w: 6, body: <KpiTile title={eng.plural} value={engagements.length} sub={engagements[0]?.stage} back={`${eng.plural} at ${company ? company.name : `this person's ${co.inSentence}`}.`}
      details={() => ({ rows: engagements.map((x) => ({ id: x.id, title: x.name, sub: company?.name, pill: { text: x.stage ?? "", tone: x.stage === "Closed" ? "lime" as const : "gold" as const }, href: `/engagements/${x.id}`, group: x.stage ?? undefined })), empty: `No ${eng.inSentencePlural} yet.` })} /> },
    { id: "directs", title: "Direct Reports", bare: true, w: 6, body: <KpiTile title="Direct Reports" value={directs.length} color="var(--sl-blue-soft)" back={`People who report to ${c.first_name}.`}
      details={() => ({ rows: directs.map((x) => contactRow(x)), empty: "No direct reports yet." })} /> },
    { id: "others", title: `At This ${co.singular}`, bare: true, w: 6, body: <KpiTile title={`At This ${co.singular}`} value={coworkers.length + directs.length + (boss ? 1 : 0)} color="var(--sl-blue-soft)" back={`Other people at ${company?.name ?? `this ${co.inSentence}`}.`}
      details={() => ({ rows: allContacts.filter((x) => c.company_id && x.company_id === c.company_id && x.id !== c.id).map((x) => contactRow(x)), groups: ["Active", "Former"], empty: "No one else yet." })} /> },
    { id: "portal", title: "Client Portal", bare: true, w: 6, body: <KpiTile title="Client Portal" value={c.portal_access ? "On" : "Off"} color={c.portal_access ? "var(--sl-lime)" : "var(--sl-faint)"} sub={c.portal_role ?? undefined} back={c.portal_access ? `${c.first_name} can sign in to the Client Portal.` : `${c.first_name} can't sign in to the Client Portal yet.`} /> },
  ];
  /* ---------- CRM: relationship strength, next best actions, activity ---------- */
  const touches = useMemo(() => contactTouches(c, crm.sources), [c, crm.sources]);
  const clientTasks = crm.tasks.filter((t) => t.status !== "Done" && isClientTask(t));
  const s = useMemo(() => relationshipStrength(touches, today, clientTasks.length), [touches, today, clientTasks.length]);
  const actions = useMemo(() => nextActions({
    today,
    people: c.status === "Former" ? [] : [{ id: c.id, name: fullName(c), first: c.first_name, email: c.email, lastDays: s.lastDays, key: true }],
    tasks: crm.tasks.filter((t) => t.status !== "Done" && isClientTask(t)), clientEmail: c.email, clientFirst: c.first_name,
    words: { invoice: term("invoice").singular, proposal: term("proposal").singular },
  }), [c, s.lastDays, today, crm.tasks]);
  const feed: ActItem[] = [...touches].sort((a, b) => b.at.localeCompare(a.at)).map((t, i) => ({ key: `${t.kind}-${t.at}-${i}`, kind: "note" as ActItem["kind"], source: TOUCH_SRC[t.kind], refId: String(i), at: t.at, title: t.title || TOUCH_LABEL[t.kind], sub: TOUCH_LABEL[t.kind], upcoming: false }));
  const primaryRole = myRoles[0]?.name;
  const studioOn = useStudio();
  const crmTiles: TileDef[] = [
    { id: "nba", title: "Next Best Actions", meta: `For ${c.first_name}`, w: 24, color: "var(--sl-yellow)",
      body: <NextBestActions actions={actions} saved={crm.actionStates} today={today} /> },
    { id: "strength", title: "Relationship", w: 12, color: s.color, body: <StrengthCard name={fullName(c)} s={s} touches={touches} /> },
    { id: "about", title: `About ${c.first_name}`, w: 12, color: "var(--sl-blue-soft)",
      action: <button className="kebab" onClick={() => setEdit(true)} title="Edit" aria-label={`Edit ${ct.singular}`}><Icon name="edit" /></button>,
      body: <KvList rows={[
        { k: "Email", v: c.email ? <a href={`mailto:${c.email}`}>{c.email}</a> : "—" },
        { k: "Phone", v: phone ? <a href={`tel:${phone}`}>{phone}</a> : "—" },
        { k: roleWord, v: primaryRole ?? c.job_title ?? "—" },
        { k: co.singular, v: company ? <Link href={`/companies/${company.id}`}>{company.name}</Link> : "—" },
        { k: "Best Way", v: c.preferred_contact_method ?? "—" },
      ]} /> },
    // iPad Studio extras (design/mockups/ipad/Contact.dc.html): who and what this person links to, and their story.
    ...(studioOn ? [
      { id: "connects", title: "How It All Connects", meta: "Tap A Group", w: 12, color: "var(--sl-blue-soft)",
        body: <ConnectsHub center={<Ring value={s.score} size={56} stroke={5} color={s.color} label={initials(c)} title={`${s.tier}, ${s.score} of 100`} />} groups={[
          { label: co.singular, n: company ? 1 : 0, items: company ? [company.name] : [], href: company ? `/companies/${company.id}` : `/contacts/${c.id}` },
          { label: eng.plural, n: engagements.length, items: engagements.map((x) => x.name), href: company ? `/companies/${company.id}?tab=engagements` : `/contacts/${c.id}` },
          { label: "People", n: coworkers.length + directs.length + (boss ? 1 : 0), items: [...(boss ? [boss] : []), ...directs, ...coworkers].map((x) => fullName(x)), href: company ? `/companies/${company.id}?tab=contacts` : `/contacts/${c.id}` },
          { label: "Touches", n: touches.length, items: [...touches].sort((a, b) => b.at.localeCompare(a.at)).map((t) => t.title || TOUCH_LABEL[t.kind]), href: `/contacts/${c.id}?tab=communications` },
        ]} /> },
      { id: "story", title: "Story So Far", w: 12, color: "var(--sl-yellow)", body: <Story items={touches.map((t): StoryItem => ({ at: t.at, what: t.title || TOUCH_LABEL[t.kind], color: t.kind === "meeting" || t.kind === "call" ? "var(--sl-violet)" : "var(--sl-blue-soft)" }))} /> },
    ] : []),
    ...(company ? [{ id: "tasks", title: "Tasks", w: 24, color: "var(--sl-amber)", body: <TasksCard tasks={crm.tasks} today={today} who={taskWho} setWho={setTaskWho} /> }] : []),
  ];

  const rail = (
    <IdCard
      avatar={<span className="rec-ini round">{initials(c)}</span>}
      name={fullName(c)}
      sub={<>{c.job_title && <span>{c.job_title}</span>}{c.job_title && company && <span>·</span>}{company && <><Link href={`/companies/${company.id}`}>{company.name}</Link>{isDeleted(company) && <DeletedPill />}</>}</>}
      pills={myRoles.length || c.status === "Former" ? <>{c.status === "Former" && <span className="pill p-mute">Former</span>}{myRoles.map((r) => <RoleChip key={r.id} role={r} />)}</> : undefined}
      score={{ value: s.score, label: "Relationship Strength", sub: `${s.tier} · ${s.summary}`, color: s.color, details: () => strengthDetails(fullName(c), s, touches) }}
      actions={[
        { icon: "phone", label: "Call", href: phone ? `tel:${phone}` : undefined },
        { icon: "msg", label: "Text", href: c.phone_mobile ? `sms:${c.phone_mobile}` : undefined },
        { icon: "mail", label: "Email", href: c.email ? `mailto:${c.email}` : undefined },
        { icon: "edit", label: "Edit", onClick: () => setEdit(true) },
      ]}
      facts={[
        { icon: "phone", label: "Mobile", value: c.phone_mobile, href: c.phone_mobile ? `tel:${c.phone_mobile}` : undefined, mono: true },
        { icon: "phone", label: "Office", value: c.phone_office, href: c.phone_office ? `tel:${c.phone_office}` : undefined, mono: true },
        { icon: "mail", label: "Email", value: c.email, href: c.email ? `mailto:${c.email}` : undefined },
        { icon: "clock", label: "Best Way", value: c.preferred_contact_method },
        { icon: "building", label: "Department", value: c.department },
        { icon: "user", label: "Reports To", value: boss ? fullName(boss) : null, href: boss ? `/contacts/${boss.id}` : undefined },
        { icon: "linkedin", label: "LinkedIn", value: c.linkedin_url ? "View Profile" : null, href: c.linkedin_url ?? undefined },
        { icon: "calendar", label: "Updated", value: c.updated_at ? fmtDate(c.updated_at) : null },
      ]}>
      {address && <RailMap address={address} label={company?.name} />}
    </IdCard>
  );

  return (
    <>
      <PageHeader title={fullName(c)} crumb={<div className="crumb"><Link href="/contacts">{ct.plural}</Link><span>/</span>{company && <><Link href={`/companies/${company.id}?tab=contacts`} className="ell">{company.name}</Link><span>/</span></>}<span className="ell">{fullName(c)}</span></div>}
        actions={<>
          {(tab === "overview" || tab === "details") && !editing && <RearrangeButton onClick={() => setEditing(true)} />}
          <button className="btn primary shimmer" onClick={() => setEdit(true)}><Icon name="edit" />Edit {ct.singular}</button>
          <ActionMenu label={`More ${ct.singular} Actions`} items={portal.items} />
        </>} />
      <RecordLayout rail={rail} label={`${ct.singular} Info`} asideLabel="Activity"
        aside={tab === "overview" ? <section className="card crm-actcol" aria-label="Activity">
          <div className="c-h"><span className="dot" /><h3>Activity</h3><span className="meta">Quick Log</span></div>
          <ActivityFeed items={feed} log={company && !isDeleted(company) ? { companyId: company.id, who: fullName(c), today } : undefined} limit={6} fullHref={`/contacts/${c.id}?tab=communications`} />
        </section> : undefined}>
      {tab === "overview" && <KeyNumbers pageKey="contact-keys" tiles={keyTiles} />}
      <div className="tabs" role="tablist">
        {TABS.map(([k, l]) => <Link key={k} href={`/contacts/${c.id}?tab=${k}`} scroll={false} role="tab" aria-selected={tab === k} className={`tab ${tab === k ? "on" : ""}`}>{l}</Link>)}
      </div>
      {tab === "overview" && <Tiles pageKey="contact-crm" tiles={crmTiles} editing={editing} setEditing={setEditing} />}
      {tab === "details" && <Tiles pageKey="contact-detail" tiles={tiles} editing={editing} setEditing={setEditing} />}
      {tab === "communications" && <CommunicationsPanel emails={c.email ? [c.email] : []} directory={directory} companyId={c.company_id} contactId={c.id} engagements={engagements} folders={folders} who="this person" />}
      </RecordLayout>
      {portal.dialog}
      {newFor && <ContactForm contact={null} defaults={newFor} roles={roles} ctx={{ pickLists, companies, contacts: allContacts }} allContacts={allContacts} onClose={() => setNewFor(null)} />}
      {edit && <ContactForm contact={c} roles={roles} ctx={{ pickLists, companies, contacts: allContacts }} allContacts={allContacts} hideOpenLink
        onClose={() => setEdit(false)} onOpen={(id) => router.push(`/contacts/${id}`)} />}
    </>
  );
}
