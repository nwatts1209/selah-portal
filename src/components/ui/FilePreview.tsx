"use client";
import { useEffect, useState } from "react";
import { Icon } from "./Icon";
import { signedFileUrl } from "@/lib/actions";
import { sanitizeHtml } from "@/lib/sanitize";
import { term } from "@/lib/terms";

/** src: a direct URL (e.g. an Outlook attachment) used instead of a stored file. */
export type PreviewFile = { name: string; mime_type: string | null; storage_path: string | null; src?: string };

export function fileKind(f: PreviewFile): "image" | "pdf" | "audio" | "video" | "text" | "docx" | "other" {
  const m = f.mime_type ?? ""; const ext = (f.name.split(".").pop() || "").toLowerCase();
  if (m.startsWith("image/") || ["png", "jpg", "jpeg", "gif", "webp", "svg", "heic"].includes(ext)) return "image";
  if (m === "application/pdf" || ext === "pdf") return "pdf";
  if (m.startsWith("audio/") || ["mp3", "m4a", "wav", "ogg", "aac", "flac", "opus", "webm"].includes(ext) && !m.startsWith("video/")) return "audio";
  if (m.startsWith("video/") || ["mp4", "mov", "m4v"].includes(ext)) return "video";
  if (m.startsWith("text/") || ["txt", "md", "csv", "vtt", "srt", "json", "log"].includes(ext)) return "text";
  if (ext === "docx" || m.includes("wordprocessingml")) return "docx";
  return "other";
}

/**
 * In-app preview for any stored file: images, PDFs, audio/video players,
 * text and transcripts, and Word documents — always on white paper, with zoom.
 */
export function FilePreview({ file, autoLoad = true }: { file: PreviewFile; autoLoad?: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [html, setHtml] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [zoom, setZoom] = useState(1);
  const [go, setGo] = useState(autoLoad);
  const kind = fileKind(file);

  useEffect(() => {
    if (!go || (!file.storage_path && !file.src)) return;
    let cancel = false;
    (async () => {
      try {
        const u = file.src ?? await signedFileUrl(file.storage_path!);
        if (!u) throw new Error(`Couldn't open this ${term("file").inSentence}.`);
        if (cancel) return; setUrl(u);
        if (kind === "text") { const t = await (await fetch(u)).text(); if (!cancel) setText(t); }
        if (kind === "docx") {
          const buf = await (await fetch(u)).arrayBuffer();
          const mammoth = await import("mammoth/mammoth.browser");
          const r = await mammoth.convertToHtml({ arrayBuffer: buf });
          if (!cancel) setHtml(sanitizeHtml(r.value));
        }
      } catch (e) { if (!cancel) setErr(e instanceof Error ? e.message : `Couldn't open this ${term("file").inSentence}.`); }
    })();
    return () => { cancel = true; };
  }, [go, file.storage_path, file.src, kind]);

  if (!file.storage_path && !file.src) return <p className="note">This is an example record with no {term("file").inSentence} attached.</p>;
  if (!go) return <button className="btn" onClick={() => setGo(true)}><Icon name="eye" />Show Preview</button>;
  if (err) return <p className="err">{err}</p>;
  if (!url) return <p className="note">Loading preview…</p>;

  const zoomable = kind === "image" || kind === "text" || kind === "docx";
  return (
    <div className="fprev">
      <div className="orgzoom" style={{ marginBottom: 8, flexWrap: "wrap" }}>
        {zoomable && <>
          <button className="btn sm icon" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))} aria-label="Zoom Out" title="Zoom Out"><Icon name="zoomOut" /></button>
          <button className="btn sm" onClick={() => setZoom(1)}>Fit To Width</button>
          <button className="btn sm icon" onClick={() => setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))} aria-label="Zoom In" title="Zoom In"><Icon name="zoomIn" /></button>
        </>}
        <a className="btn sm" href={url} target="_blank" rel="noreferrer"><Icon name="download" />Open / Download</a>
      </div>
      {kind === "image" && <div className="paper" style={{ overflow: "auto" }}><img src={url} alt={file.name} style={{ width: `${zoom * 100}%`, maxWidth: zoom > 1 ? "none" : "100%" }} /></div>}
      {kind === "pdf" && <div className="paper"><iframe src={url} title={file.name} /></div>}
      {kind === "audio" && <div className="paper" style={{ padding: 18 }}><div style={{ fontWeight: 600, marginBottom: 10 }}>{file.name}</div><audio controls preload="metadata" src={url} style={{ width: "100%" }} /></div>}
      {kind === "video" && <div className="paper"><video controls preload="metadata" src={url} style={{ width: "100%", display: "block" }} /></div>}
      {kind === "text" && <div className="paper doc-text" style={{ fontSize: `${14 * zoom}px` }}>{text ?? "Loading…"}</div>}
      {kind === "docx" && <div className="paper doc-html" style={{ fontSize: `${14 * zoom}px` }} dangerouslySetInnerHTML={{ __html: html ?? "<p>Loading…</p>" }} />}
      {kind === "other" && <div className="paper" style={{ padding: 24 }}>No in-app preview for this {term("file").inSentence} type yet. Use Open / Download.</div>}
    </div>
  );
}
