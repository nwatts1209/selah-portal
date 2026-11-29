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
import type { PickLists, Role } from "@/lib/types";

const LISTS: [string, string][] = [
  ["industry", "Industries"], ["domain_used_for", "Domain Uses"], ["billing_frequency", "Billing Frequencies"],
  ["note_category", "Research Note Categories"], ["service_category", "Bill & Service Categories"], ["lead_source", "Lead Sources"],
  ["revenue_range", "Revenue Ranges"], ["ownership_type", "Ownership Types"], ["entity_type", "Entity Types"], ["location_type", "Location Types"],
];

export function SettingsView({ roles, pickLists }: { roles: Role[]; pickLists: PickLists }) {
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
      <PageHeader eyebrow="Settings" title="Pick Lists" sub="The choices that show up in drop-downs. Add new options any time." />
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
      {form && <RecordForm table="contact_roles" title={form === "new" ? "Add Role" : `Role: ${form.name}`} fields={FORMS.contact_roles}
        initial={form === "new" ? { sort_order: 200 } : (form as unknown as Record<string, unknown> & { id: string })} ctx={{ pickLists }} deletable onClose={() => setForm(null)} />}
    </>
  );
}
