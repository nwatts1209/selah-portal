/** Form definitions for every editable record. One RecordForm renders all of them. */
import { term, getTermOverrides } from "./terms";
import { withArticle } from "@/lib/terms";
export type FieldType = "text" | "textarea" | "number" | "money" | "percent" | "date" | "datetime" | "select" | "check" | "tags" | "company" | "contact" | "url" | "email" | "phone" | "ein" | "zip" | "state" | "domain" | "address" | "lines" | "phases" | "multi";
export type FieldDef = {
  name: string; label: string; type: FieldType;
  options?: string[];      // fixed choices
  pickList?: string;       // choices from pick_list_items
  required?: boolean; full?: boolean; placeholder?: string; help?: string;
  tidy?: boolean;          // fix ALL CAPS / all lowercase into Title Case on save
  phase?: "Intake" | "Discovery";
};

export const STATUSES = ["Lead", "Prospect", "Client", "Former Client", "Not A Fit"] as const;
export const STATUS_PILL: Record<string, string> = { Lead: "p-info", Prospect: "p-att", Client: "p-done", "Former Client": "p-mute", "Not A Fit": "p-bad" };
export const VISIBILITY = ["Internal", "Shared With Client", "Locked Until Paid"] as const;

/** Built on demand so labels pick up the user's renamed terms (Settings → App Terms). */
function buildForms(): Record<string, FieldDef[]> {
  const co = term("company"), loc = term("location"), eng = term("engagement"), svc = term("catalogService");
  return {
  companies: [
    { name: "name", label: `${co.singular} Name`, type: "text", required: true, phase: "Intake" },
    { name: "legal_name", label: "Legal Name", type: "text", phase: "Intake" },
    { name: "dba", label: "DBA / Also Known As", type: "text", phase: "Intake" },
    { name: "aliases", label: "Other Names (For Search)", type: "tags", help: "Former names, nicknames, abbreviations. Comma separated.", phase: "Intake" },
    { name: "status", label: "Status", type: "select", options: [...STATUSES], required: true },
    { name: "lead_source", label: "Lead Source", type: "select", pickList: "lead_source" },
    { name: "industry", label: "Industry", type: "select", pickList: "industry", phase: "Intake" },
    { name: "naics_code", label: "NAICS Code", type: "text", phase: "Intake" },
    { name: "employee_count", label: "Number Of Employees", type: "number", phase: "Intake" },
    { name: "revenue_range", label: "Annual Revenue", type: "select", pickList: "revenue_range", phase: "Intake" },
    { name: "year_founded", label: "Year Founded", type: "number", phase: "Intake" },
    { name: "ownership_type", label: "Ownership", type: "select", pickList: "ownership_type", phase: "Intake" },
    { name: "entity_type", label: "Entity Type", type: "select", pickList: "entity_type", phase: "Intake" },
    { name: "ein", label: "EIN", type: "ein", placeholder: "12-3456789", phase: "Intake" },
    { name: "fiscal_year_end", label: "Fiscal Year End", type: "select", options: ["January 31", "February 28", "March 31", "April 30", "May 31", "June 30", "July 31", "August 31", "September 30", "October 31", "November 30", "December 31"], phase: "Intake" },
    { name: "main_phone", label: "Main Phone", type: "phone", phase: "Intake" },
    { name: "website", label: "Website", type: "domain", placeholder: "example.com", phase: "Intake" },
    { name: "customer_since", label: "Client Since", type: "date" },
    { name: "payment_terms", label: "Payment Terms", type: "select", pickList: "doc_terms", help: `Used as the default terms and due date on ${term("invoice").inSentencePlural}.` },
    { name: "billing_email", label: "Billing Email", type: "email", help: `Shown in the Bill To block on ${term("invoice").inSentencePlural}.` },
    { name: "brand_color", label: "Brand Color", type: "text", placeholder: "#C2410C", help: "Used for the logo tile until a logo is uploaded." },
    { name: "google_maps_url", label: "Google Maps Listing", type: "url", phase: "Intake" },
    { name: "google_rating", label: "Google Rating", type: "number", phase: "Intake", help: "Stars from Google (1 to 5). Filled in by Find On Google." },
    { name: "google_review_count", label: "Google Reviews", type: "number", phase: "Intake" },
    { name: "business_hours", label: "Business Hours (One Day Per Line)", type: "lines", full: true, phase: "Intake" },
    { name: "linkedin_url", label: "LinkedIn", type: "url" },
    { name: "facebook_url", label: "Facebook", type: "url" },
    { name: "instagram_url", label: "Instagram", type: "url" },
    { name: "tags", label: "Tags", type: "tags", help: "Comma separated, e.g. Field Service, Fleet" },
    { name: "description", label: "Description", type: "textarea", full: true, phase: "Intake" },
    { name: "notes", label: "Internal Notes", type: "textarea", full: true },
  ],
  contacts: [
    { name: "first_name", label: "First Name", type: "text", required: true, tidy: true },
    { name: "last_name", label: "Last Name", type: "text", tidy: true },
    { name: "job_title", label: "Job Title", type: "text" },
    { name: "department", label: "Department", type: "text" },
    { name: "company_id", label: co.singular, type: "company", help: `Leave empty for people not tied to a ${co.inSentence}.` },
    { name: "reports_to_id", label: "Reports To", type: "contact" },
    { name: "email", label: "Email", type: "email" },
    { name: "phone_mobile", label: "Mobile Phone", type: "phone" },
    { name: "phone_office", label: "Office Phone", type: "phone" },
    { name: "linkedin_url", label: "LinkedIn", type: "url" },
    { name: "preferred_contact_method", label: "Preferred Contact Method", type: "select", options: ["Email", "Phone", "Text", "Any"] },
    { name: "status", label: "Status", type: "select", options: ["Active", "Former"] },
    { name: "portal_access", label: "Client Portal Access", type: "check" },
    { name: "portal_role", label: "Portal Role", type: "select", options: ["Owner/Admin", "Team Member", "Billing Only", "View Only"] },
    { name: "notes", label: "Notes", type: "textarea", full: true },
  ],
  company_locations: [
    { name: "name", label: `${loc.singular} Name`, type: "text", required: true, placeholder: "e.g. Main Office" },
    { name: "location_type", label: "Type", type: "select", pickList: "location_type" },
    { name: "is_primary", label: `Primary ${loc.singular}`, type: "check", help: `Shown on the ${co.singular} Profile. Only one ${loc.inSentence} can be primary.` },
    { name: "address1", label: "Street Address", type: "address", full: true, help: "Type a street address or a business name, then pick the match to fill in city, state and ZIP." },
    { name: "address2", label: "Suite / Unit", type: "text" },
    { name: "city", label: "City", type: "text", tidy: true },
    { name: "state", label: "State", type: "state", placeholder: "TN" },
    { name: "postal_code", label: "ZIP", type: "zip" },
    { name: "phone", label: "Phone", type: "phone" },
    { name: "employee_count", label: `Staff At This ${loc.singular}`, type: "number" },
    { name: "notes", label: "Notes", type: "textarea", full: true },
  ],
  company_domains: [
    { name: "domain", label: term("domain").singular, type: "domain", required: true, placeholder: "example.com" },
    { name: "used_for", label: "Used For", type: "select", pickList: "domain_used_for" },
    { name: "registrar", label: "Registrar", type: "text" },
    { name: "dns_host", label: "DNS Host", type: "text" },
    { name: "email_provider", label: "Email Provider", type: "text" },
    { name: "renewal_date", label: "Renewal Date", type: "date" },
    { name: "auto_renew", label: "Auto-Renews", type: "check" },
    { name: "notes", label: "Notes", type: "textarea", full: true },
  ],
  company_services: [
    { name: "kind", label: "Type", type: "select", options: ["Software", "Vendor / Service"], required: true },
    { name: "category", label: "Category", type: "select", pickList: "service_category" },
    { name: "name", label: "Product / Service", type: "text", required: true },
    { name: "vendor", label: term("vendor").singular, type: "text" },
    { name: "account_ref", label: "Account / Policy Number", type: "text", help: "Store only the last 4 digits." },
    { name: "users_count", label: "Users / Lines", type: "number" },
    { name: "monthly_cost", label: "Monthly Cost", type: "money" },
    { name: "billing_frequency", label: "Billed", type: "select", pickList: "billing_frequency" },
    { name: "contract_end", label: "Contract Ends", type: "text", placeholder: "e.g. Apr 2027 or Month-To-Month" },
    { name: "auto_renew", label: "Auto-Renews", type: "check" },
    { name: "notes", label: "Notes", type: "textarea", full: true },
  ],
  research_notes: [
    { name: "category", label: "Category", type: "select", pickList: "note_category" },
    { name: "label", label: "What", type: "text", required: true, placeholder: "e.g. Gross margin (TTM)" },
    { name: "value", label: "Value / Finding", type: "text", placeholder: "e.g. 38.5%" },
    { name: "source", label: "Source", type: "text", placeholder: "e.g. P&L from controller" },
    { name: "noted_on", label: "Date", type: "date" },
  ],
  folders: [
    { name: "name", label: `${term("folder").singular} Name`, type: "text", required: true },
    { name: "default_tags", label: `Default Tags For New ${term("file").plural}`, type: "tags" },
    { name: "default_visibility", label: "Default Visibility", type: "select", options: [...VISIBILITY] },
  ],
  contact_roles: [
    { name: "name", label: `${term("role").short} Name`, type: "text", required: true },
    { name: "description", label: "What It Means", type: "text", full: true },
    { name: "is_key", label: `Key ${term("role").short} (Shown On ${co.singular} Page)`, type: "check" },
    { name: "is_internal", label: "Internal Only (Hidden From Clients)", type: "check" },
    { name: "sort_order", label: "Sort Order", type: "number" },
  ],
  engagements: [
    { name: "name", label: `${eng.singular} Name`, type: "text", required: true, placeholder: "e.g. Ridgeline — Vendor Cost Review", full: true },
    { name: "company_id", label: co.singular, type: "company", required: true },
    { name: "service_id", label: svc.singular, type: "select", help: `Fills in the type, fee and target end date from the ${svc.inSentence}.` },
    { name: "engagement_type_id", label: `${eng.singular} Type`, type: "select", required: true },
    { name: "stage", label: "Stage", type: "select", options: ["Lead", "Proposal", "Discovery", "Audit", "Recommendations", "Implementation", "Closed"], required: true },
    { name: "status", label: "Status", type: "select", options: ["Active", "On Hold", "Complete", "Lost"], required: true },
    { name: "primary_contact_id", label: `Primary ${term("contact").singular}`, type: "contact" },
    { name: "owner_id", label: "Owner", type: "select", help: `Who runs this ${eng.inSentence}.` },
    { name: "fee_type", label: "Fee Type", type: "select", options: ["Fixed Fee", "Hourly", "Contingency", "Retainer", "Hybrid"] },
    { name: "fee_amount", label: "Fixed Fee / Retainer Amount", type: "money" },
    { name: "hourly_rate", label: "Hourly Rate", type: "money" },
    { name: "contingency_pct", label: "Contingency Of Savings", type: "percent" },
    { name: "estimated_hours", label: "Estimated Hours", type: "number" },
    { name: "estimated_savings", label: "Estimated Annual Savings", type: "money" },
    { name: "start_date", label: "Start Date", type: "date" },
    { name: "target_end_date", label: "Target End Date", type: "date" },
    { name: "scope_summary", label: "Scope Summary", type: "textarea", full: true },
    { name: "goals", label: "Client Goals", type: "textarea", full: true },
    { name: "internal_notes", label: "Internal Notes", type: "textarea", full: true },
  ],
  findings: [
    { name: "title", label: term("finding").singular, type: "text", required: true, full: true },
    { name: "category", label: "Category", type: "select", pickList: "service_category" },
    { name: "priority", label: "Priority", type: "select", options: ["High", "Medium", "Low"], required: true },
    { name: "effort", label: "Effort", type: "select", options: ["Quick Win", "Moderate", "Major Project"] },
    { name: "status", label: "Status", type: "select", options: ["Identified", "Recommended", "Approved", "Implemented", "Declined"], required: true },
    { name: "annual_impact", label: "Annual $ Impact", type: "money", help: "Yearly savings or added profit if implemented." },
    { name: "one_time_cost", label: "One-Time Cost To Implement", type: "money" },
    { name: "client_visible", label: "Show To Client", type: "check", help: "Shows in their Client Portal, where they can approve it." },
    { name: "description", label: "What We Found", type: "textarea", full: true },
    { name: "recommendation", label: "Recommendation", type: "textarea", full: true },
  ],
  engagement_tasks: [
    { name: "title", label: term("task").singular, type: "text", required: true, full: true },
    { name: "status", label: "Status", type: "select", options: ["To Do", "In Progress", "Waiting On Client", "Done"], required: true },
    { name: "due_date", label: "Due Date", type: "date" },
    { name: "assigned_to", label: "Assigned To", type: "text", placeholder: "e.g. Nathan" },
    { name: "client_action", label: "Client Needs To Do This", type: "check", help: "Shows in their Waiting On You list later." },
    { name: "notes", label: "Notes", type: "textarea", full: true },
  ],
  task_templates: [
    { name: "title", label: term("task").singular, type: "text", required: true, full: true, tidy: true },
    { name: "client_action", label: "Client Does This", type: "check", help: `Shows under Due From Client instead of Due From Us.` },
    { name: "due_days", label: "Due (Days After Start)", type: "number", help: `0 = the ${eng.inSentence} start date. Leave blank for no date.` },
    { name: "assigned_to", label: "Assigned To", type: "text", placeholder: "e.g. Nathan" },
    { name: "notes", label: "Notes", type: "textarea", full: true, help: `Copied onto the ${term("task").inSentence} when it's added.` },
  ],
  engagement_meetings: [
    { name: "title", label: `${term("meeting").singular} Title`, type: "text", required: true, full: true },
    { name: "meeting_type", label: "Type", type: "select", options: ["Discovery Call", "Site Visit", "Interview", "Check-In", "Presentation", "Other"] },
    { name: "status", label: "Status", type: "select", options: ["Scheduled", "Completed", "Canceled"], required: true },
    { name: "scheduled_at", label: "Date & Time", type: "datetime" },
    { name: "duration_minutes", label: "Length (Minutes)", type: "number" },
    { name: "location", label: "Location", type: "text", placeholder: "Address, Zoom, Phone…" },
    { name: "attendees", label: "Attendees", type: "text", full: true },
    { name: "summary", label: "Summary", type: "textarea", full: true, help: `Paste the cleaned-up AI summary here, or upload it as ${withArticle(term("file").inSentence)} below.` },
    { name: "key_points", label: "Key Points", type: "textarea", full: true },
    { name: "action_items", label: "Action Items", type: "textarea", full: true },
  ],
  services: [
    { name: "name", label: `${svc.singular} Name`, type: "text", required: true, full: true },
    { name: "code", label: "Code", type: "text", placeholder: "e.g. EA-100" },
    { name: "kind", label: "Type", type: "select", options: ["Core Service", "Add-On", "Hourly & Day Rate", "Package", "Expense"], required: true },
    { name: "engagement_type_id", label: `${eng.singular} Type`, type: "select" },
    { name: "pricing_model", label: "Pricing Model", type: "select", options: ["Fixed Fee", "Hourly", "Contingency", "Retainer", "Per Day", "Per Item", "Per Mile"] },
    { name: "price_min", label: "Price (From)", type: "money", help: `Used as the line rate on ${term("document").inSentencePlural}.` },
    { name: "price_max", label: "Price (Up To)", type: "money", help: "Leave empty for one set price." },
    { name: "contingency_pct", label: "Contingency Of Savings", type: "percent" },
    { name: "unit", label: "Line Unit", type: "select", options: ["Each", "Hour", "Day", "Month", "Mile", "Project"] },
    { name: "price_note", label: "Price Note", type: "text", full: true, placeholder: `e.g. 50% at kickoff, 50% at ${term("finding").inSentencePlural} presentation` },
    { name: "duration_min_weeks", label: "Shortest Timeline (Weeks)", type: "number" },
    { name: "duration_max_weeks", label: "Longest Timeline (Weeks)", type: "number", help: `Sets the target end date on new ${eng.inSentencePlural}.` },
    { name: "duration_label", label: "Timeline Label", type: "text", placeholder: "e.g. 4–6 Weeks, 1 Day, As Needed" },
    { name: "summary", label: "One-Line Summary (Client-Facing)", type: "textarea", full: true },
    { name: "best_for", label: "Best For", type: "textarea", full: true },
    { name: "outcomes", label: "Client Gets (One Per Line)", type: "lines", full: true },
    { name: "phases", label: "Scope & Timeline Phases", type: "phases", full: true },
    { name: "deliverables", label: "Deliverables (One Per Line)", type: "lines", full: true },
    { name: "not_included", label: "Not Included (One Per Line)", type: "lines", full: true },
    { name: "client_responsibilities", label: "Client Does (One Per Line)", type: "lines", full: true },
    { name: "starting_files", label: "Files To Request (One Per Line)", type: "lines", full: true, help: `Asked of the client when a new ${eng.inSentence} starts, e.g. Last 3 phone bills.` },
    { name: "addon_ids", label: "Suggested Add-Ons", type: "multi", full: true },
    { name: "description", label: "Line Item Detail", type: "textarea", full: true, help: `The gray line under the item on ${term("proposal").inSentencePlural} and ${term("invoice").inSentencePlural}.` },
    { name: "client_visible", label: "Shown To Clients", type: "check" },
    { name: "active", label: "Active", type: "check" },
    { name: "internal_notes", label: "Internal Notes", type: "textarea", full: true, help: "Never shown to clients." },
  ],
  discovery_questions: [
    { name: "section", label: "Topic", type: "text", required: true, placeholder: "e.g. Telecom" },
    { name: "audience", label: "Who Answers", type: "select", pickList: "question_audience", help: "Who at the client usually knows the answer (Owner, Office Manager, IT…)." },
    { name: "field_type", label: "Answer Type", type: "select", options: ["text", "textarea", "number", "money", "percent", "date", "select", "multiselect", "yes_no", "file"], required: true },
    { name: "prompt", label: "Question", type: "text", required: true, full: true },
    { name: "help", label: "Help Text", type: "text", full: true },
    { name: "options", label: "Choices (For Pick Lists)", type: "tags", help: "Comma separated. Used for select and multiselect." },
    { name: "unit", label: "Unit (For Numbers)", type: "text", placeholder: "lines, users, locations…" },
    { name: "min_value", label: "Must Be At Least", type: "number" },
    { name: "saves_to", label: "Answer Saves To", type: "text", placeholder: "e.g. Vendor › Verizon › Lines Billed", help: "Where the answer lands on the client's record." },
    { name: "sort_order", label: "Sort Order", type: "number" },
    { name: "required", label: "Required", type: "check" },
  ],
  engagement_types: [
    { name: "name", label: `${eng.singular} Type`, type: "text", required: true, full: true },
    { name: "short_name", label: "Short Name", type: "text" },
    { name: "default_fee_type", label: "Default Fee Type", type: "select", options: ["Fixed Fee", "Hourly", "Contingency", "Retainer", "Hybrid"] },
    { name: "color", label: "Color", type: "text", placeholder: "#C5A059" },
    { name: "sort_order", label: "Sort Order", type: "number" },
    { name: "active", label: "Active", type: "check" },
    { name: "description", label: "Description", type: "textarea", full: true },
  ],
  };
}
let formsCache: { key: unknown; forms: Record<string, FieldDef[]> } | null = null;
function forms(): Record<string, FieldDef[]> {
  const key = getTermOverrides();
  if (!formsCache || formsCache.key !== key) formsCache = { key, forms: buildForms() };
  return formsCache.forms;
}
/** Every form, by table. Each lookup returns labels with the current terms applied. */
export const FORMS: Record<string, FieldDef[]> = {};
for (const k of Object.keys(buildForms())) Object.defineProperty(FORMS, k, { enumerable: true, get: () => forms()[k] });

/** Columns that server actions may write, per table. */
export const WRITABLE: Record<string, string[]> = Object.fromEntries(
  Object.entries(FORMS).map(([t, f]) => [t, f.map((x) => x.name)]),
);
WRITABLE.company_locations.push("company_id");
WRITABLE.company_domains.push("company_id");
WRITABLE.company_services.push("company_id");
WRITABLE.research_notes.push("company_id", "engagement_id");
WRITABLE.folders.push("parent_id", "company_id");
WRITABLE.companies.push("logo_path", "google_place_id");
WRITABLE.files = ["name", "folder_id", "company_id", "engagement_id", "meeting_id", "file_role", "tags", "visibility", "storage_path", "mime_type", "size_bytes", "uploaded_by_name"];
WRITABLE.findings.push("engagement_id");
WRITABLE.engagement_tasks.push("engagement_id", "template_id", "sort_order");
WRITABLE.task_templates.push("service_id", "sort");
WRITABLE.engagement_meetings.push("engagement_id", "company_id");
WRITABLE.discovery_questions.push("engagement_type_id", "archived");
WRITABLE.engagements.push("client_now", "client_next");
WRITABLE.file_requests = ["label", "status", "engagement_id", "company_id", "sort", "contact_id"];
WRITABLE.services.push("sort_order", "pricing_recipe", "package_price", "retired");
WRITABLE.pick_list_items = ["list_key", "value", "sort_order"];

export const INTAKE_FIELDS = FORMS.companies.filter((f) => f.phase === "Intake").map((f) => f.name);
