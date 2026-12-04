"use server";
import { revalidatePath } from "next/cache";
import { getSessionProfile } from "@/lib/supabase/server";
import { getClauseLibrary, getDocLookups, getOrgSettings } from "@/lib/docs/data";
import { applyCompany, blankDoc } from "@/lib/docs/convert";
import { saveDocument } from "@/lib/docs/actions";
import { todayIso } from "@/components/docs/format";
import { toService } from "@/lib/services";
import { cleanSteps, isDefault, mergeStarting, type ProcessStep } from "@/lib/process";
import { buildProposal, defaultName, feeFields, groupServices, targetEnd, type StartInput } from "@/lib/startEngagement";
import { STAGES, type CatalogService } from "@/lib/types";
import { term } from "@/lib/terms";

/** Start Engagement guide, Next Step card and Your Process (Settings). Admin only. */
type Fail = { ok: false; error: string };
type Sb = Awaited<ReturnType<typeof getSessionProfile>>["sb"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOPE: Fail = { ok: false, error: "Only admins can do that." };
const friendly = (m: string) => m.includes("row-level security") ? "Your account doesn't have permission to do that." : m.includes("check constraint") ? "That value isn't allowed here." : m;

async function admin() {
  const { sb, profile } = await getSessionProfile();
  if (!profile || profile.role !== "admin") return null;
  return { sb, name: profile.full_name || profile.email || "Selah" };
}

/* ------------------------------------------------------------------ Starting questions + file requests ---------- */

const COPY = "id, prompt, help, section, field_type, options, unit, min_value, saves_to";
type LibRow = { id: string; prompt: string; help: string | null; section: string | null; field_type: string; options: string[] | null; unit: string | null; min_value: number | null; saves_to: string | null };

/** One service's starting questions (its set, or its engagement type's questions when it has no set) and files. */
async function startingFor(sb: Sb, s: CatalogService): Promise<{ questions: LibRow[]; files: string[] }> {
  const { data } = await sb.from("service_questions").select(`sort, discovery_questions!inner(${COPY}, archived)`).eq("service_id", s.id).order("sort");
  let qs = (data ?? []).map((r) => (Array.isArray(r.discovery_questions) ? r.discovery_questions[0] : r.discovery_questions) as unknown as LibRow & { archived: boolean })
    .filter((q) => q && !q.archived) as LibRow[];
  if (!qs.length && s.engagement_type_id) {
    const { data: t } = await sb.from("discovery_questions").select(COPY).eq("engagement_type_id", s.engagement_type_id).eq("archived", false).order("sort_order");
    qs = (t ?? []) as LibRow[];
  }
  return { questions: qs, files: s.starting_files ?? [] };
}

/** Adds questions (as drafts, skipping ones already there) and file requests (skipping labels already asked). */
async function queueStarting(sb: Sb, engagementId: string, companyId: string, services: CatalogService[], withFiles: boolean) {
  const merged = mergeStarting(await Promise.all(services.map((s) => startingFor(sb, s))));
  const { data: haveQ } = await sb.from("engagement_questions").select("question_id, sort").eq("engagement_id", engagementId);
  const had = new Set((haveQ ?? []).map((r) => r.question_id as string));
  let sort = Math.max(0, ...(haveQ ?? []).map((r) => Number(r.sort) || 0));
  const rows = merged.questions.filter((q) => !had.has(q.id)).map((q) => ({
    engagement_id: engagementId, question_id: q.id, prompt: q.prompt, help: q.help, section: q.section, field_type: q.field_type,
    options: q.options ?? [], unit: q.unit, min_value: q.min_value, saves_to: q.saves_to, custom: false, status: "draft", sort: (sort += 10),
  }));
  if (rows.length) { const { error } = await sb.from("engagement_questions").insert(rows); if (error) return { error: friendly(error.message), questions: 0, files: 0 }; }
  let files = 0;
  if (withFiles && merged.files.length) {
    const { data: haveF } = await sb.from("file_requests").select("label, sort").eq("engagement_id", engagementId).neq("status", "cancelled");
    const asked = new Set((haveF ?? []).map((r) => String(r.label).trim().toLowerCase()));
    let fs = Math.max(0, ...(haveF ?? []).map((r) => Number(r.sort) || 0));
    const add = merged.files.filter((f) => !asked.has(f.toLowerCase())).map((label) => ({ company_id: companyId, engagement_id: engagementId, label, sort: (fs += 10) }));
    if (add.length) { const { error } = await sb.from("file_requests").insert(add); if (error) return { error: friendly(error.message), questions: rows.length, files: 0 }; files = add.length; }
  }
  return { error: null, questions: rows.length, files };
}

async function servicesOf(sb: Sb, engagementId: string): Promise<CatalogService[]> {
  const { data } = await sb.from("engagement_services").select("sort, services(*)").eq("engagement_id", engagementId).order("sort");
  return (data ?? []).map((r) => (Array.isArray(r.services) ? r.services[0] : r.services)).filter(Boolean).map((r) => toService(r as Record<string, unknown>));
}

/* ------------------------------------------------------------------ Start Engagement ---------------------------- */

export type Created = { id: string; name: string; proposalId: string | null };

export async function startEngagement(input: StartInput): Promise<{ ok: true; created: Created[]; warnings: string[] } | Fail> {
  const a = await admin(); if (!a) return NOPE;
  const { sb } = a;
  if (!UUID.test(input.companyId)) return { ok: false, error: `Pick ${term("company").inSentence} first.` };
  const ids = [...new Set((input.serviceIds ?? []).filter((x) => UUID.test(x)))];
  if (!ids.length && !input.custom) return { ok: false, error: `Pick at least one ${term("catalogService").inSentence}.` };
  const contactId = input.contactId && UUID.test(input.contactId) ? input.contactId : null;
  const start = /^\d{4}-\d{2}-\d{2}$/.test(input.start ?? "") ? input.start : null;

  const [{ data: co }, { data: svcRows }, { data: portal }] = await Promise.all([
    sb.from("companies").select("id, name, dba").eq("id", input.companyId).maybeSingle(),
    ids.length ? sb.from("services").select("*").in("id", ids) : Promise.resolve({ data: [] }),
    sb.from("contacts").select("id").eq("company_id", input.companyId).eq("portal_access", true).limit(1),
  ]);
  if (!co) return { ok: false, error: `That ${term("company").inSentence} could not be found.` };
  const byId = new Map((svcRows ?? []).map((r) => { const s = toService(r as Record<string, unknown>); return [s.id, s]; }));
  const picked = ids.map((x) => byId.get(x)).filter((x): x is CatalogService => !!x);
  // Someone at this company can already sign in: hold file requests until "Send Starting Questions" so they don't appear early.
  const filesNow = !(portal ?? []).length;

  const needDocs = input.opts.proposal;
  const [org, library, lookups] = needDocs ? await Promise.all([getOrgSettings(), getClauseLibrary(), getDocLookups()]) : [null, [], null];
  const today = todayIso();
  const groups = groupServices(picked.map((s) => s.id), input.bundle);
  const created: Created[] = []; const warnings: string[] = [];

  for (const g of groups) {
    const svcs = g.map((x) => byId.get(x)!).filter(Boolean);
    const name = (groups.length === 1 ? input.name?.trim() : "") || defaultName(co, svcs);
    const row = {
      company_id: co.id, name: name.slice(0, 200), stage: "Lead", status: "Active", primary_contact_id: contactId,
      service_id: svcs[0]?.id ?? null, start_date: start, target_end_date: targetEnd(start, svcs),
      scope_summary: svcs.map((s) => s.summary).filter(Boolean).join("\n\n") || null,
      ...feeFields(svcs),
    };
    const { data: e, error } = await sb.from("engagements").insert(row).select("id").single();
    if (error || !e) return { ok: false, error: friendly(error?.message ?? "Could not save.") };
    const id = e.id as string;
    if (svcs.length) {
      const { error: es } = await sb.from("engagement_services").insert(svcs.map((s, i) => ({ engagement_id: id, service_id: s.id, sort: i * 10 })));
      if (es) warnings.push(`${term("catalogService").plural} list: ${friendly(es.message)}`);
    }
    let proposalId: string | null = null;
    if (needDocs && org && lookups) {
      let doc = applyCompany(blankDoc("proposal", org, library, today), co.id, lookups);
      doc = { ...doc, engagement_id: id, contact_id: contactId ?? doc.contact_id };
      const main = lookups.contacts.find((c) => c.id === contactId);
      if (main && doc.extras.signatures && !doc.extras.signatures.client_name) doc.extras = { ...doc.extras, signatures: { ...doc.extras.signatures, client_name: [main.first_name, main.last_name].filter(Boolean).join(" "), client_title: main.job_title ?? "" } };
      doc = buildProposal(doc, svcs, { title: name.split(" — ").pop() ?? name, agreement: input.opts.agreement, deposit: input.opts.deposit, library });
      const r = await saveDocument(doc);
      if (r.ok) proposalId = r.id; else warnings.push(`${term("proposal").singular}: ${r.error}`);
    }
    if (input.opts.queue && svcs.length) {
      const q = await queueStarting(sb, id, co.id, svcs, filesNow);
      if (q.error) warnings.push(q.error);
    }
    created.push({ id, name, proposalId });
  }
  revalidatePath(`/companies/${co.id}`); revalidatePath("/engagements");
  return { ok: true, created, warnings };
}

/* ------------------------------------------------------------------ Next Step card ------------------------------ */

const KEY = /^[\w.-]{1,60}$/;

/** Tick or untick one checklist item by hand. */
export async function setChecklistItem(engagementId: string, key: string, done: boolean): Promise<{ ok: true } | Fail> {
  const a = await admin(); if (!a) return NOPE;
  if (!UUID.test(engagementId) || !KEY.test(key)) return { ok: false, error: "That item could not be found." };
  const q = done
    ? a.sb.from("engagement_checklist").upsert({ engagement_id: engagementId, item_key: key, done_at: new Date().toISOString(), done_by: a.name, skipped: false })
    : a.sb.from("engagement_checklist").delete().eq("engagement_id", engagementId).eq("item_key", key);
  const { error } = await q;
  if (error) return { ok: false, error: friendly(error.message) };
  revalidatePath(`/engagements/${engagementId}`);
  return { ok: true };
}

/** Skip the rest of a step (its unfinished items are marked skipped), then optionally move the stage on. */
export async function skipStep(engagementId: string, keys: string[], nextStage: string | null): Promise<{ ok: true } | Fail> {
  const a = await admin(); if (!a) return NOPE;
  if (!UUID.test(engagementId)) return { ok: false, error: "That engagement could not be found." };
  const list = (keys ?? []).filter((k) => KEY.test(k));
  if (list.length) {
    const { error } = await a.sb.from("engagement_checklist").upsert(list.map((k) => ({ engagement_id: engagementId, item_key: k, done_at: new Date().toISOString(), done_by: a.name, skipped: true })));
    if (error) return { ok: false, error: friendly(error.message) };
  }
  if (nextStage && (STAGES as readonly string[]).includes(nextStage)) {
    // Same update as the stage tracker: a database trigger records the stage history.
    const { error } = await a.sb.from("engagements").update({ stage: nextStage, ...(nextStage === "Closed" ? { closed_date: todayIso() } : {}) }).eq("id", engagementId);
    if (error) return { ok: false, error: friendly(error.message) };
  }
  revalidatePath(`/engagements/${engagementId}`);
  return { ok: true };
}

/** "Send N Questions": adds any starting file requests still held back, then sends every draft question. */
export async function sendStartingRequests(engagementId: string): Promise<{ ok: true; questions: number; files: number } | Fail> {
  const a = await admin(); if (!a) return NOPE;
  const { data: e } = await a.sb.from("engagements").select("id, company_id").eq("id", engagementId).maybeSingle();
  if (!e) return { ok: false, error: "That engagement could not be found." };
  const q = await queueStarting(a.sb, e.id, e.company_id, await servicesOf(a.sb, e.id), true);
  if (q.error) return { ok: false, error: q.error };
  const now = new Date().toISOString();
  const { data, error } = await a.sb.from("engagement_questions").update({ status: "sent", sent_at: now, updated_at: now }).eq("engagement_id", e.id).eq("status", "draft").select("id");
  if (error) return { ok: false, error: friendly(error.message) };
  // File requests saved for later go out with them.
  const { error: fe } = await a.sb.from("file_requests").update({ status: "open", sent_at: now }).eq("engagement_id", e.id).eq("status", "not_sent");
  if (fe) return { ok: false, error: friendly(fe.message) };
  revalidatePath(`/engagements/${e.id}`);
  return { ok: true, questions: data?.length ?? 0, files: q.files };
}

/** "Share Findings": shows every finding that isn't declined to the client (they can approve them in the portal). */
export async function shareFindings(engagementId: string): Promise<{ ok: true; count: number } | Fail> {
  const a = await admin(); if (!a) return NOPE;
  const { data, error } = await a.sb.from("findings").update({ client_visible: true }).eq("engagement_id", engagementId).neq("status", "Declined").eq("client_visible", false).select("id");
  if (error) return { ok: false, error: friendly(error.message) };
  revalidatePath(`/engagements/${engagementId}`);
  return { ok: true, count: data?.length ?? 0 };
}

/* ------------------------------------------------------------------ Your Process (Settings) ---------------------- */

/** Saves the process steps. Null (or the same as the default) resets to the built-in process. */
export async function saveProcessSteps(steps: ProcessStep[] | null): Promise<{ ok: true } | Fail> {
  const a = await admin(); if (!a) return NOPE;
  const clean = steps ? cleanSteps(steps) : null;
  const value = clean && !isDefault(clean) ? clean : null;
  const { error } = await a.sb.from("org_settings").update({ process_steps: value, updated_at: new Date().toISOString() }).eq("id", 1);
  if (error) return { ok: false, error: friendly(error.message) };
  revalidatePath("/settings"); revalidatePath("/engagements", "layout");
  return { ok: true };
}
