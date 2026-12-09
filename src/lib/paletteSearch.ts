"use server";
import { getSessionProfile } from "@/lib/supabase/server";
import { cleanQuery } from "@/lib/palette";

export type PaletteKind = "company" | "contact" | "engagement" | "catalogService" | "document";
export type PaletteHit = { kind: PaletteKind; id: string; title: string; sub: string; href: string };

const LIMIT = 5;

/**
 * Records for the command palette (admin only). Runs with the signed-in user's own Supabase session, so row-level
 * security applies; anyone who isn't admin or staff gets nothing back.
 */
export async function searchRecords(query: string): Promise<PaletteHit[]> {
  const q = cleanQuery(query);
  if (!q) return [];
  const { sb, profile } = await getSessionProfile();
  if (!profile || !["admin", "staff"].includes(profile.role)) return [];
  const like = `%${q}%`;
  const [cos, cts, engs, svcs, docs] = await Promise.all([
    sb.from("companies").select("id, name, dba, status, industry").is("deleted_at", null).or(`name.ilike.${like},dba.ilike.${like},website.ilike.${like}`).order("name").limit(LIMIT),
    sb.from("contacts").select("id, first_name, last_name, job_title, email, company_id").or(`full_name.ilike.${like},email.ilike.${like},job_title.ilike.${like}`).order("first_name").limit(LIMIT),
    sb.from("engagements").select("id, name, stage, status, company_id").ilike("name", like).order("updated_at", { ascending: false }).limit(LIMIT),
    sb.from("services").select("id, name, code, kind").or(`name.ilike.${like},code.ilike.${like}`).order("sort_order").limit(LIMIT),
    sb.from("documents").select("id, number, title, doc_type, status, company_id").or(`number.ilike.${like},title.ilike.${like}`).order("issue_date", { ascending: false }).limit(LIMIT),
  ]);
  // Company names for the sub lines of people, engagements and documents (one small lookup).
  const coIds = [...new Set([...(cts.data ?? []), ...(engs.data ?? []), ...(docs.data ?? [])].map((r) => r.company_id as string | null).filter((x): x is string => !!x))];
  const names = coIds.length ? Object.fromEntries(((await sb.from("companies").select("id, name").in("id", coIds)).data ?? []).map((c) => [c.id, c.name as string])) : {};
  const join = (...p: (string | null | undefined)[]) => p.filter(Boolean).join(" · ");
  return [
    ...(cos.data ?? []).map((c): PaletteHit => ({ kind: "company", id: c.id, title: c.name, sub: join(c.dba ? `DBA ${c.dba}` : null, c.status, c.industry), href: `/companies/${c.id}` })),
    ...(cts.data ?? []).map((c): PaletteHit => ({ kind: "contact", id: c.id, title: [c.first_name, c.last_name].filter(Boolean).join(" "), sub: join(c.job_title, names[c.company_id ?? ""], c.email), href: `/contacts/${c.id}` })),
    ...(engs.data ?? []).map((e): PaletteHit => ({ kind: "engagement", id: e.id, title: e.name, sub: join(names[e.company_id ?? ""], e.stage, e.status === "Active" ? null : e.status), href: `/engagements/${e.id}` })),
    ...(svcs.data ?? []).map((s): PaletteHit => ({ kind: "catalogService", id: s.id, title: s.code ? `${s.code} · ${s.name}` : s.name, sub: s.kind ?? "", href: `/services/${s.id}` })),
    ...(docs.data ?? []).map((d): PaletteHit => ({ kind: "document", id: d.id, title: [d.number, d.title].filter(Boolean).join(" · "), sub: join(names[d.company_id ?? ""], d.status), href: `/documents?doc=${d.id}` })),
  ];
}
