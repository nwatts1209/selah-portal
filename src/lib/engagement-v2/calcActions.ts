"use server";
/**
 * Calculators tab writes (admin only). Three actions on a calculation, with clear meanings:
 *  - Save Calculation Only: a working note in Saved Calculations.
 *  - Save As Finding: also creates (or updates) a finding linked by findings.calculation_id; counts toward Savings Found.
 *  - Add To Proposal: also adds a line to the engagement's draft proposal (making a draft if there isn't one).
 * Comparisons (2–4 saved calculations from the same calculator) are kept in calc_comparisons.
 * Results are always re-figured here with the shared engine, so stored numbers match the formulas.
 */
import { revalidatePath } from "next/cache";
import { getSessionProfile } from "@/lib/supabase/server";
import { calcById, money, type Vals } from "@/lib/calculators";
import { getCalcDefaults } from "@/lib/tools/data";
import { getClauseLibrary, getDocFull, getDocLookups, getOrgSettings } from "@/lib/docs/data";
import { applyEngagement, blankDoc, blankLine } from "@/lib/docs/convert";
import { newId, type DocFull } from "@/lib/docs/types";
import { saveDocument } from "@/lib/docs/actions";
import { CALC_CATEGORY, runCalc } from "./calcModel";
import { buildComparison, comparisonFindingTitle, type CompareOption } from "./calcCompare";
import { formatNotes } from "./formatNotes";

type Fail = { ok: false; error: string };
const fail = (e: unknown): Fail => ({ ok: false, error: e instanceof Error ? e.message : "Something went wrong." });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SECTION = "Savings We Found";

async function admin() {
  const { sb, profile } = await getSessionProfile();
  if (!profile || profile.role !== "admin") throw new Error("Only admins can do that.");
  return sb;
}
type Sb = Awaited<ReturnType<typeof admin>>;
const refresh = (engagementId: string) => { revalidatePath(`/engagements/${engagementId}`); revalidatePath("/portal", "layout"); };
const bullets = (list: string[]) => list.map((x) => `• ${x}`).join("\n");

async function engagementOf(sb: Sb, id: string) {
  if (!UUID.test(id)) throw new Error("That engagement could not be found.");
  const { data, error } = await sb.from("engagements").select("id, company_id").eq("id", id).maybeSingle();
  if (error || !data) throw new Error("That engagement could not be found.");
  return data as { id: string; company_id: string };
}

/* ---------- proposal ---------- */
/** Adds (or refreshes) lines in the "Savings We Found" section of the engagement's draft proposal. Makes a draft if there's none. */
async function addToProposal(sb: Sb, engagementId: string, lines: { description: string; detail: string }[]): Promise<{ id: string; number: string | null }> {
  const { data: d } = await sb.from("documents").select("id").eq("engagement_id", engagementId).eq("doc_type", "proposal").eq("status", "Draft")
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  let doc: DocFull | null = d ? await getDocFull(d.id) : null;
  if (!doc) {
    const [org, lib, lk] = await Promise.all([getOrgSettings(), getClauseLibrary(), getDocLookups()]);
    doc = applyEngagement(blankDoc("proposal", org, lib, new Date().toISOString().slice(0, 10)), engagementId, lk, lib);
    doc = { ...doc, lines: doc.lines.filter((l) => l.description.trim() || l.rate) };
  }
  let sec = doc.sections.find((s) => s.title === SECTION);
  if (!sec) { sec = { id: newId(), title: SECTION, sort: doc.sections.length }; doc = { ...doc, sections: [...doc.sections, sec] }; }
  const next = [...doc.lines];
  for (const l of lines) {
    const i = next.findIndex((x) => x.section_id === sec!.id && x.description === l.description);
    if (i >= 0) next[i] = { ...next[i], detail: l.detail };
    else next.push({ ...blankLine(sec.id, next.length), description: l.description, detail: l.detail, qty: 1, unit: "Each", rate: 0 });
  }
  const res = await saveDocument({ ...doc, lines: next });
  if (!res.ok) throw new Error(res.error);
  return { id: res.id, number: res.number ?? null };
}

/* ---------- one calculation ---------- */
export type SaveCalcInput = {
  id?: string | null; engagementId: string; calcKey: string; label: string; inputs: Vals;
  notesRaw: string; notesList?: string[] | null; mode: "only" | "finding" | "proposal";
};
export type SaveCalcResult = { ok: true; id: string; findingId?: string; proposalNumber?: string | null; notesList: string[] } | Fail;

export async function saveEngagementCalc(input: SaveCalcInput): Promise<SaveCalcResult> {
  try {
    const sb = await admin();
    const eng = await engagementOf(sb, input.engagementId);
    const calc = calcById(input.calcKey);
    if (!calc) throw new Error("Unknown calculator.");
    const d = await getCalcDefaults();
    const r = runCalc(calc, input.inputs ?? {}, d);
    const label = (input.label ?? "").trim().slice(0, 200);
    const notesRaw = (input.notesRaw ?? "").slice(0, 20000);
    const notesList = (input.notesList?.length ? formatNotes(input.notesList.join("\n")) : formatNotes(notesRaw)).slice(0, 80);
    const row = {
      company_id: eng.company_id, engagement_id: eng.id, calc_key: calc.id, title: label || calc.name, label: label || null,
      summary: r.result.summary, annual_value: Math.round(r.yearly * 100) / 100, suggested_type: calc.suggests, inputs: r.values,
      notes_raw: notesRaw || null, notes_list: notesList, status: "Attached", updated_at: new Date().toISOString(),
    };
    let id = input.id && UUID.test(input.id) ? input.id : null;
    let results: Record<string, unknown> = {};
    if (id) {
      const { data: cur } = await sb.from("calculations").select("results").eq("id", id).maybeSingle();
      results = (cur?.results as Record<string, unknown>) ?? {};
    }
    results = { ...results, kpis: r.result.kpis.map((k) => ({ title: k.title, value: k.value })), monthly: { now: r.now, after: r.after } };
    const q = id ? sb.from("calculations").update({ ...row, results }).eq("id", id).select("id").single() : sb.from("calculations").insert({ ...row, results }).select("id").single();
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    id = data.id as string;
    const out: SaveCalcResult = { ok: true, id, notesList };

    if (input.mode === "finding") {
      const f = {
        title: label ? `${calc.name}: ${label}` : calc.name, category: CALC_CATEGORY[calc.id] ?? null, annual_impact: Math.round(r.yearly),
        description: [r.result.summary, notesList.length ? bullets(notesList) : ""].filter(Boolean).join("\n\n"), recommendation: r.result.how,
      };
      const { data: ex } = await sb.from("findings").select("id").eq("calculation_id", id).maybeSingle();
      const fq = ex ? sb.from("findings").update(f).eq("id", ex.id).select("id").single()
        : sb.from("findings").insert({ ...f, engagement_id: eng.id, calculation_id: id, status: "Identified", client_visible: false }).select("id").single();
      const { data: fr, error: fe } = await fq;
      if (fe) throw new Error(fe.message);
      out.findingId = fr.id;
    }
    if (input.mode === "proposal") {
      const p = await addToProposal(sb, eng.id, [{
        description: label ? `${calc.name}: ${label}` : calc.name,
        detail: [`Saves about ${money(r.yearly)} a year (${money(r.monthlySavings)} a month).`, ...notesList.slice(0, 6)].join(" · "),
      }]);
      await sb.from("calculations").update({ results: { ...results, proposal: p } }).eq("id", id);
      out.proposalNumber = p.number;
    }
    refresh(eng.id);
    return out;
  } catch (e) { return fail(e); }
}

export async function duplicateEngagementCalc(id: string): Promise<{ ok: true; id: string } | Fail> {
  try {
    const sb = await admin();
    if (!UUID.test(id)) throw new Error("That calculation could not be found.");
    const { data: c, error } = await sb.from("calculations").select("*").eq("id", id).maybeSingle();
    if (error || !c) throw new Error("That calculation could not be found.");
    const { id: _old, created_at: _c, updated_at: _u, created_by: _b, ...rest } = c as Record<string, unknown>;
    void _old; void _c; void _u; void _b;
    const res = (rest.results ?? {}) as Record<string, unknown>;
    delete res.proposal;
    const label = `${(rest.label as string | null) ?? (rest.title as string)} (Copy)`;
    const { data: n, error: e2 } = await sb.from("calculations").insert({ ...rest, results: res, label, title: label }).select("id").single();
    if (e2) throw new Error(e2.message);
    if (rest.engagement_id) refresh(rest.engagement_id as string);
    return { ok: true, id: n.id };
  } catch (e) { return fail(e); }
}

/* ---------- comparisons ---------- */
async function loadOptions(sb: Sb, ids: string[]) {
  const { data, error } = await sb.from("calculations").select("id, calc_key, title, label, inputs, notes_list, engagement_id").in("id", ids);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as { id: string; calc_key: string; title: string; label: string | null; inputs: Vals; notes_list: string[] | null; engagement_id: string | null }[];
  const ordered = ids.map((id) => rows.find((r) => r.id === id)).filter((r): r is (typeof rows)[number] => !!r);
  if (ordered.length < 2) throw new Error("Some of those calculations were deleted. Pick them again.");
  const keys = new Set(ordered.map((r) => r.calc_key));
  if (keys.size > 1) throw new Error("Compare works with calculations from the same calculator.");
  const opts: CompareOption[] = ordered.map((r) => ({ id: r.id, label: r.label?.trim() || r.title, inputs: r.inputs ?? {}, notes_list: r.notes_list ?? [] }));
  return { opts, calcKey: ordered[0].calc_key, engagementIds: new Set(ordered.map((r) => r.engagement_id)) };
}

export type ComparisonInput = { id?: string | null; engagementId: string; calcIds: string[]; baseId: string | null; recommendedId: string | null; title?: string | null };
export type ComparisonResult = { ok: true; id: string; findingId?: string; proposalNumber?: string | null } | Fail;

/** Saves (or updates) a comparison. Used by every comparison action, so what's on screen is what's stored. */
async function upsertComparison(sb: Sb, input: ComparisonInput) {
  const eng = await engagementOf(sb, input.engagementId);
  const ids = [...new Set((input.calcIds ?? []).filter((x) => UUID.test(x)))];
  if (ids.length < 2 || ids.length > 4) throw new Error("Pick 2 to 4 calculations to compare.");
  const { opts, calcKey, engagementIds } = await loadOptions(sb, ids);
  if ([...engagementIds].some((x) => x !== eng.id)) throw new Error("Those calculations belong to a different engagement.");
  const calc = calcById(calcKey);
  if (!calc) throw new Error("Unknown calculator.");
  const d = await getCalcDefaults();
  const cmp = buildComparison(calc, d, opts, input.baseId, input.recommendedId);
  const row = {
    engagement_id: eng.id, calc_key: calcKey, calc_ids: opts.map((o) => o.id), base_id: cmp.baseId, recommended_id: cmp.pickId,
    title: (input.title ?? "").trim() || `Your ${calc.name.replace(/ (Audit|Check|Waste)$/, "")} Options`, updated_at: new Date().toISOString(),
  };
  const id = input.id && UUID.test(input.id) ? input.id : null;
  const q = id ? sb.from("calc_comparisons").update(row).eq("id", id).eq("engagement_id", eng.id).select("*").single() : sb.from("calc_comparisons").insert(row).select("*").single();
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return { eng, calc, cmp, opts, row: data as { id: string; finding_id: string | null; title: string } };
}

export async function saveComparison(input: ComparisonInput): Promise<ComparisonResult> {
  try {
    const sb = await admin();
    const { eng, row } = await upsertComparison(sb, input);
    refresh(eng.id);
    return { ok: true, id: row.id };
  } catch (e) { return fail(e); }
}

/** One finding for the whole comparison (findings.comparison_id): the recommended option and what it saves vs Current. */
export async function comparisonFinding(input: ComparisonInput): Promise<ComparisonResult> {
  try {
    const sb = await admin();
    const { eng, calc, cmp, opts, row } = await upsertComparison(sb, input);
    const pick = opts.find((o) => o.id === cmp.pickId)!, col = cmp.cols.find((c) => c.id === cmp.pickId)!;
    const f = {
      title: comparisonFindingTitle(pick.label, col.isBase), category: CALC_CATEGORY[calc.id] ?? null, annual_impact: Math.max(0, col.saves ?? 0),
      description: `Compared ${opts.length} options: ${cmp.cols.map((c) => `${c.label} ${money(c.monthly)}/mo`).join(" · ")}.`,
      recommendation: `${pick.label}${pick.notes_list.length ? `\n${bullets(pick.notes_list.slice(0, 8))}` : ""}`,
    };
    let findingId = row.finding_id;
    if (findingId) {
      const { error } = await sb.from("findings").update(f).eq("id", findingId);
      if (error) findingId = null;
    }
    if (!findingId) {
      const { data, error } = await sb.from("findings").insert({ ...f, engagement_id: eng.id, comparison_id: row.id, status: "Recommended", client_visible: false }).select("id").single();
      if (error) throw new Error(error.message);
      findingId = data.id as string;
      await sb.from("calc_comparisons").update({ finding_id: findingId }).eq("id", row.id);
    }
    refresh(eng.id);
    return { ok: true, id: row.id, findingId };
  } catch (e) { return fail(e); }
}

/** Puts the comparison on the client's portal To-Do ("Pick Your Phone Plan"). Sending again clears an earlier pick. */
export async function sendComparison(input: ComparisonInput): Promise<ComparisonResult> {
  try {
    const sb = await admin();
    const { eng, row } = await upsertComparison(sb, input);
    const { error } = await sb.from("calc_comparisons").update({ sent_at: new Date().toISOString(), chosen_id: null, chosen_at: null, chosen_by: null }).eq("id", row.id);
    if (error) throw new Error(error.message);
    refresh(eng.id);
    return { ok: true, id: row.id };
  } catch (e) { return fail(e); }
}

/** Takes it back off the client's To-Do. */
export async function unsendComparison(id: string, engagementId: string): Promise<ComparisonResult> {
  try {
    const sb = await admin();
    if (!UUID.test(id)) throw new Error("That comparison could not be found.");
    const { error } = await sb.from("calc_comparisons").update({ sent_at: null }).eq("id", id).eq("engagement_id", engagementId);
    if (error) throw new Error(error.message);
    refresh(engagementId);
    return { ok: true, id };
  } catch (e) { return fail(e); }
}

/** Adds the comparison to the draft proposal: one line per option, the recommended one marked. */
export async function comparisonToProposal(input: ComparisonInput): Promise<ComparisonResult> {
  try {
    const sb = await admin();
    const { eng, cmp, opts, row } = await upsertComparison(sb, input);
    const lines = cmp.cols.map((c) => {
      const o = opts.find((x) => x.id === c.id)!;
      const tag = c.isBase ? "Current" : c.isPick ? "Recommended" : "Option";
      const save = c.isBase ? "" : (c.saves ?? 0) > 0 ? ` · saves ${money(c.saves ?? 0)} a year` : (c.saves ?? 0) < 0 ? ` · costs ${money(-(c.saves ?? 0))} more a year` : "";
      return { description: `${row.title}: ${c.label} (${tag})`, detail: [`${money(c.monthly)} a month${save}.`, ...o.notes_list.slice(0, 5)].join(" · ") };
    });
    const p = await addToProposal(sb, eng.id, lines);
    refresh(eng.id);
    return { ok: true, id: row.id, proposalNumber: p.number };
  } catch (e) { return fail(e); }
}

export async function deleteComparison(id: string, engagementId: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const sb = await admin();
    const { error } = await sb.from("calc_comparisons").delete().eq("id", id).eq("engagement_id", engagementId);
    if (error) throw new Error(error.message);
    refresh(engagementId);
    return { ok: true };
  } catch (e) { return fail(e); }
}
