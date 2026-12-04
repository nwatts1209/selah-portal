"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/ui/Icon";
import { nextMeeting, statusPill, trackerSteps, whereThingsStand, type DoneItem, type Todo } from "@/lib/portal/derive";
import type { PortalEngagement } from "@/lib/portal/types";
import { usePortal } from "./PortalContext";

/** Bottom sheet (centered dialog on desktop). Escape, the backdrop or a button closes it; focus returns to the opener. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const first = box.current?.querySelector<HTMLElement>("[data-autofocus]");
    if (first) first.focus(); else box.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); close.current(); } };
    document.addEventListener("keydown", key);
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", key); document.body.style.overflow = prev; opener?.focus?.(); };
  }, []);
  const ui = (
    <div className="cp-scrim" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} className="cp-sheet" role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1}>
        <div className="cp-grab" aria-hidden="true" />
        <h2 id={id}>{title}</h2>
        {children}
      </div>
    </div>
  );
  return typeof document === "undefined" ? ui : createPortal(ui, document.body);
}

export function Tracker({ e }: { e: PortalEngagement }) {
  const steps = trackerSteps(e);
  const cur = Math.max(0, steps.findIndex((s) => s.state === "now"));
  const progress = steps.every((s) => s.state === "done") ? 1 : steps.length > 1 ? cur / (steps.length - 1) : 0;
  return (
    <div className="cp-trk" role="list" aria-label="Where things stand" style={{ "--n": steps.length, "--p": progress } as React.CSSProperties}>
      {steps.map((s, i) => (
        <div key={s.stage} role="listitem" className={`cp-st ${s.state === "next" ? "" : s.state}`} aria-current={s.state === "now" ? "step" : undefined} title={`${s.label}${s.sub ? ` · ${s.sub}` : ""}`}>
          <i aria-hidden="true">{s.state === "done" ? "✓" : i + 1}</i>
          <b>{s.label}</b>
          <small>{s.sub || " "}</small>
        </div>
      ))}
    </div>
  );
}

/** One engagement on Home: tracker, Now / Next / Expected Finish, and the phone "Now … Details" bar. */
export function EngagementCard({ e }: { e: PortalEngagement }) {
  const p = usePortal();
  const [sheet, setSheet] = useState(false);
  const w = whereThingsStand(e, nextMeeting(p));
  const pill = statusPill(e);
  return (
    <section className="cp-card" aria-label={e.name}>
      <div className="cp-rowhead"><h2>{e.name}</h2><span className={`pill ${pill.cls}`}>{pill.text}</span></div>
      <Tracker e={e} />
      <div className="cp-nextline">
        <div><span className="cp-eyebrow">Now</span><b title={w.now}>{w.now}</b></div>
        <div><span className="cp-eyebrow">Next</span><b title={w.next}>{w.next}</b></div>
        <div><span className="cp-eyebrow">Expected Finish</span><b>{w.finish}</b></div>
      </div>
      <button type="button" className="cp-nowbar" onClick={() => setSheet(true)} aria-haspopup="dialog">
        <span className="t"><span className="cp-eyebrow">Now</span><b>{w.now}</b></span><em>Details ›</em>
      </button>
      {sheet && (
        <Sheet title="Where Things Stand" onClose={() => setSheet(false)}>
          <div className="cp-step now"><i className="dot" /><div><span className="cp-eyebrow">Now · {w.nowLabel}</span><b>{w.now}</b>{w.nowDetail && <p>{w.nowDetail}</p>}</div></div>
          <div className="cp-step"><i className="dot" /><div><span className="cp-eyebrow">Next{w.nextLabel ? ` · ${w.nextLabel}` : ""}</span><b>{w.next}</b>{w.nextDetail && <p>{w.nextDetail}</p>}</div></div>
          <div className="cp-step"><i className="dot" /><div><span className="cp-eyebrow">Expected Finish</span><b>{w.finish}</b></div></div>
          <button type="button" className="btn primary" style={{ width: "100%", marginTop: 8 }} onClick={() => setSheet(false)} data-autofocus>Got It</button>
        </Sheet>
      )}
    </section>
  );
}

const TODO_ICON: Record<string, string> = { sign: "edit", pay: "money", questions: "list", upload: "upload", savings: "target", choice: "layers" };

export function TodoList({ items, done = [], empty = "You're all caught up. Nice!" }: { items: Todo[]; done?: DoneItem[]; empty?: string }) {
  return (
    <div className="cp-todo">
      {items.map((t) => (
        <div key={t.id} className="cp-td">
          <span className={`ic-box ic-${t.kind}`} aria-hidden="true"><Icon name={TODO_ICON[t.kind]} size={22} /></span>
          <span><b>{t.title}</b>{t.sub && <small title={t.sub}>{t.sub}</small>}</span>
          {t.external
            ? <a className="btn primary sm" href={t.href}>{t.action}</a>
            : <Link className="btn primary sm" href={t.href}>{t.action}</Link>}
        </div>
      ))}
      {!items.length && <p className="cp-empty">{empty}</p>}
      {done.map((t) => (
        <div key={t.id} className="cp-td done">
          <span className={`ic-box ic-${t.kind}`} aria-hidden="true"><Icon name="check" size={22} /></span>
          <span><b>{t.title}</b>{t.sub && <small>{t.sub}</small>}</span>
          <span className="pill p-done">Done</span>
        </div>
      ))}
    </div>
  );
}

/** Small "Saving… / ✓ Saved / error" line. */
export function SaveState({ state }: { state?: { s: "saving" | "saved" | "error"; msg?: string } }) {
  if (!state) return null;
  if (state.s === "saving") return <span className="cp-saving" role="status">Saving…</span>;
  if (state.s === "saved") return <span className="cp-saved" role="status">✓ Saved</span>;
  return <span className="cp-err" role="alert">{state.msg ?? "Didn't save. Please try again."}</span>;
}
