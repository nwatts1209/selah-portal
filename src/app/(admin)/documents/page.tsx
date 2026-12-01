import { getClauseLibrary, getDocFull, getDocLookups, getDocRows, getDocTemplates, getOrgSettings } from "@/lib/docs/data";
import { applyCompany, applyEngagement, applyService, blankDoc, convertProposal, docFromTemplate, duplicateDoc } from "@/lib/docs/convert";
import { isDocType, type DocFull } from "@/lib/docs/types";
import { todayIso } from "@/components/docs/format";
import { DocumentsView } from "./DocumentsView";
import { term } from "@/lib/terms";

export const dynamic = "force-dynamic";

type SP = { doc?: string; new?: string; company?: string; engagement?: string; from?: string; dup?: string; service?: string; edit?: string; template?: string };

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
      if (sp.engagement) initial = applyEngagement(initial, sp.engagement, lookups);
      if (sp.service) initial = applyService(initial, sp.service, lookups);
    }
  }
  const sourceId = initial?.source_doc_id;
  const sourceNumber = sourceId ? rows.find((r) => r.id === sourceId)?.number ?? null : null;
  return <DocumentsView rows={rows} lookups={lookups} org={org} library={library} today={today}
    initial={initial} banner={banner} sourceNumber={sourceNumber} notFound={notFound} editorKey={JSON.stringify(sp)} startEditing={sp.edit === "1"} />;
}
