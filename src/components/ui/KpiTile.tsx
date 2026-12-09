"use client";
import { useState } from "react";
import { useDetails, type DetailsInput } from "./DetailsPanel";

/**
 * Flip KPI tile (DESIGN rule 9). With `details` (rule 9b) tapping the tile opens the Details panel with the list behind
 * the number, and the small ⓘ flips it to the "what this means" side. Without `details` (a single fixed value like a
 * price or a timeline) tapping flips it, as before.
 */
export function KpiTile({ title, value, delta, sub, back, color = "var(--sl-yellow-ink)", edge, spark, details }: {
  title: string; value: React.ReactNode; delta?: string; back: string; color?: string;
  /** Optional colored top edge (e.g. which input section a result comes from). */
  edge?: string;
  /** Small muted line under the value (e.g. "8 received · 6 sent"). */
  sub?: React.ReactNode;
  /** Optional small chart (e.g. a sparkline) at the right of the bottom row. */
  spark?: React.ReactNode;
  /** The list behind the number. Tap opens it; ⓘ flips. */
  details?: DetailsInput;
}) {
  const [flip, setFlip] = useState(false);
  const d = useDetails(details, { title, number: value, sub, description: back, color });
  const cls = `kpi ${flip ? "flipped" : ""} ${edge ? "kpi-edge" : ""} ${d.has ? "has-dp" : ""} ${d.selected ? "sel" : ""}`;
  const style = { "--c": color, ...(edge ? { "--edge": edge } : {}) } as React.CSSProperties;
  const inner = (
    <div className="kpi-in">
      <div className="face">
        <div className="kt">{title}</div>
        <div className="num">{value}</div>
        <div className="krow">{delta ? <span className="delta up">{delta}</span> : sub ? <span className="ksub ell" title={typeof sub === "string" ? sub : undefined}>{sub}</span> : <span />}{spark}{d.has && !spark && <span className="kgo" aria-hidden>Details ›</span>}</div>
      </div>
      <div className="face back"><b>{title}</b>{back}</div>
    </div>
  );
  if (!d.has) return (
    <button className={cls} style={style} onClick={() => setFlip(!flip)} aria-label={`${title}. Tap to see what this means.`}>{inner}</button>
  );
  return (
    <div className={cls} style={style} {...d.attrs} role="button" tabIndex={0} aria-label={`${title}. Tap for details.`} aria-haspopup="dialog"
      onClick={d.open} onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) { e.preventDefault(); d.open(); } }}>
      <button type="button" className="kpi-info" aria-label={`What does ${title} mean?`} aria-pressed={flip} onClick={(e) => { e.stopPropagation(); setFlip(!flip); }}>i</button>
      {inner}
      {d.panel}
    </div>
  );
}

/** One number in a KpiTrio. `strong` = the card's key number (gold glow). */
export type TrioItem = { label: string; value: string; color?: string; strong?: boolean; title?: string };

/**
 * Flip summary card with three numbers side by side (e.g. Money: Fee · Billed · Collected), an optional stacked bar
 * and a short line under it. Tap flips it to the back, which says what each number means (DESIGN rule 9).
 * With `details` tap opens the list behind it instead and the ⓘ flips (rule 9b).
 */
export function KpiTrio({ title, eyebrow, items, bar, foot, back, help, color = "var(--sl-yellow)", details }: {
  title: string; eyebrow?: string; items: TrioItem[]; back: React.ReactNode; color?: string;
  /** An ⓘ (Help) beside the title; pointing at it doesn't flip the card. */
  help?: React.ReactNode;
  /** Stacked bar segments, widths in % of the whole. */
  bar?: { w: number; color: string; label: string }[];
  foot?: React.ReactNode;
  details?: DetailsInput;
}) {
  const [flip, setFlip] = useState(false);
  const d = useDetails(details, { title, description: back, color });
  const tap = () => (d.has ? d.open() : setFlip(!flip));
  return (
    <div role="button" tabIndex={0} {...d.attrs} className={`kpi ktrio ${flip ? "flipped" : ""} ${d.has ? "has-dp" : ""} ${d.selected ? "sel" : ""}`} style={{ "--c": color } as React.CSSProperties} onClick={tap}
      onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) { e.preventDefault(); tap(); } }}
      aria-pressed={d.has ? undefined : flip} aria-haspopup={d.has ? "dialog" : undefined} aria-label={`${title}. ${d.has ? "Tap for details." : "Tap to see what these mean."}`}>
      {d.has && <button type="button" className="kpi-info" aria-label={`What does ${title} mean?`} aria-pressed={flip} onClick={(e) => { e.stopPropagation(); setFlip(!flip); }}>i</button>}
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
      {d.panel}
    </div>
  );
}
