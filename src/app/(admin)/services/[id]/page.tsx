import { notFound } from "next/navigation";
import { getEngagementTypes, getPickLists, getServices, getServiceUses, usesFor } from "@/lib/data";
import { ServiceView } from "./ServiceView";

export const dynamic = "force-dynamic";

export default async function ServicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [services, types, pickLists, uses] = await Promise.all([getServices(), getEngagementTypes(), getPickLists(), getServiceUses()]);
  const service = services.find((s) => s.id === id);
  if (!service) notFound();
  const mine = usesFor(service, uses).sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  const year = String(new Date().getFullYear());
  return <ServiceView service={service} services={services} types={types} pickLists={pickLists} uses={mine} usedThisYear={mine.filter((u) => u.date?.startsWith(year)).length} />;
}
