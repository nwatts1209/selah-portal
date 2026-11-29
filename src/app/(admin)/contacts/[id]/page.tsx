import { notFound } from "next/navigation";
import { getCompanyLites, getContacts, getPickLists, getRoles, logoUrls } from "@/lib/data";
import { supabaseServer } from "@/lib/supabase/server";
import type { Company } from "@/lib/types";
import { ContactView } from "./ContactView";

export const dynamic = "force-dynamic";

export default async function ContactPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [allContacts, roles, pickLists, companies] = await Promise.all([getContacts(), getRoles(), getPickLists(), getCompanyLites()]);
  const contact = allContacts.find((c) => c.id === id);
  if (!contact) notFound();
  let company: Company | null = null; let logo: string | undefined;
  if (contact.company_id) {
    const sb = await supabaseServer();
    const { data } = await sb.from("companies").select("*").eq("id", contact.company_id).maybeSingle();
    company = (data as Company) ?? null;
    if (company) logo = (await logoUrls([company]))[company.id];
  }
  return <ContactView contact={contact} allContacts={allContacts} roles={roles} pickLists={pickLists} companies={companies} company={company} logoUrl={logo} />;
}
