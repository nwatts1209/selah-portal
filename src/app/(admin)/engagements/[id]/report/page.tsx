import { notFound } from "next/navigation";
import { getSessionProfile } from "@/lib/supabase/server";
import { getDocRows } from "@/lib/docs/data";
import { gateInvoice } from "@/lib/moneyBoard";
import type { Engagement, Finding } from "@/lib/types";
import { ReportBuilder } from "./ReportBuilder";

export const dynamic = "force-dynamic";

/** Report Builder (design/mockups/ipad/Report.dc.html): sections, a page preview, Show As Client, the ready check and Publish. */
export default async function ReportPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ section?: string }> }) {
  const { id } = await params; const { section } = await searchParams;
  const { sb } = await getSessionProfile();
  const [{ data: e }, { data: list }, docs] = await Promise.all([
    sb.from("engagements").select("*, company:companies(name)").eq("id", id).maybeSingle(), // company name comes along
    sb.from("findings").select("*").eq("engagement_id", id).order("sort_order").order("created_at"),
    getDocRows({ engagementId: id }),
  ]);
  if (!e) notFound();
  const { company: coJoin, ...engRow } = e as Engagement & { company: { name: string } | { name: string }[] | null };
  const eng = engRow as Engagement;
  const co = Array.isArray(coJoin) ? coJoin[0] : coJoin;
  return <ReportBuilder engagement={eng} findings={(list ?? []) as Finding[]} companyName={(co?.name as string) ?? ""} invoice={gateInvoice(eng, docs)} start={section ?? null} />;
}
