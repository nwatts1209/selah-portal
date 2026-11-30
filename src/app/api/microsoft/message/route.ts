import { NextResponse, type NextRequest } from "next/server";
import { adminMailbox, getMessage, outlookError } from "@/lib/outlookMail";

/** GET ?id= → one email with its full body (HTML, shown in a sandboxed frame) and its attachment list. */
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ ok: false, error: "Missing email id." }, { status: 400 });
  const m = await adminMailbox();
  if (!m.ok) return m.res;
  try {
    return NextResponse.json({ ok: true, message: await getMessage(m.g, id, m.mailbox) });
  } catch (e) { return outlookError(e); }
}
