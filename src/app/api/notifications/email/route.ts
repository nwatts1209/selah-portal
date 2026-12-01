import { NextResponse, type NextRequest } from "next/server";
import { hasSyncSecret, systemClient } from "@/lib/microsoftAuth";
import { sendBox, sendMail } from "@/lib/microsoft";
import { appUrl } from "@/lib/esign";
import { emailHtml } from "@/lib/emailHtml";

const esc = (s: string | null | undefined) => (s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Called by the database when "Also email me about each alert" is on: emails one notification to the Selah mailbox. */
export async function POST(req: NextRequest) {
  if (!hasSyncSecret(req.headers.get("x-sync-secret"))) return NextResponse.json({ ok: false }, { status: 401 });
  const { id } = (await req.json().catch(() => ({}))) as { id?: string };
  const sb = await systemClient();
  if (!sb) return NextResponse.json({ ok: false, error: "Background user is not set up." }, { status: 500 });
  const { data: n } = await sb.from("notifications").select("*").eq("id", id ?? "").maybeSingle();
  if (!n || n.emailed_at) return NextResponse.json({ ok: true, skipped: true });
  const box = await sendBox(sb);
  if (!box.ok || !box.email) return NextResponse.json({ ok: false, error: box.ok ? "No mailbox address." : box.error }, { status: 503 });
  await sendMail(box.g, {
    to: [{ email: box.email, name: box.name ?? undefined }],
    subject: n.title,
    html: emailHtml({ appUrl: appUrl(), heading: n.title, body: n.body ? `<p style="margin:0">${esc(n.body)}</p>` : "",
      button: { label: "Open In Portal", url: `${appUrl()}${n.link || "/notifications"}` }, fine: "Turn these emails off in the portal under Notifications → What Alerts Me." }),
  });
  await sb.from("notifications").update({ emailed_at: new Date().toISOString() }).eq("id", n.id);
  return NextResponse.json({ ok: true });
}
