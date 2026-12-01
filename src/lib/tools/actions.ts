"use server";
import { revalidatePath } from "next/cache";
import { getSessionProfile } from "@/lib/supabase/server";
import { calcById, type Vals } from "@/lib/calculators";

type Result = { ok: true; id: string; status: string } | { ok: false; error: string };
async function admin() {
  const { sb, profile } = await getSessionProfile();
  if (!profile || profile.role !== "admin") throw new Error("Only admins can save calculations.");
  return sb;
}
const fail = (e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : "Something went wrong." });

/**
 * Saves a calculator result to a company. With an engagement it's attached there; without one (and when the calculator
 * points to a service) it becomes a Recommended Solution on the company profile.
 */
export async function saveCalculation(input: {
  id?: string | null; companyId: string; engagementId: string | null; calcKey: string; title: string;
  inputs: Vals; results: { title: string; value: string }[]; summary: string; annualValue: number | null;
}): Promise<Result> {
  try {
    const sb = await admin();
    const calc = calcById(input.calcKey);
    if (!calc) throw new Error("Unknown calculator.");
    if (!input.companyId) throw new Error("Pick a company.");
    const status = input.engagementId ? "Attached" : calc.suggests ? "Recommended" : "Saved";
    const row = {
      company_id: input.companyId, engagement_id: input.engagementId || null, calc_key: calc.id, title: input.title.trim() || calc.name,
      summary: input.summary, annual_value: input.annualValue == null || !Number.isFinite(input.annualValue) ? null : Math.round(input.annualValue * 100) / 100,
      suggested_type: calc.suggests, inputs: input.inputs, results: { kpis: input.results }, status, updated_at: new Date().toISOString(),
    };
    const q = input.id ? sb.from("calculations").update(row).eq("id", input.id).select("id").single() : sb.from("calculations").insert(row).select("id").single();
    const { data, error } = await q;
    if (error) throw new Error(error.message.includes("calculations") ? "Saving calculations isn't switched on yet (database update pending)." : error.message);
    revalidatePath("/tools"); revalidatePath(`/companies/${input.companyId}`);
    if (input.engagementId) revalidatePath(`/engagements/${input.engagementId}`);
    return { ok: true, id: data.id, status };
  } catch (e) { return fail(e); }
}

export async function setCalculationStatus(id: string, status: "Dismissed" | "Recommended"): Promise<{ ok: boolean; error?: string }> {
  try {
    const sb = await admin();
    const { data, error } = await sb.from("calculations").update({ status, updated_at: new Date().toISOString() }).eq("id", id).select("company_id").single();
    if (error) throw new Error(error.message);
    revalidatePath(`/companies/${data.company_id}`); revalidatePath("/tools");
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** After "Start Engagement" from a recommendation: link the calculation to the new engagement. */
export async function linkCalculation(id: string, engagementId: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const sb = await admin();
    const { data, error } = await sb.from("calculations").update({ engagement_id: engagementId, status: "Engagement Started", updated_at: new Date().toISOString() }).eq("id", id).select("company_id").single();
    if (error) throw new Error(error.message);
    revalidatePath(`/companies/${data.company_id}`); revalidatePath(`/engagements/${engagementId}`); revalidatePath("/tools");
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function deleteCalculation(id: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const sb = await admin();
    const { error } = await sb.from("calculations").delete().eq("id", id);
    if (error) throw new Error(error.message);
    revalidatePath("/tools");
    return { ok: true };
  } catch (e) { return fail(e); }
}
