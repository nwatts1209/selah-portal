"use client";
import { money } from "@/lib/types";

/** "Where Every ___ Stands": glowing circles on a line, one per stage, with counts. */
export function Pipeline({ stages, counts, values, active, onPick, title }: {
  stages: readonly string[]; counts: Record<string, number>; values?: Record<string, number>;
  active?: string | null; onPick?: (stage: string | null) => void; title?: string;
}) {
  const max = Math.max(1, ...stages.map((s) => counts[s] ?? 0));
  return (
    <div className="pipe" role="group" aria-label={title ?? "Pipeline"}>
      <div className="pipe-line" aria-hidden="true" />
      {stages.map((s) => {
        const n = counts[s] ?? 0; const on = active === s;
        return (
          <button key={s} type="button" className={`pipe-st ${on ? "on" : ""} ${n ? "has" : ""}`} onClick={() => onPick?.(on ? null : s)} aria-pressed={on}
            title={`${s}: ${n} ${n === 1 ? "engagement" : "engagements"}${values?.[s] ? ` · ${money(values[s])}` : ""}`}>
            <span className="pipe-dot" style={{ "--fill": `${Math.round((n / max) * 100)}%` } as React.CSSProperties}><b>{n}</b></span>
            <span className="pipe-lab">{s}</span>
            {values && <span className="pipe-val mono">{values[s] ? money(values[s]) : "—"}</span>}
          </button>
        );
      })}
    </div>
  );
}
