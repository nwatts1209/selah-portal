import { NextResponse, type NextRequest } from "next/server";
import { adminMailbox, getAttachment, outlookError } from "@/lib/outlookMail";
import { canShowInline, contentDisposition } from "@/lib/comms";

export const maxDuration = 60;

/** GET ?msg=&att=&account=[&download=1] → the attachment's bytes. Only PDFs and pictures open inline; everything else downloads. */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const msg = p.get("msg"), att = p.get("att");
  if (!msg || !att) return NextResponse.json({ ok: false, error: "Missing attachment id." }, { status: 400 });
  const m = await adminMailbox(p.get("account"));
  if (!m.ok) return m.res;
  try {
    const f = await getAttachment(m.g, msg, att);
    const inline = p.get("download") !== "1" && canShowInline(f.contentType);
    const headers: Record<string, string> = {
      "Content-Type": f.contentType, "Content-Length": String(f.bytes.byteLength),
      "Content-Disposition": contentDisposition(inline ? "inline" : "attachment", f.name),
      "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store",
    };
    // Pictures and downloads can't run anything. (PDFs skip this so the browser's PDF viewer still works.)
    if (f.contentType !== "application/pdf") headers["Content-Security-Policy"] = "sandbox; default-src 'none'; img-src 'self'";
    return new NextResponse(f.bytes, { headers });
  } catch (e) { return outlookError(e, "this attachment"); }
}
