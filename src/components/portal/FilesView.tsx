"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { term } from "@/lib/terms";
import { firstName, shortDate } from "@/lib/portal/derive";
import { openClientFile, uploadClientFiles } from "@/lib/portal/upload";
import type { PortalFile } from "@/lib/portal/types";
import { usePortal } from "./PortalContext";

const ext = (f: PortalFile) => (f.name.match(/\.([a-z0-9]{1,4})$/i)?.[1] ?? "FILE").toUpperCase();

/** Hook shared by the Files page, Quick Questions and Messages: upload, report, refresh. */
export function useClientUpload() {
  const p = usePortal();
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  async function upload(files: FileList | File[] | null, key: string, opts: { requestId?: string | null; engagementId?: string | null } = {}, quiet = false) {
    if (!files || !files.length || !p.company) return [];
    setBusy(key);
    const r = await uploadClientFiles(p.company.id, files, opts);
    setBusy(null);
    if (r.errors.length) toast(r.errors[0], true);
    else if (!quiet && r.ids.length) toast(`Uploaded. ${firstName(p.org.consultantName) || "We"} will be notified.`);
    if (r.ids.length && !quiet) router.refresh();
    return r.ids;
  }
  return { upload, busy };
}

export function FileRow({ f, from }: { f: PortalFile; from?: string }) {
  const toast = useToast();
  return (
    <div className="cp-row">
      <span className="cp-ft file" aria-hidden="true">{ext(f)}</span>
      <span><b title={f.name}>{f.name}</b><small>{[from, shortDate(f.created_at)].filter(Boolean).join(" · ")}</small></span>
      <span className="right">
        <button type="button" className="btn sm" onClick={async () => { if (!(await openClientFile(f.storage_path))) toast("That file couldn't be opened. Please try again.", true); }}>Open</button>
      </span>
    </div>
  );
}

export function FilesView() {
  const p = usePortal();
  const { upload, busy } = useClientUpload();
  const pick = useRef<HTMLInputElement>(null);
  const reqPick = useRef<HTMLInputElement>(null);
  const [reqId, setReqId] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const reqs = p.file_requests;
  const got = reqs.filter((r) => r.status === "received").length;
  const shared = p.files.filter((f) => !f.mine);
  const mine = p.files.filter((f) => f.mine);
  const engagementId = p.engagements.find((e) => e.stage !== "Closed")?.id ?? null;

  return (
    <>
      <div><h1>{term("file").plural}</h1></div>
      <section className="cp-card">
        <div className="cp-rowhead"><h2>We Need From You</h2>{reqs.length > 0 && <span className="cp-sub">{got} of {reqs.length}</span>}</div>
        {reqs.map((r) => (
          <div key={r.id} id={`req-${r.id}`} className={`cp-req ${r.status === "received" ? "ok" : ""}`}>
            <span className="chk" aria-hidden="true">{r.status === "received" ? "✓" : ""}</span>
            <span className="t">{r.label}</span>
            {r.status === "received"
              ? <span className="pill p-done">Received</span>
              : <button type="button" className="btn sm" disabled={!!busy} onClick={() => { setReqId(r.id); reqPick.current?.click(); }}>
                  <Icon name="upload" />{busy === r.id ? "Uploading…" : "Upload"}
                </button>}
          </div>
        ))}
        {!reqs.length && <p className="cp-empty">Nothing needed right now.</p>}
        <input ref={reqPick} type="file" hidden multiple onChange={(e) => { const f = e.target.files; if (reqId) void upload(f, reqId, { requestId: reqId }); e.target.value = ""; }} />
        <div className={`cp-drop ${over ? "over" : ""}`}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); void upload(e.dataTransfer.files, "drop", { engagementId }); }}>
          <b>Drop {term("file").plural} Here</b>
          <span className="cp-sub">or</span>
          <button type="button" className="btn primary sm" disabled={!!busy} onClick={() => pick.current?.click()}>{busy === "drop" ? "Uploading…" : `Choose ${term("file").plural}`}</button>
          <span className="cp-sub" style={{ fontSize: 13 }}>PDFs, photos or spreadsheets. Phone photos of paper bills are fine.</span>
          <input ref={pick} type="file" hidden multiple onChange={(e) => { void upload(e.target.files, "drop", { engagementId }); e.target.value = ""; }} />
        </div>
      </section>
      <section className="cp-card">
        <h2 style={{ marginBottom: 6 }}>Shared With You</h2>
        <div className="cp-rows">{shared.map((f) => <FileRow key={f.id} f={f} from={f.uploaded_by_name ? `From ${f.uploaded_by_name}` : undefined} />)}</div>
        {!shared.length && <p className="cp-empty">Nothing shared yet.</p>}
      </section>
      {mine.length > 0 && (
        <section className="cp-card">
          <h2 style={{ marginBottom: 6 }}>Your Uploads</h2>
          <div className="cp-rows">{mine.map((f) => <FileRow key={f.id} f={f} from={f.uploaded_by_name ?? undefined} />)}</div>
        </section>
      )}
    </>
  );
}
