import "server-only";
import { getSessionProfile } from "@/lib/supabase/server";

/** Signed-in admin or null. */
export async function requireAdmin() {
  const { sb, user, profile } = await getSessionProfile();
  if (!user || profile?.role !== "admin") return null;
  return { sb, user };
}
