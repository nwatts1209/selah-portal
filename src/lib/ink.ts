/** Apple Pencil strokes, stored in a 0–1000 box so a drawing looks the same at any size. */
export type InkStroke = { /** pen width in box units */ w: number; /** "pen" | "hi" (highlighter) | "lasso" (Research Bench loop) */ t?: "pen" | "hi" | "lasso"; /** [x, y, pressure 0–1] */ p: [number, number, number][] };
export type InkNote = {
  id: string; kind: "Note" | "Task"; body: string; strokes: InkStroke[];
  company_id: string | null; contact_id: string | null; engagement_id: string | null;
  due_date: string | null; amount: number | null; task_id: string | null; created_at: string;
};

/** A smooth SVG path through a stroke's points (midpoint quadratic curves). */
export function strokePath(s: InkStroke): string {
  const p = s.p;
  if (!p.length) return "";
  if (p.length === 1) return `M${p[0][0]} ${p[0][1]}l0.1 0`;
  let d = `M${p[0][0]} ${p[0][1]}`;
  for (let i = 1; i < p.length - 1; i++) {
    const mx = (p[i][0] + p[i + 1][0]) / 2, my = (p[i][1] + p[i + 1][1]) / 2;
    d += `Q${p[i][0]} ${p[i][1]} ${Math.round(mx * 10) / 10} ${Math.round(my * 10) / 10}`;
  }
  const last = p[p.length - 1];
  return d + `L${last[0]} ${last[1]}`;
}

/** Average pressure → width, so a light touch draws thinner. */
export const strokeWidth = (s: InkStroke) => {
  const avg = s.p.length ? s.p.reduce((a, q) => a + (q[2] || 0.5), 0) / s.p.length : 0.5;
  return Math.max(1, s.w * (0.55 + avg * 0.9));
};
