import { getSavedCalcs } from "@/lib/tools/data";
import { ToolsHub } from "@/components/tools/ToolsHub";

export const dynamic = "force-dynamic";

export default async function ToolsPage({ searchParams }: { searchParams: Promise<{ company?: string }> }) {
  const sp = await searchParams;
  const saved = await getSavedCalcs({ limit: 200 });
  return <ToolsHub saved={saved} company={sp.company ?? null} />;
}
