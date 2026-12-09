"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { KpiTile } from "@/components/ui/KpiTile";
import { DetailsPanel, type DetailRow, type Details } from "@/components/ui/DetailsPanel";
import { PageBoard, listTile, usePageBoard } from "@/components/ui/PageBoard";
import type { TileDef } from "@/components/ui/Tiles";
import { DataTable } from "@/components/ui/DataTable";
import { Icon } from "@/components/ui/Icon";
import { ServiceForm } from "@/components/crm/ServiceForm";
import { term } from "@/lib/terms";
import { CATALOG_TYPES, KIND_PILL, expandPackage, isPickable, priceText } from "@/lib/services";
import type { ServiceUse } from "@/lib/data";
import type { CatalogService, EngagementType, PickLists } from "@/lib/types";
import { fmtDate } from "@/lib/types";

/** Cost Item Catalog: every item Selah sells, by type (Core Services, Add-Ons, Rates, Packages, Expenses). A tile board. */
export function ServicesView({ services, types, pickLists, usedThisYear, uses, openNew }: {
  services: CatalogService[]; types: EngagementType[]; pickLists: PickLists; usedThisYear: Record<string, number>;
  /** Documents and engagements that use each item (any year). */
  uses: Record<string, ServiceUse[]>; openNew: boolean;
}) {
  const [kind, setKind] = useState<string>("");
  const [q, setQ] = useState("");
  const [retired, setRetired] = useState(false);
  const [adding, setAdding] = useState(openNew);
  const [sel, setSel] = useState<CatalogService | null>(null);
  const router = useRouter();
  const board = usePageBoard();
  const T = term("catalogService");

  const live = services.filter(isPickable);
  const order = (s: CatalogService) => CATALOG_TYPES.findIndex((t) => t.kind === s.kind);
  const items = services
    .filter((s) => (retired ? !isPickable(s) : isPickable(s)) && (!kind || s.kind === kind)
      && (!q || [s.name, s.summary, s.code, s.kind, priceText(s)].join(" ").toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => order(a) - order(b) || a.sort_order - b.sort_order);
  const count = (k: string) => live.filter((s) => s.kind === k).length;
  const inDocs = live.reduce((a, s) => a + (uses[s.id]?.length ?? 0), 0);
  const tag = (s: CatalogService): [string, string] | null =>
    s.retired ? ["Retired", "p-bad"] : !s.active ? ["Archived", "p-mute"] : !s.client_visible && s.price_min == null && !s.pricing_recipe && s.kind === "Hourly & Day Rate" ? ["Suggested", "p-att"] : !s.client_visible ? ["Internal", "p-mute"] : null;
  const svcRow = (s: CatalogService): DetailRow => ({ id: s.id, title: s.name, sub: [s.code, s.kind].filter(Boolean).join(" · "), value: priceText(s) || undefined, onClick: () => setSel(s) });

  function detailsOf(s: CatalogService): Details {
    const t = tag(s);
    const open: DetailRow = { id: "open", initials: "›", title: s.pricing_recipe || s.pricing_model === "Contingency" ? "Pricing Recipe" : s.kind === "Package" ? "Package Builder" : `Open ${T.singular}`,
      sub: "Edit, Scope And Pricing", href: `/services/${s.id}`, group: "Item" };
    const parts: DetailRow[] = s.kind === "Package" ? expandPackage(s, services).parts.map((p) => ({ id: `p-${p.item.id}`, title: p.item.name, sub: `${p.item.code ?? ""} · ${p.qty} ×`, value: `$${p.amount.toLocaleString("en-US")}`, onClick: () => setSel(p.item), group: "Inside" })) : [];
    const used: DetailRow[] = (uses[s.id] ?? []).map((u) => ({ id: `${u.kind}-${u.id}`, title: u.label, sub: [u.company, u.date ? fmtDate(u.date) : null].filter(Boolean).join(" · "), pill: { text: u.status, tone: "gold" as const }, href: u.href, group: "Used In" }));
    return {
      title: s.name, number: priceText(s) || "—", color: "var(--sl-yellow)",
      sub: [s.code, s.kind, s.unit ? `Per ${s.unit}` : null, s.client_visible ? "Client Sees" : "Internal", t?.[0]].filter(Boolean).join(" · "),
      description: s.summary ?? undefined,
      rows: [open, ...parts, ...used], groups: ["Item", "Inside", "Used In"],
    };
  }

  // Supporting tiles, all from what the page already loads.
  const usedYear = Object.values(usedThisYear).reduce((a, b) => a + b, 0);
  const noPrice = live.filter((s) => s.kind !== "Expense" && !priceText(s));
  const mostUsed = live.filter((s) => usedThisYear[s.id]).sort((a, b) => usedThisYear[b.id] - usedThisYear[a.id]);
  const maxUsed = Math.max(1, ...mostUsed.map((s) => usedThisYear[s.id]));
  const packages = live.filter((s) => s.kind === "Package");
  const recent = live.flatMap((s) => (uses[s.id] ?? []).filter((u) => u.date).map((u) => ({ s, u })))
    .sort((a, b) => (b.u.date ?? "").localeCompare(a.u.date ?? ""));
  const metric = (id: string, title: string, body: React.ReactNode, startHidden = false): TileDef => ({ id, title, bare: true, w: 6, startHidden, body });
  const docs = term("document").plural, engs = term("engagement").plural;

  const tiles: TileDef[] = [
    metric("k-items", "Items", <KpiTile title="Items" value={live.length} back="Everything you can add to a document." details={() => ({ rows: live.map(svcRow), groups: CATALOG_TYPES.map((t) => t.plural) })} />),
    metric("k-used", "In Documents", <KpiTile title="In Documents" value={inDocs} color="var(--sl-blue-soft)" back={`Times an item was used. ${usedYear} this year.`}
      details={() => { const r = live.filter((s) => uses[s.id]?.length).sort((a, b) => uses[b.id].length - uses[a.id].length); const max = Math.max(1, ...r.map((s) => uses[s.id].length));
        return { rows: r.map((s) => ({ ...svcRow(s), value: `${uses[s.id].length}×`, progress: (uses[s.id].length / max) * 100 })), empty: "Nothing used yet." }; }} />),
    metric("k-packages", "Packages", <KpiTile title="Packages" value={count("Package")} back="Items bundled at one price." details={() => ({ rows: packages.map(svcRow), empty: "No packages on yet." })} />),
    metric("k-noprice", "Needs A Price", <KpiTile title="Needs A Price" value={noPrice.length} color={noPrice.length ? "var(--sl-amber)" : "var(--sl-lime)"} back="Items with no price set yet."
      details={() => ({ rows: noPrice.map(svcRow), empty: "Every item has a price." })} />),
    metric("k-services", "Services", <KpiTile title="Services" value={count("Core Service")} back="Your main offers." details={() => ({ rows: live.filter((s) => s.kind === "Core Service").map(svcRow) })} />, true),
    metric("k-rates", "Rates", <KpiTile title="Rates" value={count("Hourly & Day Rate")} back="Hourly and day rates." details={() => ({ rows: live.filter((s) => s.kind === "Hourly & Day Rate").map(svcRow), empty: "No rates yet." })} />, true),
    { id: "catalog", title: "Catalog", meta: `${items.length} ${items.length === 1 ? "Item" : "Items"}`, w: 16, body: <>
      <div className="svc-bar">
        <div className="chips" role="group" aria-label="Filter By Type">
          <button className={`chip ${!kind ? "on" : ""}`} aria-pressed={!kind} onClick={() => setKind("")}>All</button>
          {CATALOG_TYPES.map((t) => <button key={t.kind} className={`chip ${kind === t.kind ? "on" : ""}`} aria-pressed={kind === t.kind} onClick={() => setKind(kind === t.kind ? "" : t.kind)}>{t.pill}</button>)}
          <button className={`chip ${retired ? "on" : ""}`} aria-pressed={retired} onClick={() => setRetired(!retired)}>Retired</button>
        </div>
        <div className="svc-bar-r">
          <label className="svc-search"><span className="sr-only">Search Catalog</span><Icon name="search" /><input className="inp" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" /></label>
        </div>
      </div>
      <DataTable tableKey="services-catalog" rows={items} onRowClick={setSel}
        groups={kind ? undefined : { of: (s) => s.kind, label: (k) => CATALOG_TYPES.find((t) => t.kind === k)?.plural ?? k }}
        bulk={{ table: "services", noun: "catalogService", nameOf: (s) => s.name, ctx: { pickLists, options: { engagement_type_id: types.map((t) => ({ value: t.id, label: t.name })) } } }}
        empty={services.length ? "No Matches" : "No Items Yet"}
        columns={[
          { key: "code", label: "Code", width: 1, text: (s) => s.code ?? "", render: (s) => <span className="mono note">{s.code}</span> },
          { key: "name", label: "Item", width: 3, text: (s) => s.name, render: (s) => { const t = tag(s); return <span className="cellrow"><b className="ell">{s.name}</b>{t && <span className={`pill ${t[1]}`}>{t[0]}</span>}</span>; } },
          { key: "kind", label: "Type", width: 1.4, text: (s) => s.kind, render: (s) => <span className={`pill ${KIND_PILL[s.kind] ?? "p-mute"}`}>{CATALOG_TYPES.find((t) => t.kind === s.kind)?.pill ?? s.kind}</span> },
          { key: "price", label: "Price", width: 2.2, text: (s) => priceText(s), sortValue: (s) => s.package_price ?? s.price_min ?? s.default_rate ?? 0 },
          { key: "used", label: "Used", width: 0.9, numeric: true, text: (s) => String(uses[s.id]?.length ?? 0), sortValue: (s) => uses[s.id]?.length ?? 0 },
        ]} />
    </> },
    listTile({ id: "most", title: "Most Used", meta: "This Year", empty: "Nothing used this year yet.",
      rows: mostUsed.map((s) => ({ ...svcRow(s), sub: undefined, value: String(usedThisYear[s.id]), progress: (usedThisYear[s.id] / maxUsed) * 100 })) }),
    listTile({ id: "packages", title: "Packages", meta: `${packages.length} On`, empty: "No packages on yet.",
      rows: packages.map((p) => { const x = expandPackage(p, services); return { ...svcRow(p), sub: [`${x.parts.length} ${x.parts.length === 1 ? "Item" : "Items"}`, x.discount ? `Saves $${x.discount.toLocaleString("en-US")}` : null].filter(Boolean).join(" · ") }; }) }),
    listTile({ id: "noprice", title: "Needs A Price", w: 12, color: "var(--sl-amber)", empty: "Every item has a price.",
      rows: noPrice.map((s) => ({ ...svcRow(s), value: undefined, pill: { text: "Set Price", tone: "amber" as const }, href: `/services/${s.id}`, onClick: undefined })) }),
    listTile({ id: "recent", title: "Recently Used", w: 12, color: "var(--sl-blue-soft)", empty: "Nothing used yet.",
      rows: recent.map(({ s, u }) => ({ id: `${s.id}-${u.kind}-${u.id}`, title: s.name, sub: [u.label, u.company].filter(Boolean).join(" · "), value: fmtDate(u.date), href: u.href, group: u.kind === "document" ? docs : engs })),
      details: { groups: [docs, engs] } }),
  ];

  return (
    <>
      <PageHeader eyebrow={`${live.length} Items · ${count("Package")} Packages`} title={T.plural}
        actions={<><Link className="btn" href="/services/questions"><Icon name="edit" />{term("question").singular} Library</Link><button className="btn primary shimmer" onClick={() => setAdding(true)}><Icon name="plus" />New Item</button>{board.button}</>} />
      <PageBoard pageKey="services" board={board} tiles={tiles} />
      {sel && <DetailsPanel list={[detailsOf(sel)]} index={0} onClose={() => setSel(null)} />}
      {adding && <ServiceForm service={null} services={services} types={types} pickLists={pickLists} onClose={() => setAdding(false)} onSaved={(id) => router.push(`/services/${id}`)} />}
    </>
  );
}
