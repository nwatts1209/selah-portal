"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import { WRITABLE } from "@/lib/forms";

type Result = { ok: true; id?: string } | { ok: false; error: string };

function clean(table: string, values: Record<string, unknown>) {
  const allowed = WRITABLE[table];
  if (!allowed) throw new Error("This kind of record can't be edited here.");
  const out: Record<string, unknown> = {};
  for (const k of allowed) if (k in values) out[k] = values[k] === "" ? null : values[k];
  return out;
}

function friendly(msg: string) {
  if (msg.includes("contacts_not_self_report")) return "A person can't report to themselves.";
  if (msg.includes("duplicate key")) return "That already exists.";
  if (msg.includes("row-level security")) return "Your account doesn't have permission to do that.";
  return msg;
}

export async function saveRecord(table: string, id: string | null, values: Record<string, unknown>): Promise<Result> {
  try {
    const sb = await supabaseServer();
    const data = clean(table, values);
    const q = id ? sb.from(table).update(data).eq("id", id).select("id").single() : sb.from(table).insert(data).select("id").single();
    const { data: row, error } = await q;
    if (error) return { ok: false, error: friendly(error.message) };
    revalidatePath("/", "layout");
    return { ok: true, id: row.id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Something went wrong." };
  }
}

export async function deleteRecord(table: string, id: string): Promise<Result> {
  if (!WRITABLE[table]) return { ok: false, error: "This kind of record can't be deleted here." };
  const sb = await supabaseServer();
  if (table === "files") {
    const { data } = await sb.from("files").select("storage_path").eq("id", id).maybeSingle();
    if (data?.storage_path) await sb.storage.from("company-files").remove([data.storage_path]);
  }
  const { error } = await sb.from(table).delete().eq("id", id);
  if (error) return { ok: false, error: friendly(error.message) };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function setContactRoles(contactId: string, roleIds: string[]): Promise<Result> {
  const sb = await supabaseServer();
  const { error: e1 } = await sb.from("contact_role_assignments").delete().eq("contact_id", contactId);
  if (e1) return { ok: false, error: friendly(e1.message) };
  if (roleIds.length) {
    const { error } = await sb.from("contact_role_assignments").insert(roleIds.map((role_id) => ({ contact_id: contactId, role_id })));
    if (error) return { ok: false, error: friendly(error.message) };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function signedFileUrl(path: string): Promise<string | null> {
  const sb = await supabaseServer();
  const { data } = await sb.storage.from("company-files").createSignedUrl(path, 60 * 10);
  return data?.signedUrl ?? null;
}

export async function saveAnswer(engagementId: string, questionId: string, value: unknown): Promise<Result> {
  const sb = await supabaseServer();
  const { error } = await sb.from("discovery_answers").upsert({ engagement_id: engagementId, question_id: questionId, value, updated_at: new Date().toISOString() });
  if (error) return { ok: false, error: friendly(error.message) };
  return { ok: true };
}
