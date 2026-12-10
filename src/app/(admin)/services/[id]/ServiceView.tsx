"use client";
import { useState } from "react";
import { RearrangeButton } from "@/components/ui/Tiles";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { KpiTile } from "@/components/ui/KpiTile";
import { IdCard, KeyNumbers, RecordLayout } from "@/components/ui/RecordLayout";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { DetailsButton, type DetailRow } from "@/components/ui/DetailsPanel";
import { Tiles, type TileDef } from "@/components/ui/Tiles";
import { useTaskTemplates } from "@/components/crm/TaskTemplates";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { ServiceForm } from "@/components/crm/ServiceForm";
import { RecipeEditor } from "@/components/catalog/RecipeEditor";
import { PackageBuilder } from "@/components/catalog/PackageBuilder";
import { saveRecord } from "@/lib/actions";
import { term } from "@/lib/terms";
import { KIND_PILL, phaseWeeks, priceText, scaleWeeks } from "@/lib/services";
import type { ServiceUse } from "@/lib/data";
import { ServiceQuestionSet } from "@/components/portal-admin/ServiceQuestionSets";
import type { LibraryQuestion, ServiceQuestion } from "@/lib/questions";
import type { CatalogService, EngagementType, PickLists, TaskTemplate } from "@/lib/types";
import { fmtDate } from "@/lib/types";

type IncKey = "deliverables" | "not_included" | "client_responsibilities" | "starting_files";
const INC: [IncKey, string, string][] = [
  ["deliverables", "Deliverables", "var(--sl-lime)"],
  ["not_included", "Not Included", "var(--sl-red)"],
  ["client_responsibilities", "Client Does", "var(--sl-amber)"],
  ["starting_files", "Files To Request", "var(--sl-blue-soft)"],
];

export function ServiceView({ service: s, services, types, pickLists, uses, usedThisYear, questions, questionLinks, taskTemplates }: {
  service: CatalogService; services: CatalogService[]; types: EngagementType[]; pickLists: PickLists; uses: ServiceUse[]; usedThisYear: number;
  /** Question Library + starting sets (Questions tile). */
  questions: LibraryQuestion[]; questionLinks: ServiceQuestion[];
  /** Task Templates tile (null until the task_templates migration is applied). */
  taskTemplates: TaskTemplate[] | null;
}) {
  const tt = useTaskTemplates({ serviceId: s.id, templates: taskTemplates, pickLists });
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<Partial<CatalogService> | null>(null);
  const [open, setOpen] = useState<Set<number>>(() => new Set([0]));
  const [inc, setInc] = useState<IncKey>("deliverables");
  const [busy, setBusy] = useState(false);
  const router = useRouter(); const toast = useToast();
  const T = term("catalogService");
  const type = types.find((t) => t.id === s.engagement_type_id);
  const typeName = s.kind === "Expense" ? term("expense").plural : type?.short_name ?? type?.name ?? null;
  const price = priceText(s);
  const addons = s.addon_ids.map((id) => services.find((x) => x.id === id)).filter((x): x is CatalogService => !!x);
  const ph = s.phases;
  const max = scaleWeeks(s);
  const list = (k: IncKey) => s[k] ?? [];
  const incTabs = INC.filter(([k]) => list(k).length);
  const tab = incTabs.find(([k]) => k === inc) ?? incTabs[0];
  const allOpen = ph.length > 0 && open.size === ph.length;

  async function archive() {
    setBusy(true);
    const r = await saveRecord("services", s.id, { active: !s.active });
    setBusy(false);
    if (!r.ok) return toast(r.error, true);
    toast(s.active ? `${T.singular} Archived` : `${T.singular} Restored`); router.refresh();
  }
  function duplicate() {
    const { id: _id, ...rest } = s; void _id;
    setForm({ ...rest, name: `${s.name} (Copy)`, code: s.code ? `${s.code}-COPY` : null, sort_order: s.sort_order + 1 });
  }

  const tiles: TileDef[] = [];
  if (s.summary || s.best_for || s.outcomes.length) tiles.push({ id: "overview", title: "Overview", w: 16, body: (
    <div className="svc-ov">
      {s.summary && <p className="svc-lead">{s.summary}</p>}
      {(s.best_for || s.outcomes.length > 0) && <div className="svc-ov2">
        {s.best_for && <div><span className="svc-lbl">Best For</span><p>{s.best_for}</p></div>}
        {s.outcomes.length > 0 && <div><span className="svc-lbl">Client Gets</span><div className="chips">{s.outcomes.map((o) => <span key={o} className="pill p-gold svc-wrap">{o}</span>)}</div></div>}
      </div>}
    </div>
  ) });
  if (price || s.price_note || addons.length) tiles.push({ id: "pricing", title: "Pricing", w: 8, body: (
    <div className="svc-ov">
      {price && <div className="svc-price">{price}</div>}
      {s.price_note && <p className="note" style={{ margin: 0 }}>{s.price_note}</p>}
      {(s.pricing_model || s.unit) && <div className="fields">
        {s.pricing_model && <div className="field"><div className="k">Pricing Model</div><div className="v">{s.pricing_model}</div></div>}
        {s.unit && <div className="field"><div className="k">Line Unit</div><div className="v">{s.unit}</div></div>}
      </div>}
      {addons.length > 0 && <div><span className="svc-lbl">Add-Ons</span><div className="chips">{addons.map((a) => <Link key={a.id} href={`/services/${a.id}`} className="pill p-info svc-link">{a.name}</Link>)}</div></div>}
    </div>
  ) });
  const migrated = s.retired !== undefined; // catalog columns exist (20261211 migration applied)
  if (s.pricing_recipe || (s.pricing_model === "Contingency" && s.kind !== "Package" && !s.retired)) tiles.push({ id: "recipe", title: "Pricing Recipe", w: 24, color: "var(--sl-lime)",
    meta: s.pricing_recipe ? priceText(s) : "Not Set", body: <RecipeEditor serviceId={s.id} recipe={s.pricing_recipe} migrated={migrated} /> });
  if (s.kind === "Package") tiles.push({ id: "package", title: "Package", w: 24, color: "var(--sl-lime)",
    meta: `${s.package_items?.length ?? 0} Items`, body: <PackageBuilder pkg={s} services={services} migrated={migrated} /> });
  if (ph.length) tiles.push({ id: "scope", title: "Scope & Timeline", w: 24, color: "var(--sl-blue-soft)",
    meta: [s.duration_label, `${ph.length} ${ph.length === 1 ? "Phase" : "Phases"}`].filter(Boolean).join(" · "),
    action: <button className="btn sm" onClick={() => setOpen(allOpen ? new Set() : new Set(ph.map((_, i) => i)))}>{allOpen ? "Collapse All" : "Expand All"}</button>,
    body: (
      <div className="svc-scope">
        <div className="svc-gantt" role="img" aria-label={`Timeline: ${ph.map((p) => `${p.name} ${phaseWeeks(p)}`).join(", ")}`}>
          <div className="svc-wk" aria-hidden="true"><span /><div>{Array.from({ length: max + 1 }, (_, i) => <i key={i}>{max > 8 && i % 2 ? "" : `Wk ${i}`}</i>)}</div></div>
          {ph.map((p, i) => (
            <div key={i} className="svc-gr" aria-hidden="true">
              <div className="lab ell" title={p.name}>{p.name}</div>
              <div className="track"><i style={{ left: `${(p.start_week / max) * 100}%`, width: `max(6px, ${((p.end_week - p.start_week) / max) * 100}%)` }} /></div>
            </div>
          ))}
        </div>
        <div className="svc-accs">
          {ph.map((p, i) => {
            const o = open.has(i);
            return (
              <div key={i} className={`svc-acc ${o ? "open" : ""}`}>
                <button className="svc-acc-h" aria-expanded={o} aria-controls={`ph-${i}`} onClick={() => setOpen((cur) => { const n = new Set(cur); if (n.has(i)) n.delete(i); else n.add(i); return n; })}>
                  <span className="num">{i + 1}</span>
                  <span className="svc-acc-n"><b className="ell">{p.name}</b><small>{phaseWeeks(p)} · {p.steps.length} {p.steps.length === 1 ? "Step" : "Steps"}</small></span>
                  <span className="chev" aria-hidden="true"><Icon name="chevDown" /></span>
                </button>
                <div className="svc-acc-b" id={`ph-${i}`}><div><ul className="svc-check" style={{ "--c": "var(--sl-yellow)" } as React.CSSProperties}>{p.steps.map((x, j) => <li key={j}>{x}</li>)}</ul></div></div>
              </div>
            );
          })}
        </div>
      </div>
    ) });
  if (tab) tiles.push({ id: "included", title: "What's Included", w: 14, color: tab[2], body: (
    <div className="svc-ov">
      <div className="svc-itabs" role="tablist">
        {incTabs.map(([k, l]) => <button key={k} role="tab" aria-selected={k === tab[0]} className={k === tab[0] ? "on" : ""} onClick={() => setInc(k)}>{l}<span>{list(k).length}</span></button>)}
      </div>
      <ul className="svc-check" role="tabpanel" style={{ "--c": tab[2] } as React.CSSProperties}>{list(tab[0]).map((x, j) => <li key={j}>{x}</li>)}</ul>
    </div>
  ) });
  const useRow = (u: ServiceUse): DetailRow => ({ id: `${u.kind}-${u.id}`, title: u.label, sub: [u.company, u.date ? fmtDate(u.date) : null].filter(Boolean).join(" · "), pill: { text: u.status, tone: "gold" }, href: u.href,
    group: u.kind === "document" ? term("document").plural : term("engagement").plural, initials: u.company ? undefined : u.kind === "document" ? "#" : undefined });
  const year = new Date().getFullYear().toString();
  tiles.push({ id: "used", title: "Used In", w: 10, meta: String(uses.length),
    action: uses.length > 12 ? <DetailsButton title="Used In" color="var(--sl-blue-soft)" details={() => ({ number: uses.length, description: `Every ${term("document").inSentence} and ${term("engagement").inSentence} that includes this ${T.inSentence}.`, rows: uses.map(useRow) })} /> : undefined,
    body: (
    <div className="svc-ov">
      {uses.length ? <div className="svc-used">{uses.slice(0, 12).map((u) => (
        <Link key={`${u.kind}-${u.id}`} href={u.href}>
          <span className="grow" style={{ minWidth: 0 }}><span className="ell" style={{ display: "block", fontWeight: 600 }}>{u.label}</span><span className="note ell" style={{ display: "block" }}>{[u.kind === "document" ? term("document").singular : term("engagement").singular, u.company, u.date ? fmtDate(u.date) : null].filter(Boolean).join(" · ")}</span></span>
          <span className="pill p-gold">{u.status}</span>
        </Link>
      ))}</div> : <p className="note" style={{ margin: 0 }}>Not used yet.</p>}
      <div className="svc-mini">{typeName && <span><b>{typeName}</b> {term("engagement").singular} Type</span>}<span>{s.client_visible ? "Shown To Clients" : "Internal Only"}</span></div>
    </div>
  ) });
  if (s.kind !== "Expense") tiles.push({ id: "task-templates", title: `${term("task").singular} Templates`, w: 24, color: "var(--sl-amber)", meta: tt.count ? `${tt.count} · Auto-Offered` : undefined, action: tt.button, body: tt.body });
  if (s.kind !== "Expense") {
    const n = questionLinks.filter((l) => l.service_id === s.id && questions.some((q) => q.id === l.question_id && !q.archived)).length;
    tiles.push({ id: "questions", title: `Starting ${term("question").plural}`, w: 24, color: "var(--sl-violet)", meta: `${n} ${n === 1 ? term("question").singular : term("question").plural}`,
      action: <Link className="kebab" href="/services/questions?view=sets" title={`Open ${term("question").singular} Library`} aria-label={`Open ${term("question").singular} Library`}><Icon name="edit" /></Link>,
      body: <ServiceQuestionSet bare service={{ id: s.id, name: s.name }} questions={questions} links={questionLinks} /> });
  }
  if (s.description || s.internal_notes) tiles.push({ id: "internal", title: "Line Detail & Internal Notes", w: 24, color: "var(--sl-faint)", body: (
    <div className="fields">
      {s.description && <div className="field"><div className="k">Line Item Detail</div><p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{s.description}</p></div>}
      {s.internal_notes && <div className="field"><div className="k">Internal Notes (Never Shown To Clients)</div><p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{s.internal_notes}</p></div>}
    </div>
  ) });

  const keyTiles: TileDef[] = [
    { id: "price", title: "Price", bare: true, w: 6, body: <KpiTile title="Price" value={<span className="svc-kv" title={price || "—"}>{price || "—"}</span>} back={s.price_note || `Standard price for this ${T.inSentence}.`} /> },
    { id: "timeline", title: "Timeline", bare: true, w: 6, body: <KpiTile title="Timeline" value={<span className="svc-kv">{s.duration_label || "—"}</span>} back={`Kickoff to final delivery. Sets the target end date on new ${term("engagement").inSentencePlural}.`} /> },
    { id: "model", title: "Pricing Model", bare: true, w: 6, body: <KpiTile title="Pricing Model" value={<span className="svc-kv">{s.pricing_model || "—"}</span>} back={`How this ${T.inSentence} is billed.`} /> },
    { id: "used", title: "Used This Year", bare: true, w: 6, body: <KpiTile title="Used This Year" value={usedThisYear} color="var(--sl-blue-soft)" back={`${term("proposal").plural}, ${term("invoice").inSentencePlural} and ${term("engagement").inSentencePlural} that include this ${T.inSentence} this year.`}
      details={() => ({ rows: uses.filter((u) => u.date?.startsWith(year)).map(useRow), empty: `Not used yet this year.` })} /> },
    { id: "usedAll", title: "Used All Time", bare: true, w: 6, startHidden: true, body: <KpiTile title="Used All Time" value={uses.length} color="var(--sl-blue-soft)" back={`Every ${term("document").inSentence} and ${term("engagement").inSentence} that includes this ${T.inSentence}.`}
      details={() => ({ rows: uses.map(useRow), empty: "Not used yet." })} /> },
  ];
  const canPropose = s.kind === "Core Service" && s.active;
  const rail = (
    <IdCard
      avatar={<span className="rec-ini">{s.name.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase()}</span>}
      name={s.name}
      sub={[s.code, typeName].filter(Boolean).join(" · ") || undefined}
      pills={<>
        <span className={`pill ${KIND_PILL[s.kind] ?? "p-mute"}`}>{s.kind}</span>
        <span className={`pill ${s.retired ? "p-bad" : s.active ? "p-done" : "p-mute"}`}>{s.retired ? "Retired" : s.active ? "Active" : "Archived"}</span>
        <span className={`pill ${s.client_visible ? "p-info" : "p-mute"}`}>{s.client_visible ? "Shown To Clients" : "Internal Only"}</span>
      </>}
      actions={[
        { icon: "edit", label: "Edit", onClick: () => setForm(s) },
        { icon: "copy", label: "Duplicate", onClick: duplicate },
        { icon: s.active ? "hide" : "eye", label: s.active ? "Archive" : "Restore", onClick: archive, disabled: busy },
        ...(canPropose ? [{ icon: "doc", label: term("proposal").singular, href: `/documents?new=proposal&service=${s.id}` }] : []),
      ]}
      facts={[
        { icon: "money", label: "Price", value: price || null },
        { icon: "clock", label: "Timeline", value: s.duration_label },
        { icon: "tag", label: "Pricing Model", value: s.pricing_model },
        { icon: "list", label: "Line Unit", value: s.unit },
        { icon: "layers", label: "Phases", value: ph.length ? String(ph.length) : null },
        { icon: "handshake", label: `${term("engagement").singular} Type`, value: typeName },
      ]} />
  );

  return (
    <>
      <PageHeader crumb={<div className="crumb"><Link href="/services">{T.plural}</Link><span>/</span><span className="ell">{s.name}</span></div>}
        actions={<>
          {!editing && <RearrangeButton onClick={() => setEditing(true)} />}
          {canPropose ? <Link className="btn primary shimmer" href={`/documents?new=proposal&service=${s.id}`}><Icon name="plus" />Use In {term("proposal").singular}</Link>
            : <button className="btn primary" onClick={() => setForm(s)}><Icon name="edit" />Edit {T.singular}</button>}
          <ActionMenu label={`More ${T.singular} Actions`} items={[
            { label: `Edit ${T.singular}`, icon: <Icon name="edit" />, onSelect: () => setForm(s) },
            { label: "Duplicate", icon: <Icon name="copy" />, onSelect: duplicate },
            { label: s.active ? "Archive" : "Restore", icon: <Icon name={s.active ? "hide" : "eye"} />, onSelect: archive },
          ]} />
        </>} />
      <RecordLayout rail={rail} label={`${T.singular} Info`}>
        <KeyNumbers pageKey="service-keys" tiles={keyTiles} />
        <Tiles pageKey="service-detail" tiles={tiles} editing={editing} setEditing={setEditing} />
      </RecordLayout>
      {form && <ServiceForm service={form} services={services} types={types} pickLists={pickLists} onClose={() => setForm(null)} onSaved={(id) => router.push(`/services/${id}`)} />}
    </>
  );
}
