"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Drawer } from "@/components/ui/Drawer";
import { FilePreview, fileKind } from "@/components/ui/FilePreview";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { saveRecord } from "@/lib/actions";
import { DeleteConfirm } from "@/components/ui/DeleteConfirm";
import { cascadeNote } from "@/lib/bulk";
import type { FileRow } from "@/lib/types";
import { fmtDate } from "@/lib/types";
import { term } from "@/lib/terms";

export const FILE_ROLES = ["Recording", "Raw Transcript", "Cleaned Transcript", "Summary", "Deliverable", "Supporting Document", "Client Upload", "Other"];
const roleIcon = (f: FileRow) => fileKind(f) === "audio" ? "mic" : fileKind(f) === "video" ? "video" : fileKind(f) === "image" ? "image" : "doc";
const roleCls = (r?: string | null) => r === "Recording" ? "rec" : r === "Cleaned Transcript" || r === "Summary" ? "sum" : "";

/** Clickable file chips; clicking opens an in-app preview with role/tag editing. */
export function AttachmentList({ files, empty = `No ${term("file").inSentencePlural} yet.` }: { files: FileRow[]; empty?: string }) {
  const [open, setOpen] = useState<FileRow | null>(null);
  if (!files.length) return <p className="note" style={{ margin: 0 }}>{empty}</p>;
  return (
    <>
      <div className="mtg-files">
        {files.map((f) => (
          <button key={f.id} type="button" className="mfile" onClick={() => setOpen(f)} title={`Preview ${f.name}`}>
            <span className={`fi ${roleCls(f.file_role)}`}><Icon name={roleIcon(f)} /></span>
            <span style={{ minWidth: 0, flex: 1 }}><span className="ell" style={{ display: "block", fontWeight: 600 }} title={f.name}>{f.name}</span><span className="note ell" style={{ display: "block" }} title={`${f.file_role ?? term("file").singular} · ${fmtDate(f.created_at)}`}>{f.file_role ?? term("file").singular} · {fmtDate(f.created_at)}{f.visibility === "Shared With Client" ? " · Shared" : ""}</span></span>
            <Icon name="eye" />
          </button>
        ))}
      </div>
      {open && <AttachmentDrawer file={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function AttachmentDrawer({ file, onClose }: { file: FileRow; onClose: () => void }) {
  const [role, setRole] = useState(file.file_role ?? "");
  const [tags, setTags] = useState(file.tags.join(", "));
  const [shared, setShared] = useState(file.visibility === "Shared With Client");
  const [confirm, setConfirm] = useState(false);
  const router = useRouter(); const toast = useToast();
  async function save() {
    const visibility = shared ? "Shared With Client" : file.visibility === "Shared With Client" ? "Internal" : file.visibility;
    const r = await saveRecord("files", file.id, { file_role: role || null, tags: tags.split(",").map((s) => s.trim()).filter(Boolean), visibility });
    if (!r.ok) return toast(r.error, true);
    toast("Saved"); router.refresh(); onClose();
  }
  return (
    <Drawer title={file.name} onClose={onClose} footer={<>
      <button className="btn ghost danger" style={{ marginRight: "auto" }} onClick={() => setConfirm(true)}>Delete</button>
      <button className="btn" onClick={onClose}>Close</button><button className="btn primary" onClick={save}>Save Changes</button></>}>
      <FilePreview file={file} />
      <div className="form-grid">
        <div className="field-row"><label className="fl" htmlFor="ar">{term("file").singular} Type</label><select id="ar" className="sel" value={role} onChange={(e) => setRole(e.target.value)}><option value="">— Choose —</option>{FILE_ROLES.map((r) => <option key={r}>{r}</option>)}</select></div>
        <div className="field-row"><label className="fl" htmlFor="at">Tags</label><input id="at" className="inp" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="Comma separated" /></div>
        <div className="field-row full"><label className="check" htmlFor="ash"><input id="ash" type="checkbox" className="selbox" checked={shared} onChange={(e) => setShared(e.target.checked)} />Shared With Client (Shows In Their Portal)</label></div>
      </div>
      {confirm && <DeleteConfirm table="files" id={file.id} name={file.name} note={cascadeNote("files", true) ?? undefined} onClose={() => setConfirm(false)}
        onDeleted={() => { setConfirm(false); toast("Deleted"); router.refresh(); onClose(); }} />}
    </Drawer>
  );
}
