"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { KpiTile } from "@/components/ui/KpiTile";
import { DataTable } from "@/components/ui/DataTable";
import { RecordForm } from "@/components/ui/RecordForm";
import { Icon } from "@/components/ui/Icon";
import { CompanyLogo } from "@/components/crm/CompanyLogo";
import { FORMS, STATUSES, STATUS_PILL, INTAKE_FIELDS } from "@/lib/forms";
import { term } from "@/lib/terms";
import type { Company, Contact, Role, PickLists } from "@/lib/types";
import { fullName, fmtDate } from "@/lib/types";

export const intakePct = (c: Company) => {
  const filled = INTAKE_FIELDS.filter((k) => { const v = (c as Record<string, unknown>)[k]; return Array.isArray(v) ? v.length > 0 : v != null && v !== ""; }).length;
  return Math.round((filled / INTAKE_FIELDS.length) * 100);
};

export function CompaniesView({ companies, contacts, roles, pickLists, logos, openNew = false }: { companies: Company[]; contacts: Contact[]; roles: Role[]; pickLists: PickLists; logos: Record<string, string>; openNew?: boolean }) {
  const [q, setQ] = useState(""); const [status, setStatus] = useState(""); const [industry, setIndustry] = useState("");
  const [adding, setAdding] = useState(openNew);
  const router = useRouter();
  const co = term("company");
  const poc = roles.find((r) => r.name === "Primary POC");
  const pocOf = (c: Company) => contacts.find((x) => x.company_id === c.id && poc && x.role_ids.includes(poc.id));
  const rows = useMemo(() => companies.filter((c) =>
    (!status || c.status === status) && (!industry || c.industry === industry) &&
    (!q || [c.name, c.legal_name, c.dba, c.website, c.industry, ...c.aliases, ...c.tags].join(" ").toLowerCase().includes(q.toLowerCase())),
  ), [companies, q, status, industry]);
  const monthAgo = Date.now() - 30 * 864e5;
  const newThisMonth = companies.filter((c) => new Date(c.created_at).getTime() > monthAgo).length;

  return (
    <>
      <PageHeader eyebrow="CRM" title={co.plural} sub="Every business you work with or are talking to, with everything you collect about them."
        actions={<button className="btn primary shimmer" onClick={() => setAdding(true)}><Icon name="plus" />New {co.singular}</button>} />
      <div className="kpis">
        <KpiTile title={`Total ${co.plural}`} value={companies.length} delta={newThisMonth ? `▲ ${newThisMonth} This Month` : undefined} back={`Every ${co.inSentence} record in the CRM, from leads to former clients.`} />
        <KpiTile title="Active Clients" value={companies.filter((c) => c.status === "Client").length} color="var(--sl-lime)" back={`${co.plural} with a signed ${term("engagement").inSentence} right now.`} />
        <KpiTile title="Open Prospects" value={companies.filter((c) => ["Lead", "Prospect"].includes(c.status)).length} color="var(--sl-blue-soft)" back="Leads and prospects you have not closed or ruled out." />
        <KpiTile title="Intake Complete" value={`${companies.filter((c) => intakePct(c) === 100).length} Of ${companies.length}`} back={`How many ${co.inSentencePlural} have every standard intake field filled in.`} />
      </div>
      <div className="toolbar">
        <div className="grow field-row"><label className="fl" htmlFor="coq">Search {co.plural}</label><input id="coq" className="inp" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, DBA, other names, domain, industry or tag" /></div>
        <div className="field-row"><label className="fl" htmlFor="cos">Status</label><select id="cos" className="sel" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All Statuses</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></div>
        <div className="field-row"><label className="fl" htmlFor="coi">Industry</label><select id="coi" className="sel" value={industry} onChange={(e) => setIndustry(e.target.value)}><option value="">All Industries</option>{[...new Set(companies.map((c) => c.industry).filter(Boolean))].map((s) => <option key={s!}>{s}</option>)}</select></div>
      </div>
      <DataTable tableKey="companies" rows={rows} onRowClick={(c) => router.push(`/companies/${c.id}`)}
        empty={companies.length ? `No ${co.inSentencePlural} match these filters.` : `No ${co.inSentencePlural} yet. Use New ${co.singular} to add your first one.`}
        columns={[
          { key: "name", label: co.singular, width: 3, text: (c) => c.name, render: (c) => <div className="cellrow"><CompanyLogo company={c} url={logos[c.id]} /><div style={{ minWidth: 0 }}><div className="ell" style={{ fontWeight: 600 }}>{c.name}</div>{c.dba && <div className="ell note">DBA {c.dba}</div>}</div></div> },
          { key: "status", label: "Status", width: 1.3, render: (c) => <span className={`pill ${STATUS_PILL[c.status]}`}>{c.status}</span> },
          { key: "industry", label: "Industry", width: 2, text: (c) => c.industry ?? "" },
          { key: "employee_count", label: "Employees", width: 1.1, numeric: true, text: (c) => c.employee_count?.toString() ?? "—", sortValue: (c) => c.employee_count ?? -1 },
          { key: "poc", label: "Primary POC", width: 1.7, text: (c) => { const p = pocOf(c); return p ? fullName(p) : "None"; }, render: (c) => { const p = pocOf(c); return p ? fullName(p) : <span className="pill p-att">Needs A POC</span>; } },
          { key: "intake", label: "Intake", width: 1.1, numeric: true, text: (c) => `${intakePct(c)}%`, sortValue: (c) => intakePct(c), render: (c) => <span className={`pill ${intakePct(c) === 100 ? "p-done" : "p-att"}`}>{intakePct(c)}%</span> },
          { key: "updated_at", label: "Last Updated", width: 1.5, text: (c) => fmtDate(c.updated_at), sortValue: (c) => c.updated_at, render: (c) => <span className="mono">{fmtDate(c.updated_at)}</span> },
        ]} />
      {adding && (
        <RecordForm table="companies" title={`New ${co.singular}`} fields={FORMS.companies.filter((f) => ["name", "website", "status", "lead_source", "industry", "main_phone", "description"].includes(f.name))}
          initial={{ status: "Lead" }} ctx={{ pickLists }} onClose={() => setAdding(false)}
          afterSave={(id) => router.push(`/companies/${id}`)} />
      )}
    </>
  );
}
