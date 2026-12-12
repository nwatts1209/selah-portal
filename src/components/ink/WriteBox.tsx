"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import "./ink.css";

/**
 * A note box that grows as you write, with a "Write Big" button that opens the same text on a nearly
 * full-screen lined page (the Quick Capture writing page) for the Apple Pencil. Both edit the same text.
 */
export function WriteBox({ id, label, value, onChange, placeholder = "Write with your Apple Pencil…", rows = 4, className = "inp" }: {
  id: string; label: string; value: string; onChange: (v: string) => void; placeholder?: string; rows?: number; className?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [big, setBig] = useState(false);

  // Grow with the text (up to about half the screen, then it scrolls inside).
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value, big]);

  return (
    <div className="wb">
      <textarea ref={ref} id={id} className={`${className} wb-text`} rows={rows} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      <button type="button" className="btn ghost sm wb-big" onClick={() => setBig(true)} aria-label={`Write Big: ${label}`}><Icon name="fit" />Write Big</button>
      {big && (
        <Modal title={label} onClose={() => setBig(false)} wide className="qc-modal" initialFocus=".qc-write" autoDraft={false}
          footer={<><span className="spacer" /><button type="button" className="btn primary" onClick={() => setBig(false)}><Icon name="check" />Done</button></>}>
          <div className="qc">
            <label className="sr-only" htmlFor={`${id}-big`}>{label}</label>
            <textarea id={`${id}-big`} className="qc-write" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
          </div>
        </Modal>
      )}
    </div>
  );
}
