"use client";
import { useState } from "react";

export function KpiTile({ title, value, delta, back, color = "var(--sl-yellow-ink)" }: {
  title: string; value: React.ReactNode; delta?: string; back: string; color?: string;
}) {
  const [flip, setFlip] = useState(false);
  return (
    <button className={`kpi ${flip ? "flipped" : ""}`} style={{ "--c": color } as React.CSSProperties} onClick={() => setFlip(!flip)} aria-label={`${title}. Tap to see what this means.`}>
      <div className="kpi-in">
        <div className="face">
          <div className="kt ell">{title}</div>
          <div className="num">{value}</div>
          <div className="krow">{delta ? <span className="delta up">{delta}</span> : <span />}</div>
        </div>
        <div className="face back"><b>{title}</b>{back}</div>
      </div>
    </button>
  );
}
