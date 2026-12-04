"use server";
/**
 * Client Portal writes. Each one calls a client_* database function with the signed-in person's own session;
 * the database checks that the record belongs to their company. Errors come back as short, friendly sentences.
 */
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";

export type PortalResult = { ok: true; id?: string } | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAFE_DB_MESSAGE = /^(Please |That |The upload|Write a message|Not signed in|Pick one)/;

function friendly(message: string | undefined): string {
  if (message && SAFE_DB_MESSAGE.test(message)) return message.replace(/^Not signed in to the client portal\.?/, "Your sign-in has expired. Please sign in again.");
  if (message && /JWT|auth/i.test(message)) return "Your sign-in has expired. Please sign in again.";
  return "Something went wrong. Please try again.";
}

async function call(fn: string, args: Record<string, unknown>, refresh = true): Promise<PortalResult> {
  try {
    const sb = await supabaseServer();
    const { data, error } = await sb.rpc(fn, args);
    if (error) return { ok: false, error: friendly(error.message) };
    if (refresh) revalidatePath("/portal", "layout");
    const id = (data as { id?: string } | null)?.id;
    return id ? { ok: true, id } : { ok: true };
  } catch {
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

/** Saves (or clears, with null / "" / []) one answer. */
export async function answerQuestion(id: string, value: unknown): Promise<PortalResult> {
  if (!UUID.test(id)) return { ok: false, error: "That question could not be found." };
  // Not refreshed: the page keeps its own copy while someone types, so their cursor never jumps.
  return call("client_answer", { p_id: id, p_value: value ?? null }, false);
}

export async function approveSaving(id: string): Promise<PortalResult> {
  if (!UUID.test(id)) return { ok: false, error: "That saving can no longer be approved." };
  return call("client_approve_finding", { p_id: id });
}

/** Records which option the client picked in a comparison Nathan sent (client_choose_option checks it's theirs). */
export async function chooseOption(comparisonId: string, optionId: string): Promise<PortalResult> {
  if (!UUID.test(comparisonId) || !UUID.test(optionId)) return { ok: false, error: "That choice can no longer be made." };
  return call("client_choose_option", { p_comparison: comparisonId, p_choice: optionId });
}

export async function sendMessage(body: string, engagementId: string | null, fileIds: string[]): Promise<PortalResult> {
  const text = (body ?? "").trim();
  if (!text) return { ok: false, error: "Write a message first." };
  if (text.length > 5000) return { ok: false, error: "That message is too long. Please split it in two." };
  return call("client_send_message", {
    p_body: text, p_engagement: engagementId && UUID.test(engagementId) ? engagementId : null,
    p_file_ids: (fileIds ?? []).filter((f) => UUID.test(f)),
  });
}

export async function markMessagesRead(): Promise<PortalResult> {
  return call("client_mark_read", {});
}

/** Records a file the browser already uploaded to <company id>/client/… */
export async function addUploadedFile(f: { name: string; path: string; mime: string | null; size: number; requestId?: string | null; engagementId?: string | null }): Promise<PortalResult> {
  return call("client_add_file", {
    p_name: (f.name ?? "").slice(0, 200), p_path: f.path, p_mime: f.mime || null, p_size: Math.max(0, Math.round(f.size || 0)),
    p_request: f.requestId && UUID.test(f.requestId) ? f.requestId : null,
    p_engagement: f.engagementId && UUID.test(f.engagementId) ? f.engagementId : null,
  });
}

/** Asks the server to load fresh data (used after a file-type answer). */
export async function refreshPortal(): Promise<void> {
  revalidatePath("/portal", "layout");
}
