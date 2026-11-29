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
type Layout = { order: string[]; w: Record<string, number>; h: Record<string, number | null>; hidden: string[] };

const COLS = 24, GAP = 16, ROW = 4, STEP_Y = ROW + GAP;
const SIZES: [string, number][] = [["S", 6], ["M", 8], ["L", 12], ["W", 16], ["XL", 24]];

/**
 * Rearrange Tiles board (DESIGN.md §7): drag to move, drag any edge to resize width/height,
 * S/M/L/W/XL presets, Auto Height, copy/paste sizes, hide/show. Saved per user.
 */
export function Tiles({ pageKey, tiles, editing, setEditing }: {
  pageKey: string; tiles: TileDef[]; editing: boolean; setEditing: (v: boolean) => void;
}) {
  const defaults: Layout = { order: tiles.map((t) => t.id), w: Object.fromEntries(tiles.map((t) => [t.id, t.w ?? 12])), h: {}, hidden: [] };
  const [saved, save] = useLayoutStore<Layout>(`tiles:${pageKey}`, defaults);
  const [layout, setLayout] = useState<Layout>(saved);
  const before = useRef<Layout>(saved);
  const [autoRows, setAutoRows] = useState<Record<string, number>>({});
  const [hud, setHud] = useState<{ id: string; text: string } | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const clip = useRef<{ w: number; h: number | null } | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const dragId = useRef<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const lastTarget = useRef<string | null>(null);
  const flip = useRef<Map<string, DOMRect> | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [resizing, setResizing] = useState<string | null>(null);
  const toast = useToast();

  useEffect(() => { if (!editing) setLayout(saved); }, [saved, editing]);
  useEffect(() => { if (editing) before.current = layout; /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [editing]);

  // Merge tiles that are new since the layout was saved.
  const order = [...layout.order.filter((id) => tiles.some((t) => t.id === id)), ...tiles.map((t) => t.id).filter((id) => !layout.order.includes(id))];
  const widthOf = (id: string) => layout.w[id] ?? tiles.find((t) => t.id === id)?.w ?? 12;
  const fixedRows = (id: string) => layout.h[id] ?? null;

  // Auto Height: measure each auto tile's card and convert to grid rows.
  useLayoutEffect(() => {
    if (!board.current) return;
    const ro = new ResizeObserver((entries) => {
      setAutoRows((prev) => {
        const next = { ...prev };
        for (const e of entries) {
          const el = e.target as HTMLElement; const id = el.dataset.card!;
          next[id] = Math.max(4, Math.ceil((el.offsetHeight + GAP) / STEP_Y));
        }
        return next;
      });
    });
    board.current.querySelectorAll<HTMLElement>("[data-card]").forEach((el) => ro.observe(el));
    return () => ro.disconnect();
  }, [order.join(","), JSON.stringify(layout.h)]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (fn: (l: Layout) => Layout) => setLayout((l) => fn({ ...l, w: { ...l.w }, h: { ...l.h }, hidden: [...l.hidden], order: [...l.order] }));

  function startResize(id: string, dir: "e" | "w" | "s" | "n" | "se", e: React.PointerEvent<HTMLSpanElement>) {
    e.preventDefault(); e.stopPropagation();
    const handle = e.currentTarget; handle.setPointerCapture(e.pointerId); handle.classList.add("on"); setResizing(id);
    const bw = board.current!.getBoundingClientRect().width;
    const colW = (bw - GAP * (COLS - 1)) / COLS, stepX = colW + GAP;
    const sw = widthOf(id); const tileEl = handle.closest(".tile") as HTMLElement;
    const sh = Math.round((tileEl.offsetHeight + GAP) / STEP_Y);
    const sx = e.clientX, sy = e.clientY;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      const nw = dir === "e" || dir === "w" || dir === "se" ? Math.min(COLS, Math.max(4, sw + Math.round((dir === "w" ? -dx : dx) / stepX))) : null;
      const nh = dir === "s" || dir === "n" || dir === "se" ? Math.max(6, sh + Math.round((dir === "n" ? -dy : dy) / STEP_Y)) : null;
      set((l) => { if (nw != null) l.w[id] = nw; if (nh != null) l.h[id] = nh; return l; });
      const hpx = nh != null ? nh * STEP_Y - GAP : tileEl.offsetHeight;
      setHud({ id, text: `${nw ?? sw}/24 Wide · ${Math.round(hpx)}px Tall` });
    };
    const up = () => { handle.classList.remove("on"); handle.removeEventListener("pointermove", move); handle.removeEventListener("pointerup", up); handle.removeEventListener("pointercancel", up); setHud(null); setResizing(null); };
    handle.addEventListener("pointermove", move); handle.addEventListener("pointerup", up); handle.addEventListener("pointercancel", up);
  }

  // Live reorder while dragging: the dragged tile takes the target's slot and the others slide over.
  function moveTo(targetId: string) {
    const from = dragId.current;
    if (!from || from === targetId || lastTarget.current === targetId) return;
    lastTarget.current = targetId;
    // Remember where every tile is now, so they can glide to their new spots (FLIP animation).
    const rects = new Map<string, DOMRect>();
    board.current?.querySelectorAll<HTMLElement>(".tile[data-tile]").forEach((el) => rects.set(el.dataset.tile!, el.getBoundingClientRect()));
    flip.current = rects;
    set((l) => {
      const o = order.filter((x) => x !== from);
      const ti = o.indexOf(targetId);
      o.splice(order.indexOf(from) < order.indexOf(targetId) ? ti + 1 : ti, 0, from);
      l.order = o; return l;
    });
  }
  function endDrag() { dragId.current = null; lastTarget.current = null; setDragging(null); setOver(null); }

  useLayoutEffect(() => {
    const rects = flip.current; if (!rects || !board.current) return;
    flip.current = null;
    board.current.querySelectorAll<HTMLElement>(".tile[data-tile]").forEach((el) => {
      const was = rects.get(el.dataset.tile!); if (!was) return;
      const now = el.getBoundingClientRect();
      const dx = was.left - now.left, dy = was.top - now.top;
      if (!dx && !dy) return;
      el.style.transition = "none"; el.style.transform = `translate(${dx}px, ${dy}px)`;
      requestAnimationFrame(() => { el.style.transition = "transform .22s ease"; el.style.transform = ""; });
    });
  });

  const hiddenTiles = tiles.filter((t) => layout.hidden.includes(t.id));

  return (
    <div className={editing ? "tedit" : ""}>
      {editing && (
        <div className="editbar">
          <div className="hidden-tray">
            {hiddenTiles.length ? <><span>Hidden Tiles:</span>{hiddenTiles.map((t) => (
              <button key={t.id} className="btn sm" onClick={() => set((l) => { l.hidden = l.hidden.filter((x) => x !== t.id); return l; })}><Icon name="plus" />{t.title}</button>
            ))}</> : <span>Drag a tile&apos;s ✥ handle to move it. Drag any edge or corner to resize. Use S / M / L / W / XL for quick sizes.</span>}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="btn sm ghost" onClick={() => { setLayout(defaults); toast("Layout Reset — Save To Keep It"); }}>Reset</button>
            <button className="btn sm" onClick={() => { setLayout(before.current); setEditing(false); }}>Cancel</button>
            <button className="btn sm primary" onClick={() => { save(layout); setEditing(false); toast("Layout Saved"); }}>Save Layout</button>
          </div>
        </div>
      )}
      <div className={`tboard ${resizing ? "resizing" : ""}`} ref={board}>
        {order.filter((id) => !layout.hidden.includes(id)).map((id) => {
          const t = tiles.find((x) => x.id === id)!;
          const fr = fixedRows(id); const rows = fr ?? autoRows[id] ?? 20; const w = widthOf(id);
          return (
            <div key={id} data-tile={id} className={`tile ${fr ? "fixed" : ""} ${over === id ? "drag-over" : ""} ${dragging === id ? "dragging" : ""} ${!dragging && (resizing ?? active) === id ? "active" : ""}`}
              onPointerEnter={() => { if (editing && !resizing) setActive(id); }}
              onPointerLeave={() => { if (!resizing) setActive((a) => (a === id ? null : a)); }}
              style={{ gridColumn: `span ${w}`, gridRow: `span ${rows}` }}
              onDragOver={(e) => { if (editing && dragId.current) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; if (id !== dragId.current) moveTo(id); else lastTarget.current = null; } }}
              onDrop={(e) => { e.preventDefault(); endDrag(); }}>
              <section className="card" data-card={id} style={{ "--c": t.color ?? "var(--sl-yellow)", height: fr ? "100%" : "auto" } as React.CSSProperties}>
                <div className="c-h">
                  <button className="kebab tmove" draggable={editing}
                    onDragStart={(e) => {
                      dragId.current = id; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", id);
                      const tileEl = e.currentTarget.closest(".tile") as HTMLElement; const r = tileEl.getBoundingClientRect();
                      e.dataTransfer.setDragImage(tileEl, e.clientX - r.left, e.clientY - r.top);
                      requestAnimationFrame(() => setDragging(id));
                    }}
                    onDragEnd={endDrag} title="Drag To Move" aria-label="Drag To Move"><Icon name="move" /></button>
                  <span className="dot" /><h3 title={t.title}>{t.title}</h3>
                  {t.meta && <span className="meta">{t.meta}</span>}
                  {!editing && t.action}
                  <div className="sizechips">{SIZES.map(([l, n]) => <button key={l} className={w === n ? "on" : ""} onClick={() => set((x) => { x.w[id] = n; return x; })} title={`${l}: ${n}/24 Wide`}>{l}</button>)}</div>
                  <div style={{ position: "relative" }} className="tedit-only">
                    <button className="kebab" onClick={() => setMenu(menu === id ? null : id)} title="Size Options" aria-label="Size Options"><Icon name="ruler" /></button>
                    {menu === id && (
                      <div className="card" style={{ background: "var(--sl-panel)", position: "absolute", right: 0, top: 36, zIndex: 20, padding: 6, minWidth: 210, gap: 2 }} onMouseLeave={() => setMenu(null)}>
                        {[
                          ["Auto Height" + (fr ? "" : " ✓"), () => set((x) => { x.h[id] = null; return x; })],
                          ["Copy Size", () => { clip.current = { w, h: fr }; toast("Size Copied"); }],
                          ["Paste Size", () => clip.current && set((x) => { x.w[id] = clip.current!.w; x.h[id] = clip.current!.h; return x; })],
                          ["Paste Width Only", () => clip.current && set((x) => { x.w[id] = clip.current!.w; return x; })],
                          ["Paste Height Only", () => clip.current && set((x) => { x.h[id] = clip.current!.h; return x; })],
                          ["Match All Tiles To This Width", () => set((x) => { order.forEach((o) => (x.w[o] = w)); return x; })],
                        ].map(([label, fn]) => (
                          <button key={label as string} className="btn sm ghost" style={{ justifyContent: "flex-start", border: 0 }} onClick={() => { (fn as () => void)(); setMenu(null); }}>{label as string}</button>
                        ))}
                      </div>
                    )}
                  </div>
                  <button className="kebab tedit-only" onClick={() => set((x) => { x.hidden.push(id); return x; })} title="Hide Tile" aria-label="Hide Tile"><Icon name="hide" /></button>
                </div>
                <div className="c-b">{t.body}</div>
              </section>
              {(["n", "s", "e", "w", "se"] as const).map((d) => <span key={d} className={`thandle ${d}`} onPointerDown={(e) => startResize(id, d, e)} title={d === "e" || d === "w" ? "Drag To Change Width" : d === "se" ? "Drag To Change Width And Height" : "Drag To Change Height"} />)}
              {hud?.id === id && <span className="sizehud">{hud.text}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
