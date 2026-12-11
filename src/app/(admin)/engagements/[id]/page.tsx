import { notFound, redirect } from "next/navigation";
import { getSessionProfile, supabaseServer } from "@/lib/supabase/server";
import { getCompanyLites, getContacts, getEngagementTypes, getPickLists, logoUrls } from "@/lib/data";
import type { Company, Engagement, FileRow, Finding, Meeting, Note, Task } from "@/lib/types";
import { getEngagementQuestions } from "@/lib/questionData";
import type { FileRequest, PortalMessage } from "@/components/portal-admin/PortalPanels";
import { EngagementView, type DocEvent, type SigRow } from "./EngagementView";
import type { LoggedComm } from "@/components/crm/EngagementComms";
import { SavingsPanel } from "@/components/crm/SavingsPanel";
import { DashboardTab } from "@/components/engagement-v2/dashboard/DashboardTab";
import { DiscoveryTab } from "@/components/engagement-v2/discovery/DiscoveryTab";
import { CalculatorsTab } from "@/components/engagement-v2/calculators/CalculatorsTab";
import { getDocRows, getOrgSettings } from "@/lib/docs/data";
import { todayIso } from "@/components/docs/format";
import { cleanTerms, cleanVendor, defaultTerms, type SavingsInvoice } from "@/lib/savings";
import { cleanSteps, factsFrom, fixedFee, depositOf, type CheckRow } from "@/lib/process";
import { depositAmount } from "@/lib/startEngagement";
import { toService } from "@/lib/services";
import type { NextStepCtx } from "@/components/engagement-flow/NextStep";
import { getActionStates } from "@/lib/crmData";

export const dynamic = "force-dynamic";

/** Old tab keys (bookmarks, notifications, Home links) → where that content lives now. */
const MOVED: Record<string, string> = { meetings: "activity&f=meeting", communications: "activity&f=email", tasks: "activity&f=task", questions: "discovery" };

export default async function EngagementPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; f?: string }> }) {
  const { id } = await params; const { tab, f } = await searchParams;
  if (tab && MOVED[tab]) redirect(`/engagements/${id}?tab=${MOVED[tab]}`);
  // The login check and the engagement load run side by side.
  const sbEarly = await supabaseServer();
  const [{ sb, profile }, { data: e }] = await Promise.all([getSessionProfile(), sbEarly.from("engagements").select("*").eq("id", id).maybeSingle()]);
  if (!e) notFound();
  const eng = e as Engagement;
  const [{ data: company, logos }, types, companies, contacts, pickLists, qs, freq, fnd, tsk, mtg, fls, comms, svT, svV, svI, org, esv, docs, chk, docRows, notes, msgs, hist, actionStates, { data: ownerRow }] = await Promise.all([
    // Company and its logo link in one chain, so the logo doesn't wait for everything else.
    sb.from("companies").select("*").eq("id", eng.company_id).maybeSingle()
      .then(async (r) => ({ data: r.data, logos: r.data ? await logoUrls([r.data as Company]) : ({} as Record<string, string>) })),
    getEngagementTypes(), getCompanyLites(), getContacts(), getPickLists(),
    getEngagementQuestions(id),
    sb.from("file_requests").select("*").eq("engagement_id", id).order("sort").order("created_at"),
    sb.from("findings").select("*").eq("engagement_id", id).order("sort_order").order("created_at"),
    sb.from("engagement_tasks").select("*").eq("engagement_id", id).order("sort_order").order("created_at"),
    sb.from("engagement_meetings").select("*").eq("engagement_id", id).order("scheduled_at", { ascending: false }),
    sb.from("files").select("*").eq("engagement_id", id).order("created_at", { ascending: false }),
    sb.from("logged_communications").select("id, kind, outlook_id, subject, from_name, from_email, to_text, occurred_at, body_html, preview, web_link, meeting_id, created_at").eq("engagement_id", id).order("occurred_at", { ascending: false }),
    sb.from("savings_terms").select("*").eq("engagement_id", id).maybeSingle(),
    sb.from("savings_vendors").select("*").eq("engagement_id", id).order("sort").order("created_at"),
    sb.from("savings_invoices").select("*, documents(number, status)").eq("engagement_id", id),
    getOrgSettings(),
    sb.from("engagement_services").select("sort, services(*)").eq("engagement_id", id).order("sort"),
    sb.from("documents").select("id, number, doc_type, status, sent_at, title, total, extras, created_at, document_lines(service_id, qty, rate), signature_requests(document_id, kind, status, reminder_days, expires_at, created_at, completed_at)").eq("engagement_id", id).order("created_at", { ascending: false }),
    sb.from("engagement_checklist").select("item_key, done_at, skipped").eq("engagement_id", id),
    getDocRows({ engagementId: id }),
    sb.from("research_notes").select("*").eq("company_id", eng.company_id).or(`engagement_id.is.null,engagement_id.eq.${id}`).order("noted_on", { ascending: false }),
    sb.from("portal_messages").select("*").eq("engagement_id", id).order("created_at", { ascending: false }).limit(200),
    sb.from("engagement_stage_history").select("stage, entered_at").eq("engagement_id", id).order("entered_at"),
    getActionStates(),
    eng.owner_id ? sb.from("profiles").select("full_name, email").eq("id", eng.owner_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const ownerName = (ownerRow?.full_name as string) || (ownerRow?.email as string) || "";
  const typeName = types.find((t) => t.id === eng.engagement_type_id)?.name ?? "";
  const vendors = (svV.data ?? []).map((v) => cleanVendor(v));
  const showSavings = /bill|vendor|cost/i.test(typeName) || !!svT.data || vendors.length > 0;
  type InvJoin = SavingsInvoice & { documents: { number: string; status: string } | { number: string; status: string }[] | null };
  const invoices: SavingsInvoice[] = ((svI.data ?? []) as InvJoin[]).map(({ documents, ...i }) => { const d = Array.isArray(documents) ? documents[0] : documents;
    return { ...i, amount: Number(i.amount), credit_share: Number(i.credit_share), fee_credit: Number(i.fee_credit), months_covered: Number(i.months_covered), number: d?.number ?? null, status: d?.status ?? null }; });
  // Next Step card: what the data says has happened, and what the one-click buttons need.
  type DocRow = { id: string; number: string | null; doc_type: string; status: string; sent_at: string | null; title: string | null; total: number; extras: Record<string, unknown> | null; document_lines: { service_id: string | null; qty: number; rate: number }[] };
  // Signature requests come along with the documents (one trip instead of two).
  const docsWithSigs = (docs.data ?? []) as (DocRow & { signature_requests?: SigRow[] | null })[];
  const sigs: SigRow[] = docsWithSigs.flatMap((d) => d.signature_requests ?? []);
  const docList: DocRow[] = docsWithSigs.map((d) => { const { signature_requests, ...rest } = d; void signature_requests; return rest; });
  const engServices = (esv.data ?? []).map((r) => (Array.isArray(r.services) ? r.services[0] : r.services)).filter(Boolean).map((r) => toService(r as Record<string, unknown>));
  const facts = factsFrom({
    primaryContactId: eng.primary_contact_id, contacts: contacts.filter((x) => x.company_id === eng.company_id), serviceCount: engServices.length || (eng.service_id ? 1 : 0),
    commsCount: (comms.data ?? []).length, meetings: (mtg.data ?? []) as Meeting[], docs: docList, sigs,
    questions: qs, findings: (fnd.data ?? []) as Finding[], clientNow: eng.client_now ?? null, files: (fls.data ?? []) as FileRow[], tasks: (tsk.data ?? []) as Task[],
  });
  const live = docList.filter((d) => d.status !== "Void");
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
    fileRequests: ((freq.data ?? []) as FileRequest[]).filter((r) => r.status === "open" || r.status === "not_sent").length, findings: facts.findings.total, hasSavings: showSavings,
  };
  const steps = cleanSteps((org as unknown as { process_steps?: unknown }).process_steps);
  const savings = showSavings && tab === "savings"
    ? <SavingsPanel engagementId={id} saved={svT.data ? cleanTerms(svT.data) : null} defaults={defaultTerms(id, org)} vendors={vendors} invoices={invoices} /> : null;
  const userName = profile?.full_name || profile?.email || "";
  const tabProps = { engagementId: id, companyId: eng.company_id, userName };
  return (
    <EngagementView engagement={eng} company={company as Company} logoUrl={company ? logos[company.id] : undefined} types={types} companies={companies} contacts={contacts} pickLists={pickLists}
      questions={qs} fileRequests={(freq.data ?? []) as FileRequest[]}
      findings={(fnd.data ?? []) as Finding[]} tasks={(tsk.data ?? []) as Task[]} meetings={(mtg.data ?? []) as Meeting[]} files={(fls.data ?? []) as FileRow[]}
      comms={(comms.data ?? []) as LoggedComm[]} notes={(notes.data ?? []) as Note[]} messages={(msgs.data ?? []) as PortalMessage[]}
      docs={docRows} docEvents={docList.map(({ id: did, number, doc_type, title, total, sent_at }) => ({ id: did, number, doc_type, title, total: Number(total) || 0, sent_at })) as DocEvent[]}
      sigs={sigs} savingsDocIds={invoices.map((i) => i.document_id).filter((x): x is string => !!x)} vendors={vendors}
      services={engServices.map((s) => s.name).filter(Boolean)}
      history={(hist.data ?? []) as { stage: string; entered_at: string }[]} deliverables={engServices.flatMap((s) => s.deliverables ?? [])} actionStates={actionStates}
      owner={ownerName} tab={tab ?? "overview"} filter={f ?? "all"} userName={userName} today={todayIso()} now={new Date().toISOString()}
      savings={showSavings ? { node: savings, count: vendors.length } : undefined}
      process={{ steps, facts, checks: (chk.data ?? []) as CheckRow[], ctx: nextCtx }}
      dashboard={tab === "dashboard" ? <DashboardTab {...tabProps} /> : null}
      discovery={tab === "discovery" ? <DiscoveryTab {...tabProps} /> : null}
      calculators={tab === "calculators" ? <CalculatorsTab {...tabProps} /> : null} />
  );
}
