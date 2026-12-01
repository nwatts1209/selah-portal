import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { getOrgSettings } from "@/lib/docs/data";
import { company } from "@/lib/company";
import type { CalcDefaults } from "@/lib/calculators";

/** A calculation saved to a company (Recommended Solution) or attached to an engagement. Internal only. */
export type SavedCalc = {
  id: string; company_id: string; engagement_id: string | null; calc_key: string; title: string; summary: string | null;
  annual_value: number | null; suggested_type: string | null; inputs: Record<string, number | string>; status: string; created_at: string; updated_at: string;
  company_name?: string; engagement_name?: string | null;
};

const n = (v: unknown, fb: number) => { const x = Number(v); return Number.isFinite(x) ? x : fb; };

/** Calculator starting values from Settings (bill audit terms, national average card rate). */
export async function getCalcDefaults(): Promise<CalcDefaults> {
  const org = await getOrgSettings() as unknown as Record<string, unknown>;
  return {
    cardRate: n(org.default_card_rate, 2.75), feePerBill: n(org.default_review_fee, 500), share: n(org.default_savings_share, 40),
    months: Math.max(1, Math.round(n(org.default_share_months, 24))), upfrontDiscount: n(org.default_upfront_discount, 5),
    companyShort: company().name.split(/\s+/)[0] || "You",
  };
}

type Row = SavedCalc & { companies?: { name: string } | { name: string }[] | null; engagements?: { name: string } | { name: string }[] | null };
const one = <T,>(x: T | T[] | null | undefined) => (Array.isArray(x) ? x[0] : x) ?? null;
const clean = (r: Row): SavedCalc => {
  const { companies, engagements, ...rest } = r;
  return { ...rest, annual_value: r.annual_value == null ? null : Number(r.annual_value), company_name: one(companies)?.name, engagement_name: one(engagements)?.name ?? null };
};

/** Saved calculations: all (Tools page), one company's, or one engagement's. */
export async function getSavedCalcs(scope: { companyId?: string; engagementId?: string; limit?: number } = {}): Promise<SavedCalc[]> {
  const sb = await supabaseServer();
  let q = sb.from("calculations").select("*, companies(name), engagements(name)").order("created_at", { ascending: false });
  if (scope.companyId) q = q.eq("company_id", scope.companyId);
  if (scope.engagementId) q = q.eq("engagement_id", scope.engagementId);
  if (scope.limit) q = q.limit(scope.limit);
  const { data, error } = await q;
  if (error) return []; // table not there yet, or no access
  return ((data ?? []) as Row[]).map(clean);
}

export async function getSavedCalc(id: string): Promise<SavedCalc | null> {
  const sb = await supabaseServer();
  const { data } = await sb.from("calculations").select("*, companies(name), engagements(name)").eq("id", id).maybeSingle();
  return data ? clean(data as Row) : null;
}
