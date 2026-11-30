import { notFound } from "next/navigation";
import { getSessionProfile } from "@/lib/supabase/server";
import { getCompanyLites, getContacts, getEngagementTypes, getPickLists } from "@/lib/data";
import type { Company, Engagement, FileRow, Finding, Meeting, Question, Task } from "@/lib/types";
import { EngagementView } from "./EngagementView";
import type { LoggedComm } from "@/components/crm/EngagementComms";
import { DocumentsRollup } from "@/components/docs/DocumentsRollup";

export const dynamic = "force-dynamic";

export default async function EngagementPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params; const { tab } = await searchParams;
  const { sb, profile } = await getSessionProfile();
  const { data: e } = await sb.from("engagements").select("*").eq("id", id).maybeSingle();
  if (!e) notFound();
  const eng = e as Engagement;
  const [{ data: company }, types, companies, contacts, pickLists, qs, ans, fnd, tsk, mtg, fls, hist, comms] = await Promise.all([
    sb.from("companies").select("*").eq("id", eng.company_id).maybeSingle(),
    getEngagementTypes(), getCompanyLites(), getContacts(), getPickLists(),
    eng.engagement_type_id ? sb.from("discovery_questions").select("*").eq("engagement_type_id", eng.engagement_type_id).order("sort_order") : Promise.resolve({ data: [] }),
    sb.from("discovery_answers").select("question_id, value, updated_at").eq("engagement_id", id),
    sb.from("findings").select("*").eq("engagement_id", id).order("sort_order").order("created_at"),
    sb.from("engagement_tasks").select("*").eq("engagement_id", id).order("sort_order").order("created_at"),
    sb.from("engagement_meetings").select("*").eq("engagement_id", id).order("scheduled_at", { ascending: false }),
    sb.from("files").select("*").eq("engagement_id", id).order("created_at", { ascending: false }),
    sb.from("engagement_stage_history").select("stage, entered_at").eq("engagement_id", id).order("entered_at"),
    sb.from("logged_communications").select("id, kind, outlook_id, subject, from_name, from_email, to_text, occurred_at, body_html, preview, web_link, meeting_id, created_at").eq("engagement_id", id).order("occurred_at", { ascending: false }),
  ]);
  return (
    <EngagementView engagement={eng} company={company as Company} types={types} companies={companies} contacts={contacts} pickLists={pickLists}
      questions={(qs.data ?? []) as Question[]} answers={(ans.data ?? []) as { question_id: string; value: unknown; updated_at: string }[]}
      stageHistory={(hist.data ?? []) as { stage: string; entered_at: string }[]} findings={(fnd.data ?? []) as Finding[]} tasks={(tsk.data ?? []) as Task[]} meetings={(mtg.data ?? []) as Meeting[]} files={(fls.data ?? []) as FileRow[]}
      comms={(comms.data ?? []) as LoggedComm[]} tab={tab ?? "overview"} userName={profile?.full_name || profile?.email || ""}
      docsRollup={tab === "documents" ? <DocumentsRollup engagementId={id} /> : null} />
  );
}
