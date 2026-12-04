"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { RecordForm } from "@/components/ui/RecordForm";
import { useToast } from "@/components/ui/Toast";
import { AttachmentList, FILE_ROLES } from "./AttachmentList";
import { FORMS } from "@/lib/forms";
import { uploadFiles, guessRole } from "@/lib/upload";
import type { FileRow, Meeting, PickLists } from "@/lib/types";
import { fmtTime } from "@/lib/types";
import { term } from "@/lib/terms";

/** Meetings with their Plaud recordings, raw transcripts and cleaned summaries. */
export function MeetingsPanel({ meetings, files, engagementId, companyId, pickLists, userName }: {
  meetings: Meeting[]; files: FileRow[]; engagementId: string | null; companyId: string; pickLists: PickLists; userName: string;
}) {
  const [form, setForm] = useState<Meeting | "new" | null>(null);
  return (
    <div>
      <div className="toolbar" style={{ alignItems: "center" }}>
        <p className="note grow" style={{ margin: 0 }}>Upload the voice recording, the full transcript, the cleaned-up summary, or any combination. Click any {term("file").inSentence} to play or read it right here.</p>
        <button className="btn primary shimmer" onClick={() => setForm("new")}><Icon name="plus" />Add {term("meeting").singular}</button>
      </div>
      {!meetings.length && <div className="empty-state">No {term("meeting").inSentencePlural} yet. Add one, then upload its recording and transcripts.</div>}
      <div className="mtg">{meetings.map((m) => <MeetingCard key={m.id} m={m} files={files.filter((f) => f.meeting_id === m.id)} onEdit={() => setForm(m)} engagementId={engagementId} companyId={companyId} userName={userName} />)}</div>
      {form && <RecordForm table="engagement_meetings" title={form === "new" ? `Add ${term("meeting").singular}` : `Edit: ${form.title}`} fields={FORMS.engagement_meetings}
        initial={(form === "new" ? { status: "Scheduled", meeting_type: "Discovery Call" } : form) as unknown as Record<string, unknown> & { id?: string }}
        fixed={{ engagement_id: engagementId, company_id: companyId }} ctx={{ pickLists }} deletable={form !== "new"} onClose={() => setForm(null)} />}
    </div>
  );
}

/** One meeting: details, summary, and its recording / transcript files (upload or drop). */
export function MeetingCard({ m, files, onEdit, engagementId, companyId, userName }: { m: Meeting; files: FileRow[]; onEdit: () => void; engagementId: string | null; companyId: string; userName: string }) {
  const [role, setRole] = useState("Auto-Detect");
  const [busy, setBusy] = useState("");
  const [over, setOver] = useState(false);
  const [more, setMore] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter(); const toast = useToast();
  const d = m.scheduled_at ? new Date(m.scheduled_at) : null;
  async function upload(list: FileList | null) {
    if (!list?.length) return;
    for (const f of Array.from(list)) {
      const { errors } = await uploadFiles([f], { company_id: companyId, engagement_id: engagementId, meeting_id: m.id, file_role: role === "Auto-Detect" ? guessRole(f) : role, tags: ["Meeting"], uploaded_by_name: userName }, setBusy);
      errors.forEach((e) => toast(e, true));
    }
    setBusy(""); toast(list.length === 1 ? `${term("file").singular} Uploaded` : `${list.length} ${term("file").plural} Uploaded`); router.refresh();
  }
  const statusPill = m.status === "Completed" ? "p-done" : m.status === "Canceled" ? "p-mute" : "p-info";
  return (
    <section className="card" onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files); }}
      style={over ? { borderColor: "var(--sl-yellow)", boxShadow: "var(--sl-glow)" } : undefined}>
      <div style={{ display: "flex", gap: 14, alignItems: "flex-start", flexWrap: "wrap" }}>
        <div className="when">{d ? <><span>{d.toLocaleDateString("en-US", { month: "short" })}</span><b>{d.getDate()}</b></> : <span>TBD</span>}</div>
        <div style={{ flex: "1 1 260px", minWidth: 0 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <h3 style={{ margin: 0, fontFamily: "var(--sl-font-display)", fontSize: 17, fontWeight: 600 }}>{m.title}</h3>
            <span className={`pill ${statusPill}`}>{m.status}</span>{m.meeting_type && <span className="tag">{m.meeting_type}</span>}
          </div>
          <div className="note" style={{ marginTop: 4 }}>{[d && `${fmtTime(m.scheduled_at)}${m.duration_minutes ? ` · ${m.duration_minutes} Min` : ""}`, m.location, m.attendees].filter(Boolean).join(" · ") || "No details yet"}</div>
        </div>
        <button className="btn sm" onClick={onEdit}><Icon name="edit" />Edit</button>
      </div>
      {(m.summary || m.key_points || m.action_items) && (
        <div style={{ marginTop: 12, padding: "10px 12px", borderRadius: 10, background: "var(--sl-surface-2)", border: "1px solid var(--sl-line)" }}>
          {m.summary && <><div className="sect"><h4>Summary</h4></div><p style={{ margin: 0, whiteSpace: "pre-wrap", lineHeight: 1.55, ...(more ? {} : { display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }) }}>{m.summary}</p></>}
          {more && m.key_points && <><div className="sect" style={{ marginTop: 10 }}><h4>Key Points</h4></div><p style={{ margin: 0, whiteSpace: "pre-wrap", lineHeight: 1.55 }}>{m.key_points}</p></>}
          {more && m.action_items && <><div className="sect" style={{ marginTop: 10 }}><h4>Action Items</h4></div><p style={{ margin: 0, whiteSpace: "pre-wrap", lineHeight: 1.55 }}>{m.action_items}</p></>}
          <button className="linkbtn" style={{ marginTop: 6 }} onClick={() => setMore(!more)}>{more ? "Show Less" : "Show More"}</button>
        </div>
      )}
      <div style={{ marginTop: 12 }}><AttachmentList files={files} empty="No recording or transcripts yet." /></div>
      <div className="toolbar" style={{ marginTop: 12, marginBottom: 0, alignItems: "flex-end" }}>
        <div className="field-row"><label className="fl" htmlFor={`role-${m.id}`}>Upload As</label>
          <select id={`role-${m.id}`} className="sel" value={role} onChange={(e) => setRole(e.target.value)}><option>Auto-Detect</option>{FILE_ROLES.slice(0, 4).map((r) => <option key={r}>{r}</option>)}<option>Supporting Document</option></select></div>
        <input ref={input} type="file" multiple hidden accept="audio/*,video/*,.txt,.vtt,.srt,.md,.docx,.pdf,image/*" onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
        <button className="btn" onClick={() => input.current?.click()} disabled={!!busy}><Icon name="upload" />{busy || "Upload Recording / Transcript"}</button>
        <span className="note">or drop {term("file").inSentencePlural} on this card</span>
        {/* LATER: "Clean Up With AI" — send the raw transcript to Claude and save the cleaned version + summary here. */}
      </div>
    </section>
  );
}
