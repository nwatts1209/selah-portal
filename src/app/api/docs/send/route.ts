import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/microsoftAuth";
import { sendBox, sendMail } from "@/lib/microsoft";
import { getDocFull, getDocLookups, getDocRows, getOrgSettings } from "@/lib/docs/data";
import { appUrl, clientIp, emailSigningLink, issueToken, pdfFor, pdfName, SENT_STATUS, sha256, snapshotOf, type RequestRow, type SignerRow } from "@/lib/esign";
import { emailHtml, textToHtml } from "@/lib/emailHtml";

export const maxDuration = 60;
type Person = { name?: string; email: string };
type Signer = { name: string; title?: string; email: string };
type Body = {
  docId: string; kind: "sign" | "email"; to: Person[]; cc?: Person[]; subject: string; message: string;
  signer?: Signer; signers?: Signer[]; order?: "sequential" | "parallel";
  selahMode?: "first" | "after"; requireCode?: boolean; reminderDays?: number | null; expiresDays?: number;
};
const okEmail = (e?: string) => !!e && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());
const fail = (error: string, status = 400, extra: Record<string, unknown> = {}) => NextResponse.json({ ok: false, error, ...extra }, { status });

/** Email a document (PDF attached) or send it for e-signature, from the admin's Microsoft 365 mailbox. */
export async function POST(req: NextRequest) {
  const admin = await requireAdmin();
  if (!admin) return fail("Not signed in.", 401);
  const b = (await req.json().catch(() => null)) as Body | null;
  if (!b?.docId || !b.subject?.trim()) return fail("Add a subject.");
  const doc = await getDocFull(b.docId);
  if (!doc?.id) return fail("Save the document first.");
  const sign = b.kind === "sign";
  const to = (b.to ?? []).filter((p) => okEmail(p.email)), cc = (b.cc ?? []).filter((p) => okEmail(p.email));
  if (!sign && !to.length) return fail("Add at least one email address.");
  const clients = (b.signers ?? (b.signer ? [b.signer] : [])).map((x) => ({ name: (x.name ?? "").trim(), title: x.title?.trim() || null, email: (x.email ?? "").trim() })).filter((x) => x.name || x.email);
  if (sign && !clients.length) return fail("Add at least one signer.");
  const badSigner = clients.find((x) => !x.name || !okEmail(x.email));
  if (sign && badSigner) return fail(`Add a name and a valid email for every signer${badSigner.name ? ` (check ${badSigner.name})` : ""}.`);
  if (sign && new Set(clients.map((x) => x.email.toLowerCase())).size !== clients.length) return fail("Each signer needs their own email address.");
  if (sign && clients.length > 10) return fail("Up to 10 signers per document.");
  const parallel = b.order === "parallel";
  const box = await sendBox(admin.sb, admin.user.id);
  if (!box.ok) return fail(box.error, 400, { needsReconnect: box.needsReconnect });
  const mode = sign ? (b.selahMode === "after" ? "after" : "first") : "none";
  const { data: saved } = await admin.sb.from("user_signatures").select("*").eq("user_id", admin.user.id).maybeSingle();
  if (sign && mode === "first" && !saved) return fail("Adopt your signature first.");

  const [lookups, org, rows] = await Promise.all([getDocLookups(), getOrgSettings(), getDocRows()]);
  const sourceNumber = doc.source_doc_id ? rows.find((r) => r.id === doc.source_doc_id)?.number ?? null : null;
  const snapshot = snapshotOf(doc, lookups, org, sourceNumber);
  const expires = sign ? new Date(Date.now() + Math.min(Math.max(Number(b.expiresDays) || 14, 1), 90) * 86_400_000).toISOString() : null;
  const { data: r, error } = await admin.sb.from("signature_requests").insert({
    document_id: doc.id, kind: b.kind, subject: b.subject.trim(), message: b.message ?? "", selah_mode: mode,
    to_emails: sign ? clients.map((x) => x.email) : to.map((p) => p.email.trim()), cc_emails: cc.map((p) => p.email.trim()),
    require_code: sign ? b.requireCode !== false : false, reminder_days: sign && b.reminderDays ? Math.min(Math.max(Number(b.reminderDays), 1), 30) : null,
    expires_at: expires, snapshot, snapshot_sha256: sha256(JSON.stringify(snapshot)), created_by: admin.user.id,
  }).select("*").single<RequestRow>();
  if (error || !r) return fail(error?.message ?? "Couldn't create the request.", 500);
  const ip = clientIp(req.headers), ua = req.headers.get("user-agent")?.slice(0, 300) ?? null;
  const log = (action: string, detail?: string | null, signer_id?: string) => admin.sb.from("signature_events").insert({ request_id: r.id, signer_id: signer_id ?? null, action, detail: detail ?? null, ip, user_agent: ua });
  const cancel = async (msg: string) => { await admin.sb.from("signature_requests").update({ status: "Cancelled" }).eq("id", r.id); await log("Send Failed", msg); return fail(msg, 502); };

  try {
    if (sign) {
      const me = { party: "selah", name: saved?.name || org.signer_name || "Selah Consulting", title: saved?.title ?? org.signer_title, email: box.email };
      const now = new Date().toISOString();
      // Sort numbers decide who signs when: signers sharing a number sign at the same time.
      const base = mode === "first" ? 1 : 0;
      const clientRows = clients.map((c, i) => ({ party: "client", ...c, request_id: r.id, sort: parallel ? base : base + i, status: "Waiting" }));
      const lastSort = Math.max(...clientRows.map((x) => x.sort));
      const rowsIn = mode === "first"
        ? [{ ...me, request_id: r.id, sort: 0, status: "Signed", sent_at: now, viewed_at: now, verified_at: now, verified_by: "Signed in to Selah Portal", consent_at: now, signed_at: now,
            sig_type: saved!.sig_type, sig_font: saved!.sig_font, sig_text: saved!.sig_type === "typed" ? saved!.name : null, sig_image: saved!.sig_image, ip, user_agent: ua }, ...clientRows]
        : [...clientRows, { ...me, request_id: r.id, sort: lastSort + 1, status: "Waiting" }];
      // defaultToNull: false → columns a row leaves out get their database default instead of null.
      const { data: signers, error: se } = await admin.sb.from("signature_signers").insert(rowsIn, { defaultToNull: false }).select("*");
      if (se || !signers) return cancel(se?.message ?? "Couldn't add the signers.");
      await log("Created", `${doc.number} · ${clients.length} client ${clients.length === 1 ? "signer" : "signers"}${clients.length > 1 ? (parallel ? ", all at once" : ", in order") : ""} · ${mode === "first" ? "Selah signs first" : "Selah signs last"}`);
      const selah = signers.find((x) => x.party === "selah")!;
      if (mode === "first") await log("Signed", `${me.name} · ${saved!.sig_type === "typed" ? `Typed signature (${saved!.sig_font})` : "Drawn signature"} · Signed in to Selah Portal`, selah.id);
      let pdf: Uint8Array | undefined;
      try { pdf = await pdfFor(r, false); } catch (e) { await log("PDF Not Attached", (e as Error).message); }
      // Email everyone whose turn it is now (the first signer, or every client signer when signing all at once).
      const firstSort = Math.min(...signers.filter((x) => !x.signed_at).map((x) => x.sort));
      for (const x of signers.filter((y) => !y.signed_at && y.sort === firstSort) as SignerRow[]) {
        const token = await issueToken(admin.sb, x.id);
        await emailSigningLink(box.g, r, x, token, "request", pdf);
        await log("Sent", `To ${x.email} from ${box.email ?? "your mailbox"}`, x.id);
      }
    } else {
      let pdf: Uint8Array;
      try { pdf = await pdfFor(r, false); } catch (e) { return cancel(`Couldn't make the PDF: ${(e as Error).message}`); }
      await sendMail(box.g, {
        to: to.map((p) => ({ name: p.name, email: p.email.trim() })), cc: cc.map((p) => ({ name: p.name, email: p.email.trim() })), subject: b.subject.trim(),
        html: emailHtml({ appUrl: appUrl(), body: textToHtml(b.message || ""), card: `<b>${[doc.number, doc.title].filter(Boolean).join(" · ")}</b> · PDF attached`, fine: "Questions? Just reply to this email." }),
        attachments: [{ name: pdfName(r), contentType: "application/pdf", bytes: pdf }],
      });
      await admin.sb.from("signature_requests").update({ status: "Completed", completed_at: new Date().toISOString() }).eq("id", r.id);
      await log("Emailed", `To ${[...to, ...cc].map((p) => p.email).join(", ")} · PDF attached`);
    }
  } catch (e) {
    return cancel((e as Error).message || "Outlook didn't send the email.");
  }
  const nextStatus = SENT_STATUS[doc.doc_type] ?? "Sent";
  if (sign || doc.status === "Draft") await admin.sb.from("documents").update({ status: nextStatus, sent_at: doc.sent_at ?? new Date().toISOString() }).eq("id", doc.id);
  return NextResponse.json({ ok: true, id: r.id });
}
