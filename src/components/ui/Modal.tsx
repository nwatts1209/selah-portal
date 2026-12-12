"use client";
import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./Icon";
import { useDialogDraft } from "@/lib/drafts/useDialogDraft";

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * Centered dialog for one focused task (DESIGN §5). Focus stays inside while open (Tab wraps), Escape or the
 * backdrop closes it, and focus goes back to whatever opened it. Full screen on phones.
 */
export function Modal({ title, onClose, children, footer, tone, initialFocus, wide, className, autoDraft = true, draftId }: {
  title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode;
  /** "danger" tints the header for destructive confirmations. */
  tone?: "danger";
  /** CSS selector inside the dialog to focus first (defaults to the first field or button). */
  initialFocus?: string;
  /** A wider dialog (guides with cards side by side). */
  wide?: boolean;
  /** Extra class on the dialog box. */
  className?: string;
  /** Never Lose My Work: fields are autosaved and closing with unsaved edits asks first. Off for prompts that hold no work. */
  autoDraft?: boolean;
  /** Tells drafts apart when one page opens the same dialog for different records (defaults to the title). */
  draftId?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  const d = useDialogDraft(box, draftId ?? title, title, autoDraft);
  const close = useRef(() => d.requestClose(onClose));
  useEffect(() => { close.current = () => d.requestClose(onClose); });

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const el = box.current!;
    const first = (initialFocus && el.querySelector<HTMLElement>(initialFocus)) || el.querySelector<HTMLElement>("input,select,textarea") || el.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      // Only the top dialog answers keys (a Write Big page can open over another dialog).
      const all = document.querySelectorAll(".modal");
      if (all.length > 1 && all[all.length - 1] !== el) return;
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close.current(); return; }
      if (e.key !== "Tab") return;
      const els = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((x) => x.offsetParent !== null || x === document.activeElement);
      if (!els.length) return;
      const a = els[0], z = els[els.length - 1];
      if (e.shiftKey && (document.activeElement === a || !el.contains(document.activeElement))) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && (document.activeElement === z || !el.contains(document.activeElement))) { e.preventDefault(); a.focus(); }
    };
    document.addEventListener("keydown", onKey, true);
    return () => { document.removeEventListener("keydown", onKey, true); opener?.focus?.(); };
  }, [initialFocus]);

  // Rendered at the end of <body> so it sits above (and isn't clipped by) a drawer that opened it.
  const ui = (
    <>
      <div className="scrim modal-scrim" onClick={() => close.current()} />
      <div ref={box} className={`modal ${tone === "danger" ? "danger" : ""} ${wide ? "wide" : ""} ${className ?? ""}`} role="dialog" aria-modal="true" aria-labelledby={`${id}-t`}>
        <div className="dh"><h2 id={`${id}-t`} title={title}>{title}</h2><button type="button" className="btn icon sm" onClick={() => close.current()} aria-label="Close"><Icon name="close" /></button></div>
        <div className="db">{d.banner}{children}</div>
        {footer && <div className="df">{footer}</div>}
      </div>
    </>
  );
  return typeof document === "undefined" ? ui : createPortal(ui, document.body);
}
