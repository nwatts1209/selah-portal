/** Services portfolio helpers (pure, safe on server and client). */
import type { CatalogService, PackageItem, ServicePhase } from "./types";
import { cleanRecipe, recipeText } from "./recipe";

export const SERVICE_KINDS = ["Core Service", "Add-On", "Hourly & Day Rate", "Package", "Expense"] as const;
export const PRICING_MODELS = ["Fixed Fee", "Hourly", "Contingency", "Retainer", "Per Day", "Per Item", "Per Mile"] as const;
export const KIND_PILL: Record<string, string> = { "Core Service": "p-gold", "Add-On": "p-info", "Hourly & Day Rate": "p-vio", Package: "p-done", Expense: "p-mute" };
/** The five catalog types, in list order, with their short filter-pill names. */
export const CATALOG_TYPES: { kind: string; plural: string; pill: string }[] = [
  { kind: "Core Service", plural: "Core Services", pill: "Services" }, { kind: "Add-On", plural: "Add-Ons", pill: "Add-Ons" },
  { kind: "Hourly & Day Rate", plural: "Hourly & Day Rates", pill: "Rates" }, { kind: "Package", plural: "Packages", pill: "Packages" },
  { kind: "Expense", plural: "Expenses", pill: "Expenses" },
];

/** Columns to select for a service everywhere it is used. */
export const SERVICE_COLUMNS = "id, name, description, code, unit, default_rate, engagement_type_id, active, sort_order, kind, summary, best_for, outcomes, pricing_model, price_min, price_max, contingency_pct, price_note, duration_min_weeks, duration_max_weeks, duration_label, phases, deliverables, not_included, client_responsibilities, addon_ids, client_visible, internal_notes";

const num = (v: unknown) => (v == null || v === "" ? null : Number(v));
/** Normalize a raw row from Supabase (numerics arrive as strings). */
export function toService(r: Record<string, unknown>): CatalogService {
  const arr = (v: unknown) => (Array.isArray(v) ? (v as string[]) : []);
  return {
    ...(r as unknown as CatalogService),
    default_rate: num(r.default_rate), price_min: num(r.price_min), price_max: num(r.price_max), contingency_pct: num(r.contingency_pct),
    duration_min_weeks: num(r.duration_min_weeks), duration_max_weeks: num(r.duration_max_weeks),
    kind: (r.kind as string) || "Core Service",
    outcomes: arr(r.outcomes), deliverables: arr(r.deliverables), not_included: arr(r.not_included), client_responsibilities: arr(r.client_responsibilities), addon_ids: arr(r.addon_ids),
    phases: cleanPhases(r.phases),
    starting_files: Array.isArray(r.starting_files) ? (r.starting_files as string[]) : undefined,
    retired: r.retired === undefined ? undefined : r.retired === true,
    pricing_recipe: r.pricing_recipe === undefined ? undefined : cleanRecipe(r.pricing_recipe),
    package_price: r.package_price === undefined ? undefined : num(r.package_price),
  };
}

export function cleanPhases(v: unknown): ServicePhase[] {
  if (!Array.isArray(v)) return [];
  return v.map((p) => {
    const o = (p ?? {}) as Record<string, unknown>;
    const start = Math.max(0, Number(o.start_week) || 0);
    return { name: String(o.name ?? "").trim(), start_week: start, end_week: Math.max(start, Number(o.end_week) || start), steps: (Array.isArray(o.steps) ? o.steps : []).map((x) => String(x).trim()).filter(Boolean) };
  }).filter((p) => p.name || p.steps.length);
}

export const usd = (n: number) => `$${Number(n).toLocaleString("en-US", { minimumFractionDigits: n < 10 && n % 1 ? 2 : 0, maximumFractionDigits: n < 10 ? 2 : 0 })}`;

type Priced = Pick<CatalogService, "pricing_model" | "price_min" | "price_max" | "contingency_pct" | "unit" | "default_rate"> & Partial<Pick<CatalogService, "pricing_recipe" | "package_price" | "kind" | "retired">>;
/** Full price text, e.g. "$3,500 – $7,500", "$500/Bill + 30% × 36 Mo", "$1,500 / Month". */
export function priceText(s: Priced): string {
  const min = s.price_min ?? s.default_rate;
  if (s.pricing_recipe) return recipeText(s.pricing_recipe);
  if (s.kind === "Package") return s.package_price != null ? usd(s.package_price) : "";
  if (s.pricing_model === "Contingency") return s.contingency_pct != null ? `${s.contingency_pct}% Of Savings` : "Contingency";
  if (min == null) return "";
  const base = s.price_max != null && s.price_max > min ? `${usd(min)} – ${usd(s.price_max)}` : usd(min);
  switch (s.pricing_model) {
    case "Retainer": return `${base} / Month`;
    case "Hourly": return `${base} / Hour`;
    case "Per Day": return `${base} / Day`;
    case "Per Item": return `${base} Each`;
    case "Per Mile": return `${base} / Mile`;
    case "Fixed Fee": return base;
    default: return s.unit && s.unit !== "Each" ? `${base} / ${s.unit}` : base;
  }
}

/** Short price for picker sub-lines: "$3,500+", "30%", "$150 / Hour". */
export function priceShort(s: Priced): string {
  if (s.pricing_recipe) return recipeText(s.pricing_recipe);
  if (s.kind === "Package") return priceText(s);
  if (s.pricing_model === "Contingency") return s.contingency_pct != null ? `${s.contingency_pct}%` : "";
  const min = s.price_min ?? s.default_rate;
  if (min == null) return "";
  if (s.price_max != null && s.price_max > min) return `${usd(min)}+`;
  return priceText(s);
}

/** Week range label for a phase: "Wk 2–3" or "Wk 1". */
export const phaseWeeks = (p: ServicePhase, long = false) => {
  const w = long ? "Week" : "Wk";
  return p.end_week - p.start_week > 1 ? `${long ? "Weeks" : w} ${p.start_week + 1}–${p.end_week}` : `${w} ${Math.max(p.end_week, 1)}`;
};

/** Length of the timeline scale in weeks. */
export const scaleWeeks = (s: Pick<CatalogService, "phases" | "duration_max_weeks">) =>
  Math.max(1, s.duration_max_weeks ?? 0, ...s.phases.map((p) => p.end_week));

/** Map a pricing model to an engagement fee type and the fields it fills. */
export function engagementFeeFromService(s: CatalogService): Record<string, unknown> {
  const out: Record<string, unknown> = { engagement_type_id: s.engagement_type_id ?? undefined };
  const min = s.price_min ?? s.default_rate;
  if (s.pricing_model === "Contingency") Object.assign(out, { fee_type: "Contingency", contingency_pct: s.contingency_pct ?? "" });
  else if (s.pricing_model === "Hourly") Object.assign(out, { fee_type: "Hourly", hourly_rate: min ?? "" });
  else if (s.pricing_model === "Retainer") Object.assign(out, { fee_type: "Retainer", fee_amount: min ?? "" });
  else if (s.pricing_model) Object.assign(out, { fee_type: "Fixed Fee", fee_amount: min ?? "" });
  if (out.engagement_type_id === undefined) delete out.engagement_type_id;
  return out;
}

/** Add whole weeks to a YYYY-MM-DD date. */
export function addWeeks(iso: string, weeks: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + Math.round(weeks * 7));
  return d.toISOString().slice(0, 10);
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** Proposal-ready scope of work as simple, editable HTML (allowed by the rich text sanitizer). */
export function scopeHtml(s: CatalogService): string {
  const parts: string[] = [];
  if (s.summary) parts.push(`<p>${esc(s.summary)}</p>`);
  if (s.phases.length) {
    parts.push(`<h4>Scope Of Work: ${esc(s.name)}</h4>`);
    parts.push(`<ol>${s.phases.map((p) => `<li><b>${esc(p.name)}</b> (${phaseWeeks(p, true)})${p.steps.length ? `: ${esc(p.steps.join("; "))}.` : ""}</li>`).join("")}</ol>`);
  }
  if (s.duration_label) parts.push(`<p><b>Estimated Timeline:</b> ${esc(s.duration_label)}</p>`);
  if (s.client_responsibilities.length) parts.push(`<p><b>What We Need From You:</b> ${esc(s.client_responsibilities.join("; "))}.</p>`);
  return parts.join("");
}

/** In the picker and the catalog list (not retired, active). */
export const isPickable = (s: Pick<CatalogService, "active" | "retired">) => s.active && !s.retired;

/** One item's list rate: a recipe item is its review fee per bill; everything else its starting price. */
export const itemRate = (s: CatalogService) => Number(s.pricing_recipe ? s.pricing_recipe.fee_per_bill : s.price_min ?? s.default_rate ?? 0);

export type PackagePart = { item: CatalogService; qty: number; rate: number; amount: number };
/** What's inside a package, priced separately, and the bundle discount (separate − bundle price, never negative). */
export function expandPackage(pkg: CatalogService, services: CatalogService[], items: PackageItem[] = pkg.package_items ?? []) {
  const byId = new Map(services.map((x) => [x.id, x]));
  const parts: PackagePart[] = [...items].filter((i) => i.package_id === pkg.id).sort((a, b) => a.sort - b.sort)
    .map((i) => ({ i, item: byId.get(i.item_id) })).filter((x): x is { i: PackageItem; item: CatalogService } => !!x.item)
    .map(({ i, item }) => { const rate = itemRate(item), qty = Number(i.qty) || 1; return { item, qty, rate, amount: Math.round(qty * rate * 100) / 100 }; });
  const separate = Math.round(parts.reduce((a, p) => a + p.amount, 0) * 100) / 100;
  const price = pkg.package_price ?? separate;
  return { parts, separate, price, discount: Math.max(0, Math.round((separate - price) * 100) / 100), recipe: parts.find((p) => p.item.pricing_recipe)?.item.pricing_recipe ?? null };
}

/** Attach each package's items (rows from service_package_items; empty when that table isn't there yet). */
export function withPackageItems(services: CatalogService[], rows: Record<string, unknown>[] | null | undefined): CatalogService[] {
  const items: PackageItem[] = (rows ?? []).map((r) => ({ id: r.id as string, package_id: String(r.package_id), item_id: String(r.item_id), qty: Number(r.qty) || 1, sort: Number(r.sort) || 0 }));
  return services.map((s) => (s.kind === "Package" ? { ...s, package_items: items.filter((i) => i.package_id === s.id) } : s));
}
