import { NextResponse, type NextRequest } from "next/server";
import { after } from "next/server";
import { ensureSubscription, exchangeCode, Graph, runSync, seal } from "@/lib/microsoft";
import { requireAdmin } from "@/lib/microsoftAuth";
import { accountEmailOf, callbackTarget, type AccountRow } from "@/lib/emailAccounts";

export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const back = (q: string) => {
    const r = NextResponse.redirect(`${origin}/settings?s=integrations&${q}`);
    r.cookies.delete({ name: "ms_oauth_state", path: "/api/microsoft" });
    r.cookies.delete({ name: "ms_oauth_target", path: "/api/microsoft" });
    return r;
  };
  const admin = await requireAdmin();
  if (!admin) return NextResponse.redirect(`${origin}/login`);
  const p = req.nextUrl.searchParams;
  if (p.get("error")) return back(`ms=error&why=${encodeURIComponent(p.get("error_description")?.split("\r\n")[0] || p.get("error") || "Sign-in was cancelled")}`);
  if (!p.get("code") || p.get("state") !== req.cookies.get("ms_oauth_state")?.value) return back("ms=error&why=" + encodeURIComponent("The sign-in link expired. Please try again."));
  const target = req.cookies.get("ms_oauth_target")?.value;
  try {
    const { tokens, authority, claims } = await exchangeCode(p.get("code")!, origin);
    const g = new Graph(tokens.access_token);
    const me = await g.req<{ mail?: string; userPrincipalName?: string; displayName?: string }>("GET", "/me?$select=mail,userPrincipalName,displayName");
    const email = accountEmailOf(me, claims);
    const { data: rows } = await admin.sb.from("integrations").select("id, account_email, contacts_sync").eq("provider", "microsoft").eq("user_id", admin.user.id);
    const t = callbackTarget((rows ?? []) as AccountRow[], email, target && target !== "add" ? target : null);
    const fields = { account_email: email, account_name: me.displayName ?? null, token_enc: seal(tokens), authority, updated_at: new Date().toISOString() };
    let id: string;
    if (t.action === "update") {
      const { error } = await admin.sb.from("integrations").update(fields).eq("id", t.id);
      if (error) throw new Error(error.message);
      id = t.id;
    } else {
      const { data, error } = await admin.sb.from("integrations").insert({ provider: "microsoft", user_id: admin.user.id, contacts_sync: t.contactsSync, comms_enabled: true, ...fields }).select("id").single();
      if (error) throw new Error(error.message);
      id = data.id;
    }
    const who = email ?? "Account";
    if (!t.contactsSync) return back(`ms=connected&result=${encodeURIComponent(who)}`);
    const r = await runSync(admin.sb, admin.user.id);
    after(() => ensureSubscription(admin.sb, id, origin).catch(() => {}));
    return back(`ms=connected&result=${encodeURIComponent(`${who} · ${r.message}`)}`);
  } catch (e) {
    return back(`ms=error&why=${encodeURIComponent((e as Error).message)}`);
  }
}
