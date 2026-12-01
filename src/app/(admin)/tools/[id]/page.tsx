import { notFound } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { calcById } from "@/lib/calculators";
import { getCalcDefaults, getSavedCalc } from "@/lib/tools/data";
import { CalculatorView, type EngLite } from "@/components/tools/CalculatorView";

export const dynamic = "force-dynamic";

export default async function CalculatorPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; company?: string }> }) {
  const { id } = await params; const sp = await searchParams;
  if (!calcById(id)) notFound();
  const sb = await supabaseServer();
  const [defaults, cos, engs, saved] = await Promise.all([
    getCalcDefaults(),
    sb.from("companies").select("id, name").is("deleted_at", null).order("name"),
    sb.from("engagements").select("id, company_id, name, stage, engagement_types(name)").order("name"),
    sp.saved ? getSavedCalc(sp.saved) : Promise.resolve(null),
  ]);
  type E = { id: string; company_id: string; name: string; stage: string | null; engagement_types: { name: string } | { name: string }[] | null };
  const engagements: EngLite[] = ((engs.data ?? []) as E[]).map(({ engagement_types: t, ...e }) => ({ ...e, type_name: (Array.isArray(t) ? t[0]?.name : t?.name) ?? null }));
  return <CalculatorView key={saved?.id ?? id} calcId={id} defaults={defaults} companies={(cos.data ?? []) as { id: string; name: string }[]} engagements={engagements}
    saved={saved && saved.calc_key === id ? saved : null} presetCompany={sp.company ?? null} />;
}
