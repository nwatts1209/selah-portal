"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { useLayoutStore } from "@/lib/useLayout";
import { useToast } from "./Toast";
import { clipLabel, pasteSize, sameColumn, sameRow, type SizeClip, type TileBox } from "@/lib/tileGroups";
import { registerRearrange } from "@/lib/boardRegistry";

export type TileDef = {
  id: string; title: string; body: React.ReactNode;
  color?: string; meta?: string; action?: React.ReactNode;
  w?: number; // default width in 24ths
  /** No card frame or title bar: the body is the whole tile (e.g. a KpiTile). Moved by the pill's ✥. */
  bare?: boolean;
  /** Not shown until picked from the edit bar (a library of extra tiles, e.g. more metrics). */
  startHidden?: boolean;
};
/** v2: heights are in 4px rows (v1 used 20px steps). */
type Layout = { v?: number; order: string[]; w: Record<string, number>; h: Record<string, number | null>; hidden: string[] };

const COLS = 24, GAP = 16, ROW = 4;
const SNAP = 10; // px: a resized edge snaps to a neighbor's bottom within this distance
const SIZES: [string, number][] = [["S", 6], ["M", 8], ["L", 12], ["W", 16], ["XL", 24]];

/** Upgrades older saved layouts: v1 heights were 20px steps (rows × 20 − 16px); v2 rows are 4px with the gap inside the tile. */
function normalize(l: Layout): Layout {
  if (l.v === 2) return l;
  const h: Record<string, number | null> = {};
  for (const [k, v] of Object.entries(l.h ?? {})) h[k] = v == null ? null : v * 5;
  return { v: 2, order: l.order ?? [], w: l.w ?? {}, h, hidden: l.hidden ?? [] };
}
const rowsFor = (px: number) => Math.max(1, Math.ceil((px + GAP) / ROW));
const pxFor = (rows: number) => rows * ROW - GAP;

/**
 * Rearrange Tiles board (DESIGN.md §7). Editing adds nothing that takes up space: the move / size controls sit in a
 * floating pill on the tile's top edge, so the tiles measure the same in edit mode and after saving.
 * Drag the pill's ✥ (or a tile's header) to move: a gold slot shows where it will land. Drag any edge to resize;
 * heights snap to the neighbors' bottoms so tiles line up. Saved per user.
 */
export function Tiles({ pageKey, tiles, editing, setEditing, className = "", hiddenLabel = "Hidden Tiles:", hint }: {
  pageKey: string; tiles: TileDef[]; editing: boolean; setEditing: (v: boolean) => void;
  /** Extra class on the board (e.g. "kpiboard" keeps metric tiles two across on phones). */
  className?: string;
  /** Label in front of the tiles you can add back (default "Hidden Tiles:"). */
  hiddenLabel?: string;
  /** Edit-bar help text when nothing is hidden. */
  hint?: React.ReactNode;
}) {
  const defaults: Layout = { v: 2, order: tiles.map((t) => t.id), w: Object.fromEntries(tiles.map((t) => [t.id, t.w ?? 12])), h: {}, hidden: tiles.filter((t) => t.startHidden).map((t) => t.id) };
  const [stored, save] = useLayoutStore<Layout>(`tiles:${pageKey}`, defaults);
  const saved = normalize(stored);
  const [layout, setLayout] = useState<Layout>(saved);
  const layoutRef = useRef(layout); layoutRef.current = layout;
  const before = useRef<Layout>(saved);
  const [autoRows, setAutoRows] = useState<Record<string, number>>({});
  const [hud, setHud] = useState<{ id: string; text: string } | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  // Copied size (shown in the edit bar) and the tiles picked with their checkboxes, for Paste To Picked.
  const [clip, setClip] = useState<SizeClip | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const board = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const flip = useRef<Map<string, DOMRect> | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [resizing, setResizing] = useState<string | null>(null);
  // Hover intent: keep a tile's handles showing for a moment after the pointer leaves, so you can reach the edge bars.
  const leaveTimer = useRef<number | null>(null);
  const hoverTile = (id: string) => { if (leaveTimer.current) { clearTimeout(leaveTimer.current); leaveTimer.current = null; } setActive(id); };
  const leaveTile = (id: string) => { if (leaveTimer.current) clearTimeout(leaveTimer.current); leaveTimer.current = window.setTimeout(() => { setActive((a) => (a === id ? null : a)); leaveTimer.current = null; }, 450); };
  const toast = useToast();

  const savedKey = JSON.stringify(saved);
  useEffect(() => { if (!editing) setLayout(normalize(JSON.parse(savedKey))); }, [savedKey, editing]);
  useEffect(() => { if (editing) before.current = layoutRef.current; else setPicked([]); }, [editing]);
  useEffect(() => { // Esc closes a tile's size menu
    if (!menu) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(null); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [menu]);

  // Tiles that are new since the layout was saved go at the end.
  const orderOf = (l: Layout) => [...l.order.filter((id) => tiles.some((t) => t.id === id)), ...tiles.map((t) => t.id).filter((id) => !l.order.includes(id))];
  const order = orderOf(layout);
  // Library tiles added to the code after this layout was saved stay hidden until picked.
  const hiddenOf = (l: Layout) => [...l.hidden, ...tiles.filter((t) => t.startHidden && !l.order.includes(t.id) && !l.hidden.includes(t.id)).map((t) => t.id)];
  const widthOf = (id: string, l = layout) => l.w[id] ?? tiles.find((t) => t.id === id)?.w ?? 12;
  // Bare tiles (metric cards) always fit their content: a taller box only adds empty space above and below the number,
  // so they resize by width only and any saved height is ignored.
  const isBare = (id: string) => !!tiles.find((t) => t.id === id)?.bare;
  const fixedRows = (id: string) => (isBare(id) ? null : layout.h[id] ?? null);

  // Auto Height: measure each auto tile's natural content height (not the stretched card) and convert to 4px rows.
  useLayoutEffect(() => {
    if (!board.current) return;
    const ro = new ResizeObserver((entries) => {
      setAutoRows((prev) => {
        let changed = false; const next = { ...prev };
        for (const e of entries) {
          const el = e.target as HTMLElement; const id = el.dataset.measure!;
          const card = el.parentElement!; const cs = getComputedStyle(card);
          const chrome = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth);
          const r = rowsFor(el.offsetHeight + chrome);
          if (next[id] !== r) { next[id] = r; changed = true; }
        }
        return changed ? next : prev;
      });
    });
    board.current.querySelectorAll<HTMLElement>("[data-measure]").forEach((el) => ro.observe(el));
    return () => ro.disconnect();
  }, [order.join(","), JSON.stringify(layout.h), layout.hidden.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (fn: (l: Layout) => Layout) => setLayout((l) => fn({ ...l, v: 2, w: { ...l.w }, h: { ...l.h }, hidden: hiddenOf(l), order: [...orderOf(l)] }));

  /** Remember where every tile is, so the next render can glide them to their new spots (FLIP). */
  const remember = () => {
    const rects = new Map<string, DOMRect>();
    board.current?.querySelectorAll<HTMLElement>(".tile[data-tile]").forEach((el) => rects.set(el.dataset.tile!, el.getBoundingClientRect()));
    flip.current = rects;
  };
  useLayoutEffect(() => {
    const rects = flip.current; if (!rects || !board.current) return;
    flip.current = null;
    board.current.querySelectorAll<HTMLElement>(".tile[data-tile]").forEach((el) => {
      const was = rects.get(el.dataset.tile!); if (!was) return;
      const now = el.getBoundingClientRect();
      const dx = was.left - now.left, dy = was.top - now.top;
      if (!dx && !dy) return;
      el.style.transition = "none"; el.style.transform = `translate(${dx}px, ${dy}px)`;
      requestAnimationFrame(() => { el.style.transition = "transform .22s cubic-bezier(.2,.8,.2,1)"; el.style.transform = ""; });
    });
  });

  /* ---------- Resize ----------
   * Side edges work like a splitter: widening a tile takes the room from the tile beside it in the same row (and gives it
   * back when you narrow it), so nothing ever wraps to the next line while resizing. Free space at the end of the row is
   * used first. Heights use 4px rows and snap to neighbors' bottoms. The bar you hold follows the pointer exactly; the
   * tile itself snaps to whole columns. Updates are batched to one per animation frame.
   */
  function startResize(id: string, dir: "e" | "w" | "s" | "n" | "se", e: React.PointerEvent<HTMLSpanElement>) {
    e.preventDefault(); e.stopPropagation();
    const handle = e.currentTarget; handle.setPointerCapture(e.pointerId); handle.classList.add("on"); setResizing(id); setActive(id);
    const bw = board.current!.getBoundingClientRect().width;
    const stepX = (bw - GAP * (COLS - 1)) / COLS + GAP;
    const sw = widthOf(id);
    const tileEl = handle.closest(".tile") as HTMLElement; const card = tileEl.querySelector<HTMLElement>(".card")!;
    const startPx = card.offsetHeight, cr = card.getBoundingClientRect(), top = cr.top;
    // Every tile that sits beside the edge being dragged, at ANY height along this tile (e.g. two short tiles stacked
    // next to one tall tile), moves with that edge: they all shrink or grow together so none of them wraps.
    const rects = [...board.current!.querySelectorAll<HTMLElement>(".tile[data-tile]")].map((el) => {
      const c = el.querySelector<HTMLElement>(".card")!.getBoundingClientRect(); return { id: el.dataset.tile!, r: c };
    });
    const me = rects.find((x) => x.id === id)!.r;
    const overlapsMe = (q: DOMRect) => Math.min(q.bottom, me.bottom) - Math.max(q.top, me.top) > 8;
    const sideDir = dir === "w" ? "w" : "e";
    const beside = rects.filter((x) => x.id !== id && overlapsMe(x.r) &&
      (sideDir === "e" ? x.r.left >= me.right - 2 && x.r.left - me.right < GAP + stepX * 0.5 : x.r.right <= me.left + 2 && me.left - x.r.right < GAP + stepX * 0.5));
    // Free columns on the horizontal line through a point: 24 minus the widths of every tile crossing that line.
    const freeAt = (y: number) => Math.max(0, COLS - rects.filter((x) => x.r.top <= y && x.r.bottom > y).reduce((n, x) => n + widthOf(x.id), 0));
    const linesOf = (q: DOMRect) => { const ys: number[] = []; for (let y = q.top + 4; y < q.bottom; y += 24) ys.push(y); ys.push(q.bottom - 4); return ys; };
    // grow: how far a neighbor may widen when this tile narrows. On lines this tile doesn't share (e.g. a tall neighbor
    // that also sits beside another tile further down) it can only take what's free there, so nothing gets pushed out.
    const nbs = beside.map((x) => { const outside = linesOf(x.r).filter((y) => y < me.top || y >= me.bottom);
      return { id: x.id, w: widthOf(x.id), free: Math.min(...linesOf(x.r).filter((y) => y >= me.top && y < me.bottom).concat([x.r.top + 4]).map(freeAt)),
        grow: outside.length ? Math.min(...outside.map(freeAt)) : COLS }; });
    // With nothing beside it, the tile can grow into whatever is free on every line it spans.
    const freeAlone = Math.min(...linesOf(me).map(freeAt));
    const MIN = 4;
    // Bottoms of the other tiles (relative to this tile's top) to snap to.
    const bottoms = rects.filter((x) => x.id !== id).map((x) => x.r.bottom - GAP - top).filter((b) => b > 60);
    const sx = e.clientX, sy = e.clientY;
    let lastX = sx, lastY = sy, frame = 0, lastKey = "";
    const apply = () => {
      frame = 0;
      const dx = lastX - sx, dy = lastY - sy;
      let nw: number | null = null, nbNew: number[] | null = null, residual = 0;
      if (dir === "e" || dir === "w" || dir === "se") {
        const want = Math.round((dir === "w" ? -dx : dx) / stepX);
        // Grow: free space first, then take from the neighbor down to its minimum. Shrink: down to MIN; the neighbor gets it back.
        const maxGrow = nbs.length ? Math.min(...nbs.map((n) => n.free + n.w - MIN)) : freeAlone;
        const d = Math.max(MIN - sw, Math.min(maxGrow, want));
        nw = sw + d;
        nbNew = nbs.map((n) => (d < 0 ? n.w + Math.min(-d, n.grow) : n.w - Math.max(0, d - n.free)));
        residual = ((dir === "w" ? -dx : dx) - d * stepX) * (dir === "w" ? -1 : 1);
      }
      let px: number | null = null, lined = false;
      if (dir === "s" || dir === "n" || dir === "se") {
        px = Math.max(80, startPx + (dir === "n" ? -dy : dy));
        const near = bottoms.reduce<number | null>((best, bt) => (Math.abs(bt - px!) <= SNAP && (best == null || Math.abs(bt - px!) < Math.abs(best - px!)) ? bt : best), null);
        if (near != null) { px = near; lined = true; }
      }
      // The bar you're holding stays under the pointer between column snaps (side handles only).
      if (dir === "e" || dir === "w") handle.style.transform = `translateX(${Math.max(-stepX, Math.min(stepX, residual))}px)`;
      const key = `${nw}|${nbNew?.join(",")}|${px == null ? "" : rowsFor(px)}`;
      if (key !== lastKey) {
        lastKey = key;
        set((l) => { if (nw != null) l.w[id] = nw; if (nbNew) nbs.forEach((n, i) => { l.w[n.id] = nbNew![i]; }); if (px != null) l.h[id] = rowsFor(px); return l; });
      }
      setHud({ id, text: `${nw ?? sw} / 24 · ${Math.round(px ?? card.offsetHeight)}px${lined ? " · Lined Up ✓" : ""}${nbNew && nbs.length && nbNew.some((v, i) => v !== nbs[i].w) ? ` · ${nbs.length > 1 ? `${nbs.length} Beside` : "Next"} ${nbNew[0]} / 24` : ""}` });
    };
    const move = (ev: PointerEvent) => { lastX = ev.clientX; lastY = ev.clientY; if (!frame) frame = requestAnimationFrame(apply); };
    const up = () => {
      if (frame) cancelAnimationFrame(frame);
      handle.classList.remove("on"); handle.style.transform = "";
      handle.removeEventListener("pointermove", move); handle.removeEventListener("pointerup", up); handle.removeEventListener("pointercancel", up);
      setHud(null); setResizing(null);
    };
    handle.addEventListener("pointermove", move); handle.addEventListener("pointerup", up); handle.addEventListener("pointercancel", up);
  }

  /* ---------- Move (pointer drag with a floating copy and a gold landing slot) ---------- */
  function startDrag(id: string, e: React.PointerEvent<HTMLElement>) {
    if (!editing || e.button !== 0) return;
    if ((e.target as HTMLElement).closest("button:not(.tgrip), a, input, select, textarea") ) return;
    e.preventDefault();
    const tileEl = (e.currentTarget as HTMLElement).closest(".tile") as HTMLElement;
    const card = tileEl.querySelector<HTMLElement>(".card")!; const r = card.getBoundingClientRect();
    const ghost = card.cloneNode(true) as HTMLElement;
    ghost.classList.add("tghost");
    Object.assign(ghost.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${Math.min(r.height, 360)}px` });
    document.body.appendChild(ghost);
    const startOrder = [...layoutRef.current.order];
    const sx = e.clientX, sy = e.clientY;
    let px = sx, py = sy, scrollTimer: number | null = null;
    setDragging(id); setMenu(null);
    document.body.classList.add("tdragging");

    // Calm reordering: after a swap, wait for the tiles to glide (220ms) before deciding again, and only swap once the
    // pointer is clearly past a tile's middle (35% / 65%) so hovering near the middle never flips back and forth.
    let calmUntil = 0, frame = 0;
    const place = () => {
      if (performance.now() < calmUntil) return;
      const el = (document.elementFromPoint(px, py) as HTMLElement | null)?.closest<HTMLElement>(".tile[data-tile]");
      const b = board.current!; const br = b.getBoundingClientRect();
      const cur = orderOf(layoutRef.current);
      let next: string[] | null = null;
      if (el && b.contains(el)) {
        const tid = el.dataset.tile!; if (tid === id) return;
        const tr = el.getBoundingClientRect();
        const wide = tr.width > br.width * 0.75;
        const f = wide ? (py - tr.top) / tr.height : (px - tr.left) / tr.width;
        const curIdx = cur.indexOf(id), tIdx = cur.indexOf(tid);
        // Currently before the target → move after it once past 35%; currently after it → move before it once under 65%.
        const after = curIdx < tIdx ? f > 0.35 : f > 0.65;
        const o = cur.filter((x) => x !== id); o.splice(o.indexOf(tid) + (after ? 1 : 0), 0, id); next = o;
      } else if (py > br.bottom - 8) { next = [...cur.filter((x) => x !== id), id]; }
      else if (py < br.top + 8 && px > br.left && px < br.right) { next = [id, ...cur.filter((x) => x !== id)]; }
      if (next && next.join() !== cur.join()) { remember(); calmUntil = performance.now() + 220; set((l) => { l.order = next!; return l; }); }
    };
    const autoscroll = () => {
      const edge = 70, vh = window.innerHeight;
      const dy = py < edge ? -Math.ceil((edge - py) / 4) : py > vh - edge ? Math.ceil((py - (vh - edge)) / 4) : 0;
      if (dy) { window.scrollBy(0, dy); place(); scrollTimer = requestAnimationFrame(autoscroll); } else scrollTimer = null;
    };
    const tick = () => {
      frame = 0;
      ghost.style.transform = `translate3d(${px - sx}px, ${py - sy}px, 0) rotate(.6deg) scale(1.01)`;
      place();
      if (scrollTimer == null) scrollTimer = requestAnimationFrame(autoscroll);
    };
    const move = (ev: PointerEvent) => { px = ev.clientX; py = ev.clientY; if (!frame) frame = requestAnimationFrame(tick); };
    const finish = (cancel: boolean) => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", onUp); window.removeEventListener("pointercancel", onCancel); window.removeEventListener("keydown", onKey);
      if (scrollTimer != null) cancelAnimationFrame(scrollTimer);
      if (frame) cancelAnimationFrame(frame);
      document.body.classList.remove("tdragging");
      if (cancel) { remember(); set((l) => { l.order = startOrder.length ? startOrder : l.order; return l; }); }
      // Glide the floating copy into the landing slot, then drop it.
      requestAnimationFrame(() => {
        const slot = board.current?.querySelector<HTMLElement>(`.tile[data-tile="${CSS.escape(id)}"] > .card`);
        if (slot) { const s = slot.getBoundingClientRect(); ghost.style.transition = "transform .18s ease, opacity .18s ease"; ghost.style.transform = `translate(${s.left - r.left}px, ${s.top - r.top}px)`; ghost.style.opacity = "0"; }
        setTimeout(() => { ghost.remove(); setDragging(null); }, 180);
      });
    };
    const onUp = () => finish(false);
    const onCancel = () => finish(true);
    const onKey = (ev: KeyboardEvent) => { if (ev.key === "Escape") finish(true); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", onUp); window.addEventListener("pointercancel", onCancel); window.addEventListener("keydown", onKey);
  }
  function nudge(id: string, by: -1 | 1) {
    remember();
    set((l) => { const vis = l.order.filter((x) => !l.hidden.includes(x)); const i = vis.indexOf(id), j = i + by; if (j < 0 || j >= vis.length) return l;
      const a = l.order.indexOf(id), b = l.order.indexOf(vis[j]); [l.order[a], l.order[b]] = [l.order[b], l.order[a]]; return l; });
  }

  /** Where every visible tile sits on screen right now, for Paste To This Row / Column. */
  const boxes = (): TileBox[] => [...(board.current?.querySelectorAll<HTMLElement>(".tile[data-tile]") ?? [])].map((el) => {
    const r = (el.querySelector<HTMLElement>(".card") ?? el).getBoundingClientRect();
    return { id: el.dataset.tile!, top: r.top, left: r.left, right: r.right, bottom: r.bottom };
  });
  function pasteTo(ids: string[], what: "both" | "w" | "h" = "both") {
    if (!clip) return toast("Copy A Size First", true);
    if (!ids.length) return toast("Pick Some Tiles First", true);
    remember();
    set((l) => { const r = pasteSize(ids, clip, l.w, l.h, isBare, what); l.w = r.w; l.h = r.h; return l; });
    toast(`Pasted To ${ids.length} ${ids.length === 1 ? "Tile" : "Tiles"}`);
  }
  const togglePick = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const hiddenIds = hiddenOf(layout);
  const hiddenTiles = tiles.filter((t) => hiddenIds.includes(t.id));
  const visible = order.filter((id) => !hiddenIds.includes(id));

  return (
    <div className={editing ? "tedit" : ""}>
      {editing && (
        <div className="editbar">
          <div className="hidden-tray">
            {hiddenTiles.length ? <><span>{hiddenLabel}</span>{hiddenTiles.map((t) => (
              <button key={t.id} className="btn sm" onClick={() => set((l) => { l.hidden = l.hidden.filter((x) => x !== t.id); l.order = [...l.order.filter((x) => x !== t.id), t.id]; return l; })}><Icon name="plus" />{t.title}</button>
            ))}</> : hint ? <span>{hint}</span> : <span>Drag a tile by its <b>✥</b> or its title to move it; a gold slot shows where it lands. Drag an edge to resize; heights snap to line up with neighbors.</span>}
          </div>
          <div className="editbar-r">
            <span className="tclip" aria-live="polite">{clipLabel(clip, COLS, pxFor)}{picked.length ? ` · ${picked.length} Picked` : ""}</span>
            <button className="btn sm" disabled={!clip || !picked.length} onClick={() => pasteTo(picked.filter((id) => visible.includes(id)))} title="Give The Picked Tiles The Copied Size"><Icon name="copy" />Paste To Picked</button>
            <button className="btn sm ghost" onClick={() => { remember(); setLayout(defaults); toast("Back To Original — Save To Keep It"); }} title="Put every tile back to its original size and place"><Icon name="refresh" />Reset To Original</button>
            <button className="btn sm" onClick={() => { setLayout(before.current); setEditing(false); }}>Cancel</button>
            <button className="btn sm primary" onClick={() => { const l = { ...layout, v: 2, order, hidden: hiddenIds }; save(l); setEditing(false); toast("Layout Saved"); }}>Save Layout</button>
          </div>
        </div>
      )}
      <div className={`tboard ${className} ${resizing ? "resizing" : ""} ${dragging ? "moving" : ""}`} ref={board}>
        {visible.map((id, vi) => {
          const t = tiles.find((x) => x.id === id)!;
          const fr = fixedRows(id); const rows = fr ?? autoRows[id] ?? 100; const w = widthOf(id);
          const isActive = !dragging && (resizing ?? active ?? menu) === id;
          return (
            <div key={id} data-tile={id} className={`tile ${t.bare ? "tbare" : ""} ${fr ? "fixed" : "auto"} ${dragging === id ? "dragging" : ""} ${isActive ? "active" : ""} ${editing && picked.includes(id) ? "picked" : ""}`}
              onPointerEnter={() => { if (editing && !resizing && !dragging) hoverTile(id); }}
              onPointerLeave={() => { if (!resizing) leaveTile(id); }}
              style={{ gridColumn: `span ${w}`, gridRow: `span ${rows}`, "--tile-h": `${pxFor(rows)}px` } as React.CSSProperties}>
              <section className="card" style={{ "--c": t.color ?? "var(--sl-yellow)" } as React.CSSProperties} onPointerDown={t.bare ? (e) => startDrag(id, e) : undefined}>
                <div className="tmeasure" data-measure={fr ? undefined : id}>
                  {!t.bare && <div className="c-h" onPointerDown={(e) => startDrag(id, e)}>
                    <span className="dot" /><h3 title={t.title}>{t.title}</h3>
                    {t.meta && <span className="meta">{t.meta}</span>}
                    {t.action && <span className="tact">{t.action}</span>}
                  </div>}
                  <div className="c-b">{t.body}</div>
                </div>
              </section>
              {editing && (
                <div className="tpill" role="toolbar" aria-label={`${t.title} Tile Tools`}>
                  <button className="tgrip" onPointerDown={(e) => startDrag(id, e)} title="Drag To Move (Esc Cancels)" aria-label={`Move ${t.title}`}><Icon name="move" /></button>
                  <button className={`tpick ${picked.includes(id) ? "on" : ""}`} role="checkbox" aria-checked={picked.includes(id)} onClick={() => togglePick(id)} title="Pick For Paste To Picked" aria-label={`Pick ${t.title}`}>{picked.includes(id) && <Icon name="check" />}</button>
                  <span className="tpill-more">
                    {SIZES.map(([l, n]) => <button key={l} className={`tsz ${w === n ? "on" : ""}`} onClick={() => { remember(); set((x) => { x.w[id] = n; return x; }); }} title={`${l}: ${n}/24 Wide`}>{l}</button>)}
                    <button className="tico" onClick={() => setMenu(menu === id ? null : id)} title="Size And Order Options" aria-label="Size And Order Options" aria-expanded={menu === id}><Icon name="ruler" /></button>
                    <button className="tico" onClick={() => { remember(); set((x) => { x.hidden.push(id); return x; }); }} title="Hide Tile" aria-label={`Hide ${t.title}`}><Icon name="hide" /></button>
                  </span>
                  {menu === id && (
                    <div className="tmenu" onMouseLeave={() => setMenu(null)}>
                      {([
                        ...(t.bare ? [] : [["Auto Height" + (fr ? "" : " ✓"), () => set((x) => { x.h[id] = null; return x; })]]),
                        ["Copy Size", () => { setClip({ w, h: fr }); toast("Size Copied"); }],
                        ...(clip ? [
                          ["Paste Size", () => pasteTo([id])],
                          ["Paste Width Only", () => pasteTo([id], "w")],
                          ...(t.bare ? [] : [["Paste Height Only", () => pasteTo([id], "h")]]),
                          ["Paste To This Row", () => pasteTo(sameRow(boxes(), id))],
                          ["Paste To This Column", () => pasteTo(sameColumn(boxes(), id))],
                          ["Paste To Picked" + (picked.length ? ` (${picked.length})` : ""), () => pasteTo(picked.filter((p) => visible.includes(p)))],
                        ] : []),
                        ["Match All Tiles To This Width", () => set((x) => { order.forEach((o) => (x.w[o] = w)); return x; })],
                        ...(vi > 0 ? [["Move Earlier", () => nudge(id, -1)]] : []),
                        ...(vi < visible.length - 1 ? [["Move Later", () => nudge(id, 1)]] : []),
                      ] as [string, () => void][]).map(([label, fn]) => (
                        <button key={label} className="btn sm ghost" onClick={() => { remember(); fn(); setMenu(null); }} disabled={label.startsWith("Paste To Picked") && !picked.length}>{label}</button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {editing && ((t.bare ? ["e", "w"] : ["n", "s", "e", "w", "se"]) as ("n" | "s" | "e" | "w" | "se")[]).map((d) => <span key={d} className={`thandle ${d}`} onPointerEnter={() => { if (!resizing && !dragging) hoverTile(id); }} onPointerDown={(e) => startResize(id, d, e)} title={d === "e" || d === "w" ? "Drag To Change Width" : d === "se" ? "Drag To Change Width And Height" : "Drag To Change Height"} />)}
              {hud?.id === id && <span className="sizehud">{hud.text}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** The small, out-of-the-way button that turns on Rearrange Tiles (hidden on phones, where tiles stack). */
export function RearrangeButton({ onClick, label = "Rearrange Tiles" }: { onClick: () => void; label?: string }) {
  // Lets the command palette offer "Rearrange Tiles" while this button is on screen.
  const fn = useRef(onClick); fn.current = onClick;
  useEffect(() => registerRearrange({ label, start: () => fn.current() }), [label]);
  return <span className="tilebtn"><button type="button" className="kebab" title={label} aria-label={label} onClick={onClick}><Icon name="layers" size={16} /></button></span>;
}
