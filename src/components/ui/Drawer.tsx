"use client";
import { useEffect } from "react";
import { Icon } from "./Icon";

export function Drawer({ title, onClose, children, footer, headerExtra }: { title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; headerExtra?: React.ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={title}>
        <div className="dh"><h2 title={title}>{title}</h2>{headerExtra}<button className="btn icon sm" onClick={onClose} aria-label="Close"><Icon name="close" /></button></div>
        <div className="db">{children}</div>
        {footer && <div className="df">{footer}</div>}
      </aside>
    </>
  );
}
