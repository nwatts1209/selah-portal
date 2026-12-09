import { getEngagementTypes, getPickLists, getServices, getServiceUses, usesFor } from "@/lib/data";
import { ServicesView } from "./ServicesView";

export const dynamic = "force-dynamic";

export default async function ServicesPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const sp = await searchParams;
  const [services, types, pickLists, uses] = await Promise.all([getServices(), getEngagementTypes(), getPickLists(), getServiceUses()]);
  const year = String(new Date().getFullYear());
  const usedThisYear = Object.fromEntries(services.map((s) => [s.id, usesFor(s, uses).filter((u) => u.date?.startsWith(year)).length]));
  const usesBy = Object.fromEntries(services.map((s) => [s.id, usesFor(s, uses)]));
  return <ServicesView services={services} types={types} pickLists={pickLists} usedThisYear={usedThisYear} uses={usesBy} openNew={sp.new === "1"} />;
}
