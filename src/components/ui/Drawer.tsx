"use client";
import { useEffect, useRef } from "react";
import { Icon } from "./Icon";
import { useDialogDraft } from "@/lib/drafts/useDialogDraft";

/**
 * Side panel for one record or task. Never Lose My Work is built in: its fields are autosaved as a draft,
 * restored when it opens again, and closing it with unsaved edits (X, Esc, outside, Cancel/Close) asks first.
 * Forms that keep their own draft (RecordForm) pass autoDraft={false} and guard closing themselves.
 */
export function Drawer({ title, onClose, children, footer, headerExtra, autoDraft = true, draftId }: {
  title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; headerExtra?: React.ReactNode;
  autoDraft?: boolean;
  /** Tells drafts apart when one page opens the same panel for different records (defaults to the title). */
  draftId?: string;
}) {
  const box = useRef<HTMLElement>(null);
  const d = useDialogDraft(box, draftId ?? title, title, autoDraft);
  const close = useRef(() => d.requestClose(onClose));
  close.current = () => d.requestClose(onClose);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector(".modal")) close.current(); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, []);
  return (
    <>
      <div className="scrim" onClick={() => close.current()} />
      <aside ref={box} className="drawer" role="dialog" aria-modal="true" aria-label={title}>
        <div className="dh"><h2 title={title}>{title}</h2>{headerExtra}<button className="btn icon sm" onClick={() => close.current()} aria-label="Close"><Icon name="close" /></button></div>
        <div className="db">{d.banner}{children}</div>
        {footer && <div className="df">{footer}</div>}
      </aside>
    </>
  );
}
