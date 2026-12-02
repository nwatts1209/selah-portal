"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { useLayoutStore } from "@/lib/useLayout";
import { useToast } from "./Toast";

export type TileDef = {
  id: string; title: string; body: React.ReactNode;
  color?: string; meta?: string; action?: React.ReactNode;
  w?: number; // default width in 24ths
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
export function Tiles({ pageKey, tiles, editing, setEditing }: {
  pageKey: string; tiles: TileDef[]; editing: boolean; setEditing: (v: boolean) => void;
}) {
  const defaults: Layout = { v: 2, order: tiles.map((t) => t.id), w: Object.fromEntries(tiles.map((t) => [t.id, t.w ?? 12])), h: {}, hidden: [] };
  const [stored, save] = useLayoutStore<Layout>(`tiles:${pageKey}`, defaults);
  const saved = normalize(stored);
  const [layout, setLayout] = useState<Layout>(saved);
  const layoutRef = useRef(layout); layoutRef.current = layout;
  const before = useRef<Layout>(saved);
  const [autoRows, setAutoRows] = useState<Record<string, number>>({});
  const [hud, setHud] = useState<{ id: string; text: string } | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const clip = useRef<{ w: number; h: number | null } | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const flip = useRef<Map<string, DOMRect> | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [resizing, setResizing] = useState<string | null>(null);
  const toast = useToast();

  const savedKey = JSON.stringify(saved);
  useEffect(() => { if (!editing) setLayout(normalize(JSON.parse(savedKey))); }, [savedKey, editing]);
  useEffect(() => { if (editing) before.current = layoutRef.current; }, [editing]);

  // Tiles that are new since the layout was saved go at the end.
  const orderOf = (l: Layout) => [...l.order.filter((id) => tiles.some((t) => t.id === id)), ...tiles.map((t) => t.id).filter((id) => !l.order.includes(id))];
  const order = orderOf(layout);
  const widthOf = (id: string, l = layout) => l.w[id] ?? tiles.find((t) => t.id === id)?.w ?? 12;
  const fixedRows = (id: string) => layout.h[id] ?? null;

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

  const set = (fn: (l: Layout) => Layout) => setLayout((l) => fn({ ...l, v: 2, w: { ...l.w }, h: { ...l.h }, hidden: [...l.hidden], order: [...orderOf(l)] }));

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
      requestAnimationFrame(() => { el.style.transition = "transform .2s ease"; el.style.transform = ""; });
    });
  });

  /* ---------- Resize ---------- */
  function startResize(id: string, dir: "e" | "w" | "s" | "n" | "se", e: React.PointerEvent<HTMLSpanElement>) {
    e.preventDefault(); e.stopPropagation();
    const handle = e.currentTarget; handle.setPointerCapture(e.pointerId); handle.classList.add("on"); setResizing(id);
    const bw = board.current!.getBoundingClientRect().width;
    const stepX = (bw - GAP * (COLS - 1)) / COLS + GAP;
    const sw = widthOf(id);
    const tileEl = handle.closest(".tile") as HTMLElement; const card = tileEl.querySelector<HTMLElement>(".card")!;
    const startPx = card.offsetHeight, top = card.getBoundingClientRect().top;
    // Bottoms of the other tiles (relative to this tile's top) to snap to.
    const bottoms = [...board.current!.querySelectorAll<HTMLElement>(".tile[data-tile] > .card")].filter((c) => c !== card).map((c) => c.getBoundingClientRect().bottom - top).filter((b) => b > 60);
    const sx = e.clientX, sy = e.clientY;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      const nw = dir === "e" || dir === "w" || dir === "se" ? Math.min(COLS, Math.max(4, sw + Math.round((dir === "w" ? -dx : dx) / stepX))) : null;
      let px: number | null = null, lined = false;
      if (dir === "s" || dir === "n" || dir === "se") {
        px = Math.max(80, startPx + (dir === "n" ? -dy : dy));
        const near = bottoms.reduce<number | null>((best, b) => (Math.abs(b - px!) <= SNAP && (best == null || Math.abs(b - px!) < Math.abs(best - px!)) ? b : best), null);
        if (near != null) { px = near; lined = true; }
      }
      set((l) => { if (nw != null) l.w[id] = nw; if (px != null) l.h[id] = rowsFor(px); return l; });
      setHud({ id, text: `${nw ?? sw}/24 Wide · ${Math.round(px ?? card.offsetHeight)}px Tall${lined ? " · Lined Up ✓" : ""}` });
    };
    const up = () => { handle.classList.remove("on"); handle.removeEventListener("pointermove", move); handle.removeEventListener("pointerup", up); handle.removeEventListener("pointercancel", up); setHud(null); setResizing(null); };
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

    const place = () => {
      const el = (document.elementFromPoint(px, py) as HTMLElement | null)?.closest<HTMLElement>(".tile[data-tile]");
      const b = board.current!; const br = b.getBoundingClientRect();
      const cur = orderOf(layoutRef.current);
      let next: string[] | null = null;
      if (el && b.contains(el)) {
        const tid = el.dataset.tile!; if (tid === id) return;
        const tr = el.getBoundingClientRect();
        const wide = tr.width > br.width * 0.75;
        const after = wide ? py > tr.top + tr.height / 2 : px > tr.left + tr.width / 2;
        const o = cur.filter((x) => x !== id); o.splice(o.indexOf(tid) + (after ? 1 : 0), 0, id); next = o;
      } else if (py > br.bottom - 8) { next = [...cur.filter((x) => x !== id), id]; }
      else if (py < br.top + 8 && px > br.left && px < br.right) { next = [id, ...cur.filter((x) => x !== id)]; }
      if (next && next.join() !== cur.join()) { remember(); set((l) => { l.order = next!; return l; }); }
    };
    const autoscroll = () => {
      const edge = 70, vh = window.innerHeight;
      const dy = py < edge ? -Math.ceil((edge - py) / 4) : py > vh - edge ? Math.ceil((py - (vh - edge)) / 4) : 0;
      if (dy) { window.scrollBy(0, dy); place(); scrollTimer = requestAnimationFrame(autoscroll); } else scrollTimer = null;
    };
    const move = (ev: PointerEvent) => {
      px = ev.clientX; py = ev.clientY;
      ghost.style.transform = `translate(${px - sx}px, ${py - sy}px) rotate(.6deg) scale(1.01)`;
      place();
      if (scrollTimer == null) scrollTimer = requestAnimationFrame(autoscroll);
    };
    const finish = (cancel: boolean) => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", onUp); window.removeEventListener("pointercancel", onCancel); window.removeEventListener("keydown", onKey);
      if (scrollTimer != null) cancelAnimationFrame(scrollTimer);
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

  const hiddenTiles = tiles.filter((t) => layout.hidden.includes(t.id));
  const visible = order.filter((id) => !layout.hidden.includes(id));

  return (
    <div className={editing ? "tedit" : ""}>
      {editing && (
        <div className="editbar">
          <div className="hidden-tray">
            {hiddenTiles.length ? <><span>Hidden Tiles:</span>{hiddenTiles.map((t) => (
              <button key={t.id} className="btn sm" onClick={() => set((l) => { l.hidden = l.hidden.filter((x) => x !== t.id); return l; })}><Icon name="plus" />{t.title}</button>
            ))}</> : <span>Drag a tile by its <b>✥</b> or its title to move it; a gold slot shows where it lands. Drag an edge to resize; heights snap to line up with neighbors.</span>}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="btn sm ghost" onClick={() => { remember(); setLayout(defaults); toast("Layout Reset — Save To Keep It"); }}>Reset</button>
            <button className="btn sm" onClick={() => { setLayout(before.current); setEditing(false); }}>Cancel</button>
            <button className="btn sm primary" onClick={() => { const l = { ...layout, v: 2, order }; save(l); setEditing(false); toast("Layout Saved"); }}>Save Layout</button>
          </div>
        </div>
      )}
      <div className={`tboard ${resizing ? "resizing" : ""} ${dragging ? "moving" : ""}`} ref={board}>
        {visible.map((id, vi) => {
          const t = tiles.find((x) => x.id === id)!;
          const fr = fixedRows(id); const rows = fr ?? autoRows[id] ?? 100; const w = widthOf(id);
          const isActive = !dragging && (resizing ?? active ?? menu) === id;
          return (
            <div key={id} data-tile={id} className={`tile ${fr ? "fixed" : "auto"} ${dragging === id ? "dragging" : ""} ${isActive ? "active" : ""}`}
              onPointerEnter={() => { if (editing && !resizing && !dragging) setActive(id); }}
              onPointerLeave={() => { if (!resizing) setActive((a) => (a === id ? null : a)); }}
              style={{ gridColumn: `span ${w}`, gridRow: `span ${rows}`, "--tile-h": `${pxFor(rows)}px` } as React.CSSProperties}>
              <section className="card" style={{ "--c": t.color ?? "var(--sl-yellow)" } as React.CSSProperties}>
                <div className="tmeasure" data-measure={fr ? undefined : id}>
                  <div className="c-h" onPointerDown={(e) => startDrag(id, e)}>
                    <span className="dot" /><h3 title={t.title}>{t.title}</h3>
                    {t.meta && <span className="meta">{t.meta}</span>}
                    {t.action && <span className="tact">{t.action}</span>}
                  </div>
                  <div className="c-b">{t.body}</div>
                </div>
              </section>
              {editing && (
                <div className="tpill" role="toolbar" aria-label={`${t.title} Tile Tools`}>
                  <button className="tgrip" onPointerDown={(e) => startDrag(id, e)} title="Drag To Move (Esc Cancels)" aria-label={`Move ${t.title}`}><Icon name="move" /></button>
                  <span className="tpill-more">
                    {SIZES.map(([l, n]) => <button key={l} className={`tsz ${w === n ? "on" : ""}`} onClick={() => { remember(); set((x) => { x.w[id] = n; return x; }); }} title={`${l}: ${n}/24 Wide`}>{l}</button>)}
                    <button className="tico" onClick={() => setMenu(menu === id ? null : id)} title="Size And Order Options" aria-label="Size And Order Options" aria-expanded={menu === id}><Icon name="ruler" /></button>
                    <button className="tico" onClick={() => { remember(); set((x) => { x.hidden.push(id); return x; }); }} title="Hide Tile" aria-label={`Hide ${t.title}`}><Icon name="hide" /></button>
                  </span>
                  {menu === id && (
                    <div className="tmenu" onMouseLeave={() => setMenu(null)}>
                      {([
                        ["Auto Height" + (fr ? "" : " ✓"), () => set((x) => { x.h[id] = null; return x; })],
                        ["Copy Size", () => { clip.current = { w, h: fr }; toast("Size Copied"); }],
                        ["Paste Size", () => clip.current && set((x) => { x.w[id] = clip.current!.w; x.h[id] = clip.current!.h; return x; })],
                        ["Paste Width Only", () => clip.current && set((x) => { x.w[id] = clip.current!.w; return x; })],
                        ["Paste Height Only", () => clip.current && set((x) => { x.h[id] = clip.current!.h; return x; })],
                        ["Match All Tiles To This Width", () => set((x) => { order.forEach((o) => (x.w[o] = w)); return x; })],
                        ...(vi > 0 ? [["Move Earlier", () => nudge(id, -1)]] : []),
                        ...(vi < visible.length - 1 ? [["Move Later", () => nudge(id, 1)]] : []),
                      ] as [string, () => void][]).map(([label, fn]) => (
                        <button key={label} className="btn sm ghost" onClick={() => { remember(); fn(); setMenu(null); }}>{label}</button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {editing && (["n", "s", "e", "w", "se"] as const).map((d) => <span key={d} className={`thandle ${d}`} onPointerDown={(e) => startResize(id, d, e)} title={d === "e" || d === "w" ? "Drag To Change Width" : d === "se" ? "Drag To Change Width And Height" : "Drag To Change Height"} />)}
              {hud?.id === id && <span className="sizehud">{hud.text}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** The small, out-of-the-way button that turns on Rearrange Tiles (hidden on phones, where tiles stack). */
export function RearrangeButton({ onClick }: { onClick: () => void }) {
  return <span className="tilebtn"><button type="button" className="kebab" title="Rearrange Tiles" aria-label="Rearrange Tiles" onClick={onClick}><Icon name="layers" size={16} /></button></span>;
}
