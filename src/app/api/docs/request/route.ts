import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/microsoftAuth";
import { sendBox } from "@/lib/microsoft";
import { emailSigningLink, finishRequest, issueToken, unsealText, type RequestRow, type SignerRow } from "@/lib/esign";

export const maxDuration = 60;

/** Actions on a sent request: remind, cancel, finish (rebuild signed PDF), download. */
export async function POST(req: NextRequest) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ ok: false, error: "Not signed in." }, { status: 401 });
  const { id, action } = (await req.json().catch(() => ({}))) as { id?: string; action?: string };
  const { data: r } = await admin.sb.from("signature_requests").select("*").eq("id", id ?? "").maybeSingle<RequestRow>();
  if (!r) return NextResponse.json({ ok: false, error: "Request not found." }, { status: 404 });
  const log = (a: string, detail?: string, signer_id?: string) => admin.sb.from("signature_events").insert({ request_id: r.id, action: a, detail: detail ?? null, signer_id: signer_id ?? null });

  if (action === "download") {
    if (!r.signed_pdf_path) return NextResponse.json({ ok: false, error: "The signed PDF isn't ready yet." }, { status: 400 });
    const { data, error } = await admin.sb.storage.from("signed-documents").createSignedUrl(r.signed_pdf_path, 600, { download: `${r.code}.pdf` });
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, url: data.signedUrl });
  }
  if (action === "cancel") {
    if (r.status !== "Sent") return NextResponse.json({ ok: false, error: "Only open requests can be cancelled." }, { status: 400 });
    await admin.sb.from("signature_requests").update({ status: "Cancelled" }).eq("id", r.id);
    await log("Cancelled", "Cancelled by Selah. The signing link no longer works.");
    return NextResponse.json({ ok: true });
  }
  if (action === "finish") {
    const out = await finishRequest(admin.sb, r.id);
    return NextResponse.json(out, { status: out.ok ? 200 : 400 });
  }
  if (action === "remind") {
    if (r.status !== "Sent") return NextResponse.json({ ok: false, error: "This request isn't waiting on anyone." }, { status: 400 });
    const { data: next } = await admin.sb.from("signature_signers").select("*").eq("request_id", r.id).is("signed_at", null).order("sort").limit(1).maybeSingle<SignerRow>();
    if (!next?.email) return NextResponse.json({ ok: false, error: "No one left to remind." }, { status: 400 });
    const box = await sendBox(admin.sb, admin.user.id);
    if (!box.ok) return NextResponse.json({ ok: false, error: box.error }, { status: 400 });
    const token = unsealText(next.token_enc) ?? (await issueToken(admin.sb, next.id));
    try { await emailSigningLink(box.g, r, next, token, "reminder"); } catch (e) { return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 502 }); }
    await admin.sb.from("signature_requests").update({ last_reminder_at: new Date().toISOString() }).eq("id", r.id);
    await log("Reminder Sent", `To ${next.email}`, next.id);
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ ok: false, error: "Unknown action." }, { status: 400 });
}
