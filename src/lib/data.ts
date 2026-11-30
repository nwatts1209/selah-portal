import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import type { Company, Contact, Role, PickLists, Folder, FileRow, CompanyLite, Engagement, EngagementType } from "@/lib/types";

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
  let q = sb.from("contacts").select("*, contact_role_assignments(role_id)").order("last_name");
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
  const { data } = await sb.from("companies").select("id, name, dba, aliases, website").order("name");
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

/** Document totals for KPIs; returns [] if the Document Studio tables aren't there yet. */
export async function getDocumentTotals(): Promise<{ doc_type: string; status: string; total: number | null; balance_due: number | null; amount_paid: number | null; issue_date: string | null; due_date: string | null; company_id: string | null; engagement_id: string | null }[]> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from("documents").select("doc_type, status, total, balance_due, amount_paid, issue_date, due_date, company_id, engagement_id");
  return error ? [] : (data ?? []);
}
