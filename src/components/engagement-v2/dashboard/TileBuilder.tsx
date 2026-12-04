"use client";
/**
 * Custom Tile Builder (DESIGN §8 Card Builder): settings on the left, a live animated preview on the right, a drag bar
 * between them (saved per user); on phones the two panes become tabs. Combining data sources only offers the measures
 * and groupings they all share, plus "Source".
 */
import { useMemo, useRef, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { InfoTip } from "@/components/ui/InfoTip";
import { useLayoutStore } from "@/lib/useLayout";
import {
  autoDescription, builderOptions, CALCS, CHARTS, cleanConfig, COLORS, colorVar, COMBINES, fieldValues, formulaProblem, RANGES, SIZE_W, SORTS, SOURCE_KEYS, SOURCES,
  type Calc, type ChartKind, type Combine, type Filter, type RangeKey, type SizeKey, type SortKey, type SourceKey, type TileConfig,
} from "@/lib/engagement-v2/dashboardData";
import { ChartIcon } from "./charts";
import { customBody, sourceName, words, type Ctx } from "./tileBodies";

export function TileBuilder({ initial, mode, ctx, onCancel, onSave }: {
  initial: TileConfig; mode: "add" | "edit"; ctx: Ctx; onCancel: () => void; onSave: (cfg: TileConfig) => void;
}) {
  const [cfg, setCfgRaw] = useState<TileConfig>(() => cleanConfig(initial));
  const setCfg = (p: Partial<TileConfig>) => setCfgRaw((c) => cleanConfig({ ...c, ...p }));
  const [pane, setPane] = useState<"a" | "b">("a");
  const [split, saveSplit] = useLayoutStore<number>("split:edb-builder", 540);
  const [live, setLive] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const o = builderOptions(cfg.sources);
  const multi = cfg.sources.length > 1;
  const problem = cfg.calc === "formula" ? formulaProblem(cfg.formula, cfg.sources) : "";
  // Combined sources: offer the shared measures (e.g. Amount); one source: its own measure names.
  const measureFields = o.measures.filter((m) => m.key !== "__count").map((m) => [m.key, m.label] as [string, string]);
  const desc = autoDescription(cfg);
  const prevKey = useMemo(() => JSON.stringify({ ...cfg, title: "", description: "" }), [cfg]);
  const preview = customBody(cfg, ctx, "edb-builder-preview");

  function startDrag(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault(); const bar = e.currentTarget; bar.setPointerCapture(e.pointerId); bar.classList.add("on");
    const x0 = box.current!.getBoundingClientRect().left, max = box.current!.clientWidth - 300; let w = split;
    const mv = (ev: PointerEvent) => { w = Math.min(Math.max(ev.clientX - x0, 320), max); setLive(w); };
    const up = () => { bar.classList.remove("on"); bar.removeEventListener("pointermove", mv); bar.removeEventListener("pointerup", up); saveSplit(w); setLive(null); };
    bar.addEventListener("pointermove", mv); bar.addEventListener("pointerup", up);
  }
  const toggleSource = (s: SourceKey) => {
    const on = cfg.sources.includes(s);
    if (on && cfg.sources.length === 1) return;
    setCfg({ sources: on ? cfg.sources.filter((x) => x !== s) : [...cfg.sources, s] });
  };
  const setFilter = (i: number, p: Partial<Filter>) => setCfg({ filters: cfg.filters.map((f, j) => (j === i ? { ...f, ...p, ...(p.field ? { value: "" } : {}) } : f)) });
  const insertField = (label: string) => setCfg({ formula: `${cfg.formula.trim()}${cfg.formula.trim() ? " " : ""}[${label}]` });

  const footer = <>
    <button type="button" className="btn" onClick={onCancel}>Cancel</button>
    <button type="button" className="btn primary" disabled={!!problem} title={problem || undefined} onClick={() => onSave({ ...cfg, title: cfg.title.trim() || "Custom Tile" })}>{mode === "add" ? "Add To Dashboard" : "Save Tile"}</button>
  </>;

  return (
    <Modal title="Custom Tile Builder" onClose={onCancel} footer={footer} className="edb-builder" initialFocus="#edb-b-title">
      <div className="ptabs edb-ptabs" role="tablist" aria-label="Builder Panes">
        <button type="button" role="tab" aria-selected={pane === "a"} className={`tab ${pane === "a" ? "on" : ""}`} onClick={() => setPane("a")}>Settings</button>
        <button type="button" role="tab" aria-selected={pane === "b"} className={`tab ${pane === "b" ? "on" : ""}`} onClick={() => setPane("b")}>Preview</button>
      </div>
      <div className="split edb-bsplit" ref={box} style={{ "--left": `${Math.round(live ?? split)}px` } as React.CSSProperties}>
        <div className={`pane edb-bpane ${pane === "a" ? "show" : ""}`}>
          <div className="field-row"><label className="fl" htmlFor="edb-b-title">Tile Title</label>
            <input id="edb-b-title" className="inp" value={cfg.title} maxLength={80} onChange={(e) => setCfgRaw((c) => ({ ...c, title: e.target.value }))} /></div>

          <div className="field-row"><span className="fl edb-flab">Data Sources <InfoTip text="Pick one or more. Combined sources only offer the measures and groupings they all share, plus Source." /></span>
            <div className="chips" role="group" aria-label="Data Sources">{SOURCE_KEYS.map((s) => (
              <button key={s} type="button" className={`chip ${cfg.sources.includes(s) ? "on" : ""}`} aria-pressed={cfg.sources.includes(s)} title={SOURCES[s].help} onClick={() => toggleSource(s)}>
                {cfg.sources.includes(s) ? "✓ " : ""}{sourceName(s)}</button>))}</div></div>

          <div className="form-grid edb-fg">
            <div className="field-row"><label className="fl" htmlFor="edb-b-measure">Measure</label>
              <select id="edb-b-measure" className="sel" value={cfg.measure} onChange={(e) => setCfg({ measure: e.target.value, calc: e.target.value === "__count" && cfg.calc !== "formula" ? "count" : cfg.calc === "count" ? "sum" : cfg.calc })}>
                {o.measures.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}</select>
              {multi && <span className="note">Shared By All Sources</span>}</div>
            <div className="field-row"><label className="fl" htmlFor="edb-b-group">Group By</label>
              <select id="edb-b-group" className="sel" value={cfg.group} onChange={(e) => setCfg({ group: e.target.value })}>
                {o.groups.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}<option value="__none">No Grouping</option></select>
              </div>
            <div className="field-row"><label className="fl" htmlFor="edb-b-range">Date Range</label>
              <select id="edb-b-range" className="sel" value={cfg.range} onChange={(e) => setCfg({ range: e.target.value as RangeKey })}>
                {RANGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              </div>
          </div>

          <div className="field-row"><span className="fl">Calculation</span>
            <div className="edb-seg" role="group" aria-label="Calculation">{CALCS.map(([k, l]) => (
              <button key={k} type="button" className={cfg.calc === k ? "on" : ""} aria-pressed={cfg.calc === k} onClick={() => setCfg({ calc: k as Calc })}>{l}</button>))}</div>
            {cfg.calc === "formula" && <div className="edb-formula">
              <input className="inp mono" aria-label="Custom Formula" value={cfg.formula} maxLength={200} onChange={(e) => setCfgRaw((c) => ({ ...c, formula: e.target.value }))} placeholder="[amount] * 0.25" />
              <div className="chips">{measureFields.map(([k, l]) => <button key={k} type="button" className="chip" onClick={() => insertField(l)} title={`Insert [${l}]`}>+ {l}</button>)}</div>
              {problem ? <span className="err">{problem}</span> : <span className="note">Worked out for each row, then added up. Use field names in brackets, e.g. <span className="mono">[amount] * 0.25</span> for a 25% share.</span>}
            </div>}</div>

          {multi && <div className="field-row"><span className="fl edb-flab">How To Combine <InfoTip text="Add Together makes one total. Stack By Source and Side By Side keep each source's part visible on bar, line and table tiles." /></span>
            <div className="edb-seg" role="group" aria-label="How To Combine">{COMBINES.map(([k, l]) => (
              <button key={k} type="button" className={cfg.combine === k ? "on" : ""} aria-pressed={cfg.combine === k} onClick={() => setCfg({ combine: k as Combine })}>{l}</button>))}</div></div>}

          <div className="field-row"><span className="fl">Show As</span>
            <div className="edb-types" role="group" aria-label="Show As">{CHARTS.map(([k, l]) => (
              <button key={k} type="button" className={cfg.show === k ? "on" : ""} aria-pressed={cfg.show === k} onClick={() => setCfg({ show: k as ChartKind })}><ChartIcon kind={k} /><span className="ell" title={l}>{l}</span></button>))}</div></div>

          <div className="form-grid edb-fg">
            <div className="field-row"><label className="fl" htmlFor="edb-b-sort">Sort</label>
              <select id="edb-b-sort" className="sel" value={cfg.sort} onChange={(e) => setCfg({ sort: e.target.value as SortKey })}>{SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              </div>
            <div className="field-row"><label className="fl" htmlFor="edb-b-top">Show Top</label>
              <input id="edb-b-top" className="inp edb-numinp" type="number" min={0} max={50} value={cfg.top || ""} placeholder="All" onChange={(e) => setCfg({ top: Number(e.target.value) || 0 })} />
              <span className="note">Blank = All</span></div>
            <div className="field-row"><label className="fl" htmlFor="edb-b-goal">Goal</label>
              <input id="edb-b-goal" className="inp edb-numinp" type="number" min={0} value={cfg.goal ?? ""} placeholder="None" onChange={(e) => setCfg({ goal: Number(e.target.value) || null })} />
              <span className="note">Goal Line, Ring, Tracker</span></div>
          </div>

          <div className="field-row"><span className="fl edb-flab">Filters <InfoTip text="Stack as many as you like. Is keeps matches, Is Not drops them, Contains matches part of the text." /></span>
            <div className="edb-filters">{cfg.filters.map((f, i) => {
              const vals = f.field ? fieldValues(ctx.rows, cfg.sources, f.field) : [];
              return (
                <div key={i} className="edb-frow">
                  <select className="sel" aria-label={`Filter ${i + 1} Field`} value={f.field} onChange={(e) => setFilter(i, { field: e.target.value })}>
                    <option value="">Pick A Field</option>{o.filterFields.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select>
                  <select className="sel" aria-label={`Filter ${i + 1} Rule`} value={f.op} onChange={(e) => setFilter(i, { op: e.target.value as Filter["op"] })}>
                    <option value="is">Is</option><option value="not">Is Not</option><option value="has">Contains</option></select>
                  {f.op === "has" || !vals.length
                    ? <input className="inp" aria-label={`Filter ${i + 1} Value`} value={f.value} placeholder="Value" onChange={(e) => setFilter(i, { value: e.target.value })} />
                    : <select className="sel" aria-label={`Filter ${i + 1} Value`} value={f.value} onChange={(e) => setFilter(i, { value: e.target.value })}>
                      <option value="">Any</option>{vals.map((v) => <option key={v} value={v}>{v}</option>)}</select>}
                  <button type="button" className="btn sm icon ghost" aria-label={`Remove Filter ${i + 1}`} title="Remove Filter" onClick={() => setCfg({ filters: cfg.filters.filter((_, j) => j !== i) })}>✕</button>
                </div>);
            })}
            <button type="button" className="btn sm edb-addf" onClick={() => setCfg({ filters: [...cfg.filters, { field: o.filterFields[0]?.key ?? "", op: "is", value: "" }] })}>+ Add Filter</button></div></div>

          <div className="edb-row2">
            <div className="field-row"><span className="fl">Color</span>
              <div className="edb-sw" role="group" aria-label="Color">{COLORS.map(([k, l, v]) => (
                <button key={k} type="button" className={cfg.color === k ? "on" : ""} style={{ "--c": v } as React.CSSProperties} title={l} aria-label={l} aria-pressed={cfg.color === k} onClick={() => setCfg({ color: k })} />))}</div></div>
            {mode === "add" && <div className="field-row"><span className="fl edb-flab">Size <InfoTip text="S, M, L, W or XL. Change it later with Rearrange Tiles." /></span>
              <div className="edb-seg" role="group" aria-label="Size">{(Object.keys(SIZE_W) as SizeKey[]).map((s) => (
                <button key={s} type="button" className={cfg.size === s ? "on" : ""} aria-pressed={cfg.size === s} onClick={() => setCfg({ size: s })}>{s}</button>))}</div></div>}
            <label className="check"><input type="checkbox" checked={cfg.showValues} onChange={(e) => setCfg({ showValues: e.target.checked })} />Show Values</label>
          </div>

          <div className="field-row"><label className="fl" htmlFor="edb-b-desc">Back-Of-Card Description</label>
            <textarea id="edb-b-desc" className="inp" rows={2} value={cfg.description} maxLength={400} placeholder={desc} onChange={(e) => setCfgRaw((c) => ({ ...c, description: e.target.value }))} />
            <span className="note">Left blank, it&apos;s written for you.</span></div>
        </div>

        <div className="dragbar" onPointerDown={startDrag} title="Drag To Resize" role="separator" aria-orientation="vertical" aria-label="Drag To Resize" />

        <div className={`pane edb-bpane edb-ppane ${pane === "b" ? "show" : ""}`}>
          <div className="eyebrow">Live Preview</div>
          <section key={prevKey} className="card edb-prev" style={{ "--c": colorVar(cfg.color) } as React.CSSProperties}>
            <div className="c-h"><span className="dot" /><h3 title={cfg.title || "Custom Tile"}>{cfg.title || "Custom Tile"}</h3>{preview.meta && <span className="meta ell" title={preview.meta}>{preview.meta}</span>}</div>
            <div className="c-b">{preview.body}</div>
          </section>
          <div className="edb-back"><span className="eyebrow">Back Of Card</span><p className="note">{cfg.description.trim() || desc}</p></div>
          <p className="note">{words("Built from")} {cfg.sources.map(sourceName).join(" + ")}.</p>
        </div>
      </div>
    </Modal>
  );
}
