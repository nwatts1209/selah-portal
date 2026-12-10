import { notFound } from "next/navigation";
import { getCompanyLites, getContacts, getPickLists, getRoles, logoUrls } from "@/lib/data";
import { supabaseServer } from "@/lib/supabase/server";
import type { Company, Folder, Location } from "@/lib/types";
import type { CommsEngagement } from "@/components/crm/CommunicationsPanel";
import { ContactView } from "./ContactView";
import { getCompanyCrm, type CrmData } from "@/lib/crmData";
import { todayIso } from "@/components/docs/format";

export const dynamic = "force-dynamic";

export default async function ContactPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params; const { tab } = await searchParams;
  const [allContacts, roles, pickLists, companies] = await Promise.all([getContacts(), getRoles(), getPickLists(), getCompanyLites()]);
  const contact = allContacts.find((c) => c.id === id);
  if (!contact) notFound();
  let company: Company | null = null; let logo: string | undefined; let crm: CrmData | null = null;
  let engagements: CommsEngagement[] = []; let folders: Folder[] = []; let location: Location | null = null;
  if (contact.company_id) {
    const sb = await supabaseServer();
    const [{ data }, eng, fo, lo] = await Promise.all([
      sb.from("companies").select("*").eq("id", contact.company_id).maybeSingle(),
      sb.from("engagements").select("id, name, stage, number, status, start_date").eq("company_id", contact.company_id).order("updated_at", { ascending: false }),
      sb.from("folders").select("*").eq("company_id", contact.company_id).order("sort_order").order("name"),
      sb.from("company_locations").select("*").eq("company_id", contact.company_id).order("is_primary", { ascending: false }).order("name").limit(1),
    ]);
    location = ((lo.data ?? [])[0] as Location) ?? null;
    company = (data as Company) ?? null;
    engagements = (eng.data ?? []) as CommsEngagement[]; folders = (fo.data ?? []) as Folder[];
    if (company) logo = (await logoUrls([company]))[company.id];
    crm = await getCompanyCrm(contact.company_id, engagements.map((e) => e.id));
  }
  return <ContactView contact={contact} allContacts={allContacts} roles={roles} pickLists={pickLists} companies={companies} company={company} logoUrl={logo}
    tab={tab ?? "overview"} engagements={engagements} folders={folders} location={location} crm={crm} today={todayIso()} />;
}
