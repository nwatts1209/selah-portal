import { notFound } from "next/navigation";
import { getSessionProfile } from "@/lib/supabase/server";
import { getPickLists } from "@/lib/data";
import { getDocRows } from "@/lib/docs/data";
import { getCalcDefaults } from "@/lib/tools/data";
import { calcById, type Vals } from "@/lib/calculators";
import { gateInvoice } from "@/lib/moneyBoard";
import type { Engagement, FileRow, Finding } from "@/lib/types";
import { FindingDetail, type FindingMath } from "./FindingDetail";

export const dynamic = "force-dynamic";

/** Finding Detail (design/mockups/ipad/Finding.dc.html): the numbers, the math, the proof, who sees it, priority and the client's decision. */
export default async function FindingPage({ params }: { params: Promise<{ id: string; fid: string }> }) {
  const { id, fid } = await params;
  const { sb, profile } = await getSessionProfile();
  const [{ data: e }, { data: list }, { data: files }, docs, pickLists] = await Promise.all([
    sb.from("engagements").select("*, company:companies(name)").eq("id", id).maybeSingle(), // company name comes along
    sb.from("findings").select("*").eq("engagement_id", id).order("sort_order").order("created_at"),
    sb.from("files").select("*").eq("engagement_id", id).order("created_at", { ascending: false }),
    getDocRows({ engagementId: id }), getPickLists(),
  ]);
  const findings = (list ?? []) as Finding[];
  const f = findings.find((x) => x.id === fid);
  if (!e || !f) notFound();
  const { company: coJoin, ...engRow } = e as Engagement & { company: { name: string } | { name: string }[] | null };
  const eng = engRow as Engagement;
  const co = Array.isArray(coJoin) ? coJoin[0] : coJoin;

  // The Math: re-run the saved calculation with today's formulas, or list a comparison's options.
  let math: FindingMath = null;
  if (f.calculation_id) {
    const { data: c } = await sb.from("calculations").select("calc_key, label, title, inputs, created_at").eq("id", f.calculation_id).maybeSingle();
    const calc = c ? calcById(c.calc_key as string) : undefined;
    if (c && calc) {
      const r = calc.run(c.inputs as Vals, await getCalcDefaults());
      math = { kind: "calc", name: calc.name, label: (c.label as string | null) ?? null, formula: calc.formula ?? null, summary: r.summary, rows: r.rows.map(([a, b, bold]) => ({ label: a, value: b, bold: !!bold })),
        now: r.monthly?.now ?? null, after: r.monthly?.after ?? null, saved: c.created_at as string };
    }
  } else if (f.comparison_id) {
    const { data: cmp } = await sb.from("calc_comparisons").select("title, calc_ids, base_id, recommended_id, chosen_id").eq("id", f.comparison_id).maybeSingle();
    if (cmp) {
      const { data: opts } = await sb.from("calculations").select("id, label, title, annual_value, results").in("id", cmp.calc_ids as string[]);
      const byId = new Map((opts ?? []).map((o) => [o.id as string, o]));
      math = { kind: "compare", title: (cmp.title as string | null) ?? null, options: (cmp.calc_ids as string[]).map((oid) => { const o = byId.get(oid); const m = (o?.results as { monthly?: { now?: number } } | null)?.monthly;
        return { id: oid, label: (o?.label as string | null) ?? (o?.title as string) ?? "Option", monthly: m?.now ?? null, base: oid === cmp.base_id, pick: oid === cmp.recommended_id, chosen: oid === cmp.chosen_id }; }) };
    }
  }

  return <FindingDetail finding={f} findings={findings} engagement={eng} companyName={(co?.name as string) ?? ""} files={(files ?? []) as FileRow[]}
    invoice={gateInvoice(eng, docs)} math={math} pickLists={pickLists} userName={profile?.full_name || profile?.email || ""} />;
}
