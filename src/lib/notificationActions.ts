"use server";
import { revalidatePath } from "next/cache";
import { getSessionProfile } from "@/lib/supabase/server";

const KEYS = ["website_lead", "doc_opened", "doc_signed", "doc_completed", "link_expired", "email_failed", "portal_message", "portal_answer", "portal_approval", "portal_upload", "email_me"];

/** Saves which alerts show up in Notifications (and whether each is also emailed). */
export async function saveNotifyPrefs(prefs: Record<string, boolean>): Promise<{ ok: boolean; error?: string }> {
  const { sb, profile } = await getSessionProfile();
  if (!profile || profile.role !== "admin") return { ok: false, error: "Only admins can change alerts." };
  const clean = Object.fromEntries(KEYS.map((k) => [k, k === "email_me" ? prefs[k] === true : prefs[k] !== false]));
  const { error } = await sb.from("org_settings").update({ notify_prefs: clean }).eq("id", 1);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/notifications");
  return { ok: true };
}
