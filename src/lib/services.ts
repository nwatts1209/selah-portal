/** Services portfolio helpers (pure, safe on server and client). */
import type { CatalogService, ServicePhase } from "./types";

export const SERVICE_KINDS = ["Core Service", "Add-On", "Expense"] as const;
export const PRICING_MODELS = ["Fixed Fee", "Hourly", "Contingency", "Retainer", "Per Day", "Per Item", "Per Mile"] as const;
export const KIND_PILL: Record<string, string> = { "Core Service": "p-gold", "Add-On": "p-info", Expense: "p-mute" };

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

/** Full price text, e.g. "$3,500 – $7,500", "30% Of Year-1 Savings", "$1,500 / Month". */
export function priceText(s: Pick<CatalogService, "pricing_model" | "price_min" | "price_max" | "contingency_pct" | "unit" | "default_rate">): string {
  const min = s.price_min ?? s.default_rate;
  if (s.pricing_model === "Contingency") return s.contingency_pct != null ? `${s.contingency_pct}% Of Year-1 Savings` : "Contingency";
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
export function priceShort(s: Parameters<typeof priceText>[0]): string {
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
