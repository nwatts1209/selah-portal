import { getServices } from "@/lib/data";
import { getAudienceChoices, getQuestionLibrary } from "@/lib/questionData";
import { QuestionLibraryView } from "@/components/portal-admin/QuestionLibraryView";

export const dynamic = "force-dynamic";

export default async function QuestionLibraryPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view } = await searchParams;
  const [services, lib, audiences] = await Promise.all([getServices(), getQuestionLibrary(), getAudienceChoices()]);
  const live = services.filter((s) => s.active && s.kind !== "Expense").map((s) => ({ id: s.id, name: s.name }));
  return <QuestionLibraryView questions={lib.questions} links={lib.links} services={live} view={view === "sets" ? "sets" : "library"} audienceChoices={audiences} />;
}
