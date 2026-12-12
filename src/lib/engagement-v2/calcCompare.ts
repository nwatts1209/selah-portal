/**
 * Compare 2–4 saved calculations from the SAME calculator (e.g. the current phone plan vs two carrier quotes).
 * Works for any calculator in the engine: each option's monthly cost comes from the engine's `monthly.now`.
 * Pure (no database, no React).
 */
import { allInputs, calcById, type CalcDefaults, type Calculator, type Vals } from "@/lib/calculators";
import { fmtInput, runCalc } from "./calcModel";

export type CompareOption = { id: string; label: string; inputs: Vals; notes_list: string[] };

/**
 * An option's monthly cost. Telecom holds today's plan AND a new rate in one calculation: the Current option is priced by
 * today's plan, a quote by its New Rate. Other calculators price every option by `monthly.now`.
 */
export function planMonthly(calc: Calculator, run: { now: number; after: number }, isBase: boolean): number {
  return calc.custom === "telecom" && !isBase ? run.after : run.now;
}

/** Compare is allowed for 2–4 rows, all from the same calculator. The reason is shown on the disabled button. */
export function canCompare(rows: { calc_key: string }[]): { ok: boolean; reason: string; short: string } {
  const keys = new Set(rows.map((r) => r.calc_key));
  if (keys.size > 1) return { ok: false, reason: "Compare works with calculations from the same calculator", short: "Same Calculator Only" };
  if (rows.length < 2) return { ok: false, reason: "Pick 2 to 4 calculations to compare", short: "Pick 2 To 4" };
  if (rows.length > 4) return { ok: false, reason: "Compare up to 4 at a time", short: "Up To 4" };
  return { ok: true, reason: "", short: "" };
}

/* ---------- What's Included (features lined up across options) ---------- */
const VALUE = /\$\s?\d[\d,]*(?:\.\d+)?(?:\s?\/\s?[a-z]+)?|\b\d[\d,]*(?:\.\d+)?\s?(?:GB|MB|TB|Mbps|Gbps|GHz|%|hours?|hrs?|months?|mos?|years?|yrs?|lines?|users?|seats?|minutes?|mins?|days?|x)?(?![\w-])|\bunlimited\b|\bfree\b/gi;
const STOP = new Set(["a", "an", "the", "of", "with", "and", "for", "per", "to", "up", "in", "on", "at", "your", "our", "plus", "included", "includes", "include", "each", "all", "every", "&", "+", "is", "are", "get", "gets"]);
const stem = (w: string) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);

/** Splits a feature into what it is (tokens) and how much (value): "50 GB hotspot" → tokens [hotspot], value "50 GB". */
export function featureParts(text: string): { tokens: string[]; value: string | null; label: string } {
  const vals = (text.match(VALUE) ?? []).map((v) => v.trim()).filter(Boolean);
  const rest = text.replace(VALUE, " ").replace(/[()[\]:,.;!?]/g, " ").replace(/\s+/g, " ").trim();
  const tokens = [...new Set(rest.toLowerCase().split(/[\s/-]+/).map(stem).filter((w) => w && !STOP.has(w)))];
  const value = vals.length ? vals.map((v) => (/^(unlimited|free)$/i.test(v) ? v[0].toUpperCase() + v.slice(1).toLowerCase() : v)).join(" ") : null;
  const label = rest ? rest[0].toUpperCase() + rest.slice(1) : text;
  return { tokens, value, label };
}

const similar = (a: string[], b: string[]) => {
  if (!a.length || !b.length) return 0;
  const sa = new Set(a), inter = b.filter((x) => sa.has(x)).length;
  // "Hotspot" and "Premium hotspot" are the same feature: every word of the shorter one is in the longer one.
  if (inter && inter === Math.min(a.length, new Set(b).size)) return Math.max(0.75, inter / new Set([...a, ...b]).size);
  return inter / new Set([...a, ...b]).size;
};

export type FeatureRow = { label: string; cells: (string | null)[] };

/**
 * Lines up each option's features: the same feature (worded a bit differently, or with a different amount) shares a row.
 * A cell is the amount ("50 GB"), "✓" when the option has it with no amount, or null (shown as "—") when it doesn't.
 */
export function featureMatrix(lists: string[][]): FeatureRow[] {
  const rows: { label: string; tokens: string[]; exact: string; cells: (string | null)[] }[] = [];
  lists.forEach((list, col) => {
    for (const f of list) {
      const p = featureParts(f);
      const exact = f.toLowerCase().replace(/[^a-z0-9]+/g, "");
      let best = -1, score = 0;
      rows.forEach((r, i) => {
        if (r.cells[col] != null) return; // one feature per option per row
        const s = p.tokens.length && r.tokens.length ? similar(p.tokens, r.tokens) : r.exact === exact ? 1 : 0;
        if (s > score) { score = s; best = i; }
      });
      const cell = p.value ?? "✓";
      if (best >= 0 && score >= 0.6) rows[best].cells[col] = cell;
      else rows.push({ label: p.tokens.length ? p.label : f, tokens: p.tokens, exact, cells: lists.map((_, j) => (j === col ? cell : null)) });
    }
  });
  return rows.map(({ label, cells }) => ({ label, cells }));
}

/* ---------- the comparison ---------- */
export type CompareCol = { id: string; label: string; monthly: number; yearly: number; saves: number | null; isBase: boolean; isBest: boolean; isPick: boolean };
export type InputRow = { key: string; label: string; values: string[]; diff: boolean[] };
export type Comparison = { cols: CompareCol[]; inputs: InputRow[]; features: FeatureRow[]; baseId: string; pickId: string; bestId: string | null; maxYearly: number };

/**
 * Builds the side-by-side view. Savings are figured against the option marked Current (base): (base monthly − option monthly) × 12.
 * Best Savings = the option that saves the most (if any saves). The pick is Nathan's recommendation, else the best.
 */
export function buildComparison(calc: Calculator, d: CalcDefaults, options: CompareOption[], baseId?: string | null, recommendedId?: string | null): Comparison {
  const base = options.find((o) => o.id === baseId) ?? options[0];
  const runs = options.map((o) => runCalc(calc, o.inputs, d));
  const baseRun = runs[options.indexOf(base)];
  const cols: CompareCol[] = options.map((o, i) => {
    const isBase = o.id === base.id, monthly = planMonthly(calc, runs[i], isBase);
    return { id: o.id, label: o.label, monthly, yearly: monthly * 12, saves: isBase ? null : Math.round((planMonthly(calc, baseRun, true) - monthly) * 12), isBase, isBest: false, isPick: false };
  });
  const others = cols.filter((c) => !c.isBase && (c.saves ?? 0) > 0);
  const best = others.length ? others.reduce((a, b) => ((b.saves ?? 0) > (a.saves ?? 0) ? b : a)) : null;
  if (best) best.isBest = true;
  const pick = cols.find((c) => c.id === recommendedId && !c.isBase) ?? best ?? cols.find((c) => !c.isBase) ?? cols[0];
  pick.isPick = true;
  const shown = allInputs(calc).filter((i) => i.unit !== "list" && runs.some((r) => !i.show || i.show(r.values)));
  const inputs: InputRow[] = shown.map((i) => {
    const values = runs.map((r) => fmtInput(i, r.values[i.key]));
    const bv = values[options.indexOf(base)];
    return { key: i.key, label: i.label, values, diff: values.map((v, j) => options[j].id !== base.id && v !== bv) };
  });
  return { cols, inputs, features: featureMatrix(options.map((o) => o.notes_list ?? [])), baseId: base.id, pickId: pick.id, bestId: best?.id ?? null, maxYearly: Math.max(1, ...cols.map((c) => c.yearly)) };
}

/** A saved calculation that is "what they have today" (by label, or the Current of a saved comparison). */
export const looksCurrent = (label: string) => /\b(current|today|existing|in place)\b/i.test(label);

/**
 * Saved Calculations table: quotes are worth what they save against the Current plan of the same calculator
 * (e.g. a carrier quote vs today's AT&T bill), not their own idle-line math. Returns id → yearly savings vs Current.
 * Calculations with no Current of their calculator are left out (the table shows their own yearly savings).
 */
export function savingsVsCurrent(rows: { id: string; calc_key: string; label: string; inputs: Vals }[], d: CalcDefaults, baseIds: string[] = []): Map<string, number> {
  const out = new Map<string, number>();
  const byKey = new Map<string, typeof rows>();
  for (const r of rows) byKey.set(r.calc_key, [...(byKey.get(r.calc_key) ?? []), r]);
  for (const [key, list] of byKey) {
    const calc = calcById(key);
    const base = list.find((r) => baseIds.includes(r.id)) ?? list.find((r) => looksCurrent(r.label));
    if (!calc || !base) continue;
    const now = planMonthly(calc, runCalc(calc, base.inputs, d), true);
    for (const r of list) if (r.id !== base.id) out.set(r.id, Math.round((now - planMonthly(calc, runCalc(calc, r.inputs, d), false)) * 12));
  }
  return out;
}

/** Finding title for a comparison ("Switch To Verizon" / "Keep The Current Plan"). */
export function comparisonFindingTitle(pickLabel: string, isBase: boolean): string {
  const name = pickLabel.split(/\s+[·|–—-]\s+/)[0].trim() || pickLabel;
  return isBase ? `Keep ${name}` : `Switch To ${name}`;
}
