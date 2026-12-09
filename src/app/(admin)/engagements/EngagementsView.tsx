"use client";
import { CompanyName, companyText } from "@/components/crm/CompanyName";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { KpiTile } from "@/components/ui/KpiTile";
import { KpiGroup } from "@/components/ui/DetailsPanel";
import { engagementRow } from "@/lib/details";
import { DataTable } from "@/components/ui/DataTable";
import { Pipeline } from "@/components/ui/Pipeline";
import { Icon } from "@/components/ui/Icon";
import { StartEngagement } from "@/components/engagement-flow/StartEngagement";
import { linkCalculation } from "@/lib/tools/actions";
import { term } from "@/lib/terms";
import type { CompanyLite, Contact, Engagement, EngagementType, PickLists, Role } from "@/lib/types";
import { STAGES, money, fmtDate } from "@/lib/types";

export const STATUS_PILL_E: Record<string, string> = { Active: "p-info", "On Hold": "p-att", Complete: "p-done", Lost: "p-mute" };
export function feeText(e: Pick<Engagement, "fee_type" | "fee_amount" | "hourly_rate" | "contingency_pct">) {
  if (e.fee_type === "Contingency") return e.contingency_pct ? `${e.contingency_pct}% Of Savings` : "Contingency";
  if (e.fee_type === "Hourly") return e.hourly_rate ? `${money(e.hourly_rate)}/Hr` : "Hourly";
  if (e.fee_amount) return `${money(e.fee_amount)}${e.fee_type === "Retainer" ? "/Mo" : ""}`;
  return e.fee_type ?? "—";
}
/** Rough expected value used for pipeline totals. */
export function expectedValue(e: Engagement) {
  if (e.fee_type === "Contingency") return (e.estimated_savings ?? 0) * ((e.contingency_pct ?? 0) / 100);
  if (e.fee_type === "Hourly") return (e.hourly_rate ?? 0) * (e.estimated_hours ?? 0);
  return e.fee_amount ?? 0;
}

export function EngagementsView({ engagements, types, companies, contacts, roles = [], pickLists, findings, tasks, initialStage, openNew, newCompany, newType = null, fromCalc = null }: {
  engagements: Engagement[]; types: EngagementType[]; companies: CompanyLite[]; contacts: Contact[]; roles?: Role[]; pickLists: PickLists;
  findings: { engagement_id: string; annual_impact: number | null; status: string }[]; tasks: { id?: string; title?: string; engagement_id: string; status: string; due_date: string | null; client_action?: boolean }[];
  initialStage: string | null; openNew: boolean; newCompany: string | null;
  /** From a Recommended Solution: preselect the engagement type and link the calculation once saved. */
  newType?: string | null; fromCalc?: string | null;
}) {
  const [stage, setStage] = useState<string | null>(initialStage);
  const [q, setQ] = useState(""); const [type, setType] = useState(""); const [status, setStatus] = useState("Active");
  const [adding, setAdding] = useState(openNew);
  const router = useRouter();
  const eng = term("engagement"), co = term("company");
  const typeById = Object.fromEntries(types.map((t) => [t.id, t]));
  const coById = Object.fromEntries(companies.map((c) => [c.id, c]));
  const savings = (id: string) => findings.filter((f) => f.engagement_id === id && f.status !== "Declined").reduce((a, f) => a + Number(f.annual_impact ?? 0), 0);

  const base = engagements.filter((e) => (!status || e.status === status) && (!type || e.engagement_type_id === type) &&
    (!q || [e.name, coById[e.company_id]?.name, typeById[e.engagement_type_id ?? ""]?.name].join(" ").toLowerCase().includes(q.toLowerCase())));
  const rows = useMemo(() => base.filter((e) => !stage || e.stage === stage), [base, stage]);
  const counts = Object.fromEntries(STAGES.map((s) => [s, base.filter((e) => e.stage === s).length]));
  const values = Object.fromEntries(STAGES.map((s) => [s, base.filter((e) => e.stage === s).reduce((a, e) => a + expectedValue(e), 0)]));
  const active = engagements.filter((e) => e.status === "Active");
  const pipelineValue = active.filter((e) => ["Lead", "Proposal"].includes(e.stage)).reduce((a, e) => a + expectedValue(e), 0);
  const weekOut = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
  const dueSoon = tasks.filter((t) => t.status !== "Done" && t.due_date && t.due_date <= weekOut).length;
  const identified = active.reduce((a, e) => a + savings(e.id), 0);

  return (
    <>
      <PageHeader eyebrow="Work" title={eng.plural} sub={`Every ${term("catalogService").inSentence} a client has bought or is considering, from first call to closed.`}
        actions={<button className="btn primary shimmer" onClick={() => setAdding(true)}><Icon name="plus" />New {eng.singular}</button>} />
      <KpiGroup>
        <KpiTile title={`Active ${eng.plural}`} value={active.length} back={`${eng.plural} with status Active, in any stage.`}
          details={() => ({ rows: active.map((e) => engagementRow(e, coById[e.company_id]?.name)), groups: [...STAGES] })} />
        <KpiTile title="Pipeline Value" value={money(pipelineValue)} color="var(--sl-blue-soft)" back="Expected fees from active Leads and Proposals. Contingency uses estimated savings × your %."
          details={() => { const p = active.filter((e) => ["Lead", "Proposal"].includes(e.stage)).map((e) => ({ e, v: expectedValue(e) })).sort((a, b) => b.v - a.v); const max = Math.max(1, ...p.map((x) => x.v));
            return { sub: `${p.length} Open`, rows: p.map(({ e, v }) => engagementRow(e, coById[e.company_id]?.name, { value: v, max })), empty: "No open Leads or Proposals." }; }} />
        <KpiTile title="Savings Identified" value={money(identified)} color="var(--sl-lime)" back={`Yearly $ impact of ${term("finding").inSentencePlural} on active ${eng.inSentencePlural} (not counting declined ones).`}
          details={() => { const r = active.map((e) => ({ e, v: savings(e.id), n: findings.filter((f) => f.engagement_id === e.id && f.status !== "Declined").length })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v); const max = Math.max(1, ...r.map((x) => x.v));
            return { sub: `${r.length} ${r.length === 1 ? eng.singular : eng.plural}`, rows: r.map(({ e, v, n }) => ({ ...engagementRow(e, coById[e.company_id]?.name, { value: v, max }), value: `${money(v)}/Yr`, valueColor: "var(--sl-lime)", sub: `${coById[e.company_id]?.name ?? ""} · ${n} ${n === 1 ? term("finding").singular : term("finding").plural}`, href: `/engagements/${e.id}?tab=findings` })), empty: `No ${term("finding").inSentencePlural} with $ impact yet.` }; }} />
        <KpiTile title={`${term("task").plural} Due This Week`} value={dueSoon} color={dueSoon ? "var(--sl-red)" : "var(--sl-yellow-ink)"} back={`Open ${term("task").inSentencePlural} due in the next 7 days or already overdue.`}
          details={() => { const today = new Date().toISOString().slice(0, 10); const engById = Object.fromEntries(engagements.map((e) => [e.id, e]));
            const list = tasks.filter((t) => t.status !== "Done" && t.due_date && t.due_date <= weekOut).sort((a, b) => (a.due_date ?? "").localeCompare(b.due_date ?? ""));
            return { rows: list.map((t, i) => { const e = engById[t.engagement_id]; const late = (t.due_date ?? "") < today; const who = coById[e?.company_id ?? ""]?.name;
              return { id: t.id ?? `t${i}`, title: t.title ?? term("task").singular, sub: [who ?? e?.name, `Due ${fmtDate(t.due_date)}`].filter(Boolean).join(" · "), pill: late ? { text: "Late", tone: "red" as const } : t.client_action ? { text: "Client", tone: "gold" as const } : { text: t.status }, group: late ? "Late" : "This Week", href: `/engagements/${t.engagement_id}?tab=tasks` }; }),
              groups: ["Late", "This Week"], empty: `Nothing due this week.` }; }} />
      </KpiGroup>
      <section className="card" style={{ marginBottom: "var(--sl-gap)" }}>
        <div className="c-h"><span className="dot" /><h3>Where Every {eng.singular} Stands</h3><span className="meta">{stage ? `Showing ${stage}` : "Click A Stage To Filter"}</span></div>
        <Pipeline stages={STAGES} counts={counts} values={values} active={stage} onPick={setStage} title={`Where Every ${eng.singular} Stands`} />
      </section>
      <div className="toolbar">
        <div className="grow field-row"><label className="fl" htmlFor="eq">Search {eng.plural}</label><input id="eq" className="inp" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Name, ${co.inSentence} or type`} /></div>
        <div className="field-row"><label className="fl" htmlFor="et">Type</label><select id="et" className="sel" value={type} onChange={(e) => setType(e.target.value)}><option value="">All Types</option>{types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
        <div className="field-row"><label className="fl" htmlFor="es">Status</label><select id="es" className="sel" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All Statuses</option>{["Active", "On Hold", "Complete", "Lost"].map((s) => <option key={s}>{s}</option>)}</select></div>
      </div>
      <DataTable tableKey="engagements" rows={rows} onRowClick={(e) => router.push(`/engagements/${e.id}`)}
        bulk={{ table: "engagements", noun: "engagement", nameOf: (e) => e.name, ctx: { pickLists, options: { engagement_type_id: types.map((t) => ({ value: t.id, label: t.name })) } } }}
        empty={engagements.length ? `No ${eng.inSentencePlural} match these filters.` : `No ${eng.inSentencePlural} yet. Use New ${eng.singular} to add your first one.`}
        columns={[
          { key: "name", label: eng.singular, width: 3, render: (e) => <span className="ell" style={{ fontWeight: 600 }}>{e.name}</span>, text: (e) => e.name },
          { key: "company", label: co.singular, width: 2, text: (e) => companyText(coById[e.company_id]), render: (e) => <CompanyName company={coById[e.company_id]} fallback="" /> },
          { key: "type", label: "Type", width: 1.7, text: (e) => typeById[e.engagement_type_id ?? ""]?.short_name ?? "", render: (e) => { const t = typeById[e.engagement_type_id ?? ""]; return t ? <span className="pill" style={{ color: t.color ?? undefined, background: `color-mix(in srgb, ${t.color ?? "var(--sl-blue)"} 15%, transparent)` }}>{t.short_name}</span> : "—"; } },
          { key: "stage", label: "Stage", width: 1.5, sortValue: (e) => STAGES.indexOf(e.stage as typeof STAGES[number]), render: (e) => <span className={`pill ${e.stage === "Closed" ? "p-done" : "p-att"}`}>{e.stage}</span> },
          { key: "status", label: "Status", width: 1.1, render: (e) => <span className={`pill ${STATUS_PILL_E[e.status]}`}>{e.status}</span> },
          { key: "fee", label: "Fee", width: 1.5, text: feeText, sortValue: expectedValue },
          { key: "savings", label: "Savings Found", width: 1.4, numeric: true, text: (e) => money(savings(e.id) || null), sortValue: (e) => savings(e.id) },
          { key: "target_end_date", label: "Target End", width: 1.4, text: (e) => fmtDate(e.target_end_date), sortValue: (e) => e.target_end_date ?? "9", render: (e) => <span className="mono">{fmtDate(e.target_end_date)}</span> },
        ]} />
      {adding && <StartEngagement initialCompanyId={newCompany} companies={companies} contacts={contacts} roles={roles} pickLists={pickLists} presetTypeId={newType}
        onClose={() => setAdding(false)} onCreated={async (list) => {
          if (fromCalc && list[0]) await linkCalculation(fromCalc, list[0].id);
          if (list.length === 1) router.push(`/engagements/${list[0].id}`); else { setAdding(false); router.refresh(); }
        }} />}
    </>
  );
}
