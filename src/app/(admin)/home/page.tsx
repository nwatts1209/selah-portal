import { getSessionProfile } from "@/lib/supabase/server";
import { getCompanies, getContacts, getDocumentTotals, getEngagements, getEngagementTypes } from "@/lib/data";
import type { Meeting, Task } from "@/lib/types";
import type { InkNote } from "@/lib/ink";
import { HomeView } from "./HomeView";
import { StudioHome } from "./StudioHome";
import { StudioSwitch } from "@/components/studio/Studio";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { sb, profile } = await getSessionProfile();
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const soon = new Date(start.getTime() + 14 * 864e5);
  const [engagements, types, companies, contacts, docs, tasks, meetings, findings, inks] = await Promise.all([
    getEngagements(), getEngagementTypes(), getCompanies(), getContacts(), getDocumentTotals(),
    sb.from("engagement_tasks").select("*").neq("status", "Done").order("due_date", { ascending: true, nullsFirst: false }),
    sb.from("engagement_meetings").select("*").gte("scheduled_at", start.toISOString()).lte("scheduled_at", soon.toISOString()).neq("status", "Canceled").order("scheduled_at"),
    sb.from("findings").select("engagement_id, annual_impact, status, created_at"),
    sb.from("ink_notes").select("*").order("created_at", { ascending: false }).limit(30), // errors (ignored) until the Phase 4 migration is applied
  ]);
  const userName = profile?.full_name || profile?.email || "";
  const t = (tasks.data ?? []) as Task[], m = (meetings.data ?? []) as Meeting[], f = findings.data ?? [];
  // iPad Studio gets its own Home (DESIGN.md section 11); every other layout keeps the regular one.
  return <StudioSwitch
    studio={<StudioHome userName={userName} engagements={engagements} companies={companies} contacts={contacts} docs={docs} tasks={t} meetings={m} findings={f} inkNotes={inks.error ? null : (inks.data ?? []) as InkNote[]} />}
    standard={<HomeView userName={userName} engagements={engagements} types={types} companies={companies} contacts={contacts} docs={docs} tasks={t} meetings={m} findings={f} />} />;
}
