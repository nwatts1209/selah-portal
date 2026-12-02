"use client";
import { useEffect } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { safeNext } from "@/lib/authFlow";

/** Finishes a sign-in link whose session arrives in the "#…" part of the address (links emailed from the server). */
export default function FinishSignIn() {
  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const next = safeNext(new URLSearchParams(window.location.search).get("next")); // "/" picks the right home by role
    const access_token = hash.get("access_token"), refresh_token = hash.get("refresh_token");
    if (!access_token || !refresh_token) { window.location.replace("/login?error=link"); return; }
    supabaseBrowser().auth.setSession({ access_token, refresh_token }).then(({ error }) => {
      window.location.replace(error ? "/login?error=link" : next);
    });
  }, []);
  return <main className="login"><p className="note" role="status">Signing You In…</p></main>;
}
