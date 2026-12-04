"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Help } from "@/components/ui/Help";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { term } from "@/lib/terms";
import { fmtDate, fmtDateTime, type FileRow } from "@/lib/types";
import { saveClientStatus } from "@/lib/questionActions";
import { addFileRequest, fileLink, markPortalMessagesRead, sendPortalMessage, setFileRequestStatus, setFileShared } from "@/lib/portalAdminActions";
import "./portal-admin.css";

export type FileRequest = { id: string; engagement_id: string | null; company_id: string; label: string; status: "not_sent" | "open" | "received" | "cancelled"; file_id: string | null; sort: number; created_at: string; received_at: string | null;
  /** Who it is for, when it went to the client, and the last reminder. */
  contact_id?: string | null; sent_at?: string | null; reminded_at?: string | null };
export type PortalMessage = { id: string; company_id: string; engagement_id: string | null; sender: "client" | "selah" | "system"; author_name: string | null; body: string; file_ids: string[]; client_read_at: string | null; admin_read_at: string | null; created_at: string };

export const SHARED = "Shared With Client";

/** Engagement overview tile: the two lines the client reads under their tracker. */
export function ClientStatusBox({ engagementId, now: n0, next: x0 }: { engagementId: string; now: string | null; next: string | null }) {
  const [now, setNow] = useState(n0 ?? ""), [next, setNext] = useState(x0 ?? "");
  const [busy, setBusy] = useState(false);
  const router = useRouter(); const toast = useToast();
  const changed = now !== (n0 ?? "") || next !== (x0 ?? "");
  async function save() {
    setBusy(true);
    const r = await saveClientStatus(engagementId, now, next);
    setBusy(false);
    if (!r.ok) return toast(r.error, true);
    toast("Saved. The client sees it now."); router.refresh();
  }
  return (
    <div className="cs-box">
      <div className="form-grid">
        <div className="field-row"><label className="fl" htmlFor="cs-now">Now</label><input id="cs-now" className="inp" maxLength={200} value={now} onChange={(e) => setNow(e.target.value)} placeholder="We're reviewing your bills" /></div>
        <div className="field-row"><label className="fl" htmlFor="cs-next">Next</label><input id="cs-next" className="inp" maxLength={200} value={next} onChange={(e) => setNext(e.target.value)} placeholder="Findings meeting · Dec 14" /></div>
      </div>
      {(now || next) && <div className="cs-prev" aria-label="Preview">{now && <span><b>Now:</b> {now}</span>}{next && <span><b>Next:</b> {next}</span>}</div>}
      <div className="ql-acts"><button type="button" className="btn sm primary" onClick={save} disabled={!changed || busy}><Icon name="check" />{busy ? "Saving…" : "Save"}</button></div>
    </div>
  );
}

/** Files tab: ask the client for files; shows what came back. */
export function FileRequests({ companyId, engagementId, requests, files }: { companyId: string; engagementId: string | null; requests: FileRequest[]; files: FileRow[] }) {
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState("");
  const router = useRouter(); const toast = useToast(); const F = term("file");
  async function add() {
    if (!label.trim()) return;
    setBusy("add");
    const r = await addFileRequest(companyId, engagementId, label);
    setBusy("");
    if (!r.ok) return toast(r.error, true);
    setLabel(""); toast("Requested. It shows on the client's To-Do."); router.refresh();
  }
  async function set(id: string, s: "open" | "cancelled") {
    const sending = s === "open" && requests.find((x) => x.id === id)?.status === "not_sent";
    setBusy(id);
    const r = await setFileRequestStatus(id, s);
    setBusy("");
    if (!r.ok) return toast(r.error, true);
    toast(s === "cancelled" ? "Request Cancelled" : sending ? "Request Sent" : "Request Reopened"); router.refresh();
  }
  async function open(fileId: string) {
    const r = await fileLink(fileId);
    if (!r.ok) return toast(r.error, true);
    window.open(r.url, "_blank", "noopener");
  }
  const shown = [...requests].sort((a, b) => Number(a.status === "cancelled") - Number(b.status === "cancelled") || a.sort - b.sort);
  return (
    <div>
      {shown.length === 0 ? <p className="note" style={{ margin: 0 }}>Nothing requested yet.</p> : <div className="fr-list">
        {shown.map((r) => { const f = r.file_id ? files.find((x) => x.id === r.file_id) : null; return (
          <div key={r.id} className="fr-row">
            <div style={{ minWidth: 0 }}>
              <div className="t" title={r.label} style={r.status === "cancelled" ? { textDecoration: "line-through", opacity: 0.6 } : undefined}>{r.label}</div>
              <div className="s">{r.status === "received" ? <>Received {fmtDate(r.received_at)}{r.file_id && <> · <button type="button" className="linkbtn" onClick={() => open(r.file_id!)}>{f?.name ?? `Open ${F.singular}`}</button></>}</> : `Asked ${fmtDate(r.created_at)}`}</div>
            </div>
            <span className={`pill ${r.status === "received" ? "p-done" : r.status === "open" ? "p-att" : r.status === "not_sent" ? "p-info" : "p-mute"}`}>{r.status === "received" ? "Received" : r.status === "open" ? "Waiting" : r.status === "not_sent" ? "Not Sent" : "Cancelled"}</span>
            {r.status === "received" ? <span /> : <button type="button" className="btn sm ghost" disabled={busy === r.id} onClick={() => set(r.id, r.status === "open" ? "cancelled" : "open")}>{r.status === "open" ? "Cancel" : r.status === "not_sent" ? "Send" : "Reopen"}</button>}
          </div>
        ); })}
      </div>}
      <form className="fr-add" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <label className="sr-only" htmlFor="fr-new">What Do You Need?</label>
        <input id="fr-new" className="inp" value={label} maxLength={200} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Last 3 Verizon bills" />
        <button type="submit" className="btn primary" disabled={!label.trim() || busy === "add"}><Icon name="plus" />Request</button>
      </form>
    </div>
  );
}

/** Files tab: one switch per file to share it with the client (or keep it internal). */
export function SharedFiles({ files }: { files: FileRow[] }) {
  const [busy, setBusy] = useState("");
  const router = useRouter(); const toast = useToast(); const F = term("file");
  async function flip(f: FileRow) {
    setBusy(f.id);
    const r = await setFileShared(f.id, f.visibility !== SHARED);
    setBusy("");
    if (!r.ok) return toast(r.error, true);
    toast(f.visibility === SHARED ? "Now Internal Only" : "Shared With The Client"); router.refresh();
  }
  if (!files.length) return <p className="note" style={{ margin: 0 }}>No {F.inSentencePlural} yet.</p>;
  return (
    <div className="fr-list">
      {files.map((f) => { const on = f.visibility === SHARED; return (
        <div key={f.id} className="fr-row">
          <div style={{ minWidth: 0 }}><div className="t" title={f.name}>{f.name}</div><div className="s">{[f.file_role === "Client Upload" ? "From The Client" : f.file_role, fmtDate(f.created_at)].filter(Boolean).join(" · ")}</div></div>
          <span className="share-sw">{on ? "Shared" : "Internal"}</span>
          <button type="button" className={`switch ${on ? "on" : ""}`} role="switch" aria-checked={on} aria-label={`Share ${f.name} With Client`} disabled={busy === f.id} onClick={() => flip(f)} />
        </div>
      ); })}
    </div>
  );
}

/** Company Messages tab: the client's thread, from Selah's side. Opening it marks the client's messages read. */
export function PortalMessages({ companyId, messages, clientName, engagements }: { companyId: string; messages: PortalMessage[]; clientName: string; engagements: { id: string; name: string }[] }) {
  const [body, setBody] = useState("");
  const [eng, setEng] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter(); const toast = useToast(); const M = term("message");
  const end = useRef<HTMLDivElement>(null);
  const firstUnread = messages.find((m) => m.sender !== "selah" && !m.admin_read_at)?.id;
  useEffect(() => { if (firstUnread) markPortalMessagesRead(companyId).then(() => router.refresh()); }, [companyId, firstUnread, router]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [messages.length]);
  const engName = new Map(engagements.map((e) => [e.id, e.name]));
  async function send() {
    if (!body.trim()) return;
    setBusy(true);
    const r = await sendPortalMessage(companyId, body, eng || null);
    setBusy(false);
    if (!r.ok) return toast(r.error, true);
    setBody(""); toast("Sent"); router.refresh();
  }
  return (
    <section className="card pm-card" style={{ "--c": "var(--sl-blue-soft)" } as React.CSSProperties}>
      <div className="c-h" style={{ margin: 0 }}><span className="dot" /><h3>{M.plural} With {clientName}</h3>
        <Help label={`About ${M.plural}`}>What the client sees under {M.plural} in their portal. Replies show there right away.</Help></div>
      <div className="pm-thread" role="log" aria-label={`${M.plural} With ${clientName}`}>
        {messages.length === 0 && <p className="note" style={{ margin: 0, alignSelf: "center" }}>No {M.inSentencePlural} yet.</p>}
        {messages.map((m) => (
          <div key={m.id} style={{ display: "contents" }}>
            {m.id === firstUnread && <span className="pm-new">New</span>}
            <div className={`pm-msg ${m.sender === "selah" ? "mine" : m.sender === "system" ? "sys" : ""}`}>
              <div className="pm-bub">{m.sender === "system" ? <><Icon name="check" size={15} /> {m.body}</> : m.body}</div>
              <small>{[m.sender === "system" ? null : m.author_name, fmtDateTime(m.created_at), m.engagement_id ? engName.get(m.engagement_id) : null,
                m.sender === "selah" ? (m.client_read_at ? "Seen" : "Not Seen Yet") : null].filter(Boolean).join(" · ")}</small>
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>
      <form className="pm-reply" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <label className="sr-only" htmlFor="pm-body">Reply</label>
        <textarea id="pm-body" className="inp" value={body} maxLength={5000} onChange={(e) => setBody(e.target.value)} placeholder={`Write to ${clientName}…`}
          onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } }} />
        {engagements.length > 0 && <><label className="sr-only" htmlFor="pm-eng">About</label>
          <select id="pm-eng" className="sel" style={{ width: "auto", maxWidth: 220 }} value={eng} onChange={(e) => setEng(e.target.value)}>
            <option value="">General</option>{engagements.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select></>}
        <button type="submit" className="btn primary" disabled={!body.trim() || busy}><Icon name="mail" />{busy ? "Sending…" : "Send"}</button>
      </form>
    </section>
  );
}
