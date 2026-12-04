"use client";
import "./NumberField.css";
import { useState } from "react";

export type NumberSize = "count" | "pct" | "money" | "big";

/** "12,500.5" → "12500.5" (what the field reports back while typing). */
export const cleanNumber = (s: string) => s.replace(/[^\d.-]/g, "").replace(/(?!^)-/g, "").replace(/(\..*)\./g, "$1");
/** Thousands separators for display (keeps decimals as typed). */
export function groupNumber(raw: string | number): string {
  const s = String(raw ?? "");
  if (!/^-?\d+(\.\d*)?$/.test(s)) return s;
  const [i, d] = s.split(".");
  return (i === "-0" ? "-0" : Number(i).toLocaleString("en-US")) + (d !== undefined ? `.${d}` : "");
}

/**
 * Number box with its unit in a tab attached to the box ($ left; %, hrs, "of 14" right). The box fits the figure:
 * it grows with the text between a min and max width for its kind (count / pct / money / big), and never stretches
 * across a column. Money shows thousands separators once you leave the box. Numeric keyboard on phones.
 */
export function NumberField({ id, value, onChange, onBlur, prefix, suffix, size = "money", step, min, max, ...rest }: {
  id: string; value: string | number; onChange: (raw: string) => void; onBlur?: () => void;
  prefix?: "$"; suffix?: string; size?: NumberSize; step?: string; min?: number; max?: number;
  "aria-describedby"?: string; "aria-label"?: string;
}) {
  const [focus, setFocus] = useState(false);
  const raw = String(value ?? "");
  const group = prefix === "$" || size === "money" || size === "big";
  const shown = !focus && group ? groupNumber(raw) : raw;
  return (
    <span className={`nf s-${size}`} style={{ "--len": Math.max(1, shown.length) } as React.CSSProperties}>
      {prefix && <span className="nf-u l" aria-hidden="true">{prefix}</span>}
      <input id={id} type="text" inputMode="decimal" autoComplete="off" value={shown} data-step={step}
        aria-describedby={rest["aria-describedby"]} aria-label={rest["aria-label"]}
        onFocus={() => setFocus(true)}
        onChange={(e) => onChange(cleanNumber(e.target.value))}
        onBlur={() => {
          setFocus(false);
          const n = Number(raw);
          if (raw !== "" && Number.isFinite(n) && ((min != null && n < min) || (max != null && n > max))) onChange(String(Math.min(max ?? n, Math.max(min ?? n, n))));
          onBlur?.();
        }} />
      {suffix && <span className="nf-u r" aria-hidden="true">{suffix}</span>}
    </span>
  );
}
