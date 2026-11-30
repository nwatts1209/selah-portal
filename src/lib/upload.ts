"use client";
import { supabaseBrowser } from "@/lib/supabase/client";
import { saveRecord } from "@/lib/actions";

export type UploadMeta = { company_id: string | null; engagement_id?: string | null; meeting_id?: string | null; file_role?: string | null; folder_id?: string | null; tags?: string[]; visibility?: string; uploaded_by_name?: string };

/** Uploads files to the private company-files bucket and records them in the files table. Returns new file ids. */
export async function uploadFiles(list: FileList | File[], meta: UploadMeta, onProgress?: (msg: string) => void): Promise<{ ids: string[]; errors: string[] }> {
  const sb = supabaseBrowser();
  const ids: string[] = []; const errors: string[] = [];
  for (const file of Array.from(list)) {
    onProgress?.(`Uploading ${file.name}…`);
    const path = `${meta.company_id ?? "internal"}/${crypto.randomUUID()}-${file.name.replace(/[^\w.\- ]+/g, "_")}`;
    const { error } = await sb.storage.from("company-files").upload(path, file, { contentType: file.type || undefined });
    if (error) { errors.push(`${file.name}: ${error.message}`); continue; }
    const r = await saveRecord("files", null, {
      name: file.name, storage_path: path, mime_type: file.type || null, size_bytes: file.size,
      company_id: meta.company_id, engagement_id: meta.engagement_id ?? null, meeting_id: meta.meeting_id ?? null,
      file_role: meta.file_role ?? null, folder_id: meta.folder_id ?? null, tags: meta.tags ?? [], visibility: meta.visibility ?? "Internal",
      uploaded_by_name: meta.uploaded_by_name ?? null,
    });
    if (r.ok && r.id) ids.push(r.id); else if (!r.ok) errors.push(`${file.name}: ${r.error}`);
  }
  return { ids, errors };
}

/** Best guess at a transcript file's role from its type. */
export function guessRole(f: File): string {
  if (f.type.startsWith("audio/") || /\.(m4a|mp3|wav|ogg|aac|opus|webm)$/i.test(f.name)) return "Recording";
  if (/summary|clean|polish/i.test(f.name)) return "Cleaned Transcript";
  if (/\.(txt|vtt|srt|docx|md|pdf)$/i.test(f.name)) return "Raw Transcript";
  return "Supporting Document";
}
