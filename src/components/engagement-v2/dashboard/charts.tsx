"use client";
/**
 * Small, dependency-free SVG charts for the Engagement Dashboard. Each chart measures the box it sits in and draws at
 * that real pixel width, so labels stay a readable size at every tile size (nothing is scaled down to a smudge).
 * Text inside circles (ring centers, the orbit sun) is sized to fit by `fitCircleText`. Colors are theme tokens only.
 * Motion (count-up, growing bars, drawing lines, filling rings, orbiting planets) is skipped when reduced motion is on.
 */
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { fitCircleText, fmtValue, PALETTE, type Fmt, type OrbitPlanet, type Point } from "@/lib/engagement-v2/dashboardData";

/* ---------------------------------------------------------------- hooks */

export function useReducedMotion() {
  const [rm, setRm] = useState(false);
  useEffect(() => {
    const mq = matchMedia("(prefers-reduced-motion: reduce)"); setRm(mq.matches);
    const on = () => setRm(mq.matches); mq.addEventListener("change", on); return () => mq.removeEventListener("change", on);
  }, []);
  return rm;
}
/** Width of an element, kept up to date (tiles resize, panes drag, windows change). */
export function useWidth<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T>(null); const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    setW(Math.floor(el.getBoundingClientRect().width));
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width))); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}
const cleanId = (s: string) => s.replace(/[^a-zA-Z0-9_-]/g, "");
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, Math.max(1, n - 1))}…` : s);

/** Counts up from 0 to the value on first show (≈0.9s, eased). Shows the final value straight away with reduced motion. */
export function CountUp({ value, fmt = "num", compact }: { value: number; fmt?: Fmt; compact?: boolean }) {
  const [v, setV] = useState(value);
  const shown = useRef(false);
  useLayoutEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !Number.isFinite(value)) { setV(value); return; }
    const from = shown.current ? v : 0; shown.current = true;
    if (from === value) return;
    let raf = 0; const t0 = performance.now(), dur = 900;
    const step = (t: number) => { const k = Math.min(1, (t - t0) / dur); const e = 1 - Math.pow(1 - k, 3); setV(from + (value - from) * e); if (k < 1) raf = requestAnimationFrame(step); };
    setV(from); raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  const shownV = fmt === "money" && Math.abs(value) >= 100 ? Math.round(v) : fmt === "num" && Number.isInteger(value) ? Math.round(v) : v;
  return <span className="edb-num">{fmtValue(shownV, fmt, compact)}</span>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="edb-empty"><span className="edb-empty-ico" aria-hidden="true">◌</span><span>{children}</span></div>;
}

/* ---------------------------------------------------------------- sparkline */

export function Spark({ values, color = "var(--sl-yellow)" }: { values: number[]; color?: string }) {
  if (values.length < 2 || values.every((v) => v === values[0])) return null;
  const w = 90, h = 28, mx = Math.max(...values), mn = Math.min(...values);
  const d = values.map((v, i) => `${i ? "L" : "M"}${((i / (values.length - 1)) * w).toFixed(1)} ${(h - 3 - ((v - mn) / (mx - mn || 1)) * (h - 6)).toFixed(1)}`).join(" ");
  return <svg className="edb-spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true"><path className="edb-draw" pathLength={1} d={d} style={{ stroke: color, filter: `drop-shadow(0 0 3px ${color})` }} /></svg>;
}

/* ---------------------------------------------------------------- bars */

export type Series = { name: string; color: string };
/**
 * Column chart. One value per point, or several (`parts` + `series`) drawn side by side or stacked.
 * Labels shorten to fit their column; when columns get very thin, every other label is skipped.
 */
export function BarChart({ points, fmt, color = "var(--sl-yellow)", series, stacked, goal, showValues = true, label }: {
  points: (Point & { parts?: Record<string, number> })[]; fmt: Fmt; color?: string; series?: Series[]; stacked?: boolean; goal?: number | null; showValues?: boolean; label: string;
}) {
  const [ref, W] = useWidth(); const gid = cleanId(useId());
  const H = clamp(Math.round(W * 0.42), 140, 210), padB = 20, padT = 18, ch = H - padB - padT;
  const multi = !!series?.length;
  const tot = (p: (typeof points)[number]) => (multi ? series!.reduce((a, s) => a + (p.parts?.[s.name] ?? 0), 0) : p.value);
  const mx = Math.max(1e-9, ...points.map((p) => (multi && !stacked ? Math.max(...series!.map((s) => p.parts?.[s.name] ?? 0)) : stacked ? tot(p) : p.value)), goal ?? 0) * 1.08;
  const n = Math.max(1, points.length), bw = (W - 8) / n;
  const chars = Math.floor((bw - 4) / 6.6), every = chars < 3 ? Math.ceil(3 / Math.max(1, chars)) : 1;
  const y = (v: number) => padT + ch - (v / mx) * ch;
  return (
    <div ref={ref} className="edb-chart" style={{ minHeight: H }}>
      {W > 0 && <svg className="edb-svg" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        <defs>{[color, ...(series ?? []).map((s) => s.color), ...points.map((p) => p.color ?? color)].map((c, i) => (
          <linearGradient key={i} id={`${gid}g${i}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" style={{ stopColor: c }} /><stop offset="1" style={{ stopColor: c, stopOpacity: 0.45 }} /></linearGradient>))}</defs>
        {[0.5, 1].map((f) => <line key={f} x1="0" x2={W} y1={y(mx * f / 1.08)} y2={y(mx * f / 1.08)} className="edb-grid" />)}
        <line x1="0" x2={W} y1={padT + ch} y2={padT + ch} className="edb-axis" />
        {points.map((p, i) => {
          const x0 = 4 + i * bw; const S = series?.length ?? 0; const gi = (j?: number) => `url(#${gid}g${j == null ? 0 : 1 + j})`;
          let bars: React.ReactNode; let topY = y(tot(p));
          if (multi && stacked) {
            const inner = Math.min(bw * 0.58, 56); let acc = 0;
            bars = series!.map((s) => { const v = p.parts?.[s.name] ?? 0; if (!v) return null; const y1 = y(acc + v), y0 = y(acc); acc += v;
              return <rect key={s.name} className="edb-gy" style={{ "--d": i, fill: s.color } as React.CSSProperties} x={x0 + (bw - inner) / 2} y={y1} width={inner} height={Math.max(1, y0 - y1)} rx={3} />; });
          } else if (multi) {
            const k = series!.length, inner = Math.min((bw * 0.7) / k, 36), gap = 3, wAll = inner * k + gap * (k - 1);
            topY = Math.min(...series!.map((s) => y(p.parts?.[s.name] ?? 0)));
            bars = series!.map((s, j) => { const v = p.parts?.[s.name] ?? 0; const bh = Math.max(v ? 2 : 0, (v / mx) * ch);
              return <rect key={s.name} className="edb-gy" style={{ "--d": i, fill: gi(j) } as React.CSSProperties} x={x0 + (bw - wAll) / 2 + j * (inner + gap)} y={padT + ch - bh} width={inner} height={bh} rx={4} />; });
          } else {
            const inner = Math.min(bw * 0.58, 56), bh = Math.max(p.value ? 2 : 0, (p.value / mx) * ch);
            bars = <rect className="edb-gy edb-glowbar" style={{ "--d": i, fill: p.color ? `url(#${gid}g${1 + S + i})` : gi(), "--c": p.color ?? color } as React.CSSProperties}
              x={x0 + (bw - inner) / 2} y={padT + ch - bh} width={inner} height={bh} rx={5} />;
          }
          const tip = `${p.label}: ${multi ? series!.map((s) => `${s.name} ${fmtValue(p.parts?.[s.name] ?? 0, fmt)}`).join(" · ") : fmtValue(p.value, fmt)}`;
          const vtxt = fmtValue(multi && !stacked ? Math.max(...series!.map((s) => p.parts?.[s.name] ?? 0)) : tot(p), fmt, true);
          return (
            <g key={p.key ?? p.label}><title>{tip}</title>
              <rect x={x0} y={0} width={bw} height={H} fill="transparent" />
              {bars}
              {showValues && bw >= vtxt.length * 6.4 + 2 && tot(p) > 0 && <text className="edb-vl edb-fade" x={x0 + bw / 2} y={Math.max(11, topY - 5)} textAnchor="middle">{vtxt}</text>}
              {i % every === 0 && <text className="edb-lbl" x={x0 + bw / 2} y={H - 5} textAnchor="middle">{cut(p.label, Math.max(2, chars * every))}</text>}
            </g>);
        })}
        {goal ? <GoalLine W={W} y={y(goal)} text={`Goal ${fmtValue(goal, fmt, true)}`} /> : null}
      </svg>}
    </div>
  );
}
function GoalLine({ W, y, text }: { W: number; y: number; text: string }) {
  return <g className="edb-goal"><line x1="0" x2={W} y1={y} y2={y} /><text x={W - 4} y={Math.max(11, y - 5)} textAnchor="end">{text}</text></g>;
}

/* ---------------------------------------------------------------- lines */

/** Smooth line (or area). Points after `splitAt` are drawn dashed (projected). Several series via `parts` + `series`. */
export function LineChart({ points, fmt, color = "var(--sl-yellow)", area = true, splitAt, goal, series, label }: {
  points: (Point & { parts?: Record<string, number> })[]; fmt: Fmt; color?: string; area?: boolean; splitAt?: number; goal?: number | null; series?: Series[]; label: string;
}) {
  const [ref, W] = useWidth(); const gid = cleanId(useId());
  const H = clamp(Math.round(W * 0.36), 140, 220), padB = 20, padT = 16, ch = H - padB - padT;
  const lines = series?.length ? series.map((s) => ({ ...s, vals: points.map((p) => p.parts?.[s.name] ?? 0) })) : [{ name: "", color, vals: points.map((p) => p.value) }];
  const mx = Math.max(1e-9, ...lines.flatMap((l) => l.vals), goal ?? 0) * 1.1;
  const n = points.length; const X = (i: number) => (n < 2 ? W / 2 : 12 + (i * (W - 24)) / (n - 1)); const Y = (v: number) => padT + ch - (v / mx) * ch;
  const path = (pts: [number, number][]) => pts.map((p, i) => { if (!i) return `M${p[0].toFixed(1)} ${p[1].toFixed(1)}`; const q = pts[i - 1], cx = (q[0] + p[0]) / 2; return `C${cx.toFixed(1)} ${q[1].toFixed(1)} ${cx.toFixed(1)} ${p[1].toFixed(1)} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`; }).join(" ");
  const split = splitAt != null && splitAt >= 0 ? Math.min(splitAt, n - 1) : n - 1;
  const maxLabels = Math.max(2, Math.floor(W / 46)), every = Math.ceil(n / maxLabels);
  return (
    <div ref={ref} className="edb-chart" style={{ minHeight: H }}>
      {W > 0 && <svg className="edb-svg" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        <defs>{lines.map((l, k) => <linearGradient key={k} id={`${gid}a${k}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" style={{ stopColor: l.color, stopOpacity: 0.32 }} /><stop offset="1" style={{ stopColor: l.color, stopOpacity: 0 }} /></linearGradient>)}</defs>
        {[0.25, 0.5, 0.75].map((f) => <line key={f} x1="0" x2={W} y1={padT + ch - f * ch} y2={padT + ch - f * ch} className="edb-grid" />)}
        {lines.map((l, k) => {
          const pts = l.vals.map((v, i) => [X(i), Y(v)] as [number, number]); const solid = pts.slice(0, split + 1), dash = pts.slice(split);
          return (
            <g key={k}>
              {area && solid.length > 1 && <path className="edb-fade" d={`${path(solid)} L${solid[solid.length - 1][0]} ${padT + ch} L${solid[0][0]} ${padT + ch}Z`} style={{ fill: `url(#${gid}a${k})` }} />}
              {solid.length > 1 && <path className="edb-draw edb-line" pathLength={1} d={path(solid)} style={{ stroke: l.color, filter: `drop-shadow(0 0 4px ${l.color})` }} />}
              {dash.length > 1 && <path className="edb-fade edb-line edb-dash" d={path(dash)} style={{ stroke: l.color }} />}
              {pts.map((p, i) => <g key={i} className="edb-fade"><title>{`${points[i].label}${l.name ? ` · ${l.name}` : ""}: ${fmtValue(l.vals[i], fmt)}${i > split ? " (Projected)" : ""}`}</title>
                <circle cx={p[0]} cy={p[1]} r={i === split && split < n - 1 ? 5 : 3.5} style={{ fill: i > split ? "var(--sl-panel)" : l.color, stroke: l.color }} strokeWidth={2} /></g>)}
            </g>);
        })}
        {points.map((p, i) => (i % every === 0 || i === n - 1) && (i === n - 1 || n - 1 - i >= every) ? <text key={i} className="edb-lbl" x={clamp(X(i), 14, W - 14)} y={H - 5} textAnchor="middle">{cut(p.label, 6)}</text> : null)}
        {goal ? <GoalLine W={W} y={Y(goal)} text={`Goal ${fmtValue(goal, fmt, true)}`} /> : null}
      </svg>}
    </div>
  );
}

/* ---------------------------------------------------------------- donut + rings */

/** Text block centered in a circle, shrunk to fit inside it. */
function CircleText({ cx, cy, r, lines }: { cx: number; cy: number; r: number; lines: { text: string; size: number; mono?: boolean; cls: string }[] }) {
  const { sizes, offsets } = fitCircleText(lines, r);
  return <>{lines.map((l, i) => <text key={i} className={l.cls} x={cx} y={cy + offsets[i]} textAnchor="middle" style={{ fontSize: `${sizes[i]}px` }}>{l.text}</text>)}</>;
}

export function Donut({ points, fmt, center = "Total", label }: { points: Point[]; fmt: Fmt; center?: string; label: string }) {
  const total = points.reduce((a, p) => a + p.value, 0) || 1; const r = 44, C = 2 * Math.PI * r; let acc = 0;
  return (
    <div className="edb-ringwrap">
      <svg className="edb-donut" viewBox="0 0 120 120" role="img" aria-label={label}>
        <circle cx="60" cy="60" r={r} className="edb-track" strokeWidth="14" />
        {points.map((p, i) => { const len = (p.value / total) * C; const c = p.color ?? PALETTE[i % PALETTE.length];
          const el = <circle key={p.label} className="edb-ring" cx="60" cy="60" r={r} fill="none" strokeWidth="14" strokeDasharray={`${Math.max(0, len - (points.length > 1 ? 2 : 0))} ${C}`}
            strokeDashoffset={-acc} transform="rotate(-90 60 60)" style={{ stroke: c, "--full": C } as React.CSSProperties}><title>{`${p.label}: ${fmtValue(p.value, fmt)}`}</title></circle>;
          acc += len; return el; })}
        <CircleText cx={60} cy={60} r={r - 9} lines={[{ text: fmtValue(total, fmt, true), size: 17, cls: "edb-ctr" }, { text: center.toUpperCase(), size: 8.5, mono: true, cls: "edb-ctr-sub" }]} />
      </svg>
      <div className="edb-kvs">{points.map((p, i) => (
        <div key={p.label} title={`${p.label}: ${fmtValue(p.value, fmt)}`}><span className="edb-kl"><i className="edb-sw" style={{ background: p.color ?? PALETTE[i % PALETTE.length] }} /><span className="ell" title={p.label}>{p.label}</span></span><b>{fmtValue(p.value, fmt)}</b></div>))}
      </div>
    </div>
  );
}

export function Ring({ pct, sub, color = "var(--sl-yellow)", label }: { pct: number; sub?: string; color?: string; label: string }) {
  const r = 46, C = 2 * Math.PI * r, p = clamp(Number.isFinite(pct) ? pct : 0, 0, 1); const gid = cleanId(useId());
  return (
    <svg className="edb-ringsvg" viewBox="0 0 120 120" role="img" aria-label={`${label} ${Math.round(pct * 100)}%`}>
      <defs><linearGradient id={gid} x1="0" y1="0" x2="1" y2="1"><stop offset="0" style={{ stopColor: color }} /><stop offset="1" style={{ stopColor: "var(--sl-champagne)" }} /></linearGradient></defs>
      <circle cx="60" cy="60" r={r} className="edb-track" strokeWidth="11" />
      <circle className="edb-ring edb-ringglow" cx="60" cy="60" r={r} fill="none" strokeWidth="11" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - p)}
        transform="rotate(-90 60 60)" style={{ stroke: `url(#${gid})`, "--full": C } as React.CSSProperties} />
      <CircleText cx={60} cy={60} r={r - 7} lines={[{ text: `${Math.round(pct * 100)}%`, size: 22, cls: "edb-ctr" }, ...(sub ? [{ text: sub.toUpperCase(), size: 8.5, mono: true, cls: "edb-ctr-sub" }] : [])]} />
    </svg>
  );
}

export function GoalTracker({ value, goal, fmt, nowLabel = "So Far", label }: { value: number; goal: number; fmt: Fmt; nowLabel?: string; label: string }) {
  const p = goal > 0 ? value / goal : 0;
  return (
    <div className="edb-ringwrap">
      <Ring pct={p} sub="Of Goal" label={label} />
      <div className="edb-kvs">
        <div><span>{nowLabel}</span><b>{fmtValue(value, fmt)}</b></div>
        <div><span>Goal</span><b>{fmtValue(goal, fmt)}</b></div>
        <div><span>To Go</span><b>{fmtValue(Math.max(0, goal - value), fmt)}</b></div>
        <span className="edb-track-bar" title={`${Math.round(p * 100)}% of goal`}><i style={{ width: `${clamp(p, 0, 1) * 100}%` }} /></span>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- funnel, ranked, number, table */

export function Funnel({ points, fmt }: { points: Point[]; fmt: Fmt }) {
  const mx = Math.max(1e-9, ...points.map((p) => p.value)); const cs = ["var(--sl-yellow)", "var(--sl-champagne)", "var(--sl-lime)", "var(--sl-blue-soft)", "var(--sl-violet)"];
  return (
    <div className="edb-funnel">{points.map((p, i) => (
      <div key={p.label} style={{ display: "contents" }}>
        <div className="edb-fs"><span className="ell" title={p.label}>{p.label}</span>
          <div className="edb-fb-track"><div className="edb-fb" style={{ "--w": `${Math.max(42, (p.value / mx) * 100)}%`, "--c": p.color ?? cs[i % cs.length], "--d": i } as React.CSSProperties}
            title={`${p.label}: ${fmtValue(p.value, fmt)}`}><span className="ell" title={fmtValue(p.value, fmt)}>{fmtValue(p.value, fmt)}</span></div></div></div>
        {i < points.length - 1 && <div className="edb-fconv">↓ {points[i].value ? Math.round((points[i + 1].value / points[i].value) * 100) : 0}%</div>}
      </div>))}
    </div>
  );
}

export function Ranked({ points, fmt, color }: { points: Point[]; fmt: Fmt; color?: string }) {
  const mx = Math.max(1e-9, ...points.map((p) => Math.abs(p.value)));
  return (
    <div className="edb-rank">{points.map((p, i) => (
      <div key={p.key ?? p.label} title={`${p.label}: ${fmtValue(p.value, fmt)}`}>
        <span className="ell" title={p.label}>{p.label}</span><b>{fmtValue(p.value, fmt)}</b>
        <span className="edb-track-bar"><i style={{ width: `${(Math.abs(p.value) / mx) * 100}%`, background: color ?? p.color ?? undefined, animationDelay: `${i * 80}ms` }} /></span>
      </div>))}
    </div>
  );
}

export function NumberChart({ value, fmt, color = "var(--sl-yellow-ink)", sub }: { value: number; fmt: Fmt; color?: string; sub?: string }) {
  return <div className="edb-bignum-wrap"><div className="edb-bignum" style={{ "--c": color } as React.CSSProperties}><CountUp value={value} fmt={fmt} /></div>{sub && <div className="note ell" title={sub}>{sub}</div>}</div>;
}

type TRow = { id: string; label: string; value: number; parts?: Record<string, number> };
export function TableChart({ tableKey, points, fmt, groupLabel, valueLabel, series }: { tableKey: string; points: (Point & { parts?: Record<string, number> })[]; fmt: Fmt; groupLabel: string; valueLabel: string; series?: string[] }) {
  const rows: TRow[] = points.map((p, i) => ({ id: `${i}`, label: p.label, value: p.value, parts: p.parts }));
  const cols: Column<TRow>[] = [
    { key: "label", label: groupLabel, width: 2, text: (r) => r.label },
    ...(series ?? []).map((s) => ({ key: `s:${s}`, label: s, numeric: true, width: 1, sortValue: (r: TRow) => r.parts?.[s] ?? 0, text: (r: TRow) => fmtValue(r.parts?.[s] ?? 0, fmt) })),
    { key: "value", label: valueLabel, numeric: true, width: 1, sortValue: (r) => r.value, text: (r) => fmtValue(r.value, fmt) },
  ];
  return <div className="edb-table"><DataTable tableKey={tableKey} columns={cols} rows={rows} /></div>;
}

/* ---------------------------------------------------------------- Savings Orbit */

/**
 * Every finding is a planet. Inner ring: verified on a real bill. Middle: approved. Outer: found. The sun shows the
 * verified total. Planets drift slowly (paused off screen and with reduced motion); hover a planet for its details.
 */
export function Orbit({ planets, verified, label }: { planets: OrbitPlanet[]; verified: number; label: string }) {
  const [ref, W] = useWidth(); const rm = useReducedMotion(); const svg = useRef<SVGSVGElement>(null);
  const H = clamp(Math.round(W * 0.5), 210, 320), cx = W / 2, cy = H / 2 + 6;
  const rx = [0.19, 0.32, 0.45].map((f) => Math.min(W * f, W / 2 - 14)), ry = [0.16, 0.28, 0.4].map((f) => Math.min(H * f, H / 2 - 18));
  const sunR = clamp(Math.min(rx[0], ry[0]) * 0.72, 22, 44);
  const cats = useMemo(() => [...new Set(planets.map((p) => p.category))], [planets]);
  const colorOf = (c: string) => PALETTE[cats.indexOf(c) % PALETTE.length];
  const placed = useMemo(() => planets.map((p) => { const same = planets.filter((x) => x.ring === p.ring); const k = same.indexOf(p);
    return { ...p, a0: (k / same.length) * Math.PI * 2 + p.ring * 0.7, sp: 0.00011 / (p.ring + 1), r: clamp(4 + Math.sqrt(Math.max(0, p.value)) / 11, 4, 12) * (W < 420 ? 0.8 : 1) }; }), [planets, W]);
  useEffect(() => {
    const el = svg.current; if (!el || !W) return;
    let raf = 0, visible = true; const t0 = performance.now();
    const place = (t: number) => el.querySelectorAll<SVGGElement>("g.planet").forEach((g) => {
      const L = Number(g.dataset.l), a = Number(g.dataset.a) + (rm ? 0 : (t - t0) * Number(g.dataset.sp));
      g.setAttribute("transform", `translate(${(cx + Math.cos(a) * rx[L]).toFixed(1)} ${(cy + Math.sin(a) * ry[L]).toFixed(1)})`);
    });
    const loop = (t: number) => { place(t); if (visible && !rm) raf = requestAnimationFrame(loop); };
    place(t0);
    const io = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver(([e]) => { visible = e.isIntersecting; cancelAnimationFrame(raf); if (visible && !rm) raf = requestAnimationFrame(loop); }) : null;
    io?.observe(el); if (!rm) raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); io?.disconnect(); };
  }, [W, H, rm, placed]); // eslint-disable-line react-hooks/exhaustive-deps
  const rings: [string, string][] = [["Verified", "var(--sl-lime)"], ["Approved", "var(--sl-yellow)"], ["Found", "var(--sl-blue-soft)"]];
  return (
    <div className="edb-orbit">
      <div ref={ref} className="edb-chart" style={{ minHeight: H }}>
        {W > 0 && <svg ref={svg} className="edb-svg" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
          <defs><radialGradient id="edb-sun"><stop offset="0" style={{ stopColor: "var(--sl-champagne)" }} /><stop offset=".55" style={{ stopColor: "var(--sl-yellow)" }} /><stop offset="1" style={{ stopColor: "var(--sl-yellow)", stopOpacity: 0 }} /></radialGradient></defs>
          {rings.map(([n, c], i) => <g key={n}><ellipse cx={cx} cy={cy} rx={rx[i]} ry={ry[i]} className="edb-orbit-ring" style={{ stroke: c }} />
            <text className="edb-orbit-lbl" x={cx} y={cy - ry[i] - 5} textAnchor="middle" style={{ fill: c }}>{n.toUpperCase()}</text></g>)}
          <circle className="edb-sunglow" cx={cx} cy={cy} r={sunR * 1.55} style={{ fill: "url(#edb-sun)" }} />
          <circle className="edb-sun" cx={cx} cy={cy} r={sunR} />
          <CircleText cx={cx} cy={cy} r={sunR} lines={[{ text: fmtValue(verified, "money", verified >= 1e6), size: 15, cls: "edb-sun-v" }, { text: "VERIFIED", size: 7.5, mono: true, cls: "edb-sun-l" }]} />
          {placed.map((p) => (
            <g key={p.id} className="planet" data-l={p.ring} data-a={p.a0} data-sp={p.sp} transform={`translate(${(cx + Math.cos(p.a0) * rx[p.ring]).toFixed(1)} ${(cy + Math.sin(p.a0) * ry[p.ring]).toFixed(1)})`}>
              <title>{`${p.title} · ${fmtValue(p.value, "money")}/Yr · ${p.sub}`}</title>
              <circle r={p.r} style={{ fill: colorOf(p.category), filter: `drop-shadow(0 0 5px ${colorOf(p.category)})` }} />
            </g>))}
        </svg>}
      </div>
      {cats.length > 0 && <div className="edb-legend">{cats.map((c) => <span key={c} title={c}><i style={{ background: colorOf(c) }} />{c}</span>)}</div>}
    </div>
  );
}

/* ---------------------------------------------------------------- tiny chart-type icons (Tile Library, Show As) */

export function ChartIcon({ kind }: { kind: string }) {
  const g = "var(--sl-yellow)";
  const body: Record<string, React.ReactNode> = {
    number: <text x="17" y="17" textAnchor="middle" style={{ font: "700 15px var(--sl-font)", fill: g }}>42</text>,
    bar: <><rect x="4" y="10" width="6" height="11" rx="1.5" style={{ fill: g }} /><rect x="14" y="4" width="6" height="17" rx="1.5" style={{ fill: g }} /><rect x="24" y="13" width="6" height="8" rx="1.5" style={{ fill: g }} /></>,
    line: <path d="M2 18 C10 6 16 16 22 8 S30 4 32 4" fill="none" style={{ stroke: g }} strokeWidth="2.4" />,
    area: <><path d="M2 18 C10 6 16 16 22 8 S30 4 32 4 V21 H2Z" style={{ fill: g, opacity: 0.45 }} /><path d="M2 18 C10 6 16 16 22 8 S30 4 32 4" fill="none" style={{ stroke: g }} strokeWidth="2" /></>,
    donut: <><circle cx="17" cy="11" r="8" fill="none" style={{ stroke: "var(--sl-blue-soft)" }} strokeWidth="4" /><circle cx="17" cy="11" r="8" fill="none" style={{ stroke: g }} strokeWidth="4" strokeDasharray="30 60" transform="rotate(-90 17 11)" /></>,
    ring: <><circle cx="17" cy="11" r="8" fill="none" className="edb-track" strokeWidth="3.5" /><circle cx="17" cy="11" r="8" fill="none" style={{ stroke: g }} strokeWidth="3.5" strokeDasharray="36 60" strokeLinecap="round" transform="rotate(-90 17 11)" /></>,
    funnel: <><rect x="2" y="2" width="30" height="5" rx="2" style={{ fill: g }} /><rect x="7" y="9" width="20" height="5" rx="2" style={{ fill: "var(--sl-champagne)" }} /><rect x="12" y="16" width="10" height="5" rx="2" style={{ fill: "var(--sl-lime)" }} /></>,
    table: <><rect x="2" y="2" width="30" height="5" rx="1.5" style={{ fill: g, opacity: 0.6 }} /><rect x="2" y="9" width="30" height="3" style={{ fill: "var(--sl-line-strong)" }} /><rect x="2" y="14" width="30" height="3" style={{ fill: "var(--sl-line-strong)" }} /><rect x="2" y="19" width="30" height="2" style={{ fill: "var(--sl-line-strong)" }} /></>,
    goal: <><rect x="2" y="8" width="30" height="6" rx="3" className="edb-trackfill" /><rect x="2" y="8" width="20" height="6" rx="3" style={{ fill: g }} /><line x1="27" x2="27" y1="4" y2="18" style={{ stroke: "var(--sl-yellow-ink)" }} strokeDasharray="2 2" /></>,
    ranked: <><rect x="2" y="3" width="28" height="3" rx="1.5" style={{ fill: g }} /><rect x="2" y="9.5" width="20" height="3" rx="1.5" style={{ fill: g, opacity: 0.8 }} /><rect x="2" y="16" width="12" height="3" rx="1.5" style={{ fill: g, opacity: 0.6 }} /></>,
  };
  return <svg className="edb-cic" viewBox="0 0 34 22" aria-hidden="true">{body[kind] ?? body.bar}</svg>;
}
