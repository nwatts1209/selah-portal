import "server-only";
import { getSessionProfile } from "@/lib/supabase/server";

/** Signed-in admin or null. */
export async function requireAdmin() {
  const { sb, user, profile } = await getSessionProfile();
  if (!user || profile?.role !== "admin") return null;
  return { sb, user, profile };
}

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import crypto from "node:crypto";

/** True when the request carries the shared sync secret (used by the database timer and triggers). */
export function hasSyncSecret(given: string | null | undefined) {
  const s = process.env.SYNC_SECRET;
  if (!s || !given) return false;
  const a = Buffer.from(s), b = Buffer.from(given);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** A database session for the background sync (a dedicated admin user; row-level security still applies). */
export async function systemClient(): Promise<SupabaseClient | null> {
  const email = process.env.SYNC_BOT_EMAIL, password = process.env.SYNC_BOT_PASSWORD;
  if (!email || !password) return null;
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await sb.auth.signInWithPassword({ email, password });
  return error ? null : sb;
}
