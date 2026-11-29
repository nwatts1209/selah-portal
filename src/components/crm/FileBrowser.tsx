"use client";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { DataTable } from "@/components/ui/DataTable";
import { Drawer } from "@/components/ui/Drawer";
import { RecordForm } from "@/components/ui/RecordForm";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { useLayoutStore } from "@/lib/useLayout";
import { supabaseBrowser } from "@/lib/supabase/client";
import { saveRecord, deleteRecord, signedFileUrl } from "@/lib/actions";
import { FORMS, VISIBILITY } from "@/lib/forms";
import type { FileRow, Folder, PickLists, CompanyLite } from "@/lib/types";
import { fmtDate } from "@/lib/types";

const EXT_COLOR: Record<string, string> = { PDF: "var(--sl-red)", PNG: "var(--sl-blue)", JPG: "var(--sl-blue)", JPEG: "var(--sl-blue)", XLSX: "var(--sl-lime)", CSV: "var(--sl-lime)", DOCX: "var(--sl-blue-soft)" };
const ext = (n: string) => (n.split(".").pop() || "").toUpperCase().slice(0, 4);
const size = (b: number | null) => b == null ? "—" : b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`;
const visPill = (v: string) => v === "Internal" ? "p-mute" : v === "Locked Until Paid" ? "p-att" : "p-info";

export function FileBrowser({ folders, files, pickLists, companies, companyId, userName }: {
  folders: Folder[]; files: FileRow[]; pickLists: PickLists; companies: CompanyLite[]; companyId?: string; userName: string;
}) {
  // When scoped to a company, show only that company's folder tree.
  const rootIds = useMemo(() => companyId ? folders.filter((f) => f.company_id === companyId && !f.parent_id).map((f) => f.id) : folders.filter((f) => !f.parent_id).map((f) => f.id), [folders, companyId]);
  const kids = (id: string) => folders.filter((f) => f.parent_id === id);
  const descendants = (id: string): string[] => [id, ...kids(id).flatMap((k) => descendants(k.id))];
  const visibleFolderIds = new Set(rootIds.flatMap(descendants));
  const scopeFiles = companyId ? files.filter((f) => f.company_id === companyId || (f.folder_id && visibleFolderIds.has(f.folder_id))) : files;

  const [folder, setFolder] = useState<string>(rootIds[0] && companyId ? rootIds[0] : "all");
  const [tag, setTag] = useState<string | null>(null);
  const [pane, setPane] = useState(0);
  const [split, saveSplit] = useLayoutStore<number>("split:files", 280);
  const [live, setLive] = useState<number | null>(null);
  const [folderForm, setFolderForm] = useState<{ edit?: Folder } | null>(null);
  const [open, setOpen] = useState<FileRow | null>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState("");
  const splitRef = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const toast = useToast();

  const current = folders.find((f) => f.id === folder);
  const inFolder = (f: FileRow) => folder === "all" || (f.folder_id != null && descendants(folder).includes(f.folder_id));
  const shown = scopeFiles.filter((f) => inFolder(f) && (!tag || f.tags.includes(tag)));
  const allTags = [...new Set(scopeFiles.flatMap((f) => f.tags))].sort();
  const companyOf = (fid: string | null): string | null => { let f = folders.find((x) => x.id === fid); while (f) { if (f.company_id) return f.company_id; f = folders.find((x) => x.id === f!.parent_id); } return companyId ?? null; };

  async function upload(list: FileList | null) {
    if (!list?.length) return;
    const sb = supabaseBrowser();
    const target = folder === "all" ? null : folder;
    const coId = companyOf(target);
    const defaults = current ?? { default_tags: [], default_visibility: "Internal" };
    for (const file of Array.from(list)) {
      setBusy(`Uploading ${file.name}…`);
      const path = `${coId ?? "internal"}/${crypto.randomUUID()}-${file.name.replace(/[^\w.\- ]+/g, "_")}`;
      const { error } = await sb.storage.from("company-files").upload(path, file, { contentType: file.type || undefined });
      if (error) { toast(`Upload failed: ${error.message}`, true); continue; }
      const r = await saveRecord("files", null, { name: file.name, folder_id: target, company_id: coId, storage_path: path, mime_type: file.type, size_bytes: file.size, tags: defaults.default_tags, visibility: defaults.default_visibility, uploaded_by_name: userName });
      if (!r.ok) toast(r.error, true);
    }
    setBusy(""); toast(list.length === 1 ? "File Uploaded" : `${list.length} Files Uploaded`); router.refresh();
  }

  function startDrag(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault(); const bar = e.currentTarget; bar.setPointerCapture(e.pointerId); bar.classList.add("on");
    const x0 = splitRef.current!.getBoundingClientRect().left, max = splitRef.current!.clientWidth * 0.55; let w = split;
    const mv = (ev: PointerEvent) => { w = Math.min(Math.max(ev.clientX - x0, 200), max); setLive(w); };
    const up = () => { bar.classList.remove("on"); bar.removeEventListener("pointermove", mv); bar.removeEventListener("pointerup", up); saveSplit(w); setLive(null); };
    bar.addEventListener("pointermove", mv); bar.addEventListener("pointerup", up);
  }

  const tree = (id: string, lvl: number): React.ReactNode => {
    const f = folders.find((x) => x.id === id)!;
    const n = scopeFiles.filter((x) => x.folder_id && descendants(id).includes(x.folder_id)).length;
    return (
      <div key={id}>
        <button className={`fnode ${folder === id ? "on" : ""}`} style={{ paddingLeft: 10 + lvl * 18 }} onClick={() => { setFolder(id); setPane(1); }} onDoubleClick={() => setFolderForm({ edit: f })} title="Double-Click To Rename">
          <Icon name="folder" /><span className="ell">{f.name}</span><span className="cnt">{n}</span>
        </button>
        {kids(id).map((k) => tree(k.id, lvl + 1))}
      </div>
    );
  };

  return (
    <div>
      <div className="ptabs tabs"><button className={`tab ${pane === 0 ? "on" : ""}`} onClick={() => setPane(0)}>Folders</button><button className={`tab ${pane === 1 ? "on" : ""}`} onClick={() => setPane(1)}>Files</button></div>
      <div className="split" ref={splitRef} style={{ "--left": `${live ?? split}px` } as React.CSSProperties}>
        <div className={`pane ${pane === 0 ? "show" : ""}`}>
          <section className="card" style={{ height: "100%" }}>
            <div className="c-h"><span className="dot" /><h3>Folders</h3><button className="btn sm" onClick={() => setFolderForm({})}><Icon name="plus" />New Folder</button></div>
            <div className="ftree">
              {!companyId && <button className={`fnode ${folder === "all" ? "on" : ""}`} onClick={() => { setFolder("all"); setPane(1); }}><Icon name="folder" /><span className="ell">All Files</span><span className="cnt">{scopeFiles.length}</span></button>}
              {rootIds.map((id) => tree(id, companyId ? 0 : 0))}
            </div>
            {allTags.length > 0 && <div style={{ marginTop: 16 }}><div className="fl">Filter By Tag</div><div className="chips">{allTags.map((t) => <button key={t} className={`tag ${tag === t ? "on" : ""}`} onClick={() => setTag(tag === t ? null : t)}>{t}</button>)}</div></div>}
            <p className="note" style={{ marginTop: 14 }}>Double-click a folder to rename it, change its default tags, or delete it.</p>
          </section>
        </div>
        <div className="dragbar" onPointerDown={startDrag} title="Drag To Resize" role="separator" aria-orientation="vertical" />
        <div className={`pane ${pane === 1 ? "show" : ""}`}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files); }}>
          <section className="card" style={{ height: "100%", "--c": "var(--sl-blue-soft)" } as React.CSSProperties}>
            <div className="c-h"><span className="dot" /><h3>{(current?.name ?? "All Files") + (tag ? ` · Tag: ${tag}` : "")}</h3>
              <input ref={input} type="file" multiple hidden onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
              <button className="btn sm primary shimmer" onClick={() => input.current?.click()} disabled={!!busy}><Icon name="upload" />{busy ? "Uploading…" : "Upload Files"}</button>
            </div>
            <DataTable tableKey="files" rows={shown} onRowClick={setOpen} empty="No files here yet. Drop files on this panel or use Upload Files."
              columns={[
                { key: "name", label: "Name", width: 3, text: (f) => f.name, render: (f) => <div className="cellrow"><span className="ficon" style={{ background: EXT_COLOR[ext(f.name)] }}>{ext(f.name)}</span><span className="ell" style={{ fontWeight: 600 }}>{f.name}</span></div> },
                { key: "tags", label: "Tags", width: 2.2, text: (f) => f.tags.join(", "), render: (f) => <div className="chips">{f.tags.map((t) => <span key={t} className="tag">{t}</span>)}</div> },
                { key: "visibility", label: "Visibility", width: 1.7, render: (f) => <span className={`pill ${visPill(f.visibility)}`}>{f.visibility}</span> },
                { key: "uploaded_by_name", label: "Added By", width: 1.5 },
                { key: "created_at", label: "Added", width: 1.6, text: (f) => fmtDate(f.created_at), sortValue: (f) => f.created_at, render: (f) => <span className="mono">{fmtDate(f.created_at)}</span> },
                { key: "size_bytes", label: "Size", width: 0.9, numeric: true, text: (f) => size(f.size_bytes), sortValue: (f) => f.size_bytes ?? 0 },
              ]} />
            <div className={`dropzone ${over ? "over" : ""}`} style={{ marginTop: 12 }}>{busy || "Drop files anywhere on this panel to upload them into this folder."}</div>
            <p className="note" style={{ margin: "10px 0 0" }}><b>Internal</b> never shows in the Client Portal. <b>Locked Until Paid</b> unlocks when the invoice is paid.</p>
          </section>
        </div>
      </div>

      {folderForm && (
        <RecordForm table="folders" title={folderForm.edit ? `Folder: ${folderForm.edit.name}` : "New Folder"} fields={FORMS.folders}
          initial={folderForm.edit as unknown as Record<string, unknown> & { id: string }}
          fixed={folderForm.edit ? undefined : { parent_id: folder === "all" ? null : folder, company_id: folder === "all" ? (companyId ?? null) : null }}
          ctx={{ pickLists, companies }} deletable onClose={() => setFolderForm(null)} />
      )}
      {open && <FileDrawer file={open} folders={folders} onClose={() => setOpen(null)} />}
    </div>
  );
}

function FileDrawer({ file, folders, onClose }: { file: FileRow; folders: Folder[]; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [tags, setTags] = useState(file.tags.join(", "));
  const [vis, setVis] = useState(file.visibility);
  const [fid, setFid] = useState(file.folder_id ?? "");
  const [zoom, setZoom] = useState(1);
  const [confirm, setConfirm] = useState(false);
  const router = useRouter(); const toast = useToast();
  const isImg = /^image\//.test(file.mime_type ?? ""); const isPdf = file.mime_type === "application/pdf";
  async function load() { if (!file.storage_path) return; setLoading(true); setUrl(await signedFileUrl(file.storage_path)); setLoading(false); }
  async function save() {
    const r = await saveRecord("files", file.id, { tags: tags.split(",").map((s) => s.trim()).filter(Boolean), visibility: vis, folder_id: fid || null });
    if (!r.ok) return toast(r.error, true);
    toast("Saved"); router.refresh(); onClose();
  }
  async function del() { const r = await deleteRecord("files", file.id); if (!r.ok) return toast(r.error, true); toast("Deleted"); router.refresh(); onClose(); }
  const path = (f: Folder | undefined): string => !f ? "" : (f.parent_id ? path(folders.find((x) => x.id === f.parent_id)) + " / " : "") + f.name;
  return (
    <Drawer title={file.name} onClose={onClose} footer={<>
      {confirm ? <button className="btn danger" onClick={del}>Yes, Delete It</button> : <button className="btn ghost danger" style={{ marginRight: "auto" }} onClick={() => setConfirm(true)}>Delete</button>}
      <button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save}>Save Changes</button></>}>
      <div className="sect"><h4>Preview</h4>
        {!file.storage_path ? <p className="note">This is an example record with no file attached.</p>
          : !url ? <button className="btn" onClick={load} disabled={loading}>{loading ? "Loading…" : "Show Preview"}</button>
          : <>
            <div className="orgzoom" style={{ marginBottom: 8 }}>
              <button className="btn sm icon" onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))} aria-label="Zoom Out"><Icon name="zoomOut" /></button>
              <button className="btn sm" onClick={() => setZoom(1)}>Fit To Width</button>
              <button className="btn sm icon" onClick={() => setZoom((z) => Math.min(3, z + 0.25))} aria-label="Zoom In"><Icon name="zoomIn" /></button>
              <a className="btn sm" href={url} target="_blank" rel="noreferrer"><Icon name="download" />Open / Download</a>
            </div>
            <div className="paper" style={{ overflow: "hidden" }}>
              {isImg ? <img src={url} alt={file.name} style={{ width: `${zoom * 100}%`, maxWidth: "none" }} />
                : isPdf ? <iframe src={url} title={file.name} />
                : <p style={{ padding: 24, margin: 0 }}>No preview for this file type. Use Open / Download.</p>}
            </div>
          </>}
      </div>
      <div className="form-grid">
        <div className="field-row full"><label className="fl" htmlFor="ft">Tags</label><input id="ft" className="inp" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="Comma separated" /></div>
        <div className="field-row"><label className="fl" htmlFor="fv">Visibility</label><select id="fv" className="sel" value={vis} onChange={(e) => setVis(e.target.value)}>{VISIBILITY.map((v) => <option key={v}>{v}</option>)}</select></div>
        <div className="field-row"><label className="fl" htmlFor="ff">Folder</label><select id="ff" className="sel" value={fid} onChange={(e) => setFid(e.target.value)}><option value="">— No Folder —</option>{folders.map((f) => <option key={f.id} value={f.id}>{path(f)}</option>)}</select></div>
      </div>
      <div className="fields"><div className="field"><div className="k">Added By</div><div className="v">{file.uploaded_by_name ?? "—"}</div></div><div className="field"><div className="k">Added</div><div className="v">{fmtDate(file.created_at)}</div></div><div className="field"><div className="k">Size</div><div className="v">{size(file.size_bytes)}</div></div></div>
    </Drawer>
  );
}
