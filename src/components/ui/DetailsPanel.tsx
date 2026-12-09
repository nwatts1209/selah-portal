"use client";
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./Icon";

/**
 * Tap For Details (DESIGN.md rule 9b). Any tile or card that stands for a list of things opens this panel:
 * a drawer on the right on desktop, a bottom sheet on a phone. It shows the number, what it means, quick filter
 * chips and the actual rows; each row opens its record. Tiles in a <KpiGroup> get ‹ › (and swipe) to move along the row.
 */

export type DetailTone = "red" | "gold" | "lime" | "blue" | "amber" | "muted";
export type DetailRow = {
  id: string; title: string; sub?: string;
  /** Two letters in the colored square. Defaults to the title's initials. */
  initials?: string;
  pill?: { text: string; tone?: DetailTone };
  /** Right-aligned number or amount. */
  value?: string; valueColor?: string;
  /** 0–100: a thin bar under the row (share of the biggest, % done, …). */
  progress?: number;
  /** Where tapping the row goes. */
  href?: string;
  /** Or what tapping it does (e.g. open a preview). The panel closes first. */
  onClick?: () => void;
  /** Which filter chip the row belongs to. */
  group?: string;
  /** A quick action button on the row (e.g. Send Reminder). */
  action?: { label: string; onClick: () => void | Promise<void> };
};
export type Details = {
  title?: string; number?: React.ReactNode; sub?: React.ReactNode; description?: React.ReactNode; color?: string;
  rows: DetailRow[];
  /** Shown when there are no rows. */
  empty?: string;
  /** "Open Full List ›" in the footer. */
  fullHref?: string; fullLabel?: string;
  /** Order of the filter chips; rows' `group` values. Chips show only when rows have 2+ groups. */
  groups?: string[];
};
/** Pass details lazily so big lists are only built when the panel opens. */
export type DetailsInput = Details | (() => Details);
export const resolveDetails = (d: DetailsInput) => (typeof d === "function" ? d() : d);

const initialsOf = (s: string) => s.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "•";
const TONE: Record<DetailTone, string> = { red: "var(--sl-red)", gold: "var(--sl-yellow-ink)", lime: "var(--sl-lime)", blue: "var(--sl-blue-soft)", amber: "var(--sl-amber)", muted: "var(--sl-muted)" };

/** The panel itself. `list` + `index` let it page through a row of tiles. */
export function DetailsPanel({ list, index, onIndex, onClose }: { list: Details[]; index: number; onIndex?: (i: number) => void; onClose: () => void }) {
  const d = list[index];
  const [filter, setFilter] = useState("All");
  const [busy, setBusy] = useState<string | null>(null);
  const sheet = useRef<HTMLElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const many = list.length > 1 && !!onIndex;
  const step = useCallback((n: number) => { if (many) onIndex!((index + n + list.length) % list.length); }, [many, onIndex, index, list.length]);
  const titleId = useId();
  const color = d.color ?? "var(--sl-yellow)";

  useEffect(() => { setFilter("All"); body.current?.scrollTo(0, 0); }, [index]);
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    const { overflow } = document.body.style; document.body.style.overflow = "hidden";
    const t = window.setTimeout(() => closeBtn.current?.focus(), 30);
    return () => { window.clearTimeout(t); document.body.style.overflow = overflow; back?.focus?.(); };
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight" && !(e.target as HTMLElement).closest("input,textarea")) step(1);
      else if (e.key === "ArrowLeft" && !(e.target as HTMLElement).closest("input,textarea")) step(-1);
      else if (e.key === "Tab" && sheet.current) { // keep focus inside the panel
        const f = [...sheet.current.querySelectorAll<HTMLElement>("a[href],button:not([disabled])")];
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [onClose, step]);

  // Phone: drag the sheet down to close; swipe sideways to move between tiles.
  const touch = useRef<{ x: number; y: number; dy: number; drag: boolean } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touch.current = { x: t.clientX, y: t.clientY, dy: 0, drag: (body.current?.scrollTop ?? 0) <= 0 || !!(e.target as HTMLElement).closest(".dp-h,.dp-grab") };
  };
  const onTouchMove = (e: React.TouchEvent) => {
    const s = touch.current; if (!s?.drag || !sheet.current) return;
    s.dy = e.touches[0].clientY - s.y;
    if (s.dy > 0 && window.matchMedia("(max-width:760px)").matches) { sheet.current.style.transition = "none"; sheet.current.style.transform = `translateY(${s.dy}px)`; }
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const s = touch.current; touch.current = null; if (!s || !sheet.current) return;
    sheet.current.style.transition = ""; sheet.current.style.transform = "";
    const dx = e.changedTouches[0].clientX - s.x;
    if (s.dy > 110) onClose();
    else if (Math.abs(dx) > 70 && Math.abs(s.dy) < 40 && !(e.target as HTMLElement).closest(".dp-chips")) step(dx < 0 ? 1 : -1);
  };

  const groups = useMemo(() => {
    const present = [...new Set(d.rows.map((r) => r.group).filter(Boolean))] as string[];
    const ordered = d.groups ? [...d.groups.filter((g) => present.includes(g)), ...present.filter((g) => !d.groups!.includes(g))] : present;
    return ordered.length > 1 ? ordered : [];
  }, [d]);
  const rows = filter === "All" ? d.rows : d.rows.filter((r) => r.group === filter);

  async function act(r: DetailRow) {
    if (!r.action || busy) return;
    setBusy(r.id);
    try { await r.action.onClick(); } finally { setBusy(null); }
  }

  const rowInner = (r: DetailRow) => (
    <>
      <span className="dp-av" aria-hidden>{r.initials ?? initialsOf(r.title)}</span>
      <span className="dp-t">{r.title}</span>
      {r.sub && <span className="dp-s">{r.sub}</span>}
      {(r.value || r.pill) && <span className="dp-r">
        {r.value && <b style={r.valueColor ? { color: r.valueColor } : undefined}>{r.value}</b>}
        {r.pill && <span className="dp-pill" style={{ "--t": TONE[r.pill.tone ?? "muted"] } as React.CSSProperties}>{r.pill.text}</span>}
      </span>}
      {r.progress != null && <span className="dp-prog"><i style={{ width: `${Math.max(2, Math.min(100, r.progress))}%` }} /></span>}
    </>
  );

  return createPortal(
    <div className="dp-wrap" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <div className="dp-scrim" onClick={onClose} />
      <aside ref={sheet} className="dp" role="dialog" aria-modal="true" aria-labelledby={titleId} style={{ "--c": color } as React.CSSProperties}
        onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
        <div className="dp-grab" aria-hidden />
        <div className="dp-h">
          <div className="dp-top"><span className="dp-dot" /><h2 id={titleId}>{d.title}</h2>
            <button ref={closeBtn} className="btn icon sm ghost" onClick={onClose} aria-label="Close"><Icon name="close" /></button></div>
          {(d.number != null || d.sub) && <div className="dp-big">{d.number != null && <b>{d.number}</b>}{d.sub && <span>{d.sub}</span>}</div>}
          {d.description && <p className="dp-desc">{d.description}</p>}
          {groups.length > 0 && <div className="dp-chips" role="group" aria-label="Filter">
            {["All", ...groups].map((g) => <button key={g} type="button" aria-pressed={filter === g} onClick={() => setFilter(g)}>
              {g}<span>{g === "All" ? d.rows.length : d.rows.filter((r) => r.group === g).length}</span></button>)}
          </div>}
        </div>
        <div ref={body} className="dp-body">
          {rows.length ? rows.map((r) => (
            <div key={r.id} className={`dp-row ${r.href || r.onClick ? "go" : ""}`}>
              {r.href ? <Link href={r.href} className="dp-item">{rowInner(r)}</Link>
                : r.onClick ? <button type="button" className="dp-item" onClick={() => { onClose(); r.onClick!(); }}>{rowInner(r)}</button>
                : <div className="dp-item">{rowInner(r)}</div>}
              {r.action && <button type="button" className="btn sm dp-act" disabled={busy === r.id} onClick={() => act(r)}>{busy === r.id ? "Sending…" : r.action.label}</button>}
            </div>
          )) : <p className="dp-empty">{d.empty ?? "Nothing here right now."}</p>}
        </div>
        {(many || d.fullHref) && <div className="dp-f">
          {many && <>
            <button type="button" className="btn icon" onClick={() => step(-1)} aria-label="Previous Tile"><span aria-hidden>‹</span></button>
            <span className="dp-dots" aria-label={`${index + 1} of ${list.length}`}>{list.map((_, i) => <i key={i} className={i === index ? "on" : ""} />)}</span>
            <button type="button" className="btn icon" onClick={() => step(1)} aria-label="Next Tile"><span aria-hidden>›</span></button>
          </>}
          <span className="grow" />
          {d.fullHref && <Link className="btn primary" href={d.fullHref}>{d.fullLabel ?? "Open Full List"} ›</Link>}
        </div>}
      </aside>
    </div>,
    document.body,
  );
}

/* ---------- groups: a row of tiles you can page through ---------- */
type Entry = { id: string; get: () => Details };
type GroupCtx = { register: (e: Entry) => () => void; open: (id: string) => void; openId: string | null };
const Ctx = createContext<GroupCtx | null>(null);
export const useKpiGroup = () => useContext(Ctx);

/** Wrap a row of KpiTiles (replaces <div className="kpis">). Tiles with `details` can be paged with ‹ ›. */
export function KpiGroup({ children, className = "kpis", style }: { children: React.ReactNode; className?: string; style?: React.CSSProperties }) {
  const entries = useRef(new Map<string, Entry>());
  const box = useRef<HTMLDivElement>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const register = useCallback((e: Entry) => { entries.current.set(e.id, e); return () => { entries.current.delete(e.id); }; }, []);
  const ctx = useMemo<GroupCtx>(() => ({ register, open: setOpenId, openId }), [register, openId]);
  const order = () => [...(box.current?.querySelectorAll<HTMLElement>("[data-dp]") ?? [])].map((el) => el.dataset.dp!).filter((id) => entries.current.has(id));
  const ids = openId ? order() : [];
  const index = openId ? ids.indexOf(openId) : -1;
  useCloseOnNavigate(() => setOpenId(null));
  return (
    <Ctx.Provider value={ctx}>
      <div ref={box} className={className} style={style}>{children}</div>
      {index >= 0 && <DetailsPanel list={ids.map((id) => entries.current.get(id)!.get())} index={index} onIndex={(i) => setOpenId(ids[i])} onClose={() => setOpenId(null)} />}
    </Ctx.Provider>
  );
}

/** Closes the panel when a row link takes you to another page. */
export function useCloseOnNavigate(close: () => void) {
  const path = usePathname();
  const first = useRef(true);
  const fn = useRef(close); fn.current = close;
  useEffect(() => { if (first.current) { first.current = false; return; } fn.current(); }, [path]);
}

/**
 * Hook for any tile: returns props to spread on the clickable element and the panel to render.
 * Inside a KpiGroup it pages along the row; on its own it opens a single panel.
 */
export function useDetails(details: DetailsInput | undefined, fill: Omit<Details, "rows">) {
  const g = useKpiGroup();
  const id = useId();
  const [solo, setSolo] = useState(false);
  const getRef = useRef<() => Details>(() => ({ rows: [] }));
  getRef.current = () => { const d = resolveDetails(details!); return { ...fill, ...d, title: d.title ?? fill.title, number: d.number ?? fill.number, description: d.description ?? fill.description, color: d.color ?? fill.color }; };
  useEffect(() => (details && g ? g.register({ id, get: () => getRef.current() }) : undefined), [details != null, g, id]); // eslint-disable-line react-hooks/exhaustive-deps
  useCloseOnNavigate(() => setSolo(false));
  if (!details) return { has: false as const, open: () => {}, selected: false, attrs: {}, panel: null };
  const open = () => (g ? g.open(id) : setSolo(true));
  return {
    has: true as const, open, selected: g ? g.openId === id : solo, attrs: { "data-dp": id },
    panel: !g && solo ? <DetailsPanel list={[getRef.current()]} index={0} onClose={() => setSolo(false)} /> : null,
  };
}

/** "See All ›" for a card header (Tiles `action`). Opens the details panel for that card. */
export function DetailsButton({ details, label = "See All", title, color }: { details: DetailsInput; label?: string; title: string; color?: string }) {
  const d = useDetails(details, { title, color });
  return <><button type="button" className="btn sm ghost dp-see" onClick={d.open}>{label} ›</button>{d.panel}</>;
}
