/**
 * Row / column grouping for Rearrange Tiles (DESIGN.md §7): "Paste To This Row" and "Paste To This Column" find the
 * tiles that line up with one tile on screen. Works from the rendered boxes, so it follows whatever the grid did.
 */
export type TileBox = { id: string; top: number; left: number; right: number; bottom: number };

/** How close (px) two edges must be to count as lined up. */
export const LINE_TOL = 6;

/**
 * Tiles in the same row as `id`: their tops line up with its top (within `tol`), or, for tiles of mixed heights,
 * they overlap it vertically by more than half of the shorter tile. Returned in reading order (left to right).
 */
export function sameRow(boxes: TileBox[], id: string, tol = LINE_TOL): string[] {
  const me = boxes.find((b) => b.id === id); if (!me) return [];
  return boxes.filter((b) => {
    if (b.id === id) return true;
    if (Math.abs(b.top - me.top) <= tol) return true;
    const overlap = Math.min(b.bottom, me.bottom) - Math.max(b.top, me.top);
    const shorter = Math.min(b.bottom - b.top, me.bottom - me.top);
    return shorter > 0 && overlap > shorter / 2;
  }).sort((a, b) => a.left - b.left).map((b) => b.id);
}

/** Tiles in the same column as `id`: their left edges line up with its left edge (within `tol`). Top to bottom. */
export function sameColumn(boxes: TileBox[], id: string, tol = LINE_TOL): string[] {
  const me = boxes.find((b) => b.id === id); if (!me) return [];
  return boxes.filter((b) => Math.abs(b.left - me.left) <= tol).sort((a, b) => a.top - b.top).map((b) => b.id);
}

export type SizeClip = { w: number; h: number | null };

/** Edit-bar label for the copied size, e.g. "Copied 8 / 24 · 300px". */
export function clipLabel(clip: SizeClip | null, cols = 24, pxOf: (rows: number) => number = (r) => r): string {
  if (!clip) return "No Size Copied";
  return `Copied ${clip.w} / ${cols} · ${clip.h == null ? "Auto Height" : `${pxOf(clip.h)}px`}`;
}

/**
 * Applies a copied size to some tiles. Bare tiles (metric cards) only take the width. `what` limits it to the width or
 * the height. Returns new width/height maps (inputs are not changed).
 */
export function pasteSize(
  ids: string[], clip: SizeClip, w: Record<string, number>, h: Record<string, number | null>,
  isBare: (id: string) => boolean, what: "both" | "w" | "h" = "both",
): { w: Record<string, number>; h: Record<string, number | null> } {
  const nw = { ...w }, nh = { ...h };
  for (const id of ids) {
    if (what !== "h") nw[id] = clip.w;
    if (what !== "w" && !isBare(id)) nh[id] = clip.h;
  }
  return { w: nw, h: nh };
}
