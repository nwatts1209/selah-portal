/**
 * Research Bench Bill Review (design/mockups/research-bench-v2.html).
 * What you lasso on a bill becomes charges. The same charge (same name, kind and price) on several lines is one
 * charge with several units, each unit with its own decision: Keep, Recommend Removing or Not Used.
 * Pure functions only, so they can be tested and used on the server or the iPad.
 */
import { lastAmount, type LassoLine } from "./lasso";

export type Decision = "keep" | "remove" | "unused";
export type Kind = "line" | "feature" | "once" | "tax" | "credit" | "note";
export type Unit = { src: string; page: number; y: number; h: number; x: number; line: string; decision: Decision | null };
export type Charge = { id: string; name: string; kind: Kind; amount: number | null; per: "line" | "account"; details: string[]; units: Unit[] };
export type MarkNote = { n: number; page: number; x: number; y: number; text: string; loop: [number, number][] };
export type Review = { items: Charge[]; today_override: number | null; bill_total: number | null; notes: MarkNote[]; general_note: string };
export type Found = { id: string; name: string; amount: number | null; qty: number; kind: Kind; per: "line" | "account"; details: string[]; line: string;
  src: string; page: number; x: number; y: number; h: number; decision: Decision | null; on: boolean };

export const EMPTY_REVIEW: Review = { items: [], today_override: null, bill_total: null, notes: [], general_note: "" };

export const DECISIONS: Record<Decision, { label: string; color: string }> = {
  keep: { label: "Keep", color: "var(--sl-lime)" },
  remove: { label: "Recommend Removing", color: "var(--sl-amber)" },
  unused: { label: "Not Used", color: "var(--sl-red)" },
};
export const UNDECIDED_COLOR = "var(--sl-faint)";

export const KINDS: Record<Kind, { label: string; plural: string; color: string; hint: string }> = {
  line: { label: "Line Charge", plural: "Line Charges", color: "var(--sl-blue-soft)", hint: "Sets Cost Per Line" },
  feature: { label: "Feature", plural: "Paid Features", color: "var(--sl-violet)", hint: "Goes in Paid Features" },
  once: { label: "One-Time", plural: "One-Time Costs", color: "var(--sl-amber)", hint: "Goes in One-Time Costs" },
  tax: { label: "Tax / Fee", plural: "Taxes & Fees", color: "var(--sl-faint)", hint: "Kept for the record" },
  credit: { label: "Credit", plural: "Credits", color: "var(--sl-lime)", hint: "Lowers the bill" },
  note: { label: "Note", plural: "Notes", color: "var(--sl-faint)", hint: "Kept as a note" },
};

/** Best guess at what a bill line is, from its words. */
export function guessKind(name: string, amount: number | null): Kind {
  const n = name.toLowerCase();
  if (amount == null) return "note";
  if (amount < 0 || /credit|discount|promo|refund/.test(n)) return "credit";
  if (/line access|access charge|\bplan\b|unlimited/.test(n)) return "line";
  if (/upgrade fee|activation|late fee|repair|replacement|claim|restock|device payment|installment|one[- ]time/.test(n)) return "once";
  if (/tax|surcharge|regulatory|recovery|911|universal|fee\b/.test(n)) return "tax";
  return "feature";
}

/** Little details worth keeping: percents, "4 × 35.00", "18 of 36", data sizes. */
export const detailsOf = (s: string) => [...s.matchAll(/\d+(?:\.\d+)?%|\d+\s?of\s?\d+|\d+(?:\.\d+)?\s?(?:GB|TB|Mbps|Gbps)/gi)].map((m) => m[0]);

const PHONE = /\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/;
const AMT_AT_END = /-?\$?\s?(\d{1,3}(?:,\d{3})+|\d+)\.\d{2}\s*$/;

/**
 * Turns lassoed lines into charges. A heading with a phone number names the line for the rows under it.
 * "4 × 35.00 … 140.00" becomes 4 units at 35.00 each.
 */
export function readLines(lines: LassoLine[], page: number, nextId: () => string, startLine = ""): Found[] {
  let line = startLine;
  const out: Found[] = [];
  for (const l of lines) {
    const text = l.text.replace(/\s+/g, " ").trim();
    if (!text) continue;
    const total = lastAmount(text);
    const phone = text.match(PHONE);
    if (phone && total == null) { line = text; continue; } // a line heading, not a charge
    const name = text.replace(AMT_AT_END, "").replace(/\s*\d+\s?[×x]\s?\$?[\d,]+\.\d{2}\s*$/, "").replace(/[·\s]+$/, "").trim();
    const q = text.match(/(\d+)\s?[×x]\s?\$?(\d[\d,]*\.\d{2})/);
    const qty = q && total != null && Math.abs(Number(q[1]) * Number(q[2].replace(/,/g, "")) - total) < 0.01 ? Number(q[1]) : 1;
    const amount = total == null ? null : Math.round((total / qty) * 100) / 100;
    const kind = /^total|amount due|balance/i.test(name) ? "note" : guessKind(name || "Charge", amount);
    out.push({ id: nextId(), name: name || (amount != null ? "Charge (No Name Circled)" : text), amount, qty, kind,
      per: /account|plan/i.test(name) && !line ? "account" : "line", details: detailsOf(text), line,
      src: `${page}:${Math.round(l.y)}`, page, x: l.x, y: l.y, h: l.h, decision: null, on: true });
  }
  return out;
}

/** Adds confirmed lines to the review. Same name + kind + price joins the existing charge as more units. Lines already added are skipped. */
export function addFound(r: Review, found: Found[], nextId: () => string): Review {
  const items = r.items.map((i) => ({ ...i, units: [...i.units] }));
  for (const f of found) {
    if (!f.on) continue;
    if (items.some((i) => i.units.some((u) => u.src.split("#")[0] === f.src))) continue;
    const n = Math.max(1, Math.min(99, f.qty));
    const units: Unit[] = Array.from({ length: n }, (_, k) => ({ src: k ? `${f.src}#${k}` : f.src, page: f.page, x: f.x, y: f.y, h: f.h,
      line: n > 1 ? `${f.line ? f.line + " · " : ""}${k + 1} Of ${n}` : f.line, decision: f.kind === "note" ? null : f.decision }));
    const same = items.find((i) => i.kind === f.kind && i.name.toLowerCase() === f.name.toLowerCase() && i.amount === f.amount);
    if (same) same.units.push(...units);
    else items.push({ id: nextId(), name: f.name, kind: f.kind, amount: f.amount, per: f.per, details: f.details, units });
  }
  return { ...r, items };
}

const monthlyKinds: Kind[] = ["line", "feature"];
const isOut = (u: Unit) => u.decision === "remove" || u.decision === "unused";
const sumUnits = (i: Charge, units = i.units) => (i.amount ?? 0) * units.length;

export type Totals = { lassoMo: number; removeMo: number; todayMo: number; newMo: number; onceNow: number; onceRemove: number; lassoAll: number; gap: number | null; undecided: number; units: number };

/** Today / Mo (everything lassoed, or what you typed), After Changes, one-time, savings, and how far off the bill total is. */
export function totals(r: Review): Totals {
  const mo = r.items.filter((i) => monthlyKinds.includes(i.kind));
  const lassoMo = mo.reduce((s, i) => s + sumUnits(i), 0);
  const removeMo = mo.reduce((s, i) => s + sumUnits(i, i.units.filter(isOut)), 0);
  const once = r.items.filter((i) => i.kind === "once");
  const onceNow = once.reduce((s, i) => s + sumUnits(i), 0);
  const onceRemove = once.reduce((s, i) => s + sumUnits(i, i.units.filter(isOut)), 0);
  const lassoAll = r.items.filter((i) => i.kind !== "note").reduce((s, i) => s + sumUnits(i), 0);
  const todayMo = r.today_override ?? lassoMo;
  const decidable = r.items.filter((i) => i.kind !== "note").flatMap((i) => i.units);
  const round = (n: number) => Math.round(n * 100) / 100;
  return { lassoMo: round(lassoMo), removeMo: round(removeMo), todayMo: round(todayMo), newMo: round(Math.max(0, todayMo - removeMo)),
    onceNow: round(onceNow), onceRemove: round(onceRemove), lassoAll: round(lassoAll),
    gap: r.bill_total == null ? null : round(r.bill_total - lassoAll), undecided: decidable.filter((u) => !u.decision).length, units: decidable.length };
}

/** A plan billed "4 × 35.00" and each line's "Line Access 35.00" are usually the same money: name the pair so one gets swiped away. */
export function doubleCounted(r: Review): [Charge, Charge] | null {
  const lines = r.items.filter((i) => i.kind === "line" && i.amount);
  for (let a = 0; a < lines.length; a++) for (let b = a + 1; b < lines.length; b++)
    if (lines[a].amount === lines[b].amount && lines[a].name.toLowerCase() !== lines[b].name.toLowerCase()) return [lines[a], lines[b]];
  return null;
}

/** The color a bill line's marker glows: the strongest decision among its units, grey when not decided. */
export function markerColor(units: Unit[]): string {
  const pick = (["unused", "remove", "keep"] as Decision[]).find((d) => units.some((u) => u.decision === d));
  return pick ? DECISIONS[pick].color : UNDECIDED_COLOR;
}

/** Reads a saved review safely (older rows have none). */
export function asReview(v: unknown): Review {
  const o = (v && typeof v === "object" ? v : {}) as Partial<Review>;
  return { items: Array.isArray(o.items) ? o.items : [], today_override: typeof o.today_override === "number" ? o.today_override : null,
    bill_total: typeof o.bill_total === "number" ? o.bill_total : null, notes: Array.isArray(o.notes) ? o.notes : [], general_note: typeof o.general_note === "string" ? o.general_note : "" };
}
