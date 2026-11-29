import type { Company } from "@/lib/types";

export function CompanyLogo({ company, url, big }: { company: Pick<Company, "name" | "brand_color">; url?: string; big?: boolean }) {
  return (
    <span className={big ? "bigLogo" : "clogo"} style={company.brand_color ? { background: company.brand_color } : undefined} title={`${company.name} Logo`}>
      {url ? <img src={url} alt="" /> : company.name.trim()[0]?.toUpperCase()}
    </span>
  );
}
