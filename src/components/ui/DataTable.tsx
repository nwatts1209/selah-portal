"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLayoutStore } from "@/lib/useLayout";
import { bulkFields, headerState, selectRange, toCsv, countOf } from "@/lib/bulk";
import { BulkBar, BulkDeleteDialog, BulkEditDrawer, type BulkOptions } from "./Bulk";
import type { TagMode } from "@/lib/bulkActions";
import { Icon } from "./Icon";

export type Column<T> = {
  key: string;
  label: string;
  width?: number;            // relative weight
  numeric?: boolean;
  render?: (row: T) => React.ReactNode;
  text?: (row: T) => string; // plain text for hover helper + default sort
  sortValue?: (row: T) => string | number | Date | null | undefined;
};

/** Width of the checkbox column (not resizable). */
const SEL_W = 44;

/**
 * Glow Rail table: sortable, resizable columns (saved per user), rows become cards on phones.
 * Pass `bulk` to add row checkboxes (select all shown, shift-click ranges) and the bulk bar (DESIGN rule 20).
 */
export function DataTable<T extends { id?: string }>({ tableKey, columns, rows, onRowClick, empty = "Nothing here yet.", bulk, rowClass }: {
  tableKey: string; columns: Column<T>[]; rows: T[]; onRowClick?: (row: T) => void; empty?: React.ReactNode; bulk?: BulkOptions<T>;
  /** Extra class for a row (e.g. the row open in a side editor). */
  rowClass?: (row: T) => string;
}) {
  const [saved, save] = useLayoutStore<{ widths: number[] | null; sort: { key: string; dir: 1 | -1 } | null }>(`table:${tableKey}`, { widths: null, sort: null });
  const [widths, setWidths] = useState<number[] | null>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  const [tableW, setTableW] = useState(0);
  const hasBulk = !!bulk;
  useEffect(() => {
    const el = tableRef.current?.parentElement;
    if (!el || !hasBulk || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setTableW(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasBulk]);
  const defaults = columns.map((c) => c.width ?? 1);
  const w = widths ?? (saved.widths && saved.widths.length === columns.length ? saved.widths : defaults);
  const total = w.reduce((a, b) => a + b, 0);
  const sort = saved.sort;
  useEffect(() => setWidths(null), [saved.widths]);

  const val = (c: Column<T>, r: T) => {
    if (c.sortValue) return c.sortValue(r);
    if (c.text) return c.text(r).toLowerCase();
    const v = (r as Record<string, unknown>)[c.key];
    return typeof v === "string" ? v.toLowerCase() : (v as number | null);
  };
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const c = columns.find((x) => x.key === sort.key);
    if (!c) return rows;
    return [...rows].sort((a, b) => {
      const va = val(c, a), vb = val(c, b);
      if (va == null || va === "") return 1;
      if (vb == null || vb === "") return -1;
      return (va > vb ? 1 : va < vb ? -1 : 0) * sort.dir;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, sort, columns]);

  // ---------- Selection (only when `bulk` is passed) ----------
  const sel = !!bulk;
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const anchor = useRef<string | null>(null);
  const order = useMemo(() => sorted.map((r) => r.id ?? "").filter(Boolean), [sorted]);
  // Clear the selection whenever the rows shown change (a filter, search, tab or a refresh after an action).
  const rowsKey = useMemo(() => rows.map((r) => r.id ?? "").sort().join(","), [rows]);
  useEffect(() => { setPicked(new Set()); anchor.current = null; }, [rowsKey]);
  const clear = useCallback(() => { setPicked(new Set()); anchor.current = null; }, []);
  const hs = headerState(order, picked);
  const headBox = useRef<HTMLInputElement>(null);
  useEffect(() => { if (headBox.current) headBox.current.indeterminate = hs === "some"; }, [hs]);
  const toggleAll = () => setPicked(hs === "all" ? new Set() : new Set(order));
  const toggle = (id: string, shift: boolean, on: boolean) => {
    const from = shift ? anchor.current : null; // read now: the updater below runs after the anchor moves
    setPicked((cur) => selectRange(order, cur, from, id, on));
    anchor.current = id;
  };
  const chosen = useMemo(() => sorted.filter((r) => r.id && picked.has(r.id)), [sorted, picked]);
  const [dialog, setDialog] = useState<null | { kind: "edit"; rows: T[]; field?: string; tagMode?: TagMode } | { kind: "delete"; rows: T[] }>(null);

  const plain = (c: Column<T>, r: T) => c.text ? c.text(r) : String((r as Record<string, unknown>)[c.key] ?? "");
  function exportCsv() {
    const csv = toCsv(columns.map((c) => c.label), chosen.map((r) => columns.map((c) => plain(c, r))));
    const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = `${tableKey}-selected.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const canEdit = sel && !bulk!.noEdit && bulkFields(bulk!.table).some((f) => !bulk!.fields || bulk!.fields.includes(f.name));
  const helpers = { rows: chosen, clear, edit: (field: string, tagMode?: TagMode) => setDialog({ kind: "edit", rows: chosen, field, tagMode }) };

  function startResize(i: number, e: React.PointerEvent<HTMLSpanElement>) {
    e.preventDefault(); e.stopPropagation();
    const grip = e.currentTarget; grip.setPointerCapture(e.pointerId); grip.classList.add("on");
    const tw = tableRef.current!.getBoundingClientRect().width - (sel ? SEL_W : 0);
    const px = w.map((x) => (x / total) * tw);
    const sx = e.clientX; let latest = px;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - sx; const pair = px[i] + px[i + 1];
      const a = Math.min(Math.max(60, px[i] + dx), pair - 60);
      latest = px.slice(); latest[i] = a; latest[i + 1] = pair - a; setWidths(latest);
    };
    const up = () => { grip.classList.remove("on"); grip.removeEventListener("pointermove", move); grip.removeEventListener("pointerup", up); save({ ...saved, widths: latest }); };
    grip.addEventListener("pointermove", move); grip.addEventListener("pointerup", up);
  }
  const reset = () => { setWidths(null); save({ ...saved, widths: null }); };
  // Browsers ignore calc(% - px) on <col>, which made every column equal width once the checkbox column was added.
  // With checkboxes, measure the table and give each column its share in pixels (percentages until measured).
  const colW = (x: number) => sel && tableW ? `${Math.floor((x / total) * (tableW - SEL_W))}px` : `${((x / total) * (sel ? 96 : 100)).toFixed(2)}%`;
  const noun = bulk?.noun ?? { singular: "Row", plural: "Rows" };

  return (
    <div className="tblwrap">
      <table className={`tbl ${sel ? "selectable" : ""}`} ref={tableRef}>
        <colgroup>{sel && <col style={{ width: SEL_W }} />}{w.map((x, i) => <col key={i} style={{ width: colW(x) }} />)}</colgroup>
        <thead>
          <tr>
            {sel && (
              <th className="selcell" scope="col">
                <input ref={headBox} type="checkbox" className="selbox" checked={hs === "all" && order.length > 0} disabled={!order.length} onChange={toggleAll}
                  aria-label={hs === "all" ? "Clear Selection" : `Select All ${countOf(order.length, noun)} Shown`} />
              </th>
            )}
            {columns.map((c, i) => {
              const on = sort?.key === c.key;
              return (
                <th key={c.key} className={`${c.numeric ? "n" : ""} ${on ? "sorted" : ""}`} title={c.label}
                  onClick={() => save({ ...saved, sort: on ? { key: c.key, dir: (sort!.dir * -1) as 1 | -1 } : { key: c.key, dir: 1 } })}
                  aria-sort={on ? (sort!.dir > 0 ? "ascending" : "descending") : "none"}>
                  {c.label}<span className="ar">{on ? (sort!.dir > 0 ? "▲" : "▼") : "↕"}</span>
                  {i < columns.length - 1 && (
                    <span className="cgrip" title="Drag To Resize, Double-Click To Reset" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => { e.stopPropagation(); reset(); }} onPointerDown={(e) => startResize(i, e)} />
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.length === 0 && <tr><td colSpan={columns.length + (sel ? 1 : 0)} data-l="" style={{ textAlign: "center", color: "var(--sl-muted)", padding: 22, whiteSpace: "normal" }}>{empty}</td></tr>}
          {sorted.map((r, ri) => {
            const isOn = sel && !!r.id && picked.has(r.id);
            const name = sel ? bulk!.nameOf(r) || "Row" : "";
            return (
              <tr key={r.id ?? ri} className={`${onRowClick ? "click" : ""} ${isOn ? "sel" : ""} ${rowClass?.(r) ?? ""}`} tabIndex={onRowClick ? 0 : undefined} aria-selected={sel ? isOn : undefined}
                onClick={() => onRowClick?.(r)} onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) onRowClick?.(r); }}>
                {sel && (
                  <td className="selcell" data-l="" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                    {r.id && <input type="checkbox" className="selbox" checked={isOn} aria-label={`Select ${name}`}
                      onChange={(e) => toggle(r.id!, (e.nativeEvent as MouseEvent).shiftKey === true, e.target.checked)} />}
                  </td>
                )}
                {columns.map((c) => (
                  <td key={c.key} className={c.numeric ? "n" : ""} data-l={c.label} title={`${c.label}: ${plain(c, r)}`}>
                    {c.render ? c.render(r) : plain(c, r)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="tblfoot"><span>{sorted.length} {sorted.length === 1 ? "Row" : "Rows"}</span><button className="linkbtn" onClick={reset}>Reset Columns</button></div>
      {sel && chosen.length > 0 && (
        <BulkBar count={chosen.length} noun={bulk!.noun} onClear={clear}
          onEdit={canEdit ? () => setDialog({ kind: "edit", rows: chosen }) : undefined}
          onDelete={bulk!.noDelete ? undefined : () => setDialog({ kind: "delete", rows: chosen })}
          buttons={bulk!.buttons?.(helpers)}
          items={[...(bulk!.actions?.(helpers) ?? []), { label: "Export Selected (CSV)", icon: <Icon name="download" />, onSelect: exportCsv, title: `Download ${countOf(chosen.length, bulk!.noun)} as a spreadsheet` }]} />
      )}
      {sel && dialog?.kind === "edit" && (
        <BulkEditDrawer table={bulk!.table} rows={dialog.rows} noun={bulk!.noun} nameOf={bulk!.nameOf} ctx={bulk!.ctx} allow={bulk!.fields}
          start={dialog.field ? { field: dialog.field, tagMode: dialog.tagMode } : undefined} onClose={() => setDialog(null)} onDone={clear} />
      )}
      {sel && dialog?.kind === "delete" && (
        <BulkDeleteDialog table={bulk!.table} rows={dialog.rows} noun={bulk!.noun} nameOf={bulk!.nameOf} onClose={() => setDialog(null)} onDone={clear} />
      )}
    </div>
  );
}
