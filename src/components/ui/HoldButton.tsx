"use client";
import { useEffect, useRef, useState } from "react";

/**
 * Red press-and-hold button for throwing work away (about 1 second), so it can't be hit by accident.
 * Works with mouse, touch and keyboard (hold Space or Enter).
 */
export function HoldButton({ children, onHold, ms = 1000, className = "", small }: { children: React.ReactNode; onHold: () => void; ms?: number; className?: string; small?: boolean }) {
  const [p, setP] = useState(0);
  const start = useRef<number | null>(null);
  const raf = useRef(0);
  const done = useRef(false);
  const tick = () => {
    if (start.current == null) return;
    const x = Math.min(1, (performance.now() - start.current) / ms);
    setP(x);
    if (x >= 1) { start.current = null; done.current = true; onHold(); setTimeout(() => setP(0), 150); return; }
    raf.current = requestAnimationFrame(tick);
  };
  const down = () => { if (start.current != null) return; done.current = false; start.current = performance.now(); raf.current = requestAnimationFrame(tick); };
  const up = () => { start.current = null; cancelAnimationFrame(raf.current); if (!done.current) setP(0); };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  return (
    <button type="button" className={`btn ${small ? "sm" : ""} hold-btn ${className}`} aria-label={`${typeof children === "string" ? children : "Undo Changes"} (press and hold)`}
      title="Press and hold" style={{ ["--hold" as string]: `${Math.round(p * 100)}%` }}
      onPointerDown={(e) => { e.preventDefault(); down(); }} onPointerUp={up} onPointerLeave={up} onPointerCancel={up}
      onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); down(); } }}
      onKeyUp={(e) => { if (e.key === " " || e.key === "Enter") up(); }}
      onClick={(e) => e.preventDefault()}>
      <span>{children}</span>{p === 0 && <small className="hold-hint">Hold</small>}
    </button>
  );
}
