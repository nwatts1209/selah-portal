"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { DataTable } from "@/components/ui/DataTable";
import { RecordForm } from "@/components/ui/RecordForm";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { RoleChip } from "@/components/crm/ContactForm";
import { FORMS, STATUSES, STATUS_PILL } from "@/lib/forms";
import { saveRecord } from "@/lib/actions";
import type { CatalogService, EngagementType, PickLists, Question, Role } from "@/lib/types";
import { money } from "@/lib/types";
import Link from "next/link";

const LISTS: [string, string][] = [
  ["industry", "Industries"], ["domain_used_for", "Domain Uses"], ["billing_frequency", "Billing Frequencies"],
  ["note_category", "Research Note Categories"], ["service_category", "Bill & Service Categories"], ["lead_source", "Lead Sources"],
  ["revenue_range", "Revenue Ranges"], ["ownership_type", "Ownership Types"], ["entity_type", "Entity Types"], ["location_type", "Location Types"],
];

export function SettingsView({ roles, pickLists, types, questions, services }: { roles: Role[]; pickLists: PickLists; types: EngagementType[]; questions: Question[]; services: CatalogService[] }) {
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
  return (
    <>
      <PageHeader eyebrow="Settings" title="Settings" sub="Pick lists, engagement types, discovery questions, services and document letterhead."
        actions={<Link className="btn" href="/settings/documents"><Icon name="doc" />Document Studio Settings</Link>} />
      <div className="grid" style={{ marginBottom: "var(--sl-gap)" }}>
        <section className="card size-xl">
          <div className="c-h"><span className="dot" /><h3>Engagement Types</h3><span className="meta">{types.length} Types</span><button className="btn sm" onClick={() => setRec({ table: "engagement_types", title: "Add Engagement Type", initial: { active: true, sort_order: 100 } })}><Icon name="plus" />Add Type</button></div>
          <DataTable tableKey="eng-types" rows={types} onRowClick={(t) => setRec({ table: "engagement_types", title: `Type: ${t.name}`, initial: t as unknown as Record<string, unknown> & { id: string } })} columns={[
            { key: "name", label: "Type", width: 2.4, render: (t) => <span className="pill" style={{ color: t.color ?? undefined, background: `color-mix(in srgb, ${t.color ?? "var(--sl-blue)"} 15%, transparent)` }}>{t.name}</span>, text: (t) => t.name },
            { key: "description", label: "What It Is", width: 4, text: (t) => t.description ?? "" },
            { key: "default_fee_type", label: "Default Fee", width: 1.3, text: (t) => t.default_fee_type ?? "" },
            { key: "questions", label: "Questions", width: 1, numeric: true, text: (t) => String(questions.filter((q) => q.engagement_type_id === t.id).length) },
          ]} />
        </section>
        <section className="card size-xl">
          <div className="c-h"><span className="dot" /><h3>Discovery Questions</h3>
            <select className="sel" style={{ width: "auto", minWidth: 220, maxWidth: "100%" }} value={qType} onChange={(e) => setQType(e.target.value)} aria-label="Engagement Type">{types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
            <button className="btn sm" onClick={() => setRec({ table: "discovery_questions", title: "Add Question", initial: { field_type: "text", sort_order: 500 }, fixed: { engagement_type_id: qType } })}><Icon name="plus" />Add Question</button></div>
          <DataTable tableKey="disc-q" rows={questions.filter((q) => q.engagement_type_id === qType)} onRowClick={(q) => setRec({ table: "discovery_questions", title: "Edit Question", initial: q as unknown as Record<string, unknown> & { id: string }, fixed: { engagement_type_id: q.engagement_type_id } })} columns={[
            { key: "section", label: "Section", width: 1.4 },
            { key: "prompt", label: "Question", width: 4.5 },
            { key: "field_type", label: "Answer Type", width: 1.2, render: (q) => <span className="tag">{q.field_type}</span> },
            { key: "sort_order", label: "Order", width: 0.8, numeric: true, text: (q) => String(q.sort_order), sortValue: (q) => q.sort_order },
          ]} />
        </section>
        <section className="card size-xl">
          <div className="c-h"><span className="dot" /><h3>Services Catalog</h3><span className="meta">Used On Proposals &amp; Invoices</span><button className="btn sm" onClick={() => setRec({ table: "services", title: "Add Service", initial: { unit: "Each", active: true } })}><Icon name="plus" />Add Service</button></div>
          <DataTable tableKey="services-cat" rows={services} onRowClick={(sv) => setRec({ table: "services", title: `Service: ${sv.name}`, initial: sv as unknown as Record<string, unknown> & { id: string } })} columns={[
            { key: "name", label: "Service", width: 2.6, render: (sv) => <b className="ell">{sv.name}</b>, text: (sv) => sv.name },
            { key: "code", label: "Code", width: 1, text: (sv) => sv.code ?? "", render: (sv) => <span className="mono">{sv.code}</span> },
            { key: "type", label: "Engagement Type", width: 1.8, text: (sv) => types.find((t) => t.id === sv.engagement_type_id)?.short_name ?? "Any" },
            { key: "unit", label: "Unit", width: 0.9, text: (sv) => sv.unit ?? "" },
            { key: "default_rate", label: "Rate", width: 1, numeric: true, text: (sv) => sv.default_rate == null ? "—" : sv.default_rate < 10 ? `$${Number(sv.default_rate).toFixed(2)}` : money(sv.default_rate), sortValue: (sv) => Number(sv.default_rate ?? 0) },
            { key: "active", label: "Active", width: 0.9, text: (sv) => (sv.active ? "Yes" : "No"), render: (sv) => sv.active ? <span className="pill p-done">Yes</span> : <span className="pill p-mute">No</span> },
          ]} />
        </section>
      </div>
      <div className="grid">
        <section className="card size-xl">
          <div className="c-h"><span className="dot" /><h3>Contact Roles</h3><span className="meta">{roles.length} Options</span><button className="btn sm" onClick={() => setForm("new")}><Icon name="plus" />Add Role</button></div>
          <DataTable tableKey="roles" rows={roles} onRowClick={setForm} columns={[
            { key: "name", label: "Role", width: 1.8, render: (r) => <RoleChip role={r} /> },
            { key: "description", label: "What It Means", width: 4, text: (r) => r.description ?? "" },
            { key: "is_key", label: "Key Role", width: 1, text: (r) => (r.is_key ? "Yes" : "No"), render: (r) => r.is_key ? <span className="pill p-att">Yes</span> : <span className="note">—</span> },
            { key: "is_internal", label: "Client Can See", width: 1.2, text: (r) => (r.is_internal ? "No" : "Yes"), render: (r) => r.is_internal ? <span className="pill p-bad">No</span> : <span className="pill p-done">Yes</span> },
          ]} />
          <p className="note" style={{ margin: "10px 0 0" }}>Gold roles are the key ones shown on the company page. Dashed roles are internal only and never show in the Client Portal.</p>
        </section>
        <section className="card size-l" style={{ "--c": "var(--sl-blue-soft)" } as React.CSSProperties}>
          <div className="c-h"><span className="dot" /><h3>Company Statuses</h3><span className="meta">Fixed</span></div>
          <div className="chips">{STATUSES.map((s) => <span key={s} className={`pill ${STATUS_PILL[s]}`}>{s}</span>)}</div>
        </section>
        {LISTS.map(([k, label]) => (
          <section key={k} className="card size-l" style={{ "--c": "var(--sl-blue-soft)" } as React.CSSProperties}>
            <div className="c-h"><span className="dot" /><h3>{label}</h3><span className="meta">{pickLists[k]?.length ?? 0} Options</span></div>
            <div className="chips">{(pickLists[k] ?? []).map((v) => <span key={v} className="tag">{v}</span>)}</div>
            <form className="toolbar" style={{ margin: "12px 0 0" }} onSubmit={(e) => { e.preventDefault(); addItem(k); }}>
              <div className="grow field-row"><label className="fl" htmlFor={`pl-${k}`}>New Option</label><input id={`pl-${k}`} className="inp" value={draft[k] ?? ""} onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))} /></div>
              <button className="btn" type="submit"><Icon name="plus" />Add</button>
            </form>
          </section>
        ))}
      </div>
      {rec && <RecordForm table={rec.table} title={rec.title} fields={FORMS[rec.table]} initial={rec.initial} fixed={rec.fixed}
        ctx={{ pickLists, options: { engagement_type_id: typeOpts } }} deletable={!!rec.initial?.id} onClose={() => setRec(null)} />}
      {form && <RecordForm table="contact_roles" title={form === "new" ? "Add Role" : `Role: ${form.name}`} fields={FORMS.contact_roles}
        initial={form === "new" ? { sort_order: 200 } : (form as unknown as Record<string, unknown> & { id: string })} ctx={{ pickLists }} deletable onClose={() => setForm(null)} />}
    </>
  );
}
