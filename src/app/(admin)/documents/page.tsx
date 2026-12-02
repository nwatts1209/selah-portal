import { getClauseLibrary, getDocFull, getDocLookups, getDocRows, getDocTemplates, getOrgSettings } from "@/lib/docs/data";
import { applyCompany, applyEngagement, applyService, blankDoc, blankLine, convertProposal, docFromTemplate, duplicateDoc, linkFields, linkedDoc, remainingInvoice } from "@/lib/docs/convert";
import { computeTotals } from "@/lib/docs/pricing";
import { invoicedAgainst } from "@/lib/docs/links";
import { isDocType, type DocFull } from "@/lib/docs/types";
import { todayIso } from "@/components/docs/format";
import { DocumentsView } from "./DocumentsView";
import { term } from "@/lib/terms";
import { getSessionProfile } from "@/lib/supabase/server";
import { tokensAllowSend, unseal } from "@/lib/microsoft";
import type { SigRequest } from "@/components/esign/SigningPanel";
import type { SavedSignature } from "@/lib/esignTypes";

export const dynamic = "force-dynamic";

type SP = { doc?: string; new?: string; company?: string; engagement?: string; from?: string; link?: string; remaining?: string; dup?: string; service?: string; edit?: string; template?: string; deposit?: string };

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const today = todayIso();
  const [rows, lookups, org, library] = await Promise.all([getDocRows(), getDocLookups(), getOrgSettings(), getClauseLibrary()]);
  let initial: DocFull | null = null;
  let banner: string | null = null;
  let notFound = false;
  if (sp.doc) {
    initial = await getDocFull(sp.doc);
    if (!initial) notFound = true;
  } else if (sp.new === "invoice" && Number(sp.deposit) > 0) {
    // Next Step "Create Invoice" for the deposit: one line, due on receipt, linked to the proposal (same company, engagement, contact).
    const amount = Math.round(Number(sp.deposit) * 100) / 100;
    const src = sp.from ? await getDocFull(sp.from) : null;
    let inv = blankDoc("invoice", org, library, today);
    const coId = src?.company_id ?? sp.company, engId = src?.engagement_id ?? sp.engagement;
    if (coId) inv = applyCompany(inv, coId, lookups);
    if (engId) inv = applyEngagement(inv, engId, lookups, library);
    if (src) inv = { ...inv, ...linkFields(src), contact_id: src.contact_id ?? inv.contact_id, bill_to_address: src.bill_to_address ?? inv.bill_to_address };
    const sid = inv.sections[0]?.id ?? null;
    initial = { ...inv, terms: "Due On Receipt", due_date: today, extras: { ...inv.extras, deposit: true },
      lines: [{ ...blankLine(sid ?? "", 0), section_id: sid, description: `50% Deposit${src?.title ? ` — ${src.title}` : ""}`, detail: src?.number ? `Per ${term(src.doc_type === "change_order" ? "changeOrder" : src.doc_type).singular} ${src.number}` : null, rate: amount }] };
    banner = `Deposit ${term("invoice").inSentence} filled in for you. Review it, then save.`;
  } else if (isDocType(sp.new)) {
    const srcId = sp.from || sp.link || sp.dup;
    const src = srcId ? await getDocFull(srcId) : null;
    if (src && sp.dup) {
      // A copy, not a conversion: no link back (duplicateDoc clears source_doc_id).
      initial = duplicateDoc(src, today);
      banner = `Copy of ${src.number}. It gets its own number when you save. Payments were not copied.`;
    } else if (src && sp.from && sp.remaining && src.doc_type === "proposal" && sp.new === "invoice") {
      const left = invoicedAgainst(rows, src.id, computeTotals(src).total);
      initial = remainingInvoice(src, left.remaining, org, today, left.invoiced);
      if (src.company_id) initial = { ...applyCompany(initial, src.company_id, lookups), ...linkFields(src), bill_to_address: src.bill_to_address ?? null };
      banner = `Remaining balance of ${term("proposal").inSentence} ${src.number}. Review it, then save to keep it.`;
    } else if (src && sp.from && src.doc_type === "proposal" && (sp.new === "invoice" || sp.new === "contract")) {
      initial = convertProposal(src, sp.new, org, library, today);
      banner = `Made from ${term("proposal").inSentence} ${src.number}. Review it, then save to keep it.`;
    } else if (src && (sp.from || sp.link)) {
      initial = linkedDoc(sp.new, src, org, library, lookups, today);
      if (sp.service) initial = applyService(initial, sp.service, lookups);
      banner = `Linked to ${src.number}. Review it, then save to keep it.`;
    } else {
      const tpl = sp.new === "document" && sp.template ? (await getDocTemplates(true)).find((t) => t.id === sp.template) : undefined;
      initial = tpl ? docFromTemplate(tpl, org, today) : blankDoc(sp.new, org, library, today);
      if (sp.company) initial = applyCompany(initial, sp.company, lookups);
      if (sp.engagement) initial = applyEngagement(initial, sp.engagement, lookups, library);
      if (sp.service) initial = applyService(initial, sp.service, lookups);
    }
  }
  // E-signature + email history for an opened document, the admin's saved signature, and whether Outlook can send.
  let esign: { requests: SigRequest[]; saved: SavedSignature | null; sendReady: boolean } | undefined;
  if (initial?.id) {
    const { sb, user } = await getSessionProfile();
    const [reqs, sig, integ] = await Promise.all([
      sb.from("signature_requests").select("id, code, kind, status, subject, created_at, completed_at, signed_pdf_path, expires_at, to_emails, signature_signers(id, party, name, email, status, signed_at, sort), signature_events(at, action, detail)")
        .eq("document_id", initial.id).order("created_at", { ascending: false }).order("at", { referencedTable: "signature_events", ascending: true }),
      sb.from("user_signatures").select("name, title, sig_type, sig_font, sig_image").eq("user_id", user?.id ?? "").maybeSingle(),
      sb.from("integrations").select("token_enc").eq("provider", "microsoft").eq("user_id", user?.id ?? "").eq("contacts_sync", true).maybeSingle(), // the ★ account sends
    ]);
    esign = { requests: (reqs.data ?? []) as SigRequest[], saved: (sig.data as SavedSignature | null) ?? null, sendReady: tokensAllowSend(unseal(integ.data?.token_enc ?? null)) };
  }
  const sourceId = initial?.source_doc_id;
  const sourceNumber = sourceId ? rows.find((r) => r.id === sourceId)?.number ?? null : null;
  return <DocumentsView rows={rows} lookups={lookups} org={org} library={library} today={today}
    initial={initial} banner={banner} sourceNumber={sourceNumber} notFound={notFound} editorKey={JSON.stringify(sp)} startEditing={sp.edit === "1"} esign={esign} />;
}
