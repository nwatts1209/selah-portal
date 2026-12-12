import { getSessionProfile } from "@/lib/supabase/server";
import { getPickLists } from "@/lib/data";
import type { InkStroke } from "@/lib/ink";
import type { ReviewStatus } from "@/lib/researchActions";
import { asReview } from "@/lib/billReview";
import { ResearchBench, type BenchBill, type BenchFinding } from "./ResearchBench";

export const dynamic = "force-dynamic";

const READABLE = (m: string | null, name: string) => /pdf|image\//i.test(m ?? "") || /\.(pdf|png|jpe?g|heic|webp)$/i.test(name);

/** Research Bench (design/mockups/ipad/Research.dc.html): read a client's bills with the Pencil, lasso a charge, make it a finding. */
export default async function ResearchPage({ searchParams }: { searchParams: Promise<{ engagement?: string; file?: string }> }) {
  const { engagement: engId, file: fileId } = await searchParams;
  const { sb } = await getSessionProfile();

  // Bills from engagements that are still going (or the one asked for).
  let eq = sb.from("engagements").select("id, name, stage, company_id, company:companies(name)").order("updated_at", { ascending: false }).limit(60);
  eq = engId ? eq.eq("id", engId) : eq.not("stage", "in", "(Closed,Lead)");
  const [{ data: engs }, picks] = await Promise.all([eq, getPickLists()]);
  const engIds = (engs ?? []).map((e) => e.id as string);
  const engById = new Map((engs ?? []).map((e) => {
    const co = Array.isArray(e.company) ? e.company[0] : e.company;
    return [e.id as string, { name: e.name as string, company: (co?.name as string) ?? "" }];
  }));

  const [{ data: files }, { data: finds }] = await Promise.all([
    engIds.length ? sb.from("files").select("id, name, mime_type, storage_path, engagement_id, created_at").in("engagement_id", engIds).order("created_at", { ascending: false }).limit(200)
      : Promise.resolve({ data: [] as { id: string; name: string; mime_type: string | null; storage_path: string | null; engagement_id: string | null; created_at: string }[] }),
    engIds.length ? sb.from("findings").select("id, title, annual_impact, proof_file_ids, engagement_id").in("engagement_id", engIds)
      : Promise.resolve({ data: [] as { id: string; title: string; annual_impact: number | null; proof_file_ids: string[] | null; engagement_id: string }[] }),
  ]);
  const readable = (files ?? []).filter((f) => f.storage_path && f.engagement_id && READABLE(f.mime_type as string | null, f.name as string));
  const ids = readable.map((f) => f.id as string);
  // Pencil marks: missing table = the database update isn't in yet; the bench still works, marks just don't save.
  const mk = ids.length ? await sb.from("file_markups").select("file_id, bill_type, checks, status").in("file_id", ids) : { data: [], error: null };
  const missing = !!mk.error && /does not exist|schema cache|Could not find/i.test(mk.error.message);
  const marked = new Map((mk.data ?? []).map((m) => [m.file_id as string, m]));

  const findings: BenchFinding[] = (finds ?? []).map((f) => ({ id: f.id as string, title: f.title as string, annual: f.annual_impact == null ? null : Number(f.annual_impact),
    files: (f.proof_file_ids as string[] | null) ?? [], engagementId: f.engagement_id as string }));
  const bills: BenchBill[] = readable.map((f) => {
    const e = engById.get(f.engagement_id as string);
    return { id: f.id as string, name: f.name as string, mime: (f.mime_type as string | null) ?? null, engagementId: f.engagement_id as string,
      engagement: e?.name ?? "", company: e?.company ?? "", marked: marked.has(f.id as string),
      status: ((marked.get(f.id as string)?.status as ReviewStatus | undefined) ?? "not_started"),
      found: findings.some((x) => x.files.includes(f.id as string)) };
  });

  const cur = bills.find((b) => b.id === fileId) ?? bills[0] ?? null;
  let url: string | null = null, pages: Record<string, InkStroke[]> = {}, checks: Record<string, "ok" | "problem"> = {}, billType: string | null = null;
  let review: unknown = null, status: ReviewStatus = "not_started";
  if (cur) {
    const path = readable.find((f) => f.id === cur.id)!.storage_path as string;
    const [{ data: signed }, full] = await Promise.all([
      sb.storage.from("company-files").createSignedUrl(path, 60 * 60),
      missing ? Promise.resolve({ data: null }) : sb.from("file_markups").select("pages, checks, bill_type, review, status").eq("file_id", cur.id).maybeSingle(),
    ]);
    url = signed?.signedUrl ?? null;
    if (full.data) { pages = (full.data.pages as Record<string, InkStroke[]>) ?? {}; checks = (full.data.checks as Record<string, "ok" | "problem">) ?? {}; billType = (full.data.bill_type as string | null) ?? null;
      review = full.data.review; status = (full.data.status as ReviewStatus) ?? "not_started"; }
  }

  return <ResearchBench key={cur?.id ?? "none"} bills={bills} current={cur} url={url} findings={findings} categories={picks.service_category ?? []}
    saved={{ pages, checks, bill_type: billType, review: asReview(review), status }} missing={missing} engagementId={engId ?? null} />;
}
