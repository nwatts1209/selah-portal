import { NextResponse, type NextRequest } from "next/server";
import { after } from "next/server";
import { ensureSubscription, exchangeCode, Graph, runSync, seal } from "@/lib/microsoft";
import { requireAdmin } from "@/lib/microsoftAuth";

export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const back = (q: string) => { const r = NextResponse.redirect(`${origin}/settings?${q}#integrations`); r.cookies.delete({ name: "ms_oauth_state", path: "/api/microsoft" }); return r; };
  const admin = await requireAdmin();
  if (!admin) return NextResponse.redirect(`${origin}/login`);
  const p = req.nextUrl.searchParams;
  if (p.get("error")) return back(`ms=error&why=${encodeURIComponent(p.get("error_description")?.split("\r\n")[0] || p.get("error") || "Sign-in was cancelled")}`);
  if (!p.get("code") || p.get("state") !== req.cookies.get("ms_oauth_state")?.value) return back("ms=error&why=" + encodeURIComponent("The sign-in link expired. Please click Connect again."));
  try {
    const tokens = await exchangeCode(p.get("code")!, origin);
    const g = new Graph(tokens.access_token);
    const me = await g.req<{ mail?: string; userPrincipalName?: string; displayName?: string }>("GET", "/me?$select=mail,userPrincipalName,displayName");
    const { error } = await admin.sb.from("integrations").upsert({
      provider: "microsoft", user_id: admin.user.id, account_email: me.mail || me.userPrincipalName || null, account_name: me.displayName ?? null,
      token_enc: seal(tokens), subscription_id: null, subscription_expires: null, updated_at: new Date().toISOString(),
    }, { onConflict: "provider,user_id" });
    if (error) throw new Error(error.message);
    const r = await runSync(admin.sb, admin.user.id);
    const { data: row } = await admin.sb.from("integrations").select("id").eq("provider", "microsoft").eq("user_id", admin.user.id).single();
    if (row) after(() => ensureSubscription(admin.sb, row.id, origin).catch(() => {}));
    return back(`ms=connected&result=${encodeURIComponent(r.message)}`);
  } catch (e) {
    return back(`ms=error&why=${encodeURIComponent((e as Error).message)}`);
  }
}
