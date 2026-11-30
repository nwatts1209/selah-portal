import { getSessionProfile } from "@/lib/supabase/server";
import { getCompanies, getContacts, getDocumentTotals, getEngagements, getEngagementTypes } from "@/lib/data";
import type { Meeting, Task } from "@/lib/types";
import { HomeView } from "./HomeView";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { sb, profile } = await getSessionProfile();
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const soon = new Date(start.getTime() + 14 * 864e5);
  const [engagements, types, companies, contacts, docs, tasks, meetings, findings] = await Promise.all([
    getEngagements(), getEngagementTypes(), getCompanies(), getContacts(), getDocumentTotals(),
    sb.from("engagement_tasks").select("*").neq("status", "Done").order("due_date", { ascending: true, nullsFirst: false }),
    sb.from("engagement_meetings").select("*").gte("scheduled_at", start.toISOString()).lte("scheduled_at", soon.toISOString()).neq("status", "Canceled").order("scheduled_at"),
    sb.from("findings").select("engagement_id, annual_impact, status"),
  ]);
  return <HomeView userName={profile?.full_name || profile?.email || ""} engagements={engagements} types={types} companies={companies} contacts={contacts}
    docs={docs} tasks={(tasks.data ?? []) as Task[]} meetings={(meetings.data ?? []) as Meeting[]} findings={findings.data ?? []} />;
}
