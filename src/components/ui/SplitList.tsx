"use client";
import "./record.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLayoutStore } from "@/lib/useLayout";
import { useStudioSplit } from "@/lib/useStudio";

const MIN = 300, MAX = 560, DEF = 340;
/** Width (px) at and above which the list shows a preview pane beside it. Matches `.sl-split` in record.css. */
export const SPLIT_MIN_VIEWPORT = 1200;

/** True when the list page shows its preview pane (wide screens). On narrower screens a row opens the record. */
export function useWide() {
  const [wide, setWide] = useState(false);
  const studio = useStudioSplit();
  useEffect(() => {
    const mq = window.matchMedia(`(min-width: ${SPLIT_MIN_VIEWPORT}px)`);
    const on = () => setWide(mq.matches);
    on(); mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  // iPad Studio shows the preview from 1000px (an 11" iPad in landscape is 1194px wide).
  return wide || studio;
}

/**
 * List page body (DESIGN 2b, phase 2: design/mockups/crm-blend-forge.html Contacts): the table on the left and a
 * preview of the picked row on the right, with a drag bar between them (rule 8). Phones and narrow screens show only
 * the list; tapping a row opens the record's page.
 */
export function SplitList({ id, list, preview }: { id: string; list: React.ReactNode; preview: React.ReactNode | null }) {
  const [saved, save] = useLayoutStore<number>(`split:${id}`, DEF);
  const [live, setLive] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const w = live ?? saved;
  const startDrag = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault(); const bar = e.currentTarget; bar.setPointerCapture(e.pointerId); bar.classList.add("on");
    const right = box.current!.getBoundingClientRect().right; let nw = saved;
    const mv = (ev: PointerEvent) => { nw = Math.round(Math.min(MAX, Math.max(MIN, right - ev.clientX))); setLive(nw); };
    const up = () => { bar.classList.remove("on"); bar.removeEventListener("pointermove", mv); bar.removeEventListener("pointerup", up); save(nw); setLive(null); };
    bar.addEventListener("pointermove", mv); bar.addEventListener("pointerup", up);
  }, [saved, save]);
  const keys = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const d = e.key === "ArrowLeft" ? 20 : e.key === "ArrowRight" ? -20 : 0;
    if (d) { e.preventDefault(); save(Math.min(MAX, Math.max(MIN, saved + d))); }
  };
  return (
    <div className={`sl-split ${preview ? "" : "nopv"}`} ref={box} style={{ "--pw": `${w}px` } as React.CSSProperties}>
      <div className="sl-list">{list}</div>
      {preview && <>
        <div className="dragbar" onPointerDown={startDrag} onKeyDown={keys} onDoubleClick={() => save(DEF)} tabIndex={0} role="separator" aria-orientation="vertical" aria-label="Drag To Resize" title="Drag To Resize, Double-Click To Reset" />
        <aside className="sl-prev" aria-label="Preview">{preview}</aside>
      </>}
    </div>
  );
}
