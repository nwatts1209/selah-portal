import { getSessionProfile } from "@/lib/supabase/server";
import { cleanRaw } from "@/lib/engagement-v2/dashboardData";
import { DashboardBoard } from "./DashboardBoard";

/**
 * Engagement page → Dashboard tab (server). Loads this engagement's rows with the signed-in admin's Supabase client
 * (row-level security applies), then hands them to the client board, which turns them into tiles.
 * A table that can't be read (e.g. a migration not applied yet) just gives that tile an empty state.
 */
export async function DashboardTab({ engagementId, companyId, userName }: { engagementId: string; companyId: string; userName: string }) {
  const { sb } = await getSessionProfile();
  const rows = async <T,>(q: PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> => { try { const { data, error } = await q; return error ? [] : data ?? []; } catch { return []; } };

  const [eng, terms, findings, documents, vendors, questions, meetings, comms, messages, stages] = await Promise.all([
    sb.from("engagements").select("id, name, fee_type, fee_amount, contingency_pct, start_date, target_end_date, estimated_savings, created_at").eq("id", engagementId).maybeSingle(),
    sb.from("savings_terms").select("share_pct, share_months").eq("engagement_id", engagementId).maybeSingle(),
    rows(sb.from("findings").select("id, title, category, status, annual_impact, one_time_cost, client_decision, client_decided_at, client_visible, created_at").eq("engagement_id", engagementId)),
    rows(sb.from("documents").select("id, number, doc_type, status, title, total, amount_paid, balance_due, issue_date, due_date, valid_until, extras, created_at").eq("engagement_id", engagementId)),
    rows(sb.from("savings_vendors").select("id, vendor, category, was_monthly, now_monthly, one_time_credit, status, verified_on, created_at").eq("engagement_id", engagementId)),
    rows(sb.from("engagement_questions").select("*").eq("engagement_id", engagementId)),
    rows(sb.from("engagement_meetings").select("id, title, meeting_type, scheduled_at, duration_minutes, status").eq("engagement_id", engagementId)),
    rows(sb.from("logged_communications").select("id, kind, subject, from_name, occurred_at").eq("engagement_id", engagementId).order("occurred_at", { ascending: false }).limit(50)),
    rows(sb.from("portal_messages").select("id, sender, author_name, body, created_at, engagement_id").eq("company_id", companyId)
      .or(`engagement_id.eq.${engagementId},engagement_id.is.null`).order("created_at", { ascending: false }).limit(50)),
    rows(sb.from("engagement_stage_history").select("stage, entered_at").eq("engagement_id", engagementId).order("entered_at")),
  ]);
  if (!eng.data) return <div className="empty-state">This dashboard couldn&apos;t load. Refresh the page to try again.</div>;

  const docIds = (documents as { id: string }[]).map((d) => d.id);
  const payments = docIds.length ? await rows(sb.from("document_payments").select("id, document_id, paid_on, amount").in("document_id", docIds)) : [];
  // Today in the business's day (same zone the e-sign pages use), not the server's UTC day, so "days left" matches what Nathan sees.
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });

  const raw = cleanRaw({ today, engagement: eng.data as Record<string, unknown>, terms: terms.data, findings, documents, payments, vendors, questions, meetings, comms, messages, stages });
  return <DashboardBoard raw={raw} engagementId={engagementId} userName={userName} />;
}
