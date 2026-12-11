import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/authFlow";

// "/auth" covers every sign-in route: /auth/confirm (email links), /auth/callback (Microsoft + older links), /auth/finish, /auth/signout.
const PUBLIC_PATHS = ["/login", "/auth", "/api/microsoft/notify", "/api/microsoft/run", // these two check their own secret
  "/sign/", "/api/sign/", "/verify", "/print/", "/api/leads/notify", "/api/notifications/email", "/robots.txt", "/manifest.webmanifest"]; // public e-signature pages (token-checked) and the lead alert hook (secret)

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  const sb = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );
  // Verifies the login token locally with the project's public key (and refreshes it when it has expired),
  // instead of a round trip to the sign-in server on every page.
  const { data: claimsData } = await sb.auth.getClaims();
  const user = claimsData?.claims?.sub ? { id: claimsData.claims.sub } : null;
  const path = request.nextUrl.pathname;
  // Already signed in and opening the sign-in page (e.g. the installed app's start screen): go straight in.
  // Not during a password reset, which signs you in first and then asks for the new password on /login.
  if (user && path === "/login" && !request.nextUrl.searchParams.has("step")) {
    const go = NextResponse.redirect(new URL(safeNext(request.nextUrl.searchParams.get("next")), request.url));
    response.cookies.getAll().forEach((c) => go.cookies.set(c)); // keep any refreshed session cookies
    return go;
  }
  if (!user && !PUBLIC_PATHS.some((p) => path.startsWith(p))) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = path === "/" ? "" : `?next=${encodeURIComponent(path)}`;
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
