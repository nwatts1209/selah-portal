/** Form definitions for every editable record. One RecordForm renders all of them. */
export type FieldType = "text" | "textarea" | "number" | "money" | "date" | "select" | "check" | "tags" | "company" | "contact" | "url" | "email" | "phone" | "ein" | "zip" | "state" | "domain" | "address";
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

export const FORMS: Record<string, FieldDef[]> = {
  companies: [
    { name: "name", label: "Company Name", type: "text", required: true, phase: "Intake" },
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
    { name: "brand_color", label: "Brand Color", type: "text", placeholder: "#C2410C", help: "Used for the logo tile until a logo is uploaded." },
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
    { name: "company_id", label: "Company", type: "company", help: "Leave empty for people not tied to a company." },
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
    { name: "name", label: "Location Name", type: "text", required: true, placeholder: "e.g. Main Office" },
    { name: "location_type", label: "Type", type: "select", pickList: "location_type" },
    { name: "is_primary", label: "Primary Location", type: "check", help: "Shown on the Company Profile. Only one location can be primary." },
    { name: "address1", label: "Street Address", type: "address", full: true, help: "Type the street with the city and state (or ZIP), then pick the verified match to fill in the rest." },
    { name: "address2", label: "Suite / Unit", type: "text" },
    { name: "city", label: "City", type: "text", tidy: true },
    { name: "state", label: "State", type: "state", placeholder: "TN" },
    { name: "postal_code", label: "ZIP", type: "zip" },
    { name: "phone", label: "Phone", type: "phone" },
    { name: "employee_count", label: "Staff At This Location", type: "number" },
    { name: "notes", label: "Notes", type: "textarea", full: true },
  ],
  company_domains: [
    { name: "domain", label: "Domain", type: "domain", required: true, placeholder: "example.com" },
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
    { name: "vendor", label: "Vendor", type: "text" },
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
    { name: "name", label: "Folder Name", type: "text", required: true },
    { name: "default_tags", label: "Default Tags For New Files", type: "tags" },
    { name: "default_visibility", label: "Default Visibility", type: "select", options: [...VISIBILITY] },
  ],
  contact_roles: [
    { name: "name", label: "Role Name", type: "text", required: true },
    { name: "description", label: "What It Means", type: "text", full: true },
    { name: "is_key", label: "Key Role (Shown On Company Page)", type: "check" },
    { name: "is_internal", label: "Internal Only (Hidden From Clients)", type: "check" },
    { name: "sort_order", label: "Sort Order", type: "number" },
  ],
};

/** Columns that server actions may write, per table. */
export const WRITABLE: Record<string, string[]> = Object.fromEntries(
  Object.entries(FORMS).map(([t, f]) => [t, f.map((x) => x.name)]),
);
WRITABLE.company_locations.push("company_id");
WRITABLE.company_domains.push("company_id");
WRITABLE.company_services.push("company_id");
WRITABLE.research_notes.push("company_id");
WRITABLE.folders.push("parent_id", "company_id");
WRITABLE.companies.push("logo_path");
WRITABLE.files = ["name", "folder_id", "company_id", "tags", "visibility", "storage_path", "mime_type", "size_bytes", "uploaded_by_name"];
WRITABLE.pick_list_items = ["list_key", "value", "sort_order"];

export const INTAKE_FIELDS = FORMS.companies.filter((f) => f.phase === "Intake").map((f) => f.name);
