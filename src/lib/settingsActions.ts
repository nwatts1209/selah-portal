"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import { DEFAULT_TERMS, setTermOverrides, type TermKey, type TermOverride } from "@/lib/terms";

type Result = { ok: true } | { ok: false; error: string };

/** Save App Terms. Only forms that differ from the automatic value are stored; a row with nothing left is removed. */
export async function saveTerms(rows: Record<string, TermOverride>): Promise<Result> {
  const sb = await supabaseServer();
  const upserts: Record<string, unknown>[] = []; const clear: string[] = [];
  for (const [key, o] of Object.entries(rows)) {
    if (!(key in DEFAULT_TERMS)) continue;
    const base = DEFAULT_TERMS[key as TermKey];
    const std = o.standard?.trim(); const keep = (v?: string) => (v && v.trim() ? v.trim() : null);
    const row = { key, standard: std && std !== base.standard ? std : null, plural: keep(o.plural), possessive: keep(o.possessive), plural_possessive: keep(o.pluralPossessive), in_sentence: keep(o.inSentence), short: keep(o.short), updated_at: new Date().toISOString() };
    if (Object.entries(row).every(([k, v]) => k === "key" || k === "updated_at" || v === null)) clear.push(key); else upserts.push(row);
  }
  if (upserts.length) { const { error } = await sb.from("app_terms").upsert(upserts); if (error) return { ok: false, error: error.message }; }
  if (clear.length) { const { error } = await sb.from("app_terms").delete().in("key", clear); if (error) return { ok: false, error: error.message }; }
  const { data } = await sb.from("app_terms").select("key, standard, plural, possessive, plural_possessive, in_sentence, short");
  const map: Record<string, TermOverride> = {};
  for (const r of data ?? []) map[r.key] = { standard: r.standard ?? undefined, plural: r.plural ?? undefined, possessive: r.possessive ?? undefined, pluralPossessive: r.plural_possessive ?? undefined, inSentence: r.in_sentence ?? undefined, short: r.short ?? undefined };
  setTermOverrides(map);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Remove one option from a pick list. */
export async function removePickListItem(listKey: string, value: string): Promise<Result> {
  const sb = await supabaseServer();
  const { error } = await sb.from("pick_list_items").delete().eq("list_key", listKey).eq("value", value);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}
