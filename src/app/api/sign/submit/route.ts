import { after, NextResponse, type NextRequest } from "next/server";
import { systemClient } from "@/lib/microsoftAuth";
import { sendBox } from "@/lib/microsoft";
import { clientIp, emailSigningLink, finishRequest, issueToken, type RequestRow, type SignerRow } from "@/lib/esign";
import { anonClient, SIGN_ERRORS } from "@/lib/esignPublic";

export const maxDuration = 60;

/** Record a signature. When everyone has signed, the signed PDF is made and emailed in the background. */
export async function POST(req: NextRequest) {
  const { token, sig } = (await req.json().catch(() => ({}))) as { token?: string; sig?: Record<string, unknown> };
  const { data, error } = await anonClient().rpc("sign_submit", { p_token: token ?? "", p_sig: sig ?? {}, p_ip: clientIp(req.headers), p_ua: req.headers.get("user-agent") });
  if (error) return NextResponse.json({ ok: false, error: "Something went wrong. Please try again." }, { status: 500 });
  if (data?.error) return NextResponse.json({ ok: false, error: SIGN_ERRORS[data.error] ?? data.error }, { status: 400 });
  after(async () => {
    const sb = await systemClient();
    if (!sb) { console.error("esign: background user not configured; signed PDF not made"); return; }
    if (data.completed) { const out = await finishRequest(sb, data.request_id); if (!out.ok) console.error("esign finish:", out.error); return; }
    if (data.next_signer_id) {
      const [{ data: r }, { data: next }] = await Promise.all([
        sb.from("signature_requests").select("*").eq("id", data.request_id).single<RequestRow>(),
        sb.from("signature_signers").select("*").eq("id", data.next_signer_id).single<SignerRow>(),
      ]);
      if (!r || !next?.email) return;
      const box = await sendBox(sb);
      if (!box.ok) { await sb.from("signature_events").insert({ request_id: r.id, signer_id: next.id, action: "Next Signer Not Emailed", detail: box.error }); return; }
      const t = await issueToken(sb, next.id);
      await emailSigningLink(box.g, r, next, t, "turn");
      await sb.from("signature_events").insert({ request_id: r.id, signer_id: next.id, action: "Sent", detail: `Your turn · to ${next.email}` });
    }
  });
  return NextResponse.json({ ok: true, completed: !!data.completed });
}
