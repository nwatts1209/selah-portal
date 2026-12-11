"use client";
import "./studio.css";
import Link from "next/link";
import { STAGES } from "@/lib/types";
import { useStudio } from "@/lib/useStudio";

/**
 * Shared iPad Studio pieces (DESIGN.md section 11, design/mockups/ipad). Token colors only.
 */

/** Renders `studio` in iPad Studio, `standard` everywhere else. The regular view is hidden on a tablet before the swap. */
export function StudioSwitch({ studio, standard }: { studio: React.ReactNode; standard: React.ReactNode }) {
  const on = useStudio();
  return on ? <>{studio}</> : <div className="std-only">{standard}</div>;
}

/** Short stage words for tight spots (the stage bar labels, the stage constellation). */
export const STAGE_SHORT: Record<string, string> = { Recommendations: "Recommend", Implementation: "Implement" };
export const stageShort = (s: string) => STAGE_SHORT[s] ?? s;
/** One token color per stage, Lead → Closed. */
export const STAGE_COLOR: Record<string, string> = {
  Lead: "var(--sl-muted)", Proposal: "var(--sl-blue-soft)", Discovery: "var(--sl-violet)", Audit: "var(--sl-champagne)",
  Recommendations: "var(--sl-yellow)", Implementation: "var(--sl-lime)", Closed: "var(--sl-lime)",
};
export const stageColor = (s: string) => STAGE_COLOR[s] ?? "var(--sl-muted)";

/** Pill colored by stage. */
export function StagePill({ stage }: { stage: string }) {
  return <span className="st-pill" style={{ "--c": stageColor(stage) } as React.CSSProperties}>{stage}</span>;
}

/** Progress ring with a number (or any label) in the middle. `value` is 0–100. */
export function Ring({ value, size = 64, stroke = 6, color = "var(--sl-lime)", label, sub, title }: {
  value: number; size?: number; stroke?: number; color?: string; label?: React.ReactNode; sub?: string; title?: string;
}) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, v = Math.max(0, Math.min(100, value));
  return (
    <span className="st-ring" style={{ width: size, height: size }} role="img" aria-label={title ?? `${Math.round(v)}%`}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--sl-line)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={`${(v / 100) * c} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      {(label != null || sub) && <span className="st-ring-in"><b>{label ?? `${Math.round(v)}`}</b>{sub && <small>{sub}</small>}</span>}
    </span>
  );
}

/** Stage bar: one segment per stage; done segments lit, the current one glowing. */
export function StageBlade({ stage, labels = false, closedLost = false }: { stage: string;
  /** true: every stage name under its segment (wide spots). "current": only the current stage's name (narrow spots). */
  labels?: boolean | "current"; closedLost?: boolean }) {
  const cur = STAGES.indexOf(stage as (typeof STAGES)[number]);
  return (
    <div className="st-blade-wrap">
      <div className="st-blade" role="img" aria-label={`Stage: ${stage}${closedLost ? " (Lost)" : ""}`}>
        {STAGES.map((s, i) => <span key={s} className={i < cur ? "done" : i === cur ? "cur" : ""} style={{ "--c": stageColor(stage) } as React.CSSProperties} />)}
      </div>
      {labels === true && <div className="st-blade-l" aria-hidden>{STAGES.map((s) => <span key={s} className={s === stage ? "on" : ""}>{stageShort(s)}</span>)}</div>}
      {labels === "current" && cur >= 0 && <div className="st-blade-c" aria-hidden>{stage} · Step {cur + 1} Of {STAGES.length}</div>}
    </div>
  );
}

/** Two-letter badge (a company or person without a logo). */
export function Mono({ text, color = "var(--sl-yellow)", size = 44, round = false }: { text: string; color?: string; size?: number; round?: boolean }) {
  return <span className={`st-mono ${round ? "round" : ""}`} style={{ "--c": color, width: size, height: size, fontSize: Math.round(size * 0.34) } as React.CSSProperties} aria-hidden>{text}</span>;
}
export const monoOf = (name: string) => name.split(/[\s&·-]+/).filter((w) => /^[A-Za-z0-9]/.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";

/** Small area chart from a list of numbers (oldest first). */
export function Spark({ points, color = "var(--sl-lime)", height = 44 }: { points: number[]; color?: string; height?: number }) {
  if (points.length < 2) return null;
  const max = Math.max(1, ...points), W = 200, H = height;
  const xy = points.map((p, i) => [(i / (points.length - 1)) * W, H - 4 - (p / max) * (H - 8)] as const);
  const line = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  return (
    <svg className="st-spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" width="100%" height={H} aria-hidden>
      <path d={`${line} L${W} ${H} L0 ${H}Z`} fill={color} opacity=".14" />
      <path d={line} fill="none" stroke={color} strokeWidth="2.4" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Card heading with the glowing dot (Glow Rail header for Studio cards). */
export function StudioHead({ title, color = "var(--sl-yellow)", children }: { title: string; color?: string; children?: React.ReactNode }) {
  return <div className="st-head"><span className="st-dot" style={{ "--c": color } as React.CSSProperties} /><h2>{title}</h2>{children}</div>;
}

/** "How It All Connects": the record in the middle, its groups around it. Each group links to its full list. */
export function ConnectsHub({ center, groups }: { center: React.ReactNode; groups: { label: string; n: number; items: string[]; href: string }[] }) {
  return (
    <div className="hub">
      {groups.map((g) => (
        <Link key={g.label} href={g.href} scroll={false}>
          <span className="h"><span className="st-eb">{g.label}</span><b>{g.n}</b></span>
          <span className="its">{g.items.length ? g.items.slice(0, 3).map((i, k) => <span key={k} title={i}>{i}</span>) : <span>None Yet</span>}</span>
        </Link>
      ))}
      <span className="core" aria-hidden>{center}</span>
    </div>
  );
}

export type StoryItem = { at: string; what: string; color?: string };
/** "Story So Far": newest first, one line each. */
export function Story({ items, limit = 7 }: { items: StoryItem[]; limit?: number }) {
  const list = [...items].filter((i) => i.at).sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
  if (!list.length) return <p className="note" style={{ margin: 0 }}>Nothing yet.</p>;
  return (
    <div className="story">
      {list.map((s, i) => <div key={i} style={s.color ? { "--c": s.color } as React.CSSProperties : undefined}><span>{s.what}</span>
        <small>{new Date(s.at.length === 10 ? `${s.at}T12:00:00` : s.at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</small></div>)}
    </div>
  );
}
