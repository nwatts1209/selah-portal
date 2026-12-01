import { NextResponse, type NextRequest } from "next/server";
import { ensureSubscription, runSync } from "@/lib/microsoft";
import { hasSyncSecret, systemClient } from "@/lib/microsoftAuth";
import { processReminders } from "@/lib/esign";

export const maxDuration = 60;
/** Public address of the portal; Microsoft sends contact-change notifications here. */
const ORIGIN = process.env.APP_URL || "https://selah-portal.vercel.app";

/** Background contact sync for every user's contacts account (other connected accounts are only read live for Recent Communications). Called by the database every 10 minutes and when a contact is saved. */
export async function POST(req: NextRequest) {
  if (!hasSyncSecret(req.headers.get("x-sync-secret"))) return NextResponse.json({ ok: false }, { status: 401 });
  const sb = await systemClient();
  if (!sb) return NextResponse.json({ ok: false, error: "Background sync user is not set up." }, { status: 500 });
  const { data: rows } = await sb.from("integrations").select("id, user_id").eq("provider", "microsoft").eq("contacts_sync", true);
  const out: { ok: boolean; message?: string; error?: string }[] = [];
  for (const r of rows ?? []) {
    try {
      const res = await runSync(sb, r.user_id);
      await ensureSubscription(sb, r.id, ORIGIN).catch(() => {});
      out.push({ ok: true, message: res.message });
    } catch (e) {
      const msg = (e as Error).message;
      await sb.from("integrations").update({ last_result: `Error: ${msg}`, updated_at: new Date().toISOString() }).eq("id", r.id);
      out.push({ ok: false, error: msg });
    }
  }
  const reminders = await processReminders(sb).catch((e) => ({ error: (e as Error).message })); // e-signature reminders + expiry
  return NextResponse.json({ ok: true, mailboxes: out.length, results: out, reminders });
}
