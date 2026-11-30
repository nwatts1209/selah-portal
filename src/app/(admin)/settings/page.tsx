import { getEngagementTypes, getPickLists, getRoles } from "@/lib/data";
import { supabaseServer } from "@/lib/supabase/server";
import type { CatalogService, Question } from "@/lib/types";
import { SettingsView } from "./SettingsView";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const sb = await supabaseServer();
  const [roles, pickLists, types, qs, svc] = await Promise.all([getRoles(), getPickLists(), getEngagementTypes(),
    sb.from("discovery_questions").select("*").order("section").order("sort_order"), sb.from("services").select("*").order("sort_order")]);
  return <SettingsView roles={roles} pickLists={pickLists} types={types} questions={(qs.data ?? []) as Question[]} services={(svc.data ?? []) as CatalogService[]} />;
}
