import { NextResponse, type NextRequest } from "next/server";
import crypto from "node:crypto";
import { authorizeUrl, msConfig } from "@/lib/microsoft";
import { requireAdmin } from "@/lib/microsoftAuth";

/**
 * Microsoft sign-in.
 *   ?mode=add      → add another account (pick any Microsoft 365 or Outlook.com account)
 *   ?account=<id>  → Reconnect that account (its email is pre-filled)
 *   (nothing)      → connect the first account, or reconnect the contacts account
 */
export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const admin = await requireAdmin();
  if (!admin) return NextResponse.redirect(`${origin}/login`);
  if (!msConfig().ok) return NextResponse.redirect(`${origin}/settings?s=integrations&ms=missing-config`);
  const p = req.nextUrl.searchParams;
  let target = "add", loginHint: string | null = null;
  const accountId = p.get("account");
  if (accountId && p.get("mode") !== "add") {
    const { data } = await admin.sb.from("integrations").select("id, account_email").eq("provider", "microsoft").eq("user_id", admin.user.id).eq("id", accountId).maybeSingle();
    if (!data) return NextResponse.redirect(`${origin}/settings?s=integrations&ms=error&why=${encodeURIComponent("That account isn't connected anymore.")}`);
    target = data.id; loginHint = data.account_email;
  } else if (p.get("mode") !== "add") {
    const { data } = await admin.sb.from("integrations").select("id, account_email").eq("provider", "microsoft").eq("user_id", admin.user.id).eq("contacts_sync", true).maybeSingle();
    if (data) { target = data.id; loginHint = data.account_email; }
  }
  const state = crypto.randomBytes(16).toString("hex");
  const res = NextResponse.redirect(authorizeUrl(origin, state, { loginHint }));
  const opts = { httpOnly: true, secure: true, sameSite: "lax" as const, maxAge: 600, path: "/api/microsoft" };
  res.cookies.set("ms_oauth_state", state, opts);
  res.cookies.set("ms_oauth_target", target, opts);
  return res;
}
