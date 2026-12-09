"use client";
import { useEffect, useMemo, useRef, useState } from "react";

export type PickerOption = { value: string; label: string; sub?: string; search?: string };

/** Searchable picker (DESIGN.md §1 #13): type to filter by name, alias, domain, etc. */
export function Picker({ id, value, options, onChange, placeholder = "Search…", allowEmpty = true, emptyLabel = "— None —", onCreate, createHint = "Adds it to this list for next time" }: {
  id: string; value: string | null; options: PickerOption[]; onChange: (v: string | null) => void;
  placeholder?: string; allowEmpty?: boolean; emptyLabel?: string;
  /** When set, typing something not in the list offers "Add New". Return the new value to select. */
  onCreate?: (label: string) => Promise<string | null> | string | null;
  /** Small text under the "Add New" option. */
  createHint?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const current = options.find((o) => o.value === value);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const f = s ? options.filter((o) => `${o.label} ${o.sub ?? ""} ${o.search ?? ""}`.toLowerCase().includes(s)) : options;
    const exact = options.some((o) => o.label.toLowerCase() === s);
    const create = onCreate && s && !exact ? [{ value: "__create__", label: `＋ Add New: "${q.trim()}"`, sub: createHint }] : [];
    return [...(allowEmpty && !s ? [{ value: "", label: emptyLabel }] : []), ...f, ...create];
  }, [q, options, allowEmpty, emptyLabel, onCreate, createHint]);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  // Never Lose My Work: a hidden copy of the chosen value lets dialog drafts save and restore picker choices.
  const hidden = useRef<HTMLInputElement>(null);
  const change = useRef(onChange); change.current = onChange;
  useEffect(() => { hidden.current?.dispatchEvent(new Event("draftchange", { bubbles: true })); }, [value]);
  useEffect(() => {
    const el = hidden.current; if (!el) return;
    const on = (e: Event) => change.current(((e as CustomEvent<string>).detail || null));
    el.addEventListener("draftrestore", on);
    return () => el.removeEventListener("draftrestore", on);
  }, []);
  const pick = async (v: string) => {
    if (v === "__create__" && onCreate) { const nv = await onCreate(q.trim()); if (nv) onChange(nv); setOpen(false); setQ(""); return; }
    onChange(v || null); setOpen(false); setQ("");
  };
  return (
    <div ref={box} style={{ position: "relative" }}>
      <input ref={hidden} type="hidden" id={`${id}-value`} data-draft-value="" value={value ?? ""} readOnly />
      <input id={id} className="inp" role="combobox" data-no-draft aria-expanded={open} aria-controls={`${id}-list`} autoComplete="off"
        value={open ? q : current?.label ?? ""} placeholder={current ? current.label : placeholder} title={!open && current ? current.label : undefined} style={{ textOverflow: "ellipsis" }}
        onFocus={() => { setOpen(true); setHi(0); }} onChange={(e) => { setQ(e.target.value); setOpen(true); setHi(0); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(h + 1, list.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
          if (e.key === "Enter" && open && list[hi]) { e.preventDefault(); pick(list[hi].value); }
          if (e.key === "Escape") setOpen(false);
        }} />
      {open && (
        <div className="card" role="listbox" id={`${id}-list`} style={{ background: "var(--sl-panel)", position: "absolute", left: 0, right: 0, top: "calc(100% + 4px)", zIndex: 30, padding: 6, maxHeight: 260, overflowY: "auto", gap: 2 }}>
          {list.length === 0 && <div className="note" style={{ padding: 8 }}>No matches.</div>}
          {list.map((o, i) => (
            <button type="button" key={o.value || "_none"} role="option" aria-selected={o.value === (value ?? "")}
              onMouseDown={(e) => e.preventDefault()} onClick={() => pick(o.value)} onMouseEnter={() => setHi(i)}
              style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 1, padding: "8px 10px", borderRadius: 8, border: 0, textAlign: "left", background: i === hi ? "color-mix(in srgb, var(--sl-yellow) 12%, transparent)" : "transparent", color: "var(--sl-text)" }}>
              <span className="ell" title={o.label} style={{ maxWidth: "100%", fontWeight: 600, color: o.value === "__create__" ? "var(--sl-yellow-ink)" : undefined }}>{o.label}</span>
              {o.sub && <span className="note ell" title={o.sub} style={{ maxWidth: "100%" }}>{o.sub}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
