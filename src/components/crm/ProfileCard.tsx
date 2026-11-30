"use client";
import { useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { useLayoutStore } from "@/lib/useLayout";
import type { Company, Location } from "@/lib/types";
import { fmtDate } from "@/lib/types";

type FieldKey = string;
type Layout = { nums: FieldKey[]; groups: { id: string; title: string; fields: FieldKey[] }[] };
type Saved = { hidden: FieldKey[]; layout: Layout };

const DEFAULT_LAYOUT: Layout = {
  nums: ["employees", "revenue", "founded", "locations"],
  groups: [
    { id: "identity", title: "Identity", fields: ["legal", "dba", "industry", "naics", "aliases"] },
    { id: "legal", title: "Legal & Tax", fields: ["entity", "ein", "fye", "own"] },
    { id: "contact", title: "Contact & Web", fields: ["phone", "site", "addr", "linkedin"] },
    { id: "rel", title: "Relationship", fields: ["status", "source", "since"] },
  ],
};
const DEFAULT: Saved = { hidden: ["naics"], layout: DEFAULT_LAYOUT };
const GROUP_ICON: Record<string, string> = { identity: "building", legal: "scale", contact: "phone", rel: "handshake" };
const clone = <T,>(o: T): T => JSON.parse(JSON.stringify(o));

/**
 * Company Profile card: banner + key numbers + grouped icon rows.
 * Customize mode: eye toggles in place, drag ⋮⋮ handles to move fields, sections and numbers. Saved per user.
 */
export function ProfileCard({ company: c, locations, customizing, setCustomizing, onEdit }: {
  company: Company; locations: Location[];
  customizing: boolean; setCustomizing: (v: boolean) => void; onEdit: () => void;
}) {
  const [saved, save] = useLayoutStore<Saved>("card:company-profile", DEFAULT);
  const [draft, setDraft] = useState<Saved | null>(null);
  const cur = draft ?? saved;
  const layout = mergeLayout(cur.layout);
  const hidden = new Set(cur.hidden);
  const toast = useToast();
  const drag = useRef<{ kind: "field" | "group" | "num"; id: string } | null>(null);
  const last = useRef("");
  const [dragging, setDragging] = useState<string | null>(null);

  if (customizing && !draft) setDraft(clone(saved));
  const prim = locations.find((l) => l.is_primary) ?? locations[0];
  const addr = prim ? [prim.address1, prim.city, [prim.state, prim.postal_code].filter(Boolean).join(" ")].filter(Boolean).join(", ") : "";

  const F: Record<string, { label: string; value: string; icon?: string; copy?: boolean }> = {
    employees: { label: "Employees", value: c.employee_count?.toString() ?? "" },
    revenue: { label: "Annual Revenue", value: c.revenue_range ?? "" },
    founded: { label: "Founded", value: c.year_founded?.toString() ?? "" },
    locations: { label: "Locations", value: String(locations.length) },
    legal: { label: "Legal Name", value: c.legal_name ?? "", icon: "building", copy: true },
    dba: { label: "DBA", value: c.dba ?? "", icon: "list" },
    linkedin: { label: "LinkedIn", value: c.linkedin_url ?? "", icon: "linkedin", copy: true },
    status: { label: "Status", value: c.status, icon: "target" },
    industry: { label: "Industry", value: c.industry ?? "", icon: "tag" },
    naics: { label: "NAICS Code", value: c.naics_code ?? "", icon: "hash", copy: true },
    aliases: { label: "Other Names", value: c.aliases.join(", "), icon: "list" },
    entity: { label: "Entity Type", value: c.entity_type ?? "", icon: "scale" },
    ein: { label: "EIN", value: c.ein ?? "", icon: "idcard", copy: true },
    fye: { label: "Fiscal Year End", value: c.fiscal_year_end ?? "", icon: "calendar" },
    own: { label: "Ownership", value: c.ownership_type ?? "", icon: "user" },
    phone: { label: "Main Phone", value: c.main_phone ?? "", icon: "phone", copy: true },
    site: { label: "Website", value: c.website ?? "", icon: "globe", copy: true },
    addr: { label: "Primary Location", value: addr, icon: "pin", copy: true },
    source: { label: "Lead Source", value: c.lead_source ?? "", icon: "handshake" },
    since: { label: "Client Since", value: c.customer_since ? fmtDate(c.customer_since) : "", icon: "calendar" },
  };
  const off = (k: string) => hidden.has(k);
  // Only fields with data show; empty ones appear (dimmed) only while customizing.
  const hasData = (k: string) => k === "desc" ? !!c.description : k === "tags" ? c.tags.length > 0 : k === "social" ? !!(c.linkedin_url || c.facebook_url || c.instagram_url) : !!F[k]?.value;
  const show = (k: string) => customizing || !off(k);
  const set = (fn: (s: Saved) => void) => setDraft((d) => { const n = clone(d ?? saved); fn(n); return n; });
  const toggle = (k: string) => set((s) => { s.hidden = s.hidden.includes(k) ? s.hidden.filter((x) => x !== k) : [...s.hidden, k]; });

  function startDrag(kind: "field" | "group" | "num", id: string, e: React.DragEvent<HTMLButtonElement>) {
    drag.current = { kind, id }; last.current = "";
    const el = e.currentTarget.closest("[data-pc]") as HTMLElement | null;
    e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", id);
    if (el) { const r = el.getBoundingClientRect(); e.dataTransfer.setDragImage(el, e.clientX - r.left, e.clientY - r.top); }
    requestAnimationFrame(() => setDragging(id));
    // The dragged row can be re-mounted when it moves to another section, so listen on the window too.
    const done = () => { endDrag(); window.removeEventListener("dragend", done, true); window.removeEventListener("drop", done, true); };
    window.addEventListener("dragend", done, true); window.addEventListener("drop", done, true);
  }
  const endDrag = () => { drag.current = null; setDragging(null); };
  const moveIn = (arr: string[], item: string, before: string | undefined) => { const a = arr.filter((x) => x !== item); const i = before ? a.indexOf(before) : -1; if (i < 0) a.push(item); else a.splice(i, 0, item); return a; };
  function overField(e: React.DragEvent, groupId: string, key: string) {
    const d = drag.current; if (!d || d.kind !== "field" || d.id === key) return; e.preventDefault(); e.stopPropagation();
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); const after = e.clientY > r.top + r.height / 2;
    set((s) => {
      const L = mergeLayout(s.layout); const g = L.groups.find((x) => x.id === groupId)!;
      const before = after ? g.fields[g.fields.indexOf(key) + 1] : key;
      const sig = `${groupId}|${before}`; if (sig === last.current) return; last.current = sig;
      L.groups.forEach((x) => (x.fields = x.fields.filter((f) => f !== d.id)));
      g.fields = moveIn(g.fields, d.id, before === d.id ? undefined : before); s.layout = L;
    });
  }
  function overGroup(e: React.DragEvent, groupId: string) {
    const d = drag.current; if (!d) return; e.preventDefault();
    if (d.kind === "field") {
      const sig = `${groupId}|end`; if (sig === last.current) return;
      set((s) => { const L = mergeLayout(s.layout); if (L.groups.find((x) => x.id === groupId)!.fields.includes(d.id)) return; last.current = sig; L.groups.forEach((x) => (x.fields = x.fields.filter((f) => f !== d.id))); L.groups.find((x) => x.id === groupId)!.fields.push(d.id); s.layout = L; });
    } else if (d.kind === "group" && d.id !== groupId) {
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); const after = e.clientX > r.left + r.width / 2;
      set((s) => { const L = mergeLayout(s.layout); const ids = L.groups.map((x) => x.id); const before = after ? ids[ids.indexOf(groupId) + 1] : groupId;
        const sig = `g|${before}`; if (sig === last.current) return; last.current = sig;
        L.groups = moveIn(ids, d.id, before).map((id) => L.groups.find((x) => x.id === id)!); s.layout = L; });
    }
  }
  function overNum(e: React.DragEvent, key: string) {
    const d = drag.current; if (!d || d.kind !== "num" || d.id === key) return; e.preventDefault();
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); const after = e.clientX > r.left + r.width / 2;
    set((s) => { const L = mergeLayout(s.layout); const before = after ? L.nums[L.nums.indexOf(key) + 1] : key;
      const sig = `n|${before}`; if (sig === last.current) return; last.current = sig; L.nums = moveIn(L.nums, d.id, before); s.layout = L; });
  }

  const eye = (k: string, label: string) => customizing && (
    <button type="button" className={`pc-eye ${off(k) ? "off" : ""}`} onClick={() => toggle(k)} aria-pressed={!off(k)} title={`${off(k) ? "Show" : "Hide"} ${label}`} aria-label={`${off(k) ? "Show" : "Hide"} ${label}`}>
      <Icon name={off(k) ? "hide" : "eye"} size={15} />
    </button>
  );
  const grip = (kind: "field" | "group" | "num", id: string, label: string) => customizing && (
    <button type="button" className="pc-grip" draggable onDragStart={(e) => startDrag(kind, id, e)} onDragEnd={endDrag} title={`Drag To Move ${label}`} aria-label={`Drag To Move ${label}`}><Icon name="grip" size={15} /></button>
  );
  async function copy(v: string) { try { await navigator.clipboard.writeText(v); toast("Copied"); } catch { toast("Couldn't copy — select the text instead", true); } }

  const nums = layout.nums.filter((k) => show(k) && (customizing || hasData(k)));
  const hiddenCount = cur.hidden.length;
  const socials = [["linkedin", c.linkedin_url, "LinkedIn"], ["facebook", c.facebook_url, "Facebook"], ["instagram", c.instagram_url, "Instagram"]] as const;

  return (
    <div className={`pc pc2 ${customizing ? "pc-cust" : ""}`}>
      {customizing && (
        <div className="pc-bar">
          <div className="grow"><b>Customizing Company Profile.</b> Click an eye to show or hide. Drag the ⋮⋮ handles to move fields, sections and numbers.</div>
          <button className="btn sm" onClick={() => set((s) => { s.hidden = []; })}>Show All</button>
          <button className="btn sm" onClick={() => setDraft(clone(DEFAULT))}>Reset</button>
          <button className="btn sm" onClick={() => { setDraft(null); setCustomizing(false); }}>Cancel</button>
          <button className="btn sm primary" onClick={() => { save(cur); setDraft(null); setCustomizing(false); toast("Profile Card Saved"); }}>Done</button>
        </div>
      )}
      {nums.length > 0 && (
        <div className="pc2-strip">{nums.map((k) => (
          <div key={k} data-pc className={`pc2-stat ${off(k) ? "is-off" : ""} ${dragging === k ? "pc-dragging" : ""}`} onDragOver={(e) => overNum(e, k)} onDrop={(e) => e.preventDefault()}>
            {grip("num", k, F[k].label)}
            <div className="nv"><b>{F[k].value || "No Data Yet"}</b><span>{F[k].label}</span></div>
            {eye(k, F[k].label)}
          </div>
        ))}</div>
      )}
      <div className="pc2-cols">
        {layout.groups.map((g) => {
          const rows = g.fields.filter((k) => show(k) && (customizing || hasData(k)));
          const gOff = g.fields.length > 0 && g.fields.every(off);
          if (!customizing && rows.length === 0) return null;
          return (
            <div key={g.id} data-pc className={`pc2-col ${customizing && gOff ? "is-off" : ""} ${dragging === g.id ? "pc-dragging" : ""}`} onDragOver={(e) => overGroup(e, g.id)} onDrop={(e) => e.preventDefault()}>
              <div className="pc-gh">
                {grip("group", g.id, `${g.title} Section`)}
                <span className="pc2-gi"><Icon name={GROUP_ICON[g.id] ?? "doc"} size={15} /></span>
                <h4>{g.title}</h4>
                {customizing && <button type="button" className={`pc-eye ${gOff ? "off" : ""}`} title={`${gOff ? "Show" : "Hide"} the whole ${g.title} section`} aria-label={`${gOff ? "Show" : "Hide"} the whole section`}
                  onClick={() => set((s) => { s.hidden = gOff ? s.hidden.filter((x) => !g.fields.includes(x)) : [...new Set([...s.hidden, ...g.fields])]; })}><Icon name={gOff ? "hide" : "eye"} size={15} /></button>}
              </div>
              {rows.map((k) => {
                const f = F[k];
                return (
                  <div key={k} data-pc className={`pc2-row ${off(k) ? "is-off" : ""} ${dragging === k ? "pc-dragging" : ""}`} onDragOver={(e) => overField(e, g.id, k)}>
                    {grip("field", k, f.label)}
                    <div style={{ minWidth: 0 }}>
                      <div className="pc-k">{f.label}</div>
                      {f.value ? <div className="pc-v" title={f.value}>{f.value}</div> : <span className="pc-v pc-empty">No Data Yet</span>}{false && <button type="button" className="pc-add" onClick={onEdit}><Icon name="plus" size={13} />Add {f.label}</button>}
                    </div>
                    {!customizing && <span className="pc-acts">
                      {f.value && f.copy && <button type="button" className="pc-mini" onClick={() => copy(f.value)} title={`Copy ${f.label}`} aria-label={`Copy ${f.label}`}><Icon name="copy" size={15} /></button>}
                      <button type="button" className="pc-mini" onClick={onEdit} title={`Edit ${f.label}`} aria-label={`Edit ${f.label}`}><Icon name="edit" size={15} /></button>
                    </span>}
                    {eye(k, f.label)}
                  </div>
                );
              })}
              {customizing && rows.length === 0 && <div className="note" style={{ padding: "8px 0" }}>Drag a field here.</div>}
            </div>
          );
        })}
      </div>
      {(["desc", "social", "tags"] as const).some((k) => show(k) && (customizing || hasData(k))) && (
        <div className="pc-about">
          {show("desc") && (customizing || hasData("desc")) && <div className={`pc-desc ${off("desc") ? "is-off" : ""}`}>{eye("desc", "Description")}{c.description ? <p>{c.description}</p> : <span className="pc-empty">No Description Yet</span>}</div>}
          <div className="pc-right">
            {show("social") && (customizing || hasData("social")) && <div className={`pc-line ${off("social") ? "is-off" : ""}`}>{eye("social", "Social Links")}
              {socials.filter(([, url]) => url || customizing).map(([k, url, label]) => url
                ? <a key={k} className="pc-social" href={url} target="_blank" rel="noreferrer" title={label} aria-label={label}><Icon name={k} size={15} /></a>
                : <span key={k} className="pc-social missing" title={`No ${label} Yet`}><Icon name={k} size={15} /></span>)}
            </div>}
            {show("tags") && (customizing || hasData("tags")) && <div className={`pc-line ${off("tags") ? "is-off" : ""}`}>{eye("tags", "Tags")}{c.tags.map((t) => <span key={t} className="tag">{t}</span>)}{!c.tags.length && <span className="pc-empty">No Tags Yet</span>}</div>}
          </div>
        </div>
      )}
      {!customizing && nums.length === 0 && layout.groups.every((g) => !g.fields.some((k) => show(k) && hasData(k))) && (
        <p className="note" style={{ margin: 0 }}>No profile details yet. Use Edit to add them.</p>
      )}
      {!customizing && hiddenCount > 0 && (
        <div className="pc-hidden">{hiddenCount} {hiddenCount === 1 ? "field" : "fields"} hidden. <button type="button" className="pc-add" onClick={() => setCustomizing(true)}><Icon name="sliders" size={13} />Customize</button></div>
      )}
    </div>
  );
}

/** Keep saved layouts working when new fields are added later. */
function mergeLayout(l: Layout): Layout {
  const out = clone(l);
  const known = new Set([...out.nums, ...out.groups.flatMap((g) => g.fields)]);
  DEFAULT_LAYOUT.nums.forEach((k) => { if (!known.has(k)) out.nums.push(k); });
  DEFAULT_LAYOUT.groups.forEach((dg) => {
    let g = out.groups.find((x) => x.id === dg.id);
    if (!g) { g = { ...dg, fields: [] }; out.groups.push(g); }
    dg.fields.forEach((k) => { if (!known.has(k)) g!.fields.push(k); });
  });
  return out;
}
