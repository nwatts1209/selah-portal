"use client";
import { useEffect, useRef, useState } from "react";
import type { TextItem } from "@/lib/lasso";

export type BillPage = { n: number; ratio: number; text: TextItem[] };
type PdfJs = typeof import("pdfjs-dist/legacy/build/pdf.mjs");

let pdfjs: Promise<PdfJs> | null = null;
function loadPdfJs() {
  pdfjs ??= import("pdfjs-dist/legacy/build/pdf.mjs").then((m) => {
    m.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
    return m;
  });
  return pdfjs;
}

/**
 * Shows a bill (PDF or photo) page by page, drawn on this iPad — the file never goes to an outside reader.
 * For PDFs it also collects where each word sits (in the same 0–1000-wide box as the Pencil) so a lasso can pick them up.
 * `overlay(page)` is drawn on top of each page (the Pencil layer).
 */
export function BillPages({ url, mime, overlay, onPages }: {
  url: string; mime: string | null; overlay: (p: BillPage) => React.ReactNode; onPages?: (pages: BillPage[]) => void;
}) {
  const isPdf = (mime ?? "").includes("pdf") || /\.pdf($|\?)/i.test(url);
  const [pages, setPages] = useState<BillPage[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const canvases = useRef(new Map<number, HTMLCanvasElement>());
  const doc = useRef<Awaited<ReturnType<PdfJs["getDocument"]>["promise"]> | null>(null);
  const onPagesRef = useRef(onPages); onPagesRef.current = onPages;

  useEffect(() => {
    let dead = false;
    setPages([]); setErr(null);
    if (!isPdf) return;
    (async () => {
      try {
        const lib = await loadPdfJs();
        const d = await lib.getDocument({ url }).promise;
        if (dead) return;
        doc.current = d;
        const out: BillPage[] = [];
        for (let n = 1; n <= Math.min(d.numPages, 30); n++) {
          const page = await d.getPage(n);
          const base = page.getViewport({ scale: 1 });
          const vp = page.getViewport({ scale: 1000 / base.width });
          const tc = await page.getTextContent();
          const text: TextItem[] = [];
          for (const it of tc.items) {
            if (!("str" in it) || !it.str.trim()) continue;
            const tx = lib.Util.transform(vp.transform, it.transform);
            const h = Math.hypot(tx[2], tx[3]) || 10;
            text.push({ str: it.str, x: tx[4], y: tx[5] - h, w: it.width * vp.scale, h });
          }
          out.push({ n, ratio: vp.height / vp.width, text });
        }
        if (dead) return;
        setPages(out); onPagesRef.current?.(out);
      } catch (e) { if (!dead) setErr(e instanceof Error ? e.message : "This file could not be opened."); }
    })();
    return () => { dead = true; doc.current?.destroy(); doc.current = null; };
  }, [url, isPdf]);

  // Draw each page sharp for the screen it is on.
  useEffect(() => {
    if (!isPdf || !pages.length) return;
    let dead = false;
    (async () => {
      for (const p of pages) {
        const c = canvases.current.get(p.n), d = doc.current;
        if (!c || !d || dead) continue;
        const page = await d.getPage(p.n);
        const w = c.clientWidth || 800, dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        const vp = page.getViewport({ scale: (w * dpr) / page.getViewport({ scale: 1 }).width });
        c.width = Math.round(vp.width); c.height = Math.round(vp.height);
        await page.render({ canvasContext: c.getContext("2d")!, viewport: vp }).promise.catch(() => {});
      }
    })();
    return () => { dead = true; };
  }, [pages, isPdf]);

  if (!isPdf) {
    const img: BillPage = pages[0] ?? { n: 1, ratio: 1.294, text: [] };
    return (
      <div className="rb-page" style={{ aspectRatio: `1 / ${img.ratio}` }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- signed, private file link */}
        <img src={url} alt="Bill" onLoad={(e) => { const t = e.currentTarget; const p = [{ n: 1, ratio: t.naturalHeight / Math.max(1, t.naturalWidth), text: [] }]; setPages(p); onPages?.(p); }} />
        {overlay(img)}
      </div>
    );
  }
  if (err) return <p className="note rb-msg">This bill could not be opened here. {err}</p>;
  if (!pages.length) return <div className="rb-page rb-loading" style={{ aspectRatio: "1 / 1.294" }} aria-busy="true"><span className="note">Opening Bill…</span></div>;
  return (
    <>
      {pages.map((p) => (
        <div key={p.n} className="rb-page" style={{ aspectRatio: `1 / ${p.ratio}` }} aria-label={`Page ${p.n}`}>
          <canvas ref={(el) => { if (el) canvases.current.set(p.n, el); else canvases.current.delete(p.n); }} />
          {overlay(p)}
        </div>
      ))}
    </>
  );
}
