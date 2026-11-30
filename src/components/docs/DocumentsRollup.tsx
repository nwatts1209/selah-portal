import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { getDocRows } from "@/lib/docs/data";
import { todayIso } from "./format";
import { DocumentsRollupView } from "./DocumentsRollupView";

/**
 * Money rollup for one company or one engagement.
 *   <DocumentsRollup companyId={company.id} />
 *   <DocumentsRollup engagementId={engagement.id} />
 * Server component: loads its own data (admin/staff RLS applies).
 */
export async function DocumentsRollup({ companyId, engagementId }: { companyId?: string; engagementId?: string }) {
  if (!companyId && !engagementId) return null;
  const sb = await supabaseServer();
  let coId = companyId ?? null;
  if (!coId && engagementId) {
    const { data } = await sb.from("engagements").select("company_id").eq("id", engagementId).maybeSingle();
    coId = data?.company_id ?? null;
  }
  const [rows, { data: engs }, { data: co }] = await Promise.all([
    getDocRows(engagementId ? { engagementId } : { companyId: coId! }),
    coId ? sb.from("engagements").select("id, name").eq("company_id", coId).order("name") : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    coId ? sb.from("companies").select("id, name").eq("id", coId).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  return <DocumentsRollupView rows={rows} today={todayIso()} companyId={coId} engagementId={engagementId ?? null}
    companyName={co?.name ?? ""} engagements={(engs ?? []) as { id: string; name: string }[]} />;
}
