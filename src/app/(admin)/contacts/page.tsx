import { getCompanyLites, getContacts, getPickLists, getRoles } from "@/lib/data";
import { ContactsView } from "./ContactsView";
import { getTouchSources } from "@/lib/crmData";
import { todayIso } from "@/components/docs/format";

export const dynamic = "force-dynamic";

export default async function ContactsPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const sp = await searchParams;
  const [contacts, roles, pickLists, companies, sources] = await Promise.all([getContacts(), getRoles(), getPickLists(), getCompanyLites(), getTouchSources({ days: 180 })]);
  return <ContactsView contacts={contacts} roles={roles} pickLists={pickLists} companies={companies} openNew={sp.new === "1"} sources={sources} today={todayIso()} />;
}
