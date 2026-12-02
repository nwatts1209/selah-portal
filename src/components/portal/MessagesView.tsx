"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { firstName, msgTime, systemText, unreadCount } from "@/lib/portal/derive";
import { markMessagesRead, sendMessage } from "@/lib/portal/actions";
import { openClientFile } from "@/lib/portal/upload";
import { usePortal } from "./PortalContext";
import { useClientUpload } from "./FilesView";

export function MessagesView() {
  const p = usePortal();
  const router = useRouter();
  const toast = useToast();
  const params = useSearchParams();
  const about = params.get("about");
  const aboutEng = params.get("e");
  const [draft, setDraft] = useState(() => (about ? `Question about "${about}": ` : ""));
  const [pending, setPending] = useState<{ id: string; name: string }[]>([]);
  const [sending, setSending] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const pick = useRef<HTMLInputElement>(null);
  const { upload, busy } = useClientUpload();
  const unread = unreadCount(p.messages);
  const consultant = p.org.consultantName;
  const engagementId = aboutEng || p.engagements.find((e) => e.stage !== "Closed")?.id || null;
  const fileById = new Map(p.files.map((f) => [f.id, f]));

  useEffect(() => { // opening the page reads the messages
    if (!unread) return;
    markMessagesRead().then((r) => { if (r.ok) router.refresh(); });
  }, [unread, router]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [p.messages.length]);
  useEffect(() => {
    if (!about || !box.current) return;
    const b = box.current; b.focus(); b.setSelectionRange(b.value.length, b.value.length);
  }, [about]);

  async function attach(files: FileList | null) {
    const ids = await upload(files, "attach", { engagementId }, true);
    if (ids.length) setPending((x) => [...x, ...ids]);
  }
  async function send(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) { box.current?.focus(); return; }
    setSending(true);
    const r = await sendMessage(text, engagementId, pending.map((f) => f.id));
    setSending(false);
    if (!r.ok) { toast(r.error, true); return; }
    setDraft(""); setPending([]);
    if (about) router.replace("/portal/messages");
    router.refresh();
    toast(`Sent. ${firstName(consultant) || "We"} gets an email too.`);
  }

  return (
    <>
      <div><h1>Messages</h1><p className="cp-sub">With {consultant}</p></div>
      <section className="cp-card">
        <div className="cp-thread" aria-live="polite">
          {p.messages.map((m) => {
            const files = (m.file_ids ?? []).map((id) => fileById.get(id)).filter(Boolean);
            if (m.sender === "system") return (
              <div key={m.id} className="cp-msg sys"><div className="cp-bub">✓ {systemText(m, p.contact?.full_name)}</div><small>{msgTime(m.created_at)}</small></div>
            );
            const mine = m.sender === "client";
            const who = mine ? (m.author_name && m.author_name !== p.contact?.full_name ? m.author_name : "You") : (m.author_name || consultant);
            return (
              <div key={m.id} className={`cp-msg ${mine ? "mine" : ""}`}>
                <div className="cp-bub">{m.body}</div>
                {files.length > 0 && (
                  <div className="cp-att">
                    {files.map((f) => (
                      <button key={f!.id} type="button" onClick={async () => { if (!(await openClientFile(f!.storage_path))) toast("That file couldn't be opened.", true); }}>
                        <Icon name="doc" size={16} /><span>{f!.name}</span>
                      </button>
                    ))}
                  </div>
                )}
                <small>{who} · {msgTime(m.created_at)}</small>
              </div>
            );
          })}
          {!p.messages.length && <p className="cp-empty">No messages yet. Ask {firstName(consultant) || "us"} anything.</p>}
          <div ref={end} />
        </div>
        {pending.length > 0 && (
          <div className="cp-pending">
            {pending.map((f) => (
              <span key={f.id} className="cp-chip"><Icon name="doc" size={16} /><span>{f.name}</span>
                <button type="button" className="btn icon sm" style={{ minHeight: 32, width: 32, border: 0 }} aria-label={`Remove ${f.name}`} onClick={() => setPending((x) => x.filter((y) => y.id !== f.id))}><Icon name="close" size={14} /></button>
              </span>
            ))}
          </div>
        )}
        <form className="cp-compose" onSubmit={send}>
          <button type="button" className="btn sm icon" aria-label="Attach A File" title="Attach A File" disabled={!!busy} onClick={() => pick.current?.click()}>
            {busy ? "…" : <Icon name="upload" />}
          </button>
          <input ref={pick} type="file" hidden multiple onChange={(e) => { void attach(e.target.files); e.target.value = ""; }} />
          <label htmlFor="cp-msgbox" className="sr-only" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>Message</label>
          <textarea id="cp-msgbox" ref={box} rows={1} placeholder="Write a message…" value={draft} maxLength={5000}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); (e.currentTarget.form as HTMLFormElement).requestSubmit(); } }} />
          <button type="submit" className="btn primary sm" disabled={sending}>{sending ? "Sending…" : "Send"}</button>
        </form>
      </section>
    </>
  );
}
