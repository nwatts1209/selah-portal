"use client";
import { useState } from "react";

export function KpiTile({ title, value, delta, sub, back, color = "var(--sl-yellow-ink)", edge, spark }: {
  title: string; value: React.ReactNode; delta?: string; back: string; color?: string;
  /** Optional colored top edge (e.g. which input section a result comes from). */
  edge?: string;
  /** Small muted line under the value (e.g. "8 received · 6 sent"). */
  sub?: React.ReactNode;
  /** Optional small chart (e.g. a sparkline) at the right of the bottom row. */
  spark?: React.ReactNode;
}) {
  const [flip, setFlip] = useState(false);
  return (
    <button className={`kpi ${flip ? "flipped" : ""} ${edge ? "kpi-edge" : ""}`} style={{ "--c": color, ...(edge ? { "--edge": edge } : {}) } as React.CSSProperties} onClick={() => setFlip(!flip)} aria-label={`${title}. Tap to see what this means.`}>
      <div className="kpi-in">
        <div className="face">
          <div className="kt ell">{title}</div>
          <div className="num">{value}</div>
          <div className="krow">{delta ? <span className="delta up">{delta}</span> : sub ? <span className="ksub ell" title={typeof sub === "string" ? sub : undefined}>{sub}</span> : <span />}{spark}</div>
        </div>
        <div className="face back"><b>{title}</b>{back}</div>
      </div>
    </button>
  );
}

/** One number in a KpiTrio. `strong` = the card's key number (gold glow). */
export type TrioItem = { label: string; value: string; color?: string; strong?: boolean; title?: string };

/**
 * Flip summary card with three numbers side by side (e.g. Money: Fee · Billed · Collected), an optional stacked bar
 * and a short line under it. Tap flips it to the back, which says what each number means (DESIGN rule 9).
 */
export function KpiTrio({ title, eyebrow, items, bar, foot, back, help, color = "var(--sl-yellow)" }: {
  title: string; eyebrow?: string; items: TrioItem[]; back: React.ReactNode; color?: string;
  /** An ⓘ (Help) beside the title; pointing at it doesn't flip the card. */
  help?: React.ReactNode;
  /** Stacked bar segments, widths in % of the whole. */
  bar?: { w: number; color: string; label: string }[];
  foot?: React.ReactNode;
}) {
  const [flip, setFlip] = useState(false);
  return (
    <div role="button" tabIndex={0} className={`kpi ktrio ${flip ? "flipped" : ""}`} style={{ "--c": color } as React.CSSProperties} onClick={() => setFlip(!flip)}
      onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) { e.preventDefault(); setFlip(!flip); } }} aria-pressed={flip} aria-label={`${title}. Tap to see what these mean.`}>
      <div className="kpi-in">
        <div className="face">
          <div className="kt-h"><span className="dot" /><span className="ell" title={title}>{title}</span>{help}{eyebrow && <span className="kt-eye ell" title={eyebrow}>{eyebrow}</span>}</div>
          <div className="kt-trio">{items.map((x) => (
            <div key={x.label}><span className="ell" title={x.label}>{x.label}</span>
              <b className={`ell ${x.strong ? "strong" : ""}`} style={x.color ? { color: x.color } : undefined} title={x.title ?? `${x.label}: ${x.value}`}>{x.value}</b></div>
          ))}</div>
          {bar && <div className="kt-bar" title={bar.map((b) => b.label).join(" · ")}>{bar.map((b) => <i key={b.label} style={{ width: `${Math.max(0, Math.min(100, b.w))}%`, background: b.color }} />)}</div>}
          {foot && <div className="kt-foot">{foot}</div>}
        </div>
        <div className="face back"><b>{title}</b>{back}</div>
      </div>
    </div>
  );
}
