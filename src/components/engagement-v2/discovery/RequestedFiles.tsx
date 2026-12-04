"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ActionMenu } from "@/components/ui/ActionMenu";
import { DataTable } from "@/components/ui/DataTable";
import { Help } from "@/components/ui/Help";
import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import type { FileRequest } from "@/components/portal-admin/PortalPanels";
import { addFileRequest, fileLink, setFileRequestStatus } from "@/lib/portalAdminActions";
import { FILE_STATE, fileReqState } from "@/lib/engagement-v2/discovery";
import { term } from "@/lib/terms";
import { fmtDate } from "@/lib/types";

/** Discovery → Requested Files: what was asked of the client, what came back, and + Request A File. */
export function RequestedFiles({ engagementId, companyId, requests, files, asking, setAsking }: {
  engagementId: string; companyId: string; requests: FileRequest[]; files: { id: string; name: string }[];
  asking: boolean; setAsking: (v: boolean) => void;
}) {
  const router = useRouter(); const toast = useToast(); const Fl = term("file");
  const [busy, setBusy] = useState("");
  const noun = { singular: `${Fl.singular} Request`, plural: `${Fl.singular} Requests` };
  const got = requests.filter((r) => r.status === "received").length, live = requests.filter((r) => r.status !== "cancelled").length;
  const rows = [...requests].sort((a, b) => Number(a.status === "cancelled") - Number(b.status === "cancelled") || a.sort - b.sort);

  async function set(ids: string[], s: "open" | "cancelled") {
    setBusy(ids.join());
    let n = 0, err = "";
    for (const id of ids) { const r = await setFileRequestStatus(id, s); if (r.ok) n++; else err = r.error; }
    setBusy("");
    if (err && !n) { toast(err, true); return false; }
    toast(s === "cancelled" ? `${n === 1 ? "Request" : `${n} Requests`} Cancelled` : `${n === 1 ? "Request" : `${n} Requests`} Reopened`); router.refresh(); return true;
  }
  async function open(fileId: string) {
    const r = await fileLink(fileId);
    if (!r.ok) return toast(r.error, true);
    window.open(r.url, "_blank", "noopener");
  }

  return (
    <section className="card dv-files" aria-label={`Requested ${Fl.plural}`}>
      <div className="c-h"><span className="dot" /><h3 className="fit">Requested {Fl.plural}</h3>
        <span className="meta">{got} Of {live} Received</span>
        <Help label={`About Requested ${Fl.plural}`}>Each request shows on the client&apos;s To-Do in the portal until they upload it.</Help>
        <span className="dv-sp" />
        <button type="button" className="btn sm" onClick={() => setAsking(true)}><Icon name="plus" />Request A {Fl.singular}</button>
      </div>
      <DataTable tableKey="discovery-file-requests" rows={rows} empty="Nothing requested yet."
        bulk={{ table: "file_requests", noun, nameOf: (r) => r.label, noEdit: true,
          buttons: (h) => [
            { label: "Cancel", icon: <Icon name="close" />, disabled: !h.rows.some((r) => r.status === "open"), onSelect: async () => { if (await set(h.rows.filter((r) => r.status === "open").map((r) => r.id), "cancelled")) h.clear(); } },
            { label: "Reopen", icon: <Icon name="refresh" />, disabled: !h.rows.some((r) => r.status === "cancelled"), onSelect: async () => { if (await set(h.rows.filter((r) => r.status === "cancelled").map((r) => r.id), "open")) h.clear(); } },
          ] }}
        columns={[
          { key: "label", label: Fl.singular, width: 3, text: (r) => r.label, render: (r) => <b className={r.status === "cancelled" ? "dv-struck" : ""}>{r.label}</b> },
          { key: "status", label: "Status", width: 1.2, text: (r) => FILE_STATE[fileReqState(r)].label, sortValue: (r) => ["waiting", "received", "cancelled"].indexOf(fileReqState(r)),
            render: (r) => <span className={`pill ${FILE_STATE[fileReqState(r)].pill}`}>{FILE_STATE[fileReqState(r)].label}</span> },
          { key: "created_at", label: "Asked", width: 1, text: (r) => fmtDate(r.created_at), sortValue: (r) => r.created_at, render: (r) => <span className="mono">{fmtDate(r.created_at)}</span> },
          { key: "received_at", label: "Received", width: 1, text: (r) => (r.received_at ? fmtDate(r.received_at) : "—"), sortValue: (r) => r.received_at ?? "", render: (r) => <span className="mono">{r.received_at ? fmtDate(r.received_at) : "—"}</span> },
          { key: "act", label: "Action", width: 1.1, text: () => "", render: (r) => (
            <span className="dv-facts" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
              {r.status === "received" && r.file_id ? <button type="button" className="btn sm ghost" onClick={() => open(r.file_id!)} title={files.find((f) => f.id === r.file_id)?.name ?? `Open ${Fl.singular}`}><Icon name="eye" />View</button>
                : r.status === "cancelled" ? <button type="button" className="btn sm ghost" disabled={busy === r.id} onClick={() => set([r.id], "open")}>Reopen</button>
                : r.status === "open" ? <ActionMenu label={`Actions For "${r.label}"`} items={[{ label: "Cancel Request", icon: <Icon name="close" />, onSelect: () => set([r.id], "cancelled") }]} /> : null}
            </span>) },
        ]} />
      {asking && <RequestFileModal engagementId={engagementId} companyId={companyId} onClose={() => setAsking(false)} />}
    </section>
  );
}

/** + Request A File: one line, shows on the client's To-Do right away. */
function RequestFileModal({ engagementId, companyId, onClose }: { engagementId: string; companyId: string; onClose: () => void }) {
  const router = useRouter(); const toast = useToast(); const Fl = term("file");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  async function go() {
    if (!label.trim()) return;
    setBusy(true);
    const r = await addFileRequest(companyId, engagementId, label);
    setBusy(false);
    if (!r.ok) return toast(r.error, true);
    toast("Requested. It shows on the client's To-Do."); router.refresh(); onClose();
  }
  return (
    <Modal title={`Request A ${Fl.singular}`} onClose={onClose} footer={<>
      <button type="button" className="btn" onClick={onClose}>Cancel</button>
      <button type="button" className="btn primary" disabled={!label.trim() || busy} onClick={go}><Icon name="plus" />{busy ? "Requesting…" : "Request"}</button></>}>
      <form className="field-row" onSubmit={(e) => { e.preventDefault(); go(); }}>
        <label className="fl" htmlFor="dv-freq">What Do You Need?</label>
        <input id="dv-freq" className="inp" value={label} maxLength={200} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Last 3 phone bills" />
      </form>
    </Modal>
  );
}
