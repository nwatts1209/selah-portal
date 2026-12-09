"use client";
import { supabaseBrowser } from "@/lib/supabase/client";
import { friendlyAuthError } from "@/lib/authFlow";

/** Microsoft sign-in asks only for name + email (no mailbox access). */
export const MS_SCOPES = "email openid profile";

/** Where Supabase sends people back after Microsoft. Uses this site's own address so it also works on preview deploys and the installed app. */
export const callbackUrl = (next: string) => `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

/** True / false when Supabase says whether Microsoft sign-in is turned on; null if we couldn't tell (then we just try). */
export async function microsoftEnabled(): Promise<boolean | null> {
  try {
    const r = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY! } });
    if (!r.ok) return null;
    const j = (await r.json()) as { external?: Record<string, boolean> };
    return typeof j.external?.azure === "boolean" ? j.external.azure : null;
  } catch {
    return null;
  }
}

/** Starts Microsoft sign-in (or linking, for someone already signed in). Returns an error message, or null when the browser is on its way to Microsoft. */
export async function startMicrosoft(next: string, mode: "signin" | "link"): Promise<string | null> {
  if ((await microsoftEnabled()) === false) return friendlyAuthError("provider is not enabled");
  const auth = supabaseBrowser().auth;
  // Always show Microsoft's account picker, so a browser already signed in to another Microsoft account
  // (e.g. a personal or other-business one) doesn't get used without asking.
  const options = { scopes: MS_SCOPES, redirectTo: callbackUrl(next), queryParams: { prompt: "select_account" } };
  const { error } = mode === "link" ? await auth.linkIdentity({ provider: "azure", options }) : await auth.signInWithOAuth({ provider: "azure", options });
  return error ? friendlyAuthError(error) : null;
}
