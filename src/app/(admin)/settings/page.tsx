import { getEngagementTypes, getPickLists, getRoles, getTermOverrides } from "@/lib/data";
import { getClauseLibrary, getDocLookups, getOrgSettings } from "@/lib/docs/data";
import { supabaseServer } from "@/lib/supabase/server";
import { msConfig } from "@/lib/microsoft";
import type { OutlookStatus, SyncLogRow } from "@/components/settings/OutlookCard";
import type { Question } from "@/lib/types";
import { SettingsView } from "./SettingsView";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  const [roles, pickLists, types, qs, integ, log, termOverrides, org, library, lookups, svc] = await Promise.all([getRoles(), getPickLists(), getEngagementTypes(),
    sb.from("discovery_questions").select("*").order("section").order("sort_order"),
    sb.from("integrations").select("account_email, account_name, last_sync_at, last_result").eq("provider", "microsoft").eq("user_id", user?.id ?? "").maybeSingle(),
    sb.from("sync_log").select("id, at, direction, action, detail").order("at", { ascending: false }).limit(12),
    getTermOverrides(), getOrgSettings(), getClauseLibrary(), getDocLookups(), sb.from("services").select("id", { count: "exact", head: true }).eq("active", true)]);
  return <SettingsView roles={roles} pickLists={pickLists} types={types} questions={(qs.data ?? []) as Question[]}
    outlook={(integ.data as OutlookStatus) ?? null} outlookConfigured={msConfig().ok} syncLog={(log.data ?? []) as SyncLogRow[]}
    termOverrides={termOverrides} org={org} library={library} docTerms={lookups.terms} serviceCount={svc.count ?? 0} />;
}
