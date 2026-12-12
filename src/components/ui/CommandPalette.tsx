"use client";
import { openQuickCapture } from "@/components/ink/QuickCapture";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "./Icon";
import { term } from "@/lib/terms";
import { highlightParts, rank, scoreMatch } from "@/lib/palette";
import { searchRecords, type PaletteHit, type PaletteKind } from "@/lib/paletteSearch";
import { rearrangeTargets } from "@/lib/boardRegistry";

/** A page in the admin menu (the shell passes its own menu, so there is one list of pages). */
export type PaletteNav = { href: string; label: string; icon: string };

type Group = "Recent & Suggested" | "Go To" | "Records" | "Actions";
type Item = { key: string; group: Group; title: string; sub: string; icon: string; keywords?: string; href?: string; run?: () => void };
type Recent = { title: string; sub: string; icon: string; href: string };

const RECENT_KEY = "sl-palette-recent";
const OPEN_EVENT = "sl:palette-open";
const KIND_ICON: Record<PaletteKind, string> = { company: "building", contact: "users", engagement: "list", catalogService: "layers", document: "doc" };

/* The header button only shows where the palette is mounted (the admin app), never on the client portal. */
let mounted = 0;
const subs = new Set<() => void>();
const subscribe = (fn: () => void) => { subs.add(fn); return () => { subs.delete(fn); }; };
const setMounted = (d: number) => { mounted += d; subs.forEach((f) => f()); };

/** Opens the palette from anywhere (e.g. a button). */
export const openPalette = () => window.dispatchEvent(new Event(OPEN_EVENT));

/** "Search Or Jump To" button for the page header. Icon-only on phones. */
export function SearchButton() {
  const on = useSyncExternalStore(subscribe, () => mounted > 0, () => false);
  const [mac, setMac] = useState(false);
  useEffect(() => setMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)), []);
  if (!on) return null;
  return (
    <button type="button" className="pal-btn" onClick={openPalette} aria-label="Search Or Jump To" title={`Search Or Jump To (${mac ? "⌘ K" : "Ctrl K"})`} aria-haspopup="dialog">
      <Icon name="search" size={16} /><span className="pal-btn-t">Search Or Jump To</span><kbd>{mac ? "⌘ K" : "Ctrl K"}</kbd>
    </button>
  );
}

function readRecent(): Recent[] {
  try { const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]"); return Array.isArray(v) ? v.slice(0, 5) : []; } catch { return []; }
}
function pushRecent(r: Recent) {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([r, ...readRecent().filter((x) => x.href !== r.href)].slice(0, 5))); } catch { /* storage blocked */ }
}
function currentTheme() {
  const d = document.documentElement.dataset.theme;
  return d === "light" || d === "dark" ? d : matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

/**
 * Command palette (Ctrl K / ⌘ K): jump to any page, find a record, or run an action. Mounted once in the admin shell.
 * Records come from a server action that uses the signed-in session, so row-level security applies.
 */
export function CommandPalette({ nav }: { nav: PaletteNav[] }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const [hits, setHits] = useState<PaletteHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [recent, setRecent] = useState<Recent[]>([]);
  const [theme, setTheme] = useState<"light" | "dark">("dark");
  const [canRearrange, setCanRearrange] = useState(false);
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLElement | null>(null);
  const seq = useRef(0);

  useEffect(() => { setMounted(1); return () => setMounted(-1); }, []);

  const show = useCallback(() => {
    back.current = document.activeElement as HTMLElement | null;
    setRecent(readRecent()); setTheme(currentTheme());
    setCanRearrange(rearrangeTargets().length > 0 && matchMedia("(min-width: 861px)").matches);
    setQ(""); setSel(0); setHits([]); setOpen(true);
  }, []);
  const hide = useCallback((restore = true) => {
    setOpen(false);
    if (restore) requestAnimationFrame(() => back.current?.focus?.());
  }, []);

  // Ctrl K / ⌘ K toggles; the header button sends an event.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") { e.preventDefault(); if (open) hide(); else show(); }
    };
    window.addEventListener("keydown", key); window.addEventListener(OPEN_EVENT, show);
    return () => { window.removeEventListener("keydown", key); window.removeEventListener(OPEN_EVENT, show); };
  }, [open, show, hide]);

  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  // Records: debounced, newest answer wins.
  useEffect(() => {
    if (!open) return;
    const s = q.trim();
    if (s.length < 2) { setHits([]); setSearching(false); return; }
    const n = ++seq.current; setSearching(true);
    const t = window.setTimeout(() => {
      searchRecords(s).then((r) => { if (n === seq.current) { setHits(r); setSearching(false); } }).catch(() => { if (n === seq.current) { setHits([]); setSearching(false); } });
    }, 180);
    return () => window.clearTimeout(t);
  }, [q, open]);

  const go = useCallback((href: string, rec?: Recent) => { if (rec) pushRecent(rec); hide(false); router.push(href); }, [hide, router]);

  const pages: Item[] = useMemo(() => nav.map((n) => ({ key: `nav:${n.href}`, group: "Go To", title: n.label, sub: "Page", icon: n.icon, href: n.href })), [nav]);
  const actions: Item[] = useMemo(() => {
    const t = (k: Parameters<typeof term>[0]) => term(k).singular;
    const make = (href: string, title: string, icon: string, keywords = ""): Item => ({ key: `act:${href}`, group: "Actions", title, sub: "Create", icon, href, keywords: `new add create ${keywords}` });
    return [
      make("/companies?new=1", `New ${t("company")}`, "building", "client lead"),
      make("/contacts?new=1", `New ${t("contact")}`, "users", "person"),
      make("/engagements?new=1", `New ${t("engagement")}`, "list", "project job"),
      make("/services?new=1", `New ${t("catalogService")}`, "layers", "item catalog"),
      make("/documents?new=proposal", `New ${t("proposal")}`, "doc", "estimate quote"),
      make("/documents?new=invoice", `New ${t("invoice")}`, "money", "bill"),
      { key: "act:capture", group: "Actions", title: "Quick Capture", sub: "Write A Note", icon: "edit", keywords: "ink pencil note jot write capture task",
        run: () => { hide(false); openQuickCapture(); } },
      ...(canRearrange ? [{ key: "act:rearrange", group: "Actions" as const, title: "Rearrange Tiles", sub: "This Page", icon: "layers", keywords: "layout move resize edit board",
        run: () => { hide(false); rearrangeTargets()[0]?.start(); } }] : []),
      { key: "act:theme", group: "Actions", title: theme === "dark" ? "Switch To Light Mode" : "Switch To Dark Mode", sub: "Appearance", icon: "sun", keywords: "theme dark light mode appearance",
        run: () => { const nx = currentTheme() === "dark" ? "light" : "dark"; document.documentElement.dataset.theme = nx; try { localStorage.setItem("sl-theme", nx); } catch { /* storage blocked */ } hide(); } },
    ];
  }, [canRearrange, theme, hide]);

  const items: Item[] = useMemo(() => {
    const s = q.trim();
    const score = (i: Item) => Math.max(scoreMatch(i.title, s), i.keywords ? scoreMatch(i.keywords, s) * 0.9 : 0);
    if (!s) {
      const rec: Item[] = recent.map((r) => ({ key: `rec:${r.href}`, group: "Recent & Suggested", title: r.title, sub: r.sub, icon: r.icon, href: r.href }));
      const sugg = [...pages.slice(0, 1), ...pages.filter((p) => ["/companies", "/engagements", "/documents"].includes(p.href ?? "")), ...actions.filter((a) => a.key === "act:rearrange" || a.key === "act:theme" || a.href === "/engagements?new=1")]
        .filter((i) => !rec.some((r) => r.href === i.href)).map((i) => ({ ...i, group: "Recent & Suggested" as const }));
      return [...rec, ...sugg].slice(0, 9);
    }
    const byScore = (list: Item[], limit: number) => list.map((i) => ({ i, v: score(i) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v).slice(0, limit).map((x) => x.i);
    const recs: Item[] = rank(hits, s, (h) => h.title).map((h) => ({ key: `${h.kind}:${h.id}`, group: "Records", title: h.title, sub: [term(h.kind).singular, h.sub].filter(Boolean).join(" · "), icon: KIND_ICON[h.kind], href: h.href }));
    // Server matches that only hit a secondary field (email, DBA) still count, after the ranked ones.
    const rest = hits.filter((h) => !recs.some((r) => r.key === `${h.kind}:${h.id}`)).map((h): Item => ({ key: `${h.kind}:${h.id}`, group: "Records", title: h.title, sub: [term(h.kind).singular, h.sub].filter(Boolean).join(" · "), icon: KIND_ICON[h.kind], href: h.href }));
    return [...byScore(pages, 6), ...recs, ...rest, ...byScore(actions, 5)];
  }, [q, recent, pages, actions, hits]);

  useEffect(() => { if (sel >= items.length) setSel(Math.max(0, items.length - 1)); }, [items.length, sel]);
  useEffect(() => { list.current?.querySelector<HTMLElement>(`[data-i="${sel}"]`)?.scrollIntoView({ block: "nearest" }); }, [sel]);

  function run(i: Item | undefined) {
    if (!i) return;
    if (i.run) return i.run();
    if (i.href) go(i.href, i.group === "Actions" ? undefined : { title: i.title, sub: i.sub, icon: i.icon, href: i.href });
  }
  function onKey(e: React.KeyboardEvent) {
    const n = items.length;
    if (e.key === "ArrowDown") { e.preventDefault(); if (n) setSel((s) => (s + 1) % n); }
    else if (e.key === "ArrowUp") { e.preventDefault(); if (n) setSel((s) => (s - 1 + n) % n); }
    else if (e.key === "Home" && n) { e.preventDefault(); setSel(0); }
    else if (e.key === "End" && n) { e.preventDefault(); setSel(n - 1); }
    else if (e.key === "Enter") { e.preventDefault(); run(items[sel]); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); hide(); }
    else if (e.key === "Tab") { e.preventDefault(); input.current?.focus(); } // focus stays in the dialog
  }

  if (!open) return null;
  const s = q.trim();
  let last: Group | null = null;
  return (
    <div className="pal-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) hide(); }}>
      <div className="pal" role="dialog" aria-modal="true" aria-label="Search Or Jump To" onKeyDown={onKey}>
        <div className="pal-in">
          <Icon name="search" />
          <input ref={input} value={q} onChange={(e) => { setQ(e.target.value); setSel(0); }} placeholder="Search Pages, Records, Actions" aria-label="Search Pages, Records And Actions"
            role="combobox" aria-expanded="true" aria-controls="pal-list" aria-autocomplete="list" aria-activedescendant={items[sel] ? `pal-opt-${sel}` : undefined} autoComplete="off" spellCheck={false} />
          {searching ? <span className="pal-busy" aria-live="polite">Searching…</span> : <kbd>Esc</kbd>}
        </div>
        <div className="pal-res" id="pal-list" role="listbox" aria-label="Results" ref={list}>
          {items.map((it, i) => {
            const head = it.group !== last ? <div className="pal-grp" role="presentation" key={`g-${it.group}`}>{(last = it.group)}</div> : null;
            return [head, (
              <div key={it.key} id={`pal-opt-${i}`} data-i={i} role="option" aria-selected={i === sel} className="pal-it"
                onMouseMove={() => { if (i !== sel) setSel(i); }} onMouseDown={(e) => e.preventDefault()} onClick={() => run(it)}>
                <span className="pal-ic"><Icon name={it.icon} size={16} /></span>
                <span className="pal-tx"><b>{highlightParts(it.title, s).map((p, k) => (p.hit ? <mark key={k}>{p.t}</mark> : <span key={k}>{p.t}</span>))}</b><small>{it.sub}</small></span>
                {i === sel && <kbd>Enter</kbd>}
              </div>
            )];
          })}
          {!items.length && <p className="pal-none">{searching ? "Searching…" : "No Matches"}</p>}
        </div>
        <div className="pal-foot" aria-hidden="true"><span><kbd>↑</kbd> <kbd>↓</kbd> Move</span><span><kbd>Enter</kbd> Open</span><span><kbd>Esc</kbd> Close</span></div>
      </div>
    </div>
  );
}
