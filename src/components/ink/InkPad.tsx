"use client";
import { useEffect, useRef, useState } from "react";
import { strokePath, strokeWidth, type InkStroke } from "@/lib/ink";
import { Icon } from "@/components/ui/Icon";
import "./ink.css";

export type InkTool = "pen" | "hi" | "eraser" | "lasso" | "hand";
const BOX = 1000;
const cls = (s: InkStroke) => (s.t === "hi" ? "ink-hi" : s.t === "lasso" ? "ink-lasso" : "ink-pen");

/**
 * The Apple Pencil layer. Draws with the Pencil (pressure makes the line thicker); once a Pencil has touched it,
 * fingers and palms are ignored so a resting hand never leaves marks. A mouse or finger draws when no Pencil is around.
 * With `fingerScroll`, fingers always scroll the page and only the Pencil (or a mouse) draws — for marking up long bills.
 * Strokes are kept in a 0–1000-wide box (see lib/ink.ts) so a drawing looks the same at any size.
 * The lasso tool draws a dashed loop and hands its points to `onLasso`.
 */
/**
 * Palm rejection, shared by every Pencil surface on the page. Once the Pencil has been used on this device,
 * a resting palm (a "touch") never draws, and taps on Undo / Clear while writing are ignored.
 */
const pen = { seen: false, at: 0 };
const PEN_KEY = "selah-pencil-seen";
const penUsed = () => {
  if (!pen.seen && typeof window !== "undefined") { try { pen.seen = window.localStorage.getItem(PEN_KEY) === "1"; } catch {} }
  return pen.seen;
};
const markPen = () => {
  pen.at = Date.now();
  if (!pen.seen) { pen.seen = true; try { window.localStorage.setItem(PEN_KEY, "1"); } catch {} }
};
/** True when a touch is most likely the palm of the hand that is writing. */
const palmWhileWriting = () => penUsed() && Date.now() - pen.at < 1500;

export function InkLayer({ strokes, onChange, tool, onLasso, fingerScroll = false, label = "Drawing Pad", className = "", style }: {
  strokes: InkStroke[]; onChange: (s: InkStroke[]) => void; tool: InkTool; onLasso?: (pts: [number, number][]) => void;
  fingerScroll?: boolean; label?: string; className?: string; style?: React.CSSProperties;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState<InkStroke | null>(null);
  const drawing = useRef<number | null>(null);
  const lastTouch = useRef<{ at: number; n: number } | null>(null); // a stroke a palm left just before the Pencil came down
  const [ratio, setRatio] = useState(1); // height / width, so the 0–1000 box keeps its shape

  useEffect(() => {
    const el = box.current; if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setRatio(el.clientHeight / Math.max(1, el.clientWidth)));
    ro.observe(el); return () => ro.disconnect();
  }, []);

  // Finger-scroll mode: the browser may scroll for any touch, so stop it only for the Pencil (iPadOS reports touchType "stylus").
  useEffect(() => {
    const el = box.current; if (!el || !fingerScroll) return;
    const stop = (e: TouchEvent) => {
      if (tool === "hand") return;
      if (Array.from(e.touches).some((t) => (t as Touch & { touchType?: string }).touchType === "stylus")) e.preventDefault();
    };
    el.addEventListener("touchstart", stop, { passive: false });
    el.addEventListener("touchmove", stop, { passive: false });
    return () => { el.removeEventListener("touchstart", stop); el.removeEventListener("touchmove", stop); };
  }, [fingerScroll, tool]);

  const at = (x0: number, y0: number, pressure: number, type: string): [number, number, number] => {
    const r = box.current!.getBoundingClientRect();
    const x = ((x0 - r.left) / r.width) * BOX, y = ((y0 - r.top) / r.width) * BOX;
    const pr = type === "pen" ? pressure || 0.5 : 0.5;
    return [Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(pr * 100) / 100];
  };
  const eraseAt = (pt: [number, number, number]) => {
    const near = (s: InkStroke) => s.p.some((q) => Math.hypot(q[0] - pt[0], q[1] - pt[1]) < 18 + s.w);
    if (strokes.some(near)) onChange(strokes.filter((s) => !near(s)));
  };

  const down = (e: React.PointerEvent) => {
    if (tool === "hand") return;
    if (e.pointerType === "pen") {
      markPen();
      // The Pencil always wins: drop whatever a palm started, and a stroke a palm left in the last moment.
      if (drawing.current !== null) { setLive(null); drawing.current = null; }
      const lt = lastTouch.current;
      if (lt && Date.now() - lt.at < 1500 && strokes.length === lt.n) onChange(strokes.slice(0, -1));
      lastTouch.current = null;
    } else if (e.pointerType === "touch" && (fingerScroll || penUsed())) return; // finger scrolls / palm while using the Pencil
    else if (drawing.current !== null) return; // a second finger while drawing
    e.preventDefault();
    try { (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); } catch { /* pointer already gone */ }
    drawing.current = e.pointerId;
    const pt = at(e.clientX, e.clientY, e.pressure, e.pointerType);
    if (tool === "eraser") { eraseAt(pt); return; }
    setLive({ w: tool === "hi" ? 16 : tool === "lasso" ? 2 : 3, t: tool === "lasso" ? "lasso" : tool, p: [pt] });
  };
  const move = (e: React.PointerEvent) => {
    if (drawing.current !== e.pointerId) return;
    if (e.pointerType === "pen") pen.at = Date.now();
    const native = e.nativeEvent as PointerEvent;
    const pts = native.getCoalescedEvents?.() ?? [];
    if (tool === "eraser") { eraseAt(at(e.clientX, e.clientY, e.pressure, e.pointerType)); return; }
    const add = pts.length ? pts.map((c) => at(c.clientX, c.clientY, c.pressure, e.pointerType)) : [at(e.clientX, e.clientY, e.pressure, e.pointerType)];
    setLive((s) => {
      if (!s) return s;
      const last = s.p[s.p.length - 1];
      const fresh = add.filter((q) => Math.hypot(q[0] - last[0], q[1] - last[1]) > 1.2);
      return fresh.length ? { ...s, p: [...s.p, ...fresh] } : s;
    });
  };
  const up = (e: React.PointerEvent) => {
    if (drawing.current !== e.pointerId) return;
    drawing.current = null;
    if (live && live.p.length) {
      if (live.t === "lasso") {
        // Only one loop at a time: the new one replaces the last.
        if (live.p.length > 4) { onChange([...strokes.filter((s) => s.t !== "lasso"), live]); onLasso?.(live.p.map((q) => [q[0], q[1]])); }
      } else {
        onChange([...strokes, live]);
        lastTouch.current = e.pointerType === "touch" ? { at: Date.now(), n: strokes.length + 1 } : null;
      }
    }
    setLive(null);
  };

  const all = live ? [...strokes, live] : strokes;
  const scroll = fingerScroll || tool === "hand";
  return (
    <div ref={box} className={`ink-surface tool-${tool} ${scroll ? "finger-scroll" : ""} ${className}`} style={style} role="img"
      aria-label={`${label}${strokes.length ? `, ${strokes.length} ${strokes.length === 1 ? "Mark" : "Marks"}` : ", Empty"}`}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <svg viewBox={`0 0 ${BOX} ${BOX * ratio}`} preserveAspectRatio="xMinYMin meet" aria-hidden>
        {all.map((s, i) => <path key={i} d={strokePath(s) + (s.t === "lasso" && s !== live ? "Z" : "")} className={cls(s)} strokeWidth={strokeWidth(s)} />)}
      </svg>
    </div>
  );
}

/** The tool buttons shared by every Pencil surface. */
export function InkTools({ tool, setTool, tools = ["pen", "hi", "eraser"], strokes, onChange, onUndo, onClear, labels, children }: {
  tool: InkTool; setTool: (t: InkTool) => void; tools?: InkTool[]; strokes: InkStroke[]; onChange?: (s: InkStroke[]) => void;
  /** Rename a tool for this surface (e.g. the lasso is "Note" in Mark Up Only). */ labels?: Partial<Record<InkTool, string>>;
  /** For surfaces with several pages: custom Undo / Clear. */ onUndo?: () => void; onClear?: () => void; children?: React.ReactNode;
}) {
  const kind = useRef("mouse");
  const ok = () => !(kind.current === "touch" && palmWhileWriting()); // a palm brushing the buttons mid-sentence
  const all: Record<InkTool, [string, string]> = { pen: ["edit", "Pen"], hi: ["sun", "Highlighter"], lasso: ["target", "Lasso"], eraser: ["close", "Eraser"], hand: ["move", "Scroll"] };
  return (
    <div className="ink-tools" role="toolbar" aria-label="Drawing Tools">
      <div className="segbtns">
        {tools.map((k) => <button key={k} type="button" className={tool === k ? "on" : ""} aria-pressed={tool === k} onClick={() => setTool(k)}><Icon name={all[k][0]} />{labels?.[k] ?? all[k][1]}</button>)}
      </div>
      {children}
      <span className="spacer" />
      <button type="button" className="btn ghost sm" disabled={!strokes.length} onPointerDown={(e) => (kind.current = e.pointerType)} onClick={() => ok() && (onUndo ? onUndo() : onChange?.(strokes.slice(0, -1)))}>Undo</button>
      <button type="button" className="btn ghost sm" disabled={!strokes.length} onPointerDown={(e) => (kind.current = e.pointerType)} onClick={() => ok() && (onClear ? onClear() : onChange?.([]))}>Clear</button>
    </div>
  );
}

/** A drawing pad with its tools (Quick Capture). */
export function InkPad({ strokes, onChange, height = 220, label = "Drawing Pad", toolbar = true }: {
  strokes: InkStroke[]; onChange: (s: InkStroke[]) => void; /** px, or any CSS height */ height?: number | string; label?: string; toolbar?: boolean;
}) {
  const [tool, setTool] = useState<InkTool>("pen");
  return (
    <div className="ink-pad">
      {toolbar && <InkTools tool={tool} setTool={setTool} strokes={strokes} onChange={onChange} />}
      <InkLayer strokes={strokes} onChange={onChange} tool={tool} label={label} style={{ height }} />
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
      {strokes.map((s, i) => <path key={i} d={strokePath(s)} className={cls(s)} strokeWidth={strokeWidth(s)} />)}
    </svg>
  );
}
