"use client";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { useLayoutStore } from "@/lib/useLayout";
import { countOf } from "@/lib/bulk";
import { useBulkSelection, type BulkOptions, type ExportCol } from "./Bulk";
import { ActionMenu, type ActionItem } from "./ActionMenu";
import { Icon } from "./Icon";

export type CardSize = "S" | "M" | "L";
export type CardViewPrefs = { mode: "list" | "cards"; size: CardSize; group: boolean };
const DEFAULT_PREFS: CardViewPrefs = { mode: "list", size: "M", group: false };

/** List / Cards choice, card size and grouping for one page, remembered per user (user_layouts, local copy first). */
export function useCardView(pageKey: string): [CardViewPrefs, (patch: Partial<CardViewPrefs>) => void] {
  const [saved, save] = useLayoutStore<CardViewPrefs>(`view:${pageKey}`, DEFAULT_PREFS);
  const prefs = { ...DEFAULT_PREFS, ...saved };
  return [prefs, (patch) => save({ ...prefs, ...patch })];
}

/**
 * Toolbar controls for a List / Cards page: Group By and Card Size (Cards only), then the List / Cards switch.
 * Sits at the right end of the page's `.toolbar`.
 */
export function CardViewControls({ id, prefs, set, groupLabel }: {
  id: string; prefs: CardViewPrefs; set: (patch: Partial<CardViewPrefs>) => void;
  /** What cards can be grouped by, e.g. "Company". Leave out for no grouping. */
  groupLabel?: string;
}) {
  const cards = prefs.mode === "cards";
  return (
    <div className="cv-ctrls">
      {cards && groupLabel && (
        <div className="field-row"><label className="fl" htmlFor={`${id}-grp`}>Group By</label>
          <select id={`${id}-grp`} className="sel" value={prefs.group ? "g" : ""} onChange={(e) => set({ group: e.target.value === "g" })}>
            <option value="">No Grouping</option><option value="g">{groupLabel}</option>
          </select></div>
      )}
      {cards && (
        <div className="field-row"><span className="fl" id={`${id}-size`}>Card Size</span>
          <div className="segbtns cv-seg" role="group" aria-labelledby={`${id}-size`}>
            {(["S", "M", "L"] as const).map((z) => (
              <button key={z} type="button" className={prefs.size === z ? "on" : ""} aria-pressed={prefs.size === z} onClick={() => set({ size: z })}
                title={{ S: "Small Cards", M: "Medium Cards", L: "Large Cards" }[z]}>{z}</button>
            ))}
          </div></div>
      )}
      <div className="field-row"><span className="fl" id={`${id}-view`}>View</span>
        <div className="segbtns cv-seg" role="group" aria-labelledby={`${id}-view`}>
          <button type="button" className={!cards ? "on" : ""} aria-pressed={!cards} onClick={() => set({ mode: "list" })}><Icon name="list" size={16} />List</button>
          <button type="button" className={cards ? "on" : ""} aria-pressed={cards} onClick={() => set({ mode: "cards" })}><Icon name="fit" size={16} />Cards</button>
        </div></div>
    </div>
  );
}

/**
 * Card view of a list of records (the Cards half of List / Cards). Cards size to their content in a fluid grid,
 * open on click or Enter, have a checkbox (shown on hover or while selecting) and a ⋯ menu for less-used actions.
 * Selecting shows the same bulk bar as the list (Edit / Delete / Export Selected and page actions).
 */
export function CardGrid<T extends { id?: string }>({ viewKey, rows, size, groupOf, onOpen, nameOf, card, menu, bulk, exportCols, empty = "Nothing here yet." }: {
  /** Used for the export file name (match the list's table key). */
  viewKey: string;
  /** Rows in the order they show (already filtered and sorted). */
  rows: T[];
  size: CardSize;
  /** When set, cards are grouped under this heading (groups keep the order they first appear in). */
  groupOf?: (row: T) => string;
  onOpen: (row: T) => void;
  nameOf: (row: T) => string;
  /** The card's contents (the checkbox and ⋯ menu are added around it). */
  card: (row: T, size: CardSize) => ReactNode;
  menu?: (row: T) => ActionItem[];
  bulk?: BulkOptions<T>;
  exportCols: ExportCol<T>[];
  empty?: ReactNode;
}) {
  const groups = useMemo(() => {
    if (!groupOf) return [{ key: "", rows }];
    const m = new Map<string, T[]>();
    rows.forEach((r) => { const k = groupOf(r); m.set(k, [...(m.get(k) ?? []), r]); });
    return [...m].map(([key, rs]) => ({ key, rows: rs }));
  }, [rows, groupOf]);
  const ordered = useMemo(() => groups.flatMap((g) => g.rows), [groups]);
  const bs = useBulkSelection({ bulk, rows, ordered, exportCols, fileKey: viewKey });
  const allBox = useRef<HTMLInputElement>(null);
  useEffect(() => { if (allBox.current) allBox.current.indeterminate = bs.hs === "some"; }, [bs.hs]);
  const noun = bulk?.noun ?? { singular: "Card", plural: "Cards" };
  const selecting = bs.chosen.length > 0;

  const one = (r: T) => {
    const on = bs.isOn(r);
    const name = nameOf(r) || "Untitled";
    const items = menu?.(r) ?? [];
    return (
      <article key={r.id} className={`cv-card cv-${size.toLowerCase()} ${on ? "sel" : ""} ${items.length ? "has-menu" : ""} ${bs.on ? "has-cb" : ""}`} tabIndex={0} aria-label={name}
        onClick={() => onOpen(r)} onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) onOpen(r); }}>
        {bs.on && r.id && (
          <span className="cv-cb" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
            <input type="checkbox" className="selbox" checked={on} aria-label={`Select ${name}`}
              onChange={(e) => bs.toggle(r.id!, (e.nativeEvent as MouseEvent).shiftKey === true, e.target.checked)} />
          </span>
        )}
        {items.length > 0 && (
          <span className="cv-menu" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
            <ActionMenu items={items} label={`More Actions For ${name}`} />
          </span>
        )}
        {card(r, size)}
      </article>
    );
  };

  return (
    <div className="cv-wrap">
      {bs.on && rows.length > 0 && (
        <div className="cv-head">
          <label className="cv-all">
            <input ref={allBox} type="checkbox" className="selbox" checked={bs.hs === "all"} onChange={bs.toggleAll}
              aria-label={bs.hs === "all" ? "Clear Selection" : `Select All ${countOf(bs.order.length, noun)} Shown`} />
            <span>Select All</span>
          </label>
          <span className="note">{countOf(rows.length, noun)}</span>
        </div>
      )}
      {rows.length === 0 && <div className="cv-empty">{empty}</div>}
      {groups.map((g) => g.rows.length > 0 && (
        <section key={g.key || "all"} className="cv-group" aria-label={g.key || undefined}>
          {g.key && <h3 className="cv-gh"><span>{g.key}</span><span className="cv-gn">{g.rows.length}</span></h3>}
          <div className={`cv-grid cv-grid-${size.toLowerCase()} ${selecting ? "selecting" : ""}`}>{g.rows.map(one)}</div>
        </section>
      ))}
      {bs.ui}
    </div>
  );
}
