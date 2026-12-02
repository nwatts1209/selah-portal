import { notFound } from "next/navigation";
import { getSessionProfile } from "@/lib/supabase/server";
import { getCompanyLites, getContacts, getEngagementTypes, getPickLists } from "@/lib/data";
import type { Company, Engagement, FileRow, Finding, Meeting, Task } from "@/lib/types";
import { getEngagementQuestions, getQuestionLibrary } from "@/lib/questionData";
import type { FileRequest } from "@/components/portal-admin/PortalPanels";
import { EngagementView } from "./EngagementView";
import type { LoggedComm } from "@/components/crm/EngagementComms";
import { DocumentsRollup } from "@/components/docs/DocumentsRollup";
import { SavingsPanel } from "@/components/crm/SavingsPanel";
import { getSavedCalcs } from "@/lib/tools/data";
import { getOrgSettings } from "@/lib/docs/data";
import { cleanTerms, cleanVendor, defaultTerms, type SavingsInvoice } from "@/lib/savings";
import { cleanSteps, factsFrom, fixedFee, depositOf, type CheckRow } from "@/lib/process";
import { depositAmount } from "@/lib/startEngagement";
import { toService } from "@/lib/services";
import type { NextStepCtx } from "@/components/engagement-flow/NextStep";

export const dynamic = "force-dynamic";

export default async function EngagementPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params; const { tab } = await searchParams;
  const { sb, profile } = await getSessionProfile();
  const { data: e } = await sb.from("engagements").select("*").eq("id", id).maybeSingle();
  if (!e) notFound();
  const eng = e as Engagement;
  const [{ data: company }, types, companies, contacts, pickLists, qs, lib, freq, svc, fnd, tsk, mtg, fls, hist, comms, svT, svV, svI, org, calcs, esv, docs, chk] = await Promise.all([
    sb.from("companies").select("*").eq("id", eng.company_id).maybeSingle(),
    getEngagementTypes(), getCompanyLites(), getContacts(), getPickLists(),
    getEngagementQuestions(id),
    tab === "discovery" ? getQuestionLibrary() : Promise.resolve({ questions: [], links: [] }),
    sb.from("file_requests").select("*").eq("engagement_id", id).order("sort").order("created_at"),
    eng.service_id ? sb.from("services").select("name").eq("id", eng.service_id).maybeSingle() : Promise.resolve({ data: null }),
    sb.from("findings").select("*").eq("engagement_id", id).order("sort_order").order("created_at"),
    sb.from("engagement_tasks").select("*").eq("engagement_id", id).order("sort_order").order("created_at"),
    sb.from("engagement_meetings").select("*").eq("engagement_id", id).order("scheduled_at", { ascending: false }),
    sb.from("files").select("*").eq("engagement_id", id).order("created_at", { ascending: false }),
    sb.from("engagement_stage_history").select("stage, entered_at").eq("engagement_id", id).order("entered_at"),
    sb.from("logged_communications").select("id, kind, outlook_id, subject, from_name, from_email, to_text, occurred_at, body_html, preview, web_link, meeting_id, created_at").eq("engagement_id", id).order("occurred_at", { ascending: false }),
    sb.from("savings_terms").select("*").eq("engagement_id", id).maybeSingle(),
    sb.from("savings_vendors").select("*").eq("engagement_id", id).order("sort").order("created_at"),
    sb.from("savings_invoices").select("*, documents(number, status)").eq("engagement_id", id),
    getOrgSettings(), getSavedCalcs({ engagementId: id }),
    sb.from("engagement_services").select("sort, services(*)").eq("engagement_id", id).order("sort"),
    sb.from("documents").select("id, number, doc_type, status, sent_at, title, total, extras, created_at, document_lines(service_id, qty, rate)").eq("engagement_id", id).order("created_at", { ascending: false }),
    sb.from("engagement_checklist").select("item_key, done_at, skipped").eq("engagement_id", id),
  ]);
  const typeName = types.find((t) => t.id === eng.engagement_type_id)?.name ?? "";
  const vendors = (svV.data ?? []).map((v) => cleanVendor(v));
  const showSavings = /bill|vendor|cost/i.test(typeName) || !!svT.data || vendors.length > 0;
  type InvJoin = SavingsInvoice & { documents: { number: string; status: string } | { number: string; status: string }[] | null };
  const invoices: SavingsInvoice[] = ((svI.data ?? []) as InvJoin[]).map(({ documents, ...i }) => { const d = Array.isArray(documents) ? documents[0] : documents;
    return { ...i, amount: Number(i.amount), credit_share: Number(i.credit_share), fee_credit: Number(i.fee_credit), months_covered: Number(i.months_covered), number: d?.number ?? null, status: d?.status ?? null }; });
  // Next Step card: what the data says has happened, and what the one-click buttons need.
  type DocRow = { id: string; number: string | null; doc_type: string; status: string; sent_at: string | null; title: string | null; total: number; extras: Record<string, unknown> | null; document_lines: { service_id: string | null; qty: number; rate: number }[] };
  const docRows = (docs.data ?? []) as DocRow[];
  const { data: sigRows } = docRows.length ? await sb.from("signature_requests").select("document_id, kind, status, reminder_days").in("document_id", docRows.map((d) => d.id)) : { data: [] };
  const engServices = (esv.data ?? []).map((r) => (Array.isArray(r.services) ? r.services[0] : r.services)).filter(Boolean).map((r) => toService(r as Record<string, unknown>));
  const facts = factsFrom({
    primaryContactId: eng.primary_contact_id, contacts: contacts.filter((x) => x.company_id === eng.company_id), serviceCount: engServices.length || (eng.service_id ? 1 : 0),
    commsCount: (comms.data ?? []).length, meetings: (mtg.data ?? []) as Meeting[], docs: docRows, sigs: (sigRows ?? []) as { document_id: string | null; kind: string; status: string; reminder_days: number | null }[],
    questions: qs, findings: (fnd.data ?? []) as Finding[], clientNow: eng.client_now ?? null, files: (fls.data ?? []) as FileRow[], tasks: (tsk.data ?? []) as Task[],
  });
  const live = docRows.filter((d) => d.status !== "Void");
  const proposal = live.find((d) => d.doc_type === "proposal");
  const dep = live.find((d) => d.doc_type === "invoice" && d.extras?.deposit === true);
  const main = contacts.find((x) => x.id === eng.primary_contact_id) ?? null;
  const fromProposal = proposal?.extras?.deposit_on_sign ? depositAmount({ lines: proposal.document_lines.map((l) => ({ ...l, qty: Number(l.qty), rate: Number(l.rate) })) as never, extras: proposal.extras as never }) : 0;
  const nextCtx: NextStepCtx = {
    companyId: eng.company_id, engagementId: id, stage: eng.stage, clientNow: eng.client_now ?? null, clientNext: eng.client_next ?? null,
    mainContact: main ? { id: main.id, first_name: main.first_name, email: main.email, portal_access: main.portal_access } : null,
    proposal: proposal ? { id: proposal.id, number: proposal.number, total: Number(proposal.total) || 0 } : null,
    depositInvoice: dep ? { id: dep.id, number: dep.number } : null,
    depositAmount: fromProposal || depositOf(engServices.map((x) => fixedFee(x))),
    serviceId: eng.service_id ?? null, draftQuestions: qs.filter((q) => q.status === "draft").length,
    fileRequests: ((freq.data ?? []) as FileRequest[]).filter((r) => r.status === "open").length, findings: facts.findings.total, hasSavings: showSavings,
  };
  const steps = cleanSteps((org as unknown as { process_steps?: unknown }).process_steps);
  const savings = showSavings && tab === "savings"
    ? <SavingsPanel engagementId={id} saved={svT.data ? cleanTerms(svT.data) : null} defaults={defaultTerms(id, org)} vendors={vendors} invoices={invoices} /> : null;
  return (
    <EngagementView engagement={eng} company={company as Company} types={types} companies={companies} contacts={contacts} pickLists={pickLists}
      questions={qs} library={lib.questions} fileRequests={(freq.data ?? []) as FileRequest[]} serviceName={(svc.data as { name: string } | null)?.name ?? null}
      stageHistory={(hist.data ?? []) as { stage: string; entered_at: string }[]} findings={(fnd.data ?? []) as Finding[]} tasks={(tsk.data ?? []) as Task[]} meetings={(mtg.data ?? []) as Meeting[]} files={(fls.data ?? []) as FileRow[]}
      comms={(comms.data ?? []) as LoggedComm[]} tab={tab ?? "overview"} userName={profile?.full_name || profile?.email || ""}
      docsRollup={tab === "documents" ? <DocumentsRollup engagementId={id} /> : null}
      savings={showSavings ? { node: savings, count: vendors.length } : undefined} calcs={calcs}
      process={{ steps, facts, checks: (chk.data ?? []) as CheckRow[], ctx: nextCtx }} />
  );
}
