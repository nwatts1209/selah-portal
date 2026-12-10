"use client";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";

export type ActionItem = {
  label: string;
  onSelect: () => void;
  icon?: ReactNode;
  /** Red, shown after a divider (e.g. Disconnect, Delete). */
  danger?: boolean;
  disabled?: boolean;
  /** Short reason shown as a hover helper (handy for disabled items). */
  title?: string;
};

/**
 * ⋯ menu for less-used actions (DESIGN rule 19). The main action keeps its own button; everything else goes here.
 * Keyboard: Enter/Space/↓ opens and focuses the first item, ↑/↓/Home/End move, Escape or Tab closes, focus returns to ⋯.
 * Closes on a click outside. Positioned in the viewport (flips up near the bottom) so it never causes sideways scrolling.
 */
export function ActionMenu({ items, label = "More Options", disabled, trigger, triggerClass }: { items: ActionItem[]; label?: string; disabled?: boolean;
  /** Visible trigger content instead of ⋯ (e.g. "More ▾" on a tab row). */ trigger?: ReactNode; triggerClass?: string }) {
  const id = useId();
  const btn = useRef<HTMLButtonElement>(null), pop = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const normal = items.filter((i) => !i.danger), danger = items.filter((i) => i.danger);

  const focusItem = (n: number | "first" | "last") => {
    const els = Array.from(pop.current?.querySelectorAll<HTMLButtonElement>("button[role=menuitem]:not(:disabled)") ?? []);
    if (!els.length) return;
    const cur = els.indexOf(document.activeElement as HTMLButtonElement);
    const i = n === "first" ? 0 : n === "last" ? els.length - 1 : (cur + n + els.length) % els.length;
    els[i].focus();
  };
  const close = useCallback((refocus = true) => { setOpen(false); if (refocus) btn.current?.focus(); }, []);
  const place = useCallback(() => {
    const b = btn.current?.getBoundingClientRect(), p = pop.current?.getBoundingClientRect();
    if (!b || !p) return;
    const gutter = 12, vw = document.documentElement.clientWidth, vh = window.innerHeight;
    const left = Math.max(gutter, Math.min(b.right - p.width, vw - p.width - gutter));
    let top = b.bottom + 6;
    if (top + p.height > vh - gutter && b.top - p.height - 6 > gutter) top = b.top - p.height - 6;
    setPos({ top, left });
  }, []);
  useLayoutEffect(() => { if (open) { place(); requestAnimationFrame(() => focusItem("first")); } else setPos(null); }, [open, place]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!btn.current?.contains(e.target as Node) && !pop.current?.contains(e.target as Node)) close(false); };
    const onScroll = () => place();
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("scroll", onScroll, true); window.addEventListener("resize", onScroll);
    return () => { document.removeEventListener("pointerdown", onDown); window.removeEventListener("scroll", onScroll, true); window.removeEventListener("resize", onScroll); };
  }, [open, close, place]);

  const onMenuKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); focusItem(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); focusItem(-1); }
    else if (e.key === "Home") { e.preventDefault(); focusItem("first"); }
    else if (e.key === "End") { e.preventDefault(); focusItem("last"); }
    else if (e.key === "Escape") { e.preventDefault(); close(); }
    else if (e.key === "Tab") close(false);
  };
  const item = (i: ActionItem) => (
    <button key={i.label} type="button" role="menuitem" className={`amenu-item${i.danger ? " danger" : ""}`} disabled={i.disabled} title={i.title}
      onClick={() => { close(); i.onSelect(); }}>
      {i.icon && <span className="amenu-ico" aria-hidden="true">{i.icon}</span>}<span className="ell">{i.label}</span>
    </button>
  );

  return (
    <span className="amenu">
      <button ref={btn} type="button" className={triggerClass ?? "kebab amenu-btn"} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={label} title={label}
        disabled={disabled} onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => { if (e.key === "ArrowDown" && !open) { e.preventDefault(); setOpen(true); } }}>
        {trigger ?? <span aria-hidden="true">⋯</span>}
      </button>
      {open && (
        <div ref={pop} id={id} role="menu" aria-label={label} className="amenu-pop" onKeyDown={onMenuKey}
          style={pos ? { top: pos.top, left: pos.left } : { top: 0, left: 0, visibility: "hidden" }}>
          {normal.map(item)}
          {normal.length > 0 && danger.length > 0 && <hr role="separator" />}
          {danger.map(item)}
        </div>
      )}
    </span>
  );
}
