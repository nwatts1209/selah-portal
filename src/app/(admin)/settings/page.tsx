import { getEngagementTypes, getPickLists, getRoles, getTermOverrides } from "@/lib/data";
import { getClauseLibrary, getDocLookups, getDocTemplates, getOrgSettings } from "@/lib/docs/data";
import { supabaseServer } from "@/lib/supabase/server";
import { msConfig, unseal } from "@/lib/microsoft";
import { hasScope, mailAndCalendarGranted, sendGranted } from "@/lib/comms";
import type { EmailAccountView, SyncLogRow } from "@/components/settings/EmailAccountsCard";
import type { Question } from "@/lib/types";
import { SettingsView } from "./SettingsView";
import type { DeletionLogRow } from "@/components/settings/DeletionLog";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  const [roles, pickLists, types, qs, integ, log, termOverrides, org, library, lookups, svc, templates, dels, cos] = await Promise.all([getRoles(), getPickLists(), getEngagementTypes(),
    sb.from("discovery_questions").select("*").order("section").order("sort_order"),
    sb.from("integrations").select("id, account_email, account_name, display_name, color, contacts_sync, comms_enabled, last_sync_at, last_result, token_enc, created_at").eq("provider", "microsoft").eq("user_id", user?.id ?? "")
      .order("contacts_sync", { ascending: false }).order("created_at", { ascending: true }),
    sb.from("sync_log").select("id, at, direction, action, detail").order("at", { ascending: false }).limit(12),
    getTermOverrides(), getOrgSettings(), getClauseLibrary(), getDocLookups(), sb.from("services").select("id", { count: "exact", head: true }).eq("active", true), getDocTemplates(true),
    sb.from("deletion_log").select("id, at, user_email, table_name, label, tier, action, reason, kept_files").order("at", { ascending: false }).limit(500),
    sb.from("companies").select("id, name, contacts(count)").is("deleted_at", null).order("name")]);
  // Tokens never leave the server: only what each account is allowed to do.
  type Row = { id: string; account_email: string | null; account_name: string | null; display_name: string | null; color: string | null; contacts_sync: boolean; comms_enabled: boolean; last_sync_at: string | null; last_result: string | null; token_enc: string | null };
  const emailAccounts: EmailAccountView[] = ((integ.data ?? []) as Row[]).map((r) => {
    const scope = unseal(r.token_enc)?.scope;
    return {
      id: r.id, email: r.account_email, name: r.account_name, displayName: r.display_name, color: r.color, contactsSync: r.contacts_sync, commsEnabled: r.comms_enabled,
      lastSyncAt: r.last_sync_at, lastResult: r.last_result, mailGranted: mailAndCalendarGranted(scope),
      calendarGranted: hasScope(scope, "Calendars.Read"), sendGranted: sendGranted(scope),
    };
  });
  return <SettingsView roles={roles} pickLists={pickLists} types={types} questions={(qs.data ?? []) as Question[]}
    emailAccounts={emailAccounts} outlookConfigured={msConfig().ok} syncLog={(log.data ?? []) as SyncLogRow[]}
    termOverrides={termOverrides} org={org} library={library} docTerms={lookups.terms} serviceCount={svc.count ?? 0} templates={templates} docLookups={lookups} deletionLog={(dels.data ?? []) as DeletionLogRow[]}
    resetCompanies={((cos.data ?? []) as { id: string; name: string; contacts: { count: number }[] }[]).map((c) => ({ id: c.id, name: c.name, contacts: c.contacts?.[0]?.count ?? 0 }))} />;
}
