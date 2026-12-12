"use client";
import { useEffect, useRef, useState } from "react";
import { strokePath, strokeWidth, type InkStroke } from "@/lib/ink";
import { Icon } from "@/components/ui/Icon";
import "./ink.css";

export type InkTool = "pen" | "hi" | "eraser";
const BOX = 1000;

/**
 * Apple Pencil drawing pad. Draws with the Pencil (pressure makes the line thicker); once a Pencil has touched it,
 * fingers and palms are ignored so a resting hand never leaves marks. A mouse or finger draws when no Pencil is around.
 * Strokes are kept in a 0–1000 box (see lib/ink.ts) so the drawing looks the same at any size.
 */
export function InkPad({ strokes, onChange, height = 220, label = "Drawing Pad", toolbar = true }: {
  strokes: InkStroke[]; onChange: (s: InkStroke[]) => void; height?: number; label?: string; toolbar?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [tool, setTool] = useState<InkTool>("pen");
  const [live, setLive] = useState<InkStroke | null>(null);
  const penSeen = useRef(false);
  const drawing = useRef<number | null>(null);
  const [ratio, setRatio] = useState(1); // height / width, so the 0–1000 box keeps its shape

  useEffect(() => {
    const el = box.current; if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setRatio(el.clientHeight / Math.max(1, el.clientWidth)));
    ro.observe(el); return () => ro.disconnect();
  }, []);

  const at = (e: React.PointerEvent): [number, number, number] => {
    const r = box.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * BOX, y = ((e.clientY - r.top) / r.width) * BOX;
    const pr = e.pointerType === "pen" ? e.pressure || 0.5 : 0.5;
    return [Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(pr * 100) / 100];
  };
  const eraseAt = (pt: [number, number, number]) => {
    const near = (s: InkStroke) => s.p.some((q) => Math.hypot(q[0] - pt[0], q[1] - pt[1]) < 18 + s.w);
    if (strokes.some(near)) onChange(strokes.filter((s) => !near(s)));
  };

  const down = (e: React.PointerEvent) => {
    if (e.pointerType === "pen") penSeen.current = true;
    else if (penSeen.current && e.pointerType === "touch") return; // palm / finger while using the Pencil
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drawing.current = e.pointerId;
    const pt = at(e);
    if (tool === "eraser") { eraseAt(pt); return; }
    setLive({ w: tool === "hi" ? 16 : 3, t: tool, p: [pt] });
  };
  const move = (e: React.PointerEvent) => {
    if (drawing.current !== e.pointerId) return;
    const pts = (e.nativeEvent as PointerEvent).getCoalescedEvents?.() ?? [];
    if (tool === "eraser") { eraseAt(at(e)); return; }
    setLive((s) => {
      if (!s) return s;
      const add = (pts.length ? pts.map((c) => at({ ...e, clientX: c.clientX, clientY: c.clientY, pressure: c.pressure, pointerType: e.pointerType } as React.PointerEvent)) : [at(e)]);
      const last = s.p[s.p.length - 1];
      const fresh = add.filter((q) => Math.hypot(q[0] - last[0], q[1] - last[1]) > 1.2);
      return fresh.length ? { ...s, p: [...s.p, ...fresh] } : s;
    });
  };
  const up = (e: React.PointerEvent) => {
    if (drawing.current !== e.pointerId) return;
    drawing.current = null;
    if (live && live.p.length) onChange([...strokes, live]);
    setLive(null);
  };

  const all = live ? [...strokes, live] : strokes;
  const tools: [InkTool, string, string][] = [["pen", "edit", "Pen"], ["hi", "sun", "Highlighter"], ["eraser", "close", "Eraser"]];
  return (
    <div className="ink-pad">
      {toolbar && (
        <div className="ink-tools" role="toolbar" aria-label="Drawing Tools">
          <div className="segbtns">
            {tools.map(([k, ic, l]) => <button key={k} type="button" className={tool === k ? "on" : ""} aria-pressed={tool === k} onClick={() => setTool(k)}><Icon name={ic} />{l}</button>)}
          </div>
          <span className="spacer" />
          <button type="button" className="btn ghost sm" disabled={!strokes.length} onClick={() => onChange(strokes.slice(0, -1))}>Undo</button>
          <button type="button" className="btn ghost sm" disabled={!strokes.length} onClick={() => onChange([])}>Clear</button>
        </div>
      )}
      <div ref={box} className={`ink-surface tool-${tool}`} style={{ height }} role="img" aria-label={`${label}${strokes.length ? `, ${strokes.length} ${strokes.length === 1 ? "Stroke" : "Strokes"}` : ", Empty"}`}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <svg viewBox={`0 0 ${BOX} ${BOX * ratio}`} preserveAspectRatio="xMinYMin meet" aria-hidden>
          {all.map((s, i) => <path key={i} d={strokePath(s)} className={s.t === "hi" ? "ink-hi" : "ink-pen"} strokeWidth={strokeWidth(s)} />)}
        </svg>
      </div>
    </div>
  );
}

/** A saved drawing, shown small (Ink Notes tile, note lists). */
export function InkPreview({ strokes, height = 80 }: { strokes: InkStroke[]; height?: number }) {
  if (!strokes.length) return null;
  const xs = strokes.flatMap((s) => s.p.map((q) => q[0])), ys = strokes.flatMap((s) => s.p.map((q) => q[1]));
  const pad = 20, x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad, w = Math.max(...xs) - x0 + pad, h = Math.max(...ys) - y0 + pad;
  return (
    <svg className="ink-preview" viewBox={`${x0} ${y0} ${Math.max(w, 1)} ${Math.max(h, 1)}`} style={{ height }} aria-hidden>
      {strokes.map((s, i) => <path key={i} d={strokePath(s)} className={s.t === "hi" ? "ink-hi" : "ink-pen"} strokeWidth={strokeWidth(s)} />)}
    </svg>
  );
}
