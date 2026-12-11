import { getSessionProfile } from "@/lib/supabase/server";
import { getCompanyLites, getEngagements } from "@/lib/data";
import { getDocRows } from "@/lib/docs/data";
import { todayIso } from "@/components/docs/format";
import { MoneyView } from "./MoneyView";

export const dynamic = "force-dynamic";

/** Money (design/mockups/ipad/Money.dc.html): invoices, payment plans and what each payment unlocks. */
export default async function MoneyPage() {
  const { sb } = await getSessionProfile();
  const [docs, engagements, companies, findings] = await Promise.all([
    getDocRows(), getEngagements(), getCompanyLites(),
    sb.from("findings").select("*"),
  ]);
  const f = (findings.data ?? []).map((x) => ({ engagement_id: x.engagement_id as string, client_visible: !!x.client_visible, release_step: (x.release_step as number | undefined) ?? 1 }));
  return <MoneyView docs={docs.filter((d) => d.doc_type === "invoice")} engagements={engagements} findings={f} companies={companies} today={todayIso()} />;
}
