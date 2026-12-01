import { NextResponse, type NextRequest } from "next/server";
import { clientIp } from "@/lib/esign";
import { anonClient, SIGN_ERRORS } from "@/lib/esignPublic";

export async function POST(req: NextRequest) {
  const { token, code } = (await req.json().catch(() => ({}))) as { token?: string; code?: string };
  const { data, error } = await anonClient().rpc("sign_verify_code", { p_token: token ?? "", p_code: code ?? "", p_ip: clientIp(req.headers), p_ua: req.headers.get("user-agent") });
  if (error) return NextResponse.json({ ok: false, error: "Something went wrong. Please try again." }, { status: 500 });
  if (data?.error) return NextResponse.json({ ok: false, error: SIGN_ERRORS[data.error] ?? data.error, code: data.error }, { status: 400 });
  return NextResponse.json({ ok: true });
}
