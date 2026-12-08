"use client";
import { useEffect, useRef, useState } from "react";
import type { AddressSuggestion } from "@/app/api/address/route";

/** Street address field with type-ahead suggestions that fill city, state and ZIP. */
export function AddressInput({ id, value, onChange, onPick, placeholder = "Street address or business name" }: {
  id: string; value: string; onChange: (v: string) => void;
  onPick: (a: { address1: string; city: string; state: string; postal_code: string }) => void; placeholder?: string;
}) {
  const [list, setList] = useState<AddressSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const [loading, setLoading] = useState(false);
  const [none, setNone] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const typed = useRef(false);

  useEffect(() => {
    if (!typed.current) return;
    const q = value.trim();
    if (q.length < 5) { setList([]); setNone(false); return; }
    const t = setTimeout(async () => {
      setLoading(true);
      try { const r = await fetch(`/api/address?q=${encodeURIComponent(q)}`); const p = r.headers.get("X-Lookup-Problem"); setProblem(p ? decodeURIComponent(p) : null); const l = await r.json(); setList(l); setNone(Array.isArray(l) && l.length === 0); setOpen(true); setHi(0); } catch { setList([]); }
      setLoading(false);
    }, 600);
    return () => clearTimeout(t);
  }, [value]);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  async function pick(s: AddressSuggestion) {
    let a = s;
    if (!s.address1) { try { a = await (await fetch(`/api/address?place=${encodeURIComponent(s.id)}`)).json(); } catch {} }
    typed.current = false;
    onPick({ address1: a.address1 ?? s.label, city: a.city ?? "", state: a.state ?? "", postal_code: a.postal_code ?? "" });
    setOpen(false); setList([]);
  }

  return (
    <div ref={box} style={{ position: "relative" }}>
      <input id={id} className="inp" value={value} placeholder={placeholder} autoComplete="off" role="combobox" aria-expanded={open} aria-controls={`${id}-list`}
        onChange={(e) => { typed.current = true; onChange(e.target.value); }}
        onFocus={() => list.length && setOpen(true)}
        onKeyDown={(e) => {
          if (!open || !list.length) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(h + 1, list.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
          if (e.key === "Enter") { e.preventDefault(); pick(list[hi]); }
          if (e.key === "Escape") setOpen(false);
        }} />
      {loading && <span className="note" style={{ position: "absolute", right: 12, top: 11 }}>Searching…</span>}
      {problem && !loading && <span className="note" role="alert" style={{ display: "block", marginTop: 4, color: "var(--sl-red)" }}>Google lookup is not working: {problem}</span>}
      {open && none && !loading && <span className="note" style={{ display: "block", marginTop: 4 }}>No verified match yet. Include the city and state (or ZIP), or just keep typing it in by hand.</span>}
      {open && list.length > 0 && (
        <div className="card" role="listbox" id={`${id}-list`} style={{ background: "var(--sl-panel)", position: "absolute", left: 0, right: 0, top: "calc(100% + 4px)", zIndex: 30, padding: 6, maxHeight: 280, overflowY: "auto", gap: 2 }}>
          {list.map((s, i) => (
            <button type="button" key={s.id + i} role="option" aria-selected={i === hi} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(s)} onMouseEnter={() => setHi(i)}
              style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 1, padding: "8px 10px", borderRadius: 8, border: 0, textAlign: "left", background: i === hi ? "color-mix(in srgb, var(--sl-yellow) 12%, transparent)" : "transparent", color: "var(--sl-text)" }}>
              <span className="ell" style={{ maxWidth: "100%", fontWeight: 600 }}>{s.label}</span>
              {s.sub && <span className="note ell" style={{ maxWidth: "100%" }}>{s.sub}</span>}
            </button>
          ))}
          <div className="note" style={{ padding: "4px 10px" }}>Pick it to fill in city, state and ZIP.</div>
        </div>
      )}
    </div>
  );
}
