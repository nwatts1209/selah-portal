import { getCompanies, getCompanyPlaces, getContacts, getPickLists, getRoles, logoUrls } from "@/lib/data";
import { CompaniesView } from "./CompaniesView";

export const dynamic = "force-dynamic";

export default async function CompaniesPage({ searchParams }: { searchParams: Promise<{ new?: string; view?: string }> }) {
  const sp = await searchParams;
  const [companies, contacts, roles, pickLists, places] = await Promise.all([getCompanies(), getContacts(), getRoles(), getPickLists(), getCompanyPlaces()]);
  const logos = await logoUrls(companies);
  return <CompaniesView companies={companies} contacts={contacts} roles={roles} pickLists={pickLists} logos={logos} places={places} openNew={sp.new === "1"} initialView={sp.view === "deleted" ? "deleted" : sp.view === "web" ? "web" : sp.view === "leads" ? "leads" : sp.view === "clients" ? "clients" : "all"} />;
}
