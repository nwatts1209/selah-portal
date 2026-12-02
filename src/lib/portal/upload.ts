"use client";
import { supabaseBrowser } from "@/lib/supabase/client";
import { addUploadedFile } from "./actions";

const MAX_BYTES = 50 * 1024 * 1024;
const safeName = (n: string) => n.replace(/[^\w.\- ]+/g, "_").replace(/\s+/g, " ").trim().slice(-120) || "file";

/**
 * Uploads files from the client portal. Storage only allows `<company id>/client/…`, then client_add_file
 * records each one (and ticks off the request, when there is one). Returns the new file ids.
 */
export async function uploadClientFiles(companyId: string, files: FileList | File[], opts: { requestId?: string | null; engagementId?: string | null } = {}) {
  const sb = supabaseBrowser();
  const ids: { id: string; name: string }[] = [];
  const errors: string[] = [];
  for (const file of Array.from(files)) {
    if (file.size > MAX_BYTES) { errors.push(`${file.name} is over 50 MB. Please send a smaller copy.`); continue; }
    const path = `${companyId}/client/${crypto.randomUUID()}-${safeName(file.name)}`;
    const { error } = await sb.storage.from("company-files").upload(path, file, { contentType: file.type || undefined, upsert: false });
    if (error) { errors.push(`${file.name} didn't upload. Please try again.`); continue; }
    const r = await addUploadedFile({ name: file.name, path, mime: file.type || null, size: file.size, requestId: opts.requestId ?? null, engagementId: opts.engagementId ?? null });
    if (r.ok && r.id) ids.push({ id: r.id, name: file.name }); else if (!r.ok) errors.push(r.error);
  }
  return { ids, errors };
}

/** Opens a file shared with this client (a short-lived private link). */
export async function openClientFile(path: string | null) {
  if (!path) return false;
  const win = window.open("", "_blank"); // opened first so phones don't block it as a pop-up
  const { data, error } = await supabaseBrowser().storage.from("company-files").createSignedUrl(path, 120);
  if (error || !data?.signedUrl) { win?.close(); return false; }
  if (win) { win.opener = null; win.location.href = data.signedUrl; } else window.location.href = data.signedUrl;
  return true;
}
