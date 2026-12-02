import { getClauseLibrary, getDocFull, getDocLookups, getDocRows, getDocTemplates, getOrgSettings } from "@/lib/docs/data";
import { applyCompany, applyEngagement, applyService, blankDoc, blankLine, convertProposal, docFromTemplate, duplicateDoc } from "@/lib/docs/convert";
import { isDocType, type DocFull } from "@/lib/docs/types";
import { todayIso } from "@/components/docs/format";
import { DocumentsView } from "./DocumentsView";
import { term } from "@/lib/terms";
import { getSessionProfile } from "@/lib/supabase/server";
import { tokensAllowSend, unseal } from "@/lib/microsoft";
import type { SigRequest } from "@/components/esign/SigningPanel";
import type { SavedSignature } from "@/lib/esignTypes";

export const dynamic = "force-dynamic";

type SP = { doc?: string; new?: string; company?: string; engagement?: string; from?: string; dup?: string; service?: string; edit?: string; template?: string; deposit?: string };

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
    // Next Step "Create Invoice" for the deposit: one line, due on receipt, linked to the proposal.
    const amount = Math.round(Number(sp.deposit) * 100) / 100;
    let inv = blankDoc("invoice", org, library, today);
    if (sp.company) inv = applyCompany(inv, sp.company, lookups);
    if (sp.engagement) inv = applyEngagement(inv, sp.engagement, lookups, library);
    const src = sp.from ? rows.find((r) => r.id === sp.from && r.doc_type === "proposal") : undefined;
    const sid = inv.sections[0]?.id ?? null;
    initial = { ...inv, terms: "Due On Receipt", due_date: today, source_doc_id: src?.id ?? null, extras: { ...inv.extras, deposit: true },
      lines: [{ ...blankLine(sid ?? "", 0), section_id: sid, description: `50% Deposit${src?.title ? ` — ${src.title}` : ""}`, detail: src ? `Per ${term("proposal").singular} ${src.number}` : null, rate: amount }] };
    banner = `Deposit ${term("invoice").inSentence} filled in for you. Review it, then save.`;
  } else if (isDocType(sp.new)) {
    const src = sp.from || sp.dup ? await getDocFull((sp.from || sp.dup)!) : null;
    if (src && sp.dup) {
      initial = duplicateDoc(src, today);
      banner = `Copy of ${src.number}. It gets its own number when you save. Payments were not copied.`;
    } else if (src && sp.from && src.doc_type === "proposal" && (sp.new === "invoice" || sp.new === "contract")) {
      initial = convertProposal(src, sp.new, org, library, today);
      banner = `Made from ${term("proposal").inSentence} ${src.number}. Review it, then save to keep it.`;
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
