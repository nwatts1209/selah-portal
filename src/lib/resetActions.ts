"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";

export type ResetCounts = Record<string, number>;
type Obj = { bucket: string; name: string };
type Raw = { counts: ResetCounts; objects: Obj[] };

/** What a reset would delete if these companies are kept. Runs the real reset inside a rolled-back savepoint. */
export async function previewReset(keep: string[]): Promise<{ ok: true; counts: ResetCounts; files: number } | { ok: false; error: string }> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("reset_test_data", { keep_company_ids: keep, dry_run: true });
  if (error) return { ok: false, error: error.message };
  const r = data as Raw;
  return { ok: true, counts: r.counts, files: r.objects.length };
}

/** Reset And Clear Test Data. Deletes the records first, then the stored files they pointed to. */
export async function runReset(keep: string[], confirm: string): Promise<{ ok: true; counts: ResetCounts; files: number; fileErrors: number } | { ok: false; error: string }> {
  if (confirm.trim() !== "RESET") return { ok: false, error: "Type RESET to confirm." };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("reset_test_data", { keep_company_ids: keep, dry_run: false, confirm: "RESET" });
  if (error) return { ok: false, error: error.message };
  const r = data as Raw;
  let fileErrors = 0;
  const byBucket = new Map<string, string[]>();
  for (const o of r.objects) byBucket.set(o.bucket, [...(byBucket.get(o.bucket) ?? []), o.name]);
  for (const [bucket, names] of byBucket) {
    for (let i = 0; i < names.length; i += 100) {
      const { error: e } = await sb.storage.from(bucket).remove(names.slice(i, i + 100));
      if (e) fileErrors += names.slice(i, i + 100).length;
    }
  }
  revalidatePath("/", "layout");
  return { ok: true, counts: r.counts, files: r.objects.length - fileErrors, fileErrors };
}
