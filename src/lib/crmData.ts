import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { getDocRows } from "@/lib/docs/data";
import type { DocRow } from "@/lib/docs/types";
import type { Finding, Task } from "@/lib/types";
import type { TouchSources } from "@/lib/relationship";
import type { ActionState } from "@/lib/nextActions";

/** Everything the CRM blocks need for one company (or every company when `companyId` is left out). Read-only. */
export type StageRow = { engagement_id: string; stage: string; entered_at: string };
export type SavingsRow = { id: string; engagement_id: string; vendor: string; status: string; was_monthly: number; now_monthly: number; created_at?: string | null };
export type CrmData = {
  sources: TouchSources; tasks: Task[]; docs: DocRow[]; history: StageRow[]; savings: SavingsRow[]; findings: Finding[];
  /** Saved Not Now / Done (empty until the pending migration is applied). */
  actionStates: ActionState[];
};

const since = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

/** Touches (emails, meetings, portal messages, notes, client uploads) from the last `days` days. */
export async function getTouchSources(scope: { companyId?: string; engagementIds?: string[]; days?: number } = {}): Promise<TouchSources> {
  const sb = await supabaseServer();
  const from = since(scope.days ?? 180);
  const ids = scope.engagementIds ?? [];
  let comms = sb.from("logged_communications").select("id, kind, contact_id, company_id, from_email, to_text, subject, occurred_at, created_at").gte("occurred_at", from);
  let meet = sb.from("engagement_meetings").select("id, company_id, engagement_id, title, attendees, scheduled_at, status").gte("scheduled_at", from);
  let msgs = sb.from("portal_messages").select("id, company_id, sender, author_name, created_at").gte("created_at", from);
  let notes = sb.from("research_notes").select("id, company_id, category, label, value, source, noted_on").gte("noted_on", from.slice(0, 10));
  let ups = sb.from("files").select("id, company_id, uploaded_by_name, created_at, file_role, name").eq("file_role", "Client Upload").gte("created_at", from);
  if (scope.companyId) {
    comms = comms.eq("company_id", scope.companyId);
    meet = ids.length ? meet.or(`company_id.eq.${scope.companyId},engagement_id.in.(${ids.join(",")})`) : meet.eq("company_id", scope.companyId);
    msgs = msgs.eq("company_id", scope.companyId); notes = notes.eq("company_id", scope.companyId); ups = ups.eq("company_id", scope.companyId);
  }
  const [c, m, p, n, u] = await Promise.all([comms, meet, msgs, notes, ups]);
  return { comms: (c.data ?? []) as TouchSources["comms"], meetings: (m.data ?? []) as TouchSources["meetings"], messages: (p.data ?? []) as TouchSources["messages"], notes: (n.data ?? []) as TouchSources["notes"], uploads: (u.data ?? []) as TouchSources["uploads"] };
}

/** Saved Next Best Action states. Returns [] when the table isn't there yet (pending migration). */
export async function getActionStates(): Promise<ActionState[]> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from("crm_action_states").select("action_key, state, until");
  return error ? [] : ((data ?? []) as ActionState[]);
}

export async function getCompanyCrm(companyId: string, engagementIds: string[]): Promise<CrmData> {
  const sb = await supabaseServer();
  const none = ["00000000-0000-0000-0000-000000000000"];
  const ids = engagementIds.length ? engagementIds : none;
  const [sources, docs, tk, hi, sv, fd, actionStates] = await Promise.all([
    getTouchSources({ companyId, engagementIds }),
    getDocRows({ companyId }),
    sb.from("engagement_tasks").select("*").in("engagement_id", ids).order("due_date", { ascending: true, nullsFirst: false }),
    sb.from("engagement_stage_history").select("engagement_id, stage, entered_at").in("engagement_id", ids),
    sb.from("savings_vendors").select("id, engagement_id, vendor, status, was_monthly, now_monthly, created_at").in("engagement_id", ids),
    sb.from("findings").select("*").in("engagement_id", ids),
    getActionStates(),
  ]);
  return { sources, docs, tasks: (tk.data ?? []) as Task[], history: (hi.data ?? []) as StageRow[], savings: (sv.data ?? []) as SavingsRow[], findings: (fd.data ?? []) as Finding[], actionStates };
}
