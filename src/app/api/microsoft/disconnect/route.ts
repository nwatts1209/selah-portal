import { NextResponse, type NextRequest } from "next/server";
import { dropSubscription, listAccounts } from "@/lib/microsoft";
import { requireAdmin } from "@/lib/microsoftAuth";
import { disconnectRule } from "@/lib/emailAccounts";

/**
 * POST ?account=<id> → forget one connected account. Nothing is deleted in the CRM or Outlook.
 * The contacts account can't be disconnected while other accounts exist (move contacts to another account first).
 * Without ?account, the only connected account is disconnected (as before multi-account).
 */
export async function POST(req: NextRequest) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ ok: false, error: "Not signed in." }, { status: 401 });
  const all = await listAccounts(admin.sb, admin.user.id);
  const id = req.nextUrl.searchParams.get("account") ?? (all.length === 1 ? all[0].id : null);
  if (!id) return NextResponse.json({ ok: false, error: "Pick which account to disconnect." }, { status: 400 });
  const rule = disconnectRule(all, id);
  if (!rule.ok) return NextResponse.json({ ok: false, error: rule.error }, { status: 409 });
  const row = all.find((a) => a.id === id)!;
  if (row.contacts_sync) await dropSubscription(admin.sb, row).catch(() => {});
  const { error } = await admin.sb.from("integrations").delete().eq("id", id).eq("user_id", admin.user.id);
  return NextResponse.json({ ok: !error, error: error?.message });
}
