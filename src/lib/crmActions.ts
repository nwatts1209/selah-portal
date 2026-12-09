"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import { saveRecord } from "@/lib/actions";

/** `missing` = the pending migration (20261212_crm_actions_and_pins) isn't applied yet, so the page keeps it for this session only. */
type Result = { ok: true } | { ok: false; missing?: boolean; error: string };
const isMissing = (msg: string) => /does not exist|schema cache|Could not find/i.test(msg);

/** Next Best Action: "Not Now" (snoozed until a date) or "Done". */
export async function setActionState(key: string, state: "done" | "snoozed", until: string | null): Promise<Result> {
  const sb = await supabaseServer();
  const { error } = await sb.from("crm_action_states").upsert({ action_key: key, state, until, updated_at: new Date().toISOString() }, { onConflict: "action_key" });
  if (error) return { ok: false, missing: isMissing(error.message), error: error.message };
  return { ok: true };
}

/** Pin / unpin a file (Pinned Files card). */
export async function setFilePinned(id: string, pinned: boolean): Promise<Result> {
  const sb = await supabaseServer();
  const { error } = await sb.from("files").update({ pinned }).eq("id", id);
  if (error) return { ok: false, missing: isMissing(error.message), error: error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Quick Log: a call, email, meeting or note, saved as a note on the company (category = the type, source = Quick Log). */
export async function quickLog(x: { companyId: string; engagementId?: string | null; type: "Call" | "Email" | "Meeting" | "Note"; text: string; who?: string | null; today: string }): Promise<Result> {
  const text = x.text.trim();
  if (!text) return { ok: false, error: "Write what happened first." };
  const label = x.who ? `${x.type} With ${x.who}` : `${x.type} Logged`;
  const r = await saveRecord("research_notes", null, { company_id: x.companyId, engagement_id: x.engagementId ?? null, category: x.type, label, value: text.slice(0, 2000), source: "Quick Log", noted_on: x.today });
  return r.ok ? { ok: true } : { ok: false, error: r.error };
}

/** Tasks card checkbox. */
export async function setTaskDone(id: string, done: boolean): Promise<Result> {
  const r = await saveRecord("engagement_tasks", id, { status: done ? "Done" : "To Do" });
  return r.ok ? { ok: true } : { ok: false, error: r.error };
}
