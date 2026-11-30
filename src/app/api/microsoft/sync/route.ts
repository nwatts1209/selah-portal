import { NextResponse, after, type NextRequest } from "next/server";
import { ensureSubscription, runSync } from "@/lib/microsoft";
import { requireAdmin } from "@/lib/microsoftAuth";

export const maxDuration = 60;

/** POST: run a two-way sync now. ?auto=1 skips when the last sync was under 10 minutes ago or Outlook isn't connected. */
export async function POST(req: NextRequest) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ ok: false, error: "Not signed in." }, { status: 401 });
  const auto = req.nextUrl.searchParams.get("auto") === "1", force = req.nextUrl.searchParams.get("force") === "1";
  const { data: integ } = await admin.sb.from("integrations").select("id, last_sync_at").eq("provider", "microsoft").eq("user_id", admin.user.id).maybeSingle();
  if (!integ) return NextResponse.json({ ok: false, skipped: auto, error: "Outlook isn't connected." }, { status: auto ? 200 : 400 });
  if (auto && !force && integ.last_sync_at && Date.now() - new Date(integ.last_sync_at).getTime() < 10 * 60 * 1000) return NextResponse.json({ ok: true, skipped: true });
  try {
    const r = await runSync(admin.sb, admin.user.id);
    after(() => ensureSubscription(admin.sb, integ.id, req.nextUrl.origin).catch(() => {}));
    return NextResponse.json({ ok: true, result: r });
  } catch (e) {
    const msg = (e as Error).message;
    await admin.sb.from("integrations").update({ last_result: `Error: ${msg}`, updated_at: new Date().toISOString() }).eq("provider", "microsoft").eq("user_id", admin.user.id);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
