"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Drawer } from "@/components/ui/Drawer";
import { useToast } from "@/components/ui/Toast";
import { DeleteConfirm } from "@/components/ui/DeleteConfirm";
import { EmailFrame } from "@/components/crm/CommunicationsPanel";
import { term } from "@/lib/terms";
import { groupItems, textToHtml } from "@/lib/comms";

export type LoggedComm = {
  id: string; kind: "email" | "meeting"; outlook_id: string; subject: string | null; from_name: string | null; from_email: string | null;
  to_text: string | null; occurred_at: string | null; body_html: string | null; preview: string | null; web_link: string | null; meeting_id: string | null; created_at: string;
};

const fmtDay = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" }) : "—");
const fmtWhen = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-US", { weekday: "short", month: "short", day: "2-digit", year: "numeric", hour: "numeric", minute: "2-digit" }) : "—");

/** Engagement → Communications tab: the emails and meetings logged here, with the saved copy. */
export function EngagementComms({ rows, engagementId }: { rows: LoggedComm[]; engagementId: string }) {
  const [open, setOpen] = useState<LoggedComm | null>(null);
  const eng = term("engagement"), comm = term("communication"), mt = term("meeting"), ct = term("contact");
  const list = rows.map((r) => ({ ...r, at: r.occurred_at ?? r.created_at }));

  return (
    <>
      <div className="toolbar" style={{ alignItems: "center" }}>
        <p className="note grow" style={{ margin: 0 }}>Emails and {mt.inSentencePlural} logged to this {eng.inSentence} from a {ct.inSentence}&apos;s Recent {comm.plural}. Copies stay here even if they&apos;re deleted from Outlook.</p>
      </div>
      {!list.length ? <div className="empty-state"><b>Nothing logged yet</b><span>Open a {ct.inSentence} or {term("company").inSentence}, go to Recent {comm.plural}, pick an email or {mt.inSentence}, and use Log To {eng.singular}.</span></div> : (
        <section className="card"><div className="cm-list">
          {groupItems(list).map((g) => (
            <div key={g.group} className="cm-list">
              <div className="cm-grp">{g.group}</div>
              {g.items.map((r) => {
                const dir = r.kind === "meeting" ? "meeting" : "received";
                return (
                  <button key={r.id} className="cm-item" onClick={() => setOpen(r)}>
                    <span className={`cm-ico ${dir}`} aria-label={r.kind === "meeting" ? mt.singular : "Email"}>{r.kind === "meeting" ? "▦" : "✉"}</span>
                    <span className="cm-it">
                      <b className="ell" title={r.subject ?? ""}>{r.subject || "(No Subject)"}</b>
                      <span className="cm-who ell">{r.kind === "meeting" ? `Organizer: ${r.from_name || r.from_email || "—"}` : `From ${r.from_name || r.from_email || "Unknown"}`}{r.to_text ? ` → ${r.to_text}` : ""}</span>
                      {r.preview && <span className="cm-prev ell">{r.preview}</span>}
                    </span>
                    <span className="cm-ir"><span>{fmtDay(r.occurred_at)}</span>{r.kind === "meeting" && <span className="pill p-vio">{mt.singular}</span>}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div></section>
      )}
      {open && <CommDrawer row={open} engagementId={engagementId} onClose={() => setOpen(null)} />}
    </>
  );
}

/** The saved copy of one logged email or meeting, with Open In Outlook and Remove From Engagement. */
export function CommDrawer({ row, engagementId, onClose }: { row: LoggedComm; engagementId: string; onClose: () => void }) {
  const router = useRouter(); const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const eng = term("engagement"), mt = term("meeting");
  const remove = (r: LoggedComm) => fetch(`/api/microsoft/log?id=${encodeURIComponent(r.id)}`, { method: "DELETE" }).then((x) => x.json() as Promise<{ ok: boolean; error?: string }>).catch(() => ({ ok: false, error: "Network error." }));
  return (
    <Drawer title={row.subject || "(No Subject)"} onClose={onClose}
      headerExtra={<span className={`pill ${row.kind === "meeting" ? "p-vio" : "p-info"}`}>{row.kind === "meeting" ? mt.singular : "Email"}</span>}
      footer={<div className="cm-foot"><div className="cm-acts">
        {row.kind === "meeting" && row.meeting_id && <Link className="btn sm" href={`/engagements/${engagementId}?tab=activity&f=meeting`}>Open {mt.singular}</Link>}
        {row.web_link && <a className="btn sm" href={row.web_link} target="_blank" rel="noreferrer">Open In Outlook ↗</a>}
        <button className="btn sm" onClick={() => setConfirm(true)}>Remove From {eng.singular}</button>
      </div></div>}>
      <div className="cm-meta">
        <span>{row.kind === "meeting" ? "Organizer" : "From"}</span><b>{[row.from_name, row.from_email && `<${row.from_email}>`].filter(Boolean).join(" ") || "—"}</b>
        <span>{row.kind === "meeting" ? "Who" : "To"}</span><b>{row.to_text || "—"}</b>
        <span>{row.kind === "meeting" ? "When" : "Date"}</span><b>{fmtWhen(row.occurred_at)}</b>
      </div>
      {row.body_html ? <EmailFrame html={row.body_html} title={row.subject ?? "Email"} />
        : row.preview ? <><div className="paper cm-paper"><iframe title="Preview" sandbox="" srcDoc={`<body style="font:14px/1.55 Arial,sans-serif;padding:16px;margin:0">${textToHtml(row.preview)}</body>`} /></div>
          <p className="note">Only a short preview was kept{row.kind === "email" ? " (\"Keep a copy of the text\" was off)" : ""}.</p></>
        : <p className="note">No text was kept.</p>}
      {confirm && <DeleteConfirm table="logged_communications" id={row.id} name={row.subject || "(No Subject)"} verb="Remove"
        note={`It stays in Outlook. Only the copy kept on this ${eng.inSentence}${row.kind === "meeting" ? ` (and its ${mt.inSentence} record)` : ""} is removed.`}
        onConfirm={() => remove(row)} onClose={() => setConfirm(false)}
        onDeleted={() => { setConfirm(false); toast(`Removed From ${eng.singular}`); onClose(); router.refresh(); }} />}
    </Drawer>
  );
}
