import { getSessionProfile } from "@/lib/supabase/server";
import type { NotifyPrefs } from "@/lib/notifications";
import { NotificationsView } from "./NotificationsView";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const { sb } = await getSessionProfile();
  const { data } = await sb.from("org_settings").select("notify_prefs").eq("id", 1).maybeSingle();
  return <NotificationsView prefs={(data?.notify_prefs ?? {}) as NotifyPrefs} />;
}
