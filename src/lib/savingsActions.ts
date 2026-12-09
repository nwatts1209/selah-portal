"use server";
import { revalidatePath } from "next/cache";
import { getSessionProfile } from "@/lib/supabase/server";
import { getOrgSettings } from "@/lib/docs/data";
import { blankDoc, blankLine } from "@/lib/docs/convert";
import { saveDocument } from "@/lib/docs/actions";
import { dueDateFromTerms } from "@/lib/docs/pricing";
import { billedSoFar, buildSchedule, cleanTerms, maxPayments, cleanVendor, defaultTerms, monthLabel, money, monthlySaved, monthsText, pctText, savingsTotals, type SavingsInvoice, type SavingsTerms, type SavingsVendor } from "@/lib/savings";

type Result = { ok: true; id?: string; number?: string } | { ok: false; error: string };

async function admin() {
  const { sb, profile } = await getSessionProfile();
  if (!profile || profile.role !== "admin") throw new Error("Only admins can change savings.");
  return sb;
}
const fail = (e: unknown): Result => ({ ok: false, error: e instanceof Error ? e.message : "Something went wrong." });
const n = (v: unknown) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };

export async function saveSavingsTerms(t: SavingsTerms): Promise<Result> {
  try {
    const sb = await admin();
    const row = {
      engagement_id: t.engagement_id, bills_reviewed: Math.max(0, Math.round(n(t.bills_reviewed))), fee_per_bill: Math.max(0, n(t.fee_per_bill)),
      review_fee: Math.max(0, Math.round(n(t.bills_reviewed))) * Math.max(0, n(t.fee_per_bill)), share_pct: Math.min(100, Math.max(0, n(t.share_pct))),
      share_months: Math.min(120, Math.max(1, Math.round(n(t.share_months)))), start_month: t.start_month ? `${t.start_month.slice(0, 7)}-01` : null,
      plan: t.plan, cadence_months: Math.min(60, Math.max(1, Math.round(n(t.cadence_months)))),
      payments: t.plan === "upfront" || t.plan === "as_you_save" || t.payments == null ? null : Math.min(maxPayments(t), Math.max(1, Math.round(n(t.payments)))), upfront_discount_pct: Math.min(100, Math.max(0, n(t.upfront_discount_pct))),
      share_on_credits: !!t.share_on_credits, credit_review_fee: !!t.credit_review_fee, updated_at: new Date().toISOString(),
    } as Record<string, unknown>;
    // Newer columns (20261211 migration): only sent when used, so saving keeps working before it is applied.
    if (t.plan === "as_you_save" || (t.save_months != null && t.save_months !== t.share_months)) row.save_months = Math.min(120, Math.max(1, Math.round(n(t.save_months ?? t.share_months))));
    if (t.locked_monthly_savings != null) row.locked_monthly_savings = Math.max(0, n(t.locked_monthly_savings));
    const { error } = await sb.from("savings_terms").upsert(row);
    if (error) throw new Error(error.message);
    revalidatePath(`/engagements/${t.engagement_id}`);
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function saveSavingsVendor(v: Partial<SavingsVendor> & { engagement_id: string; vendor: string }): Promise<Result> {
  try {
    if (!v.vendor?.trim()) throw new Error("Give the vendor a name.");
    const sb = await admin();
    const row = {
      engagement_id: v.engagement_id, vendor: v.vendor.trim(), category: v.category || null, was_monthly: n(v.was_monthly), now_monthly: n(v.now_monthly),
      one_time_credit: n(v.one_time_credit), status: v.status === "Verified" ? "Verified" : "Estimated",
      verified_on: v.status === "Verified" ? (v.verified_on || new Date().toISOString().slice(0, 10)) : null,
      notes: v.notes?.trim() || null, sort: n(v.sort), updated_at: new Date().toISOString(),
    };
    const q = v.id ? sb.from("savings_vendors").update(row).eq("id", v.id).select("id").single() : sb.from("savings_vendors").insert(row).select("id").single();
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    revalidatePath(`/engagements/${v.engagement_id}`);
    return { ok: true, id: data.id };
  } catch (e) { return fail(e); }
}

export async function deleteSavingsVendor(id: string, engagementId: string): Promise<Result> {
  try {
    const sb = await admin();
    const { error } = await sb.from("savings_vendors").delete().eq("id", id);
    if (error) throw new Error(error.message);
    revalidatePath(`/engagements/${engagementId}`);
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** Turns the next billing-schedule row into a draft invoice in Documents. */
export async function createSavingsInvoice(engagementId: string): Promise<Result> {
  try {
    const sb = await admin();
    const [{ data: eng }, { data: tr }, { data: vr }, { data: done }, org] = await Promise.all([
      sb.from("engagements").select("id, company_id, primary_contact_id, name").eq("id", engagementId).single(),
      sb.from("savings_terms").select("*").eq("engagement_id", engagementId).maybeSingle(),
      sb.from("savings_vendors").select("*").eq("engagement_id", engagementId).order("sort").order("created_at"),
      sb.from("savings_invoices").select("*").eq("engagement_id", engagementId),
      getOrgSettings(),
    ]);
    if (!eng) throw new Error("Engagement not found.");
    const terms = tr ? cleanTerms(tr) : defaultTerms(engagementId, org);
    const vendors = (vr ?? []).map((x) => cleanVendor(x));
    const prior = billedSoFar((done ?? []) as SavingsInvoice[]);
    const row = buildSchedule(terms, vendors, prior)[0];
    if (!row) throw new Error("Every month in the share period has been invoiced.");
    const tot = savingsTotals(vendors, terms);
    if (tot.monthly <= 0 && row.creditShare <= 0) throw new Error("Mark at least one vendor Verified before invoicing.");

    const today = new Date().toISOString().slice(0, 10);
    const doc = blankDoc("invoice", org, [], today);
    const sid = doc.sections[0].id;
    const period = row.months <= 1 ? monthLabel(row.month, 0) : `${monthLabel(row.month, 0)} – ${monthLabel(row.month, Math.ceil(row.months) - 1)}`;
    const line = (sort: number, description: string, detail: string, qty: number, unit: string, rate: number) => ({ ...blankLine(sid, sort), description, detail, qty, unit, rate });
    const lines = row.months > 0 ? [line(0, `Savings Share: ${row.label}`, `${pctText(terms.share_pct)} of ${money(tot.monthly)} verified monthly savings × ${monthsText(row.months)}`, 1, "Each", row.shareAmount)] : [];
    if (row.creditShare > 0) lines.push(line(1, "Savings Share: One-Time Credits Recovered", `${pctText(terms.share_pct)} of ${money(tot.credits)} in refunds and credits`, 1, "Each", row.creditShare));
    if (row.discount > 0) lines.push(line(4, `Up-Front Payment Discount (${pctText(terms.upfront_discount_pct)})`, "For paying the full savings share up front", 1, "Each", -row.discount));
    if (row.feeCredit > 0) lines.push(line(3, "Review Fee Credit", `${money(terms.review_fee)} review fee, spread evenly across the savings share payments`, 1, "Each", -row.feeCredit));
    const ver = vendors.filter((v: SavingsVendor) => v.status === "Verified");
    const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const summary = `<p><b>Savings Summary</b></p><ul>${ver.map((v) => `<li>${esc(v.vendor)}: ${money(v.was_monthly)} → ${money(v.now_monthly)} per month (${money(monthlySaved(v))} saved)${v.one_time_credit ? `, plus ${money(v.one_time_credit)} recovered` : ""}</li>`).join("")}</ul><p>Total verified savings: ${money(tot.monthly)} per month. You keep ${pctText(100 - terms.share_pct)} of the savings for the first ${terms.share_months} months and 100% after that.</p>`;
    const full = {
      ...doc, company_id: eng.company_id, engagement_id: eng.id, contact_id: eng.primary_contact_id ?? null,
      title: `Savings Share · ${row.label}`, summary, lines, due_date: dueDateFromTerms(today, doc.terms),
      extras: { ...doc.extras, billing_period: period },
    };
    const saved = await saveDocument(full);
    if (!saved.ok) throw new Error(saved.error);
    const nextIndex = Math.max(-1, ...(done ?? []).map((d) => Number(d.period_index))) + 1;
    const { error } = await sb.from("savings_invoices").insert({ engagement_id: eng.id, period_index: nextIndex, document_id: saved.id, amount: row.amount,
      label: row.label, start_month: row.month, months_covered: row.months, credit_share: row.creditShare, fee_credit: row.feeCredit });
    if (error) throw new Error(error.message);
    revalidatePath(`/engagements/${eng.id}`);
    return { ok: true, id: saved.id, number: saved.number };
  } catch (e) { return fail(e); }
}
