import { NextResponse, type NextRequest } from "next/server";
import { adminMailbox, getAttachment, outlookError, saveToFiles } from "@/lib/outlookMail";

export const maxDuration = 60;

/** POST {msg, att, account, companyId, folderId | newFolderName, engagementId?} → saves an email attachment into that company's Files. */
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => ({})) as { msg?: string; att?: string; account?: string | null; companyId?: string; folderId?: string | null; newFolderName?: string; engagementId?: string | null };
  if (!b.msg || !b.att || !b.companyId) return NextResponse.json({ ok: false, error: "Missing attachment or company." }, { status: 400 });
  const m = await adminMailbox(b.account);
  if (!m.ok) return m.res;
  const sb = m.admin.sb;
  const { data: company } = await sb.from("companies").select("id").eq("id", b.companyId).maybeSingle();
  if (!company) return NextResponse.json({ ok: false, error: "That company wasn't found." }, { status: 404 });

  let folder: { id: string; name: string; default_tags: string[]; default_visibility: string } | null = null;
  const newName = b.newFolderName?.trim();
  if (newName) {
    const { data, error } = await sb.from("folders").insert({ name: newName.slice(0, 120), company_id: b.companyId }).select("id, name, default_tags, default_visibility").single();
    if (error) return NextResponse.json({ ok: false, error: `Couldn't create the folder: ${error.message}` }, { status: 400 });
    folder = data;
  } else if (b.folderId) {
    const { data } = await sb.from("folders").select("id, name, company_id, default_tags, default_visibility").eq("id", b.folderId).maybeSingle();
    if (!data || (data.company_id && data.company_id !== b.companyId)) return NextResponse.json({ ok: false, error: "That folder wasn't found." }, { status: 404 });
    folder = data;
  }
  let engagementId: string | null = null;
  if (b.engagementId) {
    const { data } = await sb.from("engagements").select("id").eq("id", b.engagementId).eq("company_id", b.companyId).maybeSingle();
    engagementId = data?.id ?? null;
  }
  try {
    const f = await getAttachment(m.g, b.msg, b.att);
    const id = await saveToFiles(sb, f, {
      companyId: b.companyId, folderId: folder?.id ?? null, engagementId, uploadedBy: m.admin.user.id,
      uploadedByName: m.admin.profile?.full_name || m.admin.profile?.email || null,
      tags: Array.from(new Set([...(folder?.default_tags ?? []), "From Email"])), visibility: folder?.default_visibility ?? "Internal",
    });
    return NextResponse.json({ ok: true, fileId: id, folderId: folder?.id ?? null, folderName: folder?.name ?? "Files" });
  } catch (e) {
    if ((e as { status?: number }).status) return outlookError(e, "this attachment");
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
