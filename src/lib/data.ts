import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import type { Company, Contact, Role, PickLists, Folder, FileRow, CompanyLite, Engagement, EngagementType, CatalogService } from "@/lib/types";
import { toService, withPackageItems } from "@/lib/services";

export async function getPickLists(): Promise<PickLists> {
  const sb = await supabaseServer();
  const { data } = await sb.from("pick_list_items").select("list_key, value, sort_order").order("sort_order");
  const out: PickLists = {};
  (data ?? []).forEach((r) => { (out[r.list_key] ||= []).push(r.value); });
  return out;
}

export async function getRoles(): Promise<Role[]> {
  const sb = await supabaseServer();
  const { data } = await sb.from("contact_roles").select("*").order("sort_order");
  return (data ?? []) as Role[];
}

export async function getContacts(companyId?: string): Promise<Contact[]> {
  const sb = await supabaseServer();
  let q = sb.from("contacts").select("*, contact_role_assignments(role_id)").order("first_name").order("last_name");
  if (companyId) q = q.eq("company_id", companyId);
  const { data } = await q;
  return (data ?? []).map(({ contact_role_assignments, ...c }) => ({ ...c, role_ids: (contact_role_assignments ?? []).map((r: { role_id: string }) => r.role_id) })) as Contact[];
}

export async function getCompanies(): Promise<Company[]> {
  const sb = await supabaseServer();
  const { data } = await sb.from("companies").select("*").order("name");
  return (data ?? []) as Company[];
}

export async function getCompanyLites(): Promise<CompanyLite[]> {
  const sb = await supabaseServer();
  const { data } = await sb.from("companies").select("id, name, dba, aliases, website, deleted_at").order("name");
  return (data ?? []) as CompanyLite[];
}

export async function getFiles(): Promise<{ folders: Folder[]; files: FileRow[] }> {
  const sb = await supabaseServer();
  const [{ data: folders }, { data: files }] = await Promise.all([
    sb.from("folders").select("*").order("sort_order").order("name"),
    sb.from("files").select("*").order("created_at", { ascending: false }),
  ]);
  return { folders: (folders ?? []) as Folder[], files: (files ?? []) as FileRow[] };
}

/** Signed URLs for company logos so the browser can show them from the private bucket. */
export async function logoUrls(companies: { id: string; logo_path: string | null }[]) {
  const sb = await supabaseServer();
  const paths = companies.filter((c) => c.logo_path).map((c) => c.logo_path!) ;
  if (!paths.length) return {} as Record<string, string>;
  const { data } = await sb.storage.from("company-files").createSignedUrls(paths, 60 * 60);
  const byPath = Object.fromEntries((data ?? []).map((d) => [d.path, d.signedUrl]));
  return Object.fromEntries(companies.filter((c) => c.logo_path).map((c) => [c.id, byPath[c.logo_path!]]));
}

/** "City, ST" per company from its primary location (else its first location with a city), for the Cards view. One small query. */
export async function getCompanyPlaces(): Promise<Record<string, string>> {
  const sb = await supabaseServer();
  const { data } = await sb.from("company_locations").select("company_id, city, state, is_primary").not("city", "is", null);
  const out: Record<string, string> = {};
  [...(data ?? [])].sort((a, b) => Number(b.is_primary) - Number(a.is_primary)).forEach((l) => {
    const place = [l.city, l.state].filter(Boolean).join(", ");
    if (place && !out[l.company_id]) out[l.company_id] = place;
  });
  return out;
}

export async function getEngagementTypes(): Promise<EngagementType[]> {
  const sb = await supabaseServer();
  const { data } = await sb.from("engagement_types").select("*").order("sort_order");
  return (data ?? []) as EngagementType[];
}

export async function getEngagements(companyId?: string): Promise<Engagement[]> {
  const sb = await supabaseServer();
  let q = sb.from("engagements").select("*").order("updated_at", { ascending: false });
  if (companyId) q = q.eq("company_id", companyId);
  const { data } = await q;
  return (data ?? []) as Engagement[];
}

/** Document totals for KPIs; returns [] if the Documents tables aren't there yet. */
export async function getDocumentTotals(): Promise<{ id: string; number: string | null; title: string | null; doc_type: string; status: string; total: number | null; balance_due: number | null; amount_paid: number | null; issue_date: string | null; due_date: string | null; company_id: string | null; engagement_id: string | null }[]> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from("documents").select("id, number, title, doc_type, status, total, balance_due, amount_paid, issue_date, due_date, company_id, engagement_id");
  return error ? [] : (data ?? []);
}

/** The services portfolio, in display order. */
export async function getServices(): Promise<CatalogService[]> {
  const sb = await supabaseServer();
  const [{ data }, pk] = await Promise.all([
    sb.from("services").select("*").order("sort_order").order("name"), // * so newer columns come along once their migrations are applied
    sb.from("service_package_items").select("*").order("sort"),         // errors (ignored) until the catalog migration is applied
  ]);
  return withPackageItems((data ?? []).map((r) => toService(r as Record<string, unknown>)), pk.error ? [] : pk.data);
}

export type ServiceUse = {
  kind: "document" | "engagement"; id: string; service_id: string | null; engagement_type_id?: string | null;
  label: string; company: string | null; status: string; date: string | null; href: string;
};
type NameJoin = { name: string } | { name: string }[] | null;
const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);

/** Documents (by line item) and engagements (by service) that use services. */
export async function getServiceUses(serviceId?: string): Promise<ServiceUse[]> {
  const sb = await supabaseServer();
  let lq = sb.from("document_lines").select("service_id, documents(id, number, doc_type, status, title, issue_date, companies(name))").not("service_id", "is", null);
  if (serviceId) lq = lq.eq("service_id", serviceId);
  const [{ data: lines }, { data: engs }] = await Promise.all([
    lq,
    sb.from("engagements").select("id, name, stage, service_id, engagement_type_id, created_at, start_date, companies(name)"),
  ]);
  const seen = new Set<string>();
  const out: ServiceUse[] = [];
  for (const l of lines ?? []) {
    const d = one(l.documents as unknown as { id: string; number: string; status: string; title: string | null; issue_date: string; companies: NameJoin });
    if (!d || seen.has(`${l.service_id}:${d.id}`)) continue;
    seen.add(`${l.service_id}:${d.id}`);
    out.push({ kind: "document", id: d.id, service_id: l.service_id, label: [d.number, d.title].filter(Boolean).join(" · "), company: one(d.companies)?.name ?? null, status: d.status, date: d.issue_date, href: `/documents?doc=${d.id}` });
  }
  for (const e of engs ?? []) {
    out.push({ kind: "engagement", id: e.id, service_id: e.service_id, engagement_type_id: e.engagement_type_id, label: e.name, company: one(e.companies as unknown as NameJoin)?.name ?? null,
      status: e.stage, date: e.start_date ?? (e.created_at ? String(e.created_at).slice(0, 10) : null), href: `/engagements/${e.id}` });
  }
  return out;
}

/** Uses that belong to one service: documents with its line items, engagements linked to it, and (core services) unlinked engagements of its type. */
export function usesFor(s: Pick<CatalogService, "id" | "kind" | "engagement_type_id">, uses: ServiceUse[]) {
  return uses.filter((u) => u.service_id === s.id || (u.kind === "engagement" && !u.service_id && s.kind === "Core Service" && !!s.engagement_type_id && u.engagement_type_id === s.engagement_type_id));
}

/** Renamed app words from Settings → App Terms, keyed by term key. */
export async function getTermOverrides(): Promise<Record<string, import("@/lib/terms").TermOverride>> {
  const sb = await supabaseServer();
  const { data } = await sb.from("app_terms").select("key, standard, plural, possessive, plural_possessive, in_sentence, short");
  const out: Record<string, import("@/lib/terms").TermOverride> = {};
  for (const r of data ?? []) out[r.key] = { standard: r.standard ?? undefined, plural: r.plural ?? undefined, possessive: r.possessive ?? undefined, pluralPossessive: r.plural_possessive ?? undefined, inSentence: r.in_sentence ?? undefined, short: r.short ?? undefined };
  return out;
}

/** Company variables from Settings → Company Profile (see src/lib/company.ts). */
export async function getCompanyInfo(): Promise<import("@/lib/company").CompanyInfo> {
  const { buildCompanyInfo, setCompanyInfo } = await import("@/lib/company");
  const sb = await supabaseServer();
  const { data } = await sb.from("org_settings").select("company_name, tagline, website, portal_url, email, system_email, phone").eq("id", 1).maybeSingle();
  const info = buildCompanyInfo(data ?? {});
  setCompanyInfo(info);
  return info;
}
