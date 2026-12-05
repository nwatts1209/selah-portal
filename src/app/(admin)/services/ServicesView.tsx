"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { KpiTile } from "@/components/ui/KpiTile";
import { KpiGroup, type DetailRow } from "@/components/ui/DetailsPanel";
import { DataTable } from "@/components/ui/DataTable";
import { Icon } from "@/components/ui/Icon";
import { ServiceForm } from "@/components/crm/ServiceForm";
import { useLayoutStore } from "@/lib/useLayout";
import { term, withArticle } from "@/lib/terms";
import { KIND_PILL, priceText } from "@/lib/services";
import type { CatalogService, EngagementType, PickLists } from "@/lib/types";

export function ServicesView({ services, types, pickLists, usedThisYear, openNew }: {
  services: CatalogService[]; types: EngagementType[]; pickLists: PickLists; usedThisYear: Record<string, number>; openNew: boolean;
}) {
  const [type, setType] = useState("");
  const [q, setQ] = useState("");
  const [archived, setArchived] = useState(false);
  const [mode, setMode] = useLayoutStore<"cards" | "table">("services:view", "cards");
  const [adding, setAdding] = useState(openNew);
  const router = useRouter();
  const typeById = Object.fromEntries(types.map((t) => [t.id, t]));
  const typeName = (s: CatalogService) => (s.kind === "Expense" ? term("expense").plural : typeById[s.engagement_type_id ?? ""]?.short_name ?? "Any Type");
  const T = term("catalogService");

  const live = services.filter((s) => s.active);
  const core = live.filter((s) => s.kind === "Core Service");
  const mins = core.map((s) => s.duration_min_weeks ?? s.duration_max_weeks).filter((x): x is number => x != null && x > 0);
  const maxs = core.map((s) => s.duration_max_weeks).filter((x): x is number => x != null && x > 0);
  const typical = mins.length && maxs.length ? `${Math.min(...mins)}–${Math.max(...maxs)} Wks` : "—";
  const used = Object.values(usedThisYear).reduce((a, b) => a + b, 0);

  const usedTypes = types.filter((t) => services.some((s) => s.engagement_type_id === t.id));
  const items = services.filter((s) => (archived ? !s.active : s.active) && (!type || s.engagement_type_id === type)
    && (!q || [s.name, s.summary, s.code, typeName(s)].join(" ").toLowerCase().includes(q.toLowerCase())));
  const groups: [string, CatalogService[]][] = [[`Core ${T.plural}`, items.filter((s) => s.kind === "Core Service")], [`Add-Ons & ${term("expense").plural}`, items.filter((s) => s.kind !== "Core Service")]];
  const open = (s: CatalogService) => router.push(`/services/${s.id}`);
  const svcRow = (s: CatalogService): DetailRow => ({ id: s.id, title: s.name, sub: [typeName(s), s.duration_label].filter(Boolean).join(" · "), value: priceText(s) || undefined, href: `/services/${s.id}` });

  return (
    <>
      <PageHeader eyebrow="Work" title={T.plural}
        sub={`Everything Selah offers: what it is, what's included, how long it takes and what it costs. Pick these when you build ${term("proposal").inSentencePlural}, ${term("invoice").inSentencePlural} and ${term("engagement").inSentencePlural}.`}
        actions={<><Link className="btn" href="/services/questions"><Icon name="edit" />{term("question").singular} Library</Link><button className="btn primary shimmer" onClick={() => setAdding(true)}><Icon name="plus" />New {T.singular}</button></>} />
      <KpiGroup>
        <KpiTile title={`Core ${T.plural}`} value={core.length} back="Your main offers clients can buy."
          details={() => ({ rows: core.map(svcRow) })} />
        <KpiTile title="Add-Ons" value={live.filter((s) => s.kind === "Add-On").length} back={`Extras you can add to any ${term("proposal").inSentence} or ${term("invoice").inSentence}.`}
          details={() => ({ rows: live.filter((s) => s.kind === "Add-On").map(svcRow), empty: "No add-ons yet." })} />
        <KpiTile title="Typical Timeline" value={typical} back={`Shortest to longest core ${T.inSentence}, from kickoff to final delivery.`} />
        <KpiTile title="Used This Year" value={used} color="var(--sl-blue-soft)" back={`Times ${withArticle(T.inSentence)} was added to ${withArticle(term("proposal").inSentence)}, ${term("invoice").inSentence} or ${term("engagement").inSentence} this year.`}
          details={() => { const r = live.filter((s) => usedThisYear[s.id]).sort((a, b) => usedThisYear[b.id] - usedThisYear[a.id]); const max = Math.max(1, ...r.map((s) => usedThisYear[s.id]));
            return { rows: r.map((s) => ({ ...svcRow(s), value: `${usedThisYear[s.id]}×`, progress: (usedThisYear[s.id] / max) * 100 })), empty: "Nothing used yet this year." }; }} />
      </KpiGroup>
      <div className="svc-bar">
        <div className="chips" role="group" aria-label="Filter By Type">
          <button className={`chip ${!type ? "on" : ""}`} aria-pressed={!type} onClick={() => setType("")}>All</button>
          {usedTypes.map((t) => <button key={t.id} className={`chip ${type === t.id ? "on" : ""}`} aria-pressed={type === t.id} onClick={() => setType(type === t.id ? "" : t.id)}>{t.short_name ?? t.name}</button>)}
          <button className={`chip ${archived ? "on" : ""}`} aria-pressed={archived} onClick={() => setArchived(!archived)}>Archived</button>
        </div>
        <div className="svc-bar-r">
          <label className="svc-search"><span className="sr-only">Search {T.plural}</span><Icon name="search" /><input className="inp" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${T.inSentencePlural}…`} /></label>
          <div className="seg" role="group" aria-label="View">
            <button className={mode === "cards" ? "on" : ""} aria-pressed={mode === "cards"} onClick={() => setMode("cards")}>Cards</button>
            <button className={mode === "table" ? "on" : ""} aria-pressed={mode === "table"} onClick={() => setMode("table")}>Table</button>
          </div>
        </div>
      </div>

      {mode === "cards" ? (
        items.length === 0 ? <div className="empty-state">{services.length ? `No ${T.inSentencePlural} match these filters.` : `No ${T.inSentencePlural} yet. Use New ${T.singular} to add your first one.`}</div> :
        groups.filter(([, a]) => a.length).map(([title, a]) => (
          <section key={title} className="svc-grp">
            <h2><i />{title} <small>{a.length}</small></h2>
            <div className="svc-cards">
              {a.map((s) => {
                const price = priceText(s);
                const facts = ([["Price", price], ["Timeline", s.duration_label], ["Pricing", s.pricing_model]] as [string, string | null][]).filter(([, v]) => v);
                return (
                  <button key={s.id} className="svc-card" onClick={() => open(s)}>
                    <div className="svc-card-t">
                      <div style={{ minWidth: 0 }}><h3>{s.name}</h3><span className="mono svc-code ell">{[s.code, typeName(s)].filter(Boolean).join(" · ")}</span></div>
                      <span className={`pill ${KIND_PILL[s.kind] ?? "p-mute"}`}>{s.kind}</span>
                    </div>
                    {s.summary && <p>{s.summary}</p>}
                    {facts.length > 0 && <div className="svc-facts">{facts.map(([k, v]) => <div key={k}><span>{k}</span><b className="ell" title={`${k}: ${v}`}>{v}</b></div>)}</div>}
                  </button>
                );
              })}
            </div>
          </section>
        ))
      ) : (
        <DataTable tableKey="services" rows={items} onRowClick={open}
          bulk={{ table: "services", noun: "catalogService", nameOf: (s) => s.name, ctx: { pickLists, options: { engagement_type_id: types.map((t) => ({ value: t.id, label: t.name })) } } }}
          empty={services.length ? `No ${T.inSentencePlural} match these filters.` : `No ${T.inSentencePlural} yet. Use New ${T.singular} to add your first one.`}
          columns={[
            { key: "name", label: T.singular, width: 3, text: (s) => s.name, render: (s) => <span className="cellrow"><b className="ell">{s.name}</b><span className="mono note">{s.code}</span></span> },
            { key: "type", label: "Type", width: 1.6, text: typeName },
            { key: "price", label: "Price", width: 1.8, text: (s) => priceText(s), sortValue: (s) => s.price_min ?? s.contingency_pct ?? 0 },
            { key: "timeline", label: "Timeline", width: 1.3, text: (s) => s.duration_label ?? "", sortValue: (s) => s.duration_max_weeks ?? 0 },
            { key: "pricing_model", label: "Pricing", width: 1.3, text: (s) => s.pricing_model ?? "" },
            { key: "kind", label: "Kind", width: 1.3, text: (s) => s.kind, render: (s) => <span className={`pill ${KIND_PILL[s.kind] ?? "p-mute"}`}>{s.kind}</span> },
            { key: "used", label: "Used This Year", width: 1.2, numeric: true, text: (s) => String(usedThisYear[s.id] ?? 0), sortValue: (s) => usedThisYear[s.id] ?? 0 },
          ]} />
      )}
      {adding && <ServiceForm service={null} services={services} types={types} pickLists={pickLists} onClose={() => setAdding(false)} onSaved={(id) => router.push(`/services/${id}`)} />}
    </>
  );
}
