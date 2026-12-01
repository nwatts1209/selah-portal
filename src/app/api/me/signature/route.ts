import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/microsoftAuth";
import { SIG_FONTS } from "@/lib/esignTypes";

/** Save the signed-in admin's signature (used when they sign first). */
export async function POST(req: NextRequest) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ ok: false, error: "Not signed in." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { name?: string; title?: string; type?: string; font?: string; image?: string };
  const name = (b.name ?? "").trim().slice(0, 120);
  if (!name) return NextResponse.json({ ok: false, error: "Type your full name." }, { status: 400 });
  const typed = b.type !== "drawn";
  if (typed && !SIG_FONTS.includes(b.font as (typeof SIG_FONTS)[number])) return NextResponse.json({ ok: false, error: "Pick a signature style." }, { status: 400 });
  if (!typed && (!b.image?.startsWith("data:image/png;base64,") || b.image.length > 400_000)) return NextResponse.json({ ok: false, error: "Draw your signature first." }, { status: 400 });
  const { error } = await admin.sb.from("user_signatures").upsert({ user_id: admin.user.id, name, title: b.title?.trim() || null, sig_type: typed ? "typed" : "drawn", sig_font: typed ? b.font : null, sig_image: typed ? null : b.image, updated_at: new Date().toISOString() });
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
