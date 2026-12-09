import { redirect } from "next/navigation";
import { getSessionProfile } from "@/lib/supabase/server";
import { Shell } from "@/components/ui/Shell";
import { TermsProvider } from "@/components/ui/TermsProvider";
import { getCompanyInfo, getTermOverrides } from "@/lib/data";
import { CompanyProvider } from "@/components/ui/CompanyProvider";
import { setTermOverrides } from "@/lib/terms";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await getSessionProfile();
  if (!user) redirect("/login");
  // Clients (and anyone without an admin/staff role) belong on the client portal, which shows "No Access Yet" when needed.
  if (!profile || !["admin", "staff"].includes(profile.role)) redirect("/portal");
  const [overrides, companyInfo] = await Promise.all([getTermOverrides(), getCompanyInfo()]);
  setTermOverrides(overrides); // server-rendered words
  return <CompanyProvider info={companyInfo}><TermsProvider overrides={overrides}><Shell userName={profile.full_name || profile.email} userId={user.id}>{children}</Shell></TermsProvider></CompanyProvider>;
}
