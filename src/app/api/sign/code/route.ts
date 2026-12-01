import { NextResponse, type NextRequest } from "next/server";
import { systemClient } from "@/lib/microsoftAuth";
import { sendBox } from "@/lib/microsoft";
import { emailCode, sha256, type SignerRow } from "@/lib/esign";

/** Email the signer a one-time code. */
export async function POST(req: NextRequest) {
  const { token } = (await req.json().catch(() => ({}))) as { token?: string };
  if (!token) return NextResponse.json({ ok: false, error: "Missing link." }, { status: 400 });
  const sb = await systemClient();
  if (!sb) return NextResponse.json({ ok: false, error: "Signing isn't available right now. Please try again later." }, { status: 503 });
  const { data: s } = await sb.from("signature_signers").select("*, signature_requests(status, expires_at)").eq("token_hash", sha256(token)).maybeSingle();
  if (!s) return NextResponse.json({ ok: false, error: "This signing link isn't valid." }, { status: 404 });
  const r = s.signature_requests as { status: string; expires_at: string | null };
  if (r.status !== "Sent" || (r.expires_at && Date.parse(r.expires_at) < Date.now())) return NextResponse.json({ ok: false, error: "This signing request is no longer open." }, { status: 400 });
  if (s.signed_at || s.verified_at) return NextResponse.json({ ok: true });
  if (s.code_sent_at && Date.now() - Date.parse(s.code_sent_at) < 45_000) return NextResponse.json({ ok: false, error: "A code was just sent. Wait a moment before asking for another." }, { status: 429 });
  const box = await sendBox(sb);
  if (!box.ok) return NextResponse.json({ ok: false, error: "We couldn't send the code right now. Please try again later." }, { status: 503 });
  try { await emailCode(sb, box.g, s as SignerRow); } catch { return NextResponse.json({ ok: false, error: "We couldn't send the code. Please try again." }, { status: 502 }); }
  return NextResponse.json({ ok: true });
}
