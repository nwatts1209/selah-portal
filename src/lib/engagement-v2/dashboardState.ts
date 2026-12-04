/**
 * Engagement Dashboard: the built-in tile catalog (Tile Library) and the saved dashboards model.
 * Dashboards are saved per user per engagement (user_layouts key `eng-dash:<engagementId>`); templates are saved per user
 * (key `eng-dash-templates`) and can start a dashboard on any engagement. Pure functions only, so they're easy to test.
 */
import { cleanConfig, SIZE_W, type ChartKind, type SizeKey, type SourceKey, type TileConfig } from "./dashboardData";

export type TileGroup = "Money" | "Savings" | "Progress" | "Activity";
export const TILE_GROUPS: TileGroup[] = ["Money", "Savings", "Progress", "Activity"];

export type CatalogTile = {
  key: string; name: string; group: TileGroup; desc: string; size: SizeKey; kpi?: boolean;
  /** Library icon (which chart it looks like). */
  icon: ChartKind;
  /** How "Customize" pre-fills the Custom Tile Builder. */
  custom: Partial<TileConfig> & { sources: SourceKey[] };
};

/** Every built-in tile. Names are Title Case and become the tile header. */
export const CATALOG: CatalogTile[] = [
  { key: "kpi-found", name: "Savings Found", group: "Savings", kpi: true, size: "S", icon: "number", desc: "Every finding logged so far, per year, before the client decides.",
    custom: { sources: ["Findings"], measure: "amount", calc: "sum", group: "__none", show: "number" } },
  { key: "kpi-verified", name: "Savings Verified", group: "Savings", kpi: true, size: "S", icon: "number", desc: "Savings confirmed on a real bill, per year.",
    custom: { sources: ["Savings Vendors"], measure: "amount", calc: "sum", group: "__none", show: "number", filters: [{ field: "status", op: "is", value: "Verified" }] } },
  { key: "kpi-fee", name: "Fee Collected", group: "Money", kpi: true, size: "S", icon: "number", desc: "Cash in vs. the expected total fee.",
    custom: { sources: ["Invoices"], measure: "paid", calc: "sum", group: "__none", show: "number" } },
  { key: "kpi-days", name: "Days To Target", group: "Progress", kpi: true, size: "S", icon: "number", desc: "Countdown to the target finish date.",
    custom: { sources: ["Meetings"], measure: "__count", calc: "count", group: "status", show: "number" } },
  { key: "orbit", name: "Savings Orbit", group: "Savings", size: "L", icon: "donut", desc: "Every finding as a planet: inner ring verified, middle approved, outer found.",
    custom: { sources: ["Findings"], measure: "amount", calc: "sum", group: "status", show: "donut" } },
  { key: "funnel", name: "Found → Approved → Verified", group: "Savings", size: "L", icon: "funnel", desc: "How much of what you found turns into real money.",
    custom: { sources: ["Findings"], measure: "amount", calc: "sum", group: "status", show: "funnel" } },
  { key: "catbar", name: "Savings By Category", group: "Savings", size: "M", icon: "ranked", desc: "Yearly savings found, by bill type.",
    custom: { sources: ["Findings"], measure: "amount", calc: "sum", group: "category", show: "ranked" } },
  { key: "monthly", name: "Monthly Savings Verified", group: "Savings", size: "W", icon: "area", desc: "Verified so far, then projected from approved findings.",
    custom: { sources: ["Savings Vendors"], measure: "amount", calc: "sum", group: "month", show: "area" } },
  { key: "goal", name: "Savings Goal Tracker", group: "Savings", size: "M", icon: "goal", desc: "Approved savings vs. the proposal estimate.",
    custom: { sources: ["Findings"], measure: "amount", calc: "sum", group: "__none", show: "goal", filters: [{ field: "status", op: "is", value: "Approved" }] } },
  { key: "billed", name: "Billed Vs Collected", group: "Money", size: "M", icon: "bar", desc: "What has been invoiced and paid, by month.",
    custom: { sources: ["Invoices"], measure: "amount", calc: "sum", group: "month", show: "bar" } },
  { key: "invdonut", name: "Invoice Status", group: "Money", size: "M", icon: "donut", desc: "Invoice dollars by status.",
    custom: { sources: ["Invoices"], measure: "amount", calc: "sum", group: "status", show: "donut" } },
  { key: "feering", name: "Fee Realization", group: "Money", size: "M", icon: "ring", desc: "Collected vs. the expected total fee.",
    custom: { sources: ["Invoices"], measure: "paid", calc: "sum", group: "__none", show: "ring" } },
  { key: "kpi-paydays", name: "Invoice-To-Payment Days", group: "Money", kpi: true, size: "S", icon: "number", desc: "Average days from sending an invoice to it being paid in full.",
    custom: { sources: ["Invoices"], measure: "__count", calc: "count", group: "status", show: "number" } },
  { key: "qring", name: "Questions Answered", group: "Progress", size: "M", icon: "ring", desc: "Discovery questions the client has answered.",
    custom: { sources: ["Questions"], measure: "__count", calc: "count", group: "status", show: "donut" } },
  { key: "docs", name: "Documents Signed", group: "Progress", size: "M", icon: "donut", desc: "Signed vs. waiting for a signature.",
    custom: { sources: ["Documents"], measure: "__count", calc: "count", group: "status", show: "donut" } },
  { key: "fstatus", name: "Findings By Status", group: "Progress", size: "M", icon: "bar", desc: "How many findings sit in each step.",
    custom: { sources: ["Findings"], measure: "__count", calc: "count", group: "status", show: "bar" } },
  { key: "days", name: "Days Left", group: "Progress", size: "M", icon: "goal", desc: "Big countdown with time used.",
    custom: { sources: ["Meetings"], measure: "__count", calc: "count", group: "month", show: "bar" } },
  { key: "kpi-approval", name: "Approval Cycle Time", group: "Progress", kpi: true, size: "S", icon: "number", desc: "Average days from logging a finding to the client's decision.",
    custom: { sources: ["Findings"], measure: "__count", calc: "count", group: "decision", show: "number" } },
  { key: "activity", name: "Client Activity", group: "Activity", size: "M", icon: "table", desc: "What the client did lately: answers, messages, approvals, payments.",
    custom: { sources: ["Questions"], measure: "__count", calc: "count", group: "month", show: "bar" } },
  { key: "meetings", name: "Meetings", group: "Activity", size: "M", icon: "table", desc: "Upcoming and past meetings.",
    custom: { sources: ["Meetings"], measure: "hours", calc: "sum", group: "month", show: "bar" } },
  { key: "kpi-response", name: "Client Response Time", group: "Activity", kpi: true, size: "S", icon: "number", desc: "Average days the client takes to answer a question.",
    custom: { sources: ["Questions"], measure: "__count", calc: "count", group: "status", show: "number" } },
];
export const catalogTile = (key: string | undefined) => CATALOG.find((c) => c.key === key);

/** One tile on a dashboard: a built-in tile (by catalog key) or a Custom Tile Builder config. */
export type TileSpec = { kind: "builtin"; key: string; w: number } | { kind: "custom"; cfg: TileConfig; w: number };
export type DashTile = TileSpec & { id: string };
export type Dashboard = { id: string; name: string; tiles: DashTile[] };
export type DashState = { v: 1; active: string; dashboards: Dashboard[] };
export type Template = { id: string; name: string; tiles: TileSpec[]; builtin?: boolean };
export type TemplateState = { v: 1; templates: Template[] };

const b = (key: string, size?: SizeKey): TileSpec => ({ kind: "builtin", key, w: SIZE_W[size ?? catalogTile(key)?.size ?? "M"] });
export const DEFAULT_TILE_KEYS = ["kpi-found", "kpi-verified", "kpi-fee", "kpi-days", "orbit", "funnel", "catbar", "billed", "qring", "monthly", "goal", "activity", "fstatus", "invdonut"];

/** Templates that always exist. "Engagement" is the approved default board. */
export const BUILTIN_TEMPLATES: Template[] = [
  { id: "tpl-engagement", name: "Engagement", builtin: true, tiles: DEFAULT_TILE_KEYS.map((k) => b(k)) },
  { id: "tpl-savings", name: "Savings Focus", builtin: true, tiles: [b("kpi-found"), b("kpi-verified"), b("kpi-approval"), b("kpi-fee"), b("orbit", "W"), b("goal"), b("funnel", "L"), b("catbar", "L"), b("monthly", "XL")] },
  { id: "tpl-money", name: "Money & Billing", builtin: true, tiles: [b("kpi-fee"), b("kpi-paydays"), b("kpi-found"), b("kpi-days"), b("billed", "L"), b("invdonut", "L"), b("feering"), b("docs"), b("goal")] },
  { id: "tpl-client", name: "Client Progress", builtin: true, tiles: [b("kpi-response"), b("kpi-approval"), b("kpi-days"), b("kpi-paydays"), b("qring"), b("activity"), b("meetings"), b("fstatus", "L"), b("docs", "L")] },
];

let seq = 0;
/** Short unique id (time + counter + random), fine for tile/dashboard ids saved in JSON. */
export const newId = (p = "t") => `${p}${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function fromTemplate(t: Pick<Template, "tiles">, name: string, id = newId("d")): Dashboard {
  return { id, name: name.trim().slice(0, 40) || "Dashboard", tiles: t.tiles.map((x) => ({ ...x, id: newId() } as DashTile)) };
}
/** Starting state: the approved "Engagement" board plus "Savings Focus". Ids are fixed so the first save lines up with Rearrange layouts. */
export function defaultDashState(): DashState {
  const mk = (t: Template, id: string): Dashboard => ({ id, name: t.name, tiles: t.tiles.map((x, i) => ({ ...x, id: `${id}-${i}` } as DashTile)) });
  return { v: 1, active: "main", dashboards: [mk(BUILTIN_TEMPLATES[0], "main"), mk(BUILTIN_TEMPLATES[1], "savings")] };
}

function cleanTile(x: unknown): DashTile | null {
  if (!x || typeof x !== "object") return null;
  const t = x as Record<string, unknown>;
  const id = typeof t.id === "string" && t.id ? t.id.slice(0, 60) : newId();
  const w = Math.max(4, Math.min(24, Math.round(Number(t.w) || 8)));
  if (t.kind === "custom") return { id, kind: "custom", cfg: cleanConfig(t.cfg as Partial<TileConfig>), w };
  if (t.kind === "builtin" && catalogTile(String(t.key))) return { id, kind: "builtin", key: String(t.key), w };
  return null;
}
/** Accepts whatever was saved (or nothing) and returns a valid state with at least one dashboard and unique ids. */
export function cleanDashState(v: unknown): DashState {
  const s = v as Partial<DashState> | null | undefined;
  if (!s || !Array.isArray(s.dashboards) || !s.dashboards.length) return defaultDashState();
  const seen = new Set<string>();
  const dashboards = s.dashboards.slice(0, 20).flatMap((d) => {
    if (!d || typeof d !== "object") return [];
    let id = typeof d.id === "string" && d.id ? d.id.slice(0, 60) : newId("d"); if (seen.has(id)) id = newId("d"); seen.add(id);
    const ids = new Set<string>();
    const tiles = (Array.isArray(d.tiles) ? d.tiles : []).slice(0, 60).map(cleanTile).filter((t): t is DashTile => !!t).map((t) => { if (ids.has(t.id)) t = { ...t, id: newId() }; ids.add(t.id); return t; });
    return [{ id, name: String(d.name ?? "Dashboard").slice(0, 40) || "Dashboard", tiles }];
  });
  if (!dashboards.length) return defaultDashState();
  return { v: 1, active: dashboards.some((d) => d.id === s.active) ? String(s.active) : dashboards[0].id, dashboards };
}
export function cleanTemplates(v: unknown): TemplateState {
  const s = v as Partial<TemplateState> | null | undefined;
  const templates = (Array.isArray(s?.templates) ? s!.templates : []).slice(0, 30).flatMap((t) => {
    if (!t || typeof t !== "object" || !Array.isArray(t.tiles)) return [];
    const tiles = t.tiles.map(cleanTile).filter((x): x is DashTile => !!x).map(({ id: _id, ...rest }) => { void _id; return rest; });
    return [{ id: typeof t.id === "string" ? t.id : newId("tpl"), name: String(t.name ?? "Template").slice(0, 40), tiles }];
  });
  return { v: 1, templates };
}

/* ---- edits (each returns a new state) ---- */
const mapDash = (s: DashState, id: string, fn: (d: Dashboard) => Dashboard): DashState => ({ ...s, dashboards: s.dashboards.map((d) => (d.id === id ? fn(d) : d)) });
export const addTile = (s: DashState, dashId: string, tile: TileSpec, id = newId()): DashState => mapDash(s, dashId, (d) => ({ ...d, tiles: [...d.tiles, { ...tile, id } as DashTile] }));
export const removeTile = (s: DashState, dashId: string, tileId: string): DashState => mapDash(s, dashId, (d) => ({ ...d, tiles: d.tiles.filter((t) => t.id !== tileId) }));
/** Replaces a tile in place (same id, so it keeps its spot and size on the board). */
export const replaceTile = (s: DashState, dashId: string, tileId: string, tile: TileSpec): DashState =>
  mapDash(s, dashId, (d) => ({ ...d, tiles: d.tiles.map((t) => (t.id === tileId ? ({ ...tile, id: tileId } as DashTile) : t)) }));
export function duplicateTile(s: DashState, dashId: string, tileId: string, toDash = dashId): DashState {
  const t = s.dashboards.find((d) => d.id === dashId)?.tiles.find((x) => x.id === tileId); if (!t) return s;
  const { id: _id, ...rest } = t; void _id;
  return addTile(s, toDash, rest.kind === "custom" ? { ...rest, cfg: { ...rest.cfg, title: toDash === dashId ? `${rest.cfg.title} (Copy)`.slice(0, 80) : rest.cfg.title } } : rest);
}
export const renameDash = (s: DashState, id: string, name: string): DashState => mapDash(s, id, (d) => ({ ...d, name: name.trim().slice(0, 40) || d.name }));
export function deleteDash(s: DashState, id: string): DashState {
  if (s.dashboards.length < 2) return s;
  const dashboards = s.dashboards.filter((d) => d.id !== id);
  return { ...s, dashboards, active: s.active === id ? dashboards[0].id : s.active };
}
export const addDash = (s: DashState, d: Dashboard): DashState => ({ ...s, dashboards: [...s.dashboards, d], active: d.id });
export const toTemplate = (d: Dashboard, name: string): Template => ({ id: newId("tpl"), name: name.trim().slice(0, 40) || d.name, tiles: d.tiles.map(({ id: _id, ...rest }) => { void _id; return rest; }) });
/** A unique name ("Savings Focus 2") so tabs are never confused. */
export function uniqueName(s: DashState, name: string): string {
  const base = name.trim() || "Dashboard"; const names = new Set(s.dashboards.map((d) => d.name.toLowerCase()));
  if (!names.has(base.toLowerCase())) return base;
  for (let i = 2; i < 100; i++) if (!names.has(`${base} ${i}`.toLowerCase())) return `${base} ${i}`;
  return `${base} ${Date.now() % 1000}`;
}
export const tileName = (t: DashTile) => (t.kind === "custom" ? t.cfg.title : catalogTile(t.key)?.name ?? "Tile");
/** Builder settings to start from when customizing / editing a built-in tile. */
export function customFromCatalog(key: string): TileConfig {
  const c = catalogTile(key);
  return cleanConfig({ title: c?.name ?? "Custom Tile", size: c?.size ?? "M", ...(c?.custom ?? {}), description: c?.desc ?? "" });
}
