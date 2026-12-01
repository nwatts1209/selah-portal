import "server-only";
import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { openMailbox, type Graph } from "@/lib/microsoft";
import { requireAdmin } from "@/lib/microsoftAuth";
import { MAX_ATTACHMENT_BYTES, messageToItem, safeFileName, sizeText, type CommItem, type GMessage, type Mailboxes } from "@/lib/comms";

/**
 * Signed-in admin + one of their connected mailboxes (by account id; the contacts account when none is given) with email
 * permission, or a ready-made error response. mailboxes = every connected address, so mail between your own accounts reads as Sent.
 */
export async function adminMailbox(accountId?: string | null): Promise<{ ok: true; admin: NonNullable<Awaited<ReturnType<typeof requireAdmin>>>; g: Graph; mailbox: string | null; mailboxes: string[]; accountId: string } | { ok: false; res: NextResponse }> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, res: NextResponse.json({ ok: false, error: "Not signed in." }, { status: 401 }) };
  try {
    const mb = await openMailbox(admin.sb, admin.user.id, accountId || null);
    if (mb.state === "not-connected") return { ok: false, res: NextResponse.json({ ok: false, error: accountId ? "That email account isn't connected anymore." : "Outlook isn't connected. Connect it in Settings." }, { status: 400 }) };
    if (mb.state === "no-permission") return { ok: false, res: NextResponse.json({ ok: false, error: `Allow the portal to read ${mb.mailbox ?? "this account"}'s email and calendar first (Reconnect).`, needsReconnect: true, accountId: mb.accountId }, { status: 403 }) };
    return { ok: true, admin, g: mb.g, mailbox: mb.mailbox, mailboxes: mb.mailboxes, accountId: mb.accountId };
  } catch (e) {
    return { ok: false, res: NextResponse.json({ ok: false, error: (e as Error).message }, { status: 502 }) };
  }
}

/** Plain-language error for a failed Outlook call. */
export function outlookError(e: unknown, what = "this email") {
  const s = (e as { status?: number })?.status;
  const error = s === 404 ? `Couldn't find ${what} in Outlook. It may have been deleted or moved.`
    : s === 403 ? "The portal isn't allowed to read this yet. Reconnect Outlook in Settings."
    : (e as Error)?.message || "Outlook didn't answer. Try again in a minute.";
  return NextResponse.json({ ok: false, error }, { status: s && s >= 400 && s < 600 ? s : 502 });
}

export const enc = encodeURIComponent;

export type FullMessage = CommItem & { bodyHtml: string; bodyType: "html" | "text"; attachments: AttachmentInfo[] };
export type AttachmentInfo = { id: string; name: string; contentType: string | null; size: number; sizeText: string; kind: "file" | "item" | "reference" };

type GAttachment = { id: string; name?: string; contentType?: string | null; size?: number; isInline?: boolean; "@odata.type"?: string };
const kindOf = (t?: string): AttachmentInfo["kind"] => (t?.includes("itemAttachment") ? "item" : t?.includes("referenceAttachment") ? "reference" : "file");

export async function getMessage(g: Graph, id: string, mailbox: Mailboxes): Promise<FullMessage> {
  const m = await g.req<GMessage & { body?: { contentType?: string; content?: string } }>("GET", `/me/messages/${enc(id)}?$select=id,subject,bodyPreview,from,toRecipients,ccRecipients,receivedDateTime,sentDateTime,hasAttachments,webLink,isDraft,internetMessageId,body`);
  const item = messageToItem(m, mailbox);
  let attachments: AttachmentInfo[] = [];
  if (m.hasAttachments) {
    const a = await g.req<{ value: GAttachment[] }>("GET", `/me/messages/${enc(id)}/attachments?$select=id,name,contentType,size,isInline`).catch(() => ({ value: [] as GAttachment[] }));
    attachments = (a.value ?? []).filter((x) => !x.isInline).map((x) => ({
      id: x.id, name: x.name || "Attachment", contentType: x.contentType ?? null, size: Number(x.size ?? 0), sizeText: sizeText(x.size), kind: kindOf(x["@odata.type"]),
    }));
  }
  return { ...item, hasAttachments: attachments.length > 0, bodyHtml: m.body?.content ?? "", bodyType: m.body?.contentType === "text" ? "text" : "html", attachments };
}

/** Attachment bytes, refusing links-to-cloud-files and anything over the size limit. */
export async function getAttachment(g: Graph, msg: string, att: string): Promise<{ name: string; contentType: string; bytes: ArrayBuffer }> {
  const meta = await g.req<GAttachment>("GET", `/me/messages/${enc(msg)}/attachments/${enc(att)}?$select=id,name,contentType,size`);
  const kind = kindOf(meta["@odata.type"]);
  if (kind === "reference") throw Object.assign(new Error("This attachment is a link to a cloud file. Open it in Outlook."), { status: 422 });
  if (Number(meta.size ?? 0) > MAX_ATTACHMENT_BYTES) throw Object.assign(new Error(`This attachment is ${sizeText(meta.size)}. The limit here is 25 MB; open it in Outlook instead.`), { status: 413 });
  const bytes = await g.bytes(`/me/messages/${enc(msg)}/attachments/${enc(att)}/$value`);
  if (bytes.byteLength > MAX_ATTACHMENT_BYTES) throw Object.assign(new Error("This attachment is over the 25 MB limit. Open it in Outlook instead."), { status: 413 });
  const name = kind === "item" && !/\.eml$/i.test(meta.name ?? "") ? `${meta.name || "Attached Email"}.eml` : meta.name || "Attachment";
  return { name, contentType: kind === "item" ? "message/rfc822" : meta.contentType || "application/octet-stream", bytes };
}

/** Saves bytes into the company-files bucket and the files table (same path convention as lib/upload.ts). */
export async function saveToFiles(sb: SupabaseClient, f: { name: string; contentType: string; bytes: ArrayBuffer }, meta: {
  companyId: string | null; folderId: string | null; engagementId?: string | null; uploadedBy: string; uploadedByName: string | null; tags?: string[]; visibility?: string;
}): Promise<string> {
  const path = `${meta.companyId ?? "internal"}/${crypto.randomUUID()}-${safeFileName(f.name)}`;
  const { error } = await sb.storage.from("company-files").upload(path, f.bytes, { contentType: f.contentType });
  if (error) throw new Error(`${f.name}: ${error.message}`);
  const { data, error: e2 } = await sb.from("files").insert({
    name: f.name, storage_path: path, mime_type: f.contentType, size_bytes: f.bytes.byteLength, company_id: meta.companyId, folder_id: meta.folderId,
    engagement_id: meta.engagementId ?? null, file_role: meta.engagementId ? "Supporting Document" : null, tags: meta.tags ?? ["From Email"],
    visibility: meta.visibility ?? "Internal", uploaded_by: meta.uploadedBy, uploaded_by_name: meta.uploadedByName,
  }).select("id").single();
  if (e2) { await sb.storage.from("company-files").remove([path]); throw new Error(`${f.name}: ${e2.message}`); }
  return data.id as string;
}
