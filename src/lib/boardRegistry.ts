/**
 * The Rearrange Tiles buttons on screen, so the command palette can offer "Rearrange Tiles" for the current page.
 * Each RearrangeButton registers itself while it is shown (it hides while its board is being edited).
 */
export type RearrangeEntry = { label: string; start: () => void };

const entries = new Set<RearrangeEntry>();

export function registerRearrange(e: RearrangeEntry): () => void {
  entries.add(e);
  return () => { entries.delete(e); };
}

/** The page's main board first ("Rearrange Tiles"), then any others (e.g. "Rearrange Metrics"). */
export function rearrangeTargets(): RearrangeEntry[] {
  return [...entries].sort((a, b) => Number(b.label === "Rearrange Tiles") - Number(a.label === "Rearrange Tiles"));
}
