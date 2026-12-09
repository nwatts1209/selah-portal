import { getSessionProfile } from "@/lib/supabase/server";
import { appUrl } from "@/lib/company";
import { googleMapsKey } from "@/lib/googleKey";

/**
 * Small map picture for the left rail on company and contact pages (Google Static Maps, same key as address lookup).
 * The key stays on the server. With no key, or if Google refuses, this answers 404/502 and the page shows the address only.
 * Signed-in admins/staff only.
 */
export async function GET(req: Request) {
  const { profile } = await getSessionProfile();
  if (!profile || !["admin", "staff"].includes(profile.role)) return new Response("Not allowed", { status: 401 });
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 300);
  const key = googleMapsKey();
  if (!q || !key) return new Response("No map", { status: 404 });
  const u = new URL("https://maps.googleapis.com/maps/api/staticmap");
  u.searchParams.set("center", q); u.searchParams.set("zoom", "14"); u.searchParams.set("size", "560x300"); u.searchParams.set("scale", "2");
  u.searchParams.set("markers", q); u.searchParams.set("key", key);
  try {
    const r = await fetch(u, { headers: { Referer: `${appUrl()}/` }, next: { revalidate: 86400 } });
    const type = r.headers.get("content-type") ?? "";
    if (!r.ok || !type.startsWith("image/")) {
      console.error("[map] Google Static Maps refused:", r.status, (await r.text().catch(() => "")).slice(0, 200));
      return new Response("Map unavailable", { status: 502 });
    }
    return new Response(r.body, { headers: { "Content-Type": type, "Cache-Control": "private, max-age=86400" } });
  } catch {
    return new Response("Map unavailable", { status: 502 });
  }
}
