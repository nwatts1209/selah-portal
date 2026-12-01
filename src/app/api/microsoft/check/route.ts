import { NextResponse, type NextRequest } from "next/server";
import { authorizeUrl, msConfig, unseal, Graph } from "@/lib/microsoft";
import { requireAdmin } from "@/lib/microsoftAuth";

/** Admin-only health check: are the Microsoft app details valid? Never returns secrets. */
export async function GET(req: NextRequest) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ ok: false, error: "Not signed in." }, { status: 401 });
  const c = msConfig();
  const out: Record<string, unknown> = { clientId: !!c.clientId, tenant: !!c.tenant, secret: !!c.secret };
  if (!c.ok) return NextResponse.json({ ok: false, ...out, error: "Missing Microsoft settings." });
  // 1) Does the secret work? (app-only token request; no mailbox access is granted by this)
  const r = await fetch(`https://login.microsoftonline.com/${c.tenant}/oauth2/v2.0/token`, {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: c.clientId!, client_secret: c.secret!, grant_type: "client_credentials", scope: "https://graph.microsoft.com/.default" }),
  });
  const j = await r.json().catch(() => ({}));
  out.secretValid = r.ok;
  if (!r.ok) out.secretError = String(j.error_description ?? j.error ?? r.status).split("\r\n")[0];
  // 2) Is the redirect address registered? Microsoft's sign-in page reports a mismatch as AADSTS50011.
  const page = await fetch(authorizeUrl(req.nextUrl.origin, "check"), { redirect: "manual" }).then((x) => x.text()).catch(() => "");
  const codes = Array.from(new Set(page.match(/AADSTS\d+/g) ?? []));
  out.signInPageErrors = codes;
  out.redirectUri = `${req.nextUrl.origin}/api/microsoft/callback`;
  out.ok = r.ok && codes.length === 0;
  // 3) If a contacts account is connected: how many contacts are in Outlook Contacts? (names/emails are not returned)
  const { data: integ } = await admin.sb.from("integrations").select("token_enc, folder_id").eq("provider", "microsoft").eq("user_id", admin.user.id).eq("contacts_sync", true).maybeSingle();
  const tok = unseal(integ?.token_enc ?? null);
  if (tok && Date.now() < tok.expires_at) {
    try {
      const g = new Graph(tok.access_token);
      const c = await g.req<{ "@odata.count"?: number; value: unknown[] }>("GET", "/me/contacts?$count=true&$top=1&$select=id");
      out.outlookContacts = c["@odata.count"] ?? c.value.length;
      out.stillOnOldFolder = !!integ?.folder_id;
    } catch (e) { out.mailboxError = (e as Error).message; }
  } else if (integ) out.mailbox = "token expired; it refreshes on the next sync";
  return NextResponse.json(out);
}
