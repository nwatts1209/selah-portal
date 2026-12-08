"use client";
import { useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { useLayoutStore } from "@/lib/useLayout";
import type { Company, Location } from "@/lib/types";
import { fmtDate } from "@/lib/types";
import { term, DEFAULT_TERMS } from "@/lib/terms";

type Group = { id: string; title: string; fields: string[] };
type Saved = { hidden: string[]; groups: Group[] };

/** Built at render time so the first section is named with the current Company term. */
const defaultGroups = (): Group[] => [
  { id: "company", title: term("company").singular, fields: ["legal", "dba", "industry", "employees", "revenue", "founded", "locations", "aliases"] },
  { id: "legal", title: "Legal & Tax", fields: ["entity", "ein", "fye", "own", "naics"] },
  { id: "contact", title: "Contact & Web", fields: ["phone", "site", "addr", "gmaps", "rating", "hours", "linkedin", "facebook", "instagram"] },
  { id: "rel", title: "Relationship", fields: ["status", "source", "since"] },
];
/** A saved layout still holding the original default title follows the current term. */
const termTitle = (g: Group): Group => (g.id === "company" && g.title === DEFAULT_TERMS.company.singular ? { ...g, title: term("company").singular } : g);
const clone = <T,>(o: T): T => JSON.parse(JSON.stringify(o));

/** Keep saved layouts working when fields are added later. */
function merge(groups: Group[]): Group[] {
  const out = clone(groups);
  const known = new Set(out.flatMap((g) => g.fields));
  defaultGroups().forEach((dg) => {
    let g = out.find((x) => x.id === dg.id);
    if (!g) { g = { ...dg, fields: [] }; out.push(g); }
    dg.fields.forEach((k) => { if (!known.has(k)) g!.fields.push(k); });
  });
  return out.map(termTitle);
}

/**
 * Company Profile: tabs (All / sections / About) with details as a grid of chips.
 * Only fields with data show. Customize: eye toggles + drag chips within or between sections. Saved per user.
 */
export function ProfileCard({ company: c, locations, customizing, setCustomizing, onEdit }: {
  company: Company; locations: Location[]; customizing: boolean; setCustomizing: (v: boolean) => void; onEdit: () => void;
}) {
  const [saved, save] = useLayoutStore<Saved>("card:company-profile-v3", { hidden: [], groups: defaultGroups() });
  const [draft, setDraft] = useState<Saved | null>(null);
  const [tab, setTab] = useState("all");
  const [dragging, setDragging] = useState<string | null>(null);
  const drag = useRef<string | null>(null);
  const last = useRef("");
  const toast = useToast();
  if (customizing && !draft) setDraft(clone(saved));
  const cur = draft ?? saved;
  const groups = merge(cur.groups ?? defaultGroups());
  const hidden = new Set(cur.hidden ?? []);

  const prim = locations.find((l) => l.is_primary) ?? locations[0];
  const addr = prim ? [prim.address1, prim.city, [prim.state, prim.postal_code].filter(Boolean).join(" ")].filter(Boolean).join(", ") : "";
  const F: Record<string, { label: string; value: string; icon: string; copy?: boolean; href?: string }> = {
    legal: { label: "Legal Name", value: c.legal_name ?? "", icon: "building", copy: true },
    dba: { label: "DBA", value: c.dba ?? "", icon: "list" },
    industry: { label: "Industry", value: c.industry ?? "", icon: "tag" },
    employees: { label: "Employees", value: c.employee_count?.toString() ?? "", icon: "users" },
    revenue: { label: "Annual Revenue", value: c.revenue_range ?? "", icon: "money" },
    founded: { label: "Founded", value: c.year_founded?.toString() ?? "", icon: "calendar" },
    locations: { label: term("location").plural, value: locations.length ? String(locations.length) : "", icon: "pin" },
    aliases: { label: "Other Names", value: c.aliases.join(", "), icon: "list" },
    entity: { label: "Entity Type", value: c.entity_type ?? "", icon: "scale" },
    ein: { label: "EIN", value: c.ein ?? "", icon: "idcard", copy: true },
    fye: { label: "Fiscal Year End", value: c.fiscal_year_end ?? "", icon: "calendar" },
    own: { label: "Ownership", value: c.ownership_type ?? "", icon: "user" },
    naics: { label: "NAICS Code", value: c.naics_code ?? "", icon: "hash", copy: true },
    phone: { label: "Main Phone", value: c.main_phone ?? "", icon: "phone", copy: true },
    site: { label: "Website", value: c.website ?? "", icon: "globe", copy: true, href: c.website ? `https://${c.website}` : undefined },
    addr: { label: `Primary ${term("location").singular}`, value: addr, icon: "pin", copy: true },
    gmaps: { label: "Google Maps", value: c.google_maps_url ? "Open Listing" : "", icon: "pin", href: c.google_maps_url ?? undefined },
    rating: { label: "Google Rating", value: c.google_rating != null ? `${Number(c.google_rating).toFixed(1)} ★ (${c.google_review_count ?? 0} Reviews)` : "", icon: "star" },
    hours: { label: "Hours", value: (c.business_hours ?? []).join(" · "), icon: "clock" },
    linkedin: { label: "LinkedIn", value: c.linkedin_url ?? "", icon: "linkedin", copy: true, href: c.linkedin_url ?? undefined },
    facebook: { label: "Facebook", value: c.facebook_url ?? "", icon: "facebook", copy: true, href: c.facebook_url ?? undefined },
    instagram: { label: "Instagram", value: c.instagram_url ?? "", icon: "instagram", copy: true, href: c.instagram_url ?? undefined },
    status: { label: "Status", value: c.status, icon: "target" },
    source: { label: "Lead Source", value: c.lead_source ?? "", icon: "handshake" },
    since: { label: "Client Since", value: c.customer_since ? fmtDate(c.customer_since) : "", icon: "calendar" },
  };
  const has = (k: string) => !!F[k]?.value;
  const visible = (k: string) => customizing || (!hidden.has(k) && has(k));
  const set = (fn: (s: Saved) => void) => setDraft((d) => { const n = clone(d ?? saved); n.groups = merge(n.groups ?? defaultGroups()); fn(n); return n; });
  const toggle = (k: string) => set((s) => { s.hidden = s.hidden.includes(k) ? s.hidden.filter((x) => x !== k) : [...s.hidden, k]; });
  const aboutHas = !!c.description || c.tags.length > 0;

  function moveField(k: string, groupId: string, before: string | null) {
    const sig = `${groupId}|${before}`; if (sig === last.current) return; last.current = sig;
    set((s) => {
      s.groups.forEach((g) => (g.fields = g.fields.filter((f) => f !== k)));
      const g = s.groups.find((x) => x.id === groupId)!; const i = before ? g.fields.indexOf(before) : -1;
      if (i < 0) g.fields.push(k); else g.fields.splice(i, 0, k);
    });
  }
  function startDrag(k: string, e: React.DragEvent<HTMLButtonElement>) {
    drag.current = k; last.current = "";
    const el = e.currentTarget.closest(".pf-chip") as HTMLElement | null;
    e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", k);
    if (el) { const r = el.getBoundingClientRect(); e.dataTransfer.setDragImage(el, e.clientX - r.left, e.clientY - r.top); }
    requestAnimationFrame(() => setDragging(k));
    const done = () => { drag.current = null; setDragging(null); window.removeEventListener("dragend", done, true); window.removeEventListener("drop", done, true); };
    window.addEventListener("dragend", done, true); window.addEventListener("drop", done, true);
  }
  // Section (group) reordering, renaming, adding and removing — Customize only.
  const gdrag = useRef<string | null>(null);
  const [gDragging, setGDragging] = useState<string | null>(null);
  const moveGroup = (id: string, toIndex: number) => set((s) => {
    const i = s.groups.findIndex((g) => g.id === id); if (i < 0) return;
    const [g] = s.groups.splice(i, 1); s.groups.splice(Math.max(0, Math.min(toIndex, s.groups.length)), 0, g);
  });
  const renameGroup = (id: string, title: string) => set((s) => { const g = s.groups.find((x) => x.id === id); if (g) g.title = title; });
  const addGroup = () => set((s) => { s.groups.push({ id: `custom-${Date.now()}`, title: "New Section", fields: [] }); });
  const removeGroup = (id: string) => set((s) => { s.groups = s.groups.filter((g) => g.id !== id || g.fields.length > 0); });
  function startGroupDrag(id: string, e: React.DragEvent<HTMLButtonElement>) {
    gdrag.current = id; last.current = "";
    const el = e.currentTarget.closest(".pf-sec") as HTMLElement | null;
    e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", id);
    if (el) { const r = el.getBoundingClientRect(); e.dataTransfer.setDragImage(el, e.clientX - r.left, e.clientY - r.top); }
    requestAnimationFrame(() => setGDragging(id));
    const done = () => { gdrag.current = null; setGDragging(null); window.removeEventListener("dragend", done, true); window.removeEventListener("drop", done, true); };
    window.addEventListener("dragend", done, true); window.addEventListener("drop", done, true);
  }
  function overGroup(e: React.DragEvent, targetId: string) {
    const id = gdrag.current; if (!id || id === targetId) return; e.preventDefault();
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); const after = e.clientY > r.top + r.height / 2;
    const ids = groups.map((g) => g.id).filter((x) => x !== id); const idx = ids.indexOf(targetId) + (after ? 1 : 0);
    const sig = `g|${idx}`; if (sig === last.current) return; last.current = sig; moveGroup(id, idx);
  }

  async function copy(v: string) { try { await navigator.clipboard.writeText(v); toast("Copied"); } catch { toast("Couldn't copy. Select the text instead.", true); } }

  const chip = (k: string, groupId: string) => {
    const f = F[k]; const off = hidden.has(k); const empty = !has(k);
    return (
      <div key={k} className={`pf-chip ${f.value.length > 15 ? "wide" : ""} ${customizing && (off || empty) ? "is-off" : ""} ${dragging === k ? "pc-dragging" : ""}`}
        onDragOver={(e) => { if (!drag.current || drag.current === k) return; e.preventDefault(); e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); const after = e.clientX > r.left + r.width / 2;
          const g = groups.find((x) => x.id === groupId)!; moveField(drag.current, groupId, after ? g.fields[g.fields.indexOf(k) + 1] ?? null : k); }}>
        {customizing && <button type="button" className="pc-grip" draggable onDragStart={(e) => startDrag(k, e)} title={`Drag To Move ${f.label}`} aria-label={`Drag To Move ${f.label}`}><Icon name="grip" size={15} /></button>}
        <span className="pf-i"><Icon name={f.icon} size={15} /></span>
        <span className="pf-tx">
          <span className="pf-k">{f.label}</span>
          {f.value ? (f.href && !customizing ? <a className="pf-v" href={f.href} target="_blank" rel="noreferrer" title={f.value}>{f.value}</a> : <span className="pf-v" title={f.value}>{f.value}</span>)
            : <span className="pf-v pc-empty">No Data Yet</span>}
        </span>
        {!customizing && f.copy && f.value && <button type="button" className="pf-cp" onClick={() => copy(f.value)} title={`Copy ${f.label}`} aria-label={`Copy ${f.label}`}><Icon name="copy" size={15} /></button>}
        {customizing && <button type="button" className={`pc-eye ${off ? "off" : ""}`} onClick={() => toggle(k)} aria-pressed={!off} title={`${off ? "Show" : "Hide"} ${f.label}`} aria-label={`${off ? "Show" : "Hide"} ${f.label}`}><Icon name={off ? "hide" : "eye"} size={15} /></button>}
      </div>
    );
  };
  const groupGrid = (g: Group) => {
    const keys = g.fields.filter(visible);
    return (
      <div className="pf-grid" onDragOver={(e) => { if (!drag.current) return; e.preventDefault(); if ((e.target as HTMLElement).closest(".pf-chip")) return; moveField(drag.current, g.id, null); }}>
        {keys.map((k) => chip(k, g.id))}
        {customizing && !keys.length && <div className="note" style={{ padding: 8 }}>Drag a chip here.</div>}
      </div>
    );
  };
  const about = (
    <div className="pf-about">
      {c.description && <p>{c.description}</p>}
      {c.tags.length > 0 && <div className="chips">{c.tags.map((t) => <span key={t} className="tag">{t}</span>)}</div>}
      {!aboutHas && <p className="note">No description or tags yet. Use Edit to add them.</p>}
    </div>
  );
  const shownGroups = groups.filter((g) => g.fields.some(visible));
  const showTab = customizing ? "all" : tab;
  const tabs: [string, string, number | null][] = [["all", "All", null], ...shownGroups.map((g) => [g.id, g.title, g.fields.filter(visible).length] as [string, string, number]), ...(aboutHas ? [["about", "About", null] as [string, string, null]] : [])];

  if (!customizing && !shownGroups.length && !aboutHas) return <p className="note" style={{ margin: 0 }}>No profile details yet. Use Edit to add them.</p>;

  return (
    <div className={`pf ${customizing ? "pc-cust" : ""}`}>
      {customizing && (
        <div className="pc-bar pf-bar">
          <div className="grow"><b>Customizing {term("company").singular} Profile.</b> Rename a section by typing in its name. Drag ⋮⋮ (or use the arrows) to reorder sections. Drag a chip&apos;s ⋮⋮ to move it, and click its eye to show or hide it.</div>
          <button className="btn sm" onClick={() => set((s) => { s.hidden = []; })}>Show All</button>
          <button className="btn sm" onClick={() => setDraft({ hidden: [], groups: defaultGroups() })}>Reset</button>
          <button className="btn sm" onClick={() => { setDraft(null); setCustomizing(false); }}>Cancel</button>
          <button className="btn sm primary" onClick={() => { save({ hidden: cur.hidden ?? [], groups }); setDraft(null); setCustomizing(false); toast("Profile Saved"); }}>Done</button>
        </div>
      )}
      {!customizing && (
        <div className="pf-tabs" role="tablist">
          {tabs.map(([id, label, n]) => (
            <button key={id} type="button" role="tab" aria-selected={showTab === id} className={showTab === id ? "on" : ""} onClick={() => setTab(id)}>
              {label}{n != null && <span className="n">{n}</span>}
            </button>
          ))}
        </div>
      )}
      {showTab === "all" ? (
        <>
          {(customizing ? groups : shownGroups).map((g, gi) => (
            <section key={g.id} className={`pf-sec ${gDragging === g.id ? "pc-dragging" : ""}`} onDragOver={(e) => overGroup(e, g.id)}>
              {customizing ? (
                <div className="pf-sh">
                  <button type="button" className="pc-grip" draggable onDragStart={(e) => startGroupDrag(g.id, e)} title={`Drag To Move The ${g.title} Section`} aria-label={`Drag To Move The ${g.title} Section`}><Icon name="grip" size={15} /></button>
                  <label className="sr-only" htmlFor={`gt-${g.id}`}>Section Name</label>
                  <input id={`gt-${g.id}`} className="inp pf-title" value={g.title} onChange={(e) => renameGroup(g.id, e.target.value)} onBlur={(e) => { if (!e.target.value.trim()) renameGroup(g.id, "Untitled Section"); }} />
                  <button type="button" className="kebab" disabled={gi === 0} onClick={() => moveGroup(g.id, gi - 1)} title="Move Section Up" aria-label="Move Section Up"><Icon name="chevUp" /></button>
                  <button type="button" className="kebab" disabled={gi === groups.length - 1} onClick={() => moveGroup(g.id, gi + 1)} title="Move Section Down" aria-label="Move Section Down"><Icon name="chevDown" /></button>
                  {g.id.startsWith("custom-") && <button type="button" className="kebab" disabled={g.fields.length > 0} onClick={() => removeGroup(g.id)} title={g.fields.length ? "Move its chips out first to delete" : "Delete Section"} aria-label="Delete Section"><Icon name="trash" /></button>}
                </div>
              ) : <h4>{g.title}</h4>}
              {groupGrid(g)}
            </section>
          ))}
          {customizing && <button type="button" className="btn sm" style={{ marginTop: 12 }} onClick={addGroup}><Icon name="plus" />Add Section</button>}
          {!customizing && aboutHas && <section className="pf-sec"><h4>About</h4>{about}</section>}
        </>
      ) : showTab === "about" ? about : groupGrid(groups.find((g) => g.id === showTab) ?? groups[0])}
    </div>
  );
}
