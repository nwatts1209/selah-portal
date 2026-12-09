/** Pure helpers for the command palette (Ctrl K): matching, highlighting and the safe search text sent to the server. */

/** How well `text` matches `q` (lower-case): 3 starts with, 2.5 a word starts with, 2 contains, 1 letters in order, 0 none. */
export function scoreMatch(text: string, q: string): number {
  const a = text.toLowerCase(), s = q.trim().toLowerCase();
  if (!s) return 1;
  if (a.startsWith(s)) return 3;
  if (a.split(/[\s\-·/&]+/).some((w) => w.startsWith(s))) return 2.5;
  if (a.includes(s)) return 2;
  let i = 0; for (const c of a) if (c === s[i]) i++;
  return i === s.length ? 1 : 0;
}

/** Splits `text` into plain and matched parts for highlighting (first plain "contains" match only). */
export function highlightParts(text: string, q: string): { t: string; hit: boolean }[] {
  const s = q.trim().toLowerCase();
  const k = s ? text.toLowerCase().indexOf(s) : -1;
  if (k < 0) return [{ t: text, hit: false }];
  return [{ t: text.slice(0, k), hit: false }, { t: text.slice(k, k + s.length), hit: true }, { t: text.slice(k + s.length), hit: false }].filter((p) => p.t);
}

/**
 * Search text safe to put inside a PostgREST `or=(…ilike.%q%…)` filter: drops the characters that filter syntax and
 * LIKE patterns treat specially, squeezes spaces and caps the length. Empty when too short to search.
 */
export function cleanQuery(q: string, min = 2): string {
  const s = q.replace(/[%_*,()\\"]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  return s.length >= min ? s : "";
}

/** Rank and cap a list by how well each item's label matches. Stable for equal scores. */
export function rank<T>(items: T[], q: string, label: (t: T) => string, limit = Infinity): T[] {
  return items.map((t, i) => ({ t, i, s: scoreMatch(label(t), q) })).filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i).slice(0, limit).map((x) => x.t);
}
