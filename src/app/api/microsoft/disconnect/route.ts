import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/microsoftAuth";

/** Forget the Microsoft connection. Contacts stay in both places; reconnecting re-links them by email. */
export async function POST() {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ ok: false, error: "Not signed in." }, { status: 401 });
  const { error } = await admin.sb.from("integrations").delete().eq("provider", "microsoft").eq("user_id", admin.user.id);
  return NextResponse.json({ ok: !error, error: error?.message });
}
