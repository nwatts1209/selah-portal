import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

// Company Profile (org_settings) is the one place company details are edited. The public website reads its
// business details from site_content.settings, so every save copies them across. Website-only things
// (service area, scheduling link, bottom banner) stay on the website's Site Settings page.
const STATES: Record<string, string> = { AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut", DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming" };

type Org = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** The website's business-detail fields, built from Company Profile. */
export function companyToSite(o: Org): Record<string, string> {
  const state = str(o.state).toUpperCase(), showAddr = o.show_address_on_website === true;
  return {
    businessName: str(o.company_name), tagline: str(o.tagline), email: str(o.email), phone: str(o.phone),
    portalUrl: str(o.portal_url),
    city: str(o.city), region: state, regionName: STATES[state] ?? state,
    streetAddress: showAddr ? [str(o.address1), str(o.address2)].filter(Boolean).join(", ") : "",
    postalCode: showAddr ? str(o.postal_code) : "",
    contactName: str(o.contact_name), contactTitle: str(o.contact_title), contactNote: str(o.about_text),
    linkedinUrl: str(o.linkedin_url), googleBusinessUrl: str(o.google_business_url), facebookUrl: str(o.facebook_url), instagramUrl: str(o.instagram_url),
  };
}

/** Website settings with the company details laid over them (keeps blank values out so the site's defaults still apply to the name). */
export async function withCompanyDetails(sb: SupabaseClient, data: Record<string, unknown>): Promise<Record<string, unknown>> {
  const { data: org } = await sb.from("org_settings").select("*").eq("id", 1).maybeSingle();
  if (!org) return data;
  const c = companyToSite(org);
  for (const k of ["businessName", "portalUrl"] as const) if (!c[k]) delete (c as Record<string, string>)[k];
  return { ...data, ...c };
}

/** Copy Company Profile onto the website's settings. */
export async function syncCompanyToWebsite(sb: SupabaseClient): Promise<void> {
  const { data: row } = await sb.from("site_content").select("data").eq("key", "settings").maybeSingle();
  const merged = await withCompanyDetails(sb, (row?.data as Record<string, unknown>) ?? {});
  await sb.from("site_content").upsert({ key: "settings", data: merged });
}
