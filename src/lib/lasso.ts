/** Research Bench lasso: which words on a bill sit inside a loop drawn with the Pencil. All points in the same 0–1000-wide box. */
export type Pt = [number, number];
export type TextItem = { str: string; x: number; y: number; w: number; h: number }; // x,y = top-left

/** Ray-casting point-in-polygon. */
export function inside(pt: Pt, poly: Pt[]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi || 1e-9) + xi) hit = !hit;
  }
  return hit;
}

/** One line of words inside a loop, with where it sits (0–1000 box) so the page can mark it. */
export type LassoLine = { text: string; x: number; y: number; w: number; h: number };

/** The words inside the loop, grouped into lines (top to bottom), each with its position. */
export function lassoLines(poly: Pt[], items: TextItem[]): LassoLine[] {
  if (poly.length < 3) return [];
  const got = items.filter((t) => t.str.trim() && inside([t.x + t.w / 2, t.y + t.h / 2], poly)).sort((a, b) => a.y - b.y || a.x - b.x);
  const lines: TextItem[][] = [];
  for (const t of got) {
    const line = lines.find((l) => Math.abs(l[0].y - t.y) < Math.max(4, t.h * 0.6));
    if (line) line.push(t); else lines.push([t]);
  }
  return lines.map((l) => {
    l.sort((a, b) => a.x - b.x);
    const x = Math.min(...l.map((t) => t.x)), x1 = Math.max(...l.map((t) => t.x + t.w));
    const y = Math.min(...l.map((t) => t.y)), y1 = Math.max(...l.map((t) => t.y + t.h));
    return { text: l.map((t) => t.str.trim()).join("  "), x, y, w: x1 - x, h: y1 - y };
  });
}

/** The words whose centers fall inside the loop, joined into lines (top to bottom, left to right). */
export function lassoText(poly: Pt[], items: TextItem[]): string {
  if (poly.length < 3) return "";
  const got = items.filter((t) => t.str.trim() && inside([t.x + t.w / 2, t.y + t.h / 2], poly)).sort((a, b) => a.y - b.y || a.x - b.x);
  const lines: TextItem[][] = [];
  for (const t of got) {
    const line = lines.find((l) => Math.abs(l[0].y - t.y) < Math.max(4, t.h * 0.6));
    if (line) line.push(t); else lines.push([t]);
  }
  return lines.map((l) => l.sort((a, b) => a.x - b.x).map((t) => t.str.trim()).join(" ")).join("\n").trim();
}

/**
 * The last money amount in some text (bills put the price at the end of a line).
 * Reads "$1,640.00", "$95" and plain "15.00" (many phone bills print no "$"). A plain number needs cents,
 * so percents, dates, counts and phone numbers are not mistaken for money.
 */
export function lastAmount(text: string): number | null {
  const re = /\$\s?(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?|(?<![\d.,/$-])(\d{1,3}(?:,\d{3})+|\d+)(\.\d{2})(?!\.?\d|%)/g;
  const m = [...text.matchAll(re)];
  if (!m.length) return null;
  const last = m[m.length - 1];
  const whole = last[1] ?? last[3], cents = last[1] ? last[2] : last[4];
  return Number(whole.replace(/,/g, "") + (cents ?? ""));
}
