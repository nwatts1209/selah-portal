"use client";
import { useEffect, useRef, useState } from "react";

/**
 * ⓘ info tip (DESIGN.md "Info tips are hover-only"): pointing at it shows the note, moving away hides it.
 * On touch screens a tap shows it and it fades on its own after 4 seconds. The note stays on screen near edges.
 */
export function InfoTip({ text, label = "More Info", placement = "top" }: { text: React.ReactNode; label?: string; placement?: "top" | "bottom" }) {
  const [tap, setTap] = useState(false);
  const tip = useRef<HTMLSpanElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const fit = () => requestAnimationFrame(() => {
    const t = tip.current; if (!t) return;
    t.style.marginLeft = "0px";
    const r = t.getBoundingClientRect(); if (!r.width) return;
    const pad = 8; let dx = 0;
    if (r.right > innerWidth - pad) dx = innerWidth - pad - r.right;
    if (r.left + dx < pad) dx = pad - r.left;
    t.style.marginLeft = `${dx}px`;
  });
  return (
    <span className={`infotip ${placement} ${tap ? "on" : ""}`} onMouseEnter={fit} onFocus={fit}>
      <button type="button" className="infotip-i" aria-label={label}
        onClick={(e) => {
          e.preventDefault(); e.stopPropagation();
          if (matchMedia("(hover: hover)").matches) return;
          setTap(true); fit(); if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => setTap(false), 4000);
        }}>i</button>
      <span className="infotip-t" role="tooltip" ref={tip}>{text}</span>
    </span>
  );
}
