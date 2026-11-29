"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLayoutStore } from "@/lib/useLayout";

export type Column<T> = {
  key: string;
  label: string;
  width?: number;            // relative weight
  numeric?: boolean;
  render?: (row: T) => React.ReactNode;
  text?: (row: T) => string; // plain text for hover helper + default sort
  sortValue?: (row: T) => string | number | Date | null | undefined;
};

/** Glow Rail table: sortable, resizable columns (saved per user), rows become cards on phones. */
export function DataTable<T extends { id?: string }>({ tableKey, columns, rows, onRowClick, empty = "Nothing here yet." }: {
  tableKey: string; columns: Column<T>[]; rows: T[]; onRowClick?: (row: T) => void; empty?: React.ReactNode;
}) {
  const [saved, save] = useLayoutStore<{ widths: number[] | null; sort: { key: string; dir: 1 | -1 } | null }>(`table:${tableKey}`, { widths: null, sort: null });
  const [widths, setWidths] = useState<number[] | null>(null);
  const tableRef = useRef<HTMLTableElement>(null);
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

  function startResize(i: number, e: React.PointerEvent<HTMLSpanElement>) {
    e.preventDefault(); e.stopPropagation();
    const grip = e.currentTarget; grip.setPointerCapture(e.pointerId); grip.classList.add("on");
    const tw = tableRef.current!.getBoundingClientRect().width;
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
  const plain = (c: Column<T>, r: T) => c.text ? c.text(r) : String((r as Record<string, unknown>)[c.key] ?? "");

  return (
    <div className="tblwrap">
      <table className="tbl" ref={tableRef}>
        <colgroup>{w.map((x, i) => <col key={i} style={{ width: `${((x / total) * 100).toFixed(2)}%` }} />)}</colgroup>
        <thead>
          <tr>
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
          {sorted.length === 0 && <tr><td colSpan={columns.length} data-l="" style={{ textAlign: "center", color: "var(--sl-muted)", padding: 22, whiteSpace: "normal" }}>{empty}</td></tr>}
          {sorted.map((r, ri) => (
            <tr key={r.id ?? ri} className={onRowClick ? "click" : ""} tabIndex={onRowClick ? 0 : undefined}
              onClick={() => onRowClick?.(r)} onKeyDown={(e) => { if (e.key === "Enter") onRowClick?.(r); }}>
              {columns.map((c) => (
                <td key={c.key} className={c.numeric ? "n" : ""} data-l={c.label} title={`${c.label}: ${plain(c, r)}`}>
                  {c.render ? c.render(r) : plain(c, r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="tblfoot"><span>{sorted.length} {sorted.length === 1 ? "Row" : "Rows"}</span><button className="linkbtn" onClick={reset}>Reset Columns</button></div>
    </div>
  );
}
