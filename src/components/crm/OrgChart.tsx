"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Contact, Role } from "@/lib/types";
import { fullName, initials } from "@/lib/types";
import { term, pluralOf } from "@/lib/terms";
import { RoleChip } from "./ContactForm";
import { Icon } from "@/components/ui/Icon";

type Edge = { from: string; to: string; d: string };
const LEADER_ROLES = ["Decision Maker", "Authorized Signer", "Executive Sponsor"];

/**
 * Org chart built from "Reports To". Hovering a person lights them up and sends
 * animated flow lines to their direct reports (and a soft line up to their manager).
 */
export function OrgChart({ contacts, roles, onOpen }: { contacts: Contact[]; roles: Role[]; onOpen: (id: string) => void }) {
  const roleById = useMemo(() => Object.fromEntries(roles.map((r) => [r.id, r])), [roles]);
  const ids = useMemo(() => new Set(contacts.map((c) => c.id)), [contacts]);
  const kidsOf = useCallback((id: string | null) => contacts.filter((c) => (id === null ? !c.reports_to_id || !ids.has(c.reports_to_id) : c.reports_to_id === id)), [contacts, ids]);
  const roots = useMemo(() => kidsOf(null), [kidsOf]);
  const depth = useMemo(() => { const d = (id: string): number => 1 + Math.max(0, ...kidsOf(id).map((k) => d(k.id))); return Math.max(0, ...roots.map((r) => d(r.id))); }, [roots, kidsOf]);

  const [hot, setHot] = useState<string | null>(null);
  const [mode, setMode] = useState<"tree" | "list">("tree");
  const [auto, setAuto] = useState(true);
  const [scale, setScale] = useState(1);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const wrap = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);

  const ring = (c: Contact) => {
    const names = c.role_ids.map((r) => roleById[r]?.name);
    if (c.status === "Former") return "var(--sl-faint)";
    if (names.some((n) => LEADER_ROLES.includes(n))) return "var(--sl-yellow)";
    if (c.portal_access) return "var(--sl-lime)";
    return "var(--sl-blue-soft)";
  };

  // Measure the tree, fit it to the width, and draw connector paths.
  const measure = useCallback(() => {
    if (!wrap.current) return;
    const cw = wrap.current.clientWidth;
    if (auto) {
      const leaves = (id: string): number => { const k = kidsOf(id); return k.length ? k.reduce((n, x) => n + leaves(x.id), 0) : 1; };
      const estW = roots.reduce((n, r) => n + leaves(r.id), 0) * 212;
      const want = cw < 620 || cw / estW < 0.5 ? "list" : "tree";
      if (want !== mode) { setMode(want); return; }
    }
    if (!stage.current) return;
    const st = stage.current;
    const natW = st.scrollWidth, natH = st.scrollHeight;
    const s = Math.min(1, cw / natW);
    setScale(s); setSize({ w: natW, h: natH });
    const base = st.getBoundingClientRect();
    const box = (id: string) => {
      const el = st.querySelector<HTMLElement>(`[data-node="${id}"]`);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: (r.left - base.left) / s + r.width / s / 2, top: (r.top - base.top) / s, bottom: (r.bottom - base.top) / s };
    };
    const out: Edge[] = [];
    contacts.forEach((c) => {
      if (!c.reports_to_id || !ids.has(c.reports_to_id)) return;
      const a = box(c.reports_to_id), b = box(c.id);
      if (!a || !b) return;
      const y1 = a.bottom + 11, y2 = b.top - 34, mid = y1 + (y2 - y1) / 2, r = Math.min(10, Math.abs(b.x - a.x) / 2);
      const dir = b.x > a.x ? 1 : -1;
      const d = Math.abs(b.x - a.x) < 1
        ? `M${a.x},${y1} V${y2}`
        : `M${a.x},${y1} V${mid - r} Q${a.x},${mid} ${a.x + dir * r},${mid} H${b.x - dir * r} Q${b.x},${mid} ${b.x},${mid + r} V${y2}`;
      out.push({ from: c.reports_to_id, to: c.id, d });
    });
    setEdges(out);
  }, [auto, contacts, ids, kidsOf, roots, mode]);

  useLayoutEffect(() => { measure(); }, [measure, mode, contacts]);
  useEffect(() => {
    const ro = new ResizeObserver(() => measure());
    if (wrap.current) ro.observe(wrap.current);
    return () => ro.disconnect();
  }, [measure]);

  const hotC = contacts.find((c) => c.id === hot);
  const cls = (id: string) => !hot ? "" : id === hot ? "hot" : hotC?.reports_to_id === id ? "boss" : contacts.find((c) => c.id === id)?.reports_to_id === hot ? "kid" : "";
  const edgeCls = (e: Edge) => !hot ? "" : e.from === hot ? "hot" : e.to === hot ? "up" : "dim";

  const keyRoles = roles.filter((r) => r.is_key);
  const filled = keyRoles.filter((r) => contacts.some((c) => c.role_ids.includes(r.id))).length;

  const node = (c: Contact) => {
    const n = kidsOf(c.id).length;
    const keyChips = c.role_ids.map((r) => roleById[r]).filter((r) => r?.is_key).sort((a, b) => a.sort_order - b.sort_order);
    return (
      <button type="button" data-node={c.id} className={`onode ${cls(c.id)}`} style={{ "--ring": ring(c) } as React.CSSProperties}
        onMouseEnter={() => setHot(c.id)} onMouseLeave={() => setHot(null)} onFocus={() => setHot(c.id)} onBlur={() => setHot(null)} onClick={() => onOpen(c.id)}
        aria-label={`${fullName(c)}, ${c.job_title ?? ""}. ${n} direct reports. Open details.`}>
        <span className="oav">{initials(c)}</span>
        <span className="on1 ell">{fullName(c)}</span>
        <span className="on2 ell">{c.job_title || "No Title Yet"}</span>
        {keyChips.length > 0 && <span className="chips">{keyChips.map((r) => <RoleChip key={r.id} role={r} />)}</span>}
        {n > 0 && <span className="dr">{n} {n === 1 ? "Report" : "Reports"}</span>}
      </button>
    );
  };
  const group = (c: Contact): React.ReactNode => {
    const kids = kidsOf(c.id);
    return <div className="ogroup" key={c.id}>{node(c)}{kids.length > 0 && <div className="okids">{kids.map((k) => group(k))}</div>}</div>;
  };
  const listItem = (c: Contact): React.ReactNode => {
    const kids = kidsOf(c.id);
    return <li key={c.id} className={hot === c.id ? "hotline" : ""}>{node(c)}{kids.length > 0 && <ul>{kids.map((k) => listItem(k))}</ul>}</li>;
  };

  if (!contacts.length) return <div className="empty-state">No {term("contact").inSentencePlural} yet. Add people and set who they report to, and the org chart builds itself.</div>;

  return (
    <div>
      <div className="orgstats">
        <div className="s"><b>{contacts.length}</b><span>People</span></div>
        <div className="s"><b>{depth}</b><span>Levels</span></div>
        <div className="s"><b>{filled}/{keyRoles.length}</b><span>Key {pluralOf(term("role").short)} Filled</span></div>
        <div className="s"><b>{contacts.filter((c) => c.portal_access).length}</b><span>Portal Logins</span></div>
        <div className="orglegend">
          <span><i style={{ borderColor: "var(--sl-yellow)" }} />Decision Maker / Signer</span>
          <span><i style={{ borderColor: "var(--sl-lime)" }} />Portal Login</span>
          <span><i style={{ borderColor: "var(--sl-blue-soft)" }} />Team</span>
          <span><i style={{ borderColor: "var(--sl-faint)" }} />Former</span>
        </div>
        <div className="orgzoom">
          <button className={`btn sm ${mode === "tree" ? "primary" : ""}`} onClick={() => { setAuto(false); setMode("tree"); }}><Icon name="fit" />Chart</button>
          <button className={`btn sm ${mode === "list" ? "primary" : ""}`} onClick={() => { setAuto(false); setMode("list"); }}><Icon name="list" />List</button>
        </div>
      </div>
      <div ref={wrap} className={`orgwrap ${hot ? "focus" : ""}`} style={mode === "tree" ? { height: size.h ? size.h * scale + 12 : undefined, paddingTop: 4 } : undefined}>
        {mode === "tree" ? (
          <div ref={stage} className="orgstage" style={{ transform: `scale(${scale})`, marginLeft: size.w * scale < (wrap.current?.clientWidth ?? 0) ? ((wrap.current!.clientWidth - size.w * scale) / 2) : 0 }}>
            <svg className="orgsvg" width={size.w} height={size.h} aria-hidden="true">
              {edges.filter((e) => edgeCls(e) !== "hot" && edgeCls(e) !== "up").map((e) => <path key={e.to} d={e.d} className={edgeCls(e)} />)}
              {edges.filter((e) => edgeCls(e) === "hot" || edgeCls(e) === "up").map((e) => <path key={e.to} d={e.d} className={edgeCls(e)} />)}
            </svg>
            <div className="okids" style={{ marginTop: 0 }}>{roots.map((r) => group(r))}</div>
          </div>
        ) : (
          <ul className="olist">{roots.map((r) => listItem(r))}</ul>
        )}
      </div>
      <p className="note" style={{ marginTop: 10 }}>Hover over a person to see who reports to them. Click anyone to open their details and change who they report to.</p>
    </div>
  );
}
