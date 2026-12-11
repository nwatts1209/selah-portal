import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";

export async function supabaseServer() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (list) => {
          try {
            list.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // Called from a Server Component; the middleware refreshes the session instead.
          }
        },
      },
    },
  );
}

export type SessionUser = { id: string; email: string | undefined };

/** The signed-in user, checked without a trip to the sign-in server: the login token's signature is verified
 *  here with the project's public key (getClaims). Falls back to asking the server if that check can't be done. */
export async function sessionUser(sb: Awaited<ReturnType<typeof supabaseServer>>): Promise<SessionUser | null> {
  const { data, error } = await sb.auth.getClaims();
  const c = data?.claims;
  if (!error && c?.sub) return { id: c.sub, email: typeof c.email === "string" ? c.email : undefined };
  if (error) {
    const { data: { user } } = await sb.auth.getUser();
    if (user) return { id: user.id, email: user.email };
  }
  return null;
}

/** Returns the signed-in user and their profile, or nulls. Runs once per page load, however many parts ask for it. */
export const getSessionProfile = cache(async () => {
  const sb = await supabaseServer();
  const user = await sessionUser(sb);
  if (!user) return { sb, user: null, profile: null };
  const { data: profile } = await sb.from("profiles").select("id, email, full_name, role").eq("id", user.id).maybeSingle();
  return { sb, user, profile };
});
