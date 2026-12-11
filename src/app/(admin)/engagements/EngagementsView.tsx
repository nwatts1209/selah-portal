"use client";
import { CompanyName, companyText } from "@/components/crm/CompanyName";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { IdCard } from "@/components/ui/RecordLayout";
import { PageBoard, listTile, usePageBoard } from "@/components/ui/PageBoard";
import { SplitList, useWide } from "@/components/ui/SplitList";
import type { TileDef } from "@/components/ui/Tiles";
import { CompanyLogo } from "@/components/crm/CompanyLogo";
import Link from "next/link";
import { KpiTile } from "@/components/ui/KpiTile";
import { engagementRow } from "@/lib/details";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Pipeline } from "@/components/ui/Pipeline";
import { Icon } from "@/components/ui/Icon";
import { StartEngagement } from "@/components/engagement-flow/StartEngagement";
import { linkCalculation } from "@/lib/tools/actions";
import { term } from "@/lib/terms";
import type { CompanyLite, Contact, Engagement, EngagementType, PickLists, Role } from "@/lib/types";
import { STAGES, money, fmtDate } from "@/lib/types";
import { journey, stagePlan, type Journey } from "@/lib/journey";
import { TelemetryBlade } from "@/components/crm/CrmBlocks";
import { useStudio } from "@/lib/useStudio";
import { Mono, StageBlade, StagePill, monoOf, stageColor } from "@/components/studio/Studio";
import { kMoney } from "@/components/studio/StudioList";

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

export function EngagementsView({ engagements, types, companies, contacts, roles = [], pickLists, findings, tasks, initialStage, openNew, newCompany, newType = null, fromCalc = null, history = [] }: {
  /** Stage history for the Telemetry Blade on each row. */
  history?: { engagement_id: string; stage: string; entered_at: string }[];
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
  const board = usePageBoard();
  const eng = term("engagement"), co = term("company");
  const typeById = Object.fromEntries(types.map((t) => [t.id, t]));
  const coById = Object.fromEntries(companies.map((c) => [c.id, c]));
  const savings = (id: string) => findings.filter((f) => f.engagement_id === id && f.status !== "Declined").reduce((a, f) => a + Number(f.annual_impact ?? 0), 0);

  const base = engagements.filter((e) => (!status || e.status === status) && (!type || e.engagement_type_id === type) &&
    (!q || [e.name, coById[e.company_id]?.name, typeById[e.engagement_type_id ?? ""]?.name].join(" ").toLowerCase().includes(q.toLowerCase())));
  const [track, setTrack] = useState<"all" | "on" | "behind" | "waiting">("all");
  const todayIso = new Date().toISOString().slice(0, 10);
  const journeys = useMemo(() => Object.fromEntries(engagements.map((e) => [e.id, journey(e.stage, history.filter((h) => h.engagement_id === e.id), todayIso, stagePlan(e.start_date, e.target_end_date))])) as Record<string, Journey>, [engagements, history, todayIso]);
  const isBehind = (e: Engagement) => e.stage !== "Closed" && ((journeys[e.id]?.overrun ?? 0) > 0 || (!!e.target_end_date && e.target_end_date < todayIso));
  const isWaiting = (e: Engagement) => tasks.some((t) => t.engagement_id === e.id && t.status !== "Done" && (t.client_action || t.status === "Waiting On Client"));
  const rows = useMemo(() => base.filter((e) => (!stage || e.stage === stage) && (track === "all" || (track === "behind" ? isBehind(e) : track === "waiting" ? isWaiting(e) : !isBehind(e)))), [base, stage, track, journeys]); // eslint-disable-line react-hooks/exhaustive-deps
  const counts = Object.fromEntries(STAGES.map((s) => [s, base.filter((e) => e.stage === s).length]));
  const values = Object.fromEntries(STAGES.map((s) => [s, base.filter((e) => e.stage === s).reduce((a, e) => a + expectedValue(e), 0)]));
  const active = engagements.filter((e) => e.status === "Active");
  const pipelineValue = active.filter((e) => ["Lead", "Proposal"].includes(e.stage)).reduce((a, e) => a + expectedValue(e), 0);
  const weekOut = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
  const dueSoon = tasks.filter((t) => t.status !== "Done" && t.due_date && t.due_date <= weekOut).length;
  const identified = active.reduce((a, e) => a + savings(e.id), 0);

  // List + preview (Forge CRM mockup): on wide screens a row shows in the preview pane; elsewhere it opens the page.
  const wide = useWide();
  const studioOn = useStudio();
  const [sel, setSel] = useState<string | null>(null);
  const picked = rows.find((e) => e.id === sel) ?? (wide ? rows[0] : undefined);
  const today = new Date().toISOString().slice(0, 10);
  const openTasks = (id: string) => tasks.filter((t) => t.engagement_id === id && t.status !== "Done");
  const booked = active.reduce((a, e) => a + expectedValue(e), 0);
  const keyTiles: TileDef[] = [
    { id: "active", title: `Active ${eng.plural}`, bare: true, w: 6, body: <KpiTile title={`Active ${eng.plural}`} value={active.length} back={`${eng.plural} with status Active, in any stage.`}
      details={() => ({ rows: active.map((e) => engagementRow(e, coById[e.company_id]?.name)), groups: [...STAGES] })} /> },
    { id: "pipeline", title: "Pipeline Value", bare: true, w: 6, body: <KpiTile title="Pipeline Value" value={money(pipelineValue)} color="var(--sl-blue-soft)" back="Expected fees from active Leads and Proposals."
      details={() => { const p = active.filter((e) => ["Lead", "Proposal"].includes(e.stage)).map((e) => ({ e, v: expectedValue(e) })).sort((a, b) => b.v - a.v); const max = Math.max(1, ...p.map((x) => x.v));
        return { sub: `${p.length} Open`, rows: p.map(({ e, v }) => engagementRow(e, coById[e.company_id]?.name, { value: v, max })), empty: "No open Leads or Proposals." }; }} /> },
    { id: "savings", title: "Savings Identified", bare: true, w: 6, body: <KpiTile title="Savings Identified" value={money(identified)} color="var(--sl-lime)" back={`Yearly $ impact of ${term("finding").inSentencePlural} on active ${eng.inSentencePlural}, not counting declined.`}
      details={() => { const r = active.map((e) => ({ e, v: savings(e.id), n: findings.filter((f) => f.engagement_id === e.id && f.status !== "Declined").length })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v); const max = Math.max(1, ...r.map((x) => x.v));
        return { sub: `${r.length} ${r.length === 1 ? eng.singular : eng.plural}`, rows: r.map(({ e, v, n }) => ({ ...engagementRow(e, coById[e.company_id]?.name, { value: v, max }), value: `${money(v)}/Yr`, valueColor: "var(--sl-lime)", sub: `${coById[e.company_id]?.name ?? ""} · ${n} ${n === 1 ? term("finding").singular : term("finding").plural}`, href: `/engagements/${e.id}?tab=findings` })), empty: `No ${term("finding").inSentencePlural} with $ impact yet.` }; }} /> },
    { id: "due", title: `${term("task").plural} Due This Week`, bare: true, w: 6, body: <KpiTile title={`${term("task").plural} Due This Week`} value={dueSoon} color={dueSoon ? "var(--sl-red)" : "var(--sl-yellow-ink)"} back={`Open ${term("task").inSentencePlural} due in the next 7 days or overdue.`}
      details={() => { const engById = Object.fromEntries(engagements.map((e) => [e.id, e]));
        const list = tasks.filter((t) => t.status !== "Done" && t.due_date && t.due_date <= weekOut).sort((a, b) => (a.due_date ?? "").localeCompare(b.due_date ?? ""));
        return { rows: list.map((t, i) => { const e = engById[t.engagement_id]; const late = (t.due_date ?? "") < today; const who = coById[e?.company_id ?? ""]?.name;
          return { id: t.id ?? `t${i}`, title: t.title ?? term("task").singular, sub: [who ?? e?.name, `Due ${fmtDate(t.due_date)}`].filter(Boolean).join(" · "), pill: late ? { text: "Late", tone: "red" as const } : t.client_action ? { text: "Client", tone: "gold" as const } : { text: t.status }, group: late ? "Late" : "This Week", href: `/engagements/${t.engagement_id}?tab=tasks` }; }),
          groups: ["Late", "This Week"], empty: `Nothing due this week.` }; }} /> },
    { id: "booked", title: "Active Fees", bare: true, w: 6, startHidden: true, body: <KpiTile title="Active Fees" value={money(booked)} color="var(--sl-yellow-ink)" back={`Expected fees across every active ${eng.inSentence}.`}
      details={() => { const r = active.map((e) => ({ e, v: expectedValue(e) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v); const max = Math.max(1, ...r.map((x) => x.v));
        return { rows: r.map(({ e, v }) => engagementRow(e, coById[e.company_id]?.name, { value: v, max })), empty: "No fees yet." }; }} /> },
  ];
  const columns: Column<Engagement>[] = [
    { key: "name", label: eng.singular, width: 3, text: (e) => [e.name, companyText(coById[e.company_id])].filter(Boolean).join(" · "), sortValue: (e) => e.name.toLowerCase(),
      render: (e) => <div className="pcell"><div><b className="ell">{e.name}</b><small className="ell"><CompanyName company={coById[e.company_id]} fallback="" /></small></div></div> },
    { key: "type", label: "Type", width: 1.5, text: (e) => typeById[e.engagement_type_id ?? ""]?.short_name ?? "", render: (e) => { const t = typeById[e.engagement_type_id ?? ""]; return t ? <span className="pill" style={{ color: t.color ?? undefined, background: `color-mix(in srgb, ${t.color ?? "var(--sl-blue)"} 15%, transparent)` }}>{t.short_name}</span> : "—"; } },
    { key: "stage", label: "Progress", width: 2.4, text: (e) => e.stage, sortValue: (e) => STAGES.indexOf(e.stage as typeof STAGES[number]),
      render: (e) => { const j = journeys[e.id]; const late = isBehind(e); return <div className="crm-erow-p"><span className={`pill ${e.stage === "Closed" ? "p-done" : late ? "p-bad" : "p-att"}`}>{e.stage}{late ? " · Behind" : ""}</span>{j && <TelemetryBlade j={j} pct={j.stages[j.current].planDays ? Math.min(100, ((j.daysInStage ?? 0) / j.stages[j.current].planDays) * 100) : 0} />}</div>; } },
    { key: "fee", label: "Fee", width: 1.4, text: feeText, sortValue: expectedValue },
    { key: "savings", label: "Savings Found", width: 1.4, numeric: true, text: (e) => money(savings(e.id) || null), sortValue: (e) => savings(e.id) },
    { key: "target_end_date", label: "Target End", width: 1.4, text: (e) => fmtDate(e.target_end_date), sortValue: (e) => e.target_end_date ?? "9", render: (e) => <span className="mono">{fmtDate(e.target_end_date)}</span> },
  ];

  // Supporting tiles: what is due soon and the newest work.
  const engById = Object.fromEntries(engagements.map((e) => [e.id, e]));
  const dueRows = tasks.filter((t) => t.status !== "Done" && t.due_date && t.due_date <= weekOut).sort((a, b) => (a.due_date ?? "").localeCompare(b.due_date ?? ""))
    .map((t, i) => { const e = engById[t.engagement_id]; const late = (t.due_date ?? "") < today;
      return { id: t.id ?? `t${i}`, title: t.title ?? term("task").singular, sub: coById[e?.company_id ?? ""]?.name ?? e?.name, value: fmtDate(t.due_date), valueColor: late ? "var(--sl-red)" : undefined, group: late ? "Late" : "This Week", href: `/engagements/${t.engagement_id}?tab=tasks` }; });
  const endingSoon = active.filter((e) => e.target_end_date && e.stage !== "Closed").sort((a, b) => (a.target_end_date ?? "").localeCompare(b.target_end_date ?? ""))
    .map((e) => ({ ...engagementRow(e, coById[e.company_id]?.name), value: fmtDate(e.target_end_date), valueColor: (e.target_end_date ?? "") < today ? "var(--sl-red)" : undefined, pill: undefined, href: `/engagements/${e.id}` }));
  const tiles: TileDef[] = [
    ...keyTiles,
    { id: "stages", title: `Where Every ${eng.singular} Stands`, meta: stage ? `Showing ${stage}` : "Tap A Stage", w: 24, body:
      <Pipeline stages={STAGES} counts={counts} values={values} active={stage} onPick={setStage} title={`Where Every ${eng.singular} Stands`} /> },
    { id: "list", title: `All ${eng.plural}`, meta: `${rows.length} Shown`, w: 24, body: <>
      <div className="toolbar">
        <div className="grow field-row"><label className="fl" htmlFor="eq">Search {eng.plural}</label><input id="eq" className="inp" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Name, ${co.inSentence} or type`} /></div>
        <div className="field-row"><label className="fl" htmlFor="et">Type</label><select id="et" className="sel" value={type} onChange={(e) => setType(e.target.value)}><option value="">All Types</option>{types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
        <div className="field-row"><span className="fl">Show</span><div className="segbtns" role="group" aria-label="Show">{([["all", "All"], ["on", "On Track"], ["behind", "Behind"], ["waiting", "Waiting On Client"]] as const).map(([k, l]) => <button key={k} type="button" className={track === k ? "on" : ""} aria-pressed={track === k} onClick={() => setTrack(k)}>{l}</button>)}</div></div>
        <div className="field-row"><label className="fl" htmlFor="es">Status</label><select id="es" className="sel" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All Statuses</option>{["Active", "On Hold", "Complete", "Lost"].map((s) => <option key={s}>{s}</option>)}</select></div>
      </div>
      {studioOn && <div className="ecards" role="list" aria-label={eng.plural}>
        {rows.map((e) => {
          const cp = coById[e.company_id], j = journeys[e.id], open = openTasks(e.id), late = open.filter((x) => x.due_date && x.due_date < today).length, behind = isBehind(e), s = savings(e.id);
          return <Link key={e.id} href={`/engagements/${e.id}`} className="card ecard" role="listitem">
            <div className="row"><Mono text={monoOf(cp?.name ?? e.name)} color={stageColor(e.stage)} size={32} /><span className="co">{cp?.name ?? ""}</span><StagePill stage={e.stage} /></div>
            <div className="ttl">{e.name}</div>
            <div><StageBlade stage={e.stage} />
              <div className="ewhen" style={{ marginTop: 5 }}><span>{j?.dayNumber ? `Day ${j.dayNumber}${j.totalPlan ? ` / ${j.totalPlan}` : ""}` : e.status}</span>
                <span style={behind ? { color: "var(--sl-red)" } : undefined}>{behind ? "Behind · " : ""}{e.target_end_date ? `Due ${fmtDate(e.target_end_date)}` : "No Target Date"}</span></div></div>
            <div className="foot">
              <div><small>Fee</small><b>{feeText(e)}</b></div>
              <div><small>Found / Yr</small><b style={{ color: s ? "var(--sl-lime)" : undefined }}>{s ? kMoney(s) : "—"}</b></div>
              <span className="sp" />
              {open.length > 0 && <span className={`pill ${late ? "p-bad" : "p-att"}`}>{open.length} {open.length === 1 ? term("task").singular : term("task").plural}{late ? ` · ${late} Late` : ""}</span>}
            </div>
          </Link>;
        })}
        {!rows.length && <p className="note">{engagements.length ? `No ${eng.inSentencePlural} match these filters.` : `No ${eng.inSentencePlural} yet. Use New ${eng.singular} to add your first one.`}</p>}
      </div>}
      {!studioOn && <SplitList id="engagements" list={<DataTable tableKey="engagements-list" rows={rows} onRowClick={(e) => (wide ? setSel(e.id) : router.push(`/engagements/${e.id}`))} rowHref={(e) => (wide ? null : `/engagements/${e.id}`)}
          rowClass={(e) => (wide && picked?.id === e.id ? "pv-cur" : "")}
          bulk={{ table: "engagements", noun: "engagement", nameOf: (e) => e.name, ctx: { pickLists, options: { engagement_type_id: types.map((t) => ({ value: t.id, label: t.name })) } } }}
          empty={engagements.length ? `No ${eng.inSentencePlural} match these filters.` : `No ${eng.inSentencePlural} yet. Use New ${eng.singular} to add your first one.`}
          columns={columns} />}
        preview={wide && picked ? (() => {
          const cp = coById[picked.company_id]; const t = typeById[picked.engagement_type_id ?? ""]; const open = openTasks(picked.id); const late = open.filter((x) => x.due_date && x.due_date < today).length;
          return <IdCard preview avatar={<CompanyLogo company={{ name: cp?.name ?? picked.name, brand_color: null }} big />}
            name={<>{picked.name}{picked.number && <span className="rec-num">{picked.number}</span>}</>}
            sub={cp ? <Link href={`/companies/${cp.id}`}>{cp.name}</Link> : undefined}
            pills={<><span className={`pill ${picked.stage === "Closed" ? "p-done" : "p-att"}`}>{picked.stage}</span><span className={`pill ${STATUS_PILL_E[picked.status] ?? "p-mute"}`}>{picked.status}</span>{t && <span className="pill p-gold">{t.short_name}</span>}</>}
            actions={[
              { icon: "list", label: term("finding").plural, href: `/engagements/${picked.id}?tab=findings` },
              { icon: "doc", label: term("document").plural, href: `/engagements/${picked.id}?tab=documents` },
              { icon: "clock", label: "Activity", href: `/engagements/${picked.id}?tab=activity` },
              { icon: "building", label: co.short || co.singular, href: `/companies/${picked.company_id}` },
            ]}
            facts={[
              { icon: "money", label: "Fee", value: feeText(picked) },
              { icon: "target", label: "Savings Found", value: savings(picked.id) ? `${money(savings(picked.id))}/Yr` : null },
              { icon: "check", label: `Open ${term("task").plural}`, value: open.length ? `${open.length}${late ? ` · ${late} Late` : ""}` : null },
              { icon: "calendar", label: "Start", value: picked.start_date ? fmtDate(picked.start_date) : null },
              { icon: "target", label: "Target End", value: picked.target_end_date ? fmtDate(picked.target_end_date) : null },
            ]}
            foot={<Link className="btn primary" href={`/engagements/${picked.id}`}>Open {eng.singular}</Link>} />;
        })() : null} />}
    </> },
    listTile({ id: "duesoon", title: "Due Soon", meta: "Next 7 Days", w: 12, color: "var(--sl-red)", empty: "Nothing due this week.", rows: dueRows, details: { groups: ["Late", "This Week"] } }),
    listTile({ id: "ending", title: "Ending Soon", meta: "Target End", w: 12, color: "var(--sl-blue-soft)", empty: "No target dates set.", rows: endingSoon }),
  ];

  return (
    <>
      <PageHeader eyebrow={`${active.length} Active · ${money(booked)} Booked`} title={eng.plural}
        actions={<><button className="btn primary shimmer" onClick={() => setAdding(true)}><Icon name="plus" />New {eng.singular}</button>{board.button}</>} />
      <PageBoard pageKey="engagements" board={board} tiles={tiles} />
      {adding && <StartEngagement initialCompanyId={newCompany} companies={companies} contacts={contacts} roles={roles} pickLists={pickLists} presetTypeId={newType}
        onClose={() => setAdding(false)} onCreated={async (list) => {
          if (fromCalc && list[0]) await linkCalculation(fromCalc, list[0].id);
          if (list.length === 1) router.push(`/engagements/${list[0].id}`); else { setAdding(false); router.refresh(); }
        }} />}
    </>
  );
}
