/**
 * Sign-in helpers shared by the login page, the /auth routes and the Sign-In & Security card.
 * No company URLs here: links are built from the current site (or appUrl() on the server).
 */

/** Shortest password we accept (checked here; Supabase's own minimum is set in the dashboard). */
export const PASSWORD_MIN = 12;

/** Email codes are 6–8 digits (Supabase setting "Email OTP Length"); accept any of those so a setting change can't break sign-in. */
export const CODE_MIN = 6, CODE_MAX = 8;
export const cleanCode = (raw: string) => String(raw ?? "").replace(/\D/g, "").slice(0, CODE_MAX);
export const codeLooksRight = (raw: string) => { const c = cleanCode(raw); return c.length >= CODE_MIN && c.length <= CODE_MAX; };

/**
 * Only same-site relative paths ("/portal/files?x=1"). Anything else ("//evil.com", "https://…", "/\\evil", "javascript:")
 * becomes the fallback. Sign-in pages themselves are never a destination (avoids loops).
 */
export function safeNext(raw: string | null | undefined, fallback = "/"): string {
  const s = String(raw ?? "").trim();
  if (!s.startsWith("/") || s.startsWith("//") || s.includes("\\") || /[\u0000-\u001f\u007f]/.test(s)) return fallback;
  try {
    const base = "http://same.invalid";
    const u = new URL(s, base);
    if (u.origin !== base) return fallback;
    if (u.pathname === "/login" || u.pathname.startsWith("/auth/")) return fallback;
    return u.pathname + u.search + u.hash;
  } catch {
    return fallback;
  }
}

/** Password rule shown to people: null when OK, otherwise a short friendly reason. */
export function passwordProblem(pw: string, confirm?: string): string | null {
  if (pw.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
  if (pw.length > 72) return "Use 72 characters or fewer.";
  if (/^\s|\s$/.test(pw)) return "Remove spaces at the start or end.";
  if (confirm !== undefined && pw !== confirm) return "The two passwords don't match.";
  return null;
}

/** Turns Supabase error messages into plain words. */
export function friendlyAuthError(e: { message?: string; code?: string; status?: number } | string | null | undefined): string {
  const m = (typeof e === "string" ? e : e?.message ?? "").toLowerCase();
  const code = typeof e === "string" ? "" : e?.code ?? "";
  if (code === "invalid_credentials" || m.includes("invalid login credentials")) return "That email and password don't match. Try again, or use Email Me A Code.";
  if (code === "email_not_confirmed" || m.includes("email not confirmed")) return "Your email isn't confirmed yet. Use Email Me A Code to finish signing in.";
  if (code === "otp_expired" || m.includes("expired") || (m.includes("invalid") && m.includes("token"))) return "That code didn't work or has expired. Check it, or send a new one.";
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit" || /rate limit|too many|seconds|security purposes/.test(m)) return "Too many tries. Wait a minute, then try again.";
  if (code === "weak_password" || m.includes("weak") || m.includes("pwned") || m.includes("leaked")) return "That password is too easy to guess or has shown up in a data leak. Pick a different one.";
  if (code === "same_password" || m.includes("different from the old")) return "Pick a password that's different from your current one.";
  if (code === "reauthentication_needed" || m.includes("reauthentication")) return "For your security, confirm it's you with the code we just emailed.";
  if (m.includes("provider is not enabled") || m.includes("unsupported provider")) return "Microsoft sign-in isn't turned on yet. Use your email instead.";
  if (m.includes("manual linking") || code === "manual_linking_disabled") return "Linking Microsoft from here isn't turned on yet. Sign out, then use Sign In With Microsoft once to link it.";
  if (code === "identity_already_exists" || m.includes("already linked")) return "That Microsoft account is already linked to a different sign-in.";
  if (m.includes("signups not allowed")) return "We couldn't find a portal account for that email. Contact us and we'll get you set up.";
  if (m.includes("fetch") || m.includes("network")) return "Couldn't reach the sign-in service. Check your connection and try again.";
  return "Something went wrong signing in. Try again, or use Email Me A Code.";
}

/** Messages for /login?error=… (set by the /auth routes). */
export const LOGIN_ERRORS: Record<string, string> = {
  link: "That sign-in link has expired or was already used. Use Email Me A Code below — the code works in any browser.",
  microsoft: "Microsoft sign-in didn't finish. Try again, or use your email instead.",
  microsoft_no_account: "That Microsoft account isn't linked to a portal account yet. Sign in with your email once, then Microsoft will work next time.",
  microsoft_off: "Microsoft sign-in isn't turned on yet. Use your email instead.",
  session: "Your reset session ended. Use Forgot Password? again.",
};

/** Picks the /login error key from what Supabase sent back to /auth/callback. */
export function callbackErrorKey(error: string | null, description: string | null): string {
  const d = `${error ?? ""} ${description ?? ""}`.toLowerCase();
  if (d.includes("provider is not enabled") || d.includes("unsupported provider")) return "microsoft_off";
  if (d.includes("database error") || d.includes("existing selah account") || d.includes("unverified email")) return "microsoft_no_account";
  if (d.includes("otp") || d.includes("expired") || d.includes("link")) return "link";
  return "microsoft";
}
