"use client";
import { useEffect, useRef, useState } from "react";
import { SIG_FONTS, fontFamily, type AdoptedSig, type SigFont } from "@/lib/esignTypes";

/** Type your name in a handwriting font, or draw it. Used on the public signing page and for Selah's saved signature. */
export function AdoptSignature({ initialName, initialFont = "Allura", title = "Adopt Your Signature", action = "Adopt & Sign", legal = true, busy, onCancel, onAdopt }: {
  initialName: string; initialFont?: SigFont; title?: string; action?: string; legal?: boolean; busy?: boolean;
  onCancel: () => void; onAdopt: (s: AdoptedSig & { name: string }) => void;
}) {
  const [name, setName] = useState(initialName);
  const [font, setFont] = useState<SigFont>(initialFont);
  const [mode, setMode] = useState<"type" | "draw">("type");
  const [drawn, setDrawn] = useState(false);
  const pad = useRef<HTMLCanvasElement>(null);
  const down = useRef(false);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onCancel(); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [onCancel]);
  useEffect(() => {
    const c = pad.current?.getContext("2d");
    if (c) { c.lineWidth = 5; c.lineCap = "round"; c.lineJoin = "round"; c.strokeStyle = "#111A2E"; }
  }, [mode]);
  const pt = (e: React.PointerEvent<HTMLCanvasElement>) => { const c = pad.current!, r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height] as const; };
  const clear = () => { const c = pad.current; c?.getContext("2d")?.clearRect(0, 0, c.width, c.height); setDrawn(false); };
  /** Crop the drawing to its ink so it sits nicely on the signature line. */
  const cropped = () => {
    const c = pad.current!, ctx = c.getContext("2d")!, d = ctx.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
    for (let y = 0; y < c.height; y += 2) for (let x = 0; x < c.width; x += 2) if (d[(y * c.width + x) * 4 + 3] > 0) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    if (x1 <= x0) return c.toDataURL("image/png");
    const m = 10, w = Math.min(c.width, x1 - x0 + m * 2), h = Math.min(c.height, y1 - y0 + m * 2);
    const o = document.createElement("canvas"); o.width = w; o.height = h;
    o.getContext("2d")!.drawImage(c, Math.max(0, x0 - m), Math.max(0, y0 - m), w, h, 0, 0, w, h);
    return o.toDataURL("image/png");
  };
  const ok = name.trim() && (mode === "type" || drawn);
  const submit = () => { if (!ok) return; onAdopt(mode === "type" ? { type: "typed", font, text: name.trim(), name: name.trim() } : { type: "drawn", image: cropped(), name: name.trim() }); };
  return (
    <div className="es-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
      <div className="es-modal" role="dialog" aria-modal="true" aria-labelledby="es-adopt-h">
        <div className="es-mh"><h2 id="es-adopt-h">{title}</h2><button type="button" className="es-x" onClick={onCancel} aria-label="Close">✕</button></div>
        <div className="es-field"><label htmlFor="es-name">Full Name</label><input id="es-name" className="es-inp" value={name} autoComplete="name" onChange={(e) => setName(e.target.value)} /></div>
        <div className="es-seg" role="tablist" aria-label="Signature Style">
          <button type="button" role="tab" aria-selected={mode === "type"} className={mode === "type" ? "on" : ""} onClick={() => setMode("type")}>Type</button>
          <button type="button" role="tab" aria-selected={mode === "draw"} className={mode === "draw" ? "on" : ""} onClick={() => setMode("draw")}>Draw</button>
        </div>
        {mode === "type" ? (
          <div className="es-fonts" role="radiogroup" aria-label="Handwriting Style">
            {SIG_FONTS.map((f) => (
              <button key={f} type="button" role="radio" aria-checked={font === f} className={`es-font ${font === f ? "on" : ""}`} onClick={() => setFont(f)}>
                <span style={{ fontFamily: fontFamily(f) }}>{name.trim() || "Your Name"}</span><small>{f}</small>
              </button>
            ))}
          </div>
        ) : (
          <div>
            <canvas ref={pad} className="es-pad" width={1160} height={340} aria-label="Draw Your Signature"
              onPointerDown={(e) => { down.current = true; setDrawn(true); e.currentTarget.setPointerCapture(e.pointerId); const c = e.currentTarget.getContext("2d")!; c.beginPath(); c.moveTo(...pt(e)); }}
              onPointerMove={(e) => { if (!down.current) return; const c = e.currentTarget.getContext("2d")!; c.lineTo(...pt(e)); c.stroke(); }}
              onPointerUp={() => { down.current = false; }} />
            <div className="es-row"><button type="button" className="es-btn ghost" onClick={clear}>Clear</button><span className="es-note">Use your mouse, finger or stylus.</span></div>
          </div>
        )}
        {legal && <p className="es-note">By clicking {action}, I agree this electronic signature is the legal equivalent of my handwritten signature on this document.</p>}
        <div className="es-row end"><button type="button" className="es-btn ghost" onClick={onCancel}>Cancel</button><button type="button" className="es-btn primary" disabled={!ok || busy} onClick={submit}>{busy ? "Saving…" : action}</button></div>
      </div>
    </div>
  );
}
