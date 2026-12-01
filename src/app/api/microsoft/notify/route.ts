import { NextResponse, after, type NextRequest } from "next/server";
import { runSync } from "@/lib/microsoft";
import { hasSyncSecret, systemClient } from "@/lib/microsoftAuth";

export const maxDuration = 60;

/** Microsoft calls this the moment a contact changes in Outlook. */
export async function POST(req: NextRequest) {
  // Subscription set-up handshake: echo the token back as plain text.
  const token = req.nextUrl.searchParams.get("validationToken");
  if (token) return new NextResponse(token, { status: 200, headers: { "Content-Type": "text/plain" } });
  const body = await req.json().catch(() => ({ value: [] }));
  const genuine = (body.value ?? []).some((n: { clientState?: string }) => hasSyncSecret(n.clientState));
  if (genuine) {
    after(async () => {
      const sb = await systemClient(); if (!sb) return;
      const { data: rows } = await sb.from("integrations").select("user_id").eq("provider", "microsoft").eq("contacts_sync", true);
      for (const r of rows ?? []) await runSync(sb, r.user_id).catch(() => {});
    });
  }
  return new NextResponse(null, { status: 202 });
}
