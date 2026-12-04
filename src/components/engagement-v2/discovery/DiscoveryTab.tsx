import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { getContacts, getPickLists } from "@/lib/data";
import { term } from "@/lib/terms";
import { getAudienceChoices, getEngagementQuestions, getQuestionLibrary } from "@/lib/questionData";
import type { FileRequest } from "@/components/portal-admin/PortalPanels";
import { DiscoveryView, type DiscoveryData } from "./DiscoveryView";

/**
 * Engagement page v2 → Discovery tab (server). Loads this engagement's questions, the Question Library, Who Answers
 * choices, file requests and the client's people, then renders the interactive tab.
 */
export async function DiscoveryTab({ engagementId, companyId, userName }: { engagementId: string; companyId: string; userName: string }) {
  const sb = await supabaseServer();
  const [questions, lib, audienceChoices, freq, files, contacts, pickLists, eng, co, esv] = await Promise.all([
    getEngagementQuestions(engagementId), getQuestionLibrary(), getAudienceChoices(),
    sb.from("file_requests").select("*").eq("engagement_id", engagementId).order("sort").order("created_at"),
    sb.from("files").select("id, name").eq("engagement_id", engagementId),
    getContacts(companyId), getPickLists(),
    sb.from("engagements").select("primary_contact_id, engagement_type_id, service_id").eq("id", engagementId).maybeSingle(),
    sb.from("companies").select("name").eq("id", companyId).maybeSingle(),
    sb.from("engagement_services").select("sort, services(name)").eq("engagement_id", engagementId).order("sort"),
  ]);
  // Where Load Starting Questions copies from: the engagement's services, else its engagement type.
  type Named = { name: string } | { name: string }[] | null;
  const svcNames = (esv.data ?? []).map((r) => { const s = r.services as Named; return (Array.isArray(s) ? s[0] : s)?.name; }).filter((x): x is string => !!x);
  let sourceName: string | null = svcNames.join(", ") || null;
  if (!sourceName && eng.data?.service_id) sourceName = ((await sb.from("services").select("name").eq("id", eng.data.service_id).maybeSingle()).data as { name: string } | null)?.name ?? null;
  if (!sourceName && eng.data?.engagement_type_id) sourceName = ((await sb.from("engagement_types").select("name").eq("id", eng.data.engagement_type_id).maybeSingle()).data as { name: string } | null)?.name ?? null;
  const poc = contacts.find((c) => c.id === eng.data?.primary_contact_id);
  const data: DiscoveryData = {
    engagementId, companyId, userName, sourceName,
    clientName: poc ? poc.full_name || [poc.first_name, poc.last_name].filter(Boolean).join(" ") : (co.data as { name: string } | null)?.name ?? term("company").singular,
    questions, library: lib.questions, audienceChoices,
    fileRequests: (freq.data ?? []) as FileRequest[],
    files: (files.data ?? []) as { id: string; name: string }[],
    askable: contacts.filter((c) => c.status !== "Inactive").map((c) => ({ id: c.id, name: c.full_name || [c.first_name, c.last_name].filter(Boolean).join(" "), portal: !!c.portal_access })),
    primaryId: eng.data?.primary_contact_id ?? null,
    people: contacts.map((c) => ({ first_name: c.first_name, last_name: c.last_name, full_name: c.full_name, job_title: c.job_title })),
    pickLists,
  };
  return <DiscoveryView data={data} />;
}
