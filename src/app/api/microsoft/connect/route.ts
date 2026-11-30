import { NextResponse, type NextRequest } from "next/server";
import crypto from "node:crypto";
import { authorizeUrl, msConfig } from "@/lib/microsoft";
import { requireAdmin } from "@/lib/microsoftAuth";

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  if (!(await requireAdmin())) return NextResponse.redirect(`${origin}/login`);
  if (!msConfig().ok) return NextResponse.redirect(`${origin}/settings?ms=missing-config#integrations`);
  const state = crypto.randomBytes(16).toString("hex");
  const res = NextResponse.redirect(authorizeUrl(origin, state));
  res.cookies.set("ms_oauth_state", state, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 600, path: "/api/microsoft" });
  return res;
}
