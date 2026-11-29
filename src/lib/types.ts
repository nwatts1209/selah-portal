export type Company = {
  id: string; name: string; legal_name: string | null; dba: string | null; aliases: string[];
  status: string; industry: string | null; naics_code: string | null; description: string | null;
  employee_count: number | null; revenue_range: string | null; year_founded: number | null;
  ownership_type: string | null; entity_type: string | null; ein: string | null; fiscal_year_end: string | null;
  main_phone: string | null; website: string | null; logo_path: string | null; brand_color: string | null;
  lead_source: string | null; customer_since: string | null; tags: string[];
  linkedin_url: string | null; facebook_url: string | null; instagram_url: string | null;
  notes: string | null; is_example: boolean; created_at: string; updated_at: string;
};
export type Role = { id: string; name: string; description: string | null; is_key: boolean; is_internal: boolean; sort_order: number };
export type Contact = {
  id: string; company_id: string | null; first_name: string; last_name: string | null;
  job_title: string | null; department: string | null; email: string | null;
  phone_mobile: string | null; phone_office: string | null; linkedin_url: string | null;
  preferred_contact_method: string | null; reports_to_id: string | null; status: string;
  portal_access: boolean; portal_role: string | null; notes: string | null;
  role_ids: string[];
};
export type Location = { id: string; company_id: string; name: string; location_type: string | null; address1: string | null; address2: string | null; city: string | null; state: string | null; postal_code: string | null; phone: string | null; is_headquarters: boolean; employee_count: number | null; notes: string | null };
export type Domain = { id: string; company_id: string; domain: string; used_for: string | null; registrar: string | null; dns_host: string | null; email_provider: string | null; renewal_date: string | null; auto_renew: boolean | null; notes: string | null };
export type Service = { id: string; company_id: string; kind: string; category: string | null; name: string; vendor: string | null; account_ref: string | null; users_count: number | null; monthly_cost: number | null; billing_frequency: string | null; contract_end: string | null; auto_renew: boolean | null; notes: string | null };
export type Note = { id: string; company_id: string; category: string | null; label: string; value: string | null; source: string | null; noted_on: string | null };
export type Folder = { id: string; name: string; parent_id: string | null; company_id: string | null; default_tags: string[]; default_visibility: string; sort_order: number };
export type FileRow = { id: string; folder_id: string | null; company_id: string | null; name: string; storage_path: string | null; mime_type: string | null; size_bytes: number | null; tags: string[]; visibility: string; uploaded_by_name: string | null; created_at: string };
export type PickLists = Record<string, string[]>;
export type CompanyLite = Pick<Company, "id" | "name" | "dba" | "aliases" | "website">;
export type ContactLite = Pick<Contact, "id" | "first_name" | "last_name" | "job_title" | "company_id">;

export const fullName = (c: { first_name: string; last_name: string | null }) => [c.first_name, c.last_name].filter(Boolean).join(" ");
export const initials = (c: { first_name: string; last_name: string | null }) => ((c.first_name[0] || "") + (c.last_name?.[0] || "")).toUpperCase();
export const money = (n: number | null | undefined) => n == null ? "—" : "$" + Number(n).toLocaleString("en-US", { maximumFractionDigits: 0 });
export const fmtDate = (d: string | null | undefined) => d ? new Date(d.length === 10 ? d + "T12:00:00" : d).toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" }) : "—";
