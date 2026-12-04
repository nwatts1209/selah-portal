"use client";
/**
 * Engagement Dashboard tab (approved mockup: design/mockups/engagement-v2.html → Dashboard).
 * Several dashboards per user per engagement (tabs + "+ New Dashboard", blank or from a template), each a Rearrange Tiles
 * board (shared `Tiles`: drag to move, edge resize, sizes, hide / restore, saved per user). "+ Add Tile" opens the Tile
 * Library; "Customize" and "Build A Custom Tile" open the Custom Tile Builder. Any dashboard can be saved as a template
 * and used on any engagement. Everything is saved per user in user_layouts.
 */
import { useMemo, useState } from "react";
import { Tiles, RearrangeButton, type TileDef } from "@/components/ui/Tiles";
import { ActionMenu, type ActionItem } from "@/components/ui/ActionMenu";
import { InfoTip } from "@/components/ui/InfoTip";
import { Modal } from "@/components/ui/Modal";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { useToast } from "@/components/ui/Toast";
import { useLayoutStore } from "@/lib/useLayout";
import { term } from "@/lib/terms";
import { autoDescription, buildDashboard, colorVar, SIZE_W, sourceRows, toCsv, type DashRaw, type TileConfig } from "@/lib/engagement-v2/dashboardData";
import {
  addDash, addTile, BUILTIN_TEMPLATES, catalogTile, cleanDashState, cleanTemplates, customFromCatalog, defaultDashState, deleteDash, duplicateTile, fromTemplate,
  removeTile, renameDash, replaceTile, tileName, toTemplate, uniqueName, type CatalogTile, type DashState, type DashTile, type Template, type TemplateState,
} from "@/lib/engagement-v2/dashboardState";
import { builtinBody, customBody, tileDataset, words, type Ctx } from "./tileBodies";
import { TileLibrary } from "./TileLibrary";
import { TileBuilder } from "./TileBuilder";
import "./dashboard.css";

type BuilderState = { mode: "add" | "edit"; tileId?: string; cfg: TileConfig };
type Dialog = { kind: "new" } | { kind: "rename" } | { kind: "template" } | { kind: "delete" } | null;

export function DashboardBoard({ raw, engagementId, userName }: { raw: DashRaw; engagementId: string; userName: string }) {
  const toast = useToast();
  const [stored, saveState] = useLayoutStore<DashState>(`eng-dash:${engagementId}`, defaultDashState());
  const [storedTpl, saveTpl] = useLayoutStore<TemplateState>("eng-dash-templates", { v: 1, templates: [] });
  const state = useMemo(() => cleanDashState(stored), [stored]);
  const myTemplates = useMemo(() => cleanTemplates(storedTpl).templates, [storedTpl]);
  const dash = state.dashboards.find((d) => d.id === state.active) ?? state.dashboards[0];
  const [editing, setEditing] = useState(false);
  const [lib, setLib] = useState(false);
  const [builder, setBuilder] = useState<BuilderState | null>(null);
  const [view, setView] = useState<DashTile | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);

  const ctx: Ctx = useMemo(() => ({ raw, data: buildDashboard(raw), rows: sourceRows(raw) }), [raw]);
  const update = (next: DashState) => saveState(next);

  /* ---- tile actions ---- */
  const addBuiltin = (t: CatalogTile) => { update(addTile(state, dash.id, { kind: "builtin", key: t.key, w: SIZE_W[t.size] })); setLib(false); toast(`${words(t.name)} Added`); };
  const saveBuilder = (cfg: TileConfig) => {
    if (!builder) return;
    if (builder.mode === "edit" && builder.tileId) {
      const cur = dash.tiles.find((x) => x.id === builder.tileId);
      update(replaceTile(state, dash.id, builder.tileId, { kind: "custom", cfg, w: cur?.w ?? SIZE_W[cfg.size] })); toast("Tile Saved");
    } else { update(addTile(state, dash.id, { kind: "custom", cfg, w: SIZE_W[cfg.size] })); toast(`${cfg.title} Added`); }
    setBuilder(null);
  };
  const editTile = (t: DashTile) => setBuilder({ mode: "edit", tileId: t.id, cfg: t.kind === "custom" ? t.cfg : customFromCatalog(t.key) });

  function exportCsv(t: DashTile) {
    const ds = tileDataset(t, ctx);
    const blob = new Blob([toCsv(ds.head, ds.rows)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
    a.download = `${(words(tileName(t)) || "tile").replace(/[^\w\s-]+/g, "").trim().replace(/\s+/g, "-").toLowerCase()}.csv`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast("CSV Downloaded");
  }

  const tiles: TileDef[] = dash.tiles.map((t) => {
    const cat = t.kind === "builtin" ? catalogTile(t.key) : undefined;
    const b = t.kind === "custom" ? customBody(t.cfg, ctx, `edb-${engagementId}-${t.id}`) : builtinBody(t.key, ctx);
    const title = words(tileName(t));
    const help = t.kind === "custom" ? (t.cfg.description.trim() || autoDescription(t.cfg)) : words(cat?.desc ?? "");
    const others = state.dashboards.filter((d) => d.id !== dash.id);
    const items: ActionItem[] = [
      { label: t.kind === "custom" ? "Edit" : "Edit (Customize)", onSelect: () => editTile(t) },
      { label: "Duplicate", onSelect: () => { update(duplicateTile(state, dash.id, t.id)); toast("Tile Duplicated — Added At The End"); } },
      { label: "View Data + Export", onSelect: () => setView(t) },
      { label: "Export CSV", onSelect: () => exportCsv(t) },
      ...others.slice(0, 4).map((d) => ({ label: `Copy To ${d.name}`, onSelect: () => { update(duplicateTile(state, dash.id, t.id, d.id)); toast(`Copied To ${d.name}`); } })),
      { label: "Remove", danger: true, onSelect: () => { update(removeTile(state, dash.id, t.id)); toast(`${title} Removed`); } },
    ];
    return {
      id: t.id, title, w: t.w, meta: b.meta, color: t.kind === "custom" ? colorVar(t.cfg.color) : b.color,
      action: <span className="edb-tact"><InfoTip text={help} label={`About ${title}`} /><ActionMenu items={items} label={`${title} Actions`} /></span>,
      body: b.body,
    };
  });

  const otherNames = state.dashboards.filter((d) => d.id !== dash.id).map((d) => d.name.toLowerCase());
  const dashItems: ActionItem[] = [
    { label: "Rename Dashboard", onSelect: () => setDialog({ kind: "rename" }) },
    { label: "Duplicate Dashboard", onSelect: () => { update(addDash(state, fromTemplate(toTemplate(dash, dash.name), uniqueName(state, dash.name)))); toast("Dashboard Duplicated"); } },
    { label: "Save As Template", onSelect: () => setDialog({ kind: "template" }) },
    { label: "Delete Dashboard", danger: true, disabled: state.dashboards.length < 2, title: state.dashboards.length < 2 ? "You need at least one dashboard" : undefined, onSelect: () => setDialog({ kind: "delete" }) },
  ];

  return (
    <div className="edb">
      <div className="edb-bar">
        <div className="edb-tabs" role="tablist" aria-label="Dashboards">
          {state.dashboards.map((d) => (
            <button key={d.id} type="button" role="tab" aria-selected={d.id === dash.id} className={`tab ${d.id === dash.id ? "on" : ""}`} title={d.name}
              onClick={() => { if (editing) setEditing(false); update({ ...state, active: d.id }); }}><span className="ell" title={d.name}>{d.name}</span><span className="cnt">{d.tiles.length}</span></button>))}
          <button type="button" className="tab edb-newdash" onClick={() => setDialog({ kind: "new" })}>+ New Dashboard</button>
        </div>
        <div className="edb-acts">
          {!editing && <>
            <ActionMenu items={dashItems} label="Dashboard Options" />
            <button type="button" className="btn primary shimmer" onClick={() => setLib(true)}>+ Add Tile</button>
            <RearrangeButton onClick={() => setEditing(true)} />
          </>}
        </div>
      </div>

      {dash.tiles.length ? (
        <div className="edb-board">
          <Tiles key={dash.id} pageKey={`eng-dash:${engagementId}:${dash.id}`} tiles={tiles} editing={editing} setEditing={setEditing} />
        </div>
      ) : (
        <div className="empty-state edb-blank"><b>This Dashboard Is Empty</b><span>Add tiles from the library or build your own.</span>
          <button type="button" className="btn primary" onClick={() => setLib(true)}>+ Add Tile</button></div>
      )}

      {lib && <TileLibrary onClose={() => setLib(false)} onAdd={addBuiltin} onBoard={(k) => dash.tiles.some((t) => t.kind === "builtin" && t.key === k)}
        onCustomize={(t) => { setLib(false); setBuilder({ mode: "add", cfg: customFromCatalog(t.key) }); }}
        onBuild={() => { setLib(false); setBuilder({ mode: "add", cfg: customFromCatalog("catbar") }); }} />}
      {builder && <TileBuilder initial={builder.cfg} mode={builder.mode} ctx={ctx} onCancel={() => setBuilder(null)} onSave={saveBuilder} />}
      {view && <ViewData tile={view} ctx={ctx} onClose={() => setView(null)} onExport={() => exportCsv(view)} />}

      {dialog?.kind === "new" && <NewDashboard templates={myTemplates} onClose={() => setDialog(null)} suggest={uniqueName(state, "New Dashboard")}
        onDeleteTemplate={(id) => { saveTpl({ v: 1, templates: myTemplates.filter((t) => t.id !== id) }); toast("Template Deleted"); }}
        onCreate={(name, tpl) => { const nd = fromTemplate(tpl ?? { tiles: [] }, uniqueName(state, name)); update(addDash(state, nd)); setDialog(null); toast(`${nd.name} Created`); }} />}
      {dialog?.kind === "rename" && <NameDialog title="Rename Dashboard" label="Dashboard Name" initial={dash.name} action="Save" taken={otherNames} onClose={() => setDialog(null)}
        onSave={(n) => { update(renameDash(state, dash.id, n)); setDialog(null); }} />}
      {dialog?.kind === "template" && <NameDialog title="Save As Template" label="Template Name" initial={dash.name} action="Save Template" onClose={() => setDialog(null)}
        note={`Saves this dashboard's tiles for ${userName ? userName.split(/[\s@]/)[0] : "you"} to start a dashboard on any ${term("engagement").inSentence}.`}
        onSave={(n) => { saveTpl({ v: 1, templates: [...myTemplates.filter((t) => t.name.toLowerCase() !== n.toLowerCase()), toTemplate(dash, n)] }); setDialog(null); toast("Template Saved"); }} />}
      {dialog?.kind === "delete" && (
        <Modal title="Delete Dashboard" tone="danger" onClose={() => setDialog(null)}
          footer={<><button type="button" className="btn" onClick={() => setDialog(null)}>Cancel</button>
            <button type="button" className="btn danger solid" onClick={() => { update(deleteDash(state, dash.id)); setDialog(null); toast("Dashboard Deleted"); }}>Delete Dashboard</button></>}>
          <p style={{ margin: 0 }}>Delete <b>{dash.name}</b> and its {dash.tiles.length} {dash.tiles.length === 1 ? "tile" : "tiles"}? Your data isn&apos;t touched, only this view.</p>
        </Modal>)}
    </div>
  );
}

/* ---------------------------------------------------------------- dialogs */

function NewDashboard({ templates, suggest, onClose, onCreate, onDeleteTemplate }: {
  templates: Template[]; suggest: string; onClose: () => void; onCreate: (name: string, tpl: Template | null) => void; onDeleteTemplate: (id: string) => void;
}) {
  const [name, setName] = useState(suggest); const [pick, setPick] = useState<string>("blank");
  const all = [...BUILTIN_TEMPLATES, ...templates];
  const tpl = all.find((t) => t.id === pick) ?? null;
  const opt = (id: string, label: string, sub: string, mine?: boolean) => (
    <div key={id} className={`edb-tpl ${pick === id ? "on" : ""}`}>
      <button type="button" className="edb-tpl-b" aria-pressed={pick === id} onClick={() => { setPick(id); if (id !== "blank" && (name === suggest || all.some((t) => t.name === name))) setName(label); }}>
        <b className="ell" title={label}>{label}</b><small className="ell" title={sub}>{sub}</small></button>
      {mine && <button type="button" className="btn sm icon ghost" aria-label={`Delete Template ${label}`} title="Delete Template" onClick={() => { onDeleteTemplate(id); if (pick === id) setPick("blank"); }}>✕</button>}
    </div>);
  return (
    <Modal title="New Dashboard" onClose={onClose} footer={<><button type="button" className="btn" onClick={onClose}>Cancel</button>
      <button type="button" className="btn primary" disabled={!name.trim()} onClick={() => onCreate(name, tpl)}>Create Dashboard</button></>}>
      <div className="field-row"><label className="fl" htmlFor="edb-nd-name">Dashboard Name</label><input id="edb-nd-name" className="inp" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></div>
      <div className="field-row"><span className="fl">Start From</span>
        <div className="edb-tpls">
          {opt("blank", "Blank", "Add your own tiles")}
          {BUILTIN_TEMPLATES.map((t) => opt(t.id, t.name, `${t.tiles.length} Tiles · Built In`))}
          {templates.length > 0 && <div className="eyebrow" style={{ marginTop: 6 }}>My Templates</div>}
          {templates.map((t) => opt(t.id, t.name, `${t.tiles.length} Tiles · Any ${term("engagement").singular}`, true))}
        </div></div>
    </Modal>
  );
}

function NameDialog({ title, label, initial, action, note, taken = [], onClose, onSave }: {
  title: string; label: string; initial: string; action: string; note?: string; taken?: string[]; onClose: () => void; onSave: (name: string) => void;
}) {
  const [v, setV] = useState(initial); const dup = taken.includes(v.trim().toLowerCase());
  return (
    <Modal title={title} onClose={onClose} footer={<><button type="button" className="btn" onClick={onClose}>Cancel</button>
      <button type="button" className="btn primary" disabled={!v.trim() || dup} onClick={() => onSave(v.trim())}>{action}</button></>}>
      <div className="field-row"><label className="fl" htmlFor="edb-name">{label}</label>
        <input id="edb-name" className="inp" value={v} maxLength={40} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && v.trim() && !dup) onSave(v.trim()); }} />
        {dup ? <span className="err">Another dashboard already has that name.</span> : note ? <span className="note">{note}</span> : null}</div>
    </Modal>
  );
}

type VRow = { id: string; cells: (string | number)[] };
function ViewData({ tile, ctx, onClose, onExport }: { tile: DashTile; ctx: Ctx; onClose: () => void; onExport: () => void }) {
  const ds = useMemo(() => tileDataset(tile, ctx), [tile, ctx]);
  const rows: VRow[] = ds.rows.map((c, i) => ({ id: String(i), cells: c }));
  const cols: Column<VRow>[] = ds.head.map((h, i) => ({ key: `c${i}`, label: h, numeric: ds.numeric[i], width: ds.numeric[i] ? 1 : 2,
    text: (r) => { const v = r.cells[i]; return typeof v === "number" ? v.toLocaleString("en-US") : String(v ?? ""); }, sortValue: (r) => r.cells[i] }));
  return (
    <Modal title={`${words(tileName(tile))} · Data`} onClose={onClose} className="edb-view"
      footer={<><span className="note edb-vcount">{rows.length} {rows.length === 1 ? "Row" : "Rows"}</span><button type="button" className="btn" onClick={onClose}>Close</button>
        <button type="button" className="btn primary" disabled={!rows.length} onClick={onExport}>Export CSV</button></>}>
      {rows.length ? <DataTable tableKey={`edb-view-${tile.kind === "custom" ? "custom" : tile.key}-${ds.head.length}`} columns={cols} rows={rows} /> : <div className="empty-state">No rows behind this tile yet.</div>}
    </Modal>
  );
}
