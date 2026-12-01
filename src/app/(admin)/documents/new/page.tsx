import { getDocTemplates } from "@/lib/docs/data";
import { NewDocumentView } from "./NewDocumentView";

export const dynamic = "force-dynamic";

export default async function NewDocumentPage({ searchParams }: { searchParams: Promise<{ company?: string; engagement?: string }> }) {
  const sp = await searchParams;
  const templates = await getDocTemplates();
  return <NewDocumentView templates={templates} companyId={sp.company ?? null} engagementId={sp.engagement ?? null} />;
}
