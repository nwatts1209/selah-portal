"use client";
import { useState } from "react";
import { company } from "@/lib/company";
import { useRouter } from "next/navigation";
import { EmailAccountsCard, type EmailAccountView, type SyncLogRow } from "@/components/settings/EmailAccountsCard";
import { PageHeader } from "@/components/ui/PageHeader";
import { DataTable } from "@/components/ui/DataTable";
import { RecordForm } from "@/components/ui/RecordForm";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { RoleChip } from "@/components/crm/ContactForm";
import { FORMS, STATUSES, STATUS_PILL } from "@/lib/forms";
import { saveRecord } from "@/lib/actions";
import type { EngagementType, PickLists, Question, Role } from "@/lib/types";
import { term } from "@/lib/terms";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { TermsEditor } from "@/components/settings/TermsEditor";
import { TemplatesEditor } from "@/components/settings/TemplatesEditor";
import { DocSettingsView } from "./documents/DocSettingsView";
import { DeletionLog, type DeletionLogRow } from "@/components/settings/DeletionLog";
import { ResetTestData, type ResetCompany } from "@/components/settings/ResetTestData";
import { ProcessSettings } from "@/components/settings/ProcessSettings";
import { SignInSecurityCard } from "@/components/account/SignInSecurityCard";
import { AppearanceCard } from "@/components/settings/AppearanceCard";
import { cleanSteps } from "@/lib/process";
import { removePickListItem } from "@/lib/settingsActions";
import type { TermOverride } from "@/lib/terms";
import type { DocLookups, DocTemplateRow, LibraryClause, OrgSettings } from "@/lib/docs/types";

/** Friendly names for pick lists. Lists not named here show their key in Title Case. Built at render time so App Terms renames apply. */
const listLabel = (k: string): string => ({
  industry: "Industries", domain_used_for: `${term("domain").singular} Uses`, billing_frequency: "Billing Frequencies",
  note_category: `${term("note").singular} Categories`, service_category: `${term("service").singular} Categories`, lead_source: "Lead Sources",
  revenue_range: "Revenue Ranges", ownership_type: "Ownership Types", entity_type: "Entity Types", location_type: `${term("location").singular} Types`,
  doc_terms: "Invoice Terms", doc_unit: "Line Item Units", payment_method: "Payment Methods",
} as Record<string, string>)[k] ?? k.split("_").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");

type SectionKey = "company" | "terms" | "lists" | "roles" | "process" | "types" | "questions" | "services" | "docs" | "templates" | "clauses" | "deletions" | "reset" | "integrations" | "account" | "appearance";

export function SettingsView({ roles, pickLists, types, questions, emailAccounts, outlookConfigured, syncLog, termOverrides, org, library, docTerms, serviceCount, templates, docLookups, deletionLog, resetCompanies }: {
  roles: Role[]; pickLists: PickLists; types: EngagementType[]; questions: Question[]; emailAccounts: EmailAccountView[]; outlookConfigured: boolean; syncLog: SyncLogRow[];
  termOverrides: Record<string, TermOverride>; org: OrgSettings; library: LibraryClause[]; docTerms: string[]; serviceCount: number;
  templates: DocTemplateRow[]; docLookups: DocLookups; deletionLog: DeletionLogRow[]; resetCompanies: ResetCompany[];
}) {
  const params = useSearchParams();
  const GROUPS: [string, [SectionKey, string, number | null][]][] = [
    ["General", [["company", `${term("company").singular} Profile`.replace(/^Company Profile$/, "Company Profile"), null], ["terms", "App Terms", null]]],
    ["My Account", [["account", "Sign-In & Security", null], ["appearance", "Appearance", null]]],
    ["Lists & Options", [["lists", "Pick Lists", Object.keys(pickLists).length], ["roles", term("role").plural, roles.length]]],
    ["Work", [["process", "Your Process", null], ["types", `${term("engagement").singular} Types`, types.length], ["questions", "Discovery Questions", questions.length], ["services", term("catalogService").plural, serviceCount]]],
    [term("document").plural, [["docs", `${term("document").singular} Defaults`, null], ["templates", `${term("document").singular} Templates`, templates.length], ["clauses", "Clause Library", library.length], ["deletions", "Deletion Log", deletionLog.length]]],
    ["Data", [["reset", "Reset Test Data", null]]],
    ["Connections", [["integrations", "Integrations", null]]],
  ];
  const all = GROUPS.flatMap((g) => g[1]);
  const fromUrl = params.get("s") as SectionKey | null;
  const [sec, setSec] = useState<SectionKey>(fromUrl && all.some((x) => x[0] === fromUrl) ? fromUrl : "company");
  const go = (k: SectionKey) => { setSec(k); window.history.replaceState(null, "", `/settings?s=${k}`); window.scrollTo({ top: 0 }); };
  const [rec, setRec] = useState<{ table: string; title: string; initial?: Record<string, unknown> & { id?: string }; fixed?: Record<string, unknown> } | null>(null);
  const [qType, setQType] = useState(types[0]?.id ?? "");
  const typeOpts = types.map((t) => ({ value: t.id, label: t.name }));
  const [form, setForm] = useState<Role | "new" | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const router = useRouter(); const toast = useToast();
  async function addItem(list: string) {
    const value = (draft[list] ?? "").trim(); if (!value) return;
    const r = await saveRecord("pick_list_items", null, { list_key: list, value, sort_order: (pickLists[list]?.length ?? 0) + 1 });
    if (!r.ok) return toast(r.error, true);
    setDraft((d) => ({ ...d, [list]: "" })); toast("Option Added"); router.refresh();
  }
  async function removeItem(list: string, value: string) {
    const r = await removePickListItem(list, value);
    if (!r.ok) return toast(r.error, true);
    toast("Option Removed"); router.refresh();
  }
  const head = (title: string, sub: string, act?: React.ReactNode) => <div className="set-h"><div><h2>{title}</h2><p>{sub}</p></div>{act && <div className="set-acts">{act}</div>}</div>;
  const listKeys = Array.from(new Set(Object.keys(pickLists))).sort((a, b) => listLabel(a).localeCompare(listLabel(b)));
  const body: Record<SectionKey, React.ReactNode> = {
    process: <ProcessSettings steps={cleanSteps((org as unknown as { process_steps?: unknown }).process_steps)} />,
    company: <DocSettingsView part="company" org={org} library={library} terms={docTerms} />,
    terms: <TermsEditor saved={termOverrides} />,
    lists: <>
      {head("Pick Lists", "The choices in every dropdown. Add or remove options; forms update right away.")}
      <div className="grid">
        <section className="card size-l" style={{ "--c": "var(--sl-blue-soft)" } as React.CSSProperties}>
          <div className="c-h"><span className="dot" /><h3>{term("company").singular} Statuses</h3><span className="meta">Built In</span></div>
          <div className="chips">{STATUSES.map((s) => <span key={s} className={`pill ${STATUS_PILL[s]}`}>{s}</span>)}</div>
        </section>
        {listKeys.map((k) => (
          <section key={k} className="card size-l" style={{ "--c": "var(--sl-blue-soft)" } as React.CSSProperties}>
            <div className="c-h"><span className="dot" /><h3>{listLabel(k)}</h3><span className="meta">{pickLists[k]?.length ?? 0} Options</span></div>
            <div className="chips">{(pickLists[k] ?? []).map((v) => <span key={v} className="tag pl-chip">{v}<button type="button" aria-label={`Remove ${v}`} title="Remove" onClick={() => removeItem(k, v)}>×</button></span>)}</div>
            <form className="toolbar" style={{ margin: "12px 0 0" }} onSubmit={(e) => { e.preventDefault(); addItem(k); }}>
              <div className="grow field-row"><label className="fl" htmlFor={`pl-${k}`}>New Option</label><input id={`pl-${k}`} className="inp" value={draft[k] ?? ""} onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))} /></div>
              <button className="btn" type="submit"><Icon name="plus" />Add</button>
            </form>
          </section>
        ))}
      </div>
    </>,
    roles: <>{head(term("role").plural, "Labels for what a contact does in the relationship. Mark roles clients should never see as internal.")}<div className="grid">
        <section className="card size-xl">
          <div className="c-h"><span className="dot" /><h3>{term("role").plural}</h3><span className="meta">{roles.length} Options</span><button className="btn sm" onClick={() => setForm("new")}><Icon name="plus" />Add Role</button></div>
          <DataTable tableKey="roles" rows={roles} onRowClick={setForm} bulk={{ table: "contact_roles", noun: "role", nameOf: (r) => r.name }} columns={[
            { key: "name", label: "Role", width: 1.8, render: (r) => <RoleChip role={r} /> },
            { key: "description", label: "What It Means", width: 4, text: (r) => r.description ?? "" },
            { key: "is_key", label: "Key Role", width: 1, text: (r) => (r.is_key ? "Yes" : "No"), render: (r) => r.is_key ? <span className="pill p-att">Yes</span> : <span className="note">—</span> },
            { key: "is_internal", label: "Client Can See", width: 1.2, text: (r) => (r.is_internal ? "No" : "Yes"), render: (r) => r.is_internal ? <span className="pill p-bad">No</span> : <span className="pill p-done">Yes</span> },
          ]} />
          <p className="note" style={{ margin: "10px 0 0" }}>Gold roles are the key ones shown on the company page. Dashed roles are internal only and never show in the Client Portal.</p>
        </section>
      </div></>,
    types: <>{head(`${term("engagement").singular} Types`, `The kinds of work Selah does. Each type has its own discovery questions and default fee.`)}<div className="grid">
        <section className="card size-xl">
          <div className="c-h"><span className="dot" /><h3>{term("engagement").singular} Types</h3><span className="meta">{types.length} Types</span><button className="btn sm" onClick={() => setRec({ table: "engagement_types", title: "Add Engagement Type", initial: { active: true, sort_order: 100 } })}><Icon name="plus" />Add Type</button></div>
          <DataTable tableKey="eng-types" rows={types} bulk={{ table: "engagement_types", noun: { singular: `${term("engagement").singular} Type`, plural: `${term("engagement").singular} Types` }, nameOf: (t) => t.name }} onRowClick={(t) => setRec({ table: "engagement_types", title: `Type: ${t.name}`, initial: t as unknown as Record<string, unknown> & { id: string } })} columns={[
            { key: "name", label: "Type", width: 2.4, render: (t) => <span className="pill" style={{ color: t.color ?? undefined, background: `color-mix(in srgb, ${t.color ?? "var(--sl-blue)"} 15%, transparent)` }}>{t.name}</span>, text: (t) => t.name },
            { key: "description", label: "What It Is", width: 4, text: (t) => t.description ?? "" },
            { key: "default_fee_type", label: "Default Fee", width: 1.3, text: (t) => t.default_fee_type ?? "" },
            { key: "questions", label: "Questions", width: 1, numeric: true, text: (t) => String(questions.filter((q) => q.engagement_type_id === t.id).length) },
          ]} />
        </section>
      </div></>,
    questions: <>{head("Discovery Questions", `Questions per ${term("engagement").inSentence} type. The ${term("question").singular} Library is the full editor, with starting sets per ${term("catalogService").inSentence}.`, <Link className="btn primary" href="/services/questions"><Icon name="edit" />Open {term("question").singular} Library</Link>)}<div className="grid">
        <section className="card size-xl">
          <div className="c-h"><span className="dot" /><h3>Discovery Questions</h3>
            <select className="sel" style={{ width: "auto", minWidth: 220, maxWidth: "100%" }} value={qType} onChange={(e) => setQType(e.target.value)} aria-label="Engagement Type">{types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
            <button className="btn sm" onClick={() => setRec({ table: "discovery_questions", title: "Add Question", initial: { field_type: "text", sort_order: 500 }, fixed: { engagement_type_id: qType } })}><Icon name="plus" />Add Question</button></div>
          <DataTable tableKey="disc-q" rows={questions.filter((q) => q.engagement_type_id === qType)} bulk={{ table: "discovery_questions", noun: { singular: "Discovery Question", plural: "Discovery Questions" }, nameOf: (q) => q.prompt }} onRowClick={(q) => setRec({ table: "discovery_questions", title: "Edit Question", initial: q as unknown as Record<string, unknown> & { id: string }, fixed: { engagement_type_id: q.engagement_type_id } })} columns={[
            { key: "section", label: "Section", width: 1.4 },
            { key: "prompt", label: "Question", width: 4.5 },
            { key: "field_type", label: "Answer Type", width: 1.2, render: (q) => <span className="tag">{q.field_type}</span> },
            { key: "sort_order", label: "Order", width: 0.8, numeric: true, text: (q) => String(q.sort_order), sortValue: (q) => q.sort_order },
          ]} />
        </section>
      </div></>,
    services: <>{head(term("catalogService").plural, "Your services have their own page with scope, timelines and pricing.", <Link className="btn primary" href="/services"><Icon name="layers" />Open {term("catalogService").plural}</Link>)}
      <section className="card size-xl"><div className="c-h"><span className="dot" /><h3>Summary</h3></div>
        <p className="note" style={{ margin: 0 }}>{serviceCount} {term("catalogService").inSentencePlural}, used on {term("proposal").inSentencePlural}, {term("invoice").inSentencePlural} and new {term("engagement").inSentencePlural}.</p></section></>,
    docs: <DocSettingsView part="docs" org={org} library={library} terms={docTerms} />,
    templates: <TemplatesEditor templates={templates} org={org} lookups={docLookups} />,
    clauses: <DocSettingsView part="clauses" org={org} library={library} terms={docTerms} />,
    deletions: <>{head("Deletion Log", `Protected deletes and ${term("company").inSentence} restores. Read-only.`)}<div className="grid"><DeletionLog rows={deletionLog} /></div></>,
    reset: <>{head("Reset Test Data", "Clear out everything you added while testing and start fresh.")}<div className="grid"><ResetTestData companies={resetCompanies} /></div></>,
    account: <>{head("Sign-In & Security", "Your password, Microsoft sign-in and signed-in devices.")}<div className="grid"><SignInSecurityCard variant="admin" back="/settings?s=account" /></div></>,
    appearance: <>{head("Appearance", "How the portal looks on this device. Switch any time; nothing else changes.")}<div className="grid"><AppearanceCard /></div></>,
    integrations: <>{head("Integrations", "Outside services the portal connects to.")}<div className="grid">
      <EmailAccountsCard accounts={emailAccounts} configured={outlookConfigured} log={syncLog} />
      <section className="card size-l"><div className="c-h"><span className="dot" /><h3>Address Lookup</h3><span className="meta">Google Places</span></div><p className="note" style={{ margin: 0 }}>Fills in addresses as you type on {term("location").inSentence} and company forms.</p></section>
      <section className="card size-l"><div className="c-h"><span className="dot" /><h3>Sign-In Emails</h3><span className="meta">Microsoft 365</span></div><p className="note" style={{ margin: 0 }}>Branded sign-in emails are sent from {company().systemEmail}.</p></section>
    </div></>,
  };

  return (
    <>
      <PageHeader eyebrow="Settings" title="Settings" sub="Everything that shapes how the portal works, grouped into sections." />
      <div className="phone-pick">
        <label className="fl" htmlFor="set-pick">Section</label>
        <select id="set-pick" className="sel" value={sec} onChange={(e) => go(e.target.value as SectionKey)}>
          {GROUPS.map(([g, items]) => <optgroup key={g} label={g}>{items.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</optgroup>)}
        </select>
      </div>
      <div className="set">
        <nav className="set-rail" aria-label="Settings Sections">
          {GROUPS.map(([g, items]) => (
            <div key={g} className="set-grp">
              <div className="set-grp-h">{g}</div>
              {items.map(([k, l, n]) => (
                <button key={k} type="button" className={sec === k ? "on" : ""} aria-current={sec === k ? "page" : undefined} onClick={() => go(k)}>
                  <span className="ell">{l}</span>{n !== null && <small>{n}</small>}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="set-pane">{body[sec]}</div>
      </div>
      {rec && <RecordForm table={rec.table} title={rec.title} fields={FORMS[rec.table]} initial={rec.initial} fixed={rec.fixed}
        ctx={{ pickLists, options: { engagement_type_id: typeOpts } }} deletable={!!rec.initial?.id} onClose={() => setRec(null)} />}
      {form && <RecordForm table="contact_roles" title={form === "new" ? "Add Role" : `Role: ${form.name}`} fields={FORMS.contact_roles}
        initial={form === "new" ? { sort_order: 200 } : (form as unknown as Record<string, unknown> & { id: string })} ctx={{ pickLists }} deletable onClose={() => setForm(null)} />}
    </>
  );
}
