import { getCompanyLites, getContacts, getPickLists, getRoles } from "@/lib/data";
import { ContactsView } from "./ContactsView";

export const dynamic = "force-dynamic";

export default async function ContactsPage() {
  const [contacts, roles, pickLists, companies] = await Promise.all([getContacts(), getRoles(), getPickLists(), getCompanyLites()]);
  return <ContactsView contacts={contacts} roles={roles} pickLists={pickLists} companies={companies} />;
}
