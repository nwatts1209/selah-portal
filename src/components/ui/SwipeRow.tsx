"use client";
import { useRef, useState } from "react";

/**
 * A row you swipe left to show a Delete button (finger or mouse). Buttons, selects and inputs inside the row
 * still work normally; vertical scrolling is left to the page.
 */
export function SwipeRow({ onDelete, label = "Delete", children, className = "" }: {
  onDelete: () => void; label?: string; children: React.ReactNode; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [dx, setDx] = useState<number | null>(null);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const sliding = useRef(false);
  const last = useRef(0); // latest offset, read on release (state may not have caught up on a fast swipe)
  const W = 96;

  const down = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("button,select,input,textarea,summary,a")) return;
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId }; sliding.current = false;
  };
  const move = (e: React.PointerEvent) => {
    const s = start.current; if (!s || s.id !== e.pointerId) return;
    const x = e.clientX - s.x;
    if (!sliding.current) {
      if (Math.abs(x) < 10 || Math.abs(x) < Math.abs(e.clientY - s.y)) return;
      sliding.current = true;
      try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* pointer gone */ }
    }
    last.current = Math.max(-W - 14, Math.min(0, x + (open ? -W : 0)));
    setDx(last.current);
  };
  const up = () => {
    const s = start.current; start.current = null;
    if (!s || !sliding.current) { setDx(null); return; }
    setOpen(last.current < -W / 2);
    setDx(null);
  };
  const x = dx ?? (open ? -W : 0);

  return (
    <div className={`swipe-row ${open ? "open" : ""} ${className}`}>
      <button type="button" className="swipe-del" tabIndex={open ? 0 : -1} aria-hidden={!open} onClick={() => { setOpen(false); onDelete(); }}>{label}</button>
      <div className="swipe-body" style={{ transform: x ? `translateX(${x}px)` : undefined, transition: dx == null ? undefined : "none" }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {children}
      </div>
    </div>
  );
}
