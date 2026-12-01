import "server-only";

/** Tells selahimpact.com to show the new content right away (otherwise it refreshes within a few minutes). */
export async function refreshWebsite(): Promise<boolean> {
  const url = process.env.WEBSITE_URL, secret = process.env.WEBSITE_REVALIDATE_SECRET;
  if (!url || !secret) return false;
  try {
    const r = await fetch(`${url}/api/revalidate`, { method: "POST", headers: { Authorization: `Bearer ${secret}` }, cache: "no-store", signal: AbortSignal.timeout(8000) });
    return r.ok;
  } catch {
    return false;
  }
}
