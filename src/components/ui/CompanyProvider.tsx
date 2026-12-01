"use client";
import { setCompanyInfo, type CompanyInfo } from "@/lib/company";

/** Applies Settings → Company Profile values (website, domain, portal address, emails) before pages below render. */
export function CompanyProvider({ info, children }: { info: CompanyInfo; children: React.ReactNode }) {
  setCompanyInfo(info);
  return <>{children}</>;
}
