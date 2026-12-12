"use client";
import Link from "next/link";
import { BrandMark } from "@/components/ui/BrandMark";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { term } from "@/lib/terms";
import { company } from "@/lib/company";
import { useToast } from "./Toast";
import { useNotifications } from "@/lib/notifications";
import { NotificationBell } from "./NotificationBell";
import { UnsavedHost } from "./UnsavedHost";
import { CommandPalette, openPalette } from "./CommandPalette";
import { QuickCaptureHost, openQuickCapture } from "@/components/ink/QuickCapture";

type Item = { href: string; label: string; short?: string; icon: string; soon?: boolean; badge?: "all" | "leads"; top?: boolean; tab?: boolean; rail?: boolean };
/**
 * The one menu list, shared by every layout (side menu, Forge top bar, phone tab bar). Built at render time so renamed terms show up.
 * top = shown in the Forge top bar (the rest go under More); tab = shown in the phone tab bar (the rest go under More);
 * rail = also shown on the iPad Studio rail (top items always are).
 */
const sections = (): { label?: string; items: Item[] }[] => [
  { items: [{ href: "/home", label: "Home", icon: "home", top: true, tab: true }, { href: "/notifications", label: "Notifications", icon: "bell", badge: "all" }] },
  { label: "CRM", items: [
    { href: "/companies", label: term("company").plural, icon: "building", badge: "leads", top: true, tab: true },
    { href: "/contacts", label: term("contact").plural, icon: "users", top: true, tab: true },
    { href: "/files", label: term("file").plural, icon: "folder" },
  ] },
  { label: "Work", items: [
    { href: "/engagements", label: term("engagement").plural, short: "Work", icon: "list", top: true, tab: true },
    { href: "/services", label: term("catalogService").plural, icon: "layers", top: true },
    { href: "/services/questions", label: `${term("question").singular} Library`, icon: "edit" },
    { href: "/documents", label: term("document").plural, icon: "doc", top: true },
    { href: "/research", label: "Research Bench", short: "Research", icon: "target", rail: true },
    { href: "/money", label: "Money", icon: "money", rail: true },
    { href: "/tools", label: "Tools", icon: "calc" },
  ] },
  { label: "Marketing", items: [
    { href: "/website", label: "Website", icon: "globe" },
  ] },
];

/** Active menu item: the longest matching menu address wins (so /services/questions doesn't also light up /services). */
const isOn = (path: string, href: string) => path.startsWith(href) && !sections().some((s) => s.items.some((i) => i.href !== href && i.href.startsWith(href) && path.startsWith(i.href)));

/** "Selah Portal": the first word of the company name + Portal (same as the installed app name). */
const appName = () => `${company().name.split(/\s+/)[0]} Portal`;

/**
 * Admin app frame. Every layout's pieces are rendered once and CSS shows the right ones for <html data-layout>
 * (set before paint, so there's no flash): Classic / Atelier / Command Center use the side menu; Forge uses the top bar;
 * iPad Studio shows the side menu as a slim rail (items marked data-rail) with Search + More.
 * On phones every layout but Classic adds a bottom tab bar whose More button opens the full menu.
 */
export function Shell({ children, userName, userId }: { children: React.ReactNode; userName: string; userId: string }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const { items, unread } = useNotifications();
  const newLeads = items.filter((n) => n.kind === "website_lead" && !n.read_at).length;
  const badge = (it: Item) => it.badge === "all" ? (unread > 0 && <span className="navcnt" aria-label={`${unread} unread`}>{unread > 99 ? "99+" : unread}</span>)
    : it.badge === "leads" ? (newLeads > 0 && <span className="navcnt soft">{newLeads} New {newLeads === 1 ? "Lead" : "Leads"}</span>) : null;
  /** Small number-only badge for the top bar and tab bar. */
  const dot = (it: Item) => {
    const n = it.badge === "all" ? unread : it.badge === "leads" ? newLeads : 0;
    return n > 0 ? <span className="tcnt" aria-label={it.badge === "leads" ? `${n} New ${n === 1 ? "Lead" : "Leads"}` : `${n} unread`}>{n > 99 ? "99+" : n}</span> : null;
  };
  useEffect(() => setOpen(false), [path]);
  useEffect(() => { // background Outlook sync, at most once per browser session (the server also limits it to every 10 minutes)
    try { if (sessionStorage.getItem("ms-auto-sync")) return; sessionStorage.setItem("ms-auto-sync", "1"); } catch { /* storage blocked */ }
    fetch("/api/microsoft/sync?auto=1", { method: "POST" }).catch(() => {});
  }, []);
  const all = sections().flatMap((s) => s.items);
  const topItems = all.filter((i) => i.top), moreItems = all.filter((i) => !i.top && i.href !== "/notifications");
  const tabItems = all.filter((i) => i.tab);
  const moreOn = moreItems.some((i) => isOn(path, i.href));
  const tabMoreOn = !tabItems.some((i) => isOn(path, i.href)) && path !== "/home";

  return (
    <div className="app">
      <aside className={`side ${open ? "open" : ""}`} aria-label="Main Menu">
        <Link href="/home" className="brand"><BrandMark size={38} /><div><b>{appName()}</b><small>Admin</small></div></Link>
        {sections().map((s, i) => (
          <nav className="nav" key={i}>
            {s.label && <div className="navlab">{s.label}</div>}
            {s.items.map((it) =>
              it.soon ? (
                <button key={it.href} className="navitem soon" onClick={() => toast("Coming In A Later Phase")}><Icon name={it.icon} /><span className="nl">{it.label}</span><span className="soon-t">Later</span></button>
              ) : (
                <Link key={it.href} href={it.href} title={it.label} className={isOn(path, it.href) ? "on" : ""} data-rail={it.top || it.rail || it.href === "/notifications" ? "" : undefined}><Icon name={it.icon} /><span className="nl">{it.label}</span>{badge(it)}</Link>
              ),
            )}
          </nav>
        ))}
        {/* iPad Studio rail only: search + More (opens this menu as a full drawer) */}
        <button type="button" className="side-rb" onClick={openPalette} aria-label="Search Or Jump To"><Icon name="search" /><span className="nl">Search</span></button>
        <button type="button" className="side-rb" onClick={() => setOpen(true)} aria-label="More Menu Items"><Icon name="dots" /><span className="nl">More</span></button>
        <div className="spacer" />
        {/* iPad Studio rail only: Apple Pencil Quick Capture (Phase 4) */}
        <button type="button" className="side-rb side-ink" onClick={() => openQuickCapture()} aria-label="Quick Capture With Apple Pencil"><Icon name="edit" /><span className="nl">Ink</span></button>
        <div className="side-me" title={userName}><span className="sh-av">{initials(userName)}</span><span className="nl"><b>{userName.split("@")[0]}</b><small>Admin</small></span><ThemeToggle /></div>
        <nav className="nav">
          <Link href="/settings" title="Settings" className={path.startsWith("/settings") ? "on" : ""} data-rail=""><Icon name="gear" /><span className="nl">Settings</span></Link>
          <form action="/auth/signout" method="post"><button className="navitem" type="submit" title="Sign Out"><Icon name="logout" /><span className="nl">Sign Out</span></button></form>
        </nav>
      </aside>

      {/* Forge: top bar (desktop menu; on phones just brand + bell + account) */}
      <header className="tbar">
        <Link href="/home" className="tbrand" aria-label={`${appName()} Home`}><BrandMark size={30} /><b>{company().name.split(/\s+/)[0]}</b></Link>
        <nav className="tnav" aria-label="Main Menu">
          {topItems.map((it) => (
            <Link key={it.href} href={it.href} title={it.label} className={isOn(path, it.href) ? "on" : ""} aria-current={isOn(path, it.href) ? "page" : undefined}>
              <Icon name={it.icon} /><span className="nl">{it.label}</span>{dot(it)}
            </Link>
          ))}
          <MoreMenu items={moreItems} path={path} on={moreOn} />
        </nav>
        <div className="tbar-r">
          <TopSearch />
          <NotificationBell />
          <AccountMenu name={userName} />
        </div>
      </header>

      {/* Classic / Atelier / Command Center phone top bar */}
      <div className="mtop">
        <button className="btn icon" onClick={() => setOpen(true)} aria-label="Open Menu"><Icon name="menu" /></button>
        <BrandMark size={30} />
        <b style={{ fontFamily: "var(--sl-font-display)", fontWeight: 600 }}>{appName()}</b>
        <Link href="/notifications" className="btn icon mbell" aria-label={unread ? `Notifications, ${unread} Unread` : "Notifications"}><Icon name="bell" />{unread > 0 && <span className="bellcount">{unread > 99 ? "99+" : unread}</span>}</Link>
      </div>
      {open && <div className="scrim" onClick={() => setOpen(false)} />}
      <main className="main" data-user={userName}>{children}</main>

      {/* Phone tab bar (every layout but Classic); More opens the full menu */}
      <nav className="tabbar" aria-label="Main Menu">
        {tabItems.map((it) => (
          <Link key={it.href} href={it.href} className={isOn(path, it.href) ? "on" : ""} aria-current={isOn(path, it.href) ? "page" : undefined}>
            <Icon name={it.icon} size={20} /><span>{it.short ?? it.label}</span>{dot(it)}
          </Link>
        ))}
        <button type="button" onClick={openPalette} aria-label="Search Or Jump To"><Icon name="search" size={20} /><span>Search</span></button>
        <button type="button" className={tabMoreOn ? "on" : ""} onClick={() => setOpen(true)} aria-label="More Menu Items"><Icon name="dots" size={20} /><span>More</span></button>
      </nav>
      <UnsavedHost userId={userId} />
      <QuickCaptureHost />
      <CommandPalette nav={[...sections().flatMap((s) => s.items).filter((it) => !it.soon), { href: "/settings", label: "Settings", icon: "gear" }]} />
    </div>
  );
}

const initials = (name: string) => name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "S";

/** Close a popup on outside press or Escape. */
function useDismiss(open: boolean, close: () => void) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) close(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("pointerdown", down); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", down); document.removeEventListener("keydown", key); };
  }, [open, close]);
  return box;
}

function MoreMenu({ items, path, on }: { items: Item[]; path: string; on: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useDismiss(open, () => setOpen(false));
  useEffect(() => setOpen(false), [path]);
  return (
    <div className="tmore" ref={box}>
      <button type="button" className={on ? "on" : ""} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)} title="More">
        <Icon name="dots" /><span className="nl">More</span>
      </button>
      {open && (
        <div className="tbmenu" role="menu">
          {items.map((it) => <Link key={it.href} role="menuitem" href={it.href} className={isOn(path, it.href) ? "on" : ""}><Icon name={it.icon} />{it.label}</Link>)}
        </div>
      )}
    </div>
  );
}

function AccountMenu({ name }: { name: string }) {
  const [open, setOpen] = useState(false);
  const box = useDismiss(open, () => setOpen(false));
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  return (
    <div className="tacct" ref={box}>
      <button type="button" className="tme" aria-haspopup="menu" aria-expanded={open} aria-label="Your Account" title={name} onClick={() => setOpen((o) => !o)}>
        <span className="sh-av">{initials(name)}</span><span className="nl"><b>{name.split("@")[0]}</b><small>Admin</small></span>
      </button>
      {open && (
        <div className="tbmenu r" role="menu">
          <div className="tbmenu-who"><b>{name}</b></div>
          <Link role="menuitem" href="/settings"><Icon name="gear" />Settings</Link>
          <button type="button" role="menuitem" onClick={flipTheme}><Icon name="sun" />Light / Dark Mode</button>
          <form action="/auth/signout" method="post"><button type="submit" role="menuitem"><Icon name="logout" />Sign Out</button></form>
        </div>
      )}
    </div>
  );
}

/** Forge top bar search pill (mockup: "Search Or Jump To…  ⌘K"); opens the command palette. */
function TopSearch() {
  const [mac, setMac] = useState(false);
  useEffect(() => setMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)), []);
  return (
    <button type="button" className="tb-search" onClick={openPalette} aria-label="Search Or Jump To" aria-haspopup="dialog">
      <Icon name="search" size={16} /><span className="tb-search-t">Search Or Jump To…</span><kbd>{mac ? "⌘K" : "Ctrl K"}</kbd>
    </button>
  );
}

function flipTheme() {
  const root = document.documentElement;
  const cur = root.dataset.theme || (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
  const nx = cur === "dark" ? "light" : "dark";
  root.dataset.theme = nx;
  try { localStorage.setItem("sl-theme", nx); } catch {}
}

export function ThemeToggle() {
  const flip = flipTheme;
  return <button className="btn icon theme-tg" onClick={flip} aria-label="Switch Light Or Dark Mode" title="Switch Light Or Dark Mode"><Icon name="sun" /></button>;
}
