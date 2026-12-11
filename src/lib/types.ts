import type { PricingRecipe } from "./recipe";
export type Company = {
  id: string; name: string; legal_name: string | null; dba: string | null; aliases: string[];
  status: string; industry: string | null; naics_code: string | null; description: string | null;
  employee_count: number | null; revenue_range: string | null; year_founded: number | null;
  ownership_type: string | null; entity_type: string | null; ein: string | null; fiscal_year_end: string | null;
  main_phone: string | null; website: string | null; logo_path: string | null; brand_color: string | null;
  lead_source: string | null; customer_since: string | null; tags: string[];
  linkedin_url: string | null; facebook_url: string | null; instagram_url: string | null;
  google_place_id?: string | null; google_maps_url?: string | null; google_rating?: number | null; google_review_count?: number | null; business_hours?: string[];
  notes: string | null; is_example: boolean; created_at: string; updated_at: string;
  payment_terms?: string | null; billing_email?: string | null;
  /** Set when the company was deleted (soft delete: every related record stays). */
  deleted_at?: string | null; deleted_by?: string | null;
};
export type Role = { id: string; name: string; description: string | null; is_key: boolean; is_internal: boolean; sort_order: number };
export type Contact = {
  id: string; company_id: string | null; first_name: string; last_name: string | null; lead_source?: string | null;
  job_title: string | null; department: string | null; email: string | null;
  phone_mobile: string | null; phone_office: string | null; linkedin_url: string | null;
  preferred_contact_method: string | null; reports_to_id: string | null; status: string;
  portal_access: boolean; portal_role: string | null; notes: string | null;
  full_name?: string; // automatic: first + last (database keeps it current)
  updated_at?: string;
  role_ids: string[];
};
export type Location = { id: string; company_id: string; name: string; location_type: string | null; address1: string | null; address2: string | null; city: string | null; state: string | null; postal_code: string | null; phone: string | null; is_primary: boolean; employee_count: number | null; notes: string | null };
export type Domain = { id: string; company_id: string; domain: string; used_for: string | null; registrar: string | null; dns_host: string | null; email_provider: string | null; renewal_date: string | null; auto_renew: boolean | null; notes: string | null };
export type Service = { id: string; company_id: string; kind: string; category: string | null; name: string; vendor: string | null; account_ref: string | null; users_count: number | null; monthly_cost: number | null; billing_frequency: string | null; contract_end: string | null; auto_renew: boolean | null; notes: string | null };
export type Note = { id: string; company_id: string; engagement_id?: string | null; category: string | null; label: string; value: string | null; source: string | null; noted_on: string | null };
export type Folder = { id: string; name: string; parent_id: string | null; company_id: string | null; default_tags: string[]; default_visibility: string; sort_order: number };
export type FileRow = { id: string; folder_id: string | null; company_id: string | null; engagement_id?: string | null; meeting_id?: string | null; file_role?: string | null; name: string; storage_path: string | null; mime_type: string | null; size_bytes: number | null; tags: string[]; visibility: string; uploaded_by_name: string | null; created_at: string };
export type PickLists = Record<string, string[]>;
export type CompanyLite = Pick<Company, "id" | "name" | "dba" | "aliases" | "website" | "deleted_at">;
export type ContactLite = Pick<Contact, "id" | "first_name" | "last_name" | "job_title" | "company_id">;

export const fullName = (c: { first_name: string; last_name: string | null }) => [c.first_name, c.last_name].filter(Boolean).join(" ");
export const initials = (c: { first_name: string; last_name: string | null }) => ((c.first_name[0] || "") + (c.last_name?.[0] || "")).toUpperCase();
export const money = (n: number | null | undefined) => n == null ? "—" : "$" + Number(n).toLocaleString("en-US", { maximumFractionDigits: 0 });
export const fmtDate = (d: string | null | undefined) => d ? new Date(d.length === 10 ? d + "T12:00:00" : d).toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" }) : "—";

export const STAGES = ["Lead", "Proposal", "Discovery", "Audit", "Recommendations", "Implementation", "Closed"] as const;
export type EngagementType = { id: string; name: string; short_name: string | null; description: string | null; default_fee_type: string | null; color: string | null; sort_order: number; active: boolean };
export type Engagement = {
  id: string; company_id: string; engagement_type_id: string | null; name: string; stage: string; status: string;
  primary_contact_id: string | null; fee_type: string | null; fee_amount: number | null; hourly_rate: number | null;
  contingency_pct: number | null; estimated_hours: number | null; estimated_savings: number | null;
  start_date: string | null; target_end_date: string | null; closed_date: string | null;
  scope_summary: string | null; goals: string | null; internal_notes: string | null; is_example: boolean; service_id?: string | null; created_at: string; updated_at: string;
  /** Release Gate (when the client can open finding details). Missing until the release-gate migration is applied. */
  release_rule?: "paid" | "plan" | "now"; release_invoice_id?: string | null; release_payments?: number; released_at?: string | null; released_by?: string | null;
  /** Report Builder (20261212 migration; missing before it). */
  report?: EngagementReport; report_published_at?: string | null;
  /** What the client reads under their tracker in the Client Portal. */
  client_now?: string | null; client_next?: string | null;
  /** Who runs it (a profile id) and its human number, e.g. ENG-1001 (filled in by the database). */
  owner_id?: string | null; number?: string | null;
};
export type Question = { id: string; engagement_type_id: string; section: string; prompt: string; help: string | null; field_type: string; options: string[]; required: boolean; sort_order: number };
export type Finding = { id: string; engagement_id: string; title: string; category: string | null; description: string | null; recommendation: string | null; annual_impact: number | null; one_time_cost: number | null; priority: string; effort: string | null; status: string; client_visible: boolean; sort_order: number;
  /** Set when the client approved it in the Client Portal. */
  client_decision?: string | null; client_decided_at?: string | null; client_decided_by?: string | null;
  /** Release Gate: which payment opens it (1 = the first). Missing until the release-gate migration is applied. */
  release_step?: number;
  /** Finding Detail (20261212 migration; missing before it): how sure we are, private notes, proof files. Admin only. */
  confidence?: "High" | "Medium" | "Low" | null; internal_note?: string | null; proof_file_ids?: string[];
  calculation_id?: string | null; comparison_id?: string | null; created_at?: string };
/** Report Builder settings on an engagement. Section keys come from src/lib/report.ts. */
export type EngagementReport = { summary?: string | null; next_steps?: string | null; order?: string[]; hidden?: string[] };
export type Task = { id: string; engagement_id: string; title: string; status: string; due_date: string | null; assigned_to: string | null; client_action: boolean; sort_order: number };
export type Meeting = { id: string; engagement_id: string | null; company_id: string | null; title: string; meeting_type: string | null; scheduled_at: string | null; duration_minutes: number | null; location: string | null; attendees: string | null; summary: string | null; key_points: string | null; action_items: string | null; status: string };
export type ServicePhase = { name: string; start_week: number; end_week: number; steps: string[] };
export type CatalogService = {
  id: string; name: string; description: string | null; code: string | null; unit: string | null; default_rate: number | null;
  engagement_type_id: string | null; active: boolean; sort_order: number;
  kind: string; summary: string | null; best_for: string | null; outcomes: string[];
  pricing_model: string | null; price_min: number | null; price_max: number | null; contingency_pct: number | null; price_note: string | null;
  duration_min_weeks: number | null; duration_max_weeks: number | null; duration_label: string | null;
  phases: ServicePhase[]; deliverables: string[]; not_included: string[]; client_responsibilities: string[];
  addon_ids: string[]; client_visible: boolean; internal_notes: string | null;
  /** Files to ask the client for when an engagement starts. Undefined until the 20261207 migration is applied. */
  starting_files?: string[];
  /** Cost item catalog (20261211 migration). Undefined until applied. */
  retired?: boolean;
  pricing_recipe?: PricingRecipe | null;
  package_price?: number | null;
  /** Packages: the items inside (from service_package_items). */
  package_items?: PackageItem[];
};
export type PackageItem = { id?: string; package_id: string; item_id: string; qty: number; sort: number };
export const fmtDateTime = (d: string | null | undefined) => d ? new Date(d).toLocaleString("en-US", { month: "short", day: "2-digit", hour: "numeric", minute: "2-digit" }) : "—";
export const fmtTime = (d: string | null | undefined) => d ? new Date(d).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "—";

/** Came in through the website consultation form (marked "Website Lead" in the CRM). */
export const isWebsiteLead = (r: { lead_source?: string | null; tags?: string[] }) => r.lead_source === "Website Inquiry" || !!r.tags?.includes("Website Lead");
