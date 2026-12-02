import { redirect } from "next/navigation";
import { getSessionProfile } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Sends each person to their own home: admins and staff to the admin side, everyone else to the client portal. */
export default async function Root() {
  const { user, profile } = await getSessionProfile();
  if (!user) redirect("/login");
  redirect(profile && ["admin", "staff"].includes(profile.role) ? "/home" : "/portal");
}
