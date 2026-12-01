import { NextResponse, after, type NextRequest } from "next/server";
import { ensureSubscription, listAccounts, switchContactsAccount } from "@/lib/microsoft";
import { requireAdmin } from "@/lib/microsoftAuth";
import { contactsSwitchRule } from "@/lib/emailAccounts";

export const maxDuration = 60;

/**
 * POST {account, action}
 *   action "contacts" → Use For Contacts: this account now keeps contacts in sync (runs a sync right away)
 *   action "pause" | "resume" → stop / start reading this account's email for Recent Communications
 */
export async function POST(req: NextRequest) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ ok: false, error: "Not signed in." }, { status: 401 });
  const b = await req.json().catch(() => ({})) as { account?: string; action?: string };
  const all = await listAccounts(admin.sb, admin.user.id);
  const row = all.find((a) => a.id === b.account);
  if (!row) return NextResponse.json({ ok: false, error: "That account isn't connected." }, { status: 404 });

  if (b.action === "pause" || b.action === "resume") {
    const { error } = await admin.sb.from("integrations").update({ comms_enabled: b.action === "resume", updated_at: new Date().toISOString() }).eq("id", row.id);
    return NextResponse.json({ ok: !error, error: error?.message });
  }
  if (b.action === "contacts") {
    const rule = contactsSwitchRule(all, row.id);
    if (!rule.ok) return NextResponse.json({ ok: false, error: rule.error }, { status: 409 });
    try {
      const r = await switchContactsAccount(admin.sb, admin.user.id, row.id);
      after(() => ensureSubscription(admin.sb, row.id, req.nextUrl.origin).catch(() => {}));
      return NextResponse.json({ ok: true, email: row.account_email, result: r?.message ?? null });
    } catch (e) {
      const msg = (e as Error).message;
      await admin.sb.from("integrations").update({ last_result: `Error: ${msg}`, updated_at: new Date().toISOString() }).eq("id", row.id).eq("contacts_sync", true);
      return NextResponse.json({ ok: false, error: msg }, { status: 500 });
    }
  }
  return NextResponse.json({ ok: false, error: "Unknown action." }, { status: 400 });
}
