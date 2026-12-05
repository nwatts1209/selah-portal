"use server";
import { formatAs, type FormatKind } from "@/lib/format";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import { syncCompanyToWebsite } from "@/lib/companySync";
import { refreshWebsite } from "@/lib/websiteRefresh";
import { docPayload } from "./payload";
import { sanitizeHtml } from "./sanitize";
import type { DocFull, TemplateSection } from "./types";
import { term, withArticle } from "@/lib/terms";

type Result = { ok: true; id: string; number?: string; status?: string } | { ok: false; error: string };
const nul = (v: unknown) => (v === "" || v === undefined ? null : v);

function friendly(msg: string) {
  if (msg.includes("row-level security") || msg.includes("permission")) return "Your account doesn't have permission to do that.";
  if (msg.includes("violates foreign key")) return "That record is linked to something else and can't be changed this way.";
  if (msg.includes("company_id") && msg.includes("null")) return `Pick ${withArticle(term("company").inSentence)} first.`;
  return msg;
}

/** Saves the whole document. Totals are recomputed here so stored numbers always match the pricing rules. */
export async function saveDocument(doc: DocFull): Promise<Result> {
  if (!doc.company_id && doc.doc_type !== "document") return { ok: false, error: `Pick ${withArticle(term("company").inSentence)} first.` };
  const payload = docPayload(doc);
  const sb = await supabaseServer();
  const { data: id, error } = await sb.rpc("save_document", { p: payload });
  if (error) return { ok: false, error: friendly(error.message) };
  const { data: row } = await sb.from("documents").select("number, status").eq("id", id).single();
  revalidatePath("/", "layout");
  return { ok: true, id: id as string, number: row?.number, status: row?.status };
}

export type TemplateInput = {
  id?: string | null; name: string; category: string; description: string | null; title: string | null; body: string | null;
  sections: TemplateSection[]; show_signatures: boolean; sort: number; active?: boolean;
};
const templateRow = (t: TemplateInput) => ({
  name: t.name.trim(), category: t.category?.trim() || "General", description: nul(t.description?.trim()), title: nul(t.title?.trim()),
  body: nul(sanitizeHtml(t.body)), show_signatures: !!t.show_signatures, sort: Number(t.sort) || 100, active: t.active ?? true,
  sections: (t.sections ?? []).map((s) => ({ title: s.title ?? "", body: sanitizeHtml(s.body), included: s.included !== false, ...(s.optional ? { optional: true } : {}) })),
});

/** Add or update a document template (Settings → Document Templates). */
export async function saveTemplate(t: TemplateInput): Promise<Result> {
  if (!t.name?.trim()) return { ok: false, error: "Give the template a name." };
  const sb = await supabaseServer();
  const row = templateRow(t);
  const q = t.id ? sb.from("document_templates").update(row).eq("id", t.id).select("id").single() : sb.from("document_templates").insert(row).select("id").single();
  const { data, error } = await q;
  if (error) return { ok: false, error: friendly(error.message) };
  revalidatePath("/", "layout");
  return { ok: true, id: data.id };
}


/** "Save As Template": keeps the document's title, body, sections and signature setting (not the client). */
export async function templateFromDoc(doc: DocFull, name: string, category: string): Promise<Result> {
  return saveTemplate({
    name, category, description: null, title: doc.title, body: doc.summary, show_signatures: doc.settings?.show_signatures ?? false, sort: 500,
    sections: doc.clauses.map((c) => ({ title: c.title, body: c.body, included: c.included })),
  });
}

// Deleting a document goes through lib/deleteActions.ts protectedDelete (tiered protections + deletion log).

const COMPANY_KEYS = ["company_name", "portal_url", "tagline", "email", "phone", "address1", "address2", "city", "state", "postal_code", "show_address_on_website", "contact_name", "contact_title", "about_text", "linkedin_url", "google_business_url", "facebook_url", "instagram_url"];
const ORG_FIELDS = ["company_name", "tagline", "website", "portal_url", "system_email", "email", "phone", "address1", "city", "state", "postal_code", "default_terms", "default_tax_rate", "default_valid_days", "invoice_footer", "remit_to", "pay_online_text", "signer_name", "signer_title", "address2", "show_address_on_website", "contact_name", "contact_title", "about_text", "linkedin_url", "google_business_url", "facebook_url", "instagram_url", "default_letterhead", "default_savings_share", "default_share_months", "default_upfront_discount", "default_review_fee", "default_card_rate"];
export async function saveOrgSettings(values: Record<string, unknown>): Promise<{ ok: boolean; error?: string }> {
  const out: Record<string, unknown> = { id: 1, updated_at: new Date().toISOString() };
  const FMT: Record<string, FormatKind> = { portal_url: "url", system_email: "email", website: "url", email: "email", phone: "phone", city: "tidy", state: "state", postal_code: "zip", linkedin_url: "url", google_business_url: "url", facebook_url: "url", instagram_url: "url", address2: "tidy" };
  for (const k of ORG_FIELDS) if (k in values) out[k] = nul(FMT[k] && typeof values[k] === "string" ? formatAs(FMT[k], values[k] as string) : values[k]);
  out.default_tax_rate = Number(out.default_tax_rate) || 0;
  out.default_valid_days = Number(out.default_valid_days) || 30;
  for (const k of ["default_savings_share", "default_share_months", "default_upfront_discount", "default_review_fee", "default_card_rate"]) if (k in out) out[k] = Number(out[k]) || 0;
  if (out.default_share_months === 0) out.default_share_months = 12;
  if ("default_letterhead" in out && out.default_letterhead !== "minimal") out.default_letterhead = "band";
  if (!out.company_name) return { ok: false, error: "Company name is required." };
  const sb = await supabaseServer();
  const { error } = await sb.from("org_settings").upsert(out);
  if (error) return { ok: false, error: friendly(error.message) };
  // Company details live here; the public website gets a copy and is told to refresh
  if (COMPANY_KEYS.some((k) => k in values)) {
    try { await syncCompanyToWebsite(sb); await refreshWebsite(); } catch { /* the website still refreshes on its own within minutes */ }
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function saveClause(c: { id?: string | null; title: string; category: string | null; body: string; default_included: boolean; sort: number; active?: boolean }): Promise<{ ok: boolean; error?: string }> {
  if (!c.title?.trim()) return { ok: false, error: "Give the clause a title." };
  const row = { title: c.title.trim(), category: nul(c.category), body: sanitizeHtml(c.body), default_included: !!c.default_included, sort: Number(c.sort) || 0, active: c.active ?? true };
  const sb = await supabaseServer();
  const { error } = c.id ? await sb.from("contract_clauses").update(row).eq("id", c.id) : await sb.from("contract_clauses").insert(row);
  if (error) return { ok: false, error: friendly(error.message) };
  revalidatePath("/", "layout");
  return { ok: true };
}


// LATER (not built yet — placeholders so the buttons have somewhere to go):
// TODO(AI Polish): send the Services Provided summary to Claude and return a cleaner client-facing version.
export async function polishSummary(html: string): Promise<{ ok: false; error: string; html: string }> { return { ok: false, error: "AI Polish is coming in a later phase.", html }; }
// TODO(Email Send): email the PDF + a pay link to the bill-to contact.
export async function emailDocument(_id: string): Promise<{ ok: false; error: string }> { void _id; return { ok: false, error: "Email sending is coming in a later phase." }; }
// TODO(E-Sign): send proposals, contracts and change orders out for electronic signature.
export async function requestSignature(_id: string): Promise<{ ok: false; error: string }> { void _id; return { ok: false, error: "E-signature is coming in a later phase." }; }
// TODO(Stripe): create an online payment link for an invoice balance.
export async function createPaymentLink(_id: string): Promise<{ ok: false; error: string }> { void _id; return { ok: false, error: "Online payment links are coming in a later phase." }; }
// TODO(QuickBooks): push invoices and payments to QuickBooks Online.
// TODO(Recurring): generate monthly retainer invoices on a schedule.
// TODO(Time Entries): import unbilled time entries as invoice lines.
