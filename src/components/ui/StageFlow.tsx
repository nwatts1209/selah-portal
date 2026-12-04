"use client";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { money } from "@/lib/types";

type Link = { d: string; lit: boolean; w: number; sparks: number };

/**
 * Stage flow: stage dots joined by animated gold flow lines (same style as the org chart).
 * - mode "track": one engagement. Done stages fill gold, the flow runs into the current stage, which pulses.
 * - mode "pipeline": many engagements. Each dot shows a count; lines light up into busy stages.
 * Lines are measured from the dots, so they re-route at any width (stacked on phones).
 */
export function StageFlow(p: {
  stages: readonly string[];
  mode: "track" | "pipeline";
  current?: number;                       // track: index of current stage
  sub?: (stage: string, i: number) => string | null; // small text under each label (dates, money)
  counts?: Record<string, number>;        // pipeline
  values?: Record<string, number>;        // pipeline
  active?: string | null;                 // pipeline: selected filter
  onPick?: (stage: string, i: number) => void;
  /** Hover text for a dot (default: "Move to …" for a track, counts for a pipeline). */
  titleOf?: (stage: string, i: number) => string;
  label: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const dots = useRef<(HTMLSpanElement | null)[]>([]);
  const [links, setLinks] = useState<Link[]>([]);
  const cur = p.current ?? -1;

  const measure = useCallback(() => {
    const H = host.current?.getBoundingClientRect(); if (!H) return;
    const out: Link[] = [];
    for (let i = 0; i < p.stages.length - 1; i++) {
      const a = dots.current[i]?.getBoundingClientRect(), b = dots.current[i + 1]?.getBoundingClientRect();
      if (!a || !b) continue;
      let d: string;
      if (Math.abs(a.top - b.top) < a.height / 2) {
        const x1 = a.right - H.left + 4, y1 = a.top + a.height / 2 - H.top, x2 = b.left - H.left - 4, y2 = b.top + b.height / 2 - H.top, m = (x2 - x1) / 2;
        d = `M${x1},${y1} C${x1 + m},${y1} ${x2 - m},${y2} ${x2},${y2}`;
      } else {
        const x1 = a.left + a.width / 2 - H.left, y1 = a.bottom - H.top + 4, x2 = b.left + b.width / 2 - H.left, y2 = b.top - H.top - 4, m = (y2 - y1) / 2;
        d = `M${x1},${y1} C${x1},${y1 + m} ${x2},${y2 - m} ${x2},${y2}`;
      }
      if (p.mode === "track") {
        out.push({ d, lit: i < cur, w: i < cur ? 3 : 1.5, sparks: i === cur - 1 ? 2 : 0 });
      } else {
        const n = p.counts?.[p.stages[i + 1]] ?? 0;
        out.push({ d, lit: n > 0, w: n ? Math.min(5, 2 + n) : 1.5, sparks: n ? Math.min(3, n) : 0 });
      }
    }
    setLinks(out);
  }, [p.stages, p.mode, p.counts, cur]);

  useLayoutEffect(() => {
    measure();
    const ro = new ResizeObserver(() => measure());
    if (host.current) ro.observe(host.current);
    document.fonts?.ready.then(measure).catch(() => {});
    return () => ro.disconnect();
  }, [measure]);

  return (
    <div className={`sflow ${p.mode}`} ref={host} role="list" aria-label={p.label}>
      <svg className="sflow-svg" aria-hidden="true">
        {links.map((l, i) => (
          <g key={i}>
            <path d={l.d} className="sf-base" strokeWidth={l.w + 4} />
            <path d={l.d} className={`sf-run ${l.lit ? "" : "quiet"}`} strokeWidth={l.w} />
            {Array.from({ length: l.sparks }, (_, k) => (
              <circle key={k} r={Math.min(4.5, 2 + l.w / 2)} className="sf-spark">
                <animateMotion dur={`${2.4 + k * 0.4}s`} begin={`${k * 0.9}s`} repeatCount="indefinite" path={l.d} />
              </circle>
            ))}
          </g>
        ))}
      </svg>
      {p.stages.map((s, i) => {
        const n = p.counts?.[s] ?? 0;
        const state = p.mode === "track" ? (i < cur ? "done" : i === cur ? "now" : "") : (p.active === s ? "now on" : n ? "has" : "");
        const sub = p.sub?.(s, i) ?? (p.mode === "pipeline" && p.values ? (p.values[s] ? money(p.values[s]) : "—") : null);
        const title = p.titleOf ? p.titleOf(s, i) : p.mode === "track" ? (i === cur ? `${s} (current stage)` : `Move to ${s}`) : `${s}: ${n} ${n === 1 ? "engagement" : "engagements"}${p.values?.[s] ? ` · ${money(p.values[s])}` : ""}`;
        return (
          <button key={s} type="button" role="listitem" className={`sf-st ${state}`} title={title}
            aria-current={p.mode === "track" && i === cur ? "step" : undefined} aria-pressed={p.mode === "pipeline" ? p.active === s : undefined}
            onClick={() => p.onPick?.(s, i)}>
            <span className="sf-dot" ref={(el) => { dots.current[i] = el; }}>
              {p.mode === "track" ? (i < cur ? "✓" : i + 1) : n}
            </span>
            <span className="sf-txt"><b title={s}>{s}</b>{sub && <small>{sub}</small>}</span>
          </button>
        );
      })}
    </div>
  );
}
