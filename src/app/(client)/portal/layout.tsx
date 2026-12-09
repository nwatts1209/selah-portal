import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import type { Metadata } from "next";
import { getSessionProfile } from "@/lib/supabase/server";
import { getTermOverrides } from "@/lib/data";
import { setTermOverrides } from "@/lib/terms";
import { loadPortal } from "@/lib/portal/load";
import { TZ_COOKIE } from "@/lib/portal/derive";
import { CompanyProvider } from "@/components/ui/CompanyProvider";
import { TermsProvider } from "@/components/ui/TermsProvider";
import { BrandMark } from "@/components/ui/BrandMark";
import { PortalProvider } from "@/components/portal/PortalContext";
import { PortalShell } from "@/components/portal/PortalShell";
import "@/components/portal/portal.css";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const { company } = await loadPortal();
  return { title: `${company.name} · Client Portal`, robots: { index: false, follow: false } };
}

/** Client side of the portal. Loads client_portal() once; clients never read tables directly. */
export default async function ClientLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await getSessionProfile();
  if (!user) redirect("/login?next=/portal");
  if (profile && ["admin", "staff"].includes(profile.role)) redirect("/home");
  const [{ portal, company }, overrides, jar] = await Promise.all([loadPortal(), getTermOverrides(), cookies()]);
  setTermOverrides(overrides); // server-rendered words
  if (!portal) {
    return (
      <main className="cp-noaccess">
        <div className="cp-card">
          <BrandMark size={48} label={company.name} />
          <h1 style={{ fontFamily: "var(--sl-font-display)", fontSize: 26, margin: 0 }}>No Access Yet</h1>
          <p style={{ margin: 0, color: "var(--sl-muted)", overflowWrap: "anywhere" }}>
            You&apos;re signed in as <b>{user.email}</b>, but this account isn&apos;t set up for the client portal yet.
            {company.email ? <> Email <a href={`mailto:${company.email}`} style={{ color: "var(--sl-yellow-ink)" }}>{company.email}</a> and we&apos;ll get you in.</> : null}
          </p>
          <form action="/auth/signout" method="post"><button className="btn" type="submit" style={{ minHeight: 48 }}>Sign Out</button></form>
        </div>
      </main>
    );
  }
  return (
    <CompanyProvider info={company}>
      <TermsProvider overrides={overrides}>
        <PortalProvider portal={portal} timeZone={jar.get(TZ_COOKIE)?.value ?? null}>
          <PortalShell userId={user.id}>{children}</PortalShell>
        </PortalProvider>
      </TermsProvider>
    </CompanyProvider>
  );
}
