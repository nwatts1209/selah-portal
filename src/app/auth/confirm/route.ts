import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { supabaseServer } from "@/lib/supabase/server";
import { safeNext } from "@/lib/authFlow";

/**
 * Email links land here: /auth/confirm?token_hash=…&type=…&next=/…
 * The check happens on the server, so the link works in ANY browser or app (not only the one that asked for it).
 * Older emails that use Supabase's own link still go through /auth/callback.
 */
const TYPES: EmailOtpType[] = ["email", "magiclink", "signup", "invite", "recovery", "email_change"];

export async function GET(request: Request) {
  const url = new URL(request.url);
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const next = safeNext(url.searchParams.get("next"));
  const go = (path: string) => NextResponse.redirect(new URL(path, url.origin), { status: 303 });
  const sb = await supabaseServer();
  if (tokenHash && type && TYPES.includes(type)) {
    const { error } = await sb.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return go(type === "recovery" ? `/login?step=new-password&next=${encodeURIComponent(next)}` : next);
  }
  // Link already used (clicked twice, or opened by a mail scanner) but this browser is signed in: just go in.
  const { data: { user } } = await sb.auth.getUser();
  if (user && type !== "recovery") return go(next);
  return go("/login?error=link");
}
