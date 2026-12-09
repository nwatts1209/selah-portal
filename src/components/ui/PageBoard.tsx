"use client";
import Link from "next/link";
import { useState } from "react";
import { DetailsButton, KpiGroup, type DetailRow, type Details } from "./DetailsPanel";
import { RearrangeButton, Tiles, type TileDef } from "./Tiles";

/**
 * Tile boards for main/list pages (design/mockups/services-tile-board.html): Key Numbers metric tiles, the page's list in
 * a tile and a few supporting tiles, all on one Rearrange Tiles board saved per user.
 *
 *   const board = usePageBoard();
 *   <PageHeader actions={<>…{board.button}</>} />
 *   <PageBoard pageKey="services" board={board} tiles={[...metricTiles, listTile, ...]} />
 */
export function usePageBoard() {
  const [editing, setEditing] = useState(false);
  return { editing, setEditing, button: editing ? null : <RearrangeButton onClick={() => setEditing(true)} /> };
}
export type PageBoardState = ReturnType<typeof usePageBoard>;

export function PageBoard({ pageKey, tiles, board }: { pageKey: string; tiles: TileDef[]; board: PageBoardState }) {
  return (
    <KpiGroup className="board-wrap">
      <Tiles pageKey={`board:${pageKey}`} tiles={tiles} editing={board.editing} setEditing={board.setEditing} className="mixboard" hiddenLabel="Add A Tile:"
        hint={<>Drag a tile to move it. Drag an edge or corner to resize. Tick ☐ to pick tiles, then Copy Size and Paste To Picked.</>} />
    </KpiGroup>
  );
}

/** A short list of records (3–5) for a supporting tile. Rows link to their record; a bar shows when `progress` is set. */
export function MiniList({ rows, max = 5, empty }: { rows: DetailRow[]; max?: number; empty: string }) {
  if (!rows.length) return <p className="note" style={{ margin: 0 }}>{empty}</p>;
  return (
    <ul className="mini">
      {rows.slice(0, max).map((r) => {
        const inner = <>
          <span className="mt" title={r.title}>{r.title}</span>
          {r.value ? <b className="mv" style={r.valueColor ? { color: r.valueColor } : undefined}>{r.value}</b> : r.pill ? <span className={`pill ${TONE[r.pill.tone ?? "muted"] ?? "p-mute"} mv`}>{r.pill.text}</span> : null}
          {r.sub && <span className="ms" title={r.sub}>{r.sub}</span>}
          {r.progress != null && <span className="mb"><i style={{ width: `${Math.max(2, Math.min(100, r.progress))}%` }} /></span>}
        </>;
        return <li key={r.id}>{r.href ? <Link href={r.href}>{inner}</Link> : r.onClick ? <button type="button" onClick={r.onClick}>{inner}</button> : <div>{inner}</div>}</li>;
      })}
    </ul>
  );
}
const TONE: Record<string, string> = { gold: "p-gold", lime: "p-done", red: "p-bad", amber: "p-att", blue: "p-info", muted: "p-mute" };

/**
 * A supporting tile that shows the first few rows of a list, with "See All ›" (the shared Details panel, rule 9b)
 * when there are more.
 */
export function listTile({ id, title, meta, w = 8, color, rows, max = 5, empty, details, startHidden }: {
  id: string; title: string; meta?: string; w?: number; color?: string; rows: DetailRow[]; max?: number; empty: string;
  /** Extra panel fields (number, description, filter groups). */
  details?: Omit<Details, "rows">; startHidden?: boolean;
}): TileDef {
  return {
    id, title, meta, w, color, startHidden,
    action: rows.length > max ? <DetailsButton title={title} color={color} details={() => ({ ...details, rows })} /> : undefined,
    body: <MiniList rows={rows} max={max} empty={empty} />,
  };
}
