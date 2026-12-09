import { getCompanyLites, getContacts, getEngagements, getEngagementTypes, getPickLists, getRoles } from "@/lib/data";
import { supabaseServer } from "@/lib/supabase/server";
import { EngagementsView } from "./EngagementsView";

export const dynamic = "force-dynamic";

export default async function EngagementsPage({ searchParams }: { searchParams: Promise<{ stage?: string; new?: string; company?: string; type?: string; calc?: string }> }) {
  const sp = await searchParams;
  const sb = await supabaseServer();
  const [engagements, types, companies, contacts, pickLists, findings, tasks, roles, hist] = await Promise.all([
    getEngagements(), getEngagementTypes(), getCompanyLites(), getContacts(), getPickLists(),
    sb.from("findings").select("engagement_id, annual_impact, status"),
    sb.from("engagement_tasks").select("id, title, engagement_id, status, due_date, client_action"), getRoles(),
    sb.from("engagement_stage_history").select("engagement_id, stage, entered_at"),
  ]);
  return <EngagementsView engagements={engagements} types={types} companies={companies} contacts={contacts} roles={roles} pickLists={pickLists}
    findings={findings.data ?? []} tasks={tasks.data ?? []} initialStage={sp.stage ?? null} openNew={sp.new === "1"} newCompany={sp.company ?? null} newType={sp.type ?? null} fromCalc={sp.calc ?? null} history={hist.data ?? []} />;
}
