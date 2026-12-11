"use client";
import { useMemo, useRef, useState } from "react";
import { RearrangeButton } from "@/components/ui/Tiles";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { IdCard, KeyNumbers, RecordLayout } from "@/components/ui/RecordLayout";
import { KpiTile } from "@/components/ui/KpiTile";
import type { TileDef } from "@/components/ui/Tiles";
import { RailMap } from "@/components/crm/RailMap";
import { addressLine } from "@/lib/maps";
import { contactRow, engagementRow } from "@/lib/details";
import { RecommendedSolutions } from "@/components/tools/RecommendedSolutions";
import type { SavedCalc } from "@/lib/tools/data";
import { Tiles } from "@/components/ui/Tiles";
import { DataTable } from "@/components/ui/DataTable";
import { RecordForm } from "@/components/ui/RecordForm";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { GroupTabs, type TabGroup, type TabMember } from "@/components/ui/GroupTabs";
import { DeleteConfirm } from "@/components/ui/DeleteConfirm";
import { DetailsButton, type Details } from "@/components/ui/DetailsPanel";
import { DeletedPill } from "@/components/crm/CompanyName";
import { isDeleted } from "@/lib/companies";
import { restoreCompanies } from "@/lib/deleteActions";
import { cascadeNote } from "@/lib/bulk";
import { CompanyLogo } from "@/components/crm/CompanyLogo";
import { ContactForm } from "@/components/crm/ContactForm";
import { ContactsTable } from "@/components/crm/ContactsTable";
import { OrgChart } from "@/components/crm/OrgChart";
import { ProfileCard } from "@/components/crm/ProfileCard";
import { FileBrowser } from "@/components/crm/FileBrowser";
import { CommunicationsPanel } from "@/components/crm/CommunicationsPanel";
import { PortalMessages, type PortalMessage } from "@/components/portal-admin/PortalPanels";
import { CreatedBar, StartEngagement } from "@/components/engagement-flow/StartEngagement";
import { ActivityFeed, CardTabs, FileChips, JourneyList, KeyPeople, KvList, NextBestActions, StrengthBars, TasksCard, avatarIni, avatarTint, pinnedFiles, shortDay, strengthDetails, type PersonCard } from "@/components/crm/CrmBlocks";
import type { Created } from "@/lib/engagementFlowActions";
import { intakePct } from "../CompaniesView";
import { FORMS, INTAKE_FIELDS, STATUS_PILL } from "@/lib/forms";
import { term } from "@/lib/terms";
import { saveRecord } from "@/lib/actions";
import { companyDomains, splitName, toDirectory } from "@/lib/commsMatch";
import { supabaseBrowser } from "@/lib/supabase/client";
import { companyTouches, contactTouches, relationshipStrength } from "@/lib/relationship";
import { nextActions } from "@/lib/nextActions";
import { journey, stagePlan } from "@/lib/journey";
import { buildActivity, savingsSummary } from "@/lib/engagementV2";
import type { CrmData } from "@/lib/crmData";
import type { Engagement, EngagementType, Company, Contact, Domain, FileRow, Folder, Location, Meeting, Note, PickLists, Role, Service, CompanyLite } from "@/lib/types";
import { fullName, money, fmtDate } from "@/lib/types";
import { useStudio } from "@/lib/useStudio";
import { ConnectsHub, Story, stageColor, type StoryItem } from "@/components/studio/Studio";

type Props = {
  company: Company; logoUrl?: string; tab: string; contacts: Contact[]; allContacts: Contact[]; roles: Role[];
  pickLists: PickLists; companies: CompanyLite[]; folders: Folder[]; files: FileRow[]; userName: string;
  locations: Location[]; domains: Domain[]; services: Service[]; notes: Note[];
  engagements: Engagement[]; engTypes: EngagementType[]; docsRollup?: React.ReactNode;
  /** Calculator results saved to this company (Recommended Solutions = leads). */
  calcs: SavedCalc[];
  /** Client Portal messages with this company. */
  messages: PortalMessage[];
  /** CRM data: touches, tasks, documents, stage history, savings, saved Next Best Action states. */
  crm: CrmData;
  /** Today (YYYY-MM-DD) and now (ISO), from the server. */
  today: string; now: string;
};
type FormState = { table: string; title: string; initial?: Record<string, unknown> & { id?: string } } | null;
type InTab = "intel" | "vendors" | "people" | "locs" | "radar";
const DAY = 86_400_000;
const dayDiff = (a: string, b: string) => Math.round((new Date(`${b.slice(0, 10)}T12:00:00`).getTime() - new Date(`${a.slice(0, 10)}T12:00:00`).getTime()) / DAY);

export function CompanyView(p: Props) {
  const { company: c, contacts, roles, locations, domains, services, notes, crm, today } = p;
  const [editing, setEditing] = useState(false);
  const [profileCust, setProfileCust] = useState(false);
  const [form, setForm] = useState<FormState>(null);
  const [contactOpen, setContactOpenRaw] = useState<string | "new" | null>(null);
  const [addFrom, setAddFrom] = useState<{ name: string; email: string } | null>(null);
  const [noteCat, setNoteCat] = useState("");
  const [starting, setStarting] = useState(false);
  const [created, setCreated] = useState<Created[]>([]);
  const [taskWho, setTaskWho] = useState<"us" | "them">("us");
  const [inTab, setInTab] = useState<InTab>("intel");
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

  const TABS: [string, string, number | undefined][] = [
    ["overview", "Overview", undefined], ["contacts", ct.plural, contacts.length], ["org", "Org Chart", undefined],
    ["locations", `${loc.plural} & ${dom.plural}`, locations.length + domains.length],
    ["services", svc.plural, services.length], ["engagements", eng.plural, p.engagements.length],
    ["billing", `${term("document").plural} & Billing`, undefined], ["research", note.plural, notes.length], ["files", term("file").plural, companyFiles.length],
    ["communications", `Recent ${term("communication").plural}`, undefined],
    ["messages", term("message").plural, undefined], ["solutions", "Solutions", p.calcs.length || undefined], ["profile", `${co.singular} Profile`, undefined],
  ];
  const unreadMsgs = p.messages.filter((m) => m.sender !== "selah" && !m.admin_read_at).length;
  const tab = TABS.some((t) => t[0] === p.tab) ? p.tab : "overview";
  // Always-visible tab row: related views grouped so the row stays short (sub-tabs underneath).
  const tabOf = (k: string): TabMember => { const t = TABS.find((x) => x[0] === k)!; return { key: k, label: t[1], count: t[2] }; };
  const newBadge = unreadMsgs > 0 ? <span className="pill p-gold" aria-label={`${unreadMsgs} Unread`}>{unreadMsgs} New</span> : undefined;
  const TAB_GROUPS: TabGroup[] = [
    { key: "overview", label: "Overview" },
    { key: "people", label: ct.plural, count: contacts.length, members: [tabOf("contacts"), tabOf("org")] },
    { key: "work", label: eng.plural, count: p.engagements.length, members: [tabOf("engagements"), tabOf("solutions")] },
    { key: "billing", label: tabOf("billing").label },
    { key: "comms", label: term("communication").plural, badge: newBadge, members: [{ ...tabOf("communications"), label: "Email & Calls" }, { ...tabOf("messages"), label: `Portal ${term("message").plural}`, badge: newBadge }] },
    { key: "discovery", label: "Discovery", count: services.length + locations.length + domains.length + notes.length, members: [tabOf("services"), tabOf("locations"), tabOf("research")] },
    { key: "files", label: tabOf("files").label, count: companyFiles.length },
    { key: "profile", label: tabOf("profile").label },
  ];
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
  const addNote = (about?: string) => add("research_notes", `Add ${note.singular}`, { noted_on: today, ...(about ? { label: `Check In With ${about}` } : {}) });

  /* ---------- CRM model (relationship, actions, money, journey) ---------- */
  const engIds = p.engagements.map((x) => x.id);
  const activeEngs = p.engagements.filter((x) => x.status === "Active");
  const openTasks = crm.tasks.filter((t) => t.status !== "Done");
  const openDocs = crm.docs.filter((d) => d.balance_due > 0 && !["Draft", "Void", "Paid"].includes(d.status));
  const coTouches = useMemo(() => companyTouches(c.id, crm.sources, engIds), [c.id, crm.sources, engIds.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const health = useMemo(() => relationshipStrength(coTouches, today, activeEngs.length + openTasks.length + openDocs.length), [coTouches, today, activeEngs.length, openTasks.length, openDocs.length]);
  const pocRole = roles.find((r) => r.name === "Primary POC");
  const poc = contacts.find((x) => pocRole && x.role_ids.includes(pocRole.id) && x.status !== "Former");
  const people: (PersonCard & { key: boolean; c: Contact; touches: ReturnType<typeof contactTouches> })[] = useMemo(() => contacts.filter((x) => x.status !== "Former").map((x) => {
    const touches = contactTouches(x, crm.sources);
    const keyRole = x.role_ids.map((r) => roleById[r]).find((r) => r?.is_key);
    return { id: x.id, name: fullName(x), title: x.job_title, role: keyRole?.name ?? null, s: relationshipStrength(touches, today), href: `/contacts/${x.id}`, key: !!keyRole || x.id === poc?.id, c: x, touches };
  }).sort((a, b) => Number(b.key) - Number(a.key) || Number(b.id === poc?.id) - Number(a.id === poc?.id) || b.s.score - a.s.score), [contacts, crm.sources, today, poc?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const stageHist = (id: string) => crm.history.filter((h) => h.engagement_id === id);
  const focus = activeEngs[0] ?? p.engagements[0];
  const focusJourney = focus ? journey(focus.stage, stageHist(focus.id), today, stagePlan(focus.start_date, focus.target_end_date)) : null;
  const missing = FORMS.companies.filter((f) => INTAKE_FIELDS.includes(f.name) && (() => { const v = (c as Record<string, unknown>)[f.name]; return Array.isArray(v) ? !v.length : v == null || v === ""; })()).map((f) => f.label);
  const clientPerson = poc ?? contacts.find((x) => x.email && x.status !== "Former");
  const actions = useMemo(() => nextActions({
    today, company: { id: c.id, name: c.name, intakePct: pct, missing },
    people: people.map((x) => ({ id: x.id, name: x.name, first: x.c.first_name, email: x.c.email, lastDays: x.s.lastDays, key: x.key })),
    docs: crm.docs, tasks: crm.tasks,
    renewals: [
      ...services.filter((s) => s.contract_end).map((s) => ({ id: s.id, name: [s.vendor, s.name].filter(Boolean).join(" · ") || s.name, date: s.contract_end!, kind: "service" as const, href: `/companies/${c.id}?tab=services` })),
      ...domains.filter((d) => d.renewal_date).map((d) => ({ id: d.id, name: d.domain, date: d.renewal_date!, kind: "domain" as const, href: `/companies/${c.id}?tab=locations` })),
    ],
    engagements: activeEngs.map((e) => { const j = journey(e.stage, stageHist(e.id), today, stagePlan(e.start_date, e.target_end_date)); return { id: e.id, name: e.name, stage: e.stage, status: e.status, daysInStage: j.daysInStage, planDays: j.stages[j.current].planDays }; }),
    savings: crm.savings.map((v) => ({ id: v.id, engagement_id: v.engagement_id, vendor: v.vendor, status: v.status, stage: p.engagements.find((e) => e.id === v.engagement_id)?.stage ?? "", createdDays: v.created_at ? dayDiff(v.created_at, today) : null })),
    clientEmail: clientPerson?.email ?? null, clientFirst: clientPerson?.first_name ?? null,
    words: { invoice: term("invoice").singular, proposal: term("proposal").singular },
  }), [crm, people, services, domains, today, pct]); // eslint-disable-line react-hooks/exhaustive-deps

  const sv = savingsSummary(crm.findings, crm.savings.map((v) => ({ status: v.status as "Estimated" | "Verified", was_monthly: v.was_monthly, now_monthly: v.now_monthly })));
  const fee = p.engagements.filter((e) => e.status !== "Lost").reduce((a, e) => a + Number(e.fee_amount ?? 0), 0);
  const paid = crm.docs.filter((d) => d.doc_type === "invoice" && d.status !== "Void").reduce((a, d) => a + Number(d.amount_paid ?? 0), 0);
  const renewals = [...services.filter((s) => s.contract_end && s.contract_end >= today).map((s) => ({ id: s.id, name: s.vendor || s.name, date: s.contract_end! })),
    ...domains.filter((d) => d.renewal_date && d.renewal_date >= today).map((d) => ({ id: d.id, name: d.domain, date: d.renewal_date! }))].sort((a, b) => a.date.localeCompare(b.date));
  const nextRenew = renewals[0];
  const activity = useMemo(() => buildActivity({
    now: p.now,
    comms: crm.sources.comms.map((x) => ({ id: x.id, kind: x.kind, subject: x.subject ?? null, from_name: null, from_email: x.from_email, to_text: x.to_text, occurred_at: x.occurred_at, preview: null, meeting_id: null, created_at: x.created_at ?? x.occurred_at ?? "" })),
    meetings: crm.sources.meetings.map((m) => ({ ...m, meeting_type: null, duration_minutes: null, location: null, summary: null, key_points: null, action_items: null } as Meeting)),
    notes: crm.sources.notes.map((n) => ({ ...n })), messages: crm.sources.messages.map((m) => ({ ...m, body: "" })), questions: [],
    uploads: crm.sources.uploads, docs: crm.docs.map((d) => ({ id: d.id, number: d.number, doc_type: d.doc_type, title: d.title, total: d.total, sent_at: null, payments: d.payments })), sigs: [], tasks: [],
    labels: { question: term("question").singular, questions: term("question").plural, file: term("file").singular, files: term("file").plural },
  }), [crm, p.now]);

  /* ---------- Key Numbers ---------- */
  const keyTiles: TileDef[] = [
    { id: "csav", title: "Savings Found", bare: true, w: 6, body: <KpiTile title="Savings Found" value={sv.found != null ? `${money(sv.found)}/Yr` : "—"} color="var(--sl-lime)" sub={sv.foundCount ? `${sv.foundCount} ${term("finding").plural}` : undefined} back={`Yearly savings across every ${term("finding").inSentence} for this ${co.inSentence} (not declined).`}
      details={() => ({ rows: crm.findings.filter((f) => f.status !== "Declined").sort((a, b) => Number(b.annual_impact ?? 0) - Number(a.annual_impact ?? 0)).map((f) => ({ id: f.id, title: f.title, sub: f.category ?? undefined, value: f.annual_impact ? `${money(f.annual_impact)}/Yr` : undefined, valueColor: "var(--sl-lime)", href: `/engagements/${f.engagement_id}?tab=findings` })), empty: `No ${term("finding").inSentencePlural} yet.` })} /> },
    { id: "cspend", title: "Spend Reviewed", bare: true, w: 6, body: <KpiTile title="Spend Reviewed" value={`${money(monthly * 12)}`} color="var(--sl-blue-soft)" sub={`${services.length} ${svc.plural} · Per Year`} back={`${svc.plural} collected during Discovery, added up per year.`}
      details={() => { const max = Math.max(1, ...services.map((x) => Number(x.monthly_cost ?? 0)));
        return { rows: [...services].sort((a, b) => Number(b.monthly_cost ?? 0) - Number(a.monthly_cost ?? 0)).map((x) => ({ id: x.id, title: x.name, sub: [x.vendor, x.category].filter(Boolean).join(" · "), value: x.monthly_cost != null ? `${money(x.monthly_cost)}/Mo` : undefined, progress: (Number(x.monthly_cost ?? 0) / max) * 100, group: x.kind === "Software" ? "Software" : ven.plural, href: `/companies/${c.id}?tab=services` })),
          groups: ["Software", ven.plural], empty: "Nothing collected yet.", fullHref: `/companies/${c.id}?tab=services`, fullLabel: `Open ${svc.plural}` }; }} /> },
    { id: "cren", title: "Days To Next Renewal", bare: true, w: 6, body: <KpiTile title="Days To Next Renewal" value={nextRenew ? dayDiff(today, nextRenew.date) : "—"} color="var(--sl-amber)" sub={nextRenew ? `${nextRenew.name} · ${shortDay(nextRenew.date)}` : "None On File"} back={`Contract ends and ${dom.inSentence} renewals on file, soonest first.`}
      details={() => ({ rows: renewals.map((r) => ({ id: r.id, title: r.name, sub: shortDay(r.date), value: `${dayDiff(today, r.date)}d`, href: `/companies/${c.id}?tab=services` })), empty: "No renewal dates on file." })} /> },
    { id: "ctask", title: "Open Tasks", bare: true, w: 6, body: <KpiTile title="Open Tasks" value={openTasks.length} sub={`${openTasks.filter((t) => !t.client_action && t.status !== "Waiting On Client").length} Ours · ${openTasks.filter((t) => t.client_action || t.status === "Waiting On Client").length} Waiting On Client`} back={`Open ${term("task").inSentencePlural} on this ${co.inSentence}'s ${eng.inSentencePlural}.`}
      details={() => ({ rows: openTasks.map((t) => ({ id: t.id, title: t.title, sub: t.due_date ? `Due ${shortDay(t.due_date)}` : "No Date", pill: t.due_date && t.due_date < today ? { text: "Late", tone: "red" as const } : undefined, group: t.client_action || t.status === "Waiting On Client" ? "Waiting On Client" : "Ours", href: `/engagements/${t.engagement_id}?tab=activity&f=task` })), groups: ["Ours", "Waiting On Client"], empty: "No open tasks." })} /> },
    { id: "cfee", title: "Our Fee", bare: true, w: 6, startHidden: true, body: <KpiTile title="Our Fee" value={money(fee)} sub={`${money(paid)} Paid`} back={`Fees on this ${co.inSentence}'s ${eng.inSentencePlural} and what has been paid.`} /> },
    { id: "cvend", title: ven.plural, bare: true, w: 6, startHidden: true, body: <KpiTile title={ven.plural} value={vendors.length} color="var(--sl-blue-soft)" sub={`${services.filter((s) => s.contract_end).length} Under Contract`} back={`${ven.plural} and services on file.`} /> },
    { id: "engs", title: `Active ${eng.plural}`, bare: true, w: 6, startHidden: true, body: <KpiTile title={`Active ${eng.plural}`} value={activeEngs.length} sub={`${p.engagements.length} Total`} back={`${eng.plural} with status Active for this ${co.inSentence}.`}
      details={() => ({ rows: p.engagements.map((x) => engagementRow(x, c.name, { groupBy: "status" })), groups: ["Active", "On Hold", "Complete", "Lost"], empty: `No ${eng.inSentencePlural} yet.`, fullHref: `/companies/${c.id}?tab=engagements`, fullLabel: `Open ${eng.plural}` })} /> },
    { id: "people", title: ct.plural, bare: true, w: 6, startHidden: true, body: <KpiTile title={ct.plural} value={contacts.filter((x) => x.status !== "Former").length} color="var(--sl-blue-soft)" sub={poc ? fullName(poc) : "No POC"} back={`People at this ${co.inSentence} (not counting former staff).`}
      details={() => ({ rows: contacts.map((x) => contactRow(x)), groups: ["Active", "Former"], empty: `No ${ct.inSentencePlural} yet.`, fullHref: `/companies/${c.id}?tab=contacts`, fullLabel: `Open ${ct.plural}` })} /> },
  ];

  /* ---------- Overview tiles (mockup order) ---------- */
  const peopleAll = (): Details => ({ title: "Key People", rows: people.map((x) => ({ id: x.id, title: x.name, sub: [x.role, x.title].filter(Boolean).join(" · "), initials: avatarIni(x.name), value: `${x.s.score}`, pill: { text: x.s.tier, tone: x.s.score >= 80 ? "lime" : x.s.score >= 55 ? "gold" : x.s.score >= 35 ? "amber" : "red" }, progress: x.s.score, href: x.href })), empty: `No ${ct.inSentencePlural} yet.` });
  const pins = pinnedFiles(companyFiles);
  const roi = fee > 0 && sv.found ? `${(sv.found / fee).toFixed(1)}×` : "—";
  const inTabs: { key: InTab; label: string; count?: number }[] = [
    { key: "intel", label: "Intelligence", count: notes.length }, { key: "vendors", label: ven.plural, count: services.length }, { key: "people", label: ct.plural, count: people.length },
    { key: "locs", label: loc.plural, count: locations.length }, { key: "radar", label: "Renewal Radar", count: renewals.filter((r) => dayDiff(today, r.date) <= 180).length },
  ];
  const inBody: Record<InTab, React.ReactNode> = {
    intel: notes.length ? <table className="crm-tbl"><thead><tr><th style={{ width: 70 }}>Date</th><th>What</th><th className="crm-hide" style={{ width: 120 }}>Category</th></tr></thead>
      <tbody>{notes.slice(0, 5).map((n) => <tr key={n.id}><td className="mono">{n.noted_on ? shortDay(n.noted_on) : "—"}</td><td className="ell" title={[n.label, n.value].filter(Boolean).join(": ")}>{n.label}{n.value ? `: ${n.value}` : ""}</td><td className="crm-hide">{n.category && <span className="crm-chip">{n.category}</span>}</td></tr>)}</tbody></table>
      : <p className="crm-empty">No {note.inSentencePlural} yet.</p>,
    vendors: services.length ? <table className="crm-tbl"><thead><tr><th>{ven.singular}</th><th className="crm-hide">Category</th><th style={{ width: 100 }}>Monthly</th><th style={{ width: 100 }}>Ends</th></tr></thead>
      <tbody>{[...services].sort((a, b) => Number(b.monthly_cost ?? 0) - Number(a.monthly_cost ?? 0)).slice(0, 6).map((s) => <tr key={s.id}><td className="ell" title={s.name}>{s.vendor || s.name}</td><td className="crm-hide ell">{s.category}</td><td className="mono">{s.monthly_cost != null ? money(s.monthly_cost) : "—"}</td><td className="mono">{s.contract_end ? shortDay(s.contract_end) : "—"}</td></tr>)}</tbody></table>
      : <p className="crm-empty">Nothing collected yet.</p>,
    people: people.length ? <div className="crm-list">{people.slice(0, 6).map((x) => <Link key={x.id} href={x.href} className="crm-li"><span className={`crm-av sm ${avatarTint(x.id)}`}>{avatarIni(x.name)}</span><span className="crm-li-t"><b className="ell">{x.name}</b><small className="ell">{[x.title, x.role].filter(Boolean).join(" · ")}</small></span><StrengthBars s={x.s} /></Link>)}</div>
      : <p className="crm-empty">No {ct.inSentencePlural} yet.</p>,
    locs: locations.length ? <div className="crm-list">{locations.map((l) => <button key={l.id} type="button" className="crm-li" onClick={() => add("company_locations", `Edit ${loc.singular}`, l as unknown as Record<string, unknown>)}><span className="crm-ib"><Icon name="pin" size={16} /></span><span className="crm-li-t"><b className="ell">{l.name}</b><small className="ell">{[l.address1, l.city, l.state].filter(Boolean).join(", ")}</small></span>{l.is_primary && <span className="crm-chip acc">HQ</span>}</button>)}</div>
      : <p className="crm-empty">No {loc.inSentencePlural} yet.</p>,
    radar: <div className="crm-radar">{renewals.filter((r) => dayDiff(today, r.date) <= 180).slice(0, 6).map((r) => { const d = dayDiff(today, r.date); return (
      <div key={r.id} className="crm-rr" style={{ "--rc": d <= 60 ? "var(--sl-amber)" : d <= 120 ? "var(--sl-yellow)" : "var(--sl-lime)" } as React.CSSProperties}><b className="ell" title={r.name}>{r.name}</b><span className="crm-rt"><i style={{ left: `${(d / 180) * 100}%` }} /></span><span className="mono">{shortDay(r.date)} · {d}d</span></div>); })}
      {!renewals.some((r) => dayDiff(today, r.date) <= 180) ? <p className="crm-empty">Nothing renews in the next 180 days.</p> : <div className="crm-scale"><span>Today</span><span>60d</span><span>120d</span><span>180d</span></div>}</div>,
  };
  const fullOf: Record<InTab, string> = { intel: "research", vendors: "services", people: "contacts", locs: "locations", radar: "services" };

  const studioOn = useStudio();
  const engName = Object.fromEntries(p.engagements.map((x) => [x.id, x.name]));
  const companyStory: StoryItem[] = [
    ...(c.customer_since ? [{ at: c.customer_since, what: `Became A Client`, color: "var(--sl-lime)" }] : [{ at: c.created_at, what: `Added To The ${term("company").singular} List`, color: "var(--sl-muted)" }]),
    ...crm.history.map((h) => ({ at: h.entered_at, what: `${engName[h.engagement_id] ?? eng.singular} Moved To ${h.stage}`, color: stageColor(h.stage) })),
    ...crm.findings.filter((f) => (f as { created_at?: string }).created_at).map((f) => ({ at: (f as { created_at?: string }).created_at!, what: `${term("finding").singular}: ${f.title}${f.annual_impact ? ` · ${money(f.annual_impact)}/Yr` : ""}`, color: "var(--sl-lime)" })),
    ...crm.docs.filter((d) => d.issue_date && d.status !== "Draft").map((d) => ({ at: d.issue_date!, what: `${d.number ?? term("document").singular} ${d.status === "Paid" ? "Paid" : "Sent"} · ${money(d.total)}`, color: d.status === "Paid" ? "var(--sl-lime)" : "var(--sl-blue-soft)" })),
    ...crm.sources.meetings.filter((m) => m.scheduled_at && m.scheduled_at <= new Date().toISOString() && m.status !== "Canceled").map((m) => ({ at: m.scheduled_at!, what: m.title, color: "var(--sl-violet)" })),
  ];
  const tiles: TileDef[] = [
    { id: "nba", title: "Next Best Actions", meta: "From Contracts, Tasks & Activity", w: 24, color: "var(--sl-yellow)",
      body: <NextBestActions actions={actions} saved={crm.actionStates} today={today} handlers={{ onNote: addNote, onEditCompany: editCompany }} /> },
    { id: "people", title: "Key People", meta: String(people.length), w: 8, color: "var(--sl-blue-soft)",
      action: <button className="kebab" onClick={() => setContactOpen("new")} title={`Add ${ct.singular}`} aria-label={`Add ${ct.singular}`}><Icon name="plus" /></button>,
      body: <KeyPeople people={people} all={peopleAll} /> },
    { id: "money", title: "Money", w: 8, color: "var(--sl-lime)",
      body: <KvList rows={[{ k: "Spend Reviewed", v: `${money(monthly * 12)}/Yr` }, { k: "Savings Found", v: sv.found != null ? `${money(sv.found)}/Yr` : "—", color: "var(--sl-lime)" }, { k: "Our Fee · Paid", v: `${money(fee)} · ${money(paid)}` }, { k: "Return On Fee", v: roi }]} /> },
    { id: "journey", title: `${eng.singular} Journey`, meta: activeEngs.length > 1 ? `${activeEngs.length} Active` : undefined, w: 8, color: "var(--sl-yellow)",
      body: focusJourney ? <JourneyList j={focusJourney} /> : <p className="crm-empty">No {eng.inSentencePlural} yet.</p> },
    { id: "tasks", title: "Tasks", w: 13, color: "var(--sl-amber)", body: <TasksCard tasks={crm.tasks} today={today} who={taskWho} setWho={setTaskWho} fullHref={focus ? `/engagements/${focus.id}?tab=activity&f=task` : undefined} /> },
    { id: "files", title: "Pinned Files", w: 11, color: "var(--sl-blue-soft)",
      action: <DetailsButton title={term("file").plural} label="Show All" details={() => ({ rows: companyFiles.map((f) => ({ id: f.id, title: f.name, sub: [f.file_role, fmtDate(f.created_at)].filter(Boolean).join(" · "), href: `/companies/${c.id}?tab=files` })), empty: `No ${term("file").inSentencePlural} yet.`, fullHref: `/companies/${c.id}?tab=files`, fullLabel: `Open ${term("file").plural}` })} />,
      body: pins.list.length ? <FileChips files={pins.list} pinnable /> : <p className="crm-empty">No {term("file").inSentencePlural} yet.</p> },
    // iPad Studio extras (design/mockups/ipad/Company.dc.html): how everything links up, and the story so far.
    ...(studioOn ? [
      { id: "connects", title: "How It All Connects", meta: "Tap A Group", w: 12, color: "var(--sl-blue-soft)",
        body: <ConnectsHub center={<CompanyLogo company={c} url={p.logoUrl} big />} groups={[
          { label: ct.plural, n: people.length, items: people.map((x) => x.name), href: `/companies/${c.id}?tab=contacts` },
          { label: eng.plural, n: p.engagements.length, items: p.engagements.map((x) => x.name), href: `/companies/${c.id}?tab=engagements` },
          { label: ven.plural, n: services.length, items: [...services].sort((a, b) => Number(b.monthly_cost ?? 0) - Number(a.monthly_cost ?? 0)).map((x) => x.vendor || x.name), href: `/companies/${c.id}?tab=services` },
          { label: term("file").plural, n: companyFiles.length, items: companyFiles.map((f) => f.name), href: `/companies/${c.id}?tab=files` },
        ]} /> },
      { id: "story", title: "Story So Far", w: 12, color: "var(--sl-yellow)", body: <Story items={companyStory} /> },
    ] : []),
    { id: "more", title: "Records", w: 24, color: "var(--sl-blue-soft)",
      action: <Link className="btn sm ghost" href={`/companies/${c.id}?tab=${fullOf[inTab]}`} scroll={false}>Open Full ›</Link>,
      body: <><CardTabs tabs={inTabs} on={inTab} set={setInTab} />{inBody[inTab]}</> },
  ];

  const hqAddress = hq ? addressLine([hq.address1, hq.address2, hq.city, hq.state, hq.postal_code]) : "";
  const place = hq ? addressLine([hq.city, hq.state]) : "";
  const rating = c.google_rating != null ? `${c.google_rating} ★${c.google_review_count ? ` · ${c.google_review_count} Reviews` : ""}` : null;
  const staff = [c.employee_count != null ? `${c.employee_count} Staff` : null, locations.length ? `${locations.length} ${locations.length === 1 ? loc.singular : loc.plural}` : null].filter(Boolean).join(" · ");
  const rail = (
    <IdCard heading="h2"
      avatar={<button type="button" className="btn ghost" style={{ padding: 0, border: 0, minHeight: 0 }} onClick={() => (gone ? readOnly() : logoInput.current?.click())} title="Click To Upload A Logo" aria-label="Upload Logo">
        <CompanyLogo company={c} url={p.logoUrl} big /></button>}
      name={<>{c.name}{gone && <> <DeletedPill /></>}</>}
      pills={<><span className={`pill ${STATUS_PILL[c.status]}`}>{c.status}</span>{c.industry && <span className="pill p-mute">{c.industry}</span>}{place && <span className="pill p-mute">{place}</span>}{c.is_example && <span className="pill p-mute">Example Data</span>}</>}
      actions={[
        { icon: "phone", label: "Call", href: c.main_phone ? `tel:${c.main_phone}` : undefined },
        { icon: "mail", label: "Email", href: poc?.email ? `mailto:${poc.email}` : undefined },
        { icon: "calendar", label: "Meet", href: focus ? `/engagements/${focus.id}?tab=activity&f=meeting` : undefined },
        { icon: "note", label: note.short, onClick: () => addNote() },
      ]}
      score={{ value: health.score, label: "Relationship Health", sub: `${health.tier} · ${health.summary}`, color: health.color, details: () => strengthDetails(c.name, health, coTouches) }}
      facts={[
        { icon: "phone", label: "Main Phone", value: c.main_phone, href: c.main_phone ? `tel:${c.main_phone}` : undefined, mono: true },
        { icon: "globe", label: "Website", value: c.website, href: c.website ? (/^https?:/i.test(c.website) ? c.website : `https://${c.website}`) : undefined },
        { icon: "users", label: "Size", value: staff },
        { icon: "star", label: "Google Rating", value: rating },
      ]}
      foot={<><div className="rec-bar"><span>Intake Complete</span><b>{pct}%</b></div><div className="progress" style={{ "--c": pct === 100 ? "var(--sl-lime)" : "var(--sl-yellow)" } as React.CSSProperties}><i style={{ width: `${pct}%` }} /></div>
        <Link className="btn sm ghost" href={`/companies/${c.id}?tab=profile`} scroll={false}><Icon name="idcard" />All Details</Link></>}>
      {hqAddress && <RailMap address={hqAddress} label={hq && locations.length > 1 ? hq.name : undefined} />}
    </IdCard>
  );
  const aside = tab === "overview" ? (
    <section className="card crm-actcol" style={{ "--c": "var(--sl-lime)" } as React.CSSProperties}>
      <div className="c-h"><span className="dot" /><h3>Activity</h3><span className="meta">Quick Log</span></div>
      <ActivityFeed items={activity} log={gone ? undefined : { companyId: c.id, today }} limit={6} fullHref={`/companies/${c.id}?tab=communications`} />
    </section>
  ) : undefined;

  const openContact = contactOpen && contactOpen !== "new" ? p.allContacts.find((x) => x.id === contactOpen) ?? null : null;

  return (
    <>
      <PageHeader crumb={<div className="crumb"><Link href="/companies">{co.plural}</Link><span>/</span><span className="ell" title={c.name}>{c.name}</span></div>}
        title={c.name}
        actions={!gone ? <>
          {tab === "overview" && !editing && <RearrangeButton onClick={() => setEditing(true)} />}
          <button className="btn primary shimmer" onClick={() => setStarting(true)}><Icon name="plus" />New {eng.singular}</button>
          <ActionMenu label={`More ${co.singular} Actions`} items={[
            { label: `Add ${ct.singular}`, icon: <Icon name="users" />, onSelect: () => setContactOpen("new") },
            { label: `New ${term("document").singular}`, icon: <Icon name="doc" />, onSelect: () => router.push(`/documents?new=invoice&company=${c.id}`) },
            { label: `Edit ${co.singular} Details`, icon: <Icon name="edit" />, onSelect: editCompany },
            { label: `Delete ${co.singular}`, icon: <Icon name="trash" />, danger: true, onSelect: () => setDelOpen(true) }]} />
        </> : undefined} />
      <input ref={logoInput} type="file" accept="image/*" hidden onChange={(e) => uploadLogo(e.target.files?.[0])} />
      {gone && <div className="co-gone" role="status" style={{ marginBottom: "var(--sl-gap)" }}>
        <span className="grow">Deleted {fmtDate(c.deleted_at!)}. Everything linked is kept.</span>
        <button className="btn primary" onClick={restore} disabled={restoring}><Icon name="refresh" />{restoring ? "Restoring…" : `Restore ${co.singular}`}</button>
      </div>}
      <RecordLayout rail={rail} label={`${co.singular} Info`} aside={aside} asideLabel="Activity">
      <GroupTabs groups={TAB_GROUPS} current={tab} hrefFor={(k) => `/companies/${c.id}?tab=${k}`} label={`${co.singular} Sections`} />
      {tab === "overview" && <KeyNumbers pageKey="company-keys-v2" tiles={keyTiles} />}

      <CreatedBar created={created} onDismiss={() => setCreated([])} />
      {tab === "overview" && <Tiles pageKey="company-crm" tiles={tiles} editing={editing} setEditing={setEditing} />}

      {tab === "profile" && <section className="card"><div className="c-h"><span className="dot" /><h3>{co.singular} Profile</h3><span className="meta">Intake {pct}%</span>
        {!profileCust && <span style={{ display: "inline-flex", gap: 6 }}><button className="btn sm" onClick={() => setProfileCust(true)} title="Choose and arrange what this card shows"><Icon name="sliders" />Customize</button>
          <button className="kebab" onClick={editCompany} title={`Edit ${co.singular}`} aria-label={`Edit ${co.singular}`}><Icon name="edit" /></button></span>}</div>
        <ProfileCard company={c} locations={locations} customizing={profileCust} setCustomizing={setProfileCust} onEdit={editCompany} /></section>}

      {tab === "solutions" && <section className="card"><div className="c-h"><span className="dot" /><h3>Recommended Solutions</h3>
        <Link className="kebab" href={`/tools?company=${c.id}`} title="Open Tools" aria-label="Open Tools"><Icon name="calc" /></Link></div>
        <RecommendedSolutions calcs={p.calcs} companyId={c.id} types={p.engTypes} /></section>}

      {tab === "contacts" && <ContactsTable tableKey="company-contacts" contacts={contacts} allContacts={p.allContacts} roles={roles} pickCompanies={p.companies} onOpen={setContactOpen} hrefOf={(id) => `/contacts/${id}`} />}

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
        <p className="note" style={{ margin: "0 0 12px" }}>Bills, services, software and other recurring costs. Mostly collected during an {eng.inSentence}.</p>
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
          <span className="grow" />
          <button className="btn primary shimmer" onClick={() => (gone ? readOnly() : setStarting(true))}><Icon name="plus" />New {eng.singular}</button>
        </div>
        <DataTable tableKey="company-engagements" rows={p.engagements} bulk={{ table: "engagements", noun: "engagement", nameOf: (x) => x.name, ctx: { ...ctx, options: { engagement_type_id: p.engTypes.map((t) => ({ value: t.id, label: t.name })) } } }} onRowClick={(x) => router.push(`/engagements/${x.id}`)} rowHref={(x) => `/engagements/${x.id}`} empty={`No ${eng.inSentencePlural} yet.`} columns={[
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
        <div className="toolbar">
          <div className="field-row"><label className="fl" htmlFor="ncat">Category</label><select id="ncat" className="sel" value={noteCat} onChange={(e) => setNoteCat(e.target.value)}><option value="">All Categories</option>{(p.pickLists.note_category ?? []).map((x) => <option key={x}>{x}</option>)}</select></div>
          <button className="btn primary shimmer" onClick={() => addNote()}><Icon name="plus" />Add {note.singular}</button>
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
      </RecordLayout>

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
