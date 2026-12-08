"use client";
import { useEffect, useRef, useState } from "react";
import type { AddressSuggestion, BusinessDetails } from "@/app/api/address/route";
import { Icon } from "@/components/ui/Icon";

/**
 * "Find On Google": type a business name, pick the match, and its details fill the form.
 * Calls /api/address (server side), so the Google key never reaches the browser.
 */
export function BusinessLookup({ id, onPick }: { id: string; onPick: (d: BusinessDetails) => void }) {
  const [q, setQ] = useState("");
  const [list, setList] = useState<AddressSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [found, setFound] = useState<BusinessDetails | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const typed = useRef(false);

  useEffect(() => {
    if (!typed.current) return;
    const s = q.trim();
    if (s.length < 3) { setList([]); return; }
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const r = await fetch(`/api/address?biz=${encodeURIComponent(s)}`);
        const j = await r.json();
        if (!r.ok || !Array.isArray(j)) { setProblem(j?.error ?? "Google did not answer."); setList([]); }
        else { setProblem(null); setList(j); setOpen(true); setHi(0); }
      } catch { setProblem("Could not reach the lookup. Check your connection."); }
      setLoading(false);
    }, 450);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  async function pick(s: AddressSuggestion) {
    setOpen(false); setLoading(true); typed.current = false; setQ(s.label);
    try {
      const r = await fetch(`/api/address?bizPlace=${encodeURIComponent(s.id)}`);
      const j = await r.json();
      if (!r.ok || j.error) { setProblem(j.error ?? "Google did not answer."); }
      else { setProblem(null); setFound(j); onPick(j); }
    } catch { setProblem("Could not reach the lookup. Check your connection."); }
    setLoading(false);
  }

  return (
    <div ref={box} className="card" style={{ position: "relative", gap: 8, padding: 12, background: "var(--sl-surface-2)" }}>
      <label className="fl" htmlFor={id} style={{ display: "flex", alignItems: "center", gap: 6 }}><Icon name="search" />Find On Google</label>
      <input id={id} className="inp" value={q} placeholder="Type the business name, e.g. Ridgeview HVAC Chattanooga" autoComplete="off" role="combobox"
        aria-expanded={open} aria-controls={`${id}-list`} data-no-draft
        onChange={(e) => { typed.current = true; setQ(e.target.value); }}
        onFocus={() => list.length && setOpen(true)}
        onKeyDown={(e) => {
          if (!open || !list.length) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(h + 1, list.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
          if (e.key === "Enter") { e.preventDefault(); pick(list[hi]); }
          if (e.key === "Escape") { e.stopPropagation(); setOpen(false); }
        }} />
      {loading && <span className="note">Searching Google…</span>}
      {problem && !loading && <span className="note" role="alert" style={{ color: "var(--sl-red)" }}>Google lookup is not working: {problem}</span>}
      {!found && !problem && !loading && <span className="note">Pick a match to fill in the name, phone, website, industry, address, hours and Google rating. Fields you already filled in are kept.</span>}
      {found && !loading && (
        <div className="note" style={{ display: "grid", gap: 2 }}>
          <span><b style={{ color: "var(--sl-text)" }}>{found.name}</b>{found.category && <> · {found.category}</>}</span>
          {found.full_address && <span>{found.full_address}</span>}
          <span>
            {found.rating != null && <>{found.rating.toFixed(1)} ★ ({found.review_count ?? 0} Reviews) · </>}
            {found.status && found.status !== "OPERATIONAL" && <b style={{ color: "var(--sl-red)" }}>{found.status === "CLOSED_PERMANENTLY" ? "Permanently Closed · " : "Temporarily Closed · "}</b>}
            {found.maps_url && <a href={found.maps_url} target="_blank" rel="noreferrer">Open In Google Maps</a>}
          </span>
          <span>Filled in below. Check it over, then press Save.</span>
        </div>
      )}
      {open && list.length > 0 && (
        <div className="card" role="listbox" id={`${id}-list`} style={{ background: "var(--sl-panel)", position: "absolute", left: 0, right: 0, top: "calc(100% + 4px)", zIndex: 30, padding: 6, maxHeight: 300, overflowY: "auto", gap: 2 }}>
          {list.map((s, i) => (
            <button type="button" key={s.id} role="option" aria-selected={i === hi} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(s)} onMouseEnter={() => setHi(i)}
              style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 1, padding: "8px 10px", borderRadius: 8, border: 0, textAlign: "left", background: i === hi ? "color-mix(in srgb, var(--sl-yellow) 12%, transparent)" : "transparent", color: "var(--sl-text)" }}>
              <span className="ell" style={{ maxWidth: "100%", fontWeight: 600 }}>{s.label}</span>
              {s.sub && <span className="note ell" style={{ maxWidth: "100%" }}>{s.sub}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
