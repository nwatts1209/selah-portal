"use server";
import { revalidatePath } from "next/cache";
import { getSessionProfile } from "@/lib/supabase/server";
import { AUDIENCE_LIST, EXACT_NUMBER_RULE, FIELD_TYPES, cleanNumber, hasAnswer, hasChoices, isNumeric, mustBeExactNumber, type FieldType, type QStatus } from "@/lib/questions";

type Ok = { ok: true; id?: string; count?: number; archived?: boolean; message?: string };
type Fail = { ok: false; error: string };
type Sb = Awaited<ReturnType<typeof getSessionProfile>>["sb"];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ids = (list: unknown) => [...new Set((Array.isArray(list) ? list : []).filter((x): x is string => typeof x === "string" && UUID.test(x)))];

async function admin(): Promise<{ sb: Sb; name: string } | null> {
  const { sb, profile } = await getSessionProfile();
  if (!profile || profile.role !== "admin") return null;
  return { sb, name: profile.full_name || profile.email || "Selah" };
}
const NOPE: Fail = { ok: false, error: "Only admins can change questions." };
const friendly = (m: string) => m.includes("row-level security") ? "Your account doesn't have permission to do that." : m.includes("check constraint") ? "That value isn't allowed here." : m;

function after(engagementId?: string) {
  revalidatePath("/services", "layout");
  if (engagementId) revalidatePath(`/engagements/${engagementId}`);
}

/* ------------------------------------------------------------------ Question Library ---------------------------- */

export type QuestionInput = {
  prompt: string; help?: string | null; section?: string | null; field_type: string; options?: string[];
  unit?: string | null; min_value?: number | string | null; saves_to?: string | null; required?: boolean;
  /** Who Answers (Owner, Office Manager, IT…). */
  audience?: string | null;
};

/** Checks and tidies a question's wording, type, choices, unit and minimum. */
function tidy(input: QuestionInput): { data: Record<string, unknown> } | { error: string } {
  const prompt = String(input.prompt ?? "").trim();
  if (!prompt) return { error: "Write the question first." };
  if (prompt.length > 500) return { error: "Keep the question under 500 characters." };
  const t = input.field_type as FieldType;
  if (!FIELD_TYPES.includes(t)) return { error: "Pick an answer type." };
  const unit = isNumeric(t) ? String(input.unit ?? "").trim() || null : null;
  if (t !== "number" && mustBeExactNumber({ prompt, unit: input.unit })) return { error: EXACT_NUMBER_RULE };
  const options = hasChoices(t) ? [...new Set((input.options ?? []).map((o) => String(o).trim()).filter(Boolean))] : [];
  if (hasChoices(t) && options.length < 2) return { error: "Add at least two choices." };
  let min: number | null = null;
  if (isNumeric(t) && input.min_value !== "" && input.min_value != null) {
    min = Number(input.min_value);
    if (!Number.isFinite(min)) return { error: "Must Be At Least needs a number." };
    if (t === "number" && !Number.isInteger(min)) return { error: "Must Be At Least needs a whole number." };
  }
  return { data: {
    prompt, field_type: t, options, unit, min_value: min,
    help: String(input.help ?? "").trim() || null,
    section: String(input.section ?? "").trim() || "General",
    saves_to: String(input.saves_to ?? "").trim() || null,
    required: Boolean(input.required),
    audience: String(input.audience ?? "").trim().slice(0, 80) || null,
  } };
}

/** Puts a question in exactly these services' starting sets (new ones go at the end). */
async function syncServices(sb: Sb, questionId: string, serviceIds: string[]) {
  const want = ids(serviceIds);
  const { data: have } = await sb.from("service_questions").select("service_id").eq("question_id", questionId);
  const had = (have ?? []).map((r) => r.service_id as string);
  const drop = had.filter((s) => !want.includes(s));
  if (drop.length) await sb.from("service_questions").delete().eq("question_id", questionId).in("service_id", drop);
  for (const s of want.filter((x) => !had.includes(x))) await appendToService(sb, s, [questionId]);
}

async function appendToService(sb: Sb, serviceId: string, questionIds: string[]) {
  const { data: rows } = await sb.from("service_questions").select("question_id, sort").eq("service_id", serviceId);
  const there = new Set((rows ?? []).map((r) => r.question_id as string));
  let sort = Math.max(0, ...(rows ?? []).map((r) => Number(r.sort) || 0));
  const add = questionIds.filter((q) => !there.has(q)).map((q) => ({ service_id: serviceId, question_id: q, sort: (sort += 10) }));
  if (!add.length) return { error: null, added: 0 };
  const { error } = await sb.from("service_questions").insert(add);
  return { error, added: error ? 0 : add.length };
}

/** Creates or updates a library question and which services include it automatically. */
export async function saveQuestion(id: string | null, input: QuestionInput, serviceIds: string[]): Promise<Ok | Fail> {
  const a = await admin(); if (!a) return NOPE;
  const t = tidy(input); if ("error" in t) return { ok: false, error: t.error };
  const { sb } = a;
  let qid = id;
  if (id) {
    if (!UUID.test(id)) return { ok: false, error: "That question could not be found." };
    const { error } = await sb.from("discovery_questions").update(t.data).eq("id", id);
    if (error) return { ok: false, error: friendly(error.message) };
  } else {
    const { data: last } = await sb.from("discovery_questions").select("sort_order").order("sort_order", { ascending: false }).limit(1).maybeSingle();
    const { data, error } = await sb.from("discovery_questions").insert({ ...t.data, sort_order: (Number(last?.sort_order) || 0) + 10 }).select("id").single();
    if (error) return { ok: false, error: friendly(error.message) };
    qid = data.id as string;
  }
  await syncServices(sb, qid!, serviceIds);
  after();
  return { ok: true, id: qid! };
}

/** Copies a question (and its services) right after the original. */
export async function duplicateQuestion(id: string): Promise<Ok | Fail> {
  const a = await admin(); if (!a) return NOPE;
  const { sb } = a;
  const { data: q } = await sb.from("discovery_questions").select("*").eq("id", id).maybeSingle();
  if (!q) return { ok: false, error: "That question could not be found." };
  const { id: _old, created_at: _c, ...rest } = q as Record<string, unknown>; void _old; void _c;
  const { data, error } = await sb.from("discovery_questions").insert({ ...rest, prompt: `${q.prompt} (Copy)`.slice(0, 500), sort_order: (Number(q.sort_order) || 0) + 1, archived: false }).select("id").single();
  if (error) return { ok: false, error: friendly(error.message) };
  const { data: svc } = await sb.from("service_questions").select("service_id").eq("question_id", id);
  for (const s of svc ?? []) await appendToService(sb, s.service_id as string, [data.id as string]);
  after();
  return { ok: true, id: data.id as string };
}

/** Which of these library questions are already used on an engagement (so they are archived, not deleted). */
async function usedQuestionIds(sb: Sb, qids: string[]): Promise<Set<string>> {
  if (!qids.length) return new Set();
  const [eq, da] = await Promise.all([
    sb.from("engagement_questions").select("question_id").in("question_id", qids),
    sb.from("discovery_answers").select("question_id").in("question_id", qids),
  ]);
  return new Set([...(eq.data ?? []), ...(da.data ?? [])].map((r) => r.question_id as string));
}

/** Deletes a library question, or archives it when engagements already use it (their copies stay as they are). */
export async function deleteQuestion(id: string): Promise<Ok | Fail> {
  const a = await admin(); if (!a) return NOPE;
  const { sb } = a;
  const used = await usedQuestionIds(sb, [id]);
  if (used.has(id)) {
    const { error } = await sb.from("discovery_questions").update({ archived: true }).eq("id", id);
    if (error) return { ok: false, error: friendly(error.message) };
    await sb.from("service_questions").delete().eq("question_id", id);
    after();
    return { ok: true, archived: true, message: "Archived. It's used on engagements, so their copies stay." };
  }
  const { error } = await sb.from("discovery_questions").delete().eq("id", id);
  if (error) return { ok: false, error: friendly(error.message) };
  after();
  return { ok: true };
}

export async function restoreQuestion(id: string): Promise<Ok | Fail> {
  const a = await admin(); if (!a) return NOPE;
  const { error } = await a.sb.from("discovery_questions").update({ archived: false }).eq("id", id);
  if (error) return { ok: false, error: friendly(error.message) };
  after();
  return { ok: true };
}

/* ------------------------------------------------------------------ Question Sets By Service --------------------- */

export async function addQuestionsToService(serviceId: string, questionIds: string[]): Promise<Ok | Fail> {
  const a = await admin(); if (!a) return NOPE;
  if (!UUID.test(serviceId)) return { ok: false, error: "Pick a service." };
  const list = ids(questionIds);
  if (!list.length) return { ok: false, error: "Pick at least one question." };
  const r = await appendToService(a.sb, serviceId, list);
  if (r.error) return { ok: false, error: friendly(r.error.message) };
  after();
  return { ok: true, count: r.added };
}

export async function removeFromService(serviceId: string, questionId: string): Promise<Ok | Fail> {
  const a = await admin(); if (!a) return NOPE;
  const { error } = await a.sb.from("service_questions").delete().eq("service_id", serviceId).eq("question_id", questionId);
  if (error) return { ok: false, error: friendly(error.message) };
  after();
  return { ok: true };
}

/** Saves a service's question order (first = 10, then 20, 30…). */
export async function reorderService(serviceId: string, orderedIds: string[]): Promise<Ok | Fail> {
  const a = await admin(); if (!a) return NOPE;
  const list = ids(orderedIds);
  for (let i = 0; i < list.length; i++) {
    const { error } = await a.sb.from("service_questions").update({ sort: (i + 1) * 10 }).eq("service_id", serviceId).eq("question_id", list[i]);
    if (error) return { ok: false, error: friendly(error.message) };
  }
  after();
  return { ok: true };
}

/* ------------------------------------------------------------------ A client's questions (one engagement) -------- */

const COPY = "id, prompt, help, section, field_type, options, unit, min_value, saves_to, audience";
type LibRow = { id: string; prompt: string; help: string | null; section: string | null; field_type: string; options: string[] | null; unit: string | null; min_value: number | null; saves_to: string | null; audience: string | null };
/** An engagement's copy of a library question (Who Answers comes along and can then be changed for this client). */
const copyOf = (engagementId: string, q: LibRow, sort: number) => ({
  engagement_id: engagementId, question_id: q.id, prompt: q.prompt, help: q.help, section: q.section, field_type: q.field_type,
  options: q.options ?? [], unit: q.unit, min_value: q.min_value, saves_to: q.saves_to, audience: q.audience ?? null, custom: false, status: "draft", sort,
});
async function nextSort(sb: Sb, engagementId: string) {
  const { data } = await sb.from("engagement_questions").select("sort").eq("engagement_id", engagementId).order("sort", { ascending: false }).limit(1).maybeSingle();
  return Number(data?.sort) || 0;
}

/** The library questions an engagement starts with: every service on it (in order, no repeats), else its engagement type's. */
async function startingSet(sb: Sb, e: { id: string; service_id: string | null; engagement_type_id: string | null }): Promise<LibRow[]> {
  const { data: es } = await sb.from("engagement_services").select("service_id, sort").eq("engagement_id", e.id).order("sort");
  const svcIds = [...new Set([...(es ?? []).map((r) => r.service_id as string), ...(e.service_id ? [e.service_id] : [])].filter(Boolean))];
  let lib: LibRow[] = [];
  if (svcIds.length) {
    const { data } = await sb.from("service_questions").select(`service_id, sort, discovery_questions!inner(${COPY}, archived)`).in("service_id", svcIds).order("sort");
    const rank = new Map(svcIds.map((x, i) => [x, i]));
    const seen = new Set<string>();
    lib = (data ?? []).sort((x, y) => (rank.get(x.service_id as string) ?? 0) - (rank.get(y.service_id as string) ?? 0) || Number(x.sort) - Number(y.sort))
      .map((r) => (Array.isArray(r.discovery_questions) ? r.discovery_questions[0] : r.discovery_questions) as unknown as LibRow & { archived: boolean })
      .filter((q) => { if (!q || q.archived || seen.has(q.id)) return false; seen.add(q.id); return true; });
  }
  if (!lib.length && e.engagement_type_id) {
    const { data } = await sb.from("discovery_questions").select(COPY).eq("engagement_type_id", e.engagement_type_id).eq("archived", false).order("sort_order");
    lib = (data ?? []) as LibRow[];
  }
  return lib;
}

/**
 * Copies the starting questions into an engagement as drafts: the questions of every service on the engagement, or
 * (no services) the engagement type's questions. Ones already on the engagement are skipped, so it can be run again
 * after a service is added. Answers already typed on the old Discovery tab come along.
 */
export async function loadStartingQuestions(engagementId: string): Promise<Ok | Fail> {
  const a = await admin(); if (!a) return NOPE;
  const { sb } = a;
  const { data: e } = await sb.from("engagements").select("id, service_id, engagement_type_id").eq("id", engagementId).maybeSingle();
  if (!e) return { ok: false, error: "That engagement could not be found." };
  const lib = await startingSet(sb, e);
  if (!lib.length) return { ok: false, error: "There are no starting questions for this service yet. Add some in the Question Library, or use Add Question." };
  const { data: have } = await sb.from("engagement_questions").select("question_id").eq("engagement_id", engagementId);
  const there = new Set((have ?? []).map((r) => r.question_id as string | null).filter(Boolean));
  const todo = lib.filter((q) => !there.has(q.id));
  if (!todo.length) return { ok: true, count: 0 };
  const { data: old } = await sb.from("discovery_answers").select("question_id, value, updated_at").eq("engagement_id", engagementId);
  const prev = new Map((old ?? []).filter((x) => hasAnswer(x.value)).map((x) => [x.question_id as string, x]));
  let sort = await nextSort(sb, engagementId);
  const rows = todo.map((q) => {
    const base = copyOf(engagementId, q, (sort += 10));
    const p = prev.get(q.id);
    return p ? { ...base, status: "answered", value: p.value, answered_at: p.updated_at } : base;
  });
  const { error } = await sb.from("engagement_questions").insert(rows);
  if (error) return { ok: false, error: friendly(error.message) };
  after(engagementId);
  return { ok: true, count: rows.length };
}

/** Adds library questions to one engagement as drafts (skips ones it already has). */
export async function addFromLibrary(engagementId: string, questionIds: string[]): Promise<Ok | Fail> {
  const a = await admin(); if (!a) return NOPE;
  const { sb } = a;
  const list = ids(questionIds);
  if (!list.length) return { ok: false, error: "Pick at least one question." };
  const { data: have } = await sb.from("engagement_questions").select("question_id").eq("engagement_id", engagementId).in("question_id", list);
  const skip = new Set((have ?? []).map((r) => r.question_id as string));
  const { data } = await sb.from("discovery_questions").select(COPY).in("id", list.filter((x) => !skip.has(x)));
  const order = new Map(list.map((x, i) => [x, i]));
  const lib = ((data ?? []) as LibRow[]).sort((x, y) => (order.get(x.id) ?? 0) - (order.get(y.id) ?? 0));
  if (!lib.length) return { ok: true, count: 0 };
  let sort = await nextSort(sb, engagementId);
  const { error } = await sb.from("engagement_questions").insert(lib.map((q) => copyOf(engagementId, q, (sort += 10))));
  if (error) return { ok: false, error: friendly(error.message) };
  after(engagementId);
  return { ok: true, count: lib.length };
}

/** A question written just for this client. Optionally also saved to the Question Library. */
export async function addOneOff(engagementId: string, input: QuestionInput, alsoLibrary: boolean): Promise<Ok | Fail> {
  const a = await admin(); if (!a) return NOPE;
  const { sb } = a;
  const t = tidy(input); if ("error" in t) return { ok: false, error: t.error };
  let qid: string | null = null;
  if (alsoLibrary) {
    const r = await saveQuestion(null, input, []);
    if (!r.ok) return r;
    qid = r.id ?? null;
  }
  const d = t.data;
  const { data, error } = await sb.from("engagement_questions").insert({
    engagement_id: engagementId, question_id: qid, prompt: d.prompt, help: d.help, section: d.section, field_type: d.field_type, options: d.options,
    unit: d.unit, min_value: d.min_value, saves_to: d.saves_to, audience: d.audience, custom: !qid, status: "draft", sort: (await nextSort(sb, engagementId)) + 10,
  }).select("id").single();
  if (error) return { ok: false, error: friendly(error.message) };
  after(engagementId);
  return { ok: true, id: data.id as string };
}

/** Sends draft questions to the client (all of them, or just the ones picked). They show on the client's To-Do. */
export async function sendDraftQuestions(engagementId: string, only?: string[]): Promise<Ok | Fail> {
  const a = await admin(); if (!a) return NOPE;
  let q = a.sb.from("engagement_questions").update({ status: "sent", sent_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("engagement_id", engagementId).eq("status", "draft");
  if (only) q = q.in("id", ids(only));
  const { data, error } = await q.select("id");
  if (error) return { ok: false, error: friendly(error.message) };
  after(engagementId);
  return { ok: true, count: data?.length ?? 0 };
}

/** Records a reminder on waiting questions (all of them, or just the ones picked). */
export async function remindQuestions(engagementId: string, only?: string[]): Promise<Ok | Fail> {
  const a = await admin(); if (!a) return NOPE;
  let q = a.sb.from("engagement_questions").update({ reminded_at: new Date().toISOString() }).eq("engagement_id", engagementId).eq("status", "sent");
  if (only) q = q.in("id", ids(only));
  const { data, error } = await q.select("id");
  if (error) return { ok: false, error: friendly(error.message) };
  after(engagementId);
  return { ok: true, count: data?.length ?? 0 };
}

/** Ask Again (back to waiting, the client can change their answer) or Not Needed. */
export async function setQuestionStatus(engagementId: string, questionIds: string[], status: Extract<QStatus, "sent" | "not_needed" | "draft">): Promise<Ok | Fail> {
  const a = await admin(); if (!a) return NOPE;
  if (!["sent", "not_needed", "draft"].includes(status)) return { ok: false, error: "That status isn't allowed." };
  const now = new Date().toISOString();
  const { data, error } = await a.sb.from("engagement_questions").update({ status, updated_at: now, ...(status === "sent" ? { sent_at: now } : {}) })
    .eq("engagement_id", engagementId).in("id", ids(questionIds)).select("id");
  if (error) return { ok: false, error: friendly(error.message) };
  after(engagementId);
  return { ok: true, count: data?.length ?? 0 };
}

/** Changes the wording / answer type for this one client only. */
export async function updateEngagementQuestion(engagementId: string, id: string, input: QuestionInput): Promise<Ok | Fail> {
  const a = await admin(); if (!a) return NOPE;
  const t = tidy(input); if ("error" in t) return { ok: false, error: t.error };
  const d = t.data;
  const { error } = await a.sb.from("engagement_questions").update({
    prompt: d.prompt, help: d.help, section: d.section, field_type: d.field_type, options: d.options, unit: d.unit, min_value: d.min_value, saves_to: d.saves_to, audience: d.audience, updated_at: new Date().toISOString(),
  }).eq("id", id).eq("engagement_id", engagementId);
  if (error) return { ok: false, error: friendly(error.message) };
  after(engagementId);
  return { ok: true };
}

/** Types (or clears) an answer on the client's behalf. Numbers follow the same rules the client gets. */
export async function answerForClient(engagementId: string, id: string, raw: unknown): Promise<Ok | Fail> {
  const a = await admin(); if (!a) return NOPE;
  const { sb } = a;
  const { data: q } = await sb.from("engagement_questions").select("id, field_type, min_value, options, status, sent_at").eq("id", id).eq("engagement_id", engagementId).maybeSingle();
  if (!q) return { ok: false, error: "That question could not be found." };
  let value: unknown = raw;
  if (isNumeric(q.field_type)) {
    const n = cleanNumber(q.field_type, raw, q.min_value);
    if ("error" in n) return { ok: false, error: n.error };
    value = n.value;
  } else if (typeof raw === "string") {
    value = raw.trim().slice(0, 5000) || null;
    if (q.field_type === "select" && value && !(q.options ?? []).includes(String(value))) return { ok: false, error: "Pick one of the choices." };
  } else if (Array.isArray(raw)) {
    value = raw.map(String).filter((x) => (q.options ?? []).includes(x));
  }
  const now = new Date().toISOString();
  const filled = hasAnswer(value);
  const { error } = await sb.from("engagement_questions").update(filled
    ? { value, status: "answered", answered_at: now, answered_by_name: a.name, updated_at: now }
    : { value: null, status: q.status === "answered" ? (q.sent_at ? "sent" : "draft") : q.status, answered_at: null, answered_by_name: null, updated_at: now },
  ).eq("id", id);
  if (error) return { ok: false, error: friendly(error.message) };
  after(engagementId);
  return { ok: true };
}

/** Turns a one-off question into a Question Library question. */
export async function saveToLibrary(engagementId: string, id: string): Promise<Ok | Fail> {
  const a = await admin(); if (!a) return NOPE;
  const { sb } = a;
  const { data: q } = await sb.from("engagement_questions").select("*").eq("id", id).eq("engagement_id", engagementId).maybeSingle();
  if (!q) return { ok: false, error: "That question could not be found." };
  if (q.question_id) return { ok: false, error: "It's already in the Question Library." };
  const r = await saveQuestion(null, { prompt: q.prompt, help: q.help, section: q.section, field_type: q.field_type, options: q.options, unit: q.unit, min_value: q.min_value, saves_to: q.saves_to, audience: q.audience }, []);
  if (!r.ok) return r;
  await sb.from("engagement_questions").update({ question_id: r.id, custom: false }).eq("id", id);
  after(engagementId);
  return { ok: true, id: r.id };
}

export async function removeEngagementQuestion(engagementId: string, id: string): Promise<Ok | Fail> {
  const a = await admin(); if (!a) return NOPE;
  const { error } = await a.sb.from("engagement_questions").delete().eq("id", id).eq("engagement_id", engagementId);
  if (error) return { ok: false, error: friendly(error.message) };
  after(engagementId);
  return { ok: true };
}

/** Adds a new choice to the Who Answers pick list (Settings → Pick Lists keeps it). Returns the value to select in `message`. */
export async function addAudienceChoice(label: string): Promise<Ok | Fail> {
  const a = await admin(); if (!a) return NOPE;
  const value = String(label ?? "").trim().slice(0, 80);
  if (!value) return { ok: false, error: "Type who answers, e.g. Office Manager." };
  const { data: have } = await a.sb.from("pick_list_items").select("value").eq("list_key", AUDIENCE_LIST);
  const same = (have ?? []).find((r) => String(r.value).toLowerCase() === value.toLowerCase());
  if (same) return { ok: true, message: String(same.value) };
  const { error } = await a.sb.from("pick_list_items").insert({ list_key: AUDIENCE_LIST, value, sort_order: 999 });
  if (error) return { ok: false, error: friendly(error.message) };
  after();
  return { ok: true, message: value };
}

/** What the client reads under the tracker ("Now: …", "Next: …"). */
export async function saveClientStatus(engagementId: string, now: string, next: string): Promise<Ok | Fail> {
  const a = await admin(); if (!a) return NOPE;
  const clean = (s: string) => String(s ?? "").trim().slice(0, 200) || null;
  const { error } = await a.sb.from("engagements").update({ client_now: clean(now), client_next: clean(next) }).eq("id", engagementId);
  if (error) return { ok: false, error: friendly(error.message) };
  after(engagementId);
  return { ok: true };
}
