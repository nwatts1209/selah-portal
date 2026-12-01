"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Drawer } from "@/components/ui/Drawer";
import { Modal } from "@/components/ui/Modal";
import { Help } from "@/components/ui/Help";
import { Picker, type PickerOption } from "@/components/ui/Picker";
import { Icon } from "@/components/ui/Icon";
import { FilePreview, fileKind } from "@/components/ui/FilePreview";
import { term } from "@/lib/terms";
import type { Folder } from "@/lib/types";
import { sizeText } from "@/lib/comms";
import { typeLabel, type AttachmentRow, type AttachmentsResponse } from "@/lib/commsMatch";

export type Toast = (t: string, bad?: boolean) => void;
/** One attachment as the email drawer lists it. */
export type Attachment = { id: string; name: string; contentType: string | null; size: number; sizeText: string; kind: "file" | "item" | "reference" };

/** Query string piece naming the account an item came from. */
export const acctQ = (i: { accountId?: string | null }) => (i.accountId ? `&account=${encodeURIComponent(i.accountId)}` : "");
export const attachmentUrl = (msgId: string, attId: string, accountId: string | null | undefined) =>
  `/api/microsoft/attachment?msg=${encodeURIComponent(msgId)}&att=${encodeURIComponent(attId)}${acctQ({ accountId })}`;
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" });
const extOf = (name: string) => (name.includes(".") ? (name.split(".").pop() || "").slice(0, 4).toUpperCase() : "") || "FILE";

export function folderPaths(folders: Folder[]): PickerOption[] {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const path = (f: Folder) => { const parts = [f.name]; let p = f.parent_id ? byId.get(f.parent_id) : undefined; const seen = new Set<string>(); while (p && !seen.has(p.id)) { parts.unshift(p.name); seen.add(p.id); p = p.parent_id ? byId.get(p.parent_id) : undefined; } return parts.join(" / "); };
  return folders.map((f) => ({ value: f.id, label: path(f) })).sort((a, b) => a.label.localeCompare(b.label));
}

/** Folder picker (pick one, or type a new name). Value "__new__" means "create newName". */
function FolderPicker({ id, value, onChange, folders, newName, setNewName }: {
  id: string; value: string | null; onChange: (v: string | null) => void; folders: Folder[]; newName: string | null; setNewName: (n: string) => void;
}) {
  const fo = term("folder");
  const opts = [...folderPaths(folders), ...(newName ? [{ value: "__new__", label: `${newName} (New ${fo.singular})` }] : [])];
  return <Picker id={id} value={value} options={opts} onChange={onChange} emptyLabel={`No ${fo.singular} (Top Level)`} placeholder={`Search ${fo.plural} or type a new name…`}
    onCreate={(label) => { setNewName(label); return "__new__"; }} createHint={`Creates a new ${fo.inSentence} for this ${term("company").inSentence}`} />;
}

async function saveOne(b: { msg: string; att: string; account: string | null; companyId: string; folder: string | null; newName: string | null }) {
  return fetch("/api/microsoft/save-attachment", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
    msg: b.msg, att: b.att, account: b.account, companyId: b.companyId, folderId: b.folder === "__new__" ? null : b.folder, newFolderName: b.folder === "__new__" ? b.newName : undefined,
  }) }).then((x) => x.json()).catch(() => ({ ok: false, error: "Network error." })) as Promise<{ ok: boolean; error?: string; folderId?: string | null; folderName?: string }>;
}

/** One attachment: Preview (in-app viewer), Download, Save To Files. */
export function AttachmentCard({ msgId, accountId, a, companyId, folders, toast, startOpen = false }: {
  msgId: string; accountId: string | null; a: Attachment; companyId: string | null; folders: Folder[]; toast: Toast; startOpen?: boolean;
}) {
  const kind = fileKind({ name: a.name, mime_type: a.contentType, storage_path: null });
  const previewable = a.kind === "file" && ["image", "pdf", "docx", "text", "audio", "video"].includes(kind);
  const [view, setView] = useState(startOpen && previewable);
  const [saving, setSaving] = useState(false);
  const [folder, setFolder] = useState<string | null>(null);
  const [newName, setNewName] = useState<string | null>(null);
  const [savedTo, setSavedTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fl = term("file"), fo = term("folder");
  const url = attachmentUrl(msgId, a.id, accountId);

  async function save() {
    if (!companyId) return toast(`This ${term("contact").inSentence} isn't linked to a ${term("company").inSentence}, so there's nowhere to save it.`, true);
    setBusy(true);
    const r = await saveOne({ msg: msgId, att: a.id, account: accountId, companyId, folder, newName });
    setBusy(false);
    if (!r.ok) return toast(r.error ?? "Couldn't save it.", true);
    setSavedTo(r.folderName ?? fl.plural); setSaving(false); toast(`Saved To ${fl.plural}`);
  }

  return (
    <div className="cm-att">
      <div className="cm-att-h">
        <span className={`cm-ftype k-${kind}`} aria-hidden="true">{extOf(a.name)}</span>
        <span className="cm-att-n"><b className="ell" title={a.name}>{a.name}</b><small>{a.sizeText}</small></span>
        <span className="cm-att-a">
          {previewable && <button className="btn sm" onClick={() => setView(!view)}><Icon name="eye" size={15} />{view ? "Hide" : "Preview"}</button>}
          {a.kind === "reference" ? <span className="note">Cloud Link · Open In Outlook</span> : <>
            <a className="btn sm" href={`${url}&download=1`} download={a.name}><Icon name="download" size={15} />Download</a>
            <button className="btn sm cm-gold" onClick={() => setSaving(!saving)}><Icon name="folder" size={15} />Save To {fl.plural}</button>
          </>}
        </span>
      </div>
      {savedTo && <div className="cm-saved">✓ Saved to {fl.plural} › {savedTo}</div>}
      {saving && (
        <div className="cm-savebox">
          <label className="fl" htmlFor={`fo-${a.id}`}>Save To {fo.singular}</label>
          <FolderPicker id={`fo-${a.id}`} value={folder} onChange={setFolder} folders={folders} newName={newName} setNewName={setNewName} />
          <div className="cm-acts">
            <button className="btn primary sm" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save"}</button>
            <button className="btn sm" onClick={() => setSaving(false)}>Cancel</button>
          </div>
        </div>
      )}
      {view && previewable && <div className="cm-viewer"><FilePreview file={{ name: a.name, mime_type: a.contentType, storage_path: null, src: url }} /></div>}
      {!previewable && startOpen && a.kind === "file" && <div className="cm-viewer"><div className="paper cm-nopreview">No in-app preview for this type. Use Download.</div></div>}
    </div>
  );
}

const asAttachment = (r: AttachmentRow): Attachment => ({ id: r.attId, name: r.name, contentType: r.contentType, size: r.size, sizeText: sizeText(r.size), kind: r.kind });

/**
 * Attachments view of Recent Communications: every real attachment on the matched emails, across accounts, in the shared table.
 * Click a row → View Attachment (in-app viewer) or View Email (the email drawer). Select many → Download or Save To Files.
 */
export function CommsAttachments({ emails, domains, refresh, labels, multi, companyId, folders, toast, onViewEmail }: {
  emails: string; domains: string; refresh: number; labels: Map<string, string>; multi: boolean; companyId: string | null; folders: Folder[]; toast: Toast;
  onViewEmail: (r: AttachmentRow) => void;
}) {
  const [data, setData] = useState<AttachmentsResponse | null>(null);
  const [failed, setFailed] = useState("");
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [choose, setChoose] = useState<AttachmentRow | null>(null);
  const [viewing, setViewing] = useState<AttachmentRow | null>(null);
  const [bulkSave, setBulkSave] = useState<AttachmentRow[] | null>(null);
  const fl = term("file");

  const load = useCallback(async () => {
    setLoading(true); setFailed("");
    try {
      const r = await fetch(`/api/microsoft/attachments?${new URLSearchParams({ emails, domains })}`);
      if (!r.ok) throw new Error(r.status === 401 ? "Your session ended. Refresh the page and sign in again." : "Couldn't reach Outlook right now.");
      setData(await r.json());
    } catch (e) { setFailed((e as Error).message); }
    setLoading(false);
  }, [emails, domains]);
  useEffect(() => { load(); }, [load, refresh]);

  const all = useMemo(() => data?.attachments ?? [], [data]);
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? all.filter((r) => [r.name, r.subject, r.from?.name, r.from?.email].join(" ").toLowerCase().includes(s)) : all;
  }, [all, q]);

  async function downloadAll(list: AttachmentRow[]) {
    const ok = list.filter((r) => r.kind !== "reference");
    if (!ok.length) return toast("Cloud links can't be downloaded here. Open them in Outlook.", true);
    toast(`Downloading ${ok.length} ${ok.length === 1 ? "Attachment" : "Attachments"}…`);
    for (const r of ok) {
      const a = document.createElement("a");
      a.href = `${attachmentUrl(r.msgId, r.attId, r.accountId)}&download=1`; a.download = r.name; a.rel = "noopener";
      document.body.appendChild(a); a.click(); a.remove();
      await new Promise((ok2) => setTimeout(ok2, 450));
    }
  }

  const columns: Column<AttachmentRow>[] = [
    { key: "name", label: "File", width: 2.6, text: (r) => r.name, render: (r) => (
      <span className="cm-fcell"><span className={`cm-ftype sm k-${fileKind({ name: r.name, mime_type: r.contentType, storage_path: null })}`} aria-hidden="true">{extOf(r.name)}</span><b className="ell">{r.name}</b></span>
    ) },
    { key: "type", label: "Type", width: 0.9, text: (r) => typeLabel(r.name, r.contentType, r.kind) },
    { key: "size", label: "Size", width: 0.9, numeric: true, text: (r) => sizeText(r.size), sortValue: (r) => r.size },
    { key: "subject", label: "Email", width: 2.4, text: (r) => r.subject },
    { key: "from", label: "From", width: 1.6, text: (r) => r.from?.name || r.from?.email || "" },
    { key: "at", label: "Received", width: 1.2, text: (r) => fmtDate(r.at), sortValue: (r) => r.at, render: (r) => <span className="mono">{fmtDate(r.at)}</span> },
    ...(multi ? [{ key: "account", label: "Account", width: 1.3, text: (r: AttachmentRow) => labels.get(r.accountId) ?? r.accountEmail ?? "", render: (r: AttachmentRow) => <span className="cm-via" title={r.accountEmail ?? undefined}>{labels.get(r.accountId) ?? r.accountEmail}</span> }] : []),
  ];

  const troubled = (data?.accounts ?? []).filter((a) => !a.ok && !a.paused);
  return (
    <section className="card cm-attcard">
      <div className="c-h"><span className="dot" /><h3>Attachments</h3>
        <span className="meta">{loading ? "Reading Outlook…" : `${all.length}${data?.truncated ? "+" : ""}`}</span>
        <Help label="About Attachments">Every attachment on the emails listed under Emails &amp; Meetings, from every connected account. Pictures inside the email body and signature logos are left out. Newest first, up to 200.</Help>
      </div>
      <div className="cm-bar" style={{ marginBottom: 10 }}>
        <input className="inp cm-search" type="search" placeholder="Search File, Email Or Sender…" aria-label="Search Attachments" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {troubled.length > 0 && <div className="cm-recon" style={{ marginBottom: 8 }}>{troubled.map((a) => <span key={a.id} className="ell" title={a.error ?? undefined}>{a.needsReconnect ? <>{labels.get(a.id) ?? a.email}: <a href={`/api/microsoft/connect?account=${encodeURIComponent(a.id)}`}>Reconnect</a></> : <>Couldn&apos;t reach {labels.get(a.id) ?? a.email}</>}</span>)}</div>}
      {data?.error && <p className="err">{data.error}</p>}
      {failed ? <div className="empty-state"><b>{failed}</b><button className="btn sm" onClick={load}><Icon name="refresh" />Try Again</button></div>
        : loading && !data ? <div className="cm-list" aria-busy="true" aria-label="Loading">{[0, 1, 2, 3].map((k) => <div key={k} className="cm-skel" style={{ height: 44 }} />)}</div>
        : <DataTable tableKey="comms-attachments" rows={rows} columns={columns} onRowClick={setChoose}
            empty={all.length ? "Nothing matches." : "No attachments on these emails."}
            bulk={{
              table: "outlook_attachments", noun: { singular: "Attachment", plural: "Attachments" }, nameOf: (r) => r.name, noEdit: true, noDelete: true,
              buttons: (h) => [
                { label: "Download", icon: <Icon name="download" />, onSelect: () => downloadAll(h.rows), title: "Download each selected attachment" },
                ...(companyId ? [{ label: `Save To ${fl.plural}`, icon: <Icon name="folder" />, onSelect: () => setBulkSave(h.rows), title: `Save the selected attachments to this ${term("company").inSentence}'s ${fl.plural}` }] : []),
              ],
            }} />}
      {data?.truncated && <p className="note">Showing the newest 200.</p>}

      {choose && (
        <Modal title={choose.name} onClose={() => setChoose(null)}>
          <div className="cm-choose">
            <button className="btn cm-choice" disabled={choose.kind === "reference"} title={choose.kind === "reference" ? "A link to a cloud file: open the email in Outlook" : undefined}
              onClick={() => { setViewing(choose); setChoose(null); }}><Icon name="eye" size={22} /><b>View Attachment</b><small className="ell">{typeLabel(choose.name, choose.contentType, choose.kind)} · {sizeText(choose.size)}</small></button>
            <button className="btn cm-choice" onClick={() => { const r = choose; setChoose(null); onViewEmail(r); }}><Icon name="mail" size={22} /><b>View Email</b><small className="ell" title={choose.subject}>{choose.subject}</small></button>
          </div>
        </Modal>
      )}
      {viewing && (
        <Drawer title={viewing.name} onClose={() => setViewing(null)} footer={<div className="cm-acts">
          <button className="btn sm" onClick={() => { const r = viewing; setViewing(null); onViewEmail(r); }}><Icon name="mail" size={15} />View Email</button>
        </div>}>
          <div className="cm-withbar"><span className="cm-who ell" title={`${viewing.subject} · ${viewing.from?.email ?? ""}`}>{viewing.from?.name || viewing.from?.email || "Unknown"} · {fmtDate(viewing.at)} · {viewing.subject}</span></div>
          <AttachmentCard key={viewing.id} msgId={viewing.msgId} accountId={viewing.accountId} a={asAttachment(viewing)} companyId={companyId} folders={folders} toast={toast} startOpen />
        </Drawer>
      )}
      {bulkSave && companyId && <BulkSaveDialog rows={bulkSave} companyId={companyId} folders={folders} toast={toast} onClose={() => setBulkSave(null)} />}
    </section>
  );
}

/** Pick a folder once, then save each selected attachment there (one at a time). Results list anything that didn't save. */
function BulkSaveDialog({ rows, companyId, folders, toast, onClose }: { rows: AttachmentRow[]; companyId: string; folders: Folder[]; toast: Toast; onClose: () => void }) {
  const [folder, setFolder] = useState<string | null>(null);
  const [newName, setNewName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [fails, setFails] = useState<{ name: string; reason: string }[] | null>(null);
  const fl = term("file"), fo = term("folder");
  const list = rows.filter((r) => r.kind !== "reference");
  const skipped = rows.length - list.length;
  const n = `${list.length} ${list.length === 1 ? "Attachment" : "Attachments"}`;

  async function go() {
    setBusy(true); setDone(0);
    const out: { name: string; reason: string }[] = [];
    let target = folder, made: string | null = null;
    for (const r of list) {
      const res = await saveOne({ msg: r.msgId, att: r.attId, account: r.accountId, companyId, folder: target, newName });
      if (!res.ok) out.push({ name: r.name, reason: res.error ?? "Couldn't save it." });
      else if (target === "__new__" && res.folderId) { target = res.folderId; made = res.folderName ?? newName; } // create the new folder once
      setDone((d) => d + 1);
    }
    setBusy(false);
    const saved = list.length - out.length;
    if (saved) toast(`Saved ${saved} To ${fl.plural}${made ? ` › ${made}` : ""}`);
    if (out.length) setFails(out); else onClose();
  }

  return (
    <Modal title={`Save ${n} To ${fl.plural}`} onClose={busy ? () => {} : onClose} footer={fails
      ? <button type="button" className="btn primary" onClick={onClose}>Done</button>
      : <><button type="button" className="btn" onClick={onClose} disabled={busy}>Cancel</button>
        <button type="button" className="btn primary" onClick={go} disabled={busy || !list.length}>{busy ? `Saving ${done} Of ${list.length}…` : `Save ${n}`}</button></>}>
      {fails ? <>
        <p className="bulk-msg" role="status">{list.length - fails.length} saved. {fails.length} didn&apos;t:</p>
        <ul className="bulk-fails">{fails.map((f, i) => <li key={i}><b className="ell">{f.name}</b><span>{f.reason}</span></li>)}</ul>
      </> : <>
        <div className="field-row">
          <label className="fl" htmlFor="bulk-att-folder">Save To {fo.singular}</label>
          <FolderPicker id="bulk-att-folder" value={folder} onChange={setFolder} folders={folders} newName={newName} setNewName={setNewName} />
        </div>
        {skipped > 0 && <p className="note">{skipped} cloud {skipped === 1 ? "link" : "links"} skipped (open in Outlook).</p>}
      </>}
    </Modal>
  );
}
