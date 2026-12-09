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

/** "$1,234.50" for money, "30%" for percents, "36 Mo" for other units. */
export function formatNumberShown(raw: string, prefix?: "$", suffix?: string, money = false): string {
  if (raw === "" || !Number.isFinite(Number(raw))) return raw;
  const n = Number(raw);
  const body = money ? n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : groupNumber(raw);
  return `${prefix ?? ""}${body}${suffix ? (suffix === "%" ? "%" : ` ${suffix}`) : ""}`;
}

/**
 * Number box (DESIGN.md "Currency & percent fields"). The symbol lives in the value, like a spreadsheet cell:
 * money shows "$1,234.00" (always 2 decimals), percents "30%", other units "36 Mo". Click in and it becomes the
 * plain number, selected, so you just type; click out and it formats again. The box fits the figure (count / pct /
 * money / big widths) and never stretches across a column. Numeric keyboard on phones.
 */
export function NumberField({ id, value, onChange, onBlur, prefix, suffix, size = "money", step, min, max, ...rest }: {
  id: string; value: string | number | null | undefined; onChange: (raw: string) => void; onBlur?: () => void;
  prefix?: "$"; suffix?: string; size?: NumberSize; step?: string; min?: number; max?: number;
  "aria-describedby"?: string; "aria-label"?: string; placeholder?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null); // what you're typing (kept as typed, so "12." survives)
  const raw = value == null || (typeof value === "number" && !Number.isFinite(value)) ? "" : String(value);
  const money = prefix === "$";
  const shown = draft ?? formatNumberShown(raw, prefix, suffix, money);
  return (
    <span className={`nf s-${size}`} style={{ "--len": Math.max(1, shown.length) } as React.CSSProperties}>
      <input id={id} type="text" inputMode="decimal" autoComplete="off" value={shown} data-step={step} placeholder={rest.placeholder}
        aria-describedby={rest["aria-describedby"]} aria-label={rest["aria-label"]}
        onFocus={(e) => { setDraft(raw); const el = e.currentTarget; requestAnimationFrame(() => el.select()); }}
        onChange={(e) => { const c = cleanNumber(e.target.value); setDraft(c); onChange(c); }}
        onBlur={() => {
          setDraft(null);
          const n = Number(raw);
          if (raw !== "" && Number.isFinite(n) && ((min != null && n < min) || (max != null && n > max))) onChange(String(Math.min(max ?? n, Math.max(min ?? n, n))));
          onBlur?.();
        }} />
    </span>
  );
}
