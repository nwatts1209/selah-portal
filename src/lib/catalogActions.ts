"use server";
import { revalidatePath } from "next/cache";
import { getSessionProfile } from "@/lib/supabase/server";
import { cleanRecipe, type PricingRecipe } from "@/lib/recipe";

type Result = { ok: true } | { ok: false; error: string };
const fail = (e: unknown): Result => ({ ok: false, error: e instanceof Error ? e.message : "Something went wrong." });

async function admin() {
  const { sb, profile } = await getSessionProfile();
  if (!profile || profile.role !== "admin") throw new Error("Only admins can change the catalog.");
  return sb;
}

/** Save an item's Pricing Recipe (null removes it). */
export async function saveRecipe(serviceId: string, recipe: PricingRecipe | null): Promise<Result> {
  try {
    const sb = await admin();
    const r = recipe ? cleanRecipe(recipe) : null;
    const patch: Record<string, unknown> = { pricing_recipe: r };
    if (r) Object.assign(patch, { price_min: r.fee_per_bill, default_rate: r.fee_per_bill, contingency_pct: r.share_pct, unit: "Bill" });
    const { error } = await sb.from("services").update(patch).eq("id", serviceId);
    if (error) throw new Error(error.message.includes("pricing_recipe") ? "Pricing recipes need the catalog update applied first." : error.message);
    revalidatePath("/services", "layout");
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** Save a package: its bundle price and the items inside (replaces the list). */
export async function savePackage(packageId: string, price: number | null, items: { item_id: string; qty: number }[]): Promise<Result> {
  try {
    const sb = await admin();
    const rows = items.filter((i) => i.item_id && i.item_id !== packageId)
      .map((i, sort) => ({ package_id: packageId, item_id: i.item_id, qty: Math.max(0.01, Number(i.qty) || 1), sort }));
    if (new Set(rows.map((r) => r.item_id)).size !== rows.length) throw new Error("Each item can be in a package once. Raise its quantity instead.");
    const p = price == null || !Number.isFinite(price) ? null : Math.max(0, Math.round(price * 100) / 100);
    const { error: e0 } = await sb.from("services").update({ package_price: p, price_min: p, default_rate: p }).eq("id", packageId);
    if (e0) throw new Error(e0.message.includes("package_price") ? "Packages need the catalog update applied first." : e0.message);
    const { error: e1 } = await sb.from("service_package_items").delete().eq("package_id", packageId);
    if (e1) throw new Error(e1.message);
    if (rows.length) {
      const { error: e2 } = await sb.from("service_package_items").insert(rows);
      if (e2) throw new Error(e2.message);
    }
    revalidatePath("/services", "layout");
    return { ok: true };
  } catch (e) { return fail(e); }
}
