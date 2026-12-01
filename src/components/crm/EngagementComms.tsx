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
  const router = useRouter(); const toast = useToast();
  const eng = term("engagement"), comm = term("communication"), mt = term("meeting"), ct = term("contact");
  const list = rows.map((r) => ({ ...r, at: r.occurred_at ?? r.created_at }));

  const [confirm, setConfirm] = useState(false);
  const remove = (r: LoggedComm) => fetch(`/api/microsoft/log?id=${encodeURIComponent(r.id)}`, { method: "DELETE" }).then((x) => x.json() as Promise<{ ok: boolean; error?: string }>).catch(() => ({ ok: false, error: "Network error." }));

  return (
    <>
      <div className="toolbar" style={{ alignItems: "center" }}>
        <p className="note grow" style={{ margin: 0 }}>Emails and {mt.inSentencePlural} logged to this {eng.inSentence} from a {ct.inSentence}&apos;s Recent {comm.plural}. Logged {mt.inSentencePlural} also show under {mt.plural} &amp; Transcripts. Copies stay here even if they&apos;re deleted from Outlook.</p>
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
      {open && (
        <Drawer title={open.subject || "(No Subject)"} onClose={() => setOpen(null)}
          headerExtra={<span className={`pill ${open.kind === "meeting" ? "p-vio" : "p-info"}`}>{open.kind === "meeting" ? mt.singular : "Email"}</span>}
          footer={<div className="cm-foot"><div className="cm-acts">
            {open.kind === "meeting" && open.meeting_id && <Link className="btn sm" href={`/engagements/${engagementId}?tab=meetings`}>Open In {mt.plural} &amp; Transcripts</Link>}
            {open.web_link && <a className="btn sm" href={open.web_link} target="_blank" rel="noreferrer">Open In Outlook ↗</a>}
            <button className="btn sm" onClick={() => setConfirm(true)}>Remove From {eng.singular}</button>
          </div></div>}>
          <div className="cm-meta">
            <span>{open.kind === "meeting" ? "Organizer" : "From"}</span><b>{[open.from_name, open.from_email && `<${open.from_email}>`].filter(Boolean).join(" ") || "—"}</b>
            <span>{open.kind === "meeting" ? "Who" : "To"}</span><b>{open.to_text || "—"}</b>
            <span>{open.kind === "meeting" ? "When" : "Date"}</span><b>{fmtWhen(open.occurred_at)}</b>
          </div>
          {open.body_html ? <EmailFrame html={open.body_html} title={open.subject ?? "Email"} />
            : open.preview ? <><div className="paper cm-paper"><iframe title="Preview" sandbox="" srcDoc={`<body style="font:14px/1.55 Arial,sans-serif;padding:16px;margin:0">${textToHtml(open.preview)}</body>`} /></div>
              <p className="note">Only a short preview was kept{open.kind === "email" ? " (\"Keep a copy of the text\" was off)" : ""}.</p></>
            : <p className="note">No text was kept.</p>}
          {confirm && <DeleteConfirm table="logged_communications" id={open.id} name={open.subject || "(No Subject)"} verb="Remove"
            note={`It stays in Outlook. Only the copy kept on this ${eng.inSentence}${open.kind === "meeting" ? ` (and its ${mt.inSentence} record)` : ""} is removed.`}
            onConfirm={() => remove(open)} onClose={() => setConfirm(false)}
            onDeleted={() => { setConfirm(false); toast(`Removed From ${eng.singular}`); setOpen(null); router.refresh(); }} />}
        </Drawer>
      )}
    </>
  );
}
