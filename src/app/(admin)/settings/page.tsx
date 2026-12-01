import { getEngagementTypes, getPickLists, getRoles, getTermOverrides } from "@/lib/data";
import { getClauseLibrary, getDocLookups, getDocTemplates, getOrgSettings } from "@/lib/docs/data";
import { supabaseServer } from "@/lib/supabase/server";
import { msConfig, tokensAllowMail, tokensAllowSend, unseal } from "@/lib/microsoft";
import type { OutlookStatus, SyncLogRow } from "@/components/settings/OutlookCard";
import type { Question } from "@/lib/types";
import { SettingsView } from "./SettingsView";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  const [roles, pickLists, types, qs, integ, log, termOverrides, org, library, lookups, svc, templates] = await Promise.all([getRoles(), getPickLists(), getEngagementTypes(),
    sb.from("discovery_questions").select("*").order("section").order("sort_order"),
    sb.from("integrations").select("account_email, account_name, last_sync_at, last_result, token_enc").eq("provider", "microsoft").eq("user_id", user?.id ?? "").maybeSingle(),
    sb.from("sync_log").select("id, at, direction, action, detail").order("at", { ascending: false }).limit(12),
    getTermOverrides(), getOrgSettings(), getClauseLibrary(), getDocLookups(), sb.from("services").select("id", { count: "exact", head: true }).eq("active", true), getDocTemplates(true)]);
  // Tokens never leave the server: only whether email/calendar reading is allowed.
  const ms = integ.data as (OutlookStatus & { token_enc?: string | null }) | null;
  const outlook: OutlookStatus = ms ? { account_email: ms.account_email, account_name: ms.account_name, last_sync_at: ms.last_sync_at, last_result: ms.last_result, configured: true, mail_granted: tokensAllowMail(unseal(ms.token_enc ?? null)), send_granted: tokensAllowSend(unseal(ms.token_enc ?? null)) } : null;
  return <SettingsView roles={roles} pickLists={pickLists} types={types} questions={(qs.data ?? []) as Question[]}
    outlook={outlook} outlookConfigured={msConfig().ok} syncLog={(log.data ?? []) as SyncLogRow[]}
    termOverrides={termOverrides} org={org} library={library} docTerms={lookups.terms} serviceCount={svc.count ?? 0} templates={templates} docLookups={lookups} />;
}
