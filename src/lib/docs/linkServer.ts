import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Before documents are deleted: every document made from one of them (and not being deleted too) keeps the
 * parent's number in extras.source_number, because source_doc_id clears itself (ON DELETE SET NULL).
 * Best effort: a failure here never blocks the delete.
 */
export async function keepSourceNumbers(sb: SupabaseClient, ids: string[]): Promise<void> {
  if (!ids.length) return;
  try {
    const gone = new Set(ids);
    const [{ data: parents }, { data: kids }] = await Promise.all([
      sb.from("documents").select("id, number").in("id", ids),
      sb.from("documents").select("id, source_doc_id, extras").in("source_doc_id", ids),
    ]);
    const num = new Map((parents ?? []).map((p) => [p.id as string, p.number as string | null]));
    await Promise.all((kids ?? []).filter((k) => !gone.has(k.id) && num.get(k.source_doc_id)).map((k) =>
      sb.from("documents").update({ extras: { ...((k.extras as Record<string, unknown> | null) ?? {}), source_number: num.get(k.source_doc_id) } }).eq("id", k.id)));
  } catch { /* keep going: the delete matters more than the note */ }
}
