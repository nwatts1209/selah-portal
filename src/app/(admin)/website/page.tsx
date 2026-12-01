import { supabaseServer } from "@/lib/supabase/server";
import { getCompanyInfo } from "@/lib/data";
import type { BlogPost, ContentKey, Inquiry } from "@/lib/website";
import { WebsiteView } from "./WebsiteView";

export const dynamic = "force-dynamic";

export default async function WebsitePage() {
  const sb = await supabaseServer();
  const [content, posts, inquiries] = await Promise.all([
    sb.from("site_content").select("key, data"),
    sb.from("blog_posts").select("*").order("published_at", { ascending: false, nullsFirst: true }),
    sb.from("website_inquiries").select("*").order("created_at", { ascending: false }),
  ]);
  const byKey = Object.fromEntries((content.data ?? []).map((r) => [r.key, r.data])) as Record<ContentKey, unknown>;
  return (
    <WebsiteView
      content={byKey}
      posts={(posts.data ?? []) as BlogPost[]}
      inquiries={(inquiries.data ?? []) as Inquiry[]}
      siteUrl={process.env.WEBSITE_URL || (await getCompanyInfo()).website}
    />
  );
}
