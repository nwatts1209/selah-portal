/** Documents data shapes and per-type settings. Shared by server and client code. */
import { term } from "../terms";
import type { CatalogService } from "../types";
import type { SavingsTerms } from "../savings";
import type { PayOptionKey, PricingRecipe } from "../recipe";
export type DocType = "invoice" | "proposal" | "contract" | "change_order" | "document";

export type DocSection = { id: string; title: string; sort: number };
export type DocLine = {
  id: string; section_id: string | null; item_no: string | null; service_id: string | null; code: string | null;
  description: string; detail: string | null; qty: number; unit: string | null; rate: number; is_reimbursable: boolean; sort: number;
};
export type DocDiscount = { id: string; label: string; kind: "percent" | "amount"; value: number; scope: string; enabled: boolean; sort: number };
export type DocOption = { id: string; description: string; detail: string | null; amount: number; included: boolean; sort: number };
export type DocPayment = { id: string; paid_on: string; amount: number; method: string | null; reference: string | null };
export type DocClause = { id: string; clause_id: string | null; title: string; body: string; included: boolean; sort: number };
export type Milestone = { id: string; label: string; pct: number; due?: string };

/** Letterhead styles: a navy band across the top, or a minimal header with contact details in the footer. */
export type Letterhead = "band" | "minimal";
export const LETTERHEADS: { key: Letterhead; label: string; blurb: string }[] = [
  { key: "band", label: "Navy Band", blurb: "Navy band across the top with your logo and contact details." },
  { key: "minimal", label: "Minimal + Contact Footer", blurb: "Compact header; contact details in a footer on every page." },
];
export const isLetterhead = (v: unknown): v is Letterhead => v === "band" || v === "minimal";
export type DocSettings = { show_qur?: boolean; show_pay_box?: boolean; show_contract_summary?: boolean; show_signatures?: boolean; letterhead?: Letterhead;
  /** Proposal that is also the agreement: its terms (clauses) print under "Terms Of Agreement". */
  as_agreement?: boolean };
export type ContractNumbers = { original: number; prior_cos: number; previously_billed: number };
export type Signatures = { client_name?: string; client_title?: string; selah_name?: string; selah_title?: string; signed_on?: string };
export type DocExtras = {
  billing_period?: string;                 // invoice
  duration?: string;                       // proposal
  inclusions?: string[]; exclusions?: string[];
  schedule?: Milestone[];                  // proposal + contract payment schedule
  term?: string; fee_type?: string;        // contract
  signatures?: Signatures;
  reasons?: string[]; reason_text?: string; // change order
  respond_by?: string; schedule_days?: number; schedule_text?: string; billing_impact?: string;
  contract?: ContractNumbers;              // invoice contract summary + change order contract impact
  template_name?: string;                  // general document: the template it started from
  /** Proposal: make a draft deposit invoice when it is signed (pct of the lines for these fixed-fee services). */
  deposit_on_sign?: { pct: number; service_ids: string[] };
  /** Invoice: this is the deposit invoice made from a signed proposal. */
  deposit?: boolean;
  /** Number of the document this one was made from, kept when that document is deleted (source_doc_id then clears). */
  source_number?: string;
  /** Savings share from a Pricing Recipe item (bill audit): the terms, the estimate it's shown with, and the payment option picked. */
  savings_share?: SavingsShareBlock;
};
export type SavingsShareBlock = {
  service_id: string | null;
  /** The review fee line; its quantity is the number of bills. */
  review_line_id: string | null;
  recipe: PricingRecipe;
  /** Estimated monthly savings used to show the example amounts. */
  est_monthly: number;
  chosen: PayOptionKey | null;
};

export type DocHeader = {
  id: string | null; number: string | null; doc_type: DocType; status: string; title: string | null;
  company_id: string | null; engagement_id: string | null; contact_id: string | null; bill_to_address: string | null;
  issue_date: string; due_date: string | null; valid_until: string | null; terms: string | null; client_po: string | null;
  tax_rate: number; retainage_pct: number; summary: string | null; notes: string | null;
  settings: DocSettings; extras: DocExtras; source_doc_id: string | null; sent_at: string | null; is_example?: boolean;
};
export type DocFull = DocHeader & {
  sections: DocSection[]; lines: DocLine[]; discounts: DocDiscount[]; options: DocOption[]; payments: DocPayment[]; clauses: DocClause[];
};

/** A row in the documents list / rollups (stored totals, no child rows). */
export type DocRow = {
  id: string; number: string; doc_type: DocType; status: string; title: string | null;
  company_id: string | null; engagement_id: string | null; issue_date: string; due_date: string | null; valid_until: string | null;
  total: number; amount_paid: number; balance_due: number; retainage_amount: number; source_doc_id: string | null;
  is_example: boolean; payments: { paid_on: string; amount: number }[];
  /** Deposit invoice (extras.deposit). */
  deposit?: boolean;
  /** Number of the document it was made from (still shown after that document is deleted). */
  source_number?: string | null;
};

export type OrgSettings = {
  company_name: string; tagline: string | null; website: string | null; portal_url?: string | null; system_email?: string | null; email: string | null; phone: string | null;
  address1: string | null; city: string | null; state: string | null; postal_code: string | null;
  default_terms: string | null; default_tax_rate: number; default_valid_days: number;
  invoice_footer: string | null; remit_to: string | null; pay_online_text: string | null;
  signer_name: string | null; signer_title: string | null;
  address2?: string | null; show_address_on_website?: boolean | null;
  contact_name?: string | null; contact_title?: string | null; about_text?: string | null;
  linkedin_url?: string | null; google_business_url?: string | null; facebook_url?: string | null; instagram_url?: string | null;
  default_letterhead?: Letterhead | null;
  default_savings_share?: number | null; default_share_months?: number | null; default_upfront_discount?: number | null; default_review_fee?: number | null;
  default_card_rate?: number | null;
};
export type LibraryClause = { id: string; title: string; category: string | null; body: string; default_included: boolean; sort: number; active: boolean };

/** Lookup data the editor needs. */
export type DocLookups = {
  companies: { id: string; name: string; dba: string | null; aliases: string[] | null; website: string | null; main_phone: string | null; payment_terms: string | null; billing_email: string | null; legal_name: string | null; deleted_at?: string | null; status?: string | null }[];
  engagements: { id: string; company_id: string; name: string; stage?: string | null; fee_type: string | null; fee_amount: number | null; scope_summary: string | null; type_name: string | null }[];
  contacts: { id: string; company_id: string | null; first_name: string; last_name: string | null; email: string | null; job_title: string | null; phone_office: string | null; is_billing: boolean; is_signer: boolean }[];
  locations: { company_id: string; address1: string | null; address2: string | null; city: string | null; state: string | null; postal_code: string | null; is_primary: boolean }[];
  services: CatalogService[];
  terms: string[]; units: string[]; methods: string[];
  /** Bill audit savings terms per engagement (for {{savings_share}} and friends). */
  savings?: SavingsTerms[];
};

type TypeInfo = {
  label: string; short: string; prefix: string; fileTag: string; blurb: string;
  statuses: string[];          // statuses a person can pick
  auto: string[];              // statuses the app sets by itself
  primary: { label: string; status: string };
  pill: string;                // type pill class
};
/** Built on demand so labels pick up the user's renamed terms. */
const docTypes = (): Record<DocType, TypeInfo> => ({
  invoice: { label: term("invoice").singular, short: term("invoice").short, prefix: "INV", fileTag: "inv", blurb: "Bill a client for work done or a milestone reached.",
    statuses: ["Draft", "Sent", "Partially Paid", "Paid", "Void"], auto: ["Overdue"], primary: { label: "Save & Mark Sent", status: "Sent" }, pill: "p-att" },
  proposal: { label: term("proposal").singular, short: term("proposal").short, prefix: "PRO", fileTag: "pro", blurb: "Quote scope, price and optional add-ons for a client to accept.",
    statuses: ["Draft", "Sent", "Accepted", "Declined", "Void"], auto: ["Expired"], primary: { label: "Save & Mark Sent", status: "Sent" }, pill: "p-info" },
  contract: { label: term("contract").singular, short: term("contract").short, prefix: "CTR", fileTag: "ctr", blurb: `${term("engagement").singular} agreement or statement of work with clauses and signatures.`,
    statuses: ["Draft", "Sent", "Signed", "Active", "Completed", "Void"], auto: [], primary: { label: "Save & Mark Signed", status: "Signed" }, pill: "p-done" },
  document: { label: term("document").singular, short: "Doc", prefix: "DOC", fileTag: "doc", blurb: "Letters, NDAs, memos and anything else on your letterhead, from a template or a blank page.",
    statuses: ["Draft", "Sent", "Signed", "Final", "Void"], auto: [], primary: { label: "Save & Mark Sent", status: "Sent" }, pill: "p-vio" },
  change_order: { label: term("changeOrder").singular, short: term("changeOrder").short, prefix: "CO", fileTag: "co", blurb: `Change the scope, fee or timeline of a signed ${term("engagement").inSentence}.`,
    statuses: ["Draft", "Pending Approval", "Approved", "Declined", "Void"], auto: [], primary: { label: "Save & Send For Approval", status: "Pending Approval" }, pill: "p-mute" },
});
export const DOC_TYPE_KEYS: DocType[] = ["invoice", "proposal", "contract", "change_order", "document"];
/** Each lookup returns labels with the current terms applied. */
export const DOC_TYPES = {} as Record<DocType, TypeInfo>;
for (const k of DOC_TYPE_KEYS) Object.defineProperty(DOC_TYPES, k, { enumerable: true, get: () => docTypes()[k] });
export const isDocType = (s: string | null | undefined): s is DocType => !!s && s in DOC_TYPES;

export const STATUS_PILL: Record<string, string> = {
  Draft: "p-mute", Sent: "p-info", "Partially Paid": "p-att", Paid: "p-done", Overdue: "p-bad", Void: "p-mute",
  Accepted: "p-done", Declined: "p-bad", Expired: "p-bad", Signed: "p-done", Active: "p-info", Completed: "p-done",
  "Pending Approval": "p-att", Approved: "p-done",
};

export const CO_REASONS = ["Client Request", "Scope Addition", "Scope Reduction", "Timeline Change", "Fee Adjustment"];

export const newId = (): string => {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === "x" ? r : (r & 0x3) | 0x8).toString(16); });
};

/** A reusable starting point for general documents (Settings → Document Templates). */
export type TemplateSection = { title: string; body: string; included: boolean; optional?: boolean };
export type DocTemplateRow = {
  id: string; name: string; category: string; description: string | null; title: string | null; body: string | null;
  sections: TemplateSection[]; show_signatures: boolean; sort: number; active: boolean; updated_at: string;
};
export const TEMPLATE_CATEGORIES = ["General", "Agreements", "Letters", "Client Forms"];
/** Fill-in fields a template or document can use; they fill in from the document's company, contact and dates. */
export const FILL_FIELDS: { token: string; label: string }[] = [
  { token: "{{client}}", label: "Client Name" }, { token: "{{client_address}}", label: "Client Address" },
  { token: "{{client_signer}}", label: "Client Signer" }, { token: "{{client_signer_title}}", label: "Client Signer Title" },
  { token: "{{effective_date}}", label: "Document Date" }, { token: "{{today}}", label: "Today" },
  { token: "{{engagement}}", label: "Engagement" }, { token: "{{selah}}", label: "Selah Name" },
  { token: "{{selah_signer}}", label: "Selah Signer" }, { token: "{{selah_signer_title}}", label: "Selah Signer Title" },
  { token: "{{review_fee}}", label: "Review Fee (Total)" }, { token: "{{review_fee_per_bill}}", label: "Review Fee Per Bill" },
  { token: "{{bills_reviewed}}", label: "Bills Reviewed" }, { token: "{{savings_share}}", label: "Savings Share %" },
  { token: "{{share_months}}", label: "Share Period" }, { token: "{{billing_plan}}", label: "How Share Is Billed" },
  { token: "{{number_of_payments}}", label: "Number Of Payments" }, { token: "{{upfront_discount}}", label: "Up-Front Discount" },
];
