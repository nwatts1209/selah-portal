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
import { saveRecord } from "@/lib/actions";
import { DeleteConfirm } from "@/components/ui/DeleteConfirm";
import { cascadeNote } from "@/lib/bulk";
import { FilePreview } from "@/components/ui/FilePreview";
import { FORMS, VISIBILITY } from "@/lib/forms";
import type { FileRow, Folder, PickLists, CompanyLite } from "@/lib/types";
import { fmtDate } from "@/lib/types";
import { term } from "@/lib/terms";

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
  const fl = term("file"), fo = term("folder");

  const current = folders.find((f) => f.id === folder);
  const inFolder = (f: FileRow) => folder === "all" || (f.folder_id != null && descendants(folder).includes(f.folder_id));
  const shown = scopeFiles.filter((f) => inFolder(f) && (!tag || f.tags.includes(tag)));
  const allTags = [...new Set(scopeFiles.flatMap((f) => f.tags))].sort();
  const folderPath = (f: Folder | undefined): string => !f ? "" : (f.parent_id ? folderPath(folders.find((x) => x.id === f.parent_id)) + " / " : "") + f.name;
  const folderOpts = folders.filter((f) => visibleFolderIds.has(f.id)).map((f) => ({ value: f.id, label: folderPath(f) }));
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
    setBusy(""); toast(list.length === 1 ? `${fl.singular} Uploaded` : `${list.length} ${fl.plural} Uploaded`); router.refresh();
  }

  function startDrag(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault(); const bar = e.currentTarget; bar.setPointerCapture(e.pointerId); bar.classList.add("on");
    const x0 = splitRef.current!.getBoundingClientRect().left, max = splitRef.current!.clientWidth * 0.55; let w = split;
    const mv = (ev: PointerEvent) => { w = Math.min(Math.max(ev.clientX - x0, 200), max); setLive(w); };
    const up = () => { bar.classList.remove("on"); bar.removeEventListener("pointermove", mv); bar.removeEventListener("pointerup", up); saveSplit(w); setLive(null); };
    bar.addEventListener("pointermove", mv); bar.addEventListener("pointerup", up);
  }

  // ---- Finder-style tree: collapse/expand (saved per user) and drag-and-drop moves ----
  const [closedList, saveClosed] = useLayoutStore<string[] | null>("files:closed", null);
  // First visit: every folder with sub-folders starts collapsed.
  const closed = useMemo(() => new Set(closedList ?? folders.filter((f) => folders.some((k) => k.parent_id === f.id)).map((f) => f.id)), [closedList, folders]);
  const setClosed = (ids: Set<string>) => saveClosed([...ids]);
  const toggle = (id: string) => { const n = new Set(closed); if (n.has(id)) n.delete(id); else n.add(id); setClosed(n); };
  const ancestors = (id: string | null): string[] => { const out: string[] = []; let f = folders.find((x) => x.id === id); while (f?.parent_id) { out.push(f.parent_id); f = folders.find((x) => x.id === f!.parent_id); } return out; };
  const pick = (id: string) => { setFolder(id); setPane(1); if (ancestors(id).some((a) => closed.has(a))) setClosed(new Set([...closed].filter((x) => !ancestors(id).includes(x)))); };
  const [dropOn, setDropOn] = useState<string | null>(null);
  const hoverOpen = useRef<{ id: string; t: number } | null>(null);
  const DRAG = "application/x-selah-move";
  type Move = { kind: "files"; ids: string[] } | { kind: "folder"; id: string };
  const readMove = (e: React.DragEvent): Move | null => { try { return JSON.parse(e.dataTransfer.getData(DRAG)) as Move; } catch { return null; } };
  const isMove = (e: React.DragEvent) => e.dataTransfer.types.includes(DRAG);
  const dragFiles = (rows: FileRow[], e: React.DragEvent) => {
    e.dataTransfer.setData(DRAG, JSON.stringify({ kind: "files", ids: rows.map((r) => r.id) } satisfies Move)); e.dataTransfer.effectAllowed = "move";
    const g = document.createElement("div"); g.className = "fdrag"; g.textContent = rows.length === 1 ? rows[0].name : `${rows.length} ${fl.plural}`; document.body.append(g);
    e.dataTransfer.setDragImage(g, 12, 12); setTimeout(() => g.remove(), 0);
  };
  const dragFolder = (id: string, e: React.DragEvent) => { e.stopPropagation(); e.dataTransfer.setData(DRAG, JSON.stringify({ kind: "folder", id } satisfies Move)); e.dataTransfer.effectAllowed = "move"; };
  // target: a folder id, or null for "no folder" (top level)
  async function moveTo(target: string | null, m: Move) {
    const name = target ? folders.find((f) => f.id === target)?.name ?? "" : `All ${fl.plural}`;
    if (m.kind === "folder") {
      const f = folders.find((x) => x.id === m.id); if (!f) return;
      if (target === m.id || (target && descendants(m.id).includes(target))) return toast(`Can't Move A ${fo.singular} Into Itself`, true);
      if ((f.parent_id ?? null) === target) return;
      setBusy(`Moving ${f.name}…`);
      const r = await saveRecord("folders", f.id, { parent_id: target });
      setBusy(""); if (!r.ok) return toast(r.error, true);
      if (target) setClosed(new Set([...closed].filter((x) => x !== target)));
      toast(`Moved ${f.name} To ${name}`); router.refresh(); return;
    }
    const rows = files.filter((x) => m.ids.includes(x.id) && (x.folder_id ?? null) !== target); if (!rows.length) return;
    setBusy(`Moving ${rows.length === 1 ? rows[0].name : `${rows.length} ${fl.plural}`}…`);
    const co = target ? companyOf(target) : null;
    let bad = 0;
    for (const x of rows) { const r = await saveRecord("files", x.id, { folder_id: target, ...(co ? { company_id: co } : {}) }); if (!r.ok) { bad++; toast(r.error, true); } }
    setBusy(""); if (rows.length - bad) toast(`Moved ${rows.length - bad === 1 ? rows[0].name : `${rows.length - bad} ${fl.plural}`} To ${name}`); router.refresh();
  }
  const dropProps = (target: string | null) => ({
    onDragOver: (e: React.DragEvent) => { if (!isMove(e)) return; e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = "move"; setDropOn(target ?? "all");
      // Hold over a collapsed folder to open it.
      if (target && closed.has(target)) { const h = hoverOpen.current; if (!h || h.id !== target) hoverOpen.current = { id: target, t: Date.now() }; else if (Date.now() - h.t > 700) { hoverOpen.current = null; toggle(target); } } },
    onDragLeave: () => setDropOn((d) => (d === (target ?? "all") ? null : d)),
    onDrop: (e: React.DragEvent) => { if (!isMove(e)) return; e.preventDefault(); e.stopPropagation(); setDropOn(null); const m = readMove(e); if (m) moveTo(target, m); },
  });

  const tree = (id: string, lvl: number): React.ReactNode => {
    const f = folders.find((x) => x.id === id)!;
    const n = scopeFiles.filter((x) => x.folder_id && descendants(id).includes(x.folder_id)).length;
    const sub = kids(id), shut = closed.has(id);
    return (
      <div key={id} role="treeitem" aria-expanded={sub.length ? !shut : undefined} aria-selected={folder === id}>
        <div className={`fnode ${folder === id ? "on" : ""} ${dropOn === id ? "drop" : ""}`} style={{ paddingLeft: 4 + lvl * 16 }} draggable onDragStart={(e) => dragFolder(id, e)} {...dropProps(id)}>
          {sub.length ? <button className="ftog" onClick={() => toggle(id)} aria-label={`${shut ? "Expand" : "Collapse"} ${f.name}`} title={shut ? "Expand" : "Collapse"}><span className={shut ? "" : "open"}><Icon name="chevDown" /></span></button> : <span className="ftog" aria-hidden="true" />}
          <button className="fname" onClick={() => pick(id)} onDoubleClick={() => setFolderForm({ edit: f })} title="Double-Click To Rename">
            <Icon name="folder" /><span className="ell">{f.name}</span><span className="cnt">{n}</span>
          </button>
        </div>
        {sub.length > 0 && !shut && <div role="group">{sub.map((k) => tree(k.id, lvl + 1))}</div>}
      </div>
    );
  };
  const anyKids = folders.some((f) => f.parent_id && visibleFolderIds.has(f.id));

  return (
    <div>
      <div className="ptabs tabs"><button className={`tab ${pane === 0 ? "on" : ""}`} onClick={() => setPane(0)}>{fo.plural}</button><button className={`tab ${pane === 1 ? "on" : ""}`} onClick={() => setPane(1)}>{fl.plural}</button></div>
      <div className="split" ref={splitRef} style={{ "--left": `${live ?? split}px` } as React.CSSProperties}>
        <div className={`pane ${pane === 0 ? "show" : ""}`}>
          <section className="card" style={{ height: "100%" }}>
            <div className="c-h"><span className="dot" /><h3>{fo.plural}</h3>
              {anyKids && <button className="kebab" onClick={() => setClosed(closed.size ? new Set() : new Set(folders.filter((f) => folders.some((k) => k.parent_id === f.id)).map((f) => f.id)))} title={closed.size ? "Expand All" : "Collapse All"} aria-label={closed.size ? "Expand All" : "Collapse All"}><Icon name={closed.size ? "chevDown" : "chevUp"} /></button>}
              <button className="btn sm" onClick={() => setFolderForm({})}><Icon name="plus" />New {fo.singular}</button></div>
            <div className="ftree" role="tree" aria-label={fo.plural}>
              {!companyId && <div className={`fnode ${folder === "all" ? "on" : ""} ${dropOn === "all" ? "drop" : ""}`} {...dropProps(null)}><span className="ftog" aria-hidden="true" /><button className="fname" onClick={() => { setFolder("all"); setPane(1); }}><Icon name="folder" /><span className="ell">All {fl.plural}</span><span className="cnt">{scopeFiles.length}</span></button></div>}
              {rootIds.map((id) => tree(id, companyId ? 0 : 0))}
            </div>
            {allTags.length > 0 && <div style={{ marginTop: 16 }}><div className="fl">Filter By Tag</div><div className="chips">{allTags.map((t) => <button key={t} className={`tag ${tag === t ? "on" : ""}`} onClick={() => setTag(tag === t ? null : t)}>{t}</button>)}</div></div>}
            <p className="note" style={{ marginTop: 14 }}>Drag {fl.inSentencePlural} or {fo.inSentencePlural} onto a {fo.inSentence} to move them. Double-click to rename.</p>
          </section>
        </div>
        <div className="dragbar" onPointerDown={startDrag} title="Drag To Resize" role="separator" aria-orientation="vertical" />
        <div className={`pane ${pane === 1 ? "show" : ""}`}
          onDragOver={(e) => { if (isMove(e)) return; e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { if (isMove(e)) return; e.preventDefault(); setOver(false); upload(e.dataTransfer.files); }}>
          <section className="card" style={{ height: "100%", "--c": "var(--sl-blue-soft)" } as React.CSSProperties}>
            <div className="c-h"><span className="dot" /><h3>{(current?.name ?? `All ${fl.plural}`) + (tag ? ` · Tag: ${tag}` : "")}</h3>
              <input ref={input} type="file" multiple hidden onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
              <button className="btn sm primary shimmer" onClick={() => input.current?.click()} disabled={!!busy}><Icon name="upload" />{busy ? "Uploading…" : `Upload ${fl.plural}`}</button>
            </div>
            <DataTable tableKey="files" rows={shown} onRowClick={setOpen} onRowDragStart={dragFiles}
              bulk={{ table: "files", noun: "file", nameOf: (f) => f.name, ctx: { pickLists, options: { folder_id: folderOpts } },
                actions: (h) => [{ label: `Move To ${fo.singular}…`, icon: <Icon name="folder" />, onSelect: () => h.edit("folder_id") }, { label: "Add Tag…", icon: <Icon name="plus" />, onSelect: () => h.edit("tags", "add") }] }}
              empty={`No ${fl.inSentencePlural} here yet. Drop ${fl.inSentencePlural} on this panel or use Upload ${fl.plural}.`}
              columns={[
                { key: "name", label: "Name", width: 3, text: (f) => f.name, render: (f) => <div className="cellrow"><span className="ficon" style={{ background: EXT_COLOR[ext(f.name)] }}>{ext(f.name)}</span><span className="ell" style={{ fontWeight: 600 }}>{f.name}</span></div> },
                { key: "tags", label: "Tags", width: 2.2, text: (f) => f.tags.join(", "), render: (f) => <div className="chips">{f.tags.map((t) => <span key={t} className="tag">{t}</span>)}</div> },
                { key: "visibility", label: "Visibility", width: 1.7, render: (f) => <span className={`pill ${visPill(f.visibility)}`}>{f.visibility}</span> },
                { key: "uploaded_by_name", label: "Added By", width: 1.5 },
                { key: "created_at", label: "Added", width: 1.6, text: (f) => fmtDate(f.created_at), sortValue: (f) => f.created_at, render: (f) => <span className="mono">{fmtDate(f.created_at)}</span> },
                { key: "size_bytes", label: "Size", width: 0.9, numeric: true, text: (f) => size(f.size_bytes), sortValue: (f) => f.size_bytes ?? 0 },
              ]} />
            <div className={`dropzone ${over ? "over" : ""}`} style={{ marginTop: 12 }}>{busy || `Drop ${fl.inSentencePlural} anywhere on this panel to upload them into this ${fo.inSentence}.`}</div>
            <p className="note" style={{ margin: "10px 0 0" }}><b>Internal</b> never shows in the Client Portal. <b>Locked Until Paid</b> unlocks when the {term("invoice").inSentence} is paid.</p>
          </section>
        </div>
      </div>

      {folderForm && (
        <RecordForm table="folders" title={folderForm.edit ? `${fo.singular}: ${folderForm.edit.name}` : `New ${fo.singular}`} fields={FORMS.folders}
          initial={folderForm.edit as unknown as Record<string, unknown> & { id: string }}
          fixed={folderForm.edit ? undefined : { parent_id: folder === "all" ? null : folder, company_id: folder === "all" ? (companyId ?? null) : null }}
          ctx={{ pickLists, companies }} deletable onClose={() => setFolderForm(null)} />
      )}
      {open && <FileDrawer file={open} folders={folders} onClose={() => setOpen(null)} />}
    </div>
  );
}

function FileDrawer({ file, folders, onClose }: { file: FileRow; folders: Folder[]; onClose: () => void }) {
  const [tags, setTags] = useState(file.tags.join(", "));
  const [vis, setVis] = useState(file.visibility);
  const [fid, setFid] = useState(file.folder_id ?? "");
  const [confirm, setConfirm] = useState(false);
  const router = useRouter(); const toast = useToast();
  async function save() {
    const r = await saveRecord("files", file.id, { tags: tags.split(",").map((s) => s.trim()).filter(Boolean), visibility: vis, folder_id: fid || null });
    if (!r.ok) return toast(r.error, true);
    toast("Saved"); router.refresh(); onClose();
  }
  const path = (f: Folder | undefined): string => !f ? "" : (f.parent_id ? path(folders.find((x) => x.id === f.parent_id)) + " / " : "") + f.name;
  return (
    <Drawer title={file.name} onClose={onClose} footer={<>
      <button className="btn ghost danger" style={{ marginRight: "auto" }} onClick={() => setConfirm(true)}>Delete</button>
      <button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save}>Save Changes</button></>}>
      <div className="sect"><h4>Preview</h4><FilePreview file={file} /></div>
      <div className="form-grid">
        <div className="field-row full"><label className="fl" htmlFor="ft">Tags</label><input id="ft" className="inp" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="Comma separated" /></div>
        <div className="field-row"><label className="fl" htmlFor="fv">Visibility</label><select id="fv" className="sel" value={vis} onChange={(e) => setVis(e.target.value)}>{VISIBILITY.map((v) => <option key={v}>{v}</option>)}</select></div>
        <div className="field-row"><label className="fl" htmlFor="ff">{term("folder").singular}</label><select id="ff" className="sel" value={fid} onChange={(e) => setFid(e.target.value)}><option value="">— No {term("folder").singular} —</option>{folders.map((f) => <option key={f.id} value={f.id}>{path(f)}</option>)}</select></div>
      </div>
      {confirm && <DeleteConfirm table="files" id={file.id} name={file.name} note={cascadeNote("files", true) ?? undefined} onClose={() => setConfirm(false)}
        onDeleted={() => { setConfirm(false); toast("Deleted"); router.refresh(); onClose(); }} />}
      <div className="fields"><div className="field"><div className="k">Added By</div><div className="v">{file.uploaded_by_name ?? "—"}</div></div><div className="field"><div className="k">Added</div><div className="v">{fmtDate(file.created_at)}</div></div><div className="field"><div className="k">Size</div><div className="v">{size(file.size_bytes)}</div></div></div>
    </Drawer>
  );
}
