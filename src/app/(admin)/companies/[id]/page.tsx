import { notFound } from "next/navigation";
import { getSessionProfile } from "@/lib/supabase/server";
import { getCompanyLites, getContacts, getEngagements, getEngagementTypes, getFiles, getPickLists, getRoles, logoUrls } from "@/lib/data";
import type { Company, Domain, Location, Note, Service } from "@/lib/types";
import { CompanyView } from "./CompanyView";
import { DocumentsRollup } from "@/components/docs/DocumentsRollup";
import { getSavedCalcs } from "@/lib/tools/data";

export const dynamic = "force-dynamic";

export default async function CompanyPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params; const { tab } = await searchParams;
  const { sb, profile } = await getSessionProfile();
  const { data: company } = await sb.from("companies").select("*").eq("id", id).maybeSingle();
  if (!company) notFound();
  const [contacts, allContacts, roles, pickLists, companies, files, loc, dom, svc, notes, engagements, engTypes, calcs] = await Promise.all([
    getContacts(id), getContacts(), getRoles(), getPickLists(), getCompanyLites(), getFiles(),
    sb.from("company_locations").select("*").eq("company_id", id).order("is_primary", { ascending: false }).order("name"),
    sb.from("company_domains").select("*").eq("company_id", id).order("domain"),
    sb.from("company_services").select("*").eq("company_id", id).order("kind").order("category"),
    sb.from("research_notes").select("*").eq("company_id", id).order("noted_on", { ascending: false }),
    getEngagements(id), getEngagementTypes(), getSavedCalcs({ companyId: id }),
  ]);
  const logos = await logoUrls([company]);
  return (
    <CompanyView company={company as Company} logoUrl={logos[id]} tab={tab ?? "overview"}
      contacts={contacts} allContacts={allContacts} roles={roles} pickLists={pickLists} companies={companies}
      folders={files.folders} files={files.files} userName={profile?.full_name || profile?.email || ""}
      locations={(loc.data ?? []) as Location[]} domains={(dom.data ?? []) as Domain[]} services={(svc.data ?? []) as Service[]} notes={(notes.data ?? []) as Note[]} engagements={engagements} engTypes={engTypes} calcs={calcs}
      docsRollup={tab === "billing" ? <DocumentsRollup companyId={id} /> : null} />
  );
}
