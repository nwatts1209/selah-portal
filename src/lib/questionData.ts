import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import type { EngagementQuestion, LibraryQuestion, ServiceQuestion } from "@/lib/questions";

const num = (v: unknown) => (v == null || v === "" ? null : Number(v));

/** The whole Question Library (archived ones too) and every service's starting set. */
export async function getQuestionLibrary(): Promise<{ questions: LibraryQuestion[]; links: ServiceQuestion[] }> {
  const sb = await supabaseServer();
  const [{ data: q }, { data: l }] = await Promise.all([
    sb.from("discovery_questions").select("*").order("section").order("sort_order"),
    sb.from("service_questions").select("service_id, question_id, sort").order("sort"),
  ]);
  return {
    questions: (q ?? []).map((r) => ({ ...r, options: r.options ?? [], archived: !!r.archived, required: !!r.required, min_value: num(r.min_value), section: r.section || "General" })) as LibraryQuestion[],
    links: (l ?? []) as ServiceQuestion[],
  };
}

/** One engagement's questions, in order. */
export async function getEngagementQuestions(engagementId: string): Promise<EngagementQuestion[]> {
  const sb = await supabaseServer();
  const { data } = await sb.from("engagement_questions").select("*").eq("engagement_id", engagementId).order("sort").order("created_at");
  return (data ?? []).map((r) => ({ ...r, options: r.options ?? [], min_value: num(r.min_value) })) as EngagementQuestion[];
}
