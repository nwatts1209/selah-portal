import { getCompanies, getCompanyPlaces, getContacts, getDocumentTotals, getEngagements, getPickLists, getRoles, logoUrls } from "@/lib/data";
import { getSessionProfile } from "@/lib/supabase/server";
import { CompaniesView } from "./CompaniesView";

export const dynamic = "force-dynamic";

export default async function CompaniesPage({ searchParams }: { searchParams: Promise<{ new?: string; view?: string }> }) {
  const sp = await searchParams;
  const { sb } = await getSessionProfile();
  const [companies, contacts, roles, pickLists, places, engagements, docs, findings] = await Promise.all([getCompanies(), getContacts(), getRoles(), getPickLists(), getCompanyPlaces(),
    getEngagements(), getDocumentTotals(), sb.from("findings").select("engagement_id, annual_impact, status")]);
  const logos = await logoUrls(companies);
  return <CompaniesView companies={companies} contacts={contacts} roles={roles} pickLists={pickLists} logos={logos} places={places} studio={{ engagements, docs, findings: findings.data ?? [] }} openNew={sp.new === "1"} initialView={sp.view === "deleted" ? "deleted" : sp.view === "web" ? "web" : sp.view === "leads" ? "leads" : sp.view === "clients" ? "clients" : "all"} />;
}
