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
  if (!profile || !["admin", "staff"].includes(profile.role)) {
    return (
      <main className="login">
        <div className="card">
          <h1>No Access Yet</h1>
          <p className="note" style={{ fontSize: 14 }}>You are signed in as <b>{user.email}</b>, but this account does not have access to the admin portal. The Client Portal is coming soon.</p>
          <form action="/auth/signout" method="post"><button className="btn" type="submit">Sign Out</button></form>
        </div>
      </main>
    );
  }
  const [overrides, companyInfo] = await Promise.all([getTermOverrides(), getCompanyInfo()]);
  setTermOverrides(overrides); // server-rendered words
  return <CompanyProvider info={companyInfo}><TermsProvider overrides={overrides}><Shell userName={profile.full_name || profile.email}>{children}</Shell></TermsProvider></CompanyProvider>;
}
