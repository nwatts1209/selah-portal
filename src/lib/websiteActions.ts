"use server";
import { revalidatePath } from "next/cache";
import { getSessionProfile } from "@/lib/supabase/server";
import { refreshWebsite } from "@/lib/websiteRefresh";
import { withCompanyDetails } from "@/lib/companySync";
import { INQUIRY_STATUSES, slugify, type ContentKey } from "@/lib/website";

type Result = { ok: true; id?: string; live?: boolean } | { ok: false; error: string };
const KEYS: ContentKey[] = ["settings", "home", "services", "about", "local"];

async function admin() {
  const { sb, profile } = await getSessionProfile();
  if (!profile || profile.role !== "admin") throw new Error("Only admins can change the website.");
  return sb;
}

const fail = (e: unknown): Result => ({ ok: false, error: e instanceof Error ? e.message : "Something went wrong." });

export async function saveSiteContent(key: ContentKey, data: unknown): Promise<Result> {
  try {
    if (!KEYS.includes(key)) throw new Error("Unknown website section.");
    if (key === "services") {
      if (!Array.isArray(data)) throw new Error("Services must be a list.");
      const slugs = new Set<string>();
      for (const s of data as { slug?: string; name?: string }[]) {
        if (!s.name?.trim()) throw new Error("Every service needs a name.");
        if (!s.slug || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s.slug)) throw new Error(`“${s.name}” needs a web address made of lowercase letters, numbers and dashes.`);
        if (slugs.has(s.slug)) throw new Error(`Two services use the web address “${s.slug}”.`);
        slugs.add(s.slug);
      }
    } else if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Nothing to save.");
    const sb = await admin();
    // Business details always come from Company Profile, so an older copy here can't overwrite them
    if (key === "settings") data = await withCompanyDetails(sb, data as Record<string, unknown>);
    const { error } = await sb.from("site_content").upsert({ key, data });
    if (error) throw new Error(error.message);
    revalidatePath("/website");
    return { ok: true, live: await refreshWebsite() };
  } catch (e) { return fail(e); }
}

export async function saveBlogPost(id: string | null, v: {
  title: string; slug: string; excerpt: string; category: string; author: string; content_md: string; read_minutes: number | null; published: boolean; published_at: string | null;
}): Promise<Result> {
  try {
    const title = v.title.trim();
    if (!title) throw new Error("Give the post a title.");
    const slug = slugify(v.slug || title);
    if (!slug) throw new Error("The web address needs letters or numbers.");
    if (v.published && !v.published_at) v.published_at = new Date().toISOString();
    const row = {
      title, slug, excerpt: v.excerpt.trim() || null, category: v.category.trim() || null, author: v.author.trim() || "Selah Consulting",
      content_md: v.content_md, read_minutes: v.read_minutes, published: v.published, published_at: v.published_at,
    };
    const sb = await admin();
    const q = id ? sb.from("blog_posts").update(row).eq("id", id).select("id").single() : sb.from("blog_posts").insert(row).select("id").single();
    const { data, error } = await q;
    if (error) throw new Error(error.message.includes("duplicate key") ? "Another post already uses that web address." : error.message);
    revalidatePath("/website");
    return { ok: true, id: data.id, live: await refreshWebsite() };
  } catch (e) { return fail(e); }
}

export async function deleteBlogPost(id: string): Promise<Result> {
  try {
    const sb = await admin();
    const { error } = await sb.from("blog_posts").delete().eq("id", id);
    if (error) throw new Error(error.message);
    revalidatePath("/website");
    return { ok: true, live: await refreshWebsite() };
  } catch (e) { return fail(e); }
}

export async function updateInquiry(id: string, v: { status: string; internal_notes: string }): Promise<Result> {
  try {
    if (!(INQUIRY_STATUSES as readonly string[]).includes(v.status)) throw new Error("Pick a status from the list.");
    const sb = await admin();
    const { error } = await sb.from("website_inquiries").update({ status: v.status, internal_notes: v.internal_notes.trim() || null }).eq("id", id);
    if (error) throw new Error(error.message);
    revalidatePath("/website");
    return { ok: true };
  } catch (e) { return fail(e); }
}

export async function deleteInquiry(id: string): Promise<Result> {
  try {
    const sb = await admin();
    const { error } = await sb.from("website_inquiries").delete().eq("id", id);
    if (error) throw new Error(error.message);
    revalidatePath("/website");
    return { ok: true };
  } catch (e) { return fail(e); }
}

/** Creates (or reuses) a CRM company and contact from a website request and links them. */
export async function inquiryToCrm(id: string): Promise<Result & { companyId?: string | null; contactId?: string }> {
  try {
    const sb = await admin();
    const { data: q, error } = await sb.from("website_inquiries").select("*").eq("id", id).single();
    if (error || !q) throw new Error("Request not found.");
    if (q.contact_id) return { ok: true, companyId: q.company_id, contactId: q.contact_id };

    const details = [
      q.source === "Digital Card" ? "Shared their details from the digital business card." : "From the website consultation form.",
      q.phone && `Phone: ${q.phone}`,
      q.company_size && `Employees: ${q.company_size}`,
      q.interests?.length && `Interested in: ${q.interests.join(", ")}`,
      q.challenge && `${q.source === "Digital Card" ? "Where we met" : "Biggest challenge"}: ${q.challenge}`,
      q.preferred_times && `Best times: ${q.preferred_times}`,
      q.how_heard && `Heard about us: ${q.how_heard}`,
    ].filter(Boolean).join("\n");

    let companyId: string | null = q.company_id;
    if (!companyId && q.company?.trim()) {
      const { data: existing } = await sb.from("companies").select("id").ilike("name", q.company.trim()).is("deleted_at", null).limit(1).maybeSingle();
      if (existing) companyId = existing.id;
      else {
        const { data: co, error: ce } = await sb.from("companies").insert({ name: q.company.trim(), status: "Lead", lead_source: q.source === "Digital Card" ? "Digital Card" : "Website Inquiry", notes: details }).select("id").single();
        if (ce) throw new Error(ce.message);
        companyId = co.id;
      }
    }

    let contactId: string | null = null;
    const { data: same } = q.email ? await sb.from("contacts").select("id").ilike("email", q.email).limit(1).maybeSingle() : { data: null };
    if (same) contactId = same.id;
    else {
      const [first, ...rest] = q.name.trim().split(/\s+/);
      const { data: ct, error: te } = await sb.from("contacts").insert({
        first_name: first, last_name: rest.join(" ") || null, email: q.email || null, phone_mobile: q.phone || null, job_title: q.job_title, company_id: companyId, notes: details,
      }).select("id").single();
      if (te) throw new Error(te.message);
      contactId = ct.id;
    }

    await sb.from("website_inquiries").update({ company_id: companyId, contact_id: contactId }).eq("id", id);
    revalidatePath("/", "layout");
    return { ok: true, companyId, contactId: contactId! };
  } catch (e) { return fail(e); }
}
