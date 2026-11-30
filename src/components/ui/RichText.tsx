"use client";
import { useEffect, useRef } from "react";
import { sanitizeHtml } from "@/lib/docs/sanitize";

/** Small shared rich text editor (bold, italic, lists, link). Stores sanitized HTML. */
export function RichText({ id, value, onChange, placeholder = "", minHeight }: {
  id: string; value: string | null; onChange: (html: string) => void; placeholder?: string; minHeight?: number;
}) {
  const ed = useRef<HTMLDivElement>(null);
  const last = useRef<string>("");
  useEffect(() => {
    const clean = sanitizeHtml(value);
    if (ed.current && clean !== last.current) { ed.current.innerHTML = clean; last.current = clean; }
  }, [value]);
  const emit = () => {
    if (!ed.current) return;
    let html = ed.current.innerHTML;
    if (ed.current.textContent?.trim() === "" && !/<li>/.test(html)) html = "";
    const clean = sanitizeHtml(html);
    last.current = clean; onChange(clean);
  };
  const cmd = (c: string, arg?: string) => { ed.current?.focus(); document.execCommand(c, false, arg); emit(); };
  const link = () => {
    const url = window.prompt("Link Address (https://…)");
    if (url) cmd("createLink", url);
  };
  const B = ({ c, label, children, onClick }: { c?: string; label: string; children: React.ReactNode; onClick?: () => void }) => (
    <button type="button" title={label} aria-label={label} onMouseDown={(e) => e.preventDefault()} onClick={onClick ?? (() => cmd(c!))}>{children}</button>
  );
  return (
    <div className="rt">
      <div className="rt-bar" role="toolbar" aria-label="Formatting">
        <B c="bold" label="Bold"><b>B</b></B>
        <B c="italic" label="Italic"><i>I</i></B>
        <B c="insertUnorderedList" label="Bulleted List">•≡</B>
        <B c="insertOrderedList" label="Numbered List">1.</B>
        <B label="Add Link" onClick={link}>Link</B>
        <B c="removeFormat" label="Clear Formatting">Clear</B>
      </div>
      <div id={id} ref={ed} className="rt-ed" contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-labelledby={`${id}-label`}
        data-ph={placeholder} style={minHeight ? { minHeight } : undefined}
        onInput={emit} onBlur={emit}
        onPaste={(e) => { e.preventDefault(); const html = e.clipboardData.getData("text/html"); const text = e.clipboardData.getData("text/plain");
          document.execCommand("insertHTML", false, html ? sanitizeHtml(html) : text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n/g, "<br>")); emit(); }} />
    </div>
  );
}

/** Render stored rich text safely. */
export function RichHtml({ html, className }: { html: string | null | undefined; className?: string }) {
  return <div className={className} dangerouslySetInnerHTML={{ __html: sanitizeHtml(html) }} />;
}
