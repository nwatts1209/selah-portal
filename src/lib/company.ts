/**
 * Company variables: the ONE place the business's website, domain, portal address and emails come from.
 * Never type "selahimpact.com" (or any company URL/email) anywhere else — use company() / appUrl() / verifyUrl().
 * Values are edited in Settings → Company Profile (org_settings) and applied app-wide by the admin layout.
 * The defaults below are only a fallback for pages that run before settings load (e.g. the public print page).
 */
export type CompanyInfo = {
  name: string; tagline: string | null;
  website: string;      // https://… (public website)
  domain: string;       // selahimpact.com (derived from website)
  portalUrl: string;    // https://portal.… (this app)
  portalHost: string;   // portal.… (for printed text)
  email: string | null; // main contact email
  systemEmail: string;  // address automatic emails come from
  phone: string | null;
};

const DEFAULTS = {
  name: "Selah Consulting",
  website: "https://selahimpact.com",
  portalUrl: "https://portal.selahimpact.com",
  systemEmail: "noreply@selahimpact.com",
};

const host = (u: string) => u.replace(/^https?:\/\//i, "").replace(/\/.*$/, "").replace(/^www\./i, "").toLowerCase();
const withScheme = (u: string) => (/^https?:\/\//i.test(u) ? u : `https://${u}`).replace(/\/$/, "");

export type CompanyInput = Partial<{ company_name: string | null; tagline: string | null; website: string | null; portal_url: string | null; email: string | null; system_email: string | null; phone: string | null }>;

export function buildCompanyInfo(o: CompanyInput = {}): CompanyInfo {
  const website = withScheme(o.website?.trim() || DEFAULTS.website);
  const portalUrl = withScheme(o.portal_url?.trim() || (typeof process !== "undefined" ? process.env.APP_URL : "") || DEFAULTS.portalUrl);
  return {
    name: o.company_name?.trim() || DEFAULTS.name, tagline: o.tagline ?? null,
    website, domain: host(website), portalUrl, portalHost: host(portalUrl),
    email: o.email?.trim() || null, systemEmail: o.system_email?.trim() || `noreply@${host(website)}`, phone: o.phone ?? null,
  };
}

let current: CompanyInfo = buildCompanyInfo();
export function setCompanyInfo(o: CompanyInput | CompanyInfo | null | undefined) {
  current = o && "domain" in o ? (o as CompanyInfo) : buildCompanyInfo((o ?? {}) as CompanyInput);
}
/** Current company variables (with Settings applied). */
export const company = (): CompanyInfo => current;
/** This portal's base URL, no trailing slash. APP_URL in Vercel wins (so links work on preview deploys). */
export const appUrl = (): string => (process.env.APP_URL || current.portalUrl).replace(/\/$/, "");
/** Where anyone can verify a signed PDF. */
export const verifyUrl = (): string => `${appUrl()}/verify`;
export const verifyHost = (): string => `${host(appUrl())}/verify`;
