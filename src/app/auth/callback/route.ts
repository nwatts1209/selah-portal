import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { callbackErrorKey, safeNext } from "@/lib/authFlow";

/** Finishes Microsoft sign-in / linking and older email links (PKCE "?code=" or a session in the "#…" part). */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const err = url.searchParams.get("error"), errDesc = url.searchParams.get("error_description");
  // "/" picks the right home by role (admins → /home, clients → /portal).
  const next = safeNext(url.searchParams.get("next"));
  const go = (path: string) => NextResponse.redirect(new URL(path, url.origin));
  const sb = await supabaseServer();
  if (code) {
    const { error } = await sb.auth.exchangeCodeForSession(code);
    if (!error) return go(next);
  }
  // Links sent from the server (e.g. Invite To Portal, older emails) carry the session in the "#…" part of the address,
  // which never reaches the server. The browser keeps that part through this redirect, and /auth/finish signs in with it.
  if (!code && !err) return go(`/auth/finish?next=${encodeURIComponent(next)}`);
  const key = err || errDesc ? callbackErrorKey(err, errDesc) : "link";
  // Already signed in (e.g. linking Microsoft from Sign-In & Security didn't work): go back there with the reason.
  const { data: { user } } = await sb.auth.getUser();
  if (user) {
    const back = new URL(next, url.origin);
    back.searchParams.set("signin_error", key);
    return NextResponse.redirect(back);
  }
  return go(`/login?error=${key}${next !== "/" ? `&next=${encodeURIComponent(next)}` : ""}`);
}
