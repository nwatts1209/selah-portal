import { notFound } from "next/navigation";
import { getSessionProfile, supabaseServer } from "@/lib/supabase/server";
import { getCompanyLites, getContacts, getEngagements, getEngagementTypes, getFiles, getPickLists, getRoles, logoUrls } from "@/lib/data";
import type { Company, Domain, Location, Note, Service } from "@/lib/types";
import { CompanyView } from "./CompanyView";
import type { PortalMessage } from "@/components/portal-admin/PortalPanels";
import { DocumentsRollup } from "@/components/docs/DocumentsRollup";
import { getSavedCalcs } from "@/lib/tools/data";
import { getCompanyCrm } from "@/lib/crmData";
import { todayIso } from "@/components/docs/format";

export const dynamic = "force-dynamic";

export default async function CompanyPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params; const { tab } = await searchParams;
  // The login check and the company load run side by side.
  const sbEarly = await supabaseServer();
  const [{ sb, profile }, { data: company }] = await Promise.all([getSessionProfile(), sbEarly.from("companies").select("*").eq("id", id).maybeSingle()]);
  if (!company) notFound();
  const [contacts, allContacts, roles, pickLists, companies, files, loc, dom, svc, notes, engagements, engTypes, calcs, msgs] = await Promise.all([
    getContacts(id), getContacts(), getRoles(), getPickLists(), getCompanyLites(), getFiles(),
    sb.from("company_locations").select("*").eq("company_id", id).order("is_primary", { ascending: false }).order("name"),
    sb.from("company_domains").select("*").eq("company_id", id).order("domain"),
    sb.from("company_services").select("*").eq("company_id", id).order("kind").order("category"),
    sb.from("research_notes").select("*").eq("company_id", id).order("noted_on", { ascending: false }),
    getEngagements(id), getEngagementTypes(), getSavedCalcs({ companyId: id }),
    sb.from("portal_messages").select("*").eq("company_id", id).order("created_at"),
  ]);
  const [logos, crm] = await Promise.all([logoUrls([company]), getCompanyCrm(id, engagements.map((e) => e.id))]);
  return (
    <CompanyView company={company as Company} logoUrl={logos[id]} tab={tab ?? "overview"}
      contacts={contacts} allContacts={allContacts} roles={roles} pickLists={pickLists} companies={companies}
      folders={files.folders} files={files.files} userName={profile?.full_name || profile?.email || ""}
      locations={(loc.data ?? []) as Location[]} domains={(dom.data ?? []) as Domain[]} services={(svc.data ?? []) as Service[]} notes={(notes.data ?? []) as Note[]} engagements={engagements} engTypes={engTypes} calcs={calcs}
      messages={(msgs.data ?? []) as PortalMessage[]} crm={crm} today={todayIso()} now={new Date().toISOString()}
      docsRollup={tab === "billing" ? <DocumentsRollup companyId={id} /> : null} />
  );
}
