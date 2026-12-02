import "server-only";
import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { renderPdf } from "@/lib/pdf";
import { emailHtml, textToHtml } from "@/lib/emailHtml";
import { sendBox, sendMail, type Graph } from "@/lib/microsoft";
import { fileName } from "@/lib/docs/convert";
import { draftDepositOnSign } from "@/lib/depositOnSign";
import type { DocFull, DocLookups, OrgSettings } from "@/lib/docs/types";
import type { Snapshot } from "@/lib/esignTypes";

/* ---------- basics ---------- */
import { appUrl } from "@/lib/company";
export { appUrl };
export const sha256 = (v: string | Uint8Array) => crypto.createHash("sha256").update(v).digest("hex");
export const newToken = () => crypto.randomBytes(24).toString("base64url");
const key = () => crypto.createHash("sha256").update(`selah-esign:${process.env.SYNC_SECRET || process.env.MICROSOFT_CLIENT_SECRET || ""}`).digest();
export function sealText(s: string) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(s, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), body].map((b) => b.toString("base64")).join(".");
}
export function unsealText(s: string | null): string | null {
  if (!s) return null;
  try {
    const [iv, tag, body] = s.split(".").map((p) => Buffer.from(p, "base64"));
    const d = crypto.createDecipheriv("aes-256-gcm", key(), iv); d.setAuthTag(tag);
    return Buffer.concat([d.update(body), d.final()]).toString("utf8");
  } catch { return null; }
}
export const clientIp = (h: Headers) => (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || null;
const longDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" });

/** Only the lookup rows this document uses, so the frozen copy is small and private details of other clients never leave. */
export function snapshotOf(doc: DocFull, lookups: DocLookups, org: OrgSettings, sourceNumber: string | null): Snapshot {
  return {
    doc, org, sourceNumber,
    lookups: {
      companies: lookups.companies.filter((c) => c.id === doc.company_id),
      contacts: lookups.contacts.filter((c) => c.id === doc.contact_id),
      engagements: lookups.engagements.filter((e) => e.id === doc.engagement_id),
      locations: lookups.locations.filter((l) => l.company_id === doc.company_id),
      services: [], terms: [], units: [], methods: [],
    },
  };
}

export type RequestRow = {
  id: string; code: string; document_id: string | null; kind: "sign" | "email"; status: string; subject: string; message: string | null;
  to_emails: string[]; cc_emails: string[]; selah_mode: "first" | "after" | "none"; require_code: boolean; reminder_days: number | null;
  expires_at: string | null; snapshot: Snapshot; snapshot_sha256: string; print_key: string; signed_pdf_path: string | null;
  signed_pdf_sha256: string | null; last_reminder_at: string | null; completed_at: string | null; created_at: string;
};
export type SignerRow = {
  id: string; request_id: string; sort: number; party: "client" | "selah"; name: string; title: string | null; email: string | null;
  token_enc: string | null; status: string; sent_at: string | null; signed_at: string | null;
};

export async function pdfFor(r: Pick<RequestRow, "id" | "print_key">, withCertificate: boolean) {
  return renderPdf(`${appUrl()}/print/${r.id}?k=${r.print_key}${withCertificate ? "&cert=1" : ""}`);
}
export const pdfName = (r: Pick<RequestRow, "snapshot">, signed = false) => {
  const co = r.snapshot.lookups.companies[0];
  return `${fileName(co?.name ?? "", r.snapshot.doc)}${signed ? " (Signed)" : ""}.pdf`;
};
const docLabel = (s: Snapshot) => [s.doc.number, s.doc.title].filter(Boolean).join(" · ");

/* ---------- emails ---------- */
/** The signing link email: first request, a reminder, or "your turn" for the second signer. */
export async function emailSigningLink(g: Graph, r: RequestRow, s: SignerRow, token: string, mode: "request" | "reminder" | "turn", pdf?: Uint8Array) {
  const url = `${appUrl()}/sign/${token}`;
  const first = s.name.split(/\s+/)[0] || s.name;
  const exp = r.expires_at ? ` This private link expires ${longDate(r.expires_at)}.` : "";
  const body = mode === "request" ? textToHtml(r.message || `Hi ${first},\n\nPlease review and sign the document below.`)
    : mode === "reminder" ? textToHtml(`Hi ${first},\n\nA friendly reminder that this document is waiting for your signature. It only takes a couple of minutes.`)
    : textToHtml(`Hi ${first},\n\nThe signer before you has signed. It's your turn to sign this document.`);
  await sendMail(g, {
    to: [{ name: s.name, email: s.email! }],
    subject: mode === "reminder" ? `Reminder: ${r.subject}` : mode === "turn" ? `Your turn to sign: ${docLabel(r.snapshot)}` : r.subject,
    html: emailHtml({
      appUrl: appUrl(), heading: mode === "request" ? r.subject : undefined, body,
      card: `<b>${docLabel(r.snapshot)}</b>${r.selah_mode === "first" && s.party === "client" ? "<br>Already signed by Selah Consulting" : ""}${pdf ? " · PDF attached" : ""}`,
      button: { label: "Review & Sign", url },
      fine: `This link is private to you.${exp}${r.require_code ? " For your security, we'll email you a one-time code before you sign." : ""} Questions? Just reply to this email.`,
    }),
    attachments: pdf ? [{ name: pdfName(r), contentType: "application/pdf", bytes: pdf }] : [],
  });
}

/** One-time 6-digit code for the signer (valid 10 minutes). */
export async function emailCode(sb: SupabaseClient, g: Graph, s: SignerRow) {
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  const { error } = await sb.from("signature_signers").update({ code_hash: sha256(code + s.id), code_expires_at: new Date(Date.now() + 10 * 60_000).toISOString(), code_attempts: 0, code_sent_at: new Date().toISOString() }).eq("id", s.id);
  if (error) throw new Error(error.message);
  await sendMail(g, {
    to: [{ name: s.name, email: s.email! }],
    subject: `Your signing code: ${code}`,
    html: emailHtml({ appUrl: appUrl(), heading: "Your one-time signing code", body: `<p style="margin:0 0 10px">Enter this code on the signing page to confirm it's you:</p><div style="font-family:Consolas,Menlo,monospace;font-size:32px;letter-spacing:8px;font-weight:bold;color:#111A2E;margin:0 0 14px">${code}</div>`, fine: "The code expires in 10 minutes. If you didn't ask for it, you can ignore this email." }),
  });
  await sb.from("signature_events").insert({ request_id: s.request_id, signer_id: s.id, action: "Code Sent", detail: `To ${s.email}` });
}

/* ---------- lifecycle ---------- */
const SIGNED_STATUS: Record<string, string> = { proposal: "Accepted", change_order: "Approved", contract: "Signed", document: "Signed" };
export const SENT_STATUS: Record<string, string> = { change_order: "Pending Approval" };

/** Give a signer a fresh link (stored hashed + encrypted) and mark them Sent. Returns the raw token for the email. */
export async function issueToken(sb: SupabaseClient, signerId: string) {
  const token = newToken();
  const { error } = await sb.from("signature_signers").update({ token_hash: sha256(token), token_enc: sealText(token), status: "Sent", sent_at: new Date().toISOString() }).eq("id", signerId);
  if (error) throw new Error(error.message);
  return token;
}

/** Signers whose turn it is now: the unsigned ones with the lowest sort number (several when signing all at once). */
export async function currentTurn(sb: SupabaseClient, requestId: string): Promise<SignerRow[]> {
  const { data } = await sb.from("signature_signers").select("*").eq("request_id", requestId).is("signed_at", null).order("sort");
  const rows = (data ?? []) as SignerRow[];
  return rows.length ? rows.filter((x) => x.sort === rows[0].sort) : [];
}

/** After someone signs: email everyone whose turn has just started (they're still "Waiting", so they haven't had a link yet). */
export async function advance(sb: SupabaseClient, r: RequestRow) {
  const next = (await currentTurn(sb, r.id)).filter((x) => x.status === "Waiting" && x.email);
  if (!next.length) return;
  const box = await sendBox(sb);
  for (const x of next) {
    if (!box.ok) { await sb.from("signature_events").insert({ request_id: r.id, signer_id: x.id, action: "Next Signer Not Emailed", detail: box.error }); continue; }
    const t = await issueToken(sb, x.id);
    await emailSigningLink(box.g, r, x, t, "turn");
    await sb.from("signature_events").insert({ request_id: r.id, signer_id: x.id, action: "Sent", detail: `Their turn · to ${x.email}` });
  }
}

/** After everyone signs: signed PDF + certificate → storage, fingerprint, document marked signed, copies emailed to everyone. Safe to run again. */
export async function finishRequest(sb: SupabaseClient, requestId: string): Promise<{ ok: boolean; error?: string }> {
  const { data: r } = await sb.from("signature_requests").select("*").eq("id", requestId).single<RequestRow>();
  if (!r) return { ok: false, error: "Signature request not found." };
  if (r.status !== "Completed") return { ok: false, error: "Not everyone has signed yet." };
  const { data: signers } = await sb.from("signature_signers").select("*").eq("request_id", r.id).order("sort");
  let pdf: Uint8Array;
  try { pdf = await pdfFor(r, true); } catch (e) { return { ok: false, error: `Couldn't make the signed PDF: ${(e as Error).message}` }; }
  const hash = sha256(pdf);
  const path = `${r.code}.pdf`;
  const up = await sb.storage.from("signed-documents").upload(path, pdf, { contentType: "application/pdf", upsert: true });
  if (up.error) return { ok: false, error: up.error.message };
  await sb.from("signature_requests").update({ signed_pdf_path: path, signed_pdf_sha256: hash }).eq("id", r.id);
  if (r.document_id) {
    const doc = r.snapshot.doc;
    const c = (signers ?? []).find((s) => s.party === "client"), me = (signers ?? []).find((s) => s.party === "selah");
    const { data: cur } = await sb.from("documents").select("extras").eq("id", r.document_id).maybeSingle();
    const extras = { ...(cur?.extras ?? {}), signatures: { ...(cur?.extras?.signatures ?? {}), client_name: c?.name, client_title: c?.title ?? undefined, selah_name: me?.name, selah_title: me?.title ?? undefined, signed_on: (r.completed_at ?? new Date().toISOString()).slice(0, 10) } };
    await sb.from("documents").update({ status: SIGNED_STATUS[doc.doc_type] ?? "Signed", extras }).eq("id", r.document_id);
    // Start Engagement asked for a deposit invoice after signing: draft it now (never sent automatically).
    if (doc.doc_type === "proposal" && extras.deposit_on_sign) {
      const dep = await draftDepositOnSign(sb, r.document_id);
      if (dep.id) await sb.from("signature_events").insert({ request_id: r.id, action: "Deposit Invoice Drafted", detail: "Draft created; not sent" });
      else if (!dep.ok) await sb.from("signature_events").insert({ request_id: r.id, action: "Deposit Invoice Not Drafted", detail: dep.error ?? "" });
    }
  }
  const box = await sendBox(sb);
  if (box.ok) {
    const to = (signers ?? []).filter((s) => s.email).map((s) => ({ name: s.name, email: s.email as string }));
    await sendMail(box.g, {
      to, subject: `Signed: ${docLabel(r.snapshot)}`,
      html: emailHtml({ appUrl: appUrl(), heading: "Everyone has signed", body: textToHtml(`The document below is fully signed. Your signed copy is attached, with a Certificate of Completion on the last page.`),
        card: `<b>${docLabel(r.snapshot)}</b><br>Envelope ${r.code}`, fine: `To confirm this PDF hasn't been changed, upload it at ${appUrl()}/verify.` }),
      attachments: [{ name: pdfName(r, true), contentType: "application/pdf", bytes: pdf }],
    });
    await sb.from("signature_events").insert({ request_id: r.id, action: "Signed Copy Emailed", detail: to.map((x) => x.email).join(", ") });
  } else {
    await sb.from("signature_events").insert({ request_id: r.id, action: "Signed Copy Not Emailed", detail: box.error });
  }
  return { ok: true };
}

/** Background: expire old links and send reminders (called by the 10-minute timer). */
export async function processReminders(sb: SupabaseClient) {
  const now = Date.now();
  const { data: open } = await sb.from("signature_requests").select("*").eq("kind", "sign").eq("status", "Sent");
  let reminded = 0;
  for (const r of (open ?? []) as RequestRow[]) {
    if (r.expires_at && Date.parse(r.expires_at) < now) {
      await sb.from("signature_requests").update({ status: "Expired" }).eq("id", r.id);
      await sb.from("signature_events").insert({ request_id: r.id, action: "Expired", detail: "Signing link expired" });
      continue;
    }
    if (!r.reminder_days) continue;
    let sentAny = false;
    for (const next of await currentTurn(sb, r.id)) {
      if (!next.email || !next.sent_at) continue;
      const since = Math.max(Date.parse(next.sent_at), r.last_reminder_at ? Date.parse(r.last_reminder_at) : 0);
      if (now - since < r.reminder_days * 86_400_000) continue;
      const token = unsealText(next.token_enc);
      if (!token) continue;
      const box = await sendBox(sb);
      if (!box.ok) return { reminded, error: box.error };
      await emailSigningLink(box.g, r, next, token, "reminder");
      await sb.from("signature_events").insert({ request_id: r.id, signer_id: next.id, action: "Reminder Sent", detail: `To ${next.email}` });
      sentAny = true;
    }
    if (!sentAny) continue;
    await sb.from("signature_requests").update({ last_reminder_at: new Date().toISOString() }).eq("id", r.id);
    reminded++;
  }
  return { reminded };
}
