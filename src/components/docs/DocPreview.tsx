"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DocTemplate, type TemplateProps } from "./DocTemplate";

const PAPER = 816;

/** White paper scaled to always fit the pane's width (never cut off, never scrolls sideways). */
export function DocPreview(props: TemplateProps) {
  const box = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [h, setH] = useState(1056);
  useLayoutEffect(() => {
    const el = box.current, p = paper.current;
    if (!el || !p) return;
    const ro = new ResizeObserver(() => {
      const s = Math.min(1.5, el.clientWidth / PAPER);
      setScale(s); setH(p.offsetHeight * s);
    });
    ro.observe(el); ro.observe(p);
    return () => ro.disconnect();
  }, []);
  return (
    <div className="fitbox" ref={box} style={{ height: h }}>
      <div ref={paper} className="dpaper-wrap" style={{ transform: `scale(${scale})`, transformOrigin: "top left", width: PAPER, position: "absolute", left: 0, top: 0 }}>
        <DocTemplate {...props} />
      </div>
    </div>
  );
}

/** Unscaled copy placed straight under <body> so print shows only the white document. */
export function PrintCopy(props: TemplateProps) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return createPortal(<div className="print-root"><DocTemplate {...props} onToggleOption={undefined} /></div>, document.body);
}
