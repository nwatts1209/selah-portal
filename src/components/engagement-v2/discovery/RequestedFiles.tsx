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
import { addFileRequest, fileLink, remindFileRequests, setFileRequestStatus } from "@/lib/portalAdminActions";
import { Picker } from "@/components/ui/Picker";
import { FILE_STATE, fileReqState } from "@/lib/engagement-v2/discovery";
import { term } from "@/lib/terms";
import { fmtDate } from "@/lib/types";

/** Discovery → Requested Files: what was asked of the client, what came back, and + Request A File. */
type Person = { id: string; name: string; portal: boolean };
export function RequestedFiles({ engagementId, companyId, requests, files, askable, primaryId, asking, setAsking }: {
  engagementId: string; companyId: string; requests: FileRequest[]; files: { id: string; name: string }[]; askable: Person[]; primaryId: string | null;
  asking: boolean; setAsking: (v: boolean) => void;
}) {
  const router = useRouter(); const toast = useToast(); const Fl = term("file");
  const [busy, setBusy] = useState("");
  const noun = { singular: `${Fl.singular} Request`, plural: `${Fl.singular} Requests` };
  const got = requests.filter((r) => r.status === "received").length, live = requests.filter((r) => r.status !== "cancelled").length;
  const unsent = requests.filter((r) => r.status === "not_sent").length;
  const rows = [...requests].sort((a, b) => Number(a.status === "cancelled") - Number(b.status === "cancelled") || a.sort - b.sort);
  const who = (r: FileRequest) => askable.find((x) => x.id === r.contact_id)?.name ?? "";
  const many = (n: number) => (n === 1 ? "Request" : `${n} Requests`);

  /** "open" sends a not-sent request (or reopens a cancelled one); "cancelled" cancels. */
  async function set(ids: string[], s: "open" | "cancelled", verb?: string) {
    setBusy(ids.join());
    let n = 0, err = "";
    for (const id of ids) { const r = await setFileRequestStatus(id, s); if (r.ok) n++; else err = r.error; }
    setBusy("");
    if (err && !n) { toast(err, true); return false; }
    toast(`${many(n)} ${verb ?? (s === "cancelled" ? "Cancelled" : "Reopened")}`); router.refresh(); return true;
  }
  async function remind(ids: string[]) {
    setBusy(ids.join());
    const r = await remindFileRequests(ids);
    setBusy("");
    if (!r.ok) { toast(r.error, true); return false; }
    toast(`Reminder Sent For ${many(r.count)}`); router.refresh(); return true;
  }
  const sentLine = (r: FileRequest) => r.status === "not_sent" ? "Not Sent Yet" : [r.sent_at ? `Sent ${fmtDate(r.sent_at)}` : `Asked ${fmtDate(r.created_at)}`, r.reminded_at ? `Reminded ${fmtDate(r.reminded_at)}` : ""].filter(Boolean).join(" · ");
  async function open(fileId: string) {
    const r = await fileLink(fileId);
    if (!r.ok) return toast(r.error, true);
    window.open(r.url, "_blank", "noopener");
  }

  return (
    <section className="card dv-files" aria-label={`Requested ${Fl.plural}`}>
      <div className="c-h"><span className="dot" /><h3 className="fit">Requested {Fl.plural}</h3>
        <span className="meta">{got} Of {live} Received</span>
        <Help label={`About Requested ${Fl.plural}`}>A sent request shows on the client&apos;s To-Do in the portal until they upload it. &quot;Not Sent&quot; ones stay here until you send them. Remind posts a short note in the client&apos;s portal Messages.</Help>
        <span className="dv-sp" />
        {unsent > 0 && <button type="button" className="btn sm" disabled={!!busy} onClick={() => set(requests.filter((r) => r.status === "not_sent").map((r) => r.id), "open", "Sent")}><Icon name="mail" />Send {unsent} Not Sent</button>}
        <button type="button" className="btn sm" onClick={() => setAsking(true)}><Icon name="plus" />Request A {Fl.singular}</button>
      </div>
      <DataTable tableKey="discovery-file-requests" rows={rows} empty="Nothing requested yet."
        bulk={{ table: "file_requests", noun, nameOf: (r) => r.label, noEdit: true,
          buttons: (h) => [
            { label: "Send", icon: <Icon name="mail" />, disabled: !h.rows.some((r) => r.status === "not_sent"), onSelect: async () => { if (await set(h.rows.filter((r) => r.status === "not_sent").map((r) => r.id), "open", "Sent")) h.clear(); } },
            { label: "Remind", icon: <Icon name="bell" />, disabled: !h.rows.some((r) => r.status === "open"), onSelect: async () => { if (await remind(h.rows.filter((r) => r.status === "open").map((r) => r.id))) h.clear(); } },
            { label: "Cancel", icon: <Icon name="close" />, disabled: !h.rows.some((r) => r.status === "open" || r.status === "not_sent"), onSelect: async () => { if (await set(h.rows.filter((r) => r.status === "open" || r.status === "not_sent").map((r) => r.id), "cancelled")) h.clear(); } },
            { label: "Reopen", icon: <Icon name="refresh" />, disabled: !h.rows.some((r) => r.status === "cancelled"), onSelect: async () => { if (await set(h.rows.filter((r) => r.status === "cancelled").map((r) => r.id), "open")) h.clear(); } },
          ] }}
        columns={[
          { key: "label", label: Fl.singular, width: 3, text: (r) => r.label, render: (r) => <b className={r.status === "cancelled" ? "dv-struck" : ""}>{r.label}</b> },
          { key: "status", label: "Status", width: 1.2, text: (r) => FILE_STATE[fileReqState(r)].label, sortValue: (r) => ["notSent", "waiting", "received", "cancelled"].indexOf(fileReqState(r)),
            render: (r) => <span className={`pill ${FILE_STATE[fileReqState(r)].pill}`}>{FILE_STATE[fileReqState(r)].label}</span> },
          { key: "contact", label: "For", width: 1.2, text: who, render: (r) => <span className="ell" title={who(r)}>{who(r) || "—"}</span> },
          { key: "sent_at", label: "Sent", width: 1.4, text: sentLine, sortValue: (r) => r.sent_at ?? "", render: (r) => <span className="mono ell" title={sentLine(r)}>{sentLine(r)}</span> },
          { key: "received_at", label: "Received", width: 1, text: (r) => (r.received_at ? fmtDate(r.received_at) : "—"), sortValue: (r) => r.received_at ?? "", render: (r) => <span className="mono">{r.received_at ? fmtDate(r.received_at) : "—"}</span> },
          { key: "act", label: "Action", width: 1.5, text: () => "", render: (r) => (
            <span className="dv-facts" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
              {r.status === "received" && r.file_id ? <button type="button" className="btn sm ghost" onClick={() => open(r.file_id!)} title={files.find((f) => f.id === r.file_id)?.name ?? `Open ${Fl.singular}`}><Icon name="eye" />View</button>
                : r.status === "cancelled" ? <button type="button" className="btn sm ghost" disabled={busy === r.id} onClick={() => set([r.id], "open")}>Reopen</button>
                : r.status === "not_sent" ? <><button type="button" className="btn sm ghost" disabled={busy === r.id} onClick={() => set([r.id], "open", "Sent")}><Icon name="mail" />Send</button>
                  <ActionMenu label={`Actions For "${r.label}"`} items={[{ label: "Cancel Request", icon: <Icon name="close" />, onSelect: () => set([r.id], "cancelled") }]} /></>
                : r.status === "open" ? <><button type="button" className="btn sm ghost" disabled={busy === r.id} onClick={() => remind([r.id])} title={r.reminded_at ? `Last Reminded ${fmtDate(r.reminded_at)}` : "Posts a reminder in the client's portal Messages"}><Icon name="bell" />Remind</button>
                  <ActionMenu label={`Actions For "${r.label}"`} items={[{ label: "Cancel Request", icon: <Icon name="close" />, onSelect: () => set([r.id], "cancelled") }]} /></> : null}
            </span>) },
        ]} />
      {asking && <RequestFileModal engagementId={engagementId} companyId={companyId} askable={askable} primaryId={primaryId} onClose={() => setAsking(false)} />}
    </section>
  );
}

/** + Request A File: what you need, who it's for, and send now (shows on their To-Do) or save it to send later. */
function RequestFileModal({ engagementId, companyId, askable, primaryId, onClose }: { engagementId: string; companyId: string; askable: Person[]; primaryId: string | null; onClose: () => void }) {
  const router = useRouter(); const toast = useToast(); const Fl = term("file");
  const [label, setLabel] = useState("");
  const [contact, setContact] = useState<string | null>(askable.some((x) => x.id === primaryId) ? primaryId : null);
  const [busy, setBusy] = useState<"" | "send" | "save">("");
  async function go(send: boolean) {
    if (!label.trim()) return;
    setBusy(send ? "send" : "save");
    const r = await addFileRequest(companyId, engagementId, label, { send, contactId: contact });
    setBusy("");
    if (!r.ok) return toast(r.error, true);
    toast(send ? "Requested. It shows on the client's To-Do." : "Saved. Send it when you're ready."); router.refresh(); onClose();
  }
  const pick = askable.find((x) => x.id === contact);
  return (
    <Modal title={`Request A ${Fl.singular}`} onClose={onClose} initialFocus="#dv-freq" footer={<>
      <button type="button" className="btn" onClick={onClose}>Cancel</button>
      <button type="button" className="btn" disabled={!label.trim() || !!busy} onClick={() => go(false)}>{busy === "save" ? "Saving…" : "Save, Send Later"}</button>
      <button type="button" className="btn primary" disabled={!label.trim() || !!busy} onClick={() => go(true)}><Icon name="mail" />{busy === "send" ? "Sending…" : "Send Now"}</button></>}>
      <form className="field-row" onSubmit={(e) => { e.preventDefault(); go(true); }}>
        <label className="fl" htmlFor="dv-freq">What Do You Need?</label>
        <input id="dv-freq" className="inp" value={label} maxLength={200} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Last 3 phone bills" />
      </form>
      <div className="field-row">
        <label className="fl" htmlFor="dv-freq-who">Who Is It For?</label>
        <Picker id="dv-freq-who" value={contact} onChange={(x) => setContact(x ?? null)} emptyLabel="— Anyone At The Company —" placeholder="Search or choose…"
          options={askable.map((x) => ({ value: x.id, label: x.name, sub: x.portal ? "Has Portal Access" : "Not Invited Yet" }))} />
        {pick && !pick.portal && <span className="note">{pick.name} isn&apos;t invited to the portal yet, so they won&apos;t see it until they are.</span>}
      </div>
    </Modal>
  );
}
