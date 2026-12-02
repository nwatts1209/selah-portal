"use server";
import { revalidatePath } from "next/cache";
import { getSessionProfile } from "@/lib/supabase/server";
import { linkProblem } from "./links";

type Result = { ok: true } | { ok: false; error: string };

/**
 * "Link To…": set the document this one was made from (sourceId), or clear it ("Remove Link", sourceId null).
 * Admins and staff only. Refuses links to itself or to one of its own descendants (that would make a loop).
 */
export async function linkDocument(id: string, sourceId: string | null): Promise<Result> {
  try {
    const s = await getSessionProfile();
    if (!s.user || !s.profile || !["admin", "staff"].includes(s.profile.role)) return { ok: false, error: "Only admins can link documents." };
    const { sb } = s;
    const { data: me } = await sb.from("documents").select("id, extras").eq("id", id).maybeSingle();
    if (!me) return { ok: false, error: "That document couldn't be found." };
    if (sourceId) {
      // Fresh read of every link so the loop check can't be fooled by a stale page.
      const { data: all, error } = await sb.from("documents").select("id, source_doc_id");
      if (error) return { ok: false, error: error.message };
      const problem = linkProblem((all ?? []) as { id: string; source_doc_id: string | null }[], id, sourceId);
      if (problem) return { ok: false, error: problem };
    }
    // A new link (or none) replaces any kept note of a deleted parent.
    const { source_number: _old, ...extras } = ((me.extras as Record<string, unknown> | null) ?? {});
    void _old;
    const { data, error } = await sb.from("documents").update({ source_doc_id: sourceId, extras }).eq("id", id).select("id");
    if (error) return { ok: false, error: error.message.includes("row-level security") ? "Your account doesn't have permission to do that." : error.message };
    if (!data?.length) return { ok: false, error: "Your account can't change that document." };
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Something went wrong." };
  }
}
