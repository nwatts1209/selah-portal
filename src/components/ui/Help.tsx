"use client";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";

/**
 * ⓘ helper (DESIGN rule 19: keep pages light). Helper text lives behind this button instead of a paragraph on the page.
 * Shows on hover and keyboard focus; click / tap pins it open; Escape or a click elsewhere closes it.
 * The tip is positioned in the viewport and kept inside the screen edges, so it never causes sideways scrolling.
 */
export function Help({ children, label = "More Info" }: { children: ReactNode; label?: string }) {
  const id = useId();
  const btn = useRef<HTMLButtonElement>(null), tip = useRef<HTMLSpanElement>(null);
  const [hover, setHover] = useState(false), [pinned, setPinned] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const open = hover || pinned;

  const place = useCallback(() => {
    const b = btn.current?.getBoundingClientRect(), t = tip.current?.getBoundingClientRect();
    if (!b || !t) return;
    const gutter = 12, vw = document.documentElement.clientWidth, vh = window.innerHeight;
    let left = b.left + b.width / 2 - t.width / 2;
    left = Math.max(gutter, Math.min(left, vw - t.width - gutter));
    let top = b.bottom + 8;
    if (top + t.height > vh - gutter && b.top - t.height - 8 > gutter) top = b.top - t.height - 8;
    setPos({ top, left });
  }, []);
  useLayoutEffect(() => { if (open) place(); else setPos(null); }, [open, place]);
  useEffect(() => {
    if (!open) return;
    const close = () => { setPinned(false); setHover(false); };
    const onDown = (e: PointerEvent) => { if (!btn.current?.contains(e.target as Node) && !tip.current?.contains(e.target as Node)) close(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { close(); btn.current?.blur(); } };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", place, true); window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", place, true); window.removeEventListener("resize", place);
    };
  }, [open, place]);

  return (
    <span className="help-wrap" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <button ref={btn} type="button" className="help" aria-label={label} aria-expanded={open} aria-describedby={open ? id : undefined}
        onClick={(e) => { e.stopPropagation(); setPinned((p) => !p); }} onFocus={() => setHover(true)} onBlur={() => { setHover(false); }}>
        <span aria-hidden="true">i</span>
      </button>
      {open && (
        <span ref={tip} id={id} role="tooltip" className="help-tip" style={pos ? { top: pos.top, left: pos.left } : { top: 0, left: 0, visibility: "hidden" }}>
          {children}
        </span>
      )}
    </span>
  );
}
