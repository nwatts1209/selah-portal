"use server";
import { getSessionProfile } from "@/lib/supabase/server";
import type { InkStroke } from "@/lib/ink";

export type Markup = { pages: Record<string, InkStroke[]>; checks: Record<string, "ok" | "problem">; bill_type: string | null };
/** `missing` = the 20261214_research_bench migration isn't applied yet. */
type Result = { ok: true } | { ok: false; missing?: boolean; error: string };

/** Saves the Pencil marks and checklist for one bill (Research Bench autosave). Admin only (RLS too). */
export async function saveMarkup(fileId: string, m: Markup): Promise<Result> {
  const { sb, profile } = await getSessionProfile();
  if (!profile || !["admin", "staff"].includes(profile.role)) return { ok: false, error: "Only the business can mark up bills." };
  // Keep the saved drawing a sensible size.
  const pages = Object.fromEntries(Object.entries(m.pages).slice(0, 30).map(([k, v]) => [k, v.slice(0, 600)]));
  const { error } = await sb.from("file_markups").upsert({ file_id: fileId, pages, checks: m.checks, bill_type: m.bill_type, updated_at: new Date().toISOString(), updated_by: profile.id });
  if (error) return { ok: false, missing: /does not exist|schema cache|Could not find/i.test(error.message), error: error.message };
  return { ok: true };
}
