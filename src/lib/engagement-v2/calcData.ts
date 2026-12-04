import "server-only";
/**
 * Calculators tab data (admin only): saved calculations, comparisons, prefill sources and the internal share %.
 * Also keeps findings in step with choices clients made in the portal (clients can't write findings themselves).
 */
import { supabaseServer } from "@/lib/supabase/server";
import { getCalcDefaults } from "@/lib/tools/data";
import { calcById, type CalcDefaults, type Vals } from "@/lib/calculators";
import { ENGAGEMENT_CALCS, CALC_CATEGORY, prefillFor, sharePct, type BillRow, type DiscoveryAnswer, type Prefill } from "./calcModel";
import { buildComparison, comparisonFindingTitle, type CompareOption } from "./calcCompare";

export type CalcRow = {
  id: string; calc_key: string; title: string; label: string | null; inputs: Vals; notes_raw: string | null; notes_list: string[];
  annual_value: number | null; summary: string | null; created_at: string; updated_at: string;
  finding: { id: string; title: string } | null; proposal: { id: string; number: string | null } | null;
};
export type ComparisonRow = {
  id: string; calc_key: string; title: string | null; calc_ids: string[]; base_id: string | null; recommended_id: string | null;
  finding_id: string | null; sent_at: string | null; chosen_id: string | null; chosen_at: string | null; chosen_by: string | null; created_at: string;
};
export type CalcTabData = {
  engagementId: string; companyId: string; companyName: string; clientName: string; userName: string;
  defaults: CalcDefaults; sharePct: number; prefill: Record<string, Prefill>;
  calcs: CalcRow[]; comparisons: ComparisonRow[]; draftProposal: { id: string; number: string | null } | null;
  findings: Record<string, { id: string; title: string; status: string; annual_impact: number | null }>;
};

type Sb = Awaited<ReturnType<typeof supabaseServer>>;

/** Saved calculations as compare options. */
export const toOption = (c: Pick<CalcRow, "id" | "label" | "title" | "inputs" | "notes_list">): CompareOption =>
  ({ id: c.id, label: c.label?.trim() || c.title, inputs: c.inputs ?? {}, notes_list: c.notes_list ?? [] });

/**
 * When a client picked an option in the portal, the comparison's finding follows the choice: its title and yearly amount
 * become the chosen option's, and it's marked Approved (or Declined when they kept their current plan). Runs once per choice:
 * a finding already stamped with that choice time is left alone, so later manual edits stick.
 */
export async function syncChoices(sb: Sb, engagementId: string, comps: ComparisonRow[], calcs: CalcRow[], d: CalcDefaults): Promise<boolean> {
  let changed = false;
  for (const cc of comps) {
    if (!cc.chosen_id || !cc.chosen_at) continue;
    const calc = calcById(cc.calc_key);
    const opts = cc.calc_ids.map((id) => calcs.find((c) => c.id === id)).filter((c): c is CalcRow => !!c).map(toOption);
    const chosen = opts.find((o) => o.id === cc.chosen_id);
    if (!calc || !chosen || opts.length < 2) continue;
    const cmp = buildComparison(calc, d, opts, cc.base_id, cc.chosen_id);
    const keep = cc.chosen_id === cmp.baseId;
    const saves = keep ? 0 : Math.max(0, cmp.cols.find((c) => c.id === cc.chosen_id)?.saves ?? 0);
    const want = {
      title: comparisonFindingTitle(chosen.label, keep), annual_impact: saves, status: keep ? "Declined" : "Approved",
      client_decision: keep ? null : "approved", client_decided_at: cc.chosen_at, client_decided_by: cc.chosen_by,
    };
    if (cc.finding_id) {
      const { data: f } = await sb.from("findings").select("id, client_decided_at").eq("id", cc.finding_id).maybeSingle();
      if (f && f.client_decided_at && new Date(f.client_decided_at).getTime() === new Date(cc.chosen_at).getTime()) continue;
      if (f) { const { error } = await sb.from("findings").update(want).eq("id", f.id); if (!error) changed = true; continue; }
    }
    const { data: nf, error } = await sb.from("findings").insert({
      ...want, engagement_id: engagementId, category: CALC_CATEGORY[cc.calc_key] ?? null, comparison_id: cc.id, client_visible: true,
      description: `${cc.chosen_by ?? "The client"} chose ${chosen.label} from ${opts.length} options.`,
    }).select("id").single();
    if (!error && nf) { await sb.from("calc_comparisons").update({ finding_id: nf.id, updated_at: new Date().toISOString() }).eq("id", cc.id); changed = true; }
  }
  return changed;
}

export async function loadCalcTab(engagementId: string, companyId: string, userName: string): Promise<CalcTabData> {
  const sb = await supabaseServer();
  const q = () => Promise.all([
    sb.from("calculations").select("id, calc_key, title, label, inputs, notes_raw, notes_list, annual_value, summary, results, created_at, updated_at").eq("engagement_id", engagementId).order("created_at", { ascending: false }),
    sb.from("calc_comparisons").select("*").eq("engagement_id", engagementId).order("created_at", { ascending: false }),
    sb.from("findings").select("id, title, status, annual_impact, calculation_id, comparison_id").eq("engagement_id", engagementId),
  ]);
  const [eng, co, terms, qs, vendors, docs, defaults] = await Promise.all([
    sb.from("engagements").select("contingency_pct, primary_contact_id").eq("id", engagementId).maybeSingle(),
    sb.from("companies").select("name, employee_count").eq("id", companyId).maybeSingle(),
    sb.from("savings_terms").select("share_pct").eq("engagement_id", engagementId).maybeSingle(),
    sb.from("engagement_questions").select("prompt, saves_to, value, unit, field_type, status").eq("engagement_id", engagementId),
    sb.from("savings_vendors").select("vendor, category, was_monthly").eq("engagement_id", engagementId),
    sb.from("documents").select("id, number, status").eq("engagement_id", engagementId).eq("doc_type", "proposal").order("created_at", { ascending: false }),
    getCalcDefaults(),
  ]);
  let [calcsQ, compsQ, findQ] = await q();
  const shape = () => {
    const rows = (calcsQ.data ?? []) as (Omit<CalcRow, "finding" | "proposal"> & { results: Record<string, unknown> | null })[];
    const finds = (findQ.data ?? []) as { id: string; title: string; status: string; annual_impact: number | null; calculation_id: string | null; comparison_id: string | null }[];
    const calcs: CalcRow[] = rows.map(({ results, ...r }) => {
      const f = finds.find((x) => x.calculation_id === r.id);
      const p = (results?.proposal ?? null) as { id: string; number: string | null } | null;
      return { ...r, inputs: (r.inputs ?? {}) as Vals, notes_list: r.notes_list ?? [], annual_value: r.annual_value == null ? null : Number(r.annual_value), finding: f ? { id: f.id, title: f.title } : null, proposal: p?.id ? p : null };
    });
    return { calcs, comps: (compsQ.data ?? []) as ComparisonRow[], finds };
  };
  let s = shape();
  if (await syncChoices(sb, engagementId, s.comps, s.calcs, defaults)) { [calcsQ, compsQ, findQ] = await q(); s = shape(); }

  const answers: DiscoveryAnswer[] = ((qs.data ?? []) as (DiscoveryAnswer & { status: string })[]).filter((a) => a.status !== "not_needed" && a.value != null);
  const bills: BillRow[] = ((vendors.data ?? []) as BillRow[]).map((b) => ({ ...b, was_monthly: Number(b.was_monthly) || 0 }));
  const prefill: Record<string, Prefill> = {};
  for (const k of ENGAGEMENT_CALCS) prefill[k] = prefillFor(k, { answers, bills, employeeCount: co.data?.employee_count ?? null });
  const { data: contact } = eng.data?.primary_contact_id
    ? await sb.from("contacts").select("first_name, full_name").eq("id", eng.data.primary_contact_id).maybeSingle()
    : { data: null as { first_name: string | null; full_name: string | null } | null };
  const draft = ((docs.data ?? []) as { id: string; number: string | null; status: string }[]).find((x) => x.status === "Draft") ?? null;
  return {
    engagementId, companyId, companyName: co.data?.name ?? "", userName,
    clientName: contact?.first_name?.trim() || contact?.full_name?.trim()?.split(/\s+/)[0] || "The Client",
    defaults, sharePct: sharePct(eng.data?.contingency_pct, terms.data?.share_pct, defaults.share), prefill,
    calcs: s.calcs, comparisons: s.comps, draftProposal: draft ? { id: draft.id, number: draft.number } : null,
    findings: Object.fromEntries(s.finds.map((f) => [f.id, { id: f.id, title: f.title, status: f.status, annual_impact: f.annual_impact == null ? null : Number(f.annual_impact) }])),
  };
}
