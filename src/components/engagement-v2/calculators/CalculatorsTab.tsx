import { loadCalcTab } from "@/lib/engagement-v2/calcData";
import { CalculatorsClient } from "./CalculatorsClient";

/**
 * Engagement → Calculators tab (approved mockup: design/mockups/engagement-v2.html). Server component: loads saved
 * calculations, comparisons and prefill sources, and brings findings in line with any choice the client made in the portal.
 */
export async function CalculatorsTab({ engagementId, companyId, userName }: { engagementId: string; companyId: string; userName: string }) {
  const data = await loadCalcTab(engagementId, companyId, userName);
  return <CalculatorsClient data={data} />;
}
