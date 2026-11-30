"use client";
import { useState } from "react";

export function KpiTile({ title, value, delta, sub, back, color = "var(--sl-yellow-ink)" }: {
  title: string; value: React.ReactNode; delta?: string; back: string; color?: string;
  /** Small muted line under the value (e.g. "8 received · 6 sent"). */
  sub?: React.ReactNode;
}) {
  const [flip, setFlip] = useState(false);
  return (
    <button className={`kpi ${flip ? "flipped" : ""}`} style={{ "--c": color } as React.CSSProperties} onClick={() => setFlip(!flip)} aria-label={`${title}. Tap to see what this means.`}>
      <div className="kpi-in">
        <div className="face">
          <div className="kt ell">{title}</div>
          <div className="num">{value}</div>
          <div className="krow">{delta ? <span className="delta up">{delta}</span> : sub ? <span className="ksub ell" title={typeof sub === "string" ? sub : undefined}>{sub}</span> : <span />}</div>
        </div>
        <div className="face back"><b>{title}</b>{back}</div>
      </div>
    </button>
  );
}
