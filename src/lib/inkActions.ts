"use server";
import { revalidatePath } from "next/cache";
import { getSessionProfile } from "@/lib/supabase/server";
import type { InkStroke } from "@/lib/ink";

/** `missing` = the 20261213_ink_notes migration isn't applied yet. */
type Result = { ok: true; id: string; taskId: string | null } | { ok: false; missing?: boolean; error: string };
const isMissing = (msg: string) => /does not exist|schema cache|Could not find/i.test(msg);

export type InkNoteInput = {
  kind: "Note" | "Task"; body: string; strokes: InkStroke[];
  companyId: string | null; contactId: string | null; engagementId: string | null; due: string | null; amount: number | null;
};

/** Saves a Quick Capture note. A Task with an engagement also becomes a task on that engagement. Admin only (RLS too). */
export async function saveInkNote(n: InkNoteInput): Promise<Result> {
  const { sb, profile } = await getSessionProfile();
  if (!profile || !["admin", "staff"].includes(profile.role)) return { ok: false, error: "Only the business can save notes." };
  const body = n.body.trim();
  if (!body && !n.strokes.length) return { ok: false, error: "Write something first." };
  let taskId: string | null = null;
  if (n.kind === "Task" && n.engagementId) {
    const title = (body.split(/\n/)[0] || "Pencil Note").slice(0, 200);
    const { data, error } = await sb.from("engagement_tasks").insert({ engagement_id: n.engagementId, title, due_date: n.due }).select("id").single();
    if (error) return { ok: false, error: error.message };
    taskId = data.id as string;
  }
  const { data, error } = await sb.from("ink_notes").insert({
    kind: n.kind, body, strokes: n.strokes.slice(0, 400), company_id: n.companyId, contact_id: n.contactId,
    engagement_id: n.engagementId, due_date: n.due, amount: n.amount, task_id: taskId,
  }).select("id").single();
  if (error) {
    if (taskId) await sb.from("engagement_tasks").delete().eq("id", taskId); // keep things tidy if the note itself failed
    return { ok: false, missing: isMissing(error.message), error: error.message };
  }
  revalidatePath("/", "layout");
  return { ok: true, id: data.id as string, taskId };
}

export async function deleteInkNote(id: string): Promise<{ ok: boolean; error?: string }> {
  const { sb, profile } = await getSessionProfile();
  if (!profile || !["admin", "staff"].includes(profile.role)) return { ok: false, error: "Only the business can delete notes." };
  const { error } = await sb.from("ink_notes").delete().eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}
