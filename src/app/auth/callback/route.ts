import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  // "/" picks the right home by role (admins → /home, clients → /portal).
  const next = url.searchParams.get("next") || "/";
  const safeNext = next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/";
  if (code) {
    const sb = await supabaseServer();
    const { error } = await sb.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(safeNext, url.origin));
  }
  // Links sent from the server (e.g. Invite To Portal) carry the session in the "#…" part of the address, which never
  // reaches the server. The browser keeps that part through this redirect, and /auth/finish signs in with it.
  if (!code && !url.searchParams.get("error")) return NextResponse.redirect(new URL(`/auth/finish?next=${encodeURIComponent(safeNext)}`, url.origin));
  return NextResponse.redirect(new URL("/login?error=link", url.origin));
}
