import { notFound } from "next/navigation";
import { getEngagementTypes, getPickLists, getServices, getServiceUses, usesFor } from "@/lib/data";
import { ServiceView } from "./ServiceView";
import { getQuestionLibrary } from "@/lib/questionData";
import { supabaseServer } from "@/lib/supabase/server";
import type { TaskTemplate } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function ServicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const sb = await supabaseServer();
  const [services, types, pickLists, uses, lib, tpl] = await Promise.all([getServices(), getEngagementTypes(), getPickLists(), getServiceUses(), getQuestionLibrary(),
    sb.from("task_templates").select("*").eq("service_id", id).order("sort")]);
  const service = services.find((s) => s.id === id);
  if (!service) notFound();
  const mine = usesFor(service, uses).sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  const year = String(new Date().getFullYear());
  return <ServiceView service={service} services={services} types={types} pickLists={pickLists} uses={mine} usedThisYear={mine.filter((u) => u.date?.startsWith(year)).length}
    questions={lib.questions} questionLinks={lib.links} taskTemplates={tpl.error ? null : (tpl.data ?? []) as TaskTemplate[]} />;
}
