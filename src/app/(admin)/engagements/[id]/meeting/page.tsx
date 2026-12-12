import { notFound } from "next/navigation";
import { getSessionProfile } from "@/lib/supabase/server";
import { getCalcDefaults } from "@/lib/tools/data";
import { calcById, type Vals } from "@/lib/calculators";
import type { Engagement, Finding } from "@/lib/types";
import { MeetingMode, type MeetingFinding } from "./MeetingMode";

export const dynamic = "force-dynamic";

/** Meeting Mode (design/mockups/ipad/Meeting.dc.html): walk the client through their findings and record each answer live. */
export default async function MeetingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { sb, profile } = await getSessionProfile();
  const [{ data: e }, { data: list }, { data: files }] = await Promise.all([
    sb.from("engagements").select("*, company:companies(name)").eq("id", id).maybeSingle(),
    sb.from("findings").select("*").eq("engagement_id", id).order("sort_order").order("created_at"),
    sb.from("files").select("id, name").eq("engagement_id", id),
  ]);
  if (!e) notFound();
  const { company: coJoin, ...engRow } = e as Engagement & { company: { name: string } | { name: string }[] | null };
  const eng = engRow as Engagement;
  const co = Array.isArray(coJoin) ? coJoin[0] : coJoin;
  // The walkthrough covers what the client can see (shared, not declined).
  const findings = ((list ?? []) as Finding[]).filter((f) => f.client_visible && f.status !== "Declined");

  // Today / After from each finding's saved calculation (re-run with today's formulas), when it has one.
  const calcIds = findings.map((f) => f.calculation_id).filter(Boolean) as string[];
  const [{ data: calcs }, { data: people }, defaults] = await Promise.all([
    calcIds.length ? sb.from("calculations").select("id, calc_key, inputs").in("id", calcIds) : Promise.resolve({ data: [] as { id: string; calc_key: string; inputs: unknown }[] }),
    sb.from("contacts").select("id, first_name, last_name").eq("company_id", eng.company_id).order("first_name").limit(6),
    calcIds.length ? getCalcDefaults() : Promise.resolve(null),
  ]);
  const monthly = new Map<string, { now: number | null; after: number | null }>();
  for (const c of calcs ?? []) {
    const calc = calcById(c.calc_key as string);
    if (!calc || !defaults) continue;
    try { const r = calc.run(c.inputs as Vals, defaults); monthly.set(c.id as string, { now: r.monthly?.now ?? null, after: r.monthly?.after ?? null }); } catch { /* old inputs: skip the numbers */ }
  }
  const fileName = new Map((files ?? []).map((x) => [x.id as string, x.name as string]));
  const items: MeetingFinding[] = findings.map((f) => {
    const m = f.calculation_id ? monthly.get(f.calculation_id) : undefined;
    return {
      id: f.id, title: f.title, category: f.category ?? null, why: f.description || f.recommendation || "", recommendation: f.recommendation ?? null,
      annual: f.annual_impact == null ? null : Number(f.annual_impact), oneTime: f.one_time_cost == null ? null : Number(f.one_time_cost),
      now: m?.now ?? null, after: m?.after ?? null, status: f.status, decision: f.client_decision ?? null,
      proof: (f.proof_file_ids ?? []).map((pid) => fileName.get(pid)).filter(Boolean) as string[],
    };
  });
  const onCall = (people ?? []).map((p) => [p.first_name, p.last_name].filter(Boolean).join(" ") as string);
  return <MeetingMode engagement={{ id: eng.id, name: eng.name, companyId: eng.company_id }} companyName={(co?.name as string) ?? ""}
    findings={items} people={onCall} userName={profile?.full_name || profile?.email || ""} />;
}
